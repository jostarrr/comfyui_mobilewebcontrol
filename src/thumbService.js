const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const readline = require('readline');
const { getConfig } = require('./config');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const THUMBS_DIR = path.join(PROJECT_ROOT, 'data', 'thumbs');

function resolveComfyPython() {
  try {
    const p = getConfig().comfyPythonExe || '';
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

function resolveFfmpegExe() {
  try {
    const p = getConfig().ffmpegExe || '';
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

if (!fs.existsSync(THUMBS_DIR)) {
  fs.mkdirSync(THUMBS_DIR, { recursive: true });
}

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi)$/i;

// Persistent Python worker using ComfyUI's bundled Pillow + PyAV (images & video first-frame!)
const PY_WORKER_CODE = `
import sys, json, os
try:
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass
from PIL import Image, ImageOps

try:
    import av
except Exception:
    av = None

VIDEO_EXTS = (".mp4", ".mov", ".webm", ".mkv", ".avi")

def open_media_frame(src):
    low = src.lower()
    if low.endswith(VIDEO_EXTS):
        if av is None:
            raise RuntimeError("PyAV not installed")
        with av.open(src) as container:
            vstream = next((s for s in container.streams if s.type == "video"), None)
            if vstream is None:
                raise RuntimeError("No video stream found")
            vstream.thread_type = "AUTO"
            for frame in container.decode(vstream):
                return frame.to_image()
        raise RuntimeError("Empty video")
    im = Image.open(src)
    im.load()
    return ImageOps.exif_transpose(im)

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req_id = None
    try:
        req = json.loads(line)
        req_id = req.get("id")
        src = req["src"]
        dst = req["dst"]
        max_w = int(req.get("w", 240))
        q = int(req.get("q", 72))
        im = open_media_frame(src)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        if max(im.size) > max_w:
            im.thumbnail((max_w, max_w), Image.Resampling.LANCZOS)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + "." + str(os.getpid()) + ".tmp"
        if im.mode == "RGBA":
            bg = Image.new("RGB", im.size, (18, 18, 22))
            bg.paste(im, mask=im.split()[-1])
            im = bg
        im.save(tmp, format="WEBP", quality=q, method=3)
        os.replace(tmp, dst)
        im.close()
        sys.stdout.write(json.dumps({"id": req_id, "ok": True}) + "\\n")
        sys.stdout.flush()
    except Exception as e:
        sys.stdout.write(json.dumps({"id": req_id, "ok": False, "error": str(e)}) + "\\n")
        sys.stdout.flush()
`;

class PyMediaWorker {
  constructor(label) {
    this.label = label;
    this.proc = null;
    this.rl = null;
    this.seq = 1;
    this.pending = new Map();
    this.disabled = false;
  }

  ensureStarted() {
    if (this.disabled) return false;
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) return true;
    const pyExe = resolveComfyPython();
    if (!pyExe) {
      this.disabled = true;
      return false;
    }
    try {
      const proc = spawn(pyExe, ['-u', '-X', 'utf8', '-c', PY_WORKER_CODE], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
      });
      proc.stderr.on('data', (chunk) => {
        console.error(`[ThumbWorker:${this.label}]`, chunk.toString('utf8').trim());
      });
      this.proc = proc;
      this.rl = readline.createInterface({ input: proc.stdout });
      this.rl.on('line', (line) => {
        try {
          const msg = JSON.parse(line);
          const cb = this.pending.get(msg.id);
          if (cb) {
            this.pending.delete(msg.id);
            clearTimeout(cb.timer);
            if (msg.ok) cb.resolve(true);
            else cb.reject(new Error(msg.error || 'thumb error'));
          }
        } catch {
          // ignore
        }
      });
      proc.on('exit', () => {
        this.proc = null;
        for (const [, cb] of this.pending) {
          clearTimeout(cb.timer);
          cb.reject(new Error('thumb worker exited'));
        }
        this.pending.clear();
      });
      return true;
    } catch {
      this.disabled = true;
      return false;
    }
  }

  run(srcPath, dstPath, width, quality, timeoutMs = 15000) {
    if (!this.ensureStarted()) {
      return Promise.reject(new Error('python pillow worker unavailable'));
    }
    return new Promise((resolve, reject) => {
      const id = this.seq++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('thumb timeout'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.proc.stdin.write(JSON.stringify({ id, src: srcPath, dst: dstPath, w: width, q: quality }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }
}

class ThumbWorkerPool {
  constructor() {
    // Dedicated high-priority lane for HD lightbox previews (>600px) so gallery scrolling never blocks preview taps!
    this.previewWorker = new PyMediaWorker('hd-preview');
    // 2 parallel workers for fast gallery/file-browser thumbnails (<=600px)
    this.gridWorkers = [new PyMediaWorker('grid-1'), new PyMediaWorker('grid-2')];
    this.gridRr = 0;
    this.inFlight = new Map();
    this.videoPreviewInFlight = new Map();
  }

  pickWorker(clampedW) {
    if (clampedW > 600) return this.previewWorker;
    const w = this.gridWorkers[this.gridRr % this.gridWorkers.length];
    this.gridRr++;
    return w;
  }

  async getOrCreateThumb(srcPath, maxWidth = 240, quality = null) {
    const stat = fs.statSync(srcPath);
    const clampedW = Math.max(80, Math.min(2048, Math.round(Number(maxWidth) || 240)));
    const effectiveQ = quality || (clampedW > 800 ? 86 : clampedW > 320 ? 78 : 72);
    const key = crypto
      .createHash('sha1')
      .update(`${srcPath}|${stat.size}|${Math.floor(stat.mtimeMs)}|${clampedW}|${effectiveQ}`)
      .digest('hex');
    const dstPath = path.join(THUMBS_DIR, `${key}.webp`);

    if (fs.existsSync(dstPath)) {
      return { path: dstPath, etag: `"${key}"`, hit: true };
    }

    if (this.inFlight.has(key)) {
      await this.inFlight.get(key);
      if (fs.existsSync(dstPath)) return { path: dstPath, etag: `"${key}"`, hit: true };
      throw new Error('thumb generation failed');
    }

    const worker = this.pickWorker(clampedW);
    const promise = worker.run(srcPath, dstPath, clampedW, effectiveQ, clampedW > 800 ? 25000 : 15000);
    this.inFlight.set(key, promise);
    try {
      await promise;
      return { path: dstPath, etag: `"${key}"`, hit: false };
    } finally {
      this.inFlight.delete(key);
    }
  }

  /**
   * Returns a lightweight fast-start 720p H.264 MP4 preview for large videos (>4MB)
   * so mobile cellular playback starts in <1s instead of buffering a 30MB+ upscaled MP4.
   */
  async getOrCreateVideoPreview(srcPath) {
    const stat = fs.statSync(srcPath);
    // Small videos (<=4MB, e.g. raw 480p MiniMax H3 clips) stream directly with zero transcode wait
    if (stat.size <= 4 * 1024 * 1024 && /\.mp4$/i.test(srcPath)) {
      return { path: srcPath, isOriginal: true, size: stat.size };
    }
    const ffmpegPath = resolveFfmpegExe();
    if (!ffmpegPath) {
      return { path: srcPath, isOriginal: true, size: stat.size };
    }

    const key = crypto
      .createHash('sha1')
      .update(`vprev|${srcPath}|${stat.size}|${Math.floor(stat.mtimeMs)}`)
      .digest('hex');
    const dstPath = path.join(THUMBS_DIR, `vprev_${key}.mp4`);

    if (fs.existsSync(dstPath)) {
      return { path: dstPath, isOriginal: false, size: fs.statSync(dstPath).size };
    }

    if (this.videoPreviewInFlight.has(key)) {
      await this.videoPreviewInFlight.get(key);
      if (fs.existsSync(dstPath)) {
        return { path: dstPath, isOriginal: false, size: fs.statSync(dstPath).size };
      }
      return { path: srcPath, isOriginal: true, size: stat.size };
    }

    const tmpPath = dstPath + '.tmp.mp4';
    const promise = new Promise((resolve, reject) => {
      const args = [
        '-y',
        '-i', srcPath,
        '-vf', "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '26',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        tmpPath
      ];
      const proc = spawn(ffmpegPath, args, { windowsHide: true, stdio: 'ignore' });
      const timer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch {}
        reject(new Error('video preview transcode timeout'));
      }, 45000);
      proc.on('exit', (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(tmpPath)) {
          try {
            fs.renameSync(tmpPath, dstPath);
            resolve(true);
          } catch (e) {
            reject(e);
          }
        } else {
          try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
          reject(new Error(`ffmpeg exited with code ${code}`));
        }
      });
      proc.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    this.videoPreviewInFlight.set(key, promise);
    try {
      await promise;
      return { path: dstPath, isOriginal: false, size: fs.statSync(dstPath).size };
    } catch {
      return { path: srcPath, isOriginal: true, size: stat.size };
    } finally {
      this.videoPreviewInFlight.delete(key);
    }
  }

  /**
   * Non-blocking background cache warm-up for newly generated outputs
   * so tapping a freshly finished image/video on mobile hits disk in ~0ms.
   */
  prewarmFile(filePath) {
    if (!filePath || !fs.existsSync(filePath)) return;
    const isVid = VIDEO_EXT_RE.test(filePath);
    const isImg = /\.(png|jpe?g|webp|bmp|tiff?)$/i.test(filePath);
    if (!isImg && !isVid) return;

    setImmediate(async () => {
      try {
        await this.getOrCreateThumb(filePath, 420);
        if (isImg) {
          await this.getOrCreateThumb(filePath, 1440);
        } else if (isVid) {
          await this.getOrCreateThumb(filePath, 720);
        }
      } catch {
        // best-effort background warm-up
      }
    });
  }
}

const thumbWorker = new ThumbWorkerPool();

module.exports = { thumbWorker, THUMBS_DIR };
