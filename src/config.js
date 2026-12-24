const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(PROJECT_ROOT, 'config.json');
const PRESETS_DIR = path.join(PROJECT_ROOT, 'data', 'presets');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function generateInitialPassword() {
  // Easy to type on iPhone yet non-trivial, stored as hash after printing/saving notice
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function detectDefaultBookmarks() {
  const candidates = [
    { name: '桌面', path: path.join(os.homedir(), 'Desktop'), icon: 'desktop' },
    { name: '下载', path: path.join(os.homedir(), 'Downloads'), icon: 'download' }
  ];
  return candidates.filter((item) => {
    try {
      return fs.existsSync(item.path);
    } catch {
      return false;
    }
  });
}

function createDefaultConfig() {
  const initialPassword = generateInitialPassword();
  const salt = crypto.randomBytes(16).toString('hex');
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  const cfg = {
    port: 8788,
    host: '0.0.0.0',
    comfyUrl: 'http://127.0.0.1:8188',
    telaUrl: 'http://127.0.0.1:8765',
    telaExe: '',
    telaPreset: 'my-h3',
    comfyDesktopExe: '',
    comfyPythonExe: '',
    ffmpegExe: '',
    comfyInputDir: 'C:\\ComfyUI\\input',
    comfyOutputDir: 'C:\\ComfyUI\\output',
    extraOutputDirs: [],
    workflowsDir: 'C:\\ComfyUI\\user\\default\\workflows',
    objectInfoCachePath: '',
    loraDirs: ['C:\\ComfyUI\\models\\loras'],
    bookmarks: detectDefaultBookmarks(),
    auth: {
      enabled: true,
      salt,
      passwordHash: hashPassword(initialPassword, salt),
      sessionSecret,
      initialPasswordHint: initialPassword
    }
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  return cfg;
}

let cachedConfig = null;
let cachedConfigMtimeMs = 0;

function loadConfig() {
  ensureDir(PRESETS_DIR);
  if (!fs.existsSync(CONFIG_PATH)) {
    cachedConfig = createDefaultConfig();
    try { cachedConfigMtimeMs = fs.statSync(CONFIG_PATH).mtimeMs; } catch { cachedConfigMtimeMs = 0; }
    return cachedConfig;
  }
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  cachedConfig = JSON.parse(raw);
  try { cachedConfigMtimeMs = fs.statSync(CONFIG_PATH).mtimeMs; } catch { cachedConfigMtimeMs = 0; }
  return cachedConfig;
}

function getConfig() {
  if (!cachedConfig) {
    return loadConfig();
  }
  try {
    const stat = fs.statSync(CONFIG_PATH);
    if (stat.mtimeMs !== cachedConfigMtimeMs) {
      return loadConfig();
    }
  } catch {}
  return cachedConfig;
}

function saveConfig(nextConfig) {
  cachedConfig = nextConfig;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(nextConfig, null, 2), 'utf8');
  try { cachedConfigMtimeMs = fs.statSync(CONFIG_PATH).mtimeMs; } catch { cachedConfigMtimeMs = 0; }
  return cachedConfig;
}

function verifyPassword(password) {
  const cfg = getConfig();
  if (!cfg.auth || !cfg.auth.enabled) return true;
  if (typeof password !== 'string' || !password.length) return false;
  const computed = hashPassword(password, cfg.auth.salt);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(cfg.auth.passwordHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function updatePassword(newPassword) {
  const cfg = getConfig();
  const salt = crypto.randomBytes(16).toString('hex');
  cfg.auth.salt = salt;
  cfg.auth.passwordHash = hashPassword(newPassword, salt);
  cfg.auth.sessionSecret = crypto.randomBytes(32).toString('hex');
  // Remove plaintext initial password once user sets their own
  delete cfg.auth.initialPasswordHint;
  saveConfig(cfg);
  return true;
}

function signSessionToken(ttlDays = 30) {
  const cfg = getConfig();
  const exp = Date.now() + ttlDays * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ exp, v: 1 })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', cfg.auth.sessionSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  const cfg = getConfig();
  if (!cfg.auth || !cfg.auth.enabled) return true;
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', cfg.auth.sessionSecret)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader) {
  const list = {};
  if (!cookieHeader) return list;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx < 0) return;
    const key = pair.slice(0, idx).trim();
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    list[key] = val;
  });
  return list;
}

function extractTokenFromReq(req) {
  if (req.cookies && req.cookies.cmh_token) {
    return req.cookies.cmh_token;
  }
  const parsed = parseCookies(req.headers && req.headers.cookie);
  if (parsed.cmh_token) return parsed.cmh_token;

  const authHeader = req.headers && req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.query && req.query.token) {
    return String(req.query.token);
  }
  return null;
}

function authMiddleware(req, res, next) {
  const cfg = getConfig();
  if (!cfg.auth || !cfg.auth.enabled) return next();
  const token = extractTokenFromReq(req);
  if (verifySessionToken(token)) return next();
  return res.status(401).json({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
}

function getNetworkAddresses() {
  const ifaces = os.networkInterfaces();
  const lan = [];
  const tailscale = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const item of list) {
      if (item.family !== 'IPv4' || item.internal) continue;
      if (item.address.startsWith('169.254.')) continue;
      const entry = { interface: name, ip: item.address };
      // Tailscale CGNAT range 100.64.0.0/10
      const parts = item.address.split('.').map(Number);
      if (
        name.toLowerCase().includes('tailscale') ||
        (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127)
      ) {
        tailscale.push(entry);
      } else {
        lan.push(entry);
      }
    }
  }
  return { lan, tailscale };
}

module.exports = {
  PROJECT_ROOT,
  CONFIG_PATH,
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
};
