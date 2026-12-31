const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const express = require('express');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const { WebSocketServer } = require('ws');
const { execFile, execFileSync, spawn } = require('child_process');
const { thumbWorker } = require('./thumbService');

const RESAMPLE_SCRIPT = path.join(__dirname, 'resampleVideo.py');

function getComfyPythonExe() {
  try {
    return getConfig().comfyPythonExe || '';
  } catch {
    return '';
  }
}

function probeVideoFps(videoPath) {
  try {
    const pyExe = getComfyPythonExe();
    if (!videoPath || !fs.existsSync(videoPath) || !pyExe || !fs.existsSync(pyExe)) return 24;
    const out = execFileSync(
      pyExe,
      ['-c', 'import sys,av; c=av.open(sys.argv[1]); v=c.streams.video[0]; print(float(v.average_rate or v.base_rate or 24))', videoPath],
      { timeout: 6000, windowsHide: true, encoding: 'utf8' }
    );
    const fps = parseFloat(String(out || '').trim());
    if (fps > 1 && fps <= 240) return Math.round(fps * 100) / 100;
  } catch {}
  return 24;
}

function runPostResample(job, outputs) {
  if (!job || !job.postResampleFps || !Array.isArray(outputs)) return;
  const current = getConfig();
  const outRoot = current.comfyOutputDir || '';
  const pyExe = getComfyPythonExe();
  if (!outRoot || !pyExe || !fs.existsSync(pyExe)) return;
  for (const out of outputs) {
    if (!out || !out.filename || !/\.(mp4|mov|mkv|webm)$/i.test(out.filename)) continue;
    const sub = out.subfolder ? String(out.subfolder).replace(/\//g, '\\') : '';
    const videoPath = path.join(outRoot, sub, out.filename);
    if (!fs.existsSync(videoPath) || !fs.existsSync(RESAMPLE_SCRIPT)) continue;
    const targetFps = Number(job.postResampleFps);
    execFile(pyExe, [RESAMPLE_SCRIPT, videoPath, String(targetFps)], { timeout: 300000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        console.error('[Resample FPS Error]', videoPath, err.message, stderr);
        broadcast({ type: 'video_resampled', ok: false, filename: out.filename, fps: targetFps, error: err.message });
      } else {
        console.log('[Resample FPS OK]', stdout.trim());
        broadcast({ type: 'video_resampled', ok: true, filename: out.filename, fps: targetFps });
      }
    });
  }
}

const {
  PROJECT_ROOT,
  PRESETS_DIR,
  loadConfig,
  getConfig,
  saveConfig,
  verifyPassword,
  updatePassword,
  signSessionToken,
  verifySessionToken,
  extractTokenFromReq,
  authMiddleware,
  getNetworkAddresses
} = require('./config');
const { parseWorkflow, applyOverridesToPrompt, writeOverridesBackToUiGraph } = require('./workflowConverter');
const { extractComfyMetadata } = require('./pngMetadata');
const { scanAllLorasMeta, saveCustomTrigger, toggleFavoriteLora } = require('./loraMetaService');
const { ComfyClient } = require('./comfyClient');
const {
  normalizeWinPath,
  decodeUploadedFilename,
  listDrives,
  listDirectory,
  getUniqueFilePath,
  createFolder,
  renameItem,
  deleteItem,
  copyFileToComfyInput,
  listLocalOutputs,
  streamFileResponse
} = require('./fileManager');

const cfg = loadConfig();
const app = express();
const server = http.createServer(app);

app.use(cookieParser());
app.use(express.json({ limit: '50mb' }));

// Lightweight gzip compression for JSON / text / JS / CSS / HTML over DERP mobile relay
app.use((req, res, next) => {
  const accept = req.headers['accept-encoding'] || '';
  if (!accept.includes('gzip') || req.path.startsWith('/api/files/raw') || req.path.startsWith('/api/files/thumb') || req.path.startsWith('/api/files/video-preview') || req.path.startsWith('/api/comfy/view') || req.path.startsWith('/api/k2/thumb')) {
    return next();
  }
  const origSend = res.send.bind(res);
  res.send = (body) => {
    try {
      const ct = String(res.getHeader('Content-Type') || '');
      const isCompressible =
        ct.includes('json') || ct.includes('text') || ct.includes('javascript') || ct.includes('css') || ct.includes('svg');
      const buf = Buffer.isBuffer(body) ? body : typeof body === 'string' ? Buffer.from(body) : null;
      if (isCompressible && buf && buf.length > 1024 && !res.getHeader('Content-Encoding')) {
        const gz = zlib.gzipSync(buf, { level: 6 });
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', gz.length);
        return origSend(gz);
      }
    } catch {
      // fallback to uncompressed
    }
    return origSend(body);
  };
  next();
});

// WebSocket server for real-time progress & preview push to iPhone
const wss = new WebSocketServer({ noServer: true });
const wsClients = new Set();

const JOBS_FILE = path.join(PROJECT_ROOT, 'data', 'jobs.json');
let recentJobs = [];
try {
  if (fs.existsSync(JOBS_FILE)) {
    recentJobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf8'));
    if (!Array.isArray(recentJobs)) recentJobs = [];
  }
} catch { recentJobs = []; }

function persistJobs() {
  try {
    recentJobs = recentJobs.slice(0, 40);
    fs.writeFileSync(JOBS_FILE, JSON.stringify(recentJobs, null, 2), 'utf8');
  } catch {}
}

function trackJobEvent(payload) {
  if (!payload) return;
  if (payload.type === 'executed_outputs' && payload.promptId) {
    const job = recentJobs.find((j) => j.promptId === payload.promptId);
    if (job) {
      job.outputs = (job.outputs || []).concat(payload.outputs || []).slice(0, 20);
      persistJobs();
      if (job.postResampleFps) {
        runPostResample(job, payload.outputs || []);
      }
      // Background pre-warm 420px & 1440px WebP cache so mobile preview opens in <0.5s
      try {
        const outRoot = getConfig().comfyOutputDir || '';
        if (!outRoot) return;
        for (const out of payload.outputs || []) {
          if (!out || !out.filename || (out.type && out.type !== 'output')) continue;
          const sub = out.subfolder ? String(out.subfolder).replace(/\//g, '\\') : '';
          thumbWorker.prewarmFile(path.join(outRoot, sub, out.filename));
        }
      } catch {}
    }
  } else if (payload.type === 'execution_done' && payload.promptId) {
    const job = recentJobs.find((j) => j.promptId === payload.promptId);
    if (job) {
      job.status = 'completed';
      job.finishedAt = Date.now();
      persistJobs();
    }
  } else if (payload.type === 'execution_error' && payload.error?.prompt_id) {
    const job = recentJobs.find((j) => j.promptId === payload.error.prompt_id);
    if (job) {
      job.status = 'error';
      job.finishedAt = Date.now();
      job.error = payload.error.exception_message || '执行出错';
      persistJobs();
    }
  }
}

function broadcast(payload) {
  trackJobEvent(payload);
  const text = JSON.stringify(payload);
  for (const client of wsClients) {
    if (client.readyState === 1) {
      try {
        client.send(text);
      } catch {
        // ignore broken pipe
      }
    }
  }
}

const comfy = new ComfyClient(broadcast);
comfy.start();

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  const queryToken = url.searchParams.get('token');
  const reqLike = { headers: req.headers, query: { token: queryToken } };
  const token = extractTokenFromReq(reqLike);
  if (!verifySessionToken(token)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.send(JSON.stringify({ type: 'comfy_status', state: comfy.liveState }));
  ws.on('close', () => wsClients.delete(ws));
  ws.on('error', () => wsClients.delete(ws));
});

// ========================
// Auth Routes (Public)
// ========================
app.get('/api/auth/status', (req, res) => {
  const current = getConfig();
  const token = extractTokenFromReq(req);
  const authenticated = !current.auth?.enabled || verifySessionToken(token);
  res.json({
    authenticated,
    authEnabled: Boolean(current.auth?.enabled),
    hasInitialHint: Boolean(current.auth?.initialPasswordHint)
  });
});

app.post('/api/auth/login', (req, res) => {
  const { password } = req.body || {};
  if (!verifyPassword(password)) {
    return res.status(401).json({ error: '访问密码错误，请重试' });
  }
  const token = signSessionToken(30);
  res.cookie('cmh_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
  res.json({ ok: true });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('cmh_token');
  res.json({ ok: true });
});

// ========================
// Protected API Middleware
// ========================
app.use('/api', authMiddleware);

app.post('/api/auth/change-password', (req, res) => {
  const { oldPassword, newPassword } = req.body || {};
  if (!verifyPassword(oldPassword)) {
    return res.status(400).json({ error: '当前密码不正确' });
  }
  if (typeof newPassword !== 'string' || newPassword.trim().length < 4) {
    return res.status(400).json({ error: '新密码长度至少为 4 位' });
  }
  updatePassword(newPassword.trim());
  const token = signSessionToken(30);
  res.cookie('cmh_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
  res.json({ ok: true });
});

// ========================
// System & Config Routes
// ========================
app.get('/api/system/info', (req, res) => {
  const current = getConfig();
  res.json({
    port: current.port,
    comfyUrl: current.comfyUrl,
    comfyInputDir: current.comfyInputDir,
    comfyOutputDir: current.comfyOutputDir,
    workflowsDir: current.workflowsDir,
    comfyDesktopExe: current.comfyDesktopExe,
    bookmarks: current.bookmarks || [],
    drives: listDrives(),
    network: getNetworkAddresses()
  });
});

app.post('/api/bookmarks', (req, res) => {
  const { name, path: targetPath, icon = 'folder' } = req.body || {};
  const resolved = normalizeWinPath(targetPath);
  if (!resolved || !fs.existsSync(resolved)) {
    return res.status(400).json({ error: '目录不存在' });
  }
  const current = getConfig();
  current.bookmarks = current.bookmarks || [];
  if (!current.bookmarks.some((b) => b.path.toLowerCase() === resolved.toLowerCase())) {
    current.bookmarks.push({
      name: (name && name.trim()) || path.basename(resolved) || resolved,
      path: resolved,
      icon
    });
    saveConfig(current);
  }
  res.json({ bookmarks: current.bookmarks });
});

app.delete('/api/bookmarks', (req, res) => {
  const targetPath = normalizeWinPath(req.query.path || '');
  const current = getConfig();
  current.bookmarks = (current.bookmarks || []).filter(
    (b) => b.path.toLowerCase() !== targetPath.toLowerCase()
  );
  saveConfig(current);
  res.json({ bookmarks: current.bookmarks });
});

// ========================
// Fast Non-Blocking Control Helpers
// ========================
function fastRace(promise, waitMs = 1500) {
  let settled = false;
  let timer = null;
  const guarded = Promise.resolve(promise)
    .then((value) => {
      if (timer) clearTimeout(timer);
      settled = true;
      return { settled: true, ok: true, value };
    })
    .catch((err) => {
      if (timer) clearTimeout(timer);
      settled = true;
      return { settled: true, ok: false, error: err };
    });
  const timeoutPromise = new Promise((resolve) => {
    timer = setTimeout(() => {
      if (!settled) resolve({ settled: false, ok: true, pending: true });
    }, waitMs);
  });
  return Promise.race([guarded, timeoutPromise]);
}

function isProcessRunning(imageName) {
  return new Promise((resolve) => {
    execFile('tasklist', ['/FI', `IMAGENAME eq ${imageName}`, '/NH'], { windowsHide: true, timeout: 1500, encoding: 'utf8' }, (err, stdout) => {
      if (err) return resolve(false);
      resolve(String(stdout || '').toLowerCase().includes(imageName.toLowerCase()));
    });
  });
}

function killProcessByName(imageName) {
  return new Promise((resolve) => {
    execFile('taskkill', ['/IM', imageName, '/F'], { windowsHide: true, timeout: 3000 }, () => resolve());
  });
}

function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  return fetch(url, { ...options, signal: ctl.signal }).finally(() => clearTimeout(timer));
}

async function ensureComfyOnlineFast() {
  if (comfy.online) return true;
  const st = await comfy.getSystemStats(800);
  return Boolean(st && st.online);
}

// ========================
// ComfyUI Control Routes
// ========================
app.get('/api/comfy/status', async (req, res) => {
  const result = await comfy.getSystemStats(1500);
  res.json(result);
});

app.post('/api/comfy/launch', async (req, res) => {
  try {
    const forceRestart = Boolean(req.body && req.body.forceRestart);
    const alreadyOnline = await ensureComfyOnlineFast();
    if (alreadyOnline && !forceRestart) {
      return res.json({ ok: true, alreadyRunning: true });
    }

    // Free idle Tela VRAM asynchronously in background so ComfyUI launch responds immediately
    const { base: telaBase } = getTelaConfig();
    pingTelaHealth(telaBase, 700)
      .then((h) => {
        if (h.online && h.data && h.data.vram_loaded !== false && !(h.data.jobs_in_progress > 0)) {
          return fetchWithTimeout(`${telaBase}/free`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 5000).catch(() => {});
        }
      })
      .catch(() => {});

    const exePath = getConfig().comfyDesktopExe || '';
    const exeName = exePath ? path.basename(exePath) : 'Comfy Desktop.exe';
    const desktopRunning = await isProcessRunning(exeName);

    if (desktopRunning && !forceRestart) {
      return res.json({ ok: true, desktopAlreadyOpen: true, exePath });
    }

    if (desktopRunning && forceRestart) {
      await killProcessByName(exeName);
      await new Promise((r) => setTimeout(r, 400));
    }

    const info = comfy.launchComfyDesktop();
    res.json({ ok: true, restarted: Boolean(desktopRunning && forceRestart), ...info });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/comfy/queue', async (req, res) => {
  if (!comfy.online) {
    return res.status(503).json({ error: 'ComfyUI 未运行或无法连接' });
  }
  try {
    const queue = await comfy.getQueue(2500);
    res.json(queue);
  } catch (err) {
    res.status(503).json({ error: 'ComfyUI 未运行或无法连接', details: err.message });
  }
});

app.post('/api/comfy/interrupt', async (req, res) => {
  try {
    if (!(await ensureComfyOnlineFast())) {
      return res.status(503).json({ error: 'ComfyUI 当前未运行' });
    }
    const bg = comfy.interrupt(12000).then(() => {
      comfy.getSystemStats(1200).then(() => broadcast({ type: 'comfy_status', state: comfy.liveState })).catch(() => {});
    });
    const outcome = await fastRace(bg, 1500);
    if (!outcome.ok) {
      return res.status(500).json({ error: outcome.error?.message || '中断请求失败' });
    }
    res.json({ ok: true, pending: Boolean(outcome.pending) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/comfy/queue/clear', async (req, res) => {
  try {
    if (!(await ensureComfyOnlineFast())) {
      return res.status(503).json({ error: 'ComfyUI 当前未运行' });
    }
    const { deleteIds } = req.body || {};
    const bg = comfy.clearQueue(Array.isArray(deleteIds) ? deleteIds : null, 10000);
    const outcome = await fastRace(bg, 1500);
    if (!outcome.ok) {
      return res.status(500).json({ error: outcome.error?.message || '清空队列失败' });
    }
    res.json({ ok: true, pending: Boolean(outcome.pending) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/comfy/free', async (req, res) => {
  try {
    if (!(await ensureComfyOnlineFast())) {
      return res.status(503).json({ error: 'ComfyUI 当前未运行，无需释放显存' });
    }
    const { unloadModels = true } = req.body || {};
    const bg = comfy.freeMemory(Boolean(unloadModels), 15000).then(() => {
      comfy.getSystemStats(1200).then(() => broadcast({ type: 'comfy_status', state: comfy.liveState })).catch(() => {});
    });
    const outcome = await fastRace(bg, 1500);
    if (!outcome.ok) {
      return res.status(500).json({ error: outcome.error?.message || '释放显存/内存失败' });
    }
    res.json({ ok: true, pending: Boolean(outcome.pending) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/comfy/history', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '30', 10) || 30, 100);
  try {
    const history = await comfy.getHistory(limit);
    const items = [];
    for (const [promptId, entry] of Object.entries(history || {})) {
      const outputs = entry.outputs || {};
      const status = entry.status || {};
      const media = [];
      const isVideoFile = (item) => /\.(mp4|webm|mov|mkv|avi)$/i.test(String(item?.filename || ''));
      for (const [nodeId, out] of Object.entries(outputs)) {
        if (Array.isArray(out.images)) {
          for (const img of out.images) {
            media.push({ ...img, kind: isVideoFile(img) ? 'video' : 'image', nodeId });
          }
        }
        if (Array.isArray(out.videos)) {
          for (const vid of out.videos) {
            media.push({ ...vid, kind: 'video', nodeId });
          }
        }
        if (Array.isArray(out.gifs)) {
          for (const gif of out.gifs) {
            media.push({ ...gif, kind: 'video', nodeId });
          }
        }
      }
      if (media.length > 0) {
        items.push({
          promptId,
          completed: Boolean(status.completed),
          statusStr: status.status_str || 'success',
          media
        });
      }
    }
    res.json({ online: true, items: items.reverse() });
  } catch {
    res.json({ online: false, items: [] });
  }
});

// Proxy ComfyUI /view endpoint for images/videos
app.get('/api/comfy/view', async (req, res) => {
  try {
    const params = new URLSearchParams();
    if (req.query.filename) params.set('filename', String(req.query.filename));
    if (req.query.subfolder) params.set('subfolder', String(req.query.subfolder));
    if (req.query.type) params.set('type', String(req.query.type));
    const upstream = await fetch(`${comfy.getBaseUrl()}/view?${params.toString()}`);
    if (!upstream.ok) {
      return res.status(upstream.status).end();
    }
    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    if (req.query.download === '1') {
      const fname = encodeURIComponent(String(req.query.filename || 'output.png'));
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${fname}`);
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ========================
// Workflows & Presets Routes
// ========================
app.get('/api/workflows', (req, res) => {
  const current = getConfig();
  const list = [];

  function scanDir(dir, source) {
    if (!dir || !fs.existsSync(dir)) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) continue;
      if (!entry.name.toLowerCase().endsWith('.json')) continue;
      const full = path.join(dir, entry.name);
      try {
        const stat = fs.statSync(full);
        list.push({
          name: entry.name.replace(/\.json$/i, ''),
          filename: entry.name,
          path: full,
          source,
          size: stat.size,
          mtimeMs: stat.mtimeMs
        });
      } catch {
        // skip
      }
    }
  }

  scanDir(current.workflowsDir, 'comfy');

  list.sort((a, b) => b.mtimeMs - a.mtimeMs);
  res.json({
    workflows: list,
    workflowsDir: current.workflowsDir,
    objectInfoVersion: comfy.objectInfoVersion,
    objectInfoSource: comfy.objectInfoSource
  });
});

app.post('/api/comfy/refresh-object-info', async (req, res) => {
  try {
    const oi = await comfy.getObjectInfo(true);
    parsedWorkflowCache.clear();
    res.json({
      ok: true,
      version: comfy.objectInfoVersion,
      source: comfy.objectInfoSource,
      nodeCount: Object.keys(oi || {}).length
    });
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

const parsedWorkflowCache = new Map(); // path -> { sig, payload }

app.post('/api/workflows/load', async (req, res) => {
  try {
    const { path: filePath, rawJson, name } = req.body || {};
    let parsedJson = rawJson;
    let displayName = name || '未命名工作流';
    let resolvedPath = null;
    let fileStat = null;

    const objectInfo = await comfy.getObjectInfo();
    const oiSig = `oi${comfy.objectInfoVersion}|${comfy.objectInfoSource}`;

    if (filePath) {
      resolvedPath = normalizeWinPath(filePath);
      if (!fs.existsSync(resolvedPath)) {
        return res.status(404).json({ error: `找不到工作流文件：${resolvedPath}` });
      }
      fileStat = fs.statSync(resolvedPath);
      const cacheKey = `${fileStat.mtimeMs}|${fileStat.size}|${oiSig}`;
      const cached = parsedWorkflowCache.get(resolvedPath);
      if (cached && cached.sig === cacheKey && !req.body.force) {
        return res.json(cached.payload);
      }
      parsedJson = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
      displayName = path.basename(resolvedPath, '.json');
    }

    if (!parsedJson || typeof parsedJson !== 'object') {
      return res.status(400).json({ error: '无效的 JSON 内容' });
    }

    // If this is our saved mobile preset wrapper
    if (parsedJson.__mobileHubPreset && parsedJson.prompt) {
      const result = parseWorkflow(parsedJson.prompt, objectInfo);
      const payload = {
        name: parsedJson.name || displayName,
        path: resolvedPath,
        isPreset: true,
        mtimeMs: fileStat ? fileStat.mtimeMs : Date.now(),
        objectInfoVersion: comfy.objectInfoVersion,
        objectInfoSource: comfy.objectInfoSource,
        ...result
      };
      if (resolvedPath && fileStat) {
        parsedWorkflowCache.set(resolvedPath, { sig: `${fileStat.mtimeMs}|${fileStat.size}|${oiSig}`, payload });
      }
      return res.json(payload);
    }

    const result = parseWorkflow(parsedJson, objectInfo);
    const payload = {
      name: displayName,
      path: resolvedPath,
      isPreset: false,
      mtimeMs: fileStat ? fileStat.mtimeMs : Date.now(),
      objectInfoVersion: comfy.objectInfoVersion,
      objectInfoSource: comfy.objectInfoSource,
      ...result
    };
    if (resolvedPath && fileStat) {
      parsedWorkflowCache.set(resolvedPath, { sig: `${fileStat.mtimeMs}|${fileStat.size}|${oiSig}`, payload });
    }
    res.json(payload);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/jobs/recent', (req, res) => {
  res.json({ jobs: recentJobs.slice(0, 25) });
});

app.post('/api/workflows/write-back', async (req, res) => {
  try {
    const { path: targetPath, overrides = {}, enabledNodeIds = [] } = req.body || {};
    const resolved = normalizeWinPath(targetPath);
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: '原工作流文件不存在' });
    }
    const rawText = fs.readFileSync(resolved, 'utf8');
    const rawJson = JSON.parse(rawText);
    const backupDir = path.join(PROJECT_ROOT, 'data', 'backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `${path.basename(resolved, '.json')}_${Date.now()}.bak.json`);
    fs.writeFileSync(backupPath, rawText, 'utf8');

    const objectInfo = await comfy.getObjectInfo();
    const updated = writeOverridesBackToUiGraph(rawJson, overrides, enabledNodeIds, objectInfo);
    fs.writeFileSync(resolved, JSON.stringify(updated, null, 2), 'utf8');
    parsedWorkflowCache.delete(resolved);
    res.json({ ok: true, path: resolved, backupPath });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/loras/meta', (req, res) => {
  const data = scanAllLorasMeta(req.query.force === '1');
  res.json({ loras: data.map, list: data.list });
});

app.post('/api/loras/triggers', async (req, res) => {
  try {
    const { lora, triggers, noTrigger = false } = req.body || {};
    if (!lora) return res.status(400).json({ error: '缺少 LoRA 名称' });
    saveCustomTrigger(lora, triggers, Boolean(noTrigger));
    // Also notify ComfyUI LoRA Manager to refresh its cache so PC slot 2 picks up the new trigger immediately!
    fetch(`${comfy.getBaseUrl()}/api/lm/loras/scan?full_rebuild=false`).catch(() => {});
    const data = scanAllLorasMeta(true);
    res.json({ ok: true, loras: data.map, list: data.list });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/loras/favorite', (req, res) => {
  try {
    const { lora, favorite } = req.body || {};
    if (!lora) return res.status(400).json({ error: '缺少 LoRA 名称' });
    toggleFavoriteLora(lora, Boolean(favorite));
    const data = scanAllLorasMeta(true);
    res.json({ ok: true, loras: data.map, list: data.list });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workflows/run', async (req, res) => {
  try {
    const {
      prompt,
      rawPath = null,
      workflowName = '未命名工作流',
      enabledNodeIds = [],
      overrides = {},
      randomizeSeeds = true,
      autoInjectTriggers = true,
      targetUpscaleFactor = null,
      targetFps = null,
      batchCount = 1
    } = req.body || {};

    const objectInfo = await comfy.getObjectInfo();
    const loraMetaMap = autoInjectTriggers ? scanAllLorasMeta().map : {};
    let basePrompt = prompt;
    const effectiveEnabled = Array.isArray(enabledNodeIds) ? [...enabledNodeIds.map(String)] : [];
    const effectiveOverrides = JSON.parse(JSON.stringify(overrides || {}));
    let postResampleFps = null;
    let overrideCreateVideoFps = null;

    if (rawPath) {
      const resolvedRaw = normalizeWinPath(rawPath);
      if (fs.existsSync(resolvedRaw)) {
        const rawJson = JSON.parse(fs.readFileSync(resolvedRaw, 'utf8'));
        if (!rawJson.__mobileHubPreset) {
          // Smart math for custom upscale multiplier via companion #24 ImageScaleBy
          const modelUpNode = (rawJson.nodes || []).find((n) => n.type === 'ImageUpscaleWithModel');
          const scaleByNode = (rawJson.nodes || []).find((n) => n.type === 'ImageScaleBy');
          if (modelUpNode && scaleByNode && effectiveEnabled.includes(String(modelUpNode.id)) && Number(targetUpscaleFactor) > 0) {
            const upLoaderNode = (rawJson.nodes || []).find((n) => n.type === 'UpscaleModelLoader');
            const chosenModel =
              (upLoaderNode && effectiveOverrides[String(upLoaderNode.id)]?.model_name) ||
              upLoaderNode?.widgets_values_named?.model_name ||
              upLoaderNode?.widgets_values?.[0] ||
              '';
            const nativeScale = /2x|animejanai/i.test(String(chosenModel)) && !/4x/i.test(String(chosenModel)) ? 2 : 4;
            const scaleBy = Math.max(0.1, Math.min(4.0, Number(targetUpscaleFactor) / nativeScale));
            if (Math.abs(scaleBy - 1.0) > 0.01) {
              const sid = String(scaleByNode.id);
              if (!effectiveEnabled.includes(sid)) effectiveEnabled.push(sid);
              effectiveOverrides[sid] = {
                ...(effectiveOverrides[sid] || {}),
                upscale_method: 'lanczos',
                scale_by: Number(scaleBy.toFixed(3))
              };
            }
          }

          // Smart math for exact target FPS (30/48/60/72/96) via RIFE + optional PyAV exact resample!
          // Supports BOTH MiniMax H3 (24fps) AND standalone LoadVideo (arbitrary source FPS)!
          const fiNode = (rawJson.nodes || []).find((n) => n.type === 'FrameInterpolate');
          if (fiNode && effectiveEnabled.includes(String(fiNode.id)) && Number(targetFps) > 0) {
            let srcFps = 24;
            const loadVidNode = (rawJson.nodes || []).find((n) => n.type === 'LoadVideo');
            if (loadVidNode) {
              const vidFile =
                effectiveOverrides[String(loadVidNode.id)]?.file ||
                loadVidNode.widgets_values_named?.file ||
                loadVidNode.widgets_values?.[0] ||
                '';
              if (vidFile) {
                const current = getConfig();
                srcFps = probeVideoFps(path.join(current.comfyInputDir, String(vidFile)));
              }
            }
            const tf = Math.round(Number(targetFps));
            const mult = Math.max(2, Math.min(8, Math.ceil((tf - 0.01) / Math.max(1, srcFps))));
            const interpFps = Math.round(srcFps * mult * 100) / 100;
            const fid = String(fiNode.id);
            effectiveOverrides[fid] = { ...(effectiveOverrides[fid] || {}), multiplier: mult };
            overrideCreateVideoFps = interpFps;
            if (Math.abs(interpFps - tf) > 0.25) {
              postResampleFps = tf;
            }
          }

          const reparsed = parseWorkflow(rawJson, objectInfo, { enabledNodeIds: effectiveEnabled });
          basePrompt = reparsed.prompt;
        }
      }
    }

    if (!basePrompt || typeof basePrompt !== 'object') {
      return res.status(400).json({ error: '缺少工作流 Prompt 数据' });
    }

    const count = Math.max(1, Math.min(parseInt(batchCount, 10) || 1, 10));
    const results = [];
    const warnings = [];
    for (let i = 0; i < count; i++) {
      const shouldRandomize = randomizeSeeds || i > 0;
      const finalPrompt = applyOverridesToPrompt(basePrompt, effectiveOverrides, {
        randomizeSeeds: shouldRandomize,
        objectInfo,
        autoInjectTriggers: Boolean(autoInjectTriggers),
        loraMetaMap,
        overrideCreateVideoFps
      });
      const queued = await comfy.queuePrompt(finalPrompt);
      results.push(queued);
      if (queued?.prompt_id) {
        recentJobs.unshift({
          promptId: queued.prompt_id,
          workflowName,
          status: 'running',
          startedAt: Date.now(),
          finishedAt: null,
          outputs: [],
          postResampleFps,
          error: null
        });
      }
      if (queued && queued.node_errors && Object.keys(queued.node_errors).length > 0) {
        for (const [nodeId, info] of Object.entries(queued.node_errors)) {
          for (const e of info.errors || []) {
            warnings.push(`节点 #${nodeId} [${info.class_type || ''}]: ${e.message || e.type}${e.details ? ` (${e.details})` : ''}`);
          }
        }
      }
    }
    persistJobs();

    res.json({ ok: true, count: results.length, results, warnings: [...new Set(warnings)] });
  } catch (err) {
    console.error('[Run Error]', err.message, err.details ? JSON.stringify(err.details) : '');
    res.status(err.status || 500).json({
      error: err.message || '提交工作流失败',
      details: err.details || null
    });
  }
});

// ========================
// K2 Editorial Studio Proxy Routes
// ========================
let k2ManifestCache = { data: null, fetchedAt: 0 };

// ========================
// K2 Combos Quick Library (persistent across devices)
// ========================
const K2_COMBOS_FILE = path.join(PROJECT_ROOT, 'data', 'k2_combos.json');

function getDefaultK2Combos() {
  return [
    {
      id: 'combo_changli_greenhouse',
      name: '长离 · 晨雾温室',
      charId: 'changli_(wuthering_waves)',
      charZh: '长离',
      motifId: 'k2x_ly_greenhouse',
      motifZh: '晨雾温室',
      motifThumb: 'thumbs/motifs/k2x_ly_greenhouse.webp',
      aspect: '9:16',
      costume: '自动（跟随母题）',
      item: '',
      notext: true,
      hairlock: true,
      loraOutfit: false,
      displayText: '',
      textMode: '全部替换',
      loras: null,
      createdAt: Date.now()
    },
    {
      id: 'combo_akagi_dawn',
      name: '赤城 · 晨曦水雾',
      charId: 'akagi_(azur_lane)',
      charZh: '赤城',
      motifId: 'k2s_cx_006',
      motifZh: '晨曦·水雾 01',
      motifThumb: 'thumbs/motifs/k2s_cx_006.webp',
      aspect: '2:3',
      costume: '自动（跟随母题）',
      item: '',
      notext: true,
      hairlock: true,
      loraOutfit: false,
      displayText: '',
      textMode: '全部替换',
      loras: null,
      createdAt: Date.now() - 1000
    },
    {
      id: 'combo_ganyu_greenhouse',
      name: '甘雨 · 晨雾温室',
      charId: 'ganyu_(genshin_impact)',
      charZh: '甘雨',
      motifId: 'k2x_ly_greenhouse',
      motifZh: '晨雾温室',
      motifThumb: 'thumbs/motifs/k2x_ly_greenhouse.webp',
      aspect: '3:4',
      costume: '自动（跟随母题）',
      item: '',
      notext: true,
      hairlock: true,
      loraOutfit: false,
      displayText: '',
      textMode: '全部替换',
      loras: null,
      createdAt: Date.now() - 2000
    },
    {
      id: 'combo_enterprise_still',
      name: '企业 · 静谧切片',
      charId: 'enterprise_(azur_lane)',
      charZh: '企业',
      motifId: 'k2x_still_section',
      motifZh: '静谧切片',
      motifThumb: 'thumbs/motifs/k2x_still_section.webp',
      aspect: '2:3',
      costume: '自动（跟随母题）',
      item: 'char:default',
      notext: true,
      hairlock: true,
      loraOutfit: false,
      displayText: '',
      textMode: '全部替换',
      loras: null,
      createdAt: Date.now() - 3000
    }
  ];
}

function loadK2Combos() {
  try {
    if (fs.existsSync(K2_COMBOS_FILE)) {
      const list = JSON.parse(fs.readFileSync(K2_COMBOS_FILE, 'utf8'));
      if (Array.isArray(list)) return list;
    }
  } catch {}
  const seeded = getDefaultK2Combos();
  saveK2Combos(seeded);
  return seeded;
}

function saveK2Combos(list) {
  const dataDir = path.dirname(K2_COMBOS_FILE);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(K2_COMBOS_FILE, JSON.stringify(list, null, 2), 'utf8');
}

app.get('/api/k2/combos', (req, res) => {
  res.json({ combos: loadK2Combos() });
});

app.post('/api/k2/combos', (req, res) => {
  const b = req.body || {};
  if (!b.charId && !b.motifId) {
    return res.status(400).json({ error: '缺少角色或母题信息' });
  }
  const list = loadK2Combos();
  const combo = {
    id: `combo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: String(b.name || `${b.charZh || b.charId} · ${b.motifZh || b.motifId}`).trim().slice(0, 60),
    charId: String(b.charId || ''),
    charZh: String(b.charZh || b.charId || ''),
    motifId: String(b.motifId || ''),
    motifZh: String(b.motifZh || b.motifId || ''),
    motifThumb: String(b.motifThumb || (b.motifId ? `thumbs/motifs/${b.motifId}.webp` : '')),
    aspect: String(b.aspect || '3:4'),
    costume: String(b.costume || '自动（跟随母题）'),
    item: String(b.item || ''),
    notext: Boolean(b.notext),
    hairlock: b.hairlock !== undefined ? Boolean(b.hairlock) : true,
    loraOutfit: Boolean(b.loraOutfit),
    displayText: String(b.displayText || ''),
    textMode: String(b.textMode || '全部替换'),
    override: String(b.override || ''),
    loras: Array.isArray(b.loras) ? b.loras : null,
    createdAt: Date.now()
  };
  list.unshift(combo);
  saveK2Combos(list);
  res.json({ ok: true, combo, combos: list });
});

app.delete('/api/k2/combos/:id', (req, res) => {
  const id = String(req.params.id || '');
  const list = loadK2Combos().filter((c) => c.id !== id);
  saveK2Combos(list);
  res.json({ ok: true, combos: list });
});

app.get('/api/k2/manifest', async (req, res) => {
  try {
    const now = Date.now();
    if (k2ManifestCache.data && now - k2ManifestCache.fetchedAt < 30_000 && req.query.force !== '1') {
      return res.json(k2ManifestCache.data);
    }
    const data = await comfy.fetchJson('/k2ed/manifest', {}, 10000);
    k2ManifestCache = { data, fetchedAt: now };
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: `K2 工作室连接失败（请确认 ComfyUI 已启动）：${err.message}` });
  }
});

app.get('/api/k2/chars', async (req, res) => {
  try {
    const qs = new URLSearchParams({
      q: String(req.query.q || ''),
      work: String(req.query.work || ''),
      offset: String(req.query.offset || '0'),
      limit: String(req.query.limit || '48')
    }).toString();
    const data = await comfy.fetchJson(`/k2ed/chars?${qs}`, {}, 10000);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/k2/outfits', async (req, res) => {
  try {
    const charId = String(req.query.char || '');
    const data = await comfy.fetchJson(`/k2ed/outfits?char=${encodeURIComponent(charId)}`, {}, 10000);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/k2/favs', async (req, res) => {
  try {
    res.json(await comfy.fetchJson('/k2ed/favs', {}, 8000));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/k2/favs', async (req, res) => {
  try {
    const data = await comfy.fetchJson(
      '/k2ed/favs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body || {})
      },
      8000
    );
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/k2/build', async (req, res) => {
  try {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query || {})) {
      if (v !== undefined && v !== null) params.set(k, String(v));
    }
    const data = await comfy.fetchJson(`/k2ed/build?${params.toString()}`, {}, 10000);
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/k2/thumb/*', async (req, res) => {
  try {
    const tail = req.params[0] || '';
    const upstream = await fetch(`${comfy.getBaseUrl()}/k2ed/thumb/${tail}`);
    if (!upstream.ok) return res.status(upstream.status).end();
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(404).end();
  }
});

// ========================
// File Upload to Arbitrary Local Directory & ComfyUI Input
// ========================
const fileDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const current = getConfig();
      const targetDir = req.query.dir ? normalizeWinPath(String(req.query.dir)) : current.comfyInputDir;
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      cb(null, targetDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    try {
      const current = getConfig();
      const targetDir = req.query.dir ? normalizeWinPath(String(req.query.dir)) : current.comfyInputDir;
      const overwrite = req.query.overwrite === 'true' || req.query.overwrite === '1';
      const safeName = decodeUploadedFilename(file.originalname);
      const uniquePath = getUniqueFilePath(targetDir, safeName, overwrite);
      cb(null, path.basename(uniquePath));
    } catch (err) {
      cb(err);
    }
  }
});

const uploadToDisk = multer({
  storage: fileDiskStorage,
  limits: {
    fileSize: 4 * 1024 * 1024 * 1024 // Up to 4GB streaming upload
  }
});

app.post('/api/files/upload', uploadToDisk.array('files', 50), (req, res) => {
  const uploaded = (req.files || []).map((f) => ({
    name: f.filename,
    path: f.path,
    size: f.size
  }));
  res.json({ ok: true, uploaded });
});

// Upload file directly to ComfyUI input folder (or copy from local PC path)
app.post('/api/comfy/input/from-local', (req, res) => {
  try {
    const { localPath, overwrite = false } = req.body || {};
    const result = copyFileToComfyInput(localPath, Boolean(overwrite));
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/comfy/input/upload', (req, res, next) => {
  req.query.dir = getConfig().comfyInputDir;
  next();
}, uploadToDisk.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '未收到上传文件' });
  }
  res.json({
    ok: true,
    comfyName: req.file.filename,
    path: req.file.path,
    size: req.file.size
  });
});

// Save finger-painted alpha mask PNG straight into ComfyUI input folder
// Supports lossless full-resolution RGB preservation via Pillow when maskDataUrl + source image are provided
app.post('/api/comfy/input/upload-mask', (req, res) => {
  try {
    const { dataUrl, maskDataUrl, sourceComfyName, sourceLocalPath, filename } = req.body || {};
    const inputDir = getConfig().comfyInputDir;
    if (!fs.existsSync(inputDir)) fs.mkdirSync(inputDir, { recursive: true });
    const safeBase = decodeUploadedFilename(filename || `inpaint_mask_${Date.now()}.png`).replace(/\.[^.]+$/, '') + '.png';
    const dest = getUniqueFilePath(inputDir, safeBase, false);

    // Preferred path: merge untouched full-res original RGB + straight unassociated alpha mask via Pillow
    let resolvedSrc = '';
    if (sourceLocalPath) {
      try {
        const cand = normalizeWinPath(String(sourceLocalPath));
        if (cand && fs.existsSync(cand)) resolvedSrc = cand;
      } catch {}
    }
    if (!resolvedSrc && sourceComfyName) {
      const cand = path.join(inputDir, path.basename(String(sourceComfyName)));
      if (fs.existsSync(cand)) resolvedSrc = cand;
    }

    const pyExe = getComfyPythonExe();
    if (maskDataUrl && typeof maskDataUrl === 'string' && maskDataUrl.includes('base64,') && resolvedSrc && pyExe && fs.existsSync(pyExe)) {
      const tmpMask = `${dest}.masktmp.png`;
      try {
        const maskBuf = Buffer.from(maskDataUrl.split('base64,')[1], 'base64');
        fs.writeFileSync(tmpMask, maskBuf);
        const pyCode = [
          'import sys',
          'from PIL import Image, ImageOps',
          'base = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")',
          'stroke = Image.open(sys.argv[2]).convert("RGBA").resize(base.size, Image.Resampling.BILINEAR)',
          'inv_alpha = stroke.getchannel("A").point(lambda v: 255 - v)',
          'rgba = base.convert("RGBA")',
          'rgba.putalpha(inv_alpha)',
          'rgba.save(sys.argv[3], "PNG", compress_level=3)'
        ].join('\n');
        execFileSync(pyExe, ['-c', pyCode, resolvedSrc, tmpMask, dest], { windowsHide: true, timeout: 25000 });
        const st = fs.statSync(dest);
        return res.json({ ok: true, comfyName: path.basename(dest), path: dest, size: st.size, losslessRgb: true });
      } catch (pyErr) {
        console.warn('[upload-mask] Pillow lossless merge failed, falling back to dataUrl:', pyErr.message);
        try { if (fs.existsSync(dest)) fs.unlinkSync(dest); } catch {}
      } finally {
        try { if (fs.existsSync(tmpMask)) fs.unlinkSync(tmpMask); } catch {}
      }
    }

    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes('base64,')) {
      return res.status(400).json({ error: '无效的蒙版图片数据' });
    }
    const base64 = dataUrl.split('base64,')[1];
    const buf = Buffer.from(base64, 'base64');
    fs.writeFileSync(dest, buf);
    res.json({ ok: true, comfyName: path.basename(dest), path: dest, size: buf.length, losslessRgb: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Read ComfyUI embedded prompt & workflow metadata from a local PNG file
app.get('/api/files/metadata', async (req, res) => {
  try {
    const resolved = normalizeWinPath(String(req.query.path || ''));
    if (!resolved || !fs.existsSync(resolved)) {
      return res.status(404).json({ error: '文件不存在' });
    }
    const meta = extractComfyMetadata(resolved);
    res.json(meta);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ========================
// Local File Manager Routes (Full PC Disk Access)
// ========================
app.get('/api/files/drives', (req, res) => {
  res.json({ drives: listDrives(), bookmarks: getConfig().bookmarks || [] });
});

app.get('/api/files/list', (req, res) => {
  try {
    const targetPath = req.query.path ? String(req.query.path) : getConfig().comfyOutputDir;
    const data = listDirectory(targetPath, {
      query: req.query.q || '',
      sort: req.query.sort || 'name',
      order: req.query.order || 'asc',
      showHidden: req.query.hidden === '1',
      filterCategory: req.query.category || '',
      offset: req.query.offset || 0,
      limit: req.query.limit || 60
    });
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// High-speed WebP thumbnail & HD preview endpoint (cached on disk, ~50-1000x smaller than raw PNGs!)
app.get('/api/files/thumb', async (req, res) => {
  const rawPath = normalizeWinPath(String(req.query.path || ''));
  const width = parseInt(String(req.query.w || '240'), 10) || 240;
  const qParam = req.query.q ? parseInt(String(req.query.q), 10) : null;
  if (!rawPath || !fs.existsSync(rawPath)) {
    return res.status(404).end();
  }
  try {
    const thumb = await thumbWorker.getOrCreateThumb(rawPath, width, qParam || null);
    if (req.headers['if-none-match'] === thumb.etag) {
      return res.status(304).end();
    }
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('ETag', thumb.etag);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    fs.createReadStream(thumb.path).pipe(res);
  } catch {
    if (/\.(mp4|mov|webm|mkv|avi)$/i.test(rawPath)) {
      return res.status(404).end();
    }
    // Graceful fallback to original image file
    streamFileResponse(req, res, rawPath, false);
  }
});

// Fast-start 720p MP4 preview for large videos (>4MB) on mobile cellular
app.get('/api/files/video-preview', async (req, res) => {
  const rawPath = normalizeWinPath(String(req.query.path || ''));
  if (!rawPath || !fs.existsSync(rawPath)) {
    return res.status(404).end();
  }
  try {
    const prev = await thumbWorker.getOrCreateVideoPreview(rawPath);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Preview-Original', prev.isOriginal ? '1' : '0');
    streamFileResponse(req, res, prev.path, false);
  } catch {
    streamFileResponse(req, res, rawPath, false);
  }
});

app.get('/api/files/raw', (req, res) => {
  const filePath = String(req.query.path || '');
  const download = req.query.download === '1';
  if (!download) {
    res.setHeader('Cache-Control', 'private, max-age=3600');
  }
  streamFileResponse(req, res, filePath, download);
});

app.get('/api/files/text', (req, res) => {
  try {
    const resolved = normalizeWinPath(String(req.query.path || ''));
    if (!fs.existsSync(resolved)) return res.status(404).json({ error: '文件不存在' });
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) return res.status(400).json({ error: '不能读取文件夹' });
    const maxBytes = 512 * 1024;
    const fd = fs.openSync(resolved, 'r');
    const len = Math.min(stat.size, maxBytes);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, 0);
    fs.closeSync(fd);
    res.json({
      path: resolved,
      size: stat.size,
      truncated: stat.size > maxBytes,
      content: buf.toString('utf8')
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/files/text', (req, res) => {
  try {
    const { path: filePath, content } = req.body || {};
    const resolved = normalizeWinPath(filePath);
    if (!resolved) return res.status(400).json({ error: '路径无效' });
    fs.writeFileSync(resolved, String(content ?? ''), 'utf8');
    res.json({ ok: true, path: resolved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/files/mkdir', (req, res) => {
  try {
    const { parentPath, name } = req.body || {};
    const result = createFolder(parentPath, name);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/files/rename', (req, res) => {
  try {
    const { path: targetPath, newName } = req.body || {};
    const result = renameItem(targetPath, newName);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/files/delete', (req, res) => {
  try {
    const { path: targetPath } = req.body || {};
    const result = deleteItem(targetPath);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/gallery/local', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '80', 10) || 80, 200);
  res.json({ items: listLocalOutputs(limit) });
});

// ========================
// Tela Bare-Metal Engine Control Routes
// ========================
function getTelaConfig() {
  const c = getConfig();
  const base = String(c.telaUrl || 'http://127.0.0.1:8765').replace(/\/+$/, '');
  const exe = String(c.telaExe || '');
  const preset = String(c.telaPreset || 'my-h3');
  return { base, exe, preset };
}

let telaHealthInFlight = null;

async function pingTelaHealth(base, timeoutMs = 900) {
  if (telaHealthInFlight) return telaHealthInFlight;
  telaHealthInFlight = (async () => {
    try {
      const res = await fetchWithTimeout(`${base}/health`, {}, timeoutMs);
      if (!res.ok) return { online: false };
      let data = {};
      try { data = await res.json(); } catch {}
      return { online: true, data };
    } catch {
      return { online: false };
    } finally {
      telaHealthInFlight = null;
    }
  })();
  return telaHealthInFlight;
}

app.get('/api/tela/status', async (req, res) => {
  const { base, exe, preset } = getTelaConfig();
  const configured = Boolean(exe && fs.existsSync(exe));
  const health = await pingTelaHealth(base, 900);
  res.json({ ok: true, configured, online: health.online, url: base, preset, health: health.data || null });
});

app.post('/api/tela/launch', async (req, res) => {
  const { base, exe, preset } = getTelaConfig();
  if (!exe || !fs.existsSync(exe)) {
    return res.status(400).json({ error: '未在 config.json 中配置有效的 telaExe 路径' });
  }
  const already = await pingTelaHealth(base, 900);
  if (already.online) {
    return res.json({ ok: true, alreadyRunning: true, url: base });
  }
  // Free ComfyUI VRAM only if online, and cap wait at 700ms so launch never stalls!
  if (comfy.online) {
    await fastRace(comfy.freeMemory(true, 10000), 700);
  }
  try {
    const u = new URL(base);
    const listen = `${u.hostname}:${u.port || '8765'}`;
    const extraEnv = getConfig().telaEnv || {};
    const child = spawn(exe, ['serve', '--preset', preset, '--listen', listen], {
      cwd: path.dirname(exe),
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: { ...process.env, ...extraEnv }
    });
    child.unref();
    res.json({ ok: true, pid: child.pid, url: base, preset });
  } catch (err) {
    res.status(500).json({ error: `启动 Tela 失败：${err.message}` });
  }
});

app.post('/api/tela/free', async (req, res) => {
  const { base } = getTelaConfig();
  const health = await pingTelaHealth(base, 900);
  if (!health.online) {
    return res.status(503).json({ error: 'Tela 引擎未运行' });
  }
  if (health.data && health.data.jobs_in_progress > 0) {
    return res.status(409).json({ error: 'Tela 正在渲染视频，请等待完成或先停止/取消后再释放显存' });
  }
  const bg = fetchWithTimeout(`${base}/free`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  }, 12000).then(async (r) => {
    const txt = await r.text();
    if (!r.ok) throw new Error(txt || `HTTP ${r.status}`);
    return { status: r.status, body: txt };
  });
  const outcome = await fastRace(bg, 1500);
  if (!outcome.ok) {
    return res.status(503).json({ error: `释放 Tela 显存失败：${outcome.error?.message || '未知错误'}` });
  }
  res.json({ ok: true, pending: Boolean(outcome.pending) });
});

app.post('/api/tela/stop', async (req, res) => {
  await killProcessByName('tela.exe');
  // Also mark any in-flight Tela jobs as cancelled
  let changed = false;
  for (const j of telaJobs) {
    if (j.status === 'queued' || j.status === 'in_progress') {
      j.status = 'cancelled';
      j.error = 'Tela 引擎已停止';
      j.finishedAt = Date.now();
      changed = true;
    }
  }
  if (changed) {
    persistTelaJobs();
    broadcast({ type: 'tela_jobs_refresh' });
  }
  res.json({ ok: true });
});

// ========================
// Standalone Tela Direct Render Jobs (No ComfyUI Required!)
// ========================
const TELA_JOBS_FILE = path.join(PROJECT_ROOT, 'data', 'tela_jobs.json');
let telaJobs = [];
try {
  if (fs.existsSync(TELA_JOBS_FILE)) {
    telaJobs = JSON.parse(fs.readFileSync(TELA_JOBS_FILE, 'utf8'));
    if (!Array.isArray(telaJobs)) telaJobs = [];
  }
} catch { telaJobs = []; }

const activeTelaPollers = new Set();

function persistTelaJobs() {
  try {
    telaJobs = telaJobs.slice(0, 30);
    fs.writeFileSync(TELA_JOBS_FILE, JSON.stringify(telaJobs, null, 2), 'utf8');
  } catch {}
}

function getTelaOutputDir() {
  const c = getConfig();
  const envOut = c.telaEnv && c.telaEnv.TELA_OUTPUT_DIR;
  if (envOut) return envOut;
  if (c.comfyOutputDir) return path.join(c.comfyOutputDir, 'video', 'Tela');
  return path.join(PROJECT_ROOT, 'data', 'tela-output');
}

function resolveTelaInputImage({ localPath, comfyName }) {
  if (localPath) {
    const resolved = normalizeWinPath(String(localPath));
    if (resolved && fs.existsSync(resolved)) return resolved;
  }
  if (comfyName) {
    const inputDir = getConfig().comfyInputDir;
    if (inputDir) {
      const candidate = path.join(inputDir, String(comfyName));
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function getImageDimensions(filePath) {
  return new Promise((resolve) => {
    const py = getConfig().comfyPythonExe;
    if (!py || !fs.existsSync(py)) return resolve(null);
    const code = 'import sys,json; from PIL import Image; im=Image.open(sys.argv[1]); print(json.dumps({"width":im.width,"height":im.height}))';
    execFile(py, ['-c', code, filePath], { windowsHide: true, timeout: 10000 }, (err, stdout) => {
      if (err) return resolve(null);
      try { resolve(JSON.parse(String(stdout || '').trim())); } catch { resolve(null); }
    });
  });
}

function recommendH3Size(w, h) {
  if (!w || !h) return '832x480';
  const targetArea = 832 * 480; // ~0.4 MP, sweet spot for RTX 4060 8GB
  const ratio = w / h;
  let rh = Math.sqrt(targetArea / ratio);
  let rw = rh * ratio;
  rw = Math.max(256, Math.min(1280, Math.round(rw / 32) * 32));
  rh = Math.max(256, Math.min(1280, Math.round(rh / 32) * 32));
  return `${rw}x${rh}`;
}

function encodeImageToPngDataUri(filePath) {
  return new Promise((resolve, reject) => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.png') {
      try {
        const buf = fs.readFileSync(filePath);
        return resolve('data:image/png;base64,' + buf.toString('base64'));
      } catch (err) {
        return reject(err);
      }
    }
    const py = getConfig().comfyPythonExe;
    if (py && fs.existsSync(py)) {
      const code = 'import sys,io,base64; from PIL import Image,ImageOps; im=ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB"); b=io.BytesIO(); im.save(b,"PNG"); sys.stdout.write("data:image/png;base64,"+base64.b64encode(b.getvalue()).decode("ascii"))';
      execFile(py, ['-c', code, filePath], { windowsHide: true, timeout: 20000, maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
        if (err || !stdout) return reject(err || new Error('图片转换 PNG 失败'));
        resolve(String(stdout).trim());
      });
      return;
    }
    try {
      const buf = fs.readFileSync(filePath);
      const mime = ext === '.webp' ? 'image/webp' : 'image/jpeg';
      resolve(`data:${mime};base64,` + buf.toString('base64'));
    } catch (err) {
      reject(err);
    }
  });
}

function buildUniqueTelaOutputPath(mode, seed) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dayDir = path.join(getTelaOutputDir(), `${y}-${m}-${d}`);
  if (!fs.existsSync(dayDir)) fs.mkdirSync(dayDir, { recursive: true });
  const tag = mode === 'i2v' ? 'Tela_I2V' : 'Tela_T2V';
  const baseName = `${tag}_${hh}${mm}${ss}_s${seed}.mp4`;
  return getUniqueFilePath(dayDir, baseName, false);
}

async function pollTelaJob(job) {
  if (!job || !job.telaId || activeTelaPollers.has(job.id)) return;
  activeTelaPollers.add(job.id);
  const { base } = getTelaConfig();
  try {
    while (job.status === 'queued' || job.status === 'in_progress') {
      await new Promise((r) => setTimeout(r, 1200));
      if (job.status === 'cancelled') break;
      let st;
      try {
        const res = await fetch(`${base}/v1/videos/${job.telaId}`);
        if (!res.ok) {
          if (res.status === 404) {
            job.status = 'failed';
            job.error = 'Tela 中已找不到该任务（引擎可能已重启）';
            job.finishedAt = Date.now();
            break;
          }
          continue;
        }
        st = await res.json();
      } catch {
        // Transient poll error; check if engine went away
        const ping = await pingTelaHealth(base);
        if (!ping.online) {
          job.status = 'failed';
          job.error = 'Tela 引擎已断开或停止';
          job.finishedAt = Date.now();
          break;
        }
        continue;
      }

      job.status = st.status || job.status;
      job.progress = Number(st.progress || 0);
      job.elapsedS = Number(st.elapsed_s || 0);
      if (st.status === 'failed') {
        job.error = (st.error && st.error.message) || 'Tela 生成失败';
        job.finishedAt = Date.now();
        persistTelaJobs();
        broadcast({ type: 'tela_job_update', job });
        try { await fetch(`${base}/v1/videos/${job.telaId}`, { method: 'DELETE' }); } catch {}
        break;
      }

      if (st.status === 'completed') {
        const dl = await fetch(`${base}/v1/videos/${job.telaId}/content`);
        if (!dl.ok) {
          throw new Error(`下载 Tela 成片失败 (HTTP ${dl.status})`);
        }
        const buf = Buffer.from(await dl.arrayBuffer());
        const outPath = buildUniqueTelaOutputPath(job.mode, job.seed);
        fs.writeFileSync(outPath, buf);
        job.outputPath = outPath;
        job.filename = path.basename(outPath);
        job.fileSize = buf.length;
        job.progress = 100;
        job.finishedAt = Date.now();
        persistTelaJobs();
        // Clean up temporary MP4 in Tela to save disk/memory
        try { await fetch(`${base}/v1/videos/${job.telaId}`, { method: 'DELETE' }); } catch {}
        try { thumbWorker.prewarmFile(outPath); } catch {}
        // Sync into recentJobs so Gallery & completion notifications pick it up seamlessly
        recentJobs.unshift({
          promptId: job.id,
          workflowName: job.mode === 'i2v' ? 'Tela-图生视频' : 'Tela-文生视频',
          status: 'completed',
          createdAt: job.createdAt,
          finishedAt: job.finishedAt,
          outputs: [{ filename: job.filename, subfolder: '', type: 'output', localPath: outPath, kind: 'video' }]
        });
        persistJobs();
        broadcast({ type: 'tela_job_done', job });
        broadcast({ type: 'execution_done', promptId: job.id });
        break;
      }

      persistTelaJobs();
      broadcast({ type: 'tela_job_update', job });
    }
  } catch (err) {
    job.status = 'failed';
    job.error = err.message || '未知错误';
    job.finishedAt = Date.now();
    persistTelaJobs();
    broadcast({ type: 'tela_job_update', job });
  } finally {
    activeTelaPollers.delete(job.id);
  }
}

app.get('/api/tela/image-size', async (req, res) => {
  const filePath = resolveTelaInputImage({
    localPath: req.query.path ? String(req.query.path) : '',
    comfyName: req.query.comfyName ? String(req.query.comfyName) : ''
  });
  if (!filePath) return res.status(404).json({ error: '图片不存在' });
  const dims = await getImageDimensions(filePath);
  if (!dims) return res.json({ ok: false, path: filePath });
  res.json({
    ok: true,
    path: filePath,
    width: dims.width,
    height: dims.height,
    recommendedSize: recommendH3Size(dims.width, dims.height)
  });
});

app.get('/api/tela/jobs', (req, res) => {
  res.json({ ok: true, jobs: telaJobs });
});

app.post('/api/tela/render', async (req, res) => {
  const { base } = getTelaConfig();
  const health = await pingTelaHealth(base);
  if (!health.online) {
    return res.status(503).json({ error: 'Tela 引擎尚未启动，请先点击上方「启动 Tela 引擎」' });
  }
  if (health.data && health.data.ready === false) {
    return res.status(503).json({ error: 'Tela 正在加载模型权重，请稍等约 20~30 秒显示「已就绪」后再点运行' });
  }

  try {
    const body = req.body || {};
    const mode = body.mode === 'i2v' ? 'i2v' : 't2v';
    const prompt = String(body.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ error: '请先输入视频提示词' });
    }
    const promptNeg = String(body.promptNeg || '').trim();
    const size = /^\d+x\d+$/i.test(String(body.size || '').trim()) ? String(body.size).trim().toLowerCase() : '832x480';
    const frames = Math.max(17, Math.min(241, parseInt(body.frames, 10) || 73));
    const seed = body.seed === -1 || body.seed === undefined || body.seed === null || body.seed === ''
      ? Math.floor(Math.random() * 2147483647)
      : Math.max(0, parseInt(body.seed, 10) || 0);
    const audio = (body.audio === 'off' || body.audio === 'none') ? 'none' : 'generate';

    const payload = { prompt, size, frames, seed, audio };
    if (promptNeg) payload.prompt_neg = promptNeg;

    let imageLabel = '';
    if (mode === 'i2v') {
      const imgPath = resolveTelaInputImage({ localPath: body.imagePath, comfyName: body.comfyName });
      if (!imgPath) {
        return res.status(400).json({ error: '图生视频模式请先选择或上传一张首帧图片' });
      }
      payload['first-frame'] = await encodeImageToPngDataUri(imgPath);
      imageLabel = path.basename(imgPath);
    }

    const r = await fetch(`${base}/v1/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const text = await r.text();
    let remote = {};
    try { remote = JSON.parse(text); } catch {}
    if (!r.ok) {
      const msg = (remote.error && remote.error.message) || text || `HTTP ${r.status}`;
      return res.status(r.status >= 400 && r.status < 600 ? r.status : 500).json({ error: `Tela 拒收任务：${msg}` });
    }

    const job = {
      id: `tela_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      telaId: remote.id,
      mode,
      prompt,
      promptNeg,
      size,
      frames,
      seed,
      audio,
      imageName: imageLabel,
      status: remote.status || 'queued',
      progress: Number(remote.progress || 0),
      elapsedS: 0,
      error: null,
      createdAt: Date.now(),
      finishedAt: null,
      outputPath: null,
      filename: null,
      fileSize: 0
    };
    telaJobs.unshift(job);
    persistTelaJobs();
    broadcast({ type: 'tela_job_update', job });
    pollTelaJob(job);

    res.json({ ok: true, job });
  } catch (err) {
    res.status(500).json({ error: err.message || '提交 Tela 任务失败' });
  }
});

app.post('/api/tela/jobs/:id/cancel', (req, res) => {
  const { base } = getTelaConfig();
  const job = telaJobs.find((j) => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: '任务不存在' });
  job.status = 'cancelled';
  job.error = '已手动取消';
  job.finishedAt = Date.now();
  persistTelaJobs();
  broadcast({ type: 'tela_job_update', job });
  // Fire DELETE asynchronously with short timeout so cancel responds instantly
  if (job.telaId) {
    fetchWithTimeout(`${base}/v1/videos/${job.telaId}`, { method: 'DELETE' }, 2000).catch(() => {});
  }
  res.json({ ok: true, job });
});

// ========================
// GitHub Sync / Self-Update Routes
// ========================
function runGit(args, timeout = 30000) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: PROJECT_ROOT, windowsHide: true, timeout, encoding: 'utf8' }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message || 'git failed').trim();
        return reject(new Error(msg));
      }
      resolve({ stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
    });
  });
}

app.get('/api/git/status', async (req, res) => {
  try {
    const [branchR, logR, remoteR, statusR] = await Promise.all([
      runGit(['rev-parse', '--abbrev-ref', 'HEAD']),
      runGit(['log', '-1', '--pretty=format:%h|%s|%ci']),
      runGit(['remote', 'get-url', 'origin']).catch(() => ({ stdout: '' })),
      runGit(['status', '--porcelain'])
    ]);
    const [commit = '', subject = '', date = ''] = logR.stdout.split('|');
    res.json({
      ok: true,
      branch: branchR.stdout,
      commit,
      subject,
      date,
      remote: remoteR.stdout,
      dirty: Boolean(statusR.stdout)
    });
  } catch (err) {
    res.json({ ok: false, error: err.message });
  }
});

app.post('/api/git/pull', async (req, res) => {
  try {
    const before = (await runGit(['rev-parse', '--short', 'HEAD'])).stdout;
    const pullRes = await runGit(['pull', '--rebase', '--autostash', 'origin', 'main'], 45000);
    const after = (await runGit(['rev-parse', '--short', 'HEAD'])).stdout;
    const updated = before !== after;
    const forceRestart = Boolean(req.body?.forceRestart);
    const shouldRestart = updated || forceRestart;
    const outText = [pullRes.stdout, pullRes.stderr].filter(Boolean).join('\n') || 'Already up to date.';

    res.json({
      ok: true,
      updated,
      restarting: shouldRestart,
      before,
      after,
      output: outText
    });

    if (shouldRestart) {
      setTimeout(() => {
        console.log(`[GitSync] Updated ${before} -> ${after}, exiting for watchdog restart...`);
        process.exit(0);
      }, 700);
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ========================
// Static PWA Frontend
// ========================
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
app.use(express.static(PUBLIC_DIR));

app.use((req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[Error]', err);
  res.status(500).json({ error: err.message || '服务器内部错误' });
});

server.listen(cfg.port, cfg.host, () => {
  const net = getNetworkAddresses();
  console.log('====================================================');
  console.log('  ComfyUI Mobile Hub 已启动 (iPhone 移动控制中心)');
  console.log('====================================================');
  console.log(`  本机访问:   http://127.0.0.1:${cfg.port}`);
  for (const item of net.lan) {
    console.log(`  局域网访问: http://${item.ip}:${cfg.port}  (${item.interface})`);
  }
  for (const item of net.tailscale) {
    console.log(`  远程访问:   http://${item.ip}:${cfg.port}  (Tailscale)`);
  }
  if (cfg.auth && cfg.auth.initialPasswordHint) {
    console.log('----------------------------------------------------');
    console.log(`  初始登录密码: ${cfg.auth.initialPasswordHint}`);
    console.log('  (登录后可在手机端「控制 -> 修改登录密码」中自定义)');
  }
  console.log('====================================================');
});
