const fs = require('fs');
const path = require('path');
const { getConfig } = require('./config');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const CUSTOM_TRIGGERS_FILE = path.join(PROJECT_ROOT, 'data', 'lora_triggers.json');
const FAVORITES_FILE = path.join(PROJECT_ROOT, 'data', 'lora_favorites.json');

function getConfiguredLoraDirs() {
  try {
    const cfg = getConfig();
    if (Array.isArray(cfg.loraDirs) && cfg.loraDirs.length) {
      return cfg.loraDirs.filter(Boolean);
    }
  } catch {}
  return [];
}

const LORA_EXT_RE = /\.(safetensors|ckpt|pt|pth)$/i;

function normalizeRelWin(p) {
  return String(p || '').trim().replace(/\//g, '\\').replace(/^\\+/, '');
}

function normalizeRelPosix(p) {
  return String(p || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
}

function stripExt(p) {
  return String(p || '').replace(LORA_EXT_RE, '');
}

function loadFavoriteLoras() {
  try {
    if (fs.existsSync(FAVORITES_FILE)) {
      const data = JSON.parse(fs.readFileSync(FAVORITES_FILE, 'utf8'));
      if (Array.isArray(data)) return new Set(data.map((x) => String(x).trim().toLowerCase()).filter(Boolean));
    }
  } catch {}
  return new Set();
}

function toggleFavoriteLora(loraKey, isFav) {
  const dir = path.dirname(FAVORITES_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const favs = loadFavoriteLoras();
  const rawPosix = stripExt(normalizeRelPosix(loraKey));
  const baseKey = path.posix.basename(rawPosix).toLowerCase();
  if (!baseKey) throw new Error('LoRA 名称无效');

  if (isFav) favs.add(baseKey);
  else favs.delete(baseKey);
  const arr = [...favs].sort();
  fs.writeFileSync(FAVORITES_FILE, JSON.stringify(arr, null, 2), 'utf8');
  cachedScan = null;

  // Two-way sync favorite flag to LoRA Manager's .metadata.json too!
  try {
    const scan = scanAllLorasMeta(true);
    const matched = scan.map[rawPosix] || scan.map[rawPosix.replace(/\//g, '\\')] || scan.map[path.posix.basename(rawPosix)];
    if (matched && matched.path) {
      const metaPath = matched.path.replace(LORA_EXT_RE, '.metadata.json');
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        meta.favorite = Boolean(isFav);
        fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
      }
    }
  } catch {}

  return arr;
}

function loadCustomTriggers() {
  try {
    if (fs.existsSync(CUSTOM_TRIGGERS_FILE)) {
      const data = JSON.parse(fs.readFileSync(CUSTOM_TRIGGERS_FILE, 'utf8'));
      if (data && typeof data === 'object') return data;
    }
  } catch {}
  return {};
}

function saveCustomTrigger(loraKey, triggers, markNoTrigger = false) {
  const dir = path.dirname(CUSTOM_TRIGGERS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const map = loadCustomTriggers();
  const rawPosix = stripExt(normalizeRelPosix(loraKey));
  const baseKey = path.posix.basename(rawPosix);
  if (!baseKey) throw new Error('LoRA 名称无效');

  const cleanList = Array.isArray(triggers)
    ? triggers.map((t) => String(t).trim()).filter(Boolean)
    : String(triggers || '')
        .split(/[,，\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  // Clean up any legacy key variant when updating
  const targetKey = map[rawPosix] ? rawPosix : baseKey;

  if (cleanList.length === 0 && !markNoTrigger) {
    delete map[rawPosix];
    delete map[baseKey];
  } else {
    map[targetKey] = {
      triggers: cleanList,
      noTrigger: markNoTrigger && cleanList.length === 0,
      updatedAt: Date.now()
    };
    if (targetKey !== baseKey && map[baseKey]) delete map[baseKey];
    if (targetKey !== rawPosix && map[rawPosix]) delete map[rawPosix];
  }
  fs.writeFileSync(CUSTOM_TRIGGERS_FILE, JSON.stringify(map, null, 2), 'utf8');
  cachedScan = null;

  // Two-way sync: also write triggers into matching LoRA's .metadata.json so PC LoRA Manager emits them natively!
  try {
    const scan = scanAllLorasMeta(true);
    const matched =
      scan.map[rawPosix] ||
      scan.map[rawPosix.replace(/\//g, '\\')] ||
      scan.map[baseKey];
    if (matched && matched.path) {
      const metaPath = matched.path.replace(LORA_EXT_RE, '.metadata.json');
      let meta = {};
      if (fs.existsSync(metaPath)) {
        try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
      }
      if (!meta.civitai || typeof meta.civitai !== 'object') meta.civitai = {};
      meta.civitai.trainedWords = cleanList;
      if (!meta.file_name) meta.file_name = matched.name;
      if (!meta.model_name) meta.model_name = matched.name;
      meta.file_path = matched.path.replace(/\\/g, '/');
      fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf8');
    }
  } catch {}

  return map;
}

function readJsonSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {}
  return null;
}

function normalizeTriggerArray(raw) {
  if (!raw) return [];
  const out = [];
  const seen = new Set();
  const push = (str) => {
    const s = String(str || '').trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        item.split(/[,，]+/).forEach(push);
      }
    }
  } else if (typeof raw === 'string') {
    raw.split(/[,，]+/).forEach(push);
  }
  return out;
}

function walkLoraFiles(rootDir, currentDir = rootDir, out = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const ent of entries) {
    const full = path.join(currentDir, ent.name);
    if (ent.isDirectory()) {
      walkLoraFiles(rootDir, full, out);
    } else if (LORA_EXT_RE.test(ent.name)) {
      const rel = path.relative(rootDir, full);
      out.push({ rootDir, dir: currentDir, fname: ent.name, fullPath: full, rel });
    }
  }
  return out;
}

let cachedScan = null;
let cachedAt = 0;

function scanAllLorasMeta(force = false) {
  const now = Date.now();
  if (!force && cachedScan && now - cachedAt < 30_000) {
    return cachedScan;
  }

  const customMap = loadCustomTriggers();
  const favSet = loadFavoriteLoras();
  const byKey = {};
  const list = [];
  const seenRel = new Set();

  for (const rootDir of getConfiguredLoraDirs()) {
    if (!fs.existsSync(rootDir)) continue;
    const files = walkLoraFiles(rootDir);

    for (const item of files) {
      const { dir, fname, fullPath, rel } = item;
      const relWin = normalizeRelWin(rel);
      const relPosix = normalizeRelPosix(rel);
      const dedupeKey = relPosix.toLowerCase();
      if (seenRel.has(dedupeKey)) continue;
      seenRel.add(dedupeKey);

      const base = stripExt(fname);
      const relWinNoExt = stripExt(relWin);
      const relPosixNoExt = stripExt(relPosix);
      const subfolderPosix = path.posix.dirname(relPosix);
      const subfolder = subfolderPosix === '.' ? '' : subfolderPosix;
      const group = subfolder ? subfolder.split('/')[0] : '';

      let triggers = [];
      let status = 'unknown'; // 'required' | 'none' | 'unknown'
      let source = 'none';
      let baseModel = '';

      // 1. User custom override (highest priority — check relative path then base name)
      const customEntry = customMap[relPosixNoExt] || customMap[relWinNoExt] || customMap[base];
      if (customEntry) {
        triggers = normalizeTriggerArray(customEntry.triggers);
        if (triggers.length > 0) {
          status = 'required';
          source = 'custom';
        } else if (customEntry.noTrigger) {
          status = 'none';
          source = 'custom';
        }
      }

      // 2. .civitai.info
      const civitai = readJsonSafe(path.join(dir, `${base}.civitai.info`));
      if (civitai) {
        if (civitai.baseModel) baseModel = civitai.baseModel;
        if (status === 'unknown' && Array.isArray(civitai.trainedWords)) {
          const parsed = normalizeTriggerArray(civitai.trainedWords);
          if (parsed.length > 0) {
            triggers = parsed;
            status = 'required';
            source = 'civitai';
          } else {
            status = 'none';
            source = 'civitai';
          }
        }
      }

      // 3. .metadata.json (LoraManager)
      const lmMeta = readJsonSafe(path.join(dir, `${base}.metadata.json`));
      if (lmMeta) {
        if (!baseModel && lmMeta.base_model && lmMeta.base_model !== 'Unknown') {
          baseModel = lmMeta.base_model;
        }
        if (status === 'unknown') {
          const rawTw = lmMeta.civitai?.trainedWords || lmMeta.trainedWords;
          if (Array.isArray(rawTw) && rawTw.length > 0) {
            triggers = normalizeTriggerArray(rawTw);
            status = 'required';
            source = 'metadata';
          }
        }
      }

      // 4. .json (A1111/Comfy sidecar)
      const sidecar = readJsonSafe(path.join(dir, `${base}.json`));
      if (sidecar && status === 'unknown') {
        if (typeof sidecar['activation text'] === 'string') {
          const parsed = normalizeTriggerArray(sidecar['activation text']);
          if (parsed.length > 0) {
            triggers = parsed;
            status = 'required';
            source = 'json';
          } else if (civitai) {
            status = 'none';
            source = 'json';
          }
        }
      }

      const isFav = favSet.has(base.toLowerCase()) || Boolean(lmMeta && lmMeta.favorite === true);

      const entry = {
        file: relWin,
        filePosix: relPosix,
        filename: fname,
        name: base,
        subfolder,
        group,
        path: fullPath,
        triggers,
        needsTrigger: status === 'required' && triggers.length > 0,
        favorite: isFav,
        status,
        source,
        baseModel: baseModel || 'Unknown'
      };

      // Index under every lookup form (subfolder-aware + basename fallback)
      byKey[relWin] = entry;
      byKey[relPosix] = entry;
      byKey[relWinNoExt] = entry;
      byKey[relPosixNoExt] = entry;
      if (!byKey[fname]) byKey[fname] = entry;
      if (!byKey[base]) byKey[base] = entry;
      list.push(entry);
    }
  }

  list.sort((a, b) => {
    const gc = (a.group || '').localeCompare(b.group || '', 'en', { sensitivity: 'base' });
    if (gc !== 0) return gc;
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
  cachedScan = { map: byKey, list };
  cachedAt = now;
  return cachedScan;
}

function getTriggersForLoraName(nameOrFile, metaMap) {
  if (!nameOrFile || !metaMap) return [];
  const raw = String(nameOrFile).trim();
  const relWin = normalizeRelWin(raw);
  const relPosix = normalizeRelPosix(raw);
  const baseName = path.posix.basename(stripExt(relPosix));
  const entry =
    metaMap[raw] ||
    metaMap[relWin] ||
    metaMap[relPosix] ||
    metaMap[stripExt(relWin)] ||
    metaMap[stripExt(relPosix)] ||
    metaMap[path.posix.basename(relPosix)] ||
    metaMap[baseName];
  return entry && Array.isArray(entry.triggers) ? entry.triggers : [];
}

module.exports = {
  scanAllLorasMeta,
  saveCustomTrigger,
  toggleFavoriteLora,
  getTriggersForLoraName
};
