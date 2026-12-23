const fs = require('fs');
const zlib = require('zlib');

function readPngTextChunks(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const fd = fs.openSync(filePath, 'r');
  try {
    const stat = fs.fstatSync(fd);
    const sig = Buffer.alloc(8);
    if (fs.readSync(fd, sig, 0, 8, 0) !== 8) return result;
    if (sig.readUInt32BE(0) !== 0x89504e47 || sig.readUInt32BE(4) !== 0x0d0a1a0a) {
      return result;
    }

    let offset = 8;
    const header = Buffer.alloc(8);
    while (offset + 8 <= stat.size) {
      if (fs.readSync(fd, header, 0, 8, offset) !== 8) break;
      const length = header.readUInt32BE(0);
      const type = header.toString('ascii', 4, 8);
      if (type === 'IEND' || type === 'IDAT') {
        // ComfyUI writes tEXt chunks before IDAT; stop early if we already got both
        if (type === 'IEND' || (result.prompt && result.workflow)) break;
      }
      if ((type === 'tEXt' || type === 'iTXt' || type === 'zTXt') && length > 0 && length < 20 * 1024 * 1024) {
        const data = Buffer.alloc(length);
        fs.readSync(fd, data, 0, length, offset + 8);
        if (type === 'tEXt') {
          const nul = data.indexOf(0);
          if (nul > 0) {
            const key = data.toString('latin1', 0, nul);
            const val = data.toString('utf8', nul + 1);
            result[key] = val;
          }
        } else if (type === 'zTXt') {
          const nul = data.indexOf(0);
          if (nul > 0 && nul + 2 <= data.length) {
            const key = data.toString('latin1', 0, nul);
            try {
              result[key] = zlib.inflateSync(data.subarray(nul + 2)).toString('utf8');
            } catch {}
          }
        } else if (type === 'iTXt') {
          const nul1 = data.indexOf(0);
          if (nul1 > 0 && nul1 + 3 < data.length) {
            const key = data.toString('latin1', 0, nul1);
            const compFlag = data[nul1 + 1];
            const nul2 = data.indexOf(0, nul1 + 3);
            if (nul2 > 0) {
              const nul3 = data.indexOf(0, nul2 + 1);
              if (nul3 >= 0) {
                const textBuf = data.subarray(nul3 + 1);
                try {
                  result[key] = compFlag ? zlib.inflateSync(textBuf).toString('utf8') : textBuf.toString('utf8');
                } catch {}
              }
            }
          }
        }
      }
      offset += 12 + length;
    }
  } finally {
    fs.closeSync(fd);
  }
  return result;
}

function getImageDimensions(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(fd);
    const head = Buffer.alloc(Math.min(stat.size, 64));
    const read = fs.readSync(fd, head, 0, head.length, 0);
    if (read < 24) return null;

    // PNG: 89 50 4E 47 ... IHDR width(4) height(4) at offsets 16, 20
    if (head.readUInt32BE(0) === 0x89504e47 && head.readUInt32BE(4) === 0x0d0a1a0a) {
      return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
    }

    // WebP: RIFF....WEBP
    if (read >= 30 && head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = head.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        const w = 1 + head.readUIntLE(24, 3);
        const h = 1 + head.readUIntLE(27, 3);
        return { width: w, height: h };
      }
      if (chunk === 'VP8L') {
        const b1 = head[21], b2 = head[22], b3 = head[23], b4 = head[24];
        return {
          width: 1 + (((b2 & 0x3f) << 8) | b1),
          height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6))
        };
      }
      if (chunk === 'VP8 ') {
        return {
          width: head.readUInt16LE(26) & 0x3fff,
          height: head.readUInt16LE(28) & 0x3fff
        };
      }
    }

    // JPEG: scan SOF0..SOF3 markers
    if (head[0] === 0xff && head[1] === 0xd8) {
      const scanLen = Math.min(stat.size, 256 * 1024);
      const buf = Buffer.alloc(scanLen);
      const n = fs.readSync(fd, buf, 0, scanLen, 0);
      let off = 2;
      while (off + 9 < n) {
        if (buf[off] !== 0xff) { off++; continue; }
        const marker = buf[off + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
        }
        const segLen = buf.readUInt16BE(off + 2);
        if (segLen < 2) break;
        off += 2 + segLen;
      }
    }
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
  return null;
}

function summarizePrompt(promptObj, actualDims = null) {
  const summary = {
    positive: '',
    seed: null,
    steps: null,
    cfg: null,
    sampler: '',
    scheduler: '',
    model: '',
    width: actualDims ? actualDims.width : null,
    height: actualDims ? actualDims.height : null,
    latentWidth: null,
    latentHeight: null
  };
  if (!promptObj || typeof promptObj !== 'object') return summary;

  for (const [, node] of Object.entries(promptObj)) {
    if (!node || !node.inputs) continue;
    const cls = node.class_type || '';
    const ins = node.inputs;

    if (cls === 'KSampler' || cls === 'KSamplerAdvanced') {
      if (summary.steps === null && typeof ins.steps === 'number') summary.steps = ins.steps;
      if (summary.cfg === null && typeof ins.cfg === 'number') summary.cfg = ins.cfg;
      if (!summary.sampler && ins.sampler_name) summary.sampler = ins.sampler_name;
      if (!summary.scheduler && ins.scheduler) summary.scheduler = ins.scheduler;
      if (summary.seed === null) {
        if (typeof ins.seed === 'number') summary.seed = ins.seed;
        else if (typeof ins.noise_seed === 'number') summary.seed = ins.noise_seed;
      }
    }
    if (cls === 'PrimitiveInt' && summary.seed === null && String(node._meta?.title || '').includes('种子')) {
      if (typeof ins.value === 'number') summary.seed = ins.value;
    }
    if ((cls === 'UNETLoader' || cls === 'CheckpointLoaderSimple') && !summary.model) {
      summary.model = ins.unet_name || ins.ckpt_name || '';
    }
    if ((cls === 'XB_ImageParamsMaster' || cls === 'EmptyLatentImage') && summary.latentWidth === null) {
      if (typeof ins.width === 'number') summary.latentWidth = ins.width;
      if (typeof ins.height === 'number') summary.latentHeight = ins.height;
    }
    if (cls === 'CLIPTextEncode' && typeof ins.text === 'string' && ins.text.trim() && !summary.positive) {
      summary.positive = ins.text.trim();
    }
    if (cls === 'PrimitiveStringMultiline' && typeof ins.value === 'string' && ins.value.trim() && !summary.positive) {
      summary.positive = ins.value.trim();
    }
    if (cls === 'K2EditorialBuilder' && !summary.positive) {
      summary.positive = `[K2] 角色: ${ins['角色'] || ''} · 母题: ${ins['母题'] || ''} · 画幅: ${ins['画幅'] || ''}`;
    }
  }
  // Fallback to latent dims ONLY if actual file dims could not be read
  if (summary.width === null && summary.latentWidth !== null) summary.width = summary.latentWidth;
  if (summary.height === null && summary.latentHeight !== null) summary.height = summary.latentHeight;
  return summary;
}

function safeParsePythonJson(text) {
  if (!text || typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    // ComfyUI (Python json.dumps) writes non-standard NaN / Infinity inside fields like is_changed: [NaN]
    try {
      const sanitized = text.replace(/("(?:\\.|[^"\\])*")|\b(NaN|-?Infinity)\b/g, (match, str) => {
        if (str) return str;
        return 'null';
      });
      return JSON.parse(sanitized);
    } catch {
      return null;
    }
  }
}

function extractComfyMetadata(filePath) {
  const actualDims = getImageDimensions(filePath);
  const chunks = readPngTextChunks(filePath);
  const prompt = safeParsePythonJson(chunks.prompt);
  const workflow = safeParsePythonJson(chunks.workflow);

  const hasMetadata = Boolean(prompt || workflow);
  return {
    hasMetadata,
    width: actualDims ? actualDims.width : null,
    height: actualDims ? actualDims.height : null,
    summary: prompt ? summarizePrompt(prompt, actualDims) : (actualDims ? { width: actualDims.width, height: actualDims.height } : null),
    prompt,
    workflow
  };
}

module.exports = { extractComfyMetadata, readPngTextChunks, getImageDimensions };
