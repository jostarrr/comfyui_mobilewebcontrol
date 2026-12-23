const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(PROJECT_ROOT, 'data');
const LOG_PATH = path.join(DATA_DIR, 'server.log');
const PID_PATH = path.join(DATA_DIR, 'watchdog.pid');
const SERVER_SCRIPT = path.join(__dirname, 'server.js');
const PORT = 8788;
const MAX_LOG_BYTES = 2 * 1024 * 1024;

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function log(msg) {
  try {
    if (fs.existsSync(LOG_PATH) && fs.statSync(LOG_PATH).size > MAX_LOG_BYTES) {
      fs.renameSync(LOG_PATH, `${LOG_PATH}.old`);
    }
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    fs.appendFileSync(LOG_PATH, line, 'utf8');
  } catch {}
}

function isProcessAlive(pid) {
  if (!pid || Number.isNaN(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// Singleton lock so we never run duplicate watchdogs
if (fs.existsSync(PID_PATH)) {
  const existingPid = parseInt(fs.readFileSync(PID_PATH, 'utf8').trim(), 10);
  if (existingPid !== process.pid && isProcessAlive(existingPid)) {
    log(`Watchdog already running (PID ${existingPid}), exiting duplicate.`);
    process.exit(0);
  }
}
fs.writeFileSync(PID_PATH, String(process.pid), 'utf8');

let child = null;
let lastStartAt = 0;
let rapidCrashCount = 0;
let failStreak = 0;
let shuttingDown = false;

function startServer() {
  if (shuttingDown) return;
  lastStartAt = Date.now();
  failStreak = 0;
  log(`Starting server.js (node=${process.execPath})...`);

  child = spawn(process.execPath, [SERVER_SCRIPT], {
    cwd: PROJECT_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });

  child.stdout.on('data', (d) => log(`[OUT] ${d.toString('utf8').trimEnd()}`));
  child.stderr.on('data', (d) => log(`[ERR] ${d.toString('utf8').trimEnd()}`));

  child.on('exit', (code, signal) => {
    log(`server.js exited (code=${code}, signal=${signal})`);
    child = null;
    if (shuttingDown) return;

    const uptime = Date.now() - lastStartAt;
    if (uptime < 5000) {
      rapidCrashCount++;
    } else {
      rapidCrashCount = 0;
    }
    const delayMs = Math.min(30000, 2000 * Math.pow(2, Math.min(rapidCrashCount, 4)));
    log(`Auto-restarting server.js in ${delayMs}ms (rapidCrashCount=${rapidCrashCount})...`);
    setTimeout(startServer, delayMs);
  });
}

function checkHealth() {
  if (shuttingDown || !child) return;
  const req = http.get(`http://127.0.0.1:${PORT}/api/auth/status`, { timeout: 5000 }, (res) => {
    res.resume();
    if (res.statusCode >= 200 && res.statusCode < 500) {
      failStreak = 0;
    } else {
      onHealthFail(`HTTP ${res.statusCode}`);
    }
  });
  req.on('timeout', () => { req.destroy(); onHealthFail('timeout'); });
  req.on('error', (err) => onHealthFail(err.message));
}

function onHealthFail(reason) {
  failStreak++;
  log(`Health check failed (${failStreak}/3): ${reason}`);
  if (failStreak >= 3 && child) {
    log('Killing unresponsive server.js to trigger auto-restart...');
    try { child.kill('SIGKILL'); } catch {}
    failStreak = 0;
  }
}

function cleanup() {
  shuttingDown = true;
  if (child) {
    try { child.kill(); } catch {}
  }
  try {
    if (fs.existsSync(PID_PATH)) fs.unlinkSync(PID_PATH);
  } catch {}
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

startServer();
setInterval(checkHealth, 30000);
log(`Watchdog active (PID ${process.pid})`);
