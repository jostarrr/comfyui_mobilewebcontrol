const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const { getConfig } = require('./config');
const { loadOfflineObjectInfo } = require('./workflowConverter');

function formatComfyError(parsed, status) {
  const lines = [];
  if (parsed && parsed.error) {
    const mainMsg = typeof parsed.error === 'string' ? parsed.error : parsed.error.message || parsed.error.type;
    if (mainMsg) lines.push(mainMsg);
    if (parsed.error.details) lines.push(String(parsed.error.details));
  }
  if (parsed && parsed.node_errors && typeof parsed.node_errors === 'object') {
    for (const [nodeId, info] of Object.entries(parsed.node_errors)) {
      const cls = info.class_type || '节点';
      const errs = Array.isArray(info.errors) ? info.errors : [];
      for (const e of errs) {
        const msg = e.message || e.type || '参数错误';
        const det = e.details ? ` (${e.details})` : '';
        lines.push(`节点 #${nodeId} [${cls}]: ${msg}${det}`);
      }
    }
  }
  return lines.length > 0 ? lines.join('\n') : `ComfyUI HTTP ${status}`;
}

class ComfyClient {
  constructor(broadcastFn) {
    this.broadcast = broadcastFn;
    this.clientId = `mobile-hub-${crypto.randomBytes(6).toString('hex')}`;
    this.ws = null;
    this.online = false;
    this.objectInfoCache = null;
    this.objectInfoFetchedAt = 0;
    this.objectInfoVersion = 0;
    this.objectInfoSource = 'empty';
    this._objectInfoInFlight = null;
    this.liveState = {
      online: false,
      queueRemaining: 0,
      executingNode: null,
      executingNodeTitle: null,
      promptId: null,
      progressValue: 0,
      progressMax: 0,
      lastPreviewDataUrl: null,
      lastError: null,
      lastFinishedOutputs: []
    };
    this.nodeTitleMap = {};
    this.reconnectTimer = null;
    this.healthTimer = null;
    this._statsInFlight = null;
  }

  getBaseUrl() {
    const cfg = getConfig();
    return (cfg.comfyUrl || 'http://127.0.0.1:8188').replace(/\/+$/, '');
  }

  getWsUrl() {
    const httpUrl = this.getBaseUrl();
    const wsBase = httpUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/ws?clientId=${encodeURIComponent(this.clientId)}`;
  }

  start() {
    this.connectWs();
    this.healthTimer = setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.connectWs();
      }
    }, 5000);
  }

  connectWs() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.on('open', () => {
        this.online = true;
        this.liveState.online = true;
        this.liveState.lastError = null;
        this.broadcast({ type: 'comfy_status', state: this.liveState });
        // Refresh /object_info in background as soon as ComfyUI connects so model lists never stay stale
        this.getObjectInfo(true).catch(() => {});
      });

      ws.on('message', (data, isBinary) => {
        if (isBinary) {
          // ComfyUI binary preview frame: first 8 bytes are [type(4), format(4)], followed by JPEG/PNG
          const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
          if (buf.length > 8) {
            const eventType = buf.readUInt32BE(0);
            const format = buf.readUInt32BE(4);
            if (eventType === 1) {
              const mime = format === 2 ? 'image/png' : 'image/jpeg';
              const dataUrl = `data:${mime};base64,${buf.subarray(8).toString('base64')}`;
              this.liveState.lastPreviewDataUrl = dataUrl;
              this.broadcast({ type: 'preview', dataUrl });
            }
          }
          return;
        }

        try {
          const msg = JSON.parse(data.toString('utf8'));
          this.handleComfyEvent(msg);
        } catch {
          // ignore malformed event
        }
      });

      ws.on('close', () => {
        const wasOnline = this.online;
        this.online = false;
        this.liveState.online = false;
        this.liveState.executingNode = null;
        this.liveState.progressValue = 0;
        this.liveState.progressMax = 0;
        if (wasOnline) {
          this.broadcast({ type: 'comfy_status', state: this.liveState });
        }
      });

      ws.on('error', () => {
        // Handled by close
      });
    } catch {
      this.online = false;
    }
  }

  handleComfyEvent(msg) {
    const { type, data } = msg;
    if (type === 'status' && data && data.status && data.status.exec_info) {
      this.liveState.queueRemaining = data.status.exec_info.queue_remaining || 0;
      this.broadcast({ type: 'comfy_status', state: this.liveState });
    } else if (type === 'execution_start' && data) {
      this.liveState.promptId = data.prompt_id || null;
      this.liveState.lastError = null;
      this.liveState.progressValue = 0;
      this.liveState.progressMax = 0;
      this.broadcast({ type: 'comfy_status', state: this.liveState });
    } else if (type === 'executing' && data) {
      this.liveState.promptId = data.prompt_id || this.liveState.promptId;
      this.liveState.executingNode = data.node || null;
      this.liveState.executingNodeTitle = data.node ? this.nodeTitleMap[data.node] || `节点 #${data.node}` : null;
      if (data.node === null) {
        // Execution finished
        this.liveState.progressValue = 0;
        this.liveState.progressMax = 0;
        this.broadcast({ type: 'execution_done', promptId: data.prompt_id });
      }
      this.broadcast({ type: 'comfy_status', state: this.liveState });
    } else if (type === 'progress' && data) {
      this.liveState.progressValue = data.value || 0;
      this.liveState.progressMax = data.max || 0;
      this.broadcast({
        type: 'progress',
        value: this.liveState.progressValue,
        max: this.liveState.progressMax,
        node: data.node || this.liveState.executingNode,
        nodeTitle: this.liveState.executingNodeTitle
      });
    } else if (type === 'executed' && data) {
      const outputs = [];
      const isVideoFile = (item) => /\.(mp4|webm|mov|mkv|avi)$/i.test(String(item?.filename || ''));
      if (data.output && Array.isArray(data.output.images)) {
        for (const img of data.output.images) {
          outputs.push({ ...img, kind: isVideoFile(img) ? 'video' : 'image', promptId: data.prompt_id });
        }
      }
      if (data.output && Array.isArray(data.output.videos)) {
        for (const vid of data.output.videos) {
          outputs.push({ ...vid, kind: 'video', promptId: data.prompt_id });
        }
      }
      if (data.output && Array.isArray(data.output.gifs)) {
        for (const gif of data.output.gifs) {
          outputs.push({ ...gif, kind: 'video', promptId: data.prompt_id });
        }
      }
      if (outputs.length > 0) {
        this.liveState.lastFinishedOutputs = outputs.concat(this.liveState.lastFinishedOutputs).slice(0, 30);
        this.broadcast({ type: 'executed_outputs', outputs, promptId: data.prompt_id });
      }
    } else if (type === 'execution_error' && data) {
      this.liveState.lastError = data.exception_message || '执行出错';
      this.liveState.executingNode = null;
      this.broadcast({ type: 'execution_error', error: data });
      this.broadcast({ type: 'comfy_status', state: this.liveState });
    }
  }

  async fetchJson(endpoint, options = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.getBaseUrl()}${endpoint}`, {
        ...options,
        signal: controller.signal
      });
      const text = await res.text();
      let parsed = null;
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        parsed = { raw: text };
      }
      if (!res.ok) {
        const err = new Error(formatComfyError(parsed, res.status));
        err.status = res.status;
        err.details = parsed;
        throw err;
      }
      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }

  async getSystemStats(timeoutMs = 1500) {
    if (this._statsInFlight) return this._statsInFlight;
    this._statsInFlight = (async () => {
      try {
        const stats = await this.fetchJson('/system_stats', {}, timeoutMs);
        this.online = true;
        this.liveState.online = true;
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.connectWs();
        }
        return { online: true, stats, liveState: this.liveState };
      } catch {
        this.online = false;
        this.liveState.online = false;
        return { online: false, stats: null, liveState: this.liveState };
      } finally {
        this._statsInFlight = null;
      }
    })();
    return this._statsInFlight;
  }

  _saveObjectInfoToDisk(data) {
    try {
      const cfg = getConfig();
      const target = cfg.objectInfoCachePath;
      if (!target || !data || typeof data !== 'object' || Object.keys(data).length === 0) return;
      const dir = path.dirname(target);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, target);
    } catch {}
  }

  async _fetchLiveObjectInfo(timeoutMs = 12000) {
    if (this._objectInfoInFlight) return this._objectInfoInFlight;
    this._objectInfoInFlight = (async () => {
      try {
        const live = await this.fetchJson('/object_info', {}, timeoutMs);
        if (live && typeof live === 'object' && Object.keys(live).length > 0) {
          const prevSource = this.objectInfoSource;
          this.objectInfoCache = live;
          this.objectInfoFetchedAt = Date.now();
          this.objectInfoSource = 'live';
          this.objectInfoVersion += 1;
          this._saveObjectInfoToDisk(live);
          if (prevSource !== 'live' || this.objectInfoVersion > 1) {
            this.broadcast({
              type: 'object_info_updated',
              version: this.objectInfoVersion,
              source: 'live',
              nodeCount: Object.keys(live).length
            });
          }
          return live;
        }
        throw new Error('empty /object_info');
      } finally {
        this._objectInfoInFlight = null;
      }
    })();
    return this._objectInfoInFlight;
  }

  async getObjectInfo(force = false) {
    const now = Date.now();
    // Fresh live cache for 5 minutes so workflow switching is 0ms!
    if (!force && this.objectInfoSource === 'live' && this.objectInfoCache && now - this.objectInfoFetchedAt < 300_000) {
      return this.objectInfoCache;
    }
    // Stale-while-revalidate only when we already have a LIVE snapshot (never lock onto stale offline disk snapshot!)
    if (!force && this.objectInfoSource === 'live' && this.objectInfoCache) {
      this._fetchLiveObjectInfo(12000).catch(() => {});
      return this.objectInfoCache;
    }
    try {
      return await this._fetchLiveObjectInfo(force ? 15000 : 8000);
    } catch {
      if (this.objectInfoCache) return this.objectInfoCache;
      const cfg = getConfig();
      const offline = loadOfflineObjectInfo(cfg.objectInfoCachePath);
      if (offline && Object.keys(offline).length > 0) {
        this.objectInfoCache = offline;
        this.objectInfoSource = 'disk';
        this.objectInfoFetchedAt = now;
      }
      return offline || {};
    }
  }

  async queuePrompt(prompt, extraData = {}) {
    // Remember node titles for nicer mobile progress indicator
    for (const [id, node] of Object.entries(prompt || {})) {
      if (node && node._meta && node._meta.title) {
        this.nodeTitleMap[id] = node._meta.title;
      } else if (node && node.class_type) {
        this.nodeTitleMap[id] = node.class_type;
      }
    }

    return await this.fetchJson(
      '/prompt',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          client_id: this.clientId,
          extra_data: extraData
        })
      },
      15000
    );
  }

  async getQueue(timeoutMs = 2500) {
    return await this.fetchJson('/queue', {}, timeoutMs);
  }

  async interrupt(timeoutMs = 12000) {
    return await this.fetchJson('/interrupt', { method: 'POST' }, timeoutMs);
  }

  async clearQueue(deleteIds = null, timeoutMs = 10000) {
    const body = deleteIds ? { delete: deleteIds } : { clear: true };
    return await this.fetchJson(
      '/queue',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      timeoutMs
    );
  }

  async freeMemory(unloadModels = true, timeoutMs = 15000) {
    return await this.fetchJson(
      '/free',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unload_models: unloadModels, free_memory: true })
      },
      timeoutMs
    );
  }

  async getHistory(maxItems = 30) {
    return await this.fetchJson(`/history?max_items=${maxItems}`, {}, 8000);
  }

  async uploadImageToComfy(buffer, filename, subfolder = '', overwrite = false) {
    const form = new FormData();
    const blob = new Blob([buffer]);
    form.append('image', blob, filename);
    form.append('type', 'input');
    if (subfolder) form.append('subfolder', subfolder);
    form.append('overwrite', overwrite ? 'true' : 'false');

    const res = await fetch(`${this.getBaseUrl()}/upload/image`, {
      method: 'POST',
      body: form
    });
    if (!res.ok) {
      throw new Error(`上传至 ComfyUI 失败: HTTP ${res.status}`);
    }
    return await res.json();
  }

  launchComfyDesktop() {
    const cfg = getConfig();
    const exePath = cfg.comfyDesktopExe;
    if (!exePath || !fs.existsSync(exePath)) {
      throw new Error(`未找到 Comfy Desktop 启动程序：${exePath || '未配置'}`);
    }
    const child = spawn(exePath, [], {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
    return { launched: true, exePath };
  }
}

module.exports = { ComfyClient };
