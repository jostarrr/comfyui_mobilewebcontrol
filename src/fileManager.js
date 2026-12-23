const fs = require('fs');
const path = require('path');
const { getConfig } = require('./config');
const { getImageDimensions } = require('./pngMetadata');

const PROTECTED_DELETE_PATHS = [
  'c:\\',
  'd:\\',
  'e:\\',
  'f:\\',
  'c:\\windows',
  'c:\\program files',
  'c:\\program files (x86)',
  'c:\\users',
  'c:\\programdata'
];

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.ini': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.zip': 'application/zip'
};

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || 'application/octet-stream';
}

function getFileCategory(filePath, isDirectory) {
  if (isDirectory) return 'folder';
  const ext = path.extname(filePath).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg'].includes(ext)) return 'image';
  if (['.mp4', '.webm', '.mov', '.mkv', '.avi'].includes(ext)) return 'video';
  if (['.mp3', '.wav', '.ogg', '.flac', '.m4a'].includes(ext)) return 'audio';
  if (ext === '.json') return 'json';
  if (['.txt', '.md', '.log', '.yaml', '.yml', '.ini', '.py', '.js', '.ts', '.css', '.html', '.csv', '.bat', '.ps1'].includes(ext)) {
    return 'text';
  }
  if (['.safetensors', '.ckpt', '.pt', '.pth', '.bin', '.gguf', '.onnx'].includes(ext)) return 'model';
  if (['.zip', '.rar', '.7z', '.tar', '.gz'].includes(ext)) return 'archive';
  return 'file';
}

function normalizeWinPath(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return '';
  let p = targetPath.trim();
  // Allow "C:" -> "C:\"
  if (/^[a-zA-Z]:$/.test(p)) {
    p = `${p}\\`;
  }
  return path.resolve(p);
}

function decodeUploadedFilename(rawName) {
  if (!rawName) return `upload_${Date.now()}`;
  // Fix common latin1 -> utf8 mojibake from multipart headers
  let name = rawName;
  try {
    const converted = Buffer.from(rawName, 'latin1').toString('utf8');
    // If converted contains replacement char U+FFFD, keep original
    if (!converted.includes('\uFFFD') && converted !== rawName) {
      name = converted;
    }
  } catch {
    // keep rawName
  }
  // Strip unsafe path separators
  return path.basename(name).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

function listDrives() {
  const drives = [];
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    const root = `${letter}:\\`;
    try {
      fs.accessSync(root, fs.constants.R_OK);
      let totalBytes = 0;
      let freeBytes = 0;
      try {
        const stat = fs.statfsSync(root);
        totalBytes = stat.blocks * stat.bsize;
        freeBytes = stat.bavail * stat.bsize;
      } catch {
        // statfs optional
      }
      drives.push({
        letter,
        path: root,
        totalBytes,
        freeBytes
      });
    } catch {
      // Drive does not exist or inaccessible
    }
  }
  return drives;
}

function listDirectory(dirPath, options = {}) {
  const resolved = normalizeWinPath(dirPath);
  if (!resolved || !fs.existsSync(resolved)) {
    throw new Error(`路径不存在：${dirPath}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`该路径不是文件夹：${resolved}`);
  }

  const { query = '', sort = 'name', order = 'asc', showHidden = false, filterCategory = '', offset = 0, limit = 80 } = options;
  const q = String(query || '').trim().toLowerCase();

  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const rawItems = [];

  for (const entry of entries) {
    if (!showHidden && (entry.name.startsWith('.') || entry.name === '$RECYCLE.BIN' || entry.name === 'System Volume Information')) {
      continue;
    }
    if (q && !entry.name.toLowerCase().includes(q)) {
      continue;
    }
    const isDir = entry.isDirectory();
    const fullPath = path.join(resolved, entry.name);
    const category = getFileCategory(fullPath, isDir);
    if (filterCategory && !isDir && category !== filterCategory) {
      continue;
    }
    rawItems.push({ entry, fullPath, isDir, category });
  }

  // Only stat all items when sorting by mtime or size; otherwise sort by name first and stat only the current page!
  const needsFullStat = sort === 'mtime' || sort === 'size' || rawItems.length <= 250;
  let items = [];

  if (needsFullStat) {
    for (const r of rawItems) {
      let size = 0;
      let mtimeMs = 0;
      let isDir = r.isDir;
      try {
        const s = fs.statSync(r.fullPath);
        size = s.size;
        mtimeMs = s.mtimeMs;
        isDir = s.isDirectory();
      } catch {
        continue;
      }
      items.push({
        name: r.entry.name,
        path: r.fullPath,
        isDirectory: isDir,
        category: r.category,
        size,
        mtimeMs,
        ext: isDir ? '' : path.extname(r.entry.name).toLowerCase()
      });
    }
    items.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      let cmp = 0;
      if (sort === 'mtime') cmp = a.mtimeMs - b.mtimeMs;
      else if (sort === 'size') cmp = a.size - b.size;
      else cmp = a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
      return order === 'desc' ? -cmp : cmp;
    });
  } else {
    rawItems.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      const cmp = a.entry.name.localeCompare(b.entry.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
      return order === 'desc' ? -cmp : cmp;
    });
    const start = Math.max(0, parseInt(offset, 10) || 0);
    const lim = Math.max(10, Math.min(300, parseInt(limit, 10) || 80));
    const slice = rawItems.slice(start, start + lim);
    for (const r of slice) {
      let size = 0;
      let mtimeMs = 0;
      let isDir = r.isDir;
      try {
        const s = fs.statSync(r.fullPath);
        size = s.size;
        mtimeMs = s.mtimeMs;
        isDir = s.isDirectory();
      } catch {
        continue;
      }
      items.push({
        name: r.entry.name,
        path: r.fullPath,
        isDirectory: isDir,
        category: r.category,
        size,
        mtimeMs,
        ext: isDir ? '' : path.extname(r.entry.name).toLowerCase()
      });
    }
    const parent = path.dirname(resolved);
    return {
      path: resolved,
      parent: parent !== resolved ? parent : null,
      items,
      total: rawItems.length,
      offset: start,
      limit: lim,
      hasMore: start + lim < rawItems.length
    };
  }

  const start = Math.max(0, parseInt(offset, 10) || 0);
  const lim = Math.max(10, Math.min(300, parseInt(limit, 10) || 80));
  const total = items.length;
  const pageItems = items.slice(start, start + lim);

  const parent = path.dirname(resolved);
  return {
    path: resolved,
    parent: parent !== resolved ? parent : null,
    items: pageItems,
    total,
    offset: start,
    limit: lim,
    hasMore: start + lim < total
  };
}

function getUniqueFilePath(dir, filename, overwrite = false) {
  const target = path.join(dir, filename);
  if (overwrite || !fs.existsSync(target)) return target;
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  let i = 1;
  while (fs.existsSync(path.join(dir, `${base}_${i}${ext}`))) {
    i++;
  }
  return path.join(dir, `${base}_${i}${ext}`);
}

function createFolder(parentPath, folderName) {
  const resolvedParent = normalizeWinPath(parentPath);
  if (!fs.existsSync(resolvedParent)) throw new Error('父目录不存在');
  const safeName = decodeUploadedFilename(folderName);
  if (!safeName || safeName === '.' || safeName === '..') throw new Error('文件夹名称无效');
  const target = path.join(resolvedParent, safeName);
  if (fs.existsSync(target)) throw new Error('同名文件夹已存在');
  fs.mkdirSync(target, { recursive: true });
  return { path: target, name: safeName };
}

function renameItem(targetPath, newName) {
  const resolved = normalizeWinPath(targetPath);
  if (!fs.existsSync(resolved)) throw new Error('目标文件或文件夹不存在');
  const safeName = decodeUploadedFilename(newName);
  if (!safeName || safeName === '.' || safeName === '..') throw new Error('新名称无效');
  const nextPath = path.join(path.dirname(resolved), safeName);
  if (fs.existsSync(nextPath)) throw new Error('目标名称已存在');
  fs.renameSync(resolved, nextPath);
  return { oldPath: resolved, newPath: nextPath, name: safeName };
}

function deleteItem(targetPath) {
  const resolved = normalizeWinPath(targetPath);
  if (!fs.existsSync(resolved)) throw new Error('目标不存在');
  const lower = resolved.toLowerCase().replace(/\\+$/, '') + (resolved.endsWith(':\\') ? '' : '');
  const normalizedCheck = resolved.toLowerCase();
  if (
    PROTECTED_DELETE_PATHS.includes(normalizedCheck) ||
    PROTECTED_DELETE_PATHS.includes(lower) ||
    /^[a-z]:\\?$/i.test(resolved)
  ) {
    throw new Error('出于安全保护，禁止删除系统关键目录或磁盘根目录');
  }
  fs.rmSync(resolved, { recursive: true, force: true });
  return { deleted: resolved };
}

function copyFileToComfyInput(sourcePath, overwrite = false) {
  const cfg = getConfig();
  const resolvedSource = normalizeWinPath(sourcePath);
  if (!fs.existsSync(resolvedSource) || fs.statSync(resolvedSource).isDirectory()) {
    throw new Error('源文件不存在或是文件夹');
  }
  const inputDir = cfg.comfyInputDir;
  if (!fs.existsSync(inputDir)) {
    fs.mkdirSync(inputDir, { recursive: true });
  }
  const baseName = path.basename(resolvedSource);
  const destPath = getUniqueFilePath(inputDir, baseName, overwrite);
  fs.copyFileSync(resolvedSource, destPath);
  return {
    sourcePath: resolvedSource,
    destPath,
    comfyName: path.basename(destPath)
  };
}

function listLocalOutputs(limit = 80) {
  const cfg = getConfig();
  const dirs = [cfg.comfyOutputDir, ...(cfg.extraOutputDirs || [])].filter((d) => d && fs.existsSync(d));
  const results = [];

  function walk(dir, depth = 0) {
    if (depth > 4) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else {
        const cat = getFileCategory(full, false);
        if (cat === 'image' || cat === 'video') {
          try {
            const stat = fs.statSync(full);
            results.push({
              name: entry.name,
              path: full,
              category: cat,
              size: stat.size,
              mtimeMs: stat.mtimeMs,
              folder: path.basename(path.dirname(full))
            });
          } catch {
            // skip
          }
        }
      }
    }
  }

  for (const d of dirs) walk(d, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const sliced = results.slice(0, limit);
  for (const item of sliced) {
    if (item.category === 'image') {
      const dims = getImageDimensions(item.path);
      if (dims) {
        item.width = dims.width;
        item.height = dims.height;
      }
    }
  }
  return sliced;
}

function streamFileResponse(req, res, filePath, forceDownload = false) {
  const resolved = normalizeWinPath(filePath);
  if (!fs.existsSync(resolved)) {
    return res.status(404).json({ error: '文件不存在' });
  }
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    return res.status(400).json({ error: '无法直接下载文件夹' });
  }

  const mime = getMimeType(resolved);
  const filename = path.basename(resolved);
  const encodedName = encodeURIComponent(filename);

  res.setHeader('Accept-Ranges', 'bytes');
  if (forceDownload) {
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodedName}`);
  } else {
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodedName}`);
  }

  const range = req.headers.range;
  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      res.setHeader('Content-Type', mime);
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }
  }

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Length', stat.size);
  fs.createReadStream(resolved).pipe(res);
}

module.exports = {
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
  streamFileResponse,
  getFileCategory
};
