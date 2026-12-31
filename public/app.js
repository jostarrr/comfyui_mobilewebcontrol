(() => {
  'use strict';

  const ICONS = {
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10 9 15 12 10 15 10 9"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    json: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    model: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
    archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
    chevron: '<svg class="node-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  const ASPECT_RATIO_PRESETS = {
    '1:1 (Square)': [1024, 1024],
    '2:3 (Portrait Photo)': [896, 1344],
    '3:2 (Photo)': [1344, 896],
    '3:4 (Portrait Standard)': [960, 1280],
    '4:3 (Standard)': [1280, 960],
    '9:16 (Portrait Widescreen)': [768, 1360],
    '16:9 (Widescreen)': [1360, 768],
    '21:9 (Ultrawide)': [1536, 656]
  };

  const K2_ASPECT_TO_XB = {
    '1:1': '1:1 (Square)',
    '2:3': '2:3 (Portrait Photo)',
    '3:2': '3:2 (Photo)',
    '3:4': '3:4 (Portrait Standard)',
    '4:3': '4:3 (Standard)',
    '9:16': '9:16 (Portrait Widescreen)',
    '16:9': '16:9 (Widescreen)'
  };

  const state = {
    activeTab: 'run',
    systemInfo: null,
    comfyOnline: false,
    liveState: {},
    workflows: [],
    currentWorkflow: null,
    wfViewMode: 'quick',
    wfSearch: '',
    overrides: {},
    enabledStageKeys: new Set(),
    gallerySource: 'local',
    currentDir: '',
    dirParent: null,
    dirItems: [],
    dirTotal: 0,
    dirOffset: 0,
    dirHasMore: false,
    dirSort: 'name:asc',
    dirSearch: '',
    dirLoading: false,
    editingTextPath: null,
    pickerCurrentDir: '',
    pickerParent: null,
    pickerFilter: null,
    pickerOnSelect: null,
    ws: null,
    // K2 Editorial Studio state
    k2NodeId: null,
    k2Manifest: null,
    k2Favs: { characters: [], motifs: [], costumes: [], works: [] },
    k2Draft: null,
    k2MotifFilter: 'all', // 'all' | 'portrait' | 'landscape' | 'square' | 'fav'
    k2MotifSearch: '',
    k2MotifLimit: 40,
    k2CharWork: '',
    k2CharFavOnly: false,
    k2CharSearch: '',
    k2CharItems: [],
    k2CharTotal: 0,
    k2CharWorks: [],
    k2CharOffset: 0,
    lastKnownJobStates: {},
    activeMediaPath: null,
    targetUpscaleFactor: 2.0,
    targetFps: 48,
    maskCallback: null,
    maskImageObj: null,
    maskStrokesCanvas: null,
    workflowCache: new Map(), // path -> { sig, wf }
    objectInfoVersion: 0,
    workflowLoadSeq: 0,
    pendingWorkflowPath: null,
    selectedTelaWf: null,
    telaStatus: null,
    telaJobs: [],
    telaDraft: {
      t2v: { prompt: '', promptNeg: '', size: '832x480', frames: 73, seed: 42, audio: 'generate' },
      i2v: { prompt: 'Cinematic natural motion continuing smoothly from the opening frame. Gentle breeze moves hair and clothing, soft light shifts across the scene, shallow depth of field, subtle camera push-in.\n\nAudio: calm ambient wind, gentle natural foley.\n\nNo text, subtitles, logos, or watermarks.', promptNeg: '', size: '832x480', frames: 73, seed: 42, audio: 'generate', imagePath: '', comfyName: '', imageWidth: 0, imageHeight: 0, recommendedSize: '' }
    },
    k2Combos: [],
    loraMetaMap: {}
  };

  const PARAM_LABEL_ZH = {
    // 通用 / 采样 / 种子
    seed: '随机种子',
    noise_seed: '随机种子',
    steps: '采样步数',
    cfg: '提示词引导强度 (CFG)',
    sampler_name: '采样器',
    scheduler: '调度器',
    denoise: '重绘幅度',
    start_at_step: '起始步数',
    end_at_step: '结束步数',
    switch: '开关切换',
    value: '内容 / 数值',
    text: '提示词',
    prompt: '提示词',
    string_a: '前缀词 / 触发词',
    string_b: '正文提示词',
    delimiter: '分隔符',
    image: '输入图片',
    video: '输入视频',
    file: '源视频文件',
    audio: '输入音频',
    mask: '蒙版',
    // 模型 / LoRA
    unet_name: '主模型',
    ckpt_name: '底模',
    clip_name: '文本编码器',
    stop_at_clip_layer: 'CLIP 跳过层数',
    type: '编码器类型',
    device: '运行设备',
    weight_dtype: '权重精度',
    vae_name: 'VAE 模型',
    lora_name: 'LoRA 模型',
    strength_model: '模型强度',
    strength_clip: 'CLIP 强度',
    model_name: '超分/插帧模型',
    // 画幅与尺寸
    aspect_ratio: '画幅比例',
    ratio_preset: '目标画幅比例',
    megapixels: '总像素量 (MP)',
    multiple: '尺寸对齐倍数',
    divisible_by: '尺寸对齐倍数',
    resize_method: '裁切/适配方式',
    interpolation: '缩放算法',
    width: '宽度 (px)',
    height: '高度 (px)',
    batch_size: '单批数量',
    largest_size: '目标长边像素',
    upscale_method: '缩放算法',
    scale_by: '放大倍数',
    scale: '缩放倍数',
    // 视频 / MiniMax H3 / Tela
    length: '视频帧数 (24fps)',
    frames: '视频帧数 (24fps)',
    size: '画幅尺寸 (宽x高)',
    audio: '音频模式',
    fps: '输出帧率 (fps)',
    bit_depth: '色深',
    color_space: '色彩空间',
    chroma_subsampling: '色度采样',
    codec: '视频编码',
    format: '封装格式',
    filename_prefix: '保存路径前缀',
    shift_video: '视频时序偏移',
    shift_audio: '音频时序偏移',
    blocks_to_swap: '卸载显存块数',
    // 超分 / RTX VSR / 补帧 / USDU
    mode: '处理模式',
    resize_type: '缩放方式',
    multiplier: '补帧倍率',
    upscale_by: '重绘放大倍数',
    mode_type: '分块模式',
    tile_width: '分块宽度',
    tile_height: '分块高度',
    mask_blur: '蒙版羽化',
    tile_padding: '分块重叠边距',
    seam_fix_mode: '接缝修复',
    tiled_decode: '分块解码',
    // 局部重绘 / 蒙版羽化
    expand: '蒙版外扩像素',
    tapered_corners: '圆角过渡',
    blur_radius: '羽化模糊半径',
    sigma: '羽化柔化强度',
    resize_source: '自动对齐原图尺寸',
    strength: '融合强度'
  };

  const COMBO_VALUE_ZH = {
    // Aspect ratio
    '1:1 (Square)': '1:1 方形',
    '2:3 (Portrait Photo)': '2:3 竖版照片',
    '3:2 (Photo)': '3:2 横版照片',
    '3:4 (Portrait Standard)': '3:4 标准竖屏',
    '4:3 (Standard)': '4:3 标准横屏',
    '9:16 (Portrait Widescreen)': '9:16 手机竖屏',
    '16:9 (Widescreen)': '16:9 横屏宽银幕',
    '21:9 (Ultrawide)': '21:9 超宽电影',
    // RTX VSR modes
    'VSR Low': '超分 · 轻度 (速度快)',
    'VSR Medium': '超分 · 中度 (均衡)',
    'VSR High': '超分 · 高清推荐 (VSR High)',
    'VSR Ultra': '超分 · 极致 (最清晰)',
    'High Bitrate Low': '高码率增强 · 轻度',
    'High Bitrate Medium': '高码率增强 · 中度',
    'High Bitrate High': '高码率增强 · 高',
    'High Bitrate Ultra': '高码率增强 · 极致',
    'Denoise Low': '去噪 · 轻度',
    'Denoise Medium': '去噪 · 中度',
    'Denoise High': '去噪 · 高',
    'Denoise Ultra': '去噪 · 极致',
    'Deblur Low': '去模糊锐化 · 轻度',
    'Deblur Medium': '去模糊锐化 · 中度',
    'Deblur High': '去模糊锐化 · 高',
    'Deblur Ultra': '去模糊锐化 · 极致',
    // Resize types & DenoResolutionSetup modes
    'Scale': '按倍率放大（推荐）',
    'Keep Ratio': '按总像素（保持原比例）',
    'Keep Input Ratio': '自动跟随原图比例（推荐）',
    'Manual': '手动指定宽 × 高',
    'Manual Input': '自定义宽高 (px)',
    'Preset Ratio': '预设比例 + 总像素（自动裁切）',
    'Same Size': '保持原尺寸（仅增强画质）',
    'Center Crop (Fill)': '居中裁切填满（不拉伸变形）',
    'Crop Position (Fill)': '按坐标裁切填满（不拉伸）',
    'Fit (Letterbox/Pillarbox)': '完整保留原图（黑边补齐）',
    // Upscale / interpolation models
    '2x_AnimeJaNai_HD_V3_Compact.pth': '2x AnimeJaNai V3 · 自然二次元 (4.6MB 推荐)',
    '2x_AnimeJaNai_HD_V3Sharp1_Compact.pth': '2x AnimeJaNai V3 Sharp · 锐利线条 (4.6MB)',
    '2x_AnimeJaNai_HD_V3_UltraCompact.pth': '2x AnimeJaNai V3 Ultra · 极速视频 (2.3MB)',
    'RealESRGAN_x4plus.pth': 'RealESRGAN 4x · 写实经典 (64MB)',
    'rife_v4.25.safetensors': 'RIFE v4.25 · 丝滑补帧 (22MB)',
    // Upscale methods
    'lanczos': 'lanczos（锐利推荐）',
    'bicubic': 'bicubic（双三次平滑）',
    'bilinear': 'bilinear（双线性快速）',
    'area': 'area（缩小清晰）',
    'nearest-exact': 'nearest（像素硬边）',
    // Samplers & Schedulers
    'res_multistep': 'res_multistep（H3 官方推荐）',
    'euler': 'euler（快速稳定推荐）',
    'euler_ancestral': 'euler_ancestral（光辉/动漫推荐）',
    'dpmpp_2m': 'dpmpp_2m（细腻稳重）',
    'dpmpp_2m_sde': 'dpmpp_2m_sde（细节丰富）',
    'dpmpp_sde': 'dpmpp_sde（随机质感）',
    'simple': 'simple（简洁推荐）',
    'karras': 'karras（柔和过渡）',
    'normal': 'normal（标准推荐）',
    'sgm_uniform': 'sgm_uniform（均匀步进）',
    'ddim_uniform': 'ddim_uniform（均匀采样）',
    'exponential': 'exponential（指数衰减）',
    'beta': 'beta（对比增强）',
    // Video format / misc
    'generate': '自动生成同步音频（推荐）',
    'forced': '强制保留参考音频',
    'none': '关闭 / 静音',
    'auto': '自动',
    'mp4': 'MP4（通用推荐）',
    'mkv': 'MKV',
    'webm': 'WebM',
    'mov': 'MOV',
    'default': '默认',
    'Chess': '棋盘格',
    'Linear': '线性顺序',
    'None': '关闭',
    'Half Tile': '半块修复',
    'Half Tile + Intersections': '半块+交界修复'
  };

  function formatParamLabel(name, fallback) {
    if (name && PARAM_LABEL_ZH[name]) return PARAM_LABEL_ZH[name];
    const fb = String(fallback || name || '').trim();
    if (/[\u4e00-\u9fa5]/.test(fb)) return fb; // Already Chinese
    return PARAM_LABEL_ZH[fb.toLowerCase()] || fb;
  }

  function formatComboOptionLabel(val) {
    const s = String(val ?? '');
    return COMBO_VALUE_ZH[s] || s;
  }

  function getBaseVideoSize() {
    const wf = state.currentWorkflow;
    if (!wf?.nodesMeta) return null;
    const rs = wf.nodesMeta.find((n) => n.classType === 'ResolutionSelector');
    if (rs) {
      const ar = getParamValue(rs.id, 'aspect_ratio', wf.prompt?.[rs.id]?.inputs?.aspect_ratio || '16:9 (Widescreen)');
      const mp = getParamValue(rs.id, 'megapixels', wf.prompt?.[rs.id]?.inputs?.megapixels || 0.4);
      const mult = getParamValue(rs.id, 'multiple', wf.prompt?.[rs.id]?.inputs?.multiple || 32);
      return calcResolutionFromSelector(ar, mp, mult);
    }
    const dr = wf.nodesMeta.find((n) => n.classType === 'DenoResolutionSetup');
    if (dr) {
      const m = getParamValue(dr.id, 'mode', wf.prompt?.[dr.id]?.inputs?.mode || 'Keep Input Ratio');
      if (m === 'Preset Ratio') {
        const ar = getParamValue(dr.id, 'ratio_preset', wf.prompt?.[dr.id]?.inputs?.ratio_preset || '16:9');
        const mp = getParamValue(dr.id, 'megapixels', wf.prompt?.[dr.id]?.inputs?.megapixels || 0.4);
        const mult = Number(getParamValue(dr.id, 'divisible_by', wf.prompt?.[dr.id]?.inputs?.divisible_by || '32')) || 32;
        return calcResolutionFromSelector(ar, mp, mult);
      }
      if (m === 'Manual Input') {
        const w = Number(getParamValue(dr.id, 'width', wf.prompt?.[dr.id]?.inputs?.width || 832)) || 832;
        const h = Number(getParamValue(dr.id, 'height', wf.prompt?.[dr.id]?.inputs?.height || 480)) || 480;
        return [w, h];
      }
      return null;
    }
    const xb = wf.nodesMeta.find((n) => n.classType === 'XB_ImageParamsMaster');
    if (xb) {
      const w = Number(getParamValue(xb.id, 'width', wf.prompt?.[xb.id]?.inputs?.width || 960)) || 960;
      const h = Number(getParamValue(xb.id, 'height', wf.prompt?.[xb.id]?.inputs?.height || 1280)) || 1280;
      return [w, h];
    }
    return null;
  }

  // ========================
  // Utilities
  // ========================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg, duration = 2200) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const val = bytes / Math.pow(1024, i);
    return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
  }

  function formatTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function debounce(fn, ms = 240) {
    let t = null;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  function thumbUrl(localPath, w = 120) {
    return `/api/files/thumb?path=${encodeURIComponent(localPath)}&w=${w}`;
  }

  function videoPreviewUrl(localPath) {
    return `/api/files/video-preview?path=${encodeURIComponent(localPath)}`;
  }

  function rawUrl(localPath, download = false) {
    return `/api/files/raw?path=${encodeURIComponent(localPath)}${download ? '&download=1' : ''}`;
  }

  function fileIconSvg(category) {
    return ICONS[category] || ICONS.file;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json', ...(options.headers || {}) }
        : (options.headers || {}),
      ...options
    });
    if (res.status === 401) {
      showAuthScreen();
      throw new Error('请先输入密码解锁');
    }
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text };
    }
    if (!res.ok) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function openModal(id) { $(`#${id}`).classList.remove('hidden'); }
  function closeModal(id) { $(`#${id}`).classList.add('hidden'); }

  function showErrorModal(message) {
    $('#error-modal-text').textContent = String(message || '未知错误');
    openModal('error-modal');
  }

  function showDialog({ title, message = '', input = false, defaultValue = '', placeholder = '', okText = '确定', cancelText = '取消', danger = false }) {
    return new Promise((resolve) => {
      const titleEl = $('#dialog-title');
      const msgEl = $('#dialog-message');
      const inpEl = $('#dialog-input');
      const okBtn = $('#dialog-ok');
      const cancelBtn = $('#dialog-cancel');
      const backdrop = $('#dialog-backdrop');

      titleEl.textContent = title || '提示';
      msgEl.classList.toggle('hidden', !message);
      msgEl.textContent = message || '';
      inpEl.classList.toggle('hidden', !input);
      if (input) {
        inpEl.value = defaultValue || '';
        inpEl.placeholder = placeholder || '';
      }

      okBtn.textContent = okText;
      okBtn.className = danger ? 'btn btn-danger-soft' : 'btn btn-solid';
      cancelBtn.textContent = cancelText;

      const cleanup = (result) => {
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        backdrop.removeEventListener('click', onCancel);
        inpEl.removeEventListener('keydown', onKey);
        closeModal('dialog-modal');
        resolve(result);
      };
      const onOk = () => cleanup(input ? inpEl.value : true);
      const onCancel = () => cleanup(input ? null : false);
      const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); onOk(); } };

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      backdrop.addEventListener('click', onCancel);
      inpEl.addEventListener('keydown', onKey);
      openModal('dialog-modal');
      if (input) setTimeout(() => { inpEl.focus(); inpEl.select(); }, 80);
    });
  }

  const showInputDialog = (t, d = '', p = '') => showDialog({ title: t, input: true, defaultValue: d, placeholder: p });
  const showConfirmDialog = (t, m, okText = '确定', danger = false) => showDialog({ title: t, message: m, input: false, okText, danger });

  // ========================
  // Auth
  // ========================
  function showAuthScreen() {
    $('#auth-screen').classList.remove('hidden');
    $('#app-shell').classList.add('hidden');
    if (state.ws) { try { state.ws.close(); } catch {} state.ws = null; }
  }

  async function initApp() {
    $('#auth-screen').classList.add('hidden');
    $('#app-shell').classList.remove('hidden');
    connectWebSocket();
    await Promise.allSettled([
      loadSystemInfo(),
      refreshComfyStatus(),
      loadLoraMeta(),
      loadWorkflowList()
    ]);
    const defaultDir =
      state.systemInfo?.comfyOutputDir ||
      state.systemInfo?.drives?.[0]?.path ||
      'C:\\';
    loadDirectory(defaultDir, false);
  }

  async function checkAuth() {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
      const data = await res.json();
      if (data.authenticated) await initApp();
      else showAuthScreen();
    } catch {
      showAuthScreen();
    }
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pwd = $('#login-password').value;
    const errEl = $('#login-error');
    errEl.classList.add('hidden');
    $('#login-btn').disabled = true;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pwd })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '登录失败');
      $('#login-password').value = '';
      await initApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      $('#login-btn').disabled = false;
    }
  });

  // ========================
  // WebSocket
  // ========================
  function connectWebSocket() {
    if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    state.ws = ws;

    ws.onopen = () => {
      // Catch up on any jobs that finished while phone was locked or offline
      refreshComfyStatus();
      syncJobsAfterReconnect(true);
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'comfy_status') {
          state.liveState = msg.state || {};
          updateLiveUI();
        } else if (msg.type === 'progress') {
          state.liveState.progressValue = msg.value;
          state.liveState.progressMax = msg.max;
          if (msg.nodeTitle) state.liveState.executingNodeTitle = msg.nodeTitle;
          updateLiveUI();
        } else if (msg.type === 'preview') {
          state.liveState.lastPreviewDataUrl = msg.dataUrl;
          updateLiveUI();
        } else if (msg.type === 'executed_outputs') {
          fireCompletionNotification('生成完成', `新增 ${msg.outputs.length} 项输出`);
          if (state.activeTab === 'gallery') loadGallery();
        } else if (msg.type === 'video_resampled') {
          if (msg.ok) showToast(`已完成精确 ${msg.fps}fps 重采样：${msg.filename}`, 3500);
          else showToast(`重采样 ${msg.fps}fps 失败：${msg.error || '未知错误'}`, 4000);
          if (state.activeTab === 'gallery') loadGallery();
        } else if (msg.type === 'execution_done') {
          refreshComfyStatus();
          syncJobsAfterReconnect(false);
          if (state.activeTab === 'gallery') loadGallery();
        } else if (msg.type === 'execution_error') {
          const e = msg.error || {};
          showErrorModal(`执行出错\n节点: #${e.node_id || '?'} (${e.node_type || ''})\n\n${e.exception_message || '未知错误'}`);
          syncJobsAfterReconnect(false);
          updateLiveUI();
        } else if (msg.type === 'tela_job_update') {
          upsertTelaJob(msg.job);
          if (state.selectedTelaWf) renderTelaJobsList();
        } else if (msg.type === 'tela_job_done') {
          upsertTelaJob(msg.job);
          if (state.selectedTelaWf) renderTelaJobsList();
          if (msg.job?.filename) {
            fireCompletionNotification('Tela 视频完成', msg.job.filename);
            showToast(`Tela 视频已保存：${msg.job.filename}`, 3500);
          }
          if (state.activeTab === 'gallery') loadGallery();
        } else if (msg.type === 'tela_jobs_refresh') {
          loadTelaJobs();
        } else if (msg.type === 'object_info_updated') {
          const nextVer = Number(msg.version || 0);
          if (nextVer !== state.objectInfoVersion) {
            state.objectInfoVersion = nextVer;
            state.workflowCache.clear();
            if (state.currentWorkflow?.path && !state.selectedTelaWf) {
              const savedOv = { ...state.overrides };
              const savedStages = new Set(state.enabledStageKeys);
              api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ path: state.currentWorkflow.path, force: true }) })
                .then((wf) => {
                  if (!state.selectedTelaWf && state.currentWorkflow?.path === wf.path) {
                    setCurrentWorkflow(wf, true);
                    state.overrides = savedOv;
                    state.enabledStageKeys = savedStages;
                    renderPipelineStages();
                    renderWorkflowNodes();
                  }
                })
                .catch(() => {});
            }
          }
        }
      } catch {}
    };

    ws.onclose = () => {
      state.ws = null;
      if (!$('#app-shell').classList.contains('hidden')) setTimeout(connectWebSocket, 4000);
    };
  }

  function updateLiveUI() {
    const ls = state.liveState || {};
    state.comfyOnline = Boolean(ls.online);
    const dot = $('#status-dot');
    const text = $('#status-text');
    const offlineCard = $('#comfy-offline-card');
    const banner = $('#live-banner');

    dot.className = 'dot';
    if (!ls.online) {
      dot.classList.add('offline');
      text.textContent = '离线';
      offlineCard.classList.remove('hidden');
      banner.classList.add('hidden');
      return;
    }

    offlineCard.classList.add('hidden');
    const isRunning = Boolean(ls.executingNode) || (ls.queueRemaining || 0) > 0;
    if (isRunning) {
      dot.classList.add('busy');
      const pct = ls.progressMax > 0 ? Math.min(100, Math.round((ls.progressValue / ls.progressMax) * 100)) : 0;
      text.textContent = pct > 0 ? `运行 ${pct}%` : '运行中';
      banner.classList.remove('hidden');
      $('#live-node-name').textContent = ls.executingNodeTitle || '正在执行节点';
      $('#live-queue-badge').textContent = `队列 ${ls.queueRemaining || 1}`;
      $('#live-progress-bar').style.width = `${Math.max(8, pct)}%`;
      $('#live-progress-text').textContent = ls.progressMax > 0 ? `步数 ${ls.progressValue} / ${ls.progressMax}` : '处理中...';

      const thumb = $('#live-preview-thumb');
      if (ls.lastPreviewDataUrl) {
        thumb.src = ls.lastPreviewDataUrl;
        thumb.classList.remove('hidden');
      } else {
        thumb.classList.add('hidden');
      }
    } else {
      dot.classList.add('online');
      text.textContent = '就绪';
      banner.classList.add('hidden');
    }
  }

  // ========================
  // System Info & Status
  // ========================
  async function loadSystemInfo() {
    const info = await api('/api/system/info');
    state.systemInfo = info;
    renderDrivesAndBookmarks();
    renderNetworkInfo();
    loadGitStatus();
    loadTelaStatus();
  }

  let comfyStatusInFlight = null;
  async function refreshComfyStatus() {
    if (comfyStatusInFlight) return comfyStatusInFlight;
    comfyStatusInFlight = (async () => {
      try {
        const data = await api('/api/comfy/status');
        state.liveState = { ...state.liveState, ...(data.liveState || {}), online: data.online };
        updateLiveUI();

        const vramBadge = $('#vram-badge');
        const hwBox = $('#control-hardware-info');
        if (data.online && data.stats) {
          const dev = data.stats.devices?.[0] || null;
          const sys = data.stats.system || {};
          if (dev?.vram_total) {
            const pct = Math.round(((dev.vram_total - dev.vram_free) / dev.vram_total) * 100);
            vramBadge.textContent = `VRAM ${pct}%`;
            vramBadge.classList.remove('hidden');
          }
          hwBox.innerHTML = `
            <div class="kv-row"><span>状态</span><span style="color:var(--green);font-weight:600">在线</span></div>
            ${dev ? `<div class="kv-row"><span>GPU</span><span>${escapeHtml(dev.name || dev.type)}</span></div>` : ''}
            ${dev?.vram_total ? `<div class="kv-row"><span>显存</span><span>${formatBytes(dev.vram_total - dev.vram_free)} / ${formatBytes(dev.vram_total)}</span></div>` : ''}
            ${sys.ram_total ? `<div class="kv-row"><span>内存</span><span>${formatBytes(sys.ram_total - sys.ram_free)} / ${formatBytes(sys.ram_total)}</span></div>` : ''}
            ${sys.pytorch_version ? `<div class="kv-row"><span>PyTorch</span><span>${escapeHtml(sys.pytorch_version)}</span></div>` : ''}
          `;
        } else {
          vramBadge.classList.add('hidden');
          hwBox.innerHTML = `
            <div class="kv-row"><span>状态</span><span style="color:var(--red);font-weight:600">离线</span></div>
            <div class="kv-row"><span>目标</span><code>${escapeHtml(state.systemInfo?.comfyUrl || 'http://127.0.0.1:8188')}</code></div>
          `;
        }
        if (state.activeTab === 'control') refreshQueue();
      } catch {}
      finally {
        comfyStatusInFlight = null;
      }
    })();
    return comfyStatusInFlight;
  }

  async function refreshQueue() {
    const el = $('#control-queue-list');
    if (!state.comfyOnline) {
      el.innerHTML = '<div class="muted-text">ComfyUI 离线</div>';
      return;
    }
    try {
      const q = await api('/api/comfy/queue');
      const running = q.queue_running || [];
      const pending = q.queue_pending || [];
      if (!running.length && !pending.length) {
        el.innerHTML = '<div class="muted-text">队列空闲</div>';
        return;
      }
      let html = '';
      for (const item of running) {
        html += `<div class="queue-item"><span>运行中 #${escapeHtml(item[0])}</span><span class="pill-mini">${escapeHtml(String(item[1]).slice(0, 8))}</span></div>`;
      }
      for (const item of pending) {
        html += `<div class="queue-item"><span>排队中 #${escapeHtml(item[0])}</span><button class="btn-tiny btn-danger-soft" data-cancel-id="${escapeHtml(item[1])}">取消</button></div>`;
      }
      el.innerHTML = html;
      el.querySelectorAll('[data-cancel-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await api('/api/comfy/queue/clear', { method: 'POST', body: JSON.stringify({ deleteIds: [btn.dataset.cancelId] }) });
          showToast('已取消任务');
          refreshQueue();
        });
      });
    } catch {
      el.innerHTML = '<div class="muted-text">无法获取队列</div>';
    }
  }

  function renderNetworkInfo() {
    const el = $('#control-network-list');
    if (!state.systemInfo) return;
    const { port, network } = state.systemInfo;
    const rows = [];
    for (const item of network.tailscale || []) {
      const url = `http://${item.ip}:${port}`;
      rows.push(`<div class="kv-row"><span>Tailscale 远程</span><code class="copyable" data-copy="${url}">${url}</code></div>`);
    }
    if (!network.tailscale?.length) {
      rows.push(`<div class="kv-row"><span>Tailscale 远程</span><span class="muted-text">未连接</span></div>`);
    }
    for (const item of network.lan || []) {
      const url = `http://${item.ip}:${port}`;
      rows.push(`<div class="kv-row"><span>局域网 (${escapeHtml(item.interface)})</span><code class="copyable" data-copy="${url}">${url}</code></div>`);
    }
    el.innerHTML = rows.join('');
    el.querySelectorAll('.copyable').forEach((node) => {
      node.style.cursor = 'pointer';
      node.addEventListener('click', () => copyText(node.dataset.copy));
    });
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); showToast('已复制'); }
    catch { showToast(text); }
  }

  // ========================
  // Tabs
  // ========================
  function switchTab(tabName) {
    state.activeTab = tabName;
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
    $$('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    updateFloatingRunBar();
    if (tabName === 'gallery') loadGallery();
    if (tabName === 'control') { refreshComfyStatus(); loadTelaStatus(); }
    if (tabName === 'files' && !state.dirItems.length && state.currentDir) loadDirectory(state.currentDir, false);
  }

  function updateFloatingRunBar() {
    $('#floating-run-bar').classList.toggle('hidden', !(state.activeTab === 'run' && (state.currentWorkflow || state.selectedTelaWf)));
  }

  $$('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // ========================
  // Workflows & Upscale Pipeline
  // ========================
  async function loadWorkflowList() {
    const data = await api('/api/workflows');
    state.workflows = data.workflows || [];
    if (typeof data.objectInfoVersion === 'number' && data.objectInfoVersion !== state.objectInfoVersion) {
      state.objectInfoVersion = data.objectInfoVersion;
      state.workflowCache.clear();
    }
    // Drop stale cached workflows whose mtimeMs/size/objectInfoVersion changed
    for (const wfMeta of state.workflows) {
      const sig = `${wfMeta.mtimeMs}|${wfMeta.size}|oi${state.objectInfoVersion}`;
      const hit = state.workflowCache.get(wfMeta.path);
      if (hit && hit.sig !== sig) state.workflowCache.delete(wfMeta.path);
    }
    renderWorkflowChips();
    if (!state.currentWorkflow && state.workflows.length > 0) {
      await loadWorkflowByPath(state.workflows[0].path);
    }
    // Pre-warm remaining workflows silently in background for 0ms instant switching!
    prewarmOtherWorkflows();
  }

  function prewarmOtherWorkflows() {
    const others = state.workflows.filter((w) => !state.workflowCache.has(w.path)).slice(0, 6);
    others.forEach((wfMeta, idx) => {
      setTimeout(async () => {
        if (state.workflowCache.has(wfMeta.path)) return;
        try {
          const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ path: wfMeta.path }) });
          const oiVer = typeof wf.objectInfoVersion === 'number' ? wf.objectInfoVersion : state.objectInfoVersion;
          state.workflowCache.set(wfMeta.path, { sig: `${wfMeta.mtimeMs}|${wfMeta.size}|oi${oiVer}`, wf });
        } catch {}
      }, 250 + idx * 180);
    });
  }

  function getWorkflowTag(wf) {
    const n = wf.name || '';
    if (n.includes('Tela')) return n.includes('图生视频') ? 'Tela 图生视频' : 'Tela 文生视频';
    if (/illustrious|光辉/i.test(n)) return (n.includes('图生图') || n.includes('重绘')) ? '光辉图生图/重绘' : '光辉文生图';
    if (n.includes('超分') && n.includes('补帧')) return '超分补帧';
    if (n.includes('图生视频')) return '图生视频';
    if (n.includes('文生视频')) return '文生视频';
    if (n.includes('局部重绘')) return '局部重绘';
    if (n.includes('图生图')) return '图生图';
    if (n.includes('超分')) return '超分';
    if (/krea/i.test(n)) return 'Krea2 文生图';
    if (n.includes('全能') || n.includes('文生图')) return '文生图';
    return '工作流';
  }

  const TELA_VIRTUAL_WFS = [
    { path: '__tela_i2v__', name: 'Tela-图生视频', mode: 'i2v', tag: 'Tela 独立' },
    { path: '__tela_t2v__', name: 'Tela-文生视频', mode: 't2v', tag: 'Tela 独立' }
  ];
  const TELA_DRAFT_KEY = 'cmh_tela_draft_v1';

  try {
    const savedTela = JSON.parse(localStorage.getItem(TELA_DRAFT_KEY) || 'null');
    if (savedTela && typeof savedTela === 'object') {
      if (savedTela.t2v) {
        if (savedTela.t2v.audio === 'off') savedTela.t2v.audio = 'none';
        state.telaDraft.t2v = { ...state.telaDraft.t2v, ...savedTela.t2v };
      }
      if (savedTela.i2v) {
        if (savedTela.i2v.audio === 'off') savedTela.i2v.audio = 'none';
        state.telaDraft.i2v = { ...state.telaDraft.i2v, ...savedTela.i2v };
      }
    }
  } catch {}

  function saveTelaDraft() {
    try { localStorage.setItem(TELA_DRAFT_KEY, JSON.stringify(state.telaDraft)); } catch {}
  }

  function upsertTelaJob(job) {
    if (!job || !job.id) return;
    const idx = state.telaJobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) state.telaJobs[idx] = job;
    else state.telaJobs.unshift(job);
    state.telaJobs = state.telaJobs.slice(0, 20);
  }

  async function loadTelaJobs() {
    try {
      const data = await api('/api/tela/jobs');
      state.telaJobs = Array.isArray(data.jobs) ? data.jobs : [];
      if (state.selectedTelaWf) renderTelaJobsList();
    } catch {}
  }

  function renderTelaJobsList() {
    const listEl = $('#tela-jobs-list');
    if (!listEl) return;
    const jobs = state.telaJobs || [];
    if (!jobs.length) {
      listEl.innerHTML = '<div class="muted-text" style="font-size:12px;">暂无 Tela 独立任务</div>';
      return;
    }
    listEl.innerHTML = jobs.slice(0, 6).map((j) => {
      const isRun = j.status === 'queued' || j.status === 'in_progress';
      const isDone = j.status === 'completed';
      const statusBadge = isDone
        ? '<span style="color:var(--green);font-weight:600;">● 已完成</span>'
        : isRun
          ? `<span style="color:#a78bfa;font-weight:600;">◐ ${j.status === 'queued' ? '排队中' : `生成中 ${j.progress || 0}%`}</span>`
          : j.status === 'cancelled'
            ? '<span class="muted-text">已取消</span>'
            : `<span style="color:#f87171;font-weight:600;">✕ 失败</span>`;
      const meta = `${j.mode === 'i2v' ? '图生视频' : '文生视频'} · ${escapeHtml(j.size)} · ${j.frames}帧${j.elapsedS ? ` · ${j.elapsedS.toFixed(0)}s` : ''}`;
      return `
        <div class="tela-job-card">
          <div class="tela-job-top">
            <div>${statusBadge} <span class="muted-text" style="margin-left:6px;font-size:11px;">${meta}</span></div>
            <span class="muted-text" style="font-size:10.5px;">s${j.seed}</span>
          </div>
          <div class="tela-job-prompt">${escapeHtml(j.prompt || '')}</div>
          ${isRun ? `<div class="progress-track" style="margin-top:6px;"><div class="progress-fill" style="width:${Math.max(4, j.progress || 0)}%"></div></div>` : ''}
          ${j.error ? `<div style="margin-top:5px;font-size:11px;color:#f87171;word-break:break-word;">${escapeHtml(j.error)}</div>` : ''}
          <div class="tela-job-actions">
            ${isRun ? `<button type="button" class="btn btn-danger-soft btn-xs" data-tela-cancel="${escapeHtml(j.id)}">取消任务</button>` : ''}
            ${isDone && j.outputPath ? `
              <button type="button" class="btn btn-solid btn-xs" data-tela-preview="${escapeHtml(j.outputPath)}" data-tela-name="${escapeHtml(j.filename || 'Tela.mp4')}">播放视频</button>
              <button type="button" class="btn btn-outline btn-xs" data-tela-post="${escapeHtml(j.outputPath)}">送去超分/补帧</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
    listEl.querySelectorAll('[data-tela-cancel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api(`/api/tela/jobs/${encodeURIComponent(btn.dataset.telaCancel)}/cancel`, { method: 'POST', body: '{}' });
          showToast('已取消 Tela 任务');
          loadTelaJobs();
        } catch (err) { showErrorModal(err.message); }
      });
    });
    listEl.querySelectorAll('[data-tela-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.telaPreview;
        openMediaPreview({
          title: btn.dataset.telaName,
          url: rawUrl(p, false),
          downloadUrl: rawUrl(p, true),
          posterSrc: thumbUrl(p, 420),
          localPath: p,
          category: 'video'
        });
      });
    });
    listEl.querySelectorAll('[data-tela-post]').forEach((btn) => {
      btn.addEventListener('click', () => sendVideoPathToPostProcess(btn.dataset.telaPost));
    });
  }

  async function sendVideoPathToPostProcess(localPath) {
    try {
      showToast('正在准备视频送入超分/补帧...');
      const res = await api('/api/comfy/input/from-local', { method: 'POST', body: JSON.stringify({ localPath }) });
      const targetWf = state.workflows.find((w) => w.name.includes('视频超分') || w.name.includes('补帧'));
      if (targetWf) {
        const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ path: targetWf.path }) });
        closeModal('media-modal');
        state.selectedTelaWf = null;
        $('#tela-standalone-workspace')?.classList.add('hidden');
        setCurrentWorkflow(wf, false);
        renderWorkflowChips();
        const loadNode = wf.nodesMeta.find((n) => n.classType === 'LoadVideo');
        if (loadNode) setParamValue(loadNode.id, 'file', res.comfyName);
        if (state.enabledStageKeys.size === 0) {
          const keys = new Set((wf.pipelineStages || []).map((s) => s.key));
          if (keys.has('rtx_vsr')) state.enabledStageKeys.add('rtx_vsr');
          if (keys.has('rife_interp')) state.enabledStageKeys.add('rife_interp');
          saveDraftToLocal();
        }
        renderPipelineStages();
        renderWorkflowNodes();
        switchTab('run');
        showToast(`已送入 ${targetWf.name}（若 ComfyUI 未开请先启动桌面端）`);
      } else {
        showToast(`已复制 ${res.comfyName} 到 Input`);
      }
    } catch (err) { showErrorModal(err.message); }
  }

  function renderTelaWorkspaceStatus() {
    const el = $('#tela-ws-status');
    if (!el) return;
    const t = state.telaStatus;
    if (!t) {
      el.innerHTML = '<span class="muted-text">检测中...</span>';
      return;
    }
    const isReady = Boolean(t.online && (!t.health || t.health.ready !== false));
    const isLoading = Boolean(t.online && t.health && t.health.ready === false);
    if (isReady) {
      el.innerHTML = `<span style="color:var(--green);font-weight:600;">● Tela 已就绪</span> <span class="muted-text" style="font-size:11px;">(显存空闲 ${t.health?.vram_free_mb || '?'} MB)</span>`;
    } else if (isLoading) {
      el.innerHTML = '<span style="color:#f59e0b;font-weight:600;">◐ 正在加载模型权重 (~30s)...</span>';
    } else {
      el.innerHTML = '<span class="muted-text">○ 未启动（可点右侧启动）</span>';
    }
  }

  function openTelaStandalone(wfPath) {
    state.selectedTelaWf = wfPath;
    state.pendingWorkflowPath = null;
    $('#workflow-workspace').classList.add('hidden');
    $('#workflow-empty').classList.add('hidden');
    $('#tela-standalone-workspace').classList.remove('hidden');
    renderWorkflowChips();
    renderTelaWorkspace();
    updateFloatingRunBar();
    loadTelaStatus();
    loadTelaJobs();
  }

  async function inspectTelaImageDims(draft, localPath, comfyName) {
    try {
      const qs = localPath ? `path=${encodeURIComponent(localPath)}` : `comfyName=${encodeURIComponent(comfyName)}`;
      const info = await api(`/api/tela/image-size?${qs}`);
      if (info?.ok) {
        draft.imageWidth = info.width;
        draft.imageHeight = info.height;
        draft.recommendedSize = info.recommendedSize;
        if (info.recommendedSize) draft.size = info.recommendedSize;
        saveTelaDraft();
        if (state.selectedTelaWf === '__tela_i2v__') renderTelaWorkspace();
      }
    } catch {}
  }

  function renderTelaWorkspace() {
    const box = $('#tela-standalone-workspace');
    if (!box || !state.selectedTelaWf) return;
    const isI2V = state.selectedTelaWf === '__tela_i2v__';
    const mode = isI2V ? 'i2v' : 't2v';
    const draft = state.telaDraft[mode];

    const sizePresets = [
      ...(isI2V && draft.recommendedSize ? [{ label: `匹配原图 (${draft.recommendedSize.replace('x', '×')})`, v: draft.recommendedSize }] : []),
      { label: '16:9 横屏', v: '832x480' },
      { label: '9:16 竖屏', v: '480x832' },
      { label: '1:1 方形', v: '640x640' },
      { label: '4:3 横屏', v: '736x544' },
      { label: '3:4 竖屏', v: '544x736' }
    ];
    const uniqueSizes = [];
    const seen = new Set();
    for (const p of sizePresets) {
      if (seen.has(p.v)) continue;
      seen.add(p.v);
      uniqueSizes.push(p);
    }

    const framePresets = [
      { label: '2秒 (49帧)', v: 49 },
      { label: '3秒 (73帧)', v: 73 },
      { label: '4秒 (97帧)', v: 97 },
      { label: '5秒 (121帧)', v: 121 }
    ];

    const previewImgUrl = isI2V && draft.imagePath ? thumbUrl(draft.imagePath, 240) : '';

    box.innerHTML = `
      <div class="wf-meta-bar">
        <div class="wf-title-wrap">
          <h3>${isI2V ? 'Tela-图生视频' : 'Tela-文生视频'}</h3>
          <span class="pill-mini" style="background:rgba(16,185,129,0.16);color:#34d399;">省 ~3GB 内存</span>
        </div>
      </div>

      <div class="surface-card">
        <div class="tela-status-bar">
          <div id="tela-ws-status" style="font-size:12.5px;">检测中...</div>
          <div class="section-actions">
            <button type="button" class="btn btn-solid btn-xs" id="btn-tela-ws-launch">启动引擎</button>
            <button type="button" class="btn btn-danger-soft btn-xs" id="btn-tela-ws-stop">停止</button>
          </div>
        </div>
        <div class="card-desc mt-8">直连 Tela C++20 引擎（端口 8765），<strong>无需打开 ComfyUI</strong>。出片自动存入画廊，满意再送去超分/补帧。</div>
      </div>

      ${isI2V ? `
      <div class="surface-card">
        <div class="card-title" style="margin-bottom:8px;">首帧图片</div>
        ${draft.imagePath ? `
          <div class="tela-preview-box">
            <img class="tela-preview-thumb" src="${escapeHtml(previewImgUrl)}" alt="首帧预览" />
            <div class="tela-preview-meta">
              <div class="tela-preview-name">${escapeHtml(draft.comfyName || draft.imagePath.split(/[\\/]/).pop() || '')}</div>
              <div>${draft.imageWidth ? `原图 ${draft.imageWidth}×${draft.imageHeight}` : '已选图片'}${draft.recommendedSize ? ` · 已自动匹配 ${draft.recommendedSize.replace('x', '×')}` : ''}</div>
            </div>
          </div>
        ` : `<div class="muted-text" style="font-size:12px;margin-bottom:8px;">尚未选择首帧图片</div>`}
        <div class="btn-grid-2">
          <label class="btn btn-solid btn-sm upload-trigger" style="text-align:center;">
            手机上传
            <input type="file" id="tela-img-upload" accept="image/*" hidden />
          </label>
          <button type="button" class="btn btn-outline btn-sm" id="btn-tela-img-pc">电脑盘选</button>
        </div>
      </div>
      ` : ''}

      <div class="surface-card">
        <div class="param-label-row" style="margin-bottom:6px;">
          <span class="card-title" style="margin:0;">视频提示词（画面 / 运镜 / 音效）</span>
          <button type="button" class="btn-tiny btn-ghost btn-clear-ta" id="btn-tela-clear-prompt">清空</button>
        </div>
        <textarea id="tela-prompt-input" rows="5" placeholder="描述画面动作、镜头运动、光影和声音氛围...">${escapeHtml(draft.prompt || '')}</textarea>
        <div style="margin-top:10px;">
          <div class="param-label-row" style="margin-bottom:4px;">
            <label class="param-label" for="tela-neg-input">负面提示词（可选）</label>
            <button type="button" class="btn-tiny btn-ghost btn-clear-ta" id="btn-tela-clear-neg">清空</button>
          </div>
          <input type="text" id="tela-neg-input" value="${escapeHtml(draft.promptNeg || '')}" placeholder="例如：blurry, text, watermark" />
        </div>
      </div>

      <div class="surface-card">
        <div class="card-title">画面尺寸与比例</div>
        <div class="tela-chip-row">
          ${uniqueSizes.map((p) => `<button type="button" class="tela-chip ${draft.size === p.v ? 'active' : ''}" data-tela-size="${p.v}">${escapeHtml(p.label)} (${p.v.replace('x', '×')})</button>`).join('')}
        </div>
        <div style="margin-top:8px;">
          <input type="text" id="tela-size-input" value="${escapeHtml(draft.size)}" placeholder="宽x高，例如 832x480" />
        </div>

        <div class="card-title" style="margin-top:12px;">视频时长（24fps 帧数）</div>
        <div class="tela-chip-row">
          ${framePresets.map((p) => `<button type="button" class="tela-chip ${Number(draft.frames) === p.v ? 'active' : ''}" data-tela-frames="${p.v}">${escapeHtml(p.label)}</button>`).join('')}
        </div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;">
          <input type="number" id="tela-frames-input" min="17" max="241" step="4" value="${Number(draft.frames) || 73}" style="flex:1;" />
          <span class="muted-text" style="font-size:12px;flex-shrink:0;" id="tela-duration-label">约 ${((Number(draft.frames) || 73) / 24).toFixed(1)} 秒</span>
        </div>

        <div class="toggle-row" style="margin-top:12px;">
          <span class="param-label">生成有声音频</span>
          <label class="ios-switch"><input type="checkbox" id="tela-audio-toggle" ${draft.audio !== 'off' && draft.audio !== 'none' ? 'checked' : ''} /><span class="ios-slider"></span></label>
        </div>

        <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
          <span class="param-label" style="flex-shrink:0;">固定种子</span>
          <input type="number" id="tela-seed-input" min="0" value="${Number(draft.seed) || 0}" style="flex:1;" />
          <button type="button" class="btn btn-outline btn-xs" id="btn-tela-rand-seed">随机</button>
        </div>
      </div>

      <div class="surface-card">
        <div class="card-head-row" style="margin-bottom:4px;">
          <div class="card-title">最近 Tela 独立任务</div>
          <button type="button" class="btn btn-outline btn-xs" id="btn-tela-jobs-refresh">刷新</button>
        </div>
        <div id="tela-jobs-list"><div class="muted-text" style="font-size:12px;">加载中...</div></div>
      </div>
    `;

    renderTelaWorkspaceStatus();
    renderTelaJobsList();

    $('#btn-tela-ws-launch')?.addEventListener('click', () => $('#btn-tela-launch')?.click());
    $('#btn-tela-ws-stop')?.addEventListener('click', () => $('#btn-tela-stop')?.click());
    $('#btn-tela-jobs-refresh')?.addEventListener('click', () => { loadTelaStatus(); loadTelaJobs(); });

    $('#tela-img-upload')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        showToast('上传首帧图片中...');
        const fd = new FormData();
        fd.append('file', file);
        const res = await api('/api/comfy/input/upload', { method: 'POST', body: fd });
        draft.imagePath = res.path;
        draft.comfyName = res.comfyName;
        saveTelaDraft();
        renderTelaWorkspace();
        showToast(`已上传 ${res.comfyName}`);
        inspectTelaImageDims(draft, res.path, res.comfyName);
      } catch (err) { showErrorModal(err.message); }
    });
    $('#btn-tela-img-pc')?.addEventListener('click', () => {
      openPcPicker({
        title: '选择 Tela 首帧图片',
        filterCategory: 'image',
        onSelect: async (item) => {
          try {
            draft.imagePath = item.path;
            draft.comfyName = item.name;
            saveTelaDraft();
            renderTelaWorkspace();
            showToast(`已选用 ${item.name}`);
            inspectTelaImageDims(draft, item.path, '');
          } catch (err) { showErrorModal(err.message); }
        }
      });
    });

    $('#tela-prompt-input')?.addEventListener('input', (e) => { draft.prompt = e.target.value; saveTelaDraft(); });
    $('#btn-tela-clear-prompt')?.addEventListener('click', () => {
      draft.prompt = '';
      const ta = $('#tela-prompt-input');
      if (ta) ta.value = '';
      saveTelaDraft();
    });
    $('#tela-neg-input')?.addEventListener('input', (e) => { draft.promptNeg = e.target.value; saveTelaDraft(); });
    $('#btn-tela-clear-neg')?.addEventListener('click', () => {
      draft.promptNeg = '';
      const inp = $('#tela-neg-input');
      if (inp) inp.value = '';
      saveTelaDraft();
    });
    $('#tela-size-input')?.addEventListener('input', (e) => { draft.size = e.target.value.trim(); saveTelaDraft(); });
    box.querySelectorAll('[data-tela-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.size = btn.dataset.telaSize;
        saveTelaDraft();
        renderTelaWorkspace();
      });
    });
    $('#tela-frames-input')?.addEventListener('input', (e) => {
      draft.frames = Math.max(17, Math.min(241, parseInt(e.target.value, 10) || 73));
      const lbl = $('#tela-duration-label');
      if (lbl) lbl.textContent = `约 ${(draft.frames / 24).toFixed(1)} 秒`;
      saveTelaDraft();
    });
    box.querySelectorAll('[data-tela-frames]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.frames = parseInt(btn.dataset.telaFrames, 10) || 73;
        saveTelaDraft();
        renderTelaWorkspace();
      });
    });
    $('#tela-audio-toggle')?.addEventListener('change', (e) => { draft.audio = e.target.checked ? 'generate' : 'none'; saveTelaDraft(); });
    $('#tela-seed-input')?.addEventListener('input', (e) => { draft.seed = Math.max(0, parseInt(e.target.value, 10) || 0); saveTelaDraft(); });
    $('#btn-tela-rand-seed')?.addEventListener('click', () => {
      draft.seed = Math.floor(Math.random() * 2147483647);
      saveTelaDraft();
      const inp = $('#tela-seed-input');
      if (inp) inp.value = draft.seed;
    });
  }

  function renderWorkflowChips() {
    const box = $('#workflow-chips');
    const activeTarget = state.selectedTelaWf || state.pendingWorkflowPath || (state.currentWorkflow && state.currentWorkflow.path);
    const telaHtml = TELA_VIRTUAL_WFS.map((wf) => {
      const active = activeTarget === wf.path;
      return `
        <button type="button" class="wf-list-item tela-standalone ${active ? 'active' : ''}" data-tela-wf="${escapeHtml(wf.path)}">
          <div class="wf-list-left">
            <span class="wf-radio"></span>
            <div class="wf-list-text">
              <div class="wf-list-name">${escapeHtml(wf.name)}</div>
              <div class="wf-list-meta">无需 ComfyUI · 省内存</div>
            </div>
          </div>
          <span class="pill-mini">${escapeHtml(wf.tag)}</span>
        </button>
      `;
    }).join('');

    const comfyHtml = state.workflows
      .map((wf) => {
        const active = activeTarget === wf.path;
        const loading = state.pendingWorkflowPath === wf.path;
        const tag = getWorkflowTag(wf);
        return `
          <button type="button" class="wf-list-item ${active ? 'active' : ''} ${loading ? 'loading' : ''}" data-wf-path="${escapeHtml(wf.path)}">
            <div class="wf-list-left">
              <span class="wf-radio"></span>
              <div class="wf-list-text">
                <div class="wf-list-name">${escapeHtml(wf.name)}</div>
                <div class="wf-list-meta">${loading ? '加载中...' : formatTime(wf.mtimeMs)}</div>
              </div>
            </div>
            <span class="pill-mini">${escapeHtml(tag)}</span>
          </button>
        `;
      })
      .join('');

    if (!state.workflows.length && !telaHtml) {
      box.innerHTML = '<div class="muted-text" style="padding:10px;">未找到工作流，请点右上角导入或盘内选取</div>';
      return;
    }
    box.innerHTML = telaHtml + comfyHtml;
    box.querySelectorAll('[data-tela-wf]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openTelaStandalone(btn.dataset.telaWf);
      });
    });
    box.querySelectorAll('[data-wf-path]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        state.selectedTelaWf = null;
        $('#tela-standalone-workspace')?.classList.add('hidden');
        loadWorkflowByPath(btn.dataset.wfPath);
      });
    });
  }

  async function loadWorkflowByPath(filePath, force = false) {
    // Dismiss iOS keyboard smoothly so layout doesn't swallow the tap after editing an input!
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      try { document.activeElement.blur(); } catch {}
    }
    // Persist current workflow draft before leaving it
    if (state.currentWorkflow?.path && Object.keys(state.overrides || {}).length > 0) {
      saveDraftToLocal();
    }

    const wfMeta = state.workflows.find((w) => w.path === filePath);
    const sig = wfMeta ? `${wfMeta.mtimeMs}|${wfMeta.size}|oi${state.objectInfoVersion}` : '';
    const cached = !force && state.workflowCache.get(filePath);

    // 0ms instant switch when cached!
    if (cached && (!sig || cached.sig === sig)) {
      state.pendingWorkflowPath = null;
      state.workflowLoadSeq++;
      setCurrentWorkflow(cached.wf);
      return;
    }

    const seq = ++state.workflowLoadSeq;
    state.pendingWorkflowPath = filePath;
    renderWorkflowChips(); // Immediate visual active feedback

    try {
      const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ path: filePath, force }) });
      if (seq !== state.workflowLoadSeq) return; // Ignore stale out-of-order response
      const oiVer = typeof wf.objectInfoVersion === 'number' ? wf.objectInfoVersion : state.objectInfoVersion;
      if (oiVer !== state.objectInfoVersion) {
        state.objectInfoVersion = oiVer;
        state.workflowCache.clear();
      }
      state.workflowCache.set(filePath, { sig: wfMeta ? `${wfMeta.mtimeMs}|${wfMeta.size}|oi${oiVer}` : `${wf.mtimeMs || ''}|oi${oiVer}`, wf });
      state.pendingWorkflowPath = null;
      setCurrentWorkflow(wf);
    } catch (err) {
      if (seq !== state.workflowLoadSeq) return;
      state.pendingWorkflowPath = null;
      renderWorkflowChips();
      showErrorModal(`加载工作流失败：${err.message}`);
    }
  }

  function getParamValue(nodeId, paramName, fallback) {
    if (state.overrides[nodeId] && Object.prototype.hasOwnProperty.call(state.overrides[nodeId], paramName)) {
      return state.overrides[nodeId][paramName];
    }
    return fallback;
  }

  const DRAFT_KEY_PREFIX = 'cmh_draft_v1_';
  const JOB_STATES_KEY = 'cmh_job_states_v1';

  try {
    state.lastKnownJobStates = JSON.parse(localStorage.getItem(JOB_STATES_KEY) || '{}') || {};
  } catch { state.lastKnownJobStates = {}; }

  function getWorkflowNodeSig(wf) {
    if (!wf?.nodesMeta) return '';
    return wf.nodesMeta.map((n) => `${n.id}:${n.classType}`).sort().join('|');
  }

  function saveDraftToLocal() {
    if (!state.currentWorkflow?.path) return;
    try {
      const payload = {
        nodeSig: getWorkflowNodeSig(state.currentWorkflow),
        overrides: state.overrides,
        enabledStageKeys: [...state.enabledStageKeys],
        targetUpscaleFactor: state.targetUpscaleFactor,
        targetFps: state.targetFps,
        savedAt: Date.now()
      };
      localStorage.setItem(DRAFT_KEY_PREFIX + state.currentWorkflow.path, JSON.stringify(payload));
      updateDraftIndicator(true);
    } catch {}
  }

  function loadDraftFromLocal(wfPath, expectedSig = '') {
    if (!wfPath) return null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY_PREFIX + wfPath);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (expectedSig && parsed?.nodeSig !== expectedSig) {
        // Workflow structure/node IDs changed: discard stale draft cleanly
        localStorage.removeItem(DRAFT_KEY_PREFIX + wfPath);
        return null;
      }
      return parsed;
    } catch { return null; }
  }

  function clearDraftFromLocal(wfPath) {
    if (!wfPath) return;
    try { localStorage.removeItem(DRAFT_KEY_PREFIX + wfPath); } catch {}
    updateDraftIndicator(false);
  }

  function updateDraftIndicator(hasDraft) {
    const el = $('#wf-draft-indicator');
    if (el) el.classList.toggle('hidden', !hasDraft);
  }

  function fireCompletionNotification(title, body) {
    showToast(`${title}: ${body}`, 4000);
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body, icon: '/icon.svg' });
      }
    } catch {}
    try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch {}
  }

  async function syncJobsAfterReconnect(notifyFinished = true) {
    try {
      const data = await api('/api/jobs/recent');
      const jobs = data.jobs || [];
      let newlyDone = 0;
      let newlyErr = 0;
      const nextMap = { ...state.lastKnownJobStates };

      for (const j of jobs) {
        const prev = state.lastKnownJobStates[j.promptId];
        if (notifyFinished && prev && prev !== j.status) {
          if (j.status === 'completed') newlyDone++;
          else if (j.status === 'error') newlyErr++;
        }
        nextMap[j.promptId] = j.status;
      }

      // Trim stored map
      const keys = Object.keys(nextMap);
      if (keys.length > 60) {
        const keep = new Set(jobs.map((x) => x.promptId));
        for (const k of keys) if (!keep.has(k)) delete nextMap[k];
      }
      state.lastKnownJobStates = nextMap;
      try { localStorage.setItem(JOB_STATES_KEY, JSON.stringify(nextMap)); } catch {}

      if (newlyDone > 0) {
        fireCompletionNotification('ComfyStudio 生成完成', `你锁屏/离开期间完成了 ${newlyDone} 个任务`);
        if (state.activeTab === 'gallery') loadGallery();
      } else if (newlyErr > 0) {
        fireCompletionNotification('ComfyStudio 任务异常', `有 ${newlyErr} 个任务执行出错，请到「控制」查看`);
      }

      renderRecentJobs(jobs);
    } catch {}
  }

  function renderRecentJobs(jobs) {
    const el = $('#control-jobs-list');
    if (!el) return;
    if (!jobs || !jobs.length) {
      el.innerHTML = '<div class="muted-text">暂无记录</div>';
      return;
    }
    const statusLabel = { completed: '已完成', running: '运行中', error: '出错' };
    el.innerHTML = jobs.slice(0, 10).map((j) => {
      const sec = j.finishedAt && j.startedAt ? `${Math.max(1, Math.round((j.finishedAt - j.startedAt) / 1000))}s` : '';
      const cls = `job-status-${j.status || 'running'}`;
      return `
        <div class="job-row">
          <div class="job-row-top">
            <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(j.workflowName || '工作流')}</span>
            <span class="${cls}">${statusLabel[j.status] || j.status}${sec ? ` · ${sec}` : ''}</span>
          </div>
          <div class="muted-text" style="font-size:11px;">${formatTime(j.startedAt)}${j.outputs?.length ? ` · ${j.outputs.length} 项输出` : ''}${j.error ? ` · ${escapeHtml(j.error).slice(0, 60)}` : ''}</div>
        </div>
      `;
    }).join('');
  }

  function setParamValue(nodeId, paramName, value) {
    if (!state.overrides[nodeId]) state.overrides[nodeId] = {};
    state.overrides[nodeId][paramName] = value;
    saveDraftToLocal();
  }

  function setCurrentWorkflow(wf, skipDraftRestore = false) {
    state.currentWorkflow = wf;
    state.overrides = {};
    state.enabledStageKeys = new Set();

    // Auto-restore saved draft for this workflow (discarding stale drafts if node IDs changed)!
    let hasDraft = false;
    if (!skipDraftRestore && wf.path) {
      const draft = loadDraftFromLocal(wf.path, getWorkflowNodeSig(wf));
      if (draft && draft.overrides && Object.keys(draft.overrides).length > 0) {
        state.overrides = draft.overrides;
        hasDraft = true;
      }
      if (draft && Array.isArray(draft.enabledStageKeys)) {
        state.enabledStageKeys = new Set(draft.enabledStageKeys);
        if (draft.enabledStageKeys.length) hasDraft = true;
      }
      if (draft && Number(draft.targetUpscaleFactor) > 0) {
        state.targetUpscaleFactor = Number(draft.targetUpscaleFactor);
      }
      if (draft && Number(draft.targetFps) > 0) {
        state.targetFps = Number(draft.targetFps);
      }
    }
    updateDraftIndicator(hasDraft);

    $('#workflow-workspace').classList.remove('hidden');
    $('#workflow-empty').classList.add('hidden');
    $('#wf-current-name').textContent = wf.name || '未命名';
    $('#wf-format-badge').textContent = wf.format === 'api' ? 'API' : 'UI图';

    const warnBox = $('#wf-warnings-box');
    const warnings = wf.warnings || [];
    if (warnings.length) {
      warnBox.innerHTML = `<strong>兼容提示 (${warnings.length})</strong><ul>${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>`;
      warnBox.classList.remove('hidden');
    } else {
      warnBox.classList.add('hidden');
    }

    renderWorkflowChips();
    renderK2LauncherCard();
    renderPipelineStages();
    renderWorkflowNodes();
    updateFloatingRunBar();
  }

  function renderTierPresets(stages) {
    const row = $('#pipeline-tier-presets');
    if (!row) return;
    const keys = new Set(stages.map((s) => s.key));
    const isVideo = isCurrentWorkflowVideo();
    const presets = isVideo
      ? [
          { id: 'draft', label: '原画极速', target: [] },
          { id: 'rtx', label: 'RTX 2×', target: ['rtx_vsr'].filter((k) => keys.has(k)) },
          { id: 'rife', label: '48fps', target: ['rife_interp'].filter((k) => keys.has(k)) },
          { id: 'rtx_rife', label: '超分+补帧', target: ['rtx_vsr', 'rife_interp'].filter((k) => keys.has(k)) }
        ].filter((p) => p.id === 'draft' || p.target.length > 0)
      : [
          { id: 'draft', label: '极速草稿', target: [] },
          { id: 'hires', label: '轻二采', target: ['hires_latent'].filter((k) => keys.has(k)) },
          { id: 'fast4k', label: '极速 4K', target: ['realesrgan', 'scale_4k'].filter((k) => keys.has(k)) },
          { id: 'final', label: '定稿精修', target: ['realesrgan', 'scale_4k', 'usdu'].filter((k) => keys.has(k)) }
        ].filter((p) => p.id === 'draft' || p.target.length > 0);

    const curKey = [...state.enabledStageKeys].sort().join(',');
    row.innerHTML = presets.map((p) => {
      const pKey = [...p.target].sort().join(',');
      return `<button type="button" class="tier-btn ${curKey === pKey ? 'active' : ''}" data-tier="${p.id}">${p.label}</button>`;
    }).join('');

    row.querySelectorAll('.tier-btn').forEach((btn) => {
      const p = presets.find((x) => x.id === btn.dataset.tier);
      btn.addEventListener('click', () => {
        state.enabledStageKeys = new Set(p.target);
        if (p.id === 'final') {
          const usduStage = stages.find((s) => s.key === 'usdu');
          const usduNode = usduStage?.nodes?.[0];
          if (usduNode) {
            setParamValue(usduNode.nodeId, 'upscale_by', 1.5);
            setParamValue(usduNode.nodeId, 'steps', 4);
            setParamValue(usduNode.nodeId, 'denoise', 0.2);
          }
        }
        saveDraftToLocal();
        renderPipelineStages();
        showToast(`已切换档位：${p.label}`);
      });
    });
  }

  function renderPipelineStages() {
    const card = $('#pipeline-stages-card');
    const listEl = $('#pipeline-stages-list');
    const stages = state.currentWorkflow?.pipelineStages || [];

    if (!stages.length) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    $('#pipeline-active-count').textContent = `${state.enabledStageKeys.size} 开启`;
    renderTierPresets(stages);
    listEl.innerHTML = '';

    for (const stage of stages) {
      const enabled = state.enabledStageKeys.has(stage.key);
      const item = document.createElement('div');
      item.className = `stage-item ${enabled ? 'enabled' : ''}`;

      item.innerHTML = `
        <div class="stage-top">
          <div style="min-width:0">
            <div class="stage-label">${escapeHtml(stage.label)}</div>
            <div class="stage-hint">${escapeHtml(stage.hint)}</div>
          </div>
          <label class="ios-switch">
            <input type="checkbox" ${enabled ? 'checked' : ''} />
            <span class="ios-slider"></span>
          </label>
        </div>
      `;

      item.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
        if (e.target.checked) state.enabledStageKeys.add(stage.key);
        else state.enabledStageKeys.delete(stage.key);
        saveDraftToLocal();
        renderPipelineStages();
      });

      if (enabled && stage.nodes?.some((n) => n.params?.length)) {
        const paramsWrap = document.createElement('div');
        paramsWrap.className = 'stage-params';

        for (const n of stage.nodes) {
          // For RTX VSR, only show fields that match the active resize_type!
          let rtxResizeType = null;
          if (stage.key === 'rtx_vsr') {
            const rtParam = (n.params || []).find((pp) => pp.name === 'resize_type');
            if (rtParam) rtxResizeType = String(getParamValue(n.nodeId, 'resize_type', rtParam.value) || 'Scale');
          }
          for (const p of n.params || []) {
            // Hide boilerplate/unused advanced fields on mobile summary
            if (['add_noise', 'return_with_leftover_noise', 'end_at_step', 'seam_fix_denoise', 'seam_fix_width', 'seam_fix_mask_blur', 'seam_fix_padding', 'force_uniform_tiles', 'batch_size', 'device', 'divisible_by'].includes(p.name)) {
              continue;
            }
            if (stage.key === 'rtx_vsr' && rtxResizeType) {
              if (p.name === 'scale' && rtxResizeType !== 'Scale') continue;
              if (p.name === 'megapixels' && rtxResizeType !== 'Keep Ratio' && rtxResizeType !== 'Preset Ratio') continue;
              if ((p.name === 'width' || p.name === 'height') && rtxResizeType !== 'Manual') continue;
              if (p.name === 'ratio_preset' && rtxResizeType !== 'Preset Ratio') continue;
              if (p.name === 'resize_method' && rtxResizeType !== 'Manual' && rtxResizeType !== 'Preset Ratio') continue;
            } else if (['ratio_preset', 'resize_method'].includes(p.name)) {
              continue;
            }
            const val = getParamValue(n.nodeId, p.name, p.value);
            const f = document.createElement('div');
            f.className = `param-field ${p.name === 'model_name' || (p.type === 'COMBO' && p.options?.length > 5) ? 'full' : ''}`;

            if (p.type === 'BOOLEAN') {
              f.innerHTML = `<div class="toggle-row"><span class="param-label">${escapeHtml(formatParamLabel(p.name, p.label))}</span><label class="ios-switch"><input type="checkbox" ${val ? 'checked' : ''} /><span class="ios-slider"></span></label></div>`;
              f.querySelector('input').addEventListener('change', (e) => setParamValue(n.nodeId, p.name, e.target.checked));
            } else if (p.type === 'COMBO' && Array.isArray(p.options)) {
              const sVal = String(val ?? '');
              f.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(p.name, p.label))}</span><select>${p.options.map((o) => `<option value="${escapeHtml(o)}" ${String(o) === sVal ? 'selected' : ''}>${escapeHtml(formatComboOptionLabel(o))}</option>`).join('')}</select>`;
              f.querySelector('select').addEventListener('change', (e) => {
                setParamValue(n.nodeId, p.name, e.target.value);
                if ((stage.key === 'realesrgan' && p.name === 'model_name') || (stage.key === 'rtx_vsr' && p.name === 'resize_type')) {
                  renderPipelineStages();
                }
              });
            } else {
              // Hide raw integer multiplier inside RIFE card since we show friendly target FPS selector right below!
              if (stage.key === 'rife_interp' && p.name === 'multiplier') continue;
              const step = p.type === 'INT' ? (p.step || 1) : (p.step || 0.05);
              let extra = '';
              if (stage.key === 'rtx_vsr' && p.name === 'scale') {
                const baseSz = getBaseVideoSize();
                const sc = Number(val) || 2.0;
                const hintTxt = baseSz
                  ? `预计输出：${Math.round(baseSz[0] * sc)} × ${Math.round(baseSz[1] * sc)}${Math.round(baseSz[1] * sc) > 2160 ? '（偏高，留意显存）' : ''}`
                  : `按源视频分辨率放大 ${sc}×（RTX GPU 硬件加速）`;
                const chips = [1.5, 2.0, 2.5, 3.0, 4.0];
                extra = `
                  <div class="param-hint-inline">${hintTxt}</div>
                  <div class="quick-chips-row">${chips.map((c) => `<button type="button" class="quick-chip-btn ${Math.abs(sc - c) < 0.03 ? 'active' : ''}" data-stage-scale="${c}">${c}×</button>`).join('')}</div>
                `;
              } else if (stage.key === 'scale_4k' && p.name === 'largest_size') {
                const chips = [
                  { label: '1.5K (1920)', v: 1920 },
                  { label: '2K (2048)', v: 2048 },
                  { label: '3K (2880)', v: 2880 },
                  { label: '4K (3840)', v: 3840 }
                ];
                extra = `<div class="quick-chips-row">${chips.map((c) => `<button type="button" class="quick-chip-btn ${Number(val) === c.v ? 'active' : ''}" data-stage-size="${c.v}">${c.label}</button>`).join('')}</div>`;
              }
              f.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(p.name, p.label))}</span><input type="number" step="${step}" value="${escapeHtml(val ?? '')}" />${extra}`;
              if (extra) f.classList.add('full');
              f.querySelector('input').addEventListener('input', (e) => {
                const num = p.type === 'INT' ? parseInt(e.target.value, 10) : parseFloat(e.target.value);
                if (!Number.isNaN(num)) {
                  setParamValue(n.nodeId, p.name, num);
                  if (stage.key === 'rtx_vsr' && p.name === 'scale') {
                    const baseSz = getBaseVideoSize();
                    const hint = f.querySelector('.param-hint-inline');
                    if (hint) hint.textContent = baseSz ? `预计输出：${Math.round(baseSz[0] * num)} × ${Math.round(baseSz[1] * num)}` : `按源视频分辨率放大 ${num}×（RTX GPU 硬件加速）`;
                  }
                }
              });
              f.querySelectorAll('[data-stage-scale]').forEach((btn) => {
                btn.addEventListener('click', () => {
                  setParamValue(n.nodeId, p.name, parseFloat(btn.dataset.stageScale));
                  renderPipelineStages();
                });
              });
              f.querySelectorAll('[data-stage-size]').forEach((btn) => {
                btn.addEventListener('click', () => {
                  setParamValue(n.nodeId, p.name, parseInt(btn.dataset.stageSize, 10));
                  renderPipelineStages();
                });
              });
            }
            paramsWrap.appendChild(f);
          }
        }

        // Custom target upscale factor picker (automatically converts between 2x AnimeJaNai & 4x RealESRGAN!)
        if (stage.key === 'realesrgan' && stage.scaleByNodeId) {
          const baseSz = getBaseVideoSize();
          const tf = Number(state.targetUpscaleFactor) || 2.0;
          const upNode = stage.nodes.find((nd) => nd.classType === 'UpscaleModelLoader');
          const curModel = upNode ? getParamValue(upNode.nodeId, 'model_name', upNode.params?.[0]?.value || '') : '';
          const nativeScale = /2x|animejanai/i.test(String(curModel)) && !/4x/i.test(String(curModel)) ? 2 : 4;
          const ratio = (tf / nativeScale).toFixed(2);
          const f = document.createElement('div');
          f.className = 'param-field full';
          const factors = [1.25, 1.5, 2.0, 3.0, 4.0];
          const resHint = baseSz
            ? `预计输出：${Math.round(baseSz[0] * tf)} × ${Math.round(baseSz[1] * tf)}（内部换算系数 ${ratio}）`
            : `按源视频分辨率放大 ${tf}×（内部换算系数 ${ratio}）`;
          f.innerHTML = `
            <span class="param-label">目标超分倍数（自动适配 ${nativeScale}× 模型）</span>
            <div class="quick-chips-row">${factors.map((v) => `<button type="button" class="quick-chip-btn ${Math.abs(tf - v) < 0.02 ? 'active' : ''}" data-target-factor="${v}">${v}×</button>`).join('')}</div>
            <div class="param-hint-inline">${resHint}</div>
          `;
          f.querySelectorAll('[data-target-factor]').forEach((btn) => {
            btn.addEventListener('click', () => {
              state.targetUpscaleFactor = parseFloat(btn.dataset.targetFactor);
              saveDraftToLocal();
              renderPipelineStages();
            });
          });
          paramsWrap.appendChild(f);
        }

        // Friendly target FPS picker for RIFE (48/72/96 direct lossless, 30/60 exact PyAV resample!)
        if (stage.key === 'rife_interp') {
          const curFps = Number(state.targetFps) || 48;
          const fpsOpts = [
            { v: 30, label: '30 fps', sub: '重采样' },
            { v: 48, label: '48 fps', sub: '推荐' },
            { v: 60, label: '60 fps', sub: '重采样' },
            { v: 72, label: '72 fps', sub: '无损3×' },
            { v: 96, label: '96 fps', sub: '无损4×' }
          ];
          const f = document.createElement('div');
          f.className = 'param-field full';
          const isExactDirect = curFps % 24 === 0;
          f.innerHTML = `
            <span class="param-label">目标帧率</span>
            <div class="quick-chips-row">${fpsOpts.map((o) => `<button type="button" class="quick-chip-btn ${curFps === o.v ? 'active' : ''}" data-target-fps="${o.v}">${o.label} · ${o.sub}</button>`).join('')}</div>
            <div class="param-hint-inline">${isExactDirect ? `原视频 24fps × ${curFps / 24} 无损直出 ${curFps}fps，音画完全同步` : `先插帧到 ${curFps === 30 ? 48 : 72}fps，完成后自动用 PyAV 精确重采样至 ${curFps}fps 并保留原声`}</div>
          `;
          f.querySelectorAll('[data-target-fps]').forEach((btn) => {
            btn.addEventListener('click', () => {
              state.targetFps = parseInt(btn.dataset.targetFps, 10);
              saveDraftToLocal();
              renderPipelineStages();
            });
          });
          paramsWrap.appendChild(f);
        }
        item.appendChild(paramsWrap);
      }

      listEl.appendChild(item);
    }
  }

  function getActiveSwitchHints(wf) {
    const hints = {};
    if (!wf?.prompt) return hints;
    for (const [swId, swNode] of Object.entries(wf.prompt)) {
      if (swNode.class_type !== 'ComfySwitchNode') continue;
      const swVal = Boolean(getParamValue(swId, 'switch', swNode.inputs?.switch));
      if (Array.isArray(swNode.inputs?.on_true)) hints[swNode.inputs.on_true[0]] = swVal ? 'active' : 'inactive';
      if (Array.isArray(swNode.inputs?.on_false)) hints[swNode.inputs.on_false[0]] = !swVal ? 'active' : 'inactive';
    }
    return hints;
  }

  function findK2Node() {
    if (!state.currentWorkflow?.nodesMeta) return null;
    return state.currentWorkflow.nodesMeta.find((n) => n.classType === 'K2EditorialBuilder') || null;
  }

  async function ensureK2Manifest() {
    if (state.k2Manifest) return state.k2Manifest;
    try {
      const [man, favs] = await Promise.all([
        api('/api/k2/manifest'),
        api('/api/k2/favs').catch(() => ({ characters: [], motifs: [], costumes: [], works: [] }))
      ]);
      state.k2Manifest = man;
      state.k2Favs = favs;
      return man;
    } catch {
      return null;
    }
  }

  async function loadK2Combos() {
    try {
      const data = await api('/api/k2/combos');
      state.k2Combos = data.combos || [];
      renderK2CombosCard();
    } catch {}
  }

  function renderK2CombosCard() {
    const card = $('#k2-combos-card');
    const grid = $('#k2-combos-grid');
    if (!card || !grid) return;
    const k2Node = findK2Node();
    if (!k2Node) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');

    if (!state.k2Combos.length) {
      grid.innerHTML = '<div class="muted-text" style="grid-column:1/-1;padding:6px 2px;">暂无快捷组合，点右上角「+ 存当前」添加</div>';
      return;
    }

    const base = state.currentWorkflow.prompt[k2Node.id]?.inputs || {};
    const curChar = getParamValue(k2Node.id, '角色', base['角色'] || '');
    const curMotif = getParamValue(k2Node.id, '母题', base['母题'] || '');

    grid.innerHTML = state.k2Combos.map((c) => {
      const active = c.charId === curChar && c.motifId === curMotif;
      const thumb = c.motifThumb ? `/api/k2/thumb/${c.motifThumb}` : (c.motifId ? `/api/k2/thumb/thumbs/motifs/${encodeURIComponent(c.motifId)}.webp` : '');
      const hasLora = Array.isArray(c.loras) && c.loras.length > 0;
      return `
        <div class="k2-combo-item ${active ? 'active' : ''}" data-combo-id="${escapeHtml(c.id)}">
          ${thumb ? `<img class="k2-combo-thumb" src="${thumb}" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'" />` : ''}
          <div class="k2-combo-info">
            <div class="k2-combo-name">${escapeHtml(c.name)}</div>
            <div class="k2-combo-sub">${escapeHtml(c.aspect || '')}${hasLora ? ' · 含LoRA' : ''}</div>
          </div>
          <button type="button" class="k2-combo-del" data-del-combo="${escapeHtml(c.id)}" aria-label="删除">×</button>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.k2-combo-item').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.k2-combo-del')) return;
        const combo = state.k2Combos.find((x) => x.id === el.dataset.comboId);
        if (combo) applyK2Combo(combo);
      });
    });

    grid.querySelectorAll('[data-del-combo]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const combo = state.k2Combos.find((x) => x.id === btn.dataset.delCombo);
        const ok = await showConfirmDialog('删除组合', `确定移除快捷组合「${combo?.name || ''}」吗？`, '删除', true);
        if (!ok) return;
        try {
          const res = await api(`/api/k2/combos/${encodeURIComponent(btn.dataset.delCombo)}`, { method: 'DELETE' });
          state.k2Combos = res.combos || [];
          renderK2CombosCard();
          showToast('已删除组合');
        } catch (err) { showErrorModal(err.message); }
      });
    });
  }

  function applyK2Combo(combo) {
    const k2Node = findK2Node();
    if (!k2Node) return;
    setParamValue(k2Node.id, '角色', combo.charId || '');
    setParamValue(k2Node.id, '母题', combo.motifId || '');
    if (combo.aspect) setParamValue(k2Node.id, '画幅', combo.aspect);
    if (combo.costume) setParamValue(k2Node.id, '服装', combo.costume);
    if (combo.item !== undefined) setParamValue(k2Node.id, '单品', combo.item);
    if (combo.notext !== undefined) setParamValue(k2Node.id, '画面不显示英文', Boolean(combo.notext));
    if (combo.hairlock !== undefined) setParamValue(k2Node.id, '锁定发色', Boolean(combo.hairlock));
    if (combo.loraOutfit !== undefined) setParamValue(k2Node.id, 'LORA服装触发词', Boolean(combo.loraOutfit));
    if (combo.displayText !== undefined) setParamValue(k2Node.id, '画面英文文字', combo.displayText);
    if (combo.textMode) setParamValue(k2Node.id, '画面文字模式', combo.textMode);
    if (combo.override !== undefined) setParamValue(k2Node.id, '覆盖提示词', combo.override);

    // Ensure ComfySwitchNode selects K2 auto prompt (switch = false)
    for (const [swId, swNode] of Object.entries(state.currentWorkflow.prompt || {})) {
      if (swNode.class_type === 'ComfySwitchNode') {
        const onFalse = swNode.inputs?.on_false;
        if (Array.isArray(onFalse) && onFalse[0] === k2Node.id) {
          setParamValue(swId, 'switch', false);
        }
      }
    }

    // Sync XB_ImageParamsMaster aspect ratio & dimensions!
    const xbNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'XB_ImageParamsMaster');
    const xbPreset = K2_ASPECT_TO_XB[combo.aspect];
    if (xbNode && xbPreset && ASPECT_RATIO_PRESETS[xbPreset]) {
      setParamValue(xbNode.id, 'aspect_ratio', xbPreset);
      setParamValue(xbNode.id, 'width', ASPECT_RATIO_PRESETS[xbPreset][0]);
      setParamValue(xbNode.id, 'height', ASPECT_RATIO_PRESETS[xbPreset][1]);
    }

    // Apply saved LoRA配比 if bundled (supports both Power Lora Loader & LoRA Manager!)
    if (Array.isArray(combo.loras) && combo.loras.length) {
      const plNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'Power Lora Loader (rgthree)');
      const lmNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'Lora Loader (LoraManager)');
      if (plNode) {
        setParamValue(plNode.id, '__power_loras', JSON.parse(JSON.stringify(combo.loras)));
        combo.loras.forEach((x) => { if (x.on !== false) syncLoraTriggerIntoBox(x.lora || x.name || '', true); });
      } else if (lmNode) {
        const converted = combo.loras.map((x) => ({
          name: splitLoraPath(x.lora || x.name || '').base,
          strength: Number(x.strength ?? 0.6),
          clipStrength: Number(x.clipStrength ?? x.strength ?? 0.6),
          active: x.on !== undefined ? Boolean(x.on) : x.active !== false,
          expanded: false,
          locked: false
        }));
        setParamValue(lmNode.id, 'loras', converted);
        converted.forEach((x) => { if (x.active) syncLoraTriggerIntoBox(x.name, true); });
      }
    }

    renderK2LauncherCard();
    renderK2CombosCard();
    renderWorkflowNodes();
    showToast(`已套用：${combo.name}`);
  }

  async function saveCurrentK2Combo(fromDraft = false) {
    const k2Node = findK2Node();
    if (!k2Node) return;
    const base = state.currentWorkflow.prompt[k2Node.id]?.inputs || {};
    const src = fromDraft && state.k2Draft ? state.k2Draft : {
      角色: getParamValue(k2Node.id, '角色', base['角色'] || ''),
      母题: getParamValue(k2Node.id, '母题', base['母题'] || ''),
      画幅: getParamValue(k2Node.id, '画幅', base['画幅'] || '3:4'),
      服装: getParamValue(k2Node.id, '服装', base['服装'] || '自动（跟随母题）'),
      单品: getParamValue(k2Node.id, '单品', base['单品'] || ''),
      画面不显示英文: Boolean(getParamValue(k2Node.id, '画面不显示英文', base['画面不显示英文'])),
      锁定发色: Boolean(getParamValue(k2Node.id, '锁定发色', base['锁定发色'])),
      LORA服装触发词: Boolean(getParamValue(k2Node.id, 'LORA服装触发词', base['LORA服装触发词'])),
      画面英文文字: getParamValue(k2Node.id, '画面英文文字', base['画面英文文字'] || ''),
      画面文字模式: getParamValue(k2Node.id, '画面文字模式', base['画面文字模式'] || '全部替换'),
      覆盖提示词: getParamValue(k2Node.id, '覆盖提示词', base['覆盖提示词'] || '')
    };

    const m = state.k2Manifest?.motifs?.find((x) => x.id === src['母题']);
    const motifZh = m ? (m.zh || m.title) : src['母题'];
    const cItem = state.k2CharItems?.find((x) => x.id === src['角色']);
    const charZh = cItem ? (cItem.zh || src['角色']) : src['角色'];
    const defaultName = `${charZh} · ${motifZh}`;

    const name = await showInputDialog('存为快捷组合', defaultName, '给这套角色+母题组合起个名字');
    if (!name || !name.trim()) return;

    // Bundle active LoRAs automatically (supports both Power Lora Loader & LoRA Manager)
    let loras = null;
    const plNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'Power Lora Loader (rgthree)');
    const lmNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'Lora Loader (LoraManager)');
    if (plNode) {
      const val = getParamValue(plNode.id, '__power_loras', plNode.params?.[0]?.value || []);
      if (Array.isArray(val) && val.length) loras = JSON.parse(JSON.stringify(val));
    } else if (lmNode) {
      const val = getParamValue(lmNode.id, 'loras', lmNode.params?.find((p) => p.name === 'loras')?.value || []);
      if (Array.isArray(val) && val.length) loras = JSON.parse(JSON.stringify(val));
    }

    try {
      const res = await api('/api/k2/combos', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          charId: src['角色'],
          charZh,
          motifId: src['母题'],
          motifZh,
          motifThumb: m?.thumb || (src['母题'] ? `thumbs/motifs/${src['母题']}.webp` : ''),
          aspect: src['画幅'],
          costume: src['服装'],
          item: src['单品'],
          notext: src['画面不显示英文'],
          hairlock: src['锁定发色'],
          loraOutfit: src['LORA服装触发词'],
          displayText: src['画面英文文字'],
          textMode: src['画面文字模式'],
          override: src['覆盖提示词'],
          loras
        })
      });
      state.k2Combos = res.combos || [];
      renderK2CombosCard();
      showToast(`已保存到组合快捷库：${name.trim()}`);
    } catch (err) { showErrorModal(`保存失败：${err.message}`); }
  }

  async function renderK2LauncherCard() {
    const card = $('#k2-studio-card');
    const k2Node = findK2Node();
    if (!k2Node) {
      state.k2NodeId = null;
      card.classList.add('hidden');
      $('#k2-combos-card')?.classList.add('hidden');
      return;
    }
    state.k2NodeId = k2Node.id;
    const base = state.currentWorkflow.prompt[k2Node.id]?.inputs || {};
    const charId = getParamValue(k2Node.id, '角色', base['角色'] || '');
    const motifId = getParamValue(k2Node.id, '母题', base['母题'] || '');
    const aspect = getParamValue(k2Node.id, '画幅', base['画幅'] || '3:4');

    const switchHints = getActiveSwitchHints(state.currentWorkflow);
    const activeLabel = switchHints[k2Node.id] === 'inactive' ? '当前未选中 (手动模式)' : '当前生效';

    card.classList.remove('hidden');
    card.innerHTML = `
      <img class="k2-launch-thumb" id="k2-card-thumb" src="/api/k2/thumb/thumbs/motifs/${encodeURIComponent(motifId)}.webp" onerror="this.style.visibility='hidden'" />
      <div class="k2-launch-info">
        <div class="k2-launch-eyebrow">K2 EDITORIAL STUDIO · ${escapeHtml(activeLabel)}</div>
        <div class="k2-launch-title" id="k2-card-motif">${escapeHtml(motifId || '未选母题')}</div>
        <div class="k2-launch-sub">${escapeHtml(charId || '未选角色')} · ${escapeHtml(aspect)}</div>
      </div>
      <button type="button" class="btn btn-solid btn-xs">打开</button>
    `;
    card.onclick = () => openK2Studio();

    if (state.k2Manifest) {
      const m = state.k2Manifest.motifs?.find((x) => x.id === motifId);
      if (m) $('#k2-card-motif').textContent = `${m.zh || m.title} (${m.ratio || aspect})`;
    }
    if (!state.k2Combos.length) loadK2Combos();
    else renderK2CombosCard();
  }

  async function loadLoraMeta(force = false) {
    try {
      const data = await api(`/api/loras/meta${force ? '?force=1' : ''}`);
      state.loraMetaMap = data.loras || {};
      if (state.currentWorkflow) renderWorkflowNodes();
    } catch {}
  }

  function splitLoraPath(nameOrFile) {
    const raw = String(nameOrFile || '').trim();
    const posix = raw.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = posix.split('/');
    const filename = parts.pop() || raw;
    const folder = parts.join('/');
    const base = filename.replace(/\.(safetensors|ckpt|pt|pth)$/i, '');
    let shortTag = '';
    if (/minimax|h3/i.test(folder)) shortTag = 'H3';
    else if (/krea/i.test(folder)) shortTag = 'K2';
    else if (folder) shortTag = folder.split('/')[0].slice(0, 6);
    return { raw, posix, win: posix.replace(/\//g, '\\'), folder, shortTag, filename, base };
  }

  function getLoraMeta(nameOrFile) {
    const info = splitLoraPath(nameOrFile);
    const extRe = /\.(safetensors|ckpt|pt|pth)$/i;
    const winNoExt = info.win.replace(extRe, '');
    const posixNoExt = info.posix.replace(extRe, '');
    return (
      state.loraMetaMap[info.raw] ||
      state.loraMetaMap[info.win] ||
      state.loraMetaMap[info.posix] ||
      state.loraMetaMap[winNoExt] ||
      state.loraMetaMap[posixNoExt] ||
      state.loraMetaMap[info.filename] ||
      state.loraMetaMap[info.base] ||
      { triggers: [], status: 'unknown', needsTrigger: false, subfolder: info.folder }
    );
  }

  function isCurrentWorkflowVideo() {
    const n = state.currentWorkflow?.name || '';
    if (/minimax|h3|文生视频|图生视频|视频超分|补帧|video/i.test(n)) return true;
    return Boolean(state.currentWorkflow?.nodesMeta?.some((nd) => /MiniMaxH3|CreateVideo|SaveVideo|LoadVideo/i.test(nd.classType)));
  }

  function isCurrentWorkflowIllustrious() {
    const n = state.currentWorkflow?.name || '';
    if (/illustrious|noobai|光辉|sdxl/i.test(n)) return true;
    return Boolean(state.currentWorkflow?.nodesMeta?.some((nd) => nd.classType === 'CheckpointLoaderSimple'));
  }

  function buildGroupedLoraOptionsHtml(availableLoras, selectedValue = null) {
    const favs = [];
    const groups = new Map();
    for (const l of availableLoras || []) {
      const meta = getLoraMeta(l);
      if (meta.favorite) favs.push(l);
      const info = splitLoraPath(l);
      const gk = info.folder || '根目录';
      if (!groups.has(gk)) groups.set(gk, []);
      groups.get(gk).push(l);
    }
    const preferVideo = isCurrentWorkflowVideo();
    const preferIllu = !preferVideo && isCurrentWorkflowIllustrious();
    const sortedKeys = [...groups.keys()].sort((a, b) => {
      const score = (k) => {
        if (preferVideo) {
          if (/minimax|h3/i.test(k)) return 0;
          if (/krea|illustrious/i.test(k)) return 2;
        } else if (preferIllu) {
          if (/illustrious|sdxl|noob/i.test(k)) return 0;
          if (/krea/i.test(k)) return 2;
          if (/minimax|h3/i.test(k)) return 3;
        } else {
          if (/krea/i.test(k)) return 0;
          if (/illustrious/i.test(k)) return 2;
          if (/minimax|h3/i.test(k)) return 3;
        }
        return 1;
      };
      const sd = score(a) - score(b);
      return sd !== 0 ? sd : a.localeCompare(b, 'en', { sensitivity: 'base' });
    });

    const folderDisplay = (k) => {
      if (/illustrious_lora/i.test(k)) return 'Illustrious 光辉专用 LoRA';
      if (/minimax_h3_lora/i.test(k)) return 'MiniMax H3 专用 LoRA';
      if (/krea2_lora/i.test(k)) return 'Krea2 专用 LoRA';
      return k;
    };

    const renderOpts = (arr) =>
      arr
        .map((l) => {
          const sel = selectedValue !== null && String(l) === String(selectedValue) ? 'selected' : '';
          return `<option value="${escapeHtml(l)}" ${sel}>${escapeHtml(formatLoraOptionLabel(l))}</option>`;
        })
        .join('');

    let html = '';
    if (favs.length > 0) {
      html += `<optgroup label="★ 常用收藏 LoRA">${renderOpts(favs)}</optgroup>`;
    }
    if (sortedKeys.length <= 1 && !favs.length) return renderOpts(availableLoras || []);
    html += sortedKeys
      .map((gk) => `<optgroup label="${escapeHtml(folderDisplay(gk))}">${renderOpts(groups.get(gk))}</optgroup>`)
      .join('');
    return html;
  }

  async function toggleLoraFavorite(nameOrFile) {
    const meta = getLoraMeta(nameOrFile);
    const nextFav = !meta.favorite;
    try {
      const res = await api('/api/loras/favorite', {
        method: 'POST',
        body: JSON.stringify({ lora: nameOrFile, favorite: nextFav })
      });
      state.loraMetaMap = res.loras || state.loraMetaMap;
      showToast(nextFav ? `已收藏：${splitLoraPath(nameOrFile).base}` : `已取消收藏：${splitLoraPath(nameOrFile).base}`);
      renderWorkflowNodes();
    } catch (err) { showErrorModal(err.message); }
  }

  function buildH3PromptChipsHtml() {
    const groups = [
      {
        label: '运镜',
        kind: 'visual',
        items: [
          ['缓慢推镜', 'slow steady dolly-in'],
          ['缓缓拉远', 'gentle slow pull-back'],
          ['环绕镜头', 'slow smooth orbiting camera'],
          ['手持跟拍', 'subtle handheld tracking shot'],
          ['航拍俯冲', 'smooth aerial crane shot descending'],
          ['固定微动', 'locked-off tripod camera with subtle natural motion']
        ]
      },
      {
        label: '光影',
        kind: 'visual',
        items: [
          ['浅景深胶片', 'shallow depth of field, 35mm film grain'],
          ['黄昏轮廓光', 'warm golden dusk rim lighting'],
          ['雨夜霓虹', 'rain-slicked neon reflections, volumetric fog'],
          ['柔光通透', 'soft natural diffused daylight, airy cinematic grading']
        ]
      },
      {
        label: '音效',
        kind: 'audio',
        items: [
          ['雨声+底噪', 'soft rain pattering, distant muted city ambience'],
          ['微风+衣料', 'calm ambient wind, subtle fabric rustle'],
          ['脚步+回响', 'soft footsteps with natural room reverb'],
          ['轻柔钢琴', 'delicate warm solo piano score underneath'],
          ['电子低音', 'subtle pulsing low ambient synth pad']
        ]
      },
      {
        label: '防崩',
        kind: 'visual',
        items: [
          ['无文字水印', 'No text, subtitles, logos, or watermarks.']
        ]
      }
    ];
    return `<div class="h3-chips-panel">${groups
      .map(
        (g) =>
          `<div class="h3-chip-group"><span class="h3-chip-group-label">${g.label}</span><div class="h3-chip-scroll">${g.items
            .map(([lbl, snip]) => `<button type="button" class="quick-chip-btn" data-h3-kind="${g.kind}" data-h3-snippet="${escapeHtml(snip)}">+ ${lbl}</button>`)
            .join('')}</div></div>`
      )
      .join('')}</div>`;
  }

  function appendH3PromptSnippet(current, snippet, kind) {
    const raw = String(current || '');
    if (raw.toLowerCase().includes(snippet.toLowerCase())) return raw;
    if (kind === 'audio') {
      const m = raw.match(/\n?\s*Audio:\s*/i);
      if (m) {
        const idx = m.index + m[0].length;
        const rest = raw.slice(idx);
        const nl = rest.indexOf('\n');
        const audioLine = nl >= 0 ? rest.slice(0, nl) : rest;
        const after = nl >= 0 ? rest.slice(nl) : '';
        const cleaned = audioLine.trim().replace(/[.\s]+$/, '');
        const joined = cleaned ? `${cleaned}, ${snippet}.` : `${snippet}.`;
        return raw.slice(0, idx) + joined + after;
      }
      const trimmed = raw.trim();
      return trimmed ? `${trimmed}\n\nAudio: ${snippet}.` : `Audio: ${snippet}.`;
    }
    // visual: insert before Audio: section if present
    const m = raw.match(/\n\s*Audio:/i);
    if (m) {
      const head = raw.slice(0, m.index).trim();
      const tail = raw.slice(m.index);
      const sep = head.endsWith('.') ? ' ' : head ? ', ' : '';
      return `${head}${sep}${snippet}${tail}`;
    }
    const trimmed = raw.trim();
    if (!trimmed) return snippet;
    const sep = trimmed.endsWith('.') ? ' ' : ', ';
    return `${trimmed}${sep}${snippet}`;
  }

  function calcResolutionFromSelector(aspectRatio, megapixels, multiple = 32) {
    const m = String(aspectRatio || '16:9').match(/(\d+)\s*:\s*(\d+)/);
    const rw = m ? parseFloat(m[1]) : 16;
    const rh = m ? parseFloat(m[2]) : 9;
    const ratio = rw / Math.max(0.1, rh);
    const area = Math.max(0.05, Number(megapixels) || 0.4) * 1_000_000;
    const mult = Math.max(8, Number(multiple) || 32);
    const w = Math.max(mult, Math.round(Math.sqrt(area * ratio) / mult) * mult);
    const h = Math.max(mult, Math.round(Math.sqrt(area / ratio) / mult) * mult);
    return [w, h];
  }

  function renderLoraTriggerBadgeHtml(nameOrFile) {
    const meta = getLoraMeta(nameOrFile);
    if (meta.status === 'required' && meta.triggers?.length) {
      const text = meta.triggers.join(', ');
      return `<button type="button" class="lora-trigger-badge required" data-edit-trigger="${escapeHtml(nameOrFile)}" title="点击修改触发词">触发: ${escapeHtml(text)}</button>`;
    }
    if (meta.status === 'none') {
      return `<button type="button" class="lora-trigger-badge none" data-edit-trigger="${escapeHtml(nameOrFile)}" title="点击补充触发词">免触发词</button>`;
    }
    return `<button type="button" class="lora-trigger-badge unknown" data-edit-trigger="${escapeHtml(nameOrFile)}" title="无 civitai 信息，点击手动设置触发词">+ 触发词</button>`;
  }

  function formatLoraOptionLabel(filename) {
    const info = splitLoraPath(filename);
    const clean = info.base;
    const meta = getLoraMeta(filename);
    if (meta.status === 'required' && meta.triggers?.length) {
      return `${clean}  [触发: ${meta.triggers.join(', ')}]`;
    }
    if (meta.status === 'none') {
      return `${clean}  [免触发词]`;
    }
    return clean;
  }

  function findTriggerTargetNode(wf) {
    if (!wf?.nodesMeta) return null;
    // 1. Dedicated "LoRA 触发词" PrimitiveStringMultiline node
    for (const n of wf.nodesMeta) {
      if (n.classType === 'PrimitiveStringMultiline' && (n.title || '').includes('触发词')) {
        const p = n.params?.find((x) => x.name === 'value');
        if (p) return { nodeId: n.id, field: 'value', label: n.title };
      }
    }
    // 2. Prefix StringConcatenate node (e.g. #204)
    for (const n of wf.nodesMeta) {
      if (n.classType === 'StringConcatenate' && ((n.title || '').includes('前缀词') || (n.title || '').includes('触发词'))) {
        const p = n.params?.find((x) => x.name === 'string_a');
        if (p) return { nodeId: n.id, field: 'string_a', label: n.title };
      }
    }
    // 3. Direct literal CLIPTextEncode (e.g. img2img / inpaint)
    for (const n of wf.nodesMeta) {
      if (n.classType === 'CLIPTextEncode') {
        const p = n.params?.find((x) => x.name === 'text');
        if (p) return { nodeId: n.id, field: 'text', label: n.title };
      }
    }
    return null;
  }

  function syncLoraTriggerIntoBox(loraName, turnedOn, overrideTriggers = null) {
    const target = findTriggerTargetNode(state.currentWorkflow);
    if (!target) return [];
    const meta = getLoraMeta(loraName);
    const triggers = Array.isArray(overrideTriggers) ? overrideTriggers : (meta.triggers || []);
    if (!triggers.length) return [];

    const baseVal = state.currentWorkflow.prompt?.[target.nodeId]?.inputs?.[target.field] ?? '';
    const currentText = String(getParamValue(target.nodeId, target.field, baseVal) || '');
    const tokens = currentText
      .split(/[,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (turnedOn) {
      const lowerSet = new Set(tokens.map((t) => t.toLowerCase()));
      let added = false;
      for (const trig of triggers) {
        if (trig && !lowerSet.has(trig.toLowerCase())) {
          tokens.push(trig);
          lowerSet.add(trig.toLowerCase());
          added = true;
        }
      }
      if (added) {
        setParamValue(target.nodeId, target.field, tokens.join(', '));
      }
    } else {
      const removeSet = new Set(triggers.map((t) => t.toLowerCase()));
      const filtered = tokens.filter((t) => !removeSet.has(t.toLowerCase()));
      if (filtered.length !== tokens.length) {
        setParamValue(target.nodeId, target.field, filtered.join(', '));
      }
    }
    return triggers;
  }

  async function editLoraTriggerDialog(nameOrFile, onUpdated) {
    const meta = getLoraMeta(nameOrFile);
    const base = String(nameOrFile).replace(/\.safetensors$/i, '');
    const curVal = (meta.triggers || []).join(', ');
    const next = await showInputDialog(
      `设置触发词 · ${base}`,
      curVal,
      '多个触发词用逗号分隔，留空并确定则清除自定义'
    );
    if (next === null) return;
    try {
      const res = await api('/api/loras/triggers', {
        method: 'POST',
        body: JSON.stringify({
          lora: nameOrFile,
          triggers: next,
          noTrigger: false
        })
      });
      state.loraMetaMap = res.loras || state.loraMetaMap;
      showToast(next.trim() ? `已保存触发词：${next.trim()}` : '已重置触发词');
      if (onUpdated) onUpdated();
    } catch (err) { showErrorModal(err.message); }
  }

  function renderLoraEditor(field, { items, availableLoras, isRgthree, onChange }) {
    const wrap = document.createElement('div');
    wrap.className = 'lora-list';

    const addOrEnableLora = (chosen) => {
      if (!chosen) return;
      const chosenBase = splitLoraPath(chosen).base.toLowerCase();
      const existing = items.find((it) => splitLoraPath(isRgthree ? it.lora : it.name).base.toLowerCase() === chosenBase);
      if (existing) {
        if (isRgthree) existing.on = true;
        else existing.active = true;
      } else {
        if (isRgthree) items.push({ on: true, lora: chosen, strength: 0.6 });
        else items.push({ name: splitLoraPath(chosen).base, strength: 0.6, clipStrength: 0.6, active: true, expanded: false, locked: false });
      }
      onChange(items);
      const synced = syncLoraTriggerIntoBox(chosen, true);
      renderWorkflowNodes();
      if (synced.length) showToast(`${existing ? '已开启' : '已添加'}并填入触发词：${synced.join(', ')}`);
      else showToast(`${existing ? '已开启' : '已添加'}：${splitLoraPath(chosen).base}`);
    };

    const renderList = () => {
      wrap.innerHTML = '';
      if (!items.length) {
        wrap.innerHTML = '<div class="muted-text" style="padding:4px 0">暂无 LoRA，点下方收藏或下拉框直接添加</div>';
      }
      const activeTriggers = [];
      const seenT = new Set();

      items.forEach((entry, idx) => {
        const isOn = isRgthree ? Boolean(entry.on) : entry.active !== false;
        const name = isRgthree ? entry.lora : entry.name;
        const strength = Number(entry.strength ?? 1);
        const meta = getLoraMeta(name);
        if (isOn && meta.triggers?.length) {
          for (const t of meta.triggers) {
            if (!seenT.has(t.toLowerCase())) {
              seenT.add(t.toLowerCase());
              activeTriggers.push(t);
            }
          }
        }

        const card = document.createElement('div');
        card.className = `lora-card ${isOn ? 'active' : 'disabled'}`;
        const pathInfo = splitLoraPath(name);
        const folderTagHtml = pathInfo.shortTag
          ? `<span class="lora-folder-tag ${pathInfo.shortTag === 'H3' ? 'h3' : ''}">${escapeHtml(pathInfo.shortTag)}</span>`
          : '';
        card.innerHTML = `
          <div class="lora-top-row">
            <label class="ios-switch"><input type="checkbox" ${isOn ? 'checked' : ''} /><span class="ios-slider"></span></label>
            <div class="lora-title-group">
              ${folderTagHtml}
              <span class="lora-name" title="${escapeHtml(name)}">${escapeHtml(pathInfo.base)}</span>
              ${renderLoraTriggerBadgeHtml(name)}
            </div>
            <button type="button" class="lora-fav-btn ${meta.favorite ? 'active' : ''}" aria-label="收藏" title="${meta.favorite ? '取消收藏' : '收藏常用 LoRA'}">${meta.favorite ? '★' : '☆'}</button>
            <button type="button" class="lora-del-btn" aria-label="移除">${ICONS.close}</button>
          </div>
          <div class="lora-slider-row">
            <input type="range" min="-2" max="2" step="0.05" value="${strength}" />
            <input type="number" class="lora-strength-num" step="0.05" min="-5" max="5" value="${strength.toFixed(2)}" />
          </div>
        `;
        card.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
          const checked = e.target.checked;
          if (isRgthree) entry.on = checked;
          else entry.active = checked;
          onChange(items);
          const synced = syncLoraTriggerIntoBox(name, checked);
          if (synced.length) {
            showToast(checked ? `已填入触发词：${synced.join(', ')}` : `已移除触发词：${synced.join(', ')}`);
          }
          renderWorkflowNodes();
        });
        card.querySelector('.lora-fav-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleLoraFavorite(name);
        });
        card.querySelector('[data-edit-trigger]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          editLoraTriggerDialog(name, () => {
            if (isOn) syncLoraTriggerIntoBox(name, true);
            renderWorkflowNodes();
          });
        });
        const slider = card.querySelector('input[type="range"]');
        const numInp = card.querySelector('.lora-strength-num');
        const sync = (val) => {
          const n = parseFloat(val);
          if (Number.isNaN(n)) return;
          if (isRgthree) entry.strength = n;
          else { entry.strength = Number(n.toFixed(2)); entry.clipStrength = Number(n.toFixed(2)); }
          onChange(items);
        };
        slider.addEventListener('input', () => { numInp.value = Number(slider.value).toFixed(2); sync(slider.value); });
        numInp.addEventListener('input', () => { slider.value = numInp.value; sync(numInp.value); });
        card.querySelector('.lora-del-btn').addEventListener('click', () => {
          if (isOn) syncLoraTriggerIntoBox(name, false);
          items.splice(idx, 1);
          onChange(items);
          renderWorkflowNodes();
        });
        wrap.appendChild(card);
      });

      if (activeTriggers.length > 0) {
        const bar = document.createElement('div');
        bar.className = 'lora-active-triggers-bar';
        bar.textContent = `当前启用触发词：${activeTriggers.join(', ')}（已自动同步到下方触发词框，运行时自动去重）`;
        wrap.appendChild(bar);
      }

      // Quick 1-tap Favorites bar
      if (availableLoras?.length) {
        const favLoras = availableLoras.filter((l) => getLoraMeta(l).favorite);
        if (favLoras.length > 0) {
          const favBar = document.createElement('div');
          favBar.className = 'lora-fav-bar';
          favBar.innerHTML = `<span class="lora-fav-bar-label">★ 常用收藏</span><div class="quick-chips-row">${favLoras
            .map((l) => {
              const info = splitLoraPath(l);
              const alreadyOn = items.some((it) => splitLoraPath(isRgthree ? it.lora : it.name).base.toLowerCase() === info.base.toLowerCase() && (isRgthree ? it.on : it.active !== false));
              return `<button type="button" class="quick-chip-btn ${alreadyOn ? 'active' : ''}" data-fav-lora="${escapeHtml(l)}">★ ${escapeHtml(info.base)}</button>`;
            })
            .join('')}</div>`;
          favBar.querySelectorAll('[data-fav-lora]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const chosen = btn.dataset.favLora;
              const chosenBase = splitLoraPath(chosen).base.toLowerCase();
              const existing = items.find((it) => splitLoraPath(isRgthree ? it.lora : it.name).base.toLowerCase() === chosenBase);
              const currentlyOn = existing && (isRgthree ? existing.on : existing.active !== false);
              if (currentlyOn) {
                if (isRgthree) existing.on = false;
                else existing.active = false;
                onChange(items);
                const synced = syncLoraTriggerIntoBox(chosen, false);
                renderWorkflowNodes();
                if (synced.length) showToast(`已关闭并移除触发词：${synced.join(', ')}`);
                else showToast(`已关闭：${splitLoraPath(chosen).base}`);
              } else {
                addOrEnableLora(chosen);
              }
            });
          });
          wrap.appendChild(favBar);
        }

        // Instant 1-tap select (no separate "添加" button needed!)
        const addRow = document.createElement('div');
        addRow.className = 'lora-add-row';
        addRow.innerHTML = `
          <select>
            <option value="">+ 点击直接选择添加 LoRA...</option>
            ${buildGroupedLoraOptionsHtml(availableLoras)}
          </select>
        `;
        const sel = addRow.querySelector('select');
        sel.addEventListener('change', () => {
          if (!sel.value) return;
          const chosen = sel.value;
          sel.value = '';
          addOrEnableLora(chosen);
        });
        wrap.appendChild(addRow);
      }
    };
    renderList();
    field.appendChild(wrap);
  }

  function renderWorkflowNodes() {
    const container = $('#wf-nodes-container');
    const wf = state.currentWorkflow;
    if (!wf?.nodesMeta) { container.innerHTML = ''; return; }

    const q = state.wfSearch.trim().toLowerCase();
    let list = wf.nodesMeta;
    if (state.wfViewMode === 'quick' && !q) {
      const quickOnes = list.filter((n) => n.isQuick);
      list = quickOnes.length ? quickOnes : list;
    }
    if (q) {
      list = list.filter((n) => n.title.toLowerCase().includes(q) || n.classType.toLowerCase().includes(q) || n.params.some((p) => p.label.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)));
    }
    if (!list.length) {
      container.innerHTML = '<div class="empty-state"><p>没有匹配的参数，请切换「全部」查看</p></div>';
      return;
    }

    const switchHints = getActiveSwitchHints(wf);
    const maskModeNode = wf.nodesMeta.find((n) => n.classType === 'PrimitiveBoolean' && (n.title || '').includes('蒙版'));
    const maskModeEnabled = maskModeNode
      ? Boolean(getParamValue(maskModeNode.id, 'value', wf.prompt?.[maskModeNode.id]?.inputs?.value))
      : true;
    container.innerHTML = '';

    for (const node of list) {
      if (state.wfViewMode === 'quick' && !q && maskModeNode && !maskModeEnabled && (node.classType === 'GrowMask' || node.classType === 'ImageBlur')) {
        continue;
      }
      const card = document.createElement('div');
      // Collapse K2 raw node in quick view since we have the full visual K2 Studio card above!
      const defaultCollapsed = state.wfViewMode === 'quick' && !q && node.classType === 'K2EditorialBuilder';
      card.className = `node-card ${defaultCollapsed ? 'collapsed' : ''}`;

      const hint = switchHints[node.id];
      const hintHtml = hint === 'active'
        ? '<span class="node-active-badge on">生效</span>'
        : hint === 'inactive'
          ? '<span class="node-active-badge off">未选</span>'
          : '';

      const header = document.createElement('div');
      header.className = 'node-card-header';
      header.innerHTML = `
        <div class="node-card-title">
          ${ICONS.chevron}
          <span>${escapeHtml(node.title)}</span>
          <span class="node-card-id">#${escapeHtml(node.id)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          ${hintHtml}
          <span class="pill-mini">${escapeHtml(node.classType.replace(/ \(.*\)$/, ''))}</span>
        </div>
      `;
      header.addEventListener('click', () => card.classList.toggle('collapsed'));

      const body = document.createElement('div');
      body.className = 'node-card-body';

      for (const param of node.params) {
        if (node.classType === 'TelaVideoRender' && state.wfViewMode === 'quick' && !q) {
          if (!['prompt', 'size', 'frames', 'seed', 'audio'].includes(param.name)) continue;
        }
        if (node.classType === 'DenoResolutionSetup' && state.wfViewMode === 'quick' && !q) {
          const drMode = getParamValue(node.id, 'mode', wf.prompt?.[node.id]?.inputs?.mode || 'Keep Input Ratio');
          if (['divisible_by', 'interpolation', 'crop_x', 'crop_y', 'crop_zoom'].includes(param.name)) continue;
          if (drMode === 'Keep Input Ratio' && ['ratio_preset', 'width', 'height', 'resize_method'].includes(param.name)) continue;
          if (drMode === 'Preset Ratio' && ['width', 'height'].includes(param.name)) continue;
          if (drMode === 'Manual Input' && ['ratio_preset', 'megapixels'].includes(param.name)) continue;
        }
        const val = getParamValue(node.id, param.name, param.value);
        const field = document.createElement('div');
        field.className = 'param-field';

        if (param.type === 'POWER_LORAS' || param.type === 'LORA_MANAGER_LIST') {
          const items = JSON.parse(JSON.stringify(Array.isArray(val) ? val : []));
          field.innerHTML = `<div class="param-label-row"><span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))} (${items.length})</span></div>`;
          renderLoraEditor(field, {
            items,
            availableLoras: param.availableLoras || [],
            isRgthree: param.type === 'POWER_LORAS',
            onChange: (next) => setParamValue(node.id, param.name, JSON.parse(JSON.stringify(next)))
          });
        } else if (param.isMediaInput) {
          const inputDir = state.systemInfo?.comfyInputDir || '';
          const previewPath = inputDir && val ? `${inputDir}\\${val}` : '';
          field.innerHTML = `
            <span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span>
            <div class="media-input-box">
              <div class="media-input-preview">
                ${param.mediaKind === 'image' && previewPath ? `<img src="${thumbUrl(previewPath, 140)}" onerror="this.style.display='none'" />` : ''}
                <input type="text" class="media-name-input" value="${escapeHtml(val ?? '')}" placeholder="文件名" />
              </div>
              <div class="media-input-actions" style="${param.mediaKind === 'image' ? 'grid-template-columns:1fr 1fr 1fr;' : ''}">
                <label class="btn btn-solid btn-xs">手机上传<input type="file" class="media-phone-upload" accept="${param.mediaKind === 'video' ? 'video/*' : param.mediaKind === 'audio' ? 'audio/*' : 'image/*'}" hidden /></label>
                <button type="button" class="btn btn-outline btn-xs media-pc-pick">电脑盘选</button>
                ${param.mediaKind === 'image' ? '<button type="button" class="btn btn-outline btn-xs media-paint-mask">涂抹蒙版</button>' : ''}
              </div>
            </div>
          `;
          if (param.mediaKind === 'image') {
            field.querySelector('.media-paint-mask')?.addEventListener('click', () => {
              const curName = getParamValue(node.id, param.name, param.value);
              state.cleanImageByNode = state.cleanImageByNode || {};
              const cleanRef = state.cleanImageByNode[node.id];
              const useClean = curName && curName.startsWith('mask_') && cleanRef && cleanRef.comfyName;
              const srcName = useClean ? cleanRef.comfyName : curName;
              const imgPath = srcName && inputDir ? `${inputDir}\\${srcName}` : '';
              if (!imgPath) return showToast('请先上传或选择一张底图');
              if (!curName.startsWith('mask_')) {
                state.cleanImageByNode[node.id] = { comfyName: curName, path: imgPath };
              }
              openMaskPainter(rawUrl(imgPath, false), async (dataUrl, maskDataUrl) => {
                try {
                  showToast('正在无损合成蒙版...');
                  const res = await api('/api/comfy/input/upload-mask', {
                    method: 'POST',
                    body: JSON.stringify({
                      dataUrl,
                      maskDataUrl,
                      sourceComfyName: srcName,
                      filename: `mask_${srcName}`
                    })
                  });
                  setParamValue(node.id, param.name, res.comfyName);
                  const mmNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'PrimitiveBoolean' && (n.title || '').includes('蒙版'));
                  if (mmNode) setParamValue(mmNode.id, 'value', true);
                  showToast(mmNode ? `蒙版已无损应用，已自动开启「局部重绘模式」` : `蒙版已应用：${res.comfyName}`);
                  renderWorkflowNodes();
                } catch (err) { showErrorModal(err.message); }
              });
            });
          }
          field.querySelector('.media-name-input').addEventListener('input', (e) => setParamValue(node.id, param.name, e.target.value));
          field.querySelector('.media-phone-upload').addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
              showToast('上传中...');
              const fd = new FormData();
              fd.append('file', file);
              const res = await api('/api/comfy/input/upload', { method: 'POST', body: fd });
              setParamValue(node.id, param.name, res.comfyName);
              state.cleanImageByNode = state.cleanImageByNode || {};
              state.cleanImageByNode[node.id] = { comfyName: res.comfyName, path: res.path || '' };
              showToast(`已填入 ${res.comfyName}`);
              renderWorkflowNodes();
            } catch (err) { showErrorModal(err.message); }
          });
          field.querySelector('.media-pc-pick').addEventListener('click', () => {
            openPcPicker({
              title: '选择电脑素材',
              filterCategory: param.mediaKind || '',
              onSelect: async (item) => {
                try {
                  const res = await api('/api/comfy/input/from-local', { method: 'POST', body: JSON.stringify({ localPath: item.path }) });
                  setParamValue(node.id, param.name, res.comfyName);
                  state.cleanImageByNode = state.cleanImageByNode || {};
                  state.cleanImageByNode[node.id] = { comfyName: res.comfyName, path: item.path };
                  showToast(`已选用 ${res.comfyName}`);
                  renderWorkflowNodes();
                } catch (err) { showErrorModal(err.message); }
              }
            });
          });
        } else if (param.type === 'BOOLEAN') {
          const isMaskModeSwitch = node.classType === 'PrimitiveBoolean' && (node.title || '').includes('蒙版');
          const boolLabel = isMaskModeSwitch
            ? (val ? '当前：局部重绘（仅改涂抹区，背景原像素无损保留）' : '当前：全图图生图（整张图统一重绘融合）')
            : formatParamLabel(param.name, param.label);
          field.innerHTML = `<div class="toggle-row"><span class="param-label">${escapeHtml(boolLabel)}</span><label class="ios-switch"><input type="checkbox" ${val ? 'checked' : ''} /><span class="ios-slider"></span></label></div>`;
          field.querySelector('input').addEventListener('change', (e) => {
            setParamValue(node.id, param.name, e.target.checked);
            if (node.classType === 'ComfySwitchNode' && param.name === 'switch') {
              renderK2LauncherCard();
              renderWorkflowNodes();
            } else if (isMaskModeSwitch) {
              renderWorkflowNodes();
            }
          });
        } else if (param.type === 'COMBO' && Array.isArray(param.options) && param.options.length) {
          const valStr = String(val ?? '');
          const strOpts = param.options.map((o) => String(o));
          const opts = strOpts.includes(valStr) ? strOpts : [valStr, ...strOpts];
          const isLoraCombo = (node.classType === 'LoraLoaderModelOnly' || node.classType === 'LoraLoader') && param.name === 'lora_name';
          const optionsHtml = isLoraCombo
            ? buildGroupedLoraOptionsHtml(opts, valStr)
            : opts.map((o) => `<option value="${escapeHtml(o)}" ${o === valStr ? 'selected' : ''}>${escapeHtml(formatComboOptionLabel(o))}</option>`).join('');
          field.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><select>${optionsHtml}</select>`;
          field.querySelector('select').addEventListener('change', (e) => {
            const chosen = e.target.value;
            setParamValue(node.id, param.name, chosen);
            if (node.classType === 'XB_ImageParamsMaster' && param.name === 'aspect_ratio' && ASPECT_RATIO_PRESETS[chosen]) {
              const [w, h] = ASPECT_RATIO_PRESETS[chosen];
              setParamValue(node.id, 'width', w);
              setParamValue(node.id, 'height', h);
              showToast(`已同步尺寸 ${w} × ${h}`);
              renderWorkflowNodes();
            } else if (node.classType === 'ResolutionSelector' && param.name === 'aspect_ratio') {
              renderWorkflowNodes();
            } else if (node.classType === 'DenoResolutionSetup' && (param.name === 'mode' || param.name === 'ratio_preset')) {
              renderWorkflowNodes();
            }
          });
        } else if (param.isSeed) {
          const sMin = typeof param.min === 'number' ? Math.max(0, param.min) : 0;
          const sMax = typeof param.max === 'number' ? Math.min(param.max, 4294967295) : 4294967295;
          field.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><div class="seed-row"><input type="number" step="1" min="${sMin}" max="${sMax}" value="${escapeHtml(val ?? 0)}" /><button type="button" class="btn btn-outline btn-sm">随机</button></div>`;
          const inp = field.querySelector('input');
          inp.addEventListener('input', () => {
            let num = parseInt(inp.value, 10);
            if (Number.isNaN(num)) num = sMin;
            setParamValue(node.id, param.name, Math.max(sMin, Math.min(sMax, num)));
          });
          field.querySelector('button').addEventListener('click', () => {
            const next = sMin + Math.floor(Math.random() * Math.max(1, sMax - sMin));
            inp.value = next;
            setParamValue(node.id, param.name, next);
          });
        } else if (param.type === 'TEXTAREA') {
          const isH3PromptBox = isCurrentWorkflowVideo() && node.classType === 'PrimitiveStringMultiline' && (node.title || '').includes('视频提示词');
          const h3ChipsHtml = isH3PromptBox ? buildH3PromptChipsHtml() : '';
          field.innerHTML = `<div class="param-label-row"><span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><button type="button" class="btn-tiny btn-ghost btn-clear-ta">清空</button></div><textarea class="param-textarea">${escapeHtml(val ?? '')}</textarea>${h3ChipsHtml}`;
          const ta = field.querySelector('textarea');
          ta.addEventListener('input', () => setParamValue(node.id, param.name, ta.value));
          field.querySelector('.btn-clear-ta').addEventListener('click', () => { ta.value = ''; setParamValue(node.id, param.name, ''); });
          if (isH3PromptBox) {
            field.querySelectorAll('[data-h3-snippet]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const nextText = appendH3PromptSnippet(ta.value, btn.dataset.h3Snippet, btn.dataset.h3Kind);
                ta.value = nextText;
                setParamValue(node.id, param.name, nextText);
                showToast(`已填入：${btn.textContent.trim()}`);
              });
            });
          }
        } else if (param.type === 'INT' || param.type === 'FLOAT') {
          const step = param.type === 'INT' ? (param.step || 1) : (param.step || 0.05);
          const isH3Length =
            ((node.classType === 'MiniMaxH3ImageToVideo' || node.classType === 'EmptyMiniMaxH3LatentAV') && param.name === 'length') ||
            (node.classType === 'TelaVideoRender' && param.name === 'frames');
          const isResMp = (node.classType === 'ResolutionSelector' || node.classType === 'DenoResolutionSetup') && param.name === 'megapixels';
          let extraHtml = '';
          if (isH3Length) {
            const sec = ((Number(val) || 73) / 24).toFixed(1);
            const presets = [
              { label: '2.3s (56帧)', v: 56 },
              { label: '3.0s (73帧)', v: 73 },
              { label: '3.8s (90帧)', v: 90 },
              { label: '5.2s (124帧)', v: 124 },
              { label: '7.3s (175帧)', v: 175 }
            ];
            extraHtml = `
              <div class="param-hint-inline">约 ${sec} 秒 @ 24fps（17k+5 网格，8GB 显存建议 56~90 帧）</div>
              <div class="quick-chips-row">${presets.map((p) => `<button type="button" class="quick-chip-btn ${Number(val) === p.v ? 'active' : ''}" data-preset-val="${p.v}">${p.label}</button>`).join('')}</div>
            `;
          } else if (isResMp) {
            const isDenoAuto = node.classType === 'DenoResolutionSetup' && getParamValue(node.id, 'mode', wf.prompt?.[node.id]?.inputs?.mode || 'Keep Input Ratio') === 'Keep Input Ratio';
            let hintLine = '';
            if (isDenoAuto) {
              hintLine = `自动跟随导入原图的真实宽高比，按 ${Number(val).toFixed(2)}MP（32倍数）计算，不拉伸也不裁切`;
            } else {
              const ar = node.classType === 'DenoResolutionSetup'
                ? getParamValue(node.id, 'ratio_preset', wf.prompt?.[node.id]?.inputs?.ratio_preset || '16:9')
                : getParamValue(node.id, 'aspect_ratio', wf.prompt?.[node.id]?.inputs?.aspect_ratio || '16:9 (Widescreen)');
              const mult = node.classType === 'DenoResolutionSetup'
                ? Number(getParamValue(node.id, 'divisible_by', wf.prompt?.[node.id]?.inputs?.divisible_by || '32')) || 32
                : getParamValue(node.id, 'multiple', wf.prompt?.[node.id]?.inputs?.multiple || 32);
              const [cw, ch] = calcResolutionFromSelector(ar, val, mult);
              hintLine = `预计输出：${cw} × ${ch}（8GB 显存推荐 0.3~0.4MP）`;
            }
            const presets = [
              { label: '0.3MP · 416p', v: 0.3 },
              { label: '0.4MP · 480p', v: 0.4 },
              { label: '0.5MP · 544p', v: 0.5 },
              { label: '0.9MP · 768p', v: 0.9 }
            ];
            extraHtml = `
              <div class="param-hint-inline">${hintLine}</div>
              <div class="quick-chips-row">${presets.map((p) => `<button type="button" class="quick-chip-btn ${Math.abs(Number(val) - p.v) < 0.02 ? 'active' : ''}" data-preset-val="${p.v}">${p.label}</button>`).join('')}</div>
            `;
          }
          field.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><input type="number" step="${step}" value="${escapeHtml(val ?? 0)}" />${extraHtml}`;
          const numInput = field.querySelector('input');
          numInput.addEventListener('input', (e) => {
            const num = param.type === 'INT' ? parseInt(e.target.value, 10) : parseFloat(e.target.value);
            if (!Number.isNaN(num)) {
              setParamValue(node.id, param.name, num);
              if (isH3Length) {
                const hint = field.querySelector('.param-hint-inline');
                if (hint) hint.textContent = `约 ${(num / 24).toFixed(1)} 秒 @ 24fps（17k+5 网格，8GB 显存建议 56~90 帧）`;
              } else if (isResMp) {
                const isDenoAuto = node.classType === 'DenoResolutionSetup' && getParamValue(node.id, 'mode', wf.prompt?.[node.id]?.inputs?.mode || 'Keep Input Ratio') === 'Keep Input Ratio';
                const hint = field.querySelector('.param-hint-inline');
                if (isDenoAuto) {
                  if (hint) hint.textContent = `自动跟随导入原图的真实宽高比，按 ${Number(num).toFixed(2)}MP（32倍数）计算，不拉伸也不裁切`;
                } else {
                  const ar = node.classType === 'DenoResolutionSetup'
                    ? getParamValue(node.id, 'ratio_preset', wf.prompt?.[node.id]?.inputs?.ratio_preset || '16:9')
                    : getParamValue(node.id, 'aspect_ratio', wf.prompt?.[node.id]?.inputs?.aspect_ratio || '16:9 (Widescreen)');
                  const mult = node.classType === 'DenoResolutionSetup'
                    ? Number(getParamValue(node.id, 'divisible_by', wf.prompt?.[node.id]?.inputs?.divisible_by || '32')) || 32
                    : getParamValue(node.id, 'multiple', wf.prompt?.[node.id]?.inputs?.multiple || 32);
                  const [cw, ch] = calcResolutionFromSelector(ar, num, mult);
                  if (hint) hint.textContent = `预计输出：${cw} × ${ch}（8GB 显存推荐 0.3~0.4MP）`;
                }
              }
            }
          });
          field.querySelectorAll('[data-preset-val]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const pv = param.type === 'INT' ? parseInt(btn.dataset.presetVal, 10) : parseFloat(btn.dataset.presetVal);
              setParamValue(node.id, param.name, pv);
              renderWorkflowNodes();
            });
          });
        } else if (param.type === 'JSON') {
          field.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><textarea class="param-textarea" style="min-height:76px;font-family:monospace;font-size:12.5px">${escapeHtml(JSON.stringify(val, null, 2))}</textarea>`;
          field.querySelector('textarea').addEventListener('change', (e) => {
            try { setParamValue(node.id, param.name, JSON.parse(e.target.value)); }
            catch { showToast('JSON 格式有误'); }
          });
        } else {
          const isTelaSize = (node.classType === 'TelaVideoRender' || node.classType === 'TelaImageRender') && param.name === 'size';
          let sizeChipsHtml = '';
          if (isTelaSize) {
            const sizePresets = [
              { label: '16:9 (832×480)', v: '832x480' },
              { label: '9:16 (480×832)', v: '480x832' },
              { label: '4:3 (736×544)', v: '736x544' },
              { label: '3:4 (544×736)', v: '544x736' },
              { label: '1:1 (640×640)', v: '640x640' }
            ];
            sizeChipsHtml = `<div class="quick-chips-row">${sizePresets.map((p) => `<button type="button" class="quick-chip-btn ${String(val) === p.v ? 'active' : ''}" data-str-preset="${p.v}">${p.label}</button>`).join('')}</div>`;
          }
          field.innerHTML = `<span class="param-label">${escapeHtml(formatParamLabel(param.name, param.label))}</span><input type="text" value="${escapeHtml(val ?? '')}" />${sizeChipsHtml}`;
          field.querySelector('input').addEventListener('input', (e) => setParamValue(node.id, param.name, e.target.value));
          if (isTelaSize) {
            field.querySelectorAll('[data-str-preset]').forEach((btn) => {
              btn.addEventListener('click', () => {
                setParamValue(node.id, param.name, btn.dataset.strPreset);
                renderWorkflowNodes();
              });
            });
          }
        }
        body.appendChild(field);
      }

      card.appendChild(header);
      card.appendChild(body);
      container.appendChild(card);
    }
  }

  $$('.seg-control [data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.wfViewMode = btn.dataset.mode;
      $$('.seg-control [data-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      renderWorkflowNodes();
    });
  });

  $('#wf-param-search').addEventListener('input', debounce((e) => {
    state.wfSearch = e.target.value;
    renderWorkflowNodes();
  }, 180));

  $('#import-workflow-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const rawJson = JSON.parse(await file.text());
      const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ rawJson, name: file.name.replace(/\.json$/i, '') }) });
      setCurrentWorkflow(wf);
      showToast(`已导入 ${wf.name}`);
    } catch (err) { showErrorModal(`导入失败：${err.message}`); }
    e.target.value = '';
  });

  $('#btn-pick-workflow-pc').addEventListener('click', () => {
    openPcPicker({ title: '选择工作流 (.json)', filterCategory: 'json', onSelect: (item) => loadWorkflowByPath(item.path) });
  });

  $('#btn-reset-draft').addEventListener('click', async () => {
    if (!state.currentWorkflow) return;
    const ok = await showConfirmDialog('重置草稿', '确定清空当前工作流的临时改动，恢复成电脑原文件参数吗？', '重置', true);
    if (!ok) return;
    clearDraftFromLocal(state.currentWorkflow.path);
    setCurrentWorkflow(state.currentWorkflow, true);
    showToast('已恢复原始参数');
  });

  $('#btn-write-back').addEventListener('click', async () => {
    if (!state.currentWorkflow?.path) return showToast('当前工作流没有关联本地文件路径');
    const ok = await showConfirmDialog('写回电脑原文件', `将当前参数和超分开关保存回：\n${state.currentWorkflow.name}.json\n（会自动在 data/backups 生成备份）`, '确认写回', false);
    if (!ok) return;
    try {
      const enabledNodeIds = [];
      for (const stage of state.currentWorkflow.pipelineStages || []) {
        if (state.enabledStageKeys.has(stage.key)) enabledNodeIds.push(...stage.nodeIds);
      }
      await api('/api/workflows/write-back', {
        method: 'POST',
        body: JSON.stringify({
          path: state.currentWorkflow.path,
          overrides: state.overrides,
          enabledNodeIds
        })
      });
      clearDraftFromLocal(state.currentWorkflow.path);
      state.workflowCache.delete(state.currentWorkflow.path);
      showToast('已写回工作流并自动备份');
      loadWorkflowByPath(state.currentWorkflow.path, true);
    } catch (err) { showErrorModal(`写回失败：${err.message}`); }
  });

  $('#btn-run-workflow').addEventListener('click', async () => {
    const btn = $('#btn-run-workflow');
    if (state.selectedTelaWf) {
      const mode = state.selectedTelaWf === '__tela_i2v__' ? 'i2v' : 't2v';
      const draft = state.telaDraft[mode];
      const useRand = $('#opt-random-seed').checked;
      const seed = useRand ? -1 : (Number(draft.seed) || 0);
      btn.disabled = true;
      btn.textContent = '提交中...';
      try {
        const res = await api('/api/tela/render', {
          method: 'POST',
          body: JSON.stringify({
            mode,
            prompt: draft.prompt,
            promptNeg: draft.promptNeg,
            size: draft.size,
            frames: draft.frames,
            seed,
            audio: draft.audio,
            imagePath: mode === 'i2v' ? draft.imagePath : '',
            comfyName: mode === 'i2v' ? draft.comfyName : ''
          })
        });
        if (res.job) {
          upsertTelaJob(res.job);
          if (useRand && typeof res.job.seed === 'number') {
            draft.seed = res.job.seed;
            saveTelaDraft();
            const inp = $('#tela-seed-input');
            if (inp) inp.value = draft.seed;
          }
          renderTelaJobsList();
        }
        showToast('已直发 Tela 独立渲染队列');
      } catch (err) {
        showErrorModal(err.message || 'Tela 提交失败');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<svg class="ic-xs" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg> 运行';
      }
      return;
    }
    if (!state.currentWorkflow) return;
    btn.disabled = true;
    btn.textContent = '提交中...';
    try {
      const enabledNodeIds = [];
      for (const stage of state.currentWorkflow.pipelineStages || []) {
        if (state.enabledStageKeys.has(stage.key)) {
          enabledNodeIds.push(...stage.nodeIds);
        }
      }
      const res = await api('/api/workflows/run', {
        method: 'POST',
        body: JSON.stringify({
          prompt: state.currentWorkflow.prompt,
          rawPath: state.currentWorkflow.path || null,
          workflowName: state.currentWorkflow.name || '工作流',
          enabledNodeIds,
          overrides: state.overrides,
          randomizeSeeds: $('#opt-random-seed').checked,
          autoInjectTriggers: true,
          targetUpscaleFactor: state.enabledStageKeys.has('realesrgan') ? state.targetUpscaleFactor : null,
          targetFps: state.enabledStageKeys.has('rife_interp') ? state.targetFps : null,
          batchCount: parseInt($('#opt-batch-count').value, 10) || 1
        })
      });
      // Register new job IDs in local tracker so lock-screen wakeups catch completion!
      for (const r of res.results || []) {
        if (r?.prompt_id) state.lastKnownJobStates[r.prompt_id] = 'running';
      }
      try { localStorage.setItem(JOB_STATES_KEY, JSON.stringify(state.lastKnownJobStates)); } catch {}

      if (res.warnings?.length) {
        showErrorModal(`任务已提交，但部分节点被跳过：\n\n${res.warnings.join('\n')}`);
      } else {
        const extra = state.enabledStageKeys.size ? ` (含 ${state.enabledStageKeys.size} 个超分/后处理阶段)` : '';
        showToast(`已提交 ${res.count} 个任务${extra}`);
      }
      refreshComfyStatus();
      syncJobsAfterReconnect(false);
    } catch (err) {
      showErrorModal(err.message || '提交失败');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<svg class="ic-xs" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg> 运行';
    }
  });

  // ========================
  // K2 EDITORIAL STUDIO MODAL
  // ========================
  async function openK2Studio() {
    if (!state.k2NodeId) return;
    const base = state.currentWorkflow.prompt[state.k2NodeId]?.inputs || {};
    state.k2Draft = {
      角色: getParamValue(state.k2NodeId, '角色', base['角色'] || 'miku'),
      母题: getParamValue(state.k2NodeId, '母题', base['母题'] || ''),
      画幅: getParamValue(state.k2NodeId, '画幅', base['画幅'] || '3:4'),
      服装: getParamValue(state.k2NodeId, '服装', base['服装'] || '自动（跟随母题）'),
      单品: getParamValue(state.k2NodeId, '单品', base['单品'] || ''),
      覆盖提示词: getParamValue(state.k2NodeId, '覆盖提示词', base['覆盖提示词'] || ''),
      画面英文文字: getParamValue(state.k2NodeId, '画面英文文字', base['画面英文文字'] || ''),
      画面不显示英文: Boolean(getParamValue(state.k2NodeId, '画面不显示英文', base['画面不显示英文'])),
      画面文字模式: getParamValue(state.k2NodeId, '画面文字模式', base['画面文字模式'] || '全部替换'),
      角色随机池: getParamValue(state.k2NodeId, '角色随机池', base['角色随机池'] || '关闭'),
      场景随机池: getParamValue(state.k2NodeId, '场景随机池', base['场景随机池'] || '关闭'),
      LORA服装触发词: Boolean(getParamValue(state.k2NodeId, 'LORA服装触发词', base['LORA服装触发词'])),
      锁定发色: Boolean(getParamValue(state.k2NodeId, '锁定发色', base['锁定发色'])),
      每次重随机: Boolean(getParamValue(state.k2NodeId, '每次重随机', base['每次重随机']))
    };

    openModal('k2-modal');
    updateK2HeaderSummary();

    const man = await ensureK2Manifest();
    if (!man) {
      $('#k2-motif-grid').innerHTML = '<div class="empty-state"><p>无法连接 K2 后端，请确认 ComfyUI 已启动</p></div>';
      return;
    }

    state.k2MotifLimit = 40;
    renderK2MotifFilters();
    renderK2Motifs();
    populateK2Options();
    loadK2Chars(false);
    loadK2Outfits(state.k2Draft['角色']);
  }

  function updateK2HeaderSummary() {
    if (!state.k2Draft) return;
    const m = state.k2Manifest?.motifs?.find((x) => x.id === state.k2Draft['母题']);
    const mLabel = m ? (m.zh || m.title) : (state.k2Draft['母题'] || '未选');
    $('#k2-header-summary').textContent = `${state.k2Draft['角色'] || '未选'} · ${mLabel} · ${state.k2Draft['画幅']}`;
  }

  function renderK2MotifFilters() {
    const el = $('#k2-motif-filters');
    const filters = [
      ['all', '全部'],
      ['portrait', '竖屏'],
      ['landscape', '横屏'],
      ['square', '方图']
    ];
    el.innerHTML = filters.map(([k, l]) => `<button class="chip ${state.k2MotifFilter === k ? 'active' : ''}" data-mf="${k}">${l}</button>`).join('');
    el.querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.k2MotifFilter = b.dataset.mf;
        state.k2MotifLimit = 40;
        renderK2MotifFilters();
        renderK2Motifs();
      });
    });
    $('#k2-motif-fav-btn').classList.toggle('btn-solid', state.k2MotifFilter === 'fav');
    $('#k2-motif-fav-btn').classList.toggle('btn-outline', state.k2MotifFilter !== 'fav');
  }

  function renderK2Motifs() {
    const grid = $('#k2-motif-grid');
    const moreBtn = $('#k2-motif-more');
    const all = state.k2Manifest?.motifs || [];
    const q = state.k2MotifSearch.trim().toLowerCase();
    const favSet = new Set(state.k2Favs?.motifs || []);

    let list = all;
    if (state.k2MotifFilter === 'fav') list = list.filter((m) => favSet.has(m.id));
    else if (state.k2MotifFilter !== 'all') list = list.filter((m) => m.aspect === state.k2MotifFilter);
    if (q) {
      list = list.filter((m) => `${m.id} ${m.zh || ''} ${m.title || ''} ${(m.tags || []).join(' ')}`.toLowerCase().includes(q));
    }

    const slice = list.slice(0, state.k2MotifLimit);
    moreBtn.classList.toggle('hidden', list.length <= slice.length);
    moreBtn.textContent = `加载更多母题 (剩 ${list.length - slice.length})`;

    if (!slice.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><p>没有匹配的场景母题</p></div>';
      return;
    }

    grid.innerHTML = slice.map((m) => {
      const sel = state.k2Draft?.['母题'] === m.id;
      const fav = favSet.has(m.id);
      const tUrl = m.thumb ? `/api/k2/thumb/${m.thumb}` : '';
      return `
        <div class="k2-card ${sel ? 'selected' : ''}" data-mid="${escapeHtml(m.id)}" data-ratio="${escapeHtml(m.ratio || '')}">
          <div class="k2-card-img-wrap">
            ${tUrl ? `<img src="${tUrl}" loading="lazy" decoding="async" />` : ''}
          </div>
          <button type="button" class="k2-fav-btn ${fav ? 'active' : ''}" data-fav-motif="${escapeHtml(m.id)}">${fav ? '★' : '☆'}</button>
          <div class="k2-card-body">
            <div class="k2-card-name">${escapeHtml(m.zh || m.title)}</div>
            <div class="k2-card-meta">${escapeHtml(m.aspect_zh || '')} · ${escapeHtml(m.ratio || '')}</div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.k2-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.k2-fav-btn')) return;
        state.k2Draft['母题'] = card.dataset.mid;
        if (card.dataset.ratio && ['16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16'].includes(card.dataset.ratio)) {
          state.k2Draft['画幅'] = card.dataset.ratio;
        }
        updateK2HeaderSummary();
        renderK2Motifs();
        populateK2Options();
        showToast(`已选母题：${card.querySelector('.k2-card-name').textContent}`);
      });
    });

    grid.querySelectorAll('[data-fav-motif]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await toggleK2Fav('motifs', btn.dataset.favMotif);
        renderK2Motifs();
      });
    });
  }

  async function toggleK2Fav(kind, id) {
    try {
      const list = new Set(state.k2Favs?.[kind] || []);
      const op = list.has(id) ? 'remove' : 'add';
      const res = await api('/api/k2/favs', {
        method: 'POST',
        body: JSON.stringify({ kind, id, op })
      });
      if (res && typeof res === 'object') {
        if (res.fav) state.k2Favs = res.fav;
        else {
          if (op === 'add') list.add(id); else list.delete(id);
          state.k2Favs[kind] = [...list];
        }
      }
      showToast(op === 'add' ? '已收藏' : '已取消收藏');
    } catch { showToast('收藏同步失败'); }
  }

  async function loadK2Chars(append = false) {
    try {
      const offset = append ? state.k2CharOffset : 0;
      const workParam = state.k2CharFavOnly ? '__fav__' : state.k2CharWork;
      const qs = new URLSearchParams({
        q: state.k2CharSearch,
        work: workParam,
        offset: String(offset),
        limit: '48'
      }).toString();
      const data = await api(`/api/k2/chars?${qs}`);
      if (data.fav) state.k2Favs.characters = data.fav;
      if (data.works?.length) state.k2CharWorks = data.works;
      state.k2CharTotal = data.total || 0;
      state.k2CharItems = append ? state.k2CharItems.concat(data.items || []) : (data.items || []);
      state.k2CharOffset = state.k2CharItems.length;
      renderK2CharWorks();
      renderK2CharGrid();
    } catch {}
  }

  function renderK2CharWorks() {
    const row = $('#k2-char-work-row');
    const topWorks = (state.k2CharWorks || []).slice(0, 18);
    row.innerHTML = [
      `<button class="chip ${!state.k2CharWork && !state.k2CharFavOnly ? 'active' : ''}" data-work="">全部</button>`,
      ...topWorks.map((w) => {
        const val = typeof w === 'string' ? w : (w.en || w.name || w.work || '');
        const label = typeof w === 'string' ? w : (w.zh || w.en || val);
        return `<button class="chip ${state.k2CharWork === val && !state.k2CharFavOnly ? 'active' : ''}" data-work="${escapeHtml(val)}">${escapeHtml(label)}</button>`;
      })
    ].join('');
    row.querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.k2CharFavOnly = false;
        state.k2CharWork = b.dataset.work;
        loadK2Chars(false);
      });
    });
    $('#k2-char-fav-btn').classList.toggle('btn-solid', state.k2CharFavOnly);
    $('#k2-char-fav-btn').classList.toggle('btn-outline', !state.k2CharFavOnly);
  }

  function renderK2CharGrid() {
    const grid = $('#k2-char-grid');
    const moreBtn = $('#k2-char-more');
    const favSet = new Set(state.k2Favs?.characters || []);
    moreBtn.classList.toggle('hidden', state.k2CharItems.length >= state.k2CharTotal);
    moreBtn.textContent = `加载更多角色 (剩 ${state.k2CharTotal - state.k2CharItems.length})`;

    if (!state.k2CharItems.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><p>没有匹配角色</p></div>';
      return;
    }

    grid.innerHTML = state.k2CharItems.map((c) => {
      const sel = state.k2Draft?.['角色'] === c.id;
      const fav = favSet.has(c.id);
      const tUrl = c.thumb ? `/api/k2/thumb/${c.thumb}` : '';
      return `
        <div class="k2-card ${sel ? 'selected' : ''}" data-cid="${escapeHtml(c.id)}">
          <div class="k2-card-img-wrap">
            ${tUrl ? `<img src="${tUrl}" loading="lazy" decoding="async" />` : ''}
          </div>
          <button type="button" class="k2-fav-btn ${fav ? 'active' : ''}" data-fav-char="${escapeHtml(c.id)}">${fav ? '★' : '☆'}</button>
          <div class="k2-card-body">
            <div class="k2-card-name">${escapeHtml(c.zh || c.id)}</div>
            <div class="k2-card-meta">${escapeHtml(c.work_zh || c.work_en || '')}</div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.k2-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.k2-fav-btn')) return;
        state.k2Draft['角色'] = card.dataset.cid;
        updateK2HeaderSummary();
        renderK2CharGrid();
        loadK2Outfits(card.dataset.cid);
        showToast(`已选角色：${card.querySelector('.k2-card-name').textContent}`);
      });
    });

    grid.querySelectorAll('[data-fav-char]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await toggleK2Fav('characters', btn.dataset.favChar);
        renderK2CharGrid();
      });
    });
  }

  async function loadK2Outfits(charId) {
    const chips = $('#k2-outfit-chips');
    chips.innerHTML = '<button class="chip" data-item="char:default">角色默认</button>';
    try {
      const data = await api(`/api/k2/outfits?char=${encodeURIComponent(charId || '')}`);
      const list = [
        { id: 'char:default', zh: '角色默认' },
        ...(data.character || []).slice(0, 8),
        ...(data.library || []).slice(0, 14)
      ];
      chips.innerHTML = list.map((o) => {
        const val = o.id || o.name || '';
        const label = o.zh || o.label || val;
        return `<button class="chip ${state.k2Draft?.['单品'] === val ? 'active' : ''}" data-item="${escapeHtml(val)}">${escapeHtml(label)}</button>`;
      }).join('');
      chips.querySelectorAll('.chip').forEach((b) => {
        b.addEventListener('click', () => {
          state.k2Draft['单品'] = b.dataset.item;
          $('#k2-item-input').value = b.dataset.item;
          chips.querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === b));
        });
      });
    } catch {}
  }

  function populateK2Options() {
    if (!state.k2Draft) return;
    const aspects = ['16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16'];
    const aspRow = $('#k2-aspect-chips');
    aspRow.innerHTML = aspects.map((a) => `<button class="chip ${state.k2Draft['画幅'] === a ? 'active' : ''}" data-asp="${a}">${a}</button>`).join('');
    aspRow.querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.k2Draft['画幅'] = b.dataset.asp;
        updateK2HeaderSummary();
        populateK2Options();
      });
    });

    const cosSel = $('#k2-costume-select');
    const templates = state.k2Manifest?.costume_templates || [];
    const cosOpts = [
      { id: '自动（跟随母题）', zh: '自动（跟随母题）' },
      { id: '保持母题原样', zh: '保持母题原样' },
      ...templates
    ];
    cosSel.innerHTML = cosOpts.map((t) => `<option value="${escapeHtml(t.id)}" ${state.k2Draft['服装'] === t.id ? 'selected' : ''}>${escapeHtml(t.zh || t.id)}</option>`).join('');
    cosSel.onchange = () => { state.k2Draft['服装'] = cosSel.value; };

    $('#k2-item-input').value = state.k2Draft['单品'] || '';
    $('#k2-display-input').value = state.k2Draft['画面英文文字'] || '';
    $('#k2-textmode-select').value = state.k2Draft['画面文字模式'] || '全部替换';
    $('#k2-notext-toggle').checked = Boolean(state.k2Draft['画面不显示英文']);
    $('#k2-hairlock-toggle').checked = Boolean(state.k2Draft['锁定发色']);
    $('#k2-lora-outfit-toggle').checked = Boolean(state.k2Draft['LORA服装触发词']);
    $('#k2-reroll-toggle').checked = Boolean(state.k2Draft['每次重随机']);
    $('#k2-charpool-select').value = state.k2Draft['角色随机池'] || '关闭';
    $('#k2-scenepool-select').value = state.k2Draft['场景随机池'] || '关闭';
    $('#k2-override-textarea').value = state.k2Draft['覆盖提示词'] || '';
  }

  async function refreshK2Preview() {
    if (!state.k2Draft) return;
    const pre = $('#k2-preview-text');
    pre.textContent = '正在生成预览...';
    try {
      const qs = new URLSearchParams({
        motif: state.k2Draft['母题'] || '',
        char: state.k2Draft['角色'] || '',
        aspect: state.k2Draft['画幅'] || '3:4',
        costume: state.k2Draft['服装'] || '自动（跟随母题）',
        item: state.k2Draft['单品'] || '',
        display: state.k2Draft['画面英文文字'] || '',
        notext: state.k2Draft['画面不显示英文'] ? '1' : '0',
        lora: state.k2Draft['LORA服装触发词'] ? '1' : '0',
        hairlock: state.k2Draft['锁定发色'] ? '1' : '0',
        mode: state.k2Draft['画面文字模式'] === '只留主标题' ? 'title' : 'all',
        override: state.k2Draft['覆盖提示词'] || ''
      }).toString();
      const data = await api(`/api/k2/build?${qs}`);
      $('#k2-preview-meta').textContent = `${data.words || 0} 词 · ${data.paras || 0} 段`;
      pre.textContent = data.text || data.prompt || JSON.stringify(data, null, 2);
    } catch (err) {
      pre.textContent = `预览失败：${err.message}`;
    }
  }

  $$('.k2-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const name = tab.dataset.k2tab;
      $$('.k2-tab').forEach((t) => t.classList.toggle('active', t === tab));
      $$('.k2-pane').forEach((p) => p.classList.toggle('active', p.id === `k2-pane-${name}`));
      if (name === 'preview') refreshK2Preview();
    });
  });

  $('#k2-motif-search').addEventListener('input', debounce((e) => {
    state.k2MotifSearch = e.target.value;
    state.k2MotifLimit = 40;
    renderK2Motifs();
  }, 200));
  $('#k2-motif-fav-btn').addEventListener('click', () => {
    state.k2MotifFilter = state.k2MotifFilter === 'fav' ? 'all' : 'fav';
    state.k2MotifLimit = 40;
    renderK2MotifFilters();
    renderK2Motifs();
  });
  $('#k2-motif-more').addEventListener('click', () => { state.k2MotifLimit += 40; renderK2Motifs(); });

  $('#k2-char-search').addEventListener('input', debounce((e) => {
    state.k2CharSearch = e.target.value;
    loadK2Chars(false);
  }, 240));
  $('#k2-char-fav-btn').addEventListener('click', () => {
    state.k2CharFavOnly = !state.k2CharFavOnly;
    loadK2Chars(false);
  });
  $('#k2-char-more').addEventListener('click', () => loadK2Chars(true));
  $('#k2-preview-refresh').addEventListener('click', refreshK2Preview);

  // Sync option inputs into k2Draft
  $('#k2-item-input').addEventListener('input', (e) => { if (state.k2Draft) state.k2Draft['单品'] = e.target.value; });
  $('#k2-display-input').addEventListener('input', (e) => { if (state.k2Draft) state.k2Draft['画面英文文字'] = e.target.value; });
  $('#k2-textmode-select').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['画面文字模式'] = e.target.value; });
  $('#k2-notext-toggle').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['画面不显示英文'] = e.target.checked; });
  $('#k2-hairlock-toggle').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['锁定发色'] = e.target.checked; });
  $('#k2-lora-outfit-toggle').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['LORA服装触发词'] = e.target.checked; });
  $('#k2-reroll-toggle').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['每次重随机'] = e.target.checked; });
  $('#k2-charpool-select').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['角色随机池'] = e.target.value; });
  $('#k2-scenepool-select').addEventListener('change', (e) => { if (state.k2Draft) state.k2Draft['场景随机池'] = e.target.value; });
  $('#k2-override-textarea').addEventListener('input', (e) => { if (state.k2Draft) state.k2Draft['覆盖提示词'] = e.target.value; });

  $('#btn-save-k2-combo')?.addEventListener('click', () => saveCurrentK2Combo(false));
  $('#k2-save-combo-btn')?.addEventListener('click', () => saveCurrentK2Combo(true));

  $('#k2-apply-btn').addEventListener('click', () => {
    if (!state.k2NodeId || !state.k2Draft) return;
    for (const [k, v] of Object.entries(state.k2Draft)) {
      setParamValue(state.k2NodeId, k, v);
    }
    // Automatically sync K2 aspect ratio into XB_ImageParamsMaster if present!
    const xbNode = state.currentWorkflow?.nodesMeta?.find((n) => n.classType === 'XB_ImageParamsMaster');
    const xbPreset = K2_ASPECT_TO_XB[state.k2Draft['画幅']];
    if (xbNode && xbPreset && ASPECT_RATIO_PRESETS[xbPreset]) {
      setParamValue(xbNode.id, 'aspect_ratio', xbPreset);
      setParamValue(xbNode.id, 'width', ASPECT_RATIO_PRESETS[xbPreset][0]);
      setParamValue(xbNode.id, 'height', ASPECT_RATIO_PRESETS[xbPreset][1]);
    }
    closeModal('k2-modal');
    renderK2LauncherCard();
    renderWorkflowNodes();
    showToast('已应用 K2 配置并同步画幅');
  });

  // ========================
  // Gallery (Fast Thumbnails)
  // ========================
  async function loadGallery() {
    const grid = $('#gallery-grid');
    const empty = $('#gallery-empty');
    try {
      if (state.gallerySource === 'local') {
        const data = await api('/api/gallery/local?limit=60');
        const items = data.items || [];
        if (!items.length) { grid.innerHTML = ''; empty.classList.remove('hidden'); return; }
        empty.classList.add('hidden');
        grid.innerHTML = items.map((item) => {
          const t420 = thumbUrl(item.path, 420);
          const mediaHtml = item.category === 'video'
            ? `<img src="${t420}" loading="lazy" decoding="async" alt="${escapeHtml(item.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div class="gallery-video-placeholder" style="display:none">${ICONS.video}<span>视频</span></div><div class="gallery-play-badge">▶</div>`
            : `<img src="${t420}" loading="lazy" decoding="async" alt="${escapeHtml(item.name)}" />`;
          const resBadge = item.width && item.height ? `<div class="gallery-res-badge">${item.width}×${item.height}</div>` : '';
          return `<div class="gallery-item" data-path="${escapeHtml(item.path)}" data-name="${escapeHtml(item.name)}" data-cat="${item.category}" data-size="${item.size || 0}">${mediaHtml}${resBadge}<div class="gallery-caption">${escapeHtml(item.name)}</div></div>`;
        }).join('');
        grid.querySelectorAll('.gallery-item').forEach((card) => {
          const p = card.dataset.path;
          const cat = card.dataset.cat;
          const sz = Number(card.dataset.size || 0);
          card.addEventListener('click', () => openMediaPreview({
            title: card.dataset.name,
            url: rawUrl(p, false),
            previewSrc: cat === 'image' ? thumbUrl(p, 1440) : (cat === 'video' && sz > 4 * 1024 * 1024 ? videoPreviewUrl(p) : null),
            thumbSrc: thumbUrl(p, 420),
            posterSrc: cat === 'video' ? thumbUrl(p, 720) : null,
            downloadUrl: rawUrl(p, true),
            category: cat,
            localPath: p,
            size: sz
          }));
        });
      } else {
        const data = await api('/api/comfy/history?limit=30');
        const outRoot = (state.systemInfo?.comfyOutputDir || '').replace(/[\\/]+$/, '');
        const cards = [];
        for (const entry of data.items || []) {
          for (const m of entry.media || []) {
            const q = new URLSearchParams({ filename: m.filename, subfolder: m.subfolder || '', type: m.type || 'output' }).toString();
            const isOut = !m.type || m.type === 'output';
            const subWin = m.subfolder ? String(m.subfolder).replace(/\//g, '\\') : '';
            const localPath = isOut && outRoot ? (subWin ? `${outRoot}\\${subWin}\\${m.filename}` : `${outRoot}\\${m.filename}`) : null;
            cards.push({
              name: m.filename,
              kind: m.kind,
              localPath,
              thumbSrc: localPath ? thumbUrl(localPath, 420) : `/api/comfy/view?${q}`,
              previewSrc: localPath ? (m.kind === 'video' ? videoPreviewUrl(localPath) : thumbUrl(localPath, 1440)) : null,
              posterSrc: localPath && m.kind === 'video' ? thumbUrl(localPath, 720) : null,
              url: localPath ? rawUrl(localPath, false) : `/api/comfy/view?${q}`,
              downloadUrl: localPath ? rawUrl(localPath, true) : `/api/comfy/view?${q}&download=1`
            });
          }
        }
        if (!cards.length) { grid.innerHTML = ''; empty.classList.remove('hidden'); return; }
        empty.classList.add('hidden');
        grid.innerHTML = cards.map((c, i) => `
          <div class="gallery-item" data-idx="${i}">
            ${c.kind === 'video'
              ? (c.localPath
                ? `<img src="${c.thumbSrc}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div class="gallery-video-placeholder" style="display:none">${ICONS.video}<span>视频</span></div><div class="gallery-play-badge">▶</div>`
                : `<div class="gallery-video-placeholder">${ICONS.video}<span>视频</span></div>`)
              : `<img src="${c.thumbSrc}" loading="lazy" decoding="async" />`}
            <div class="gallery-caption">${escapeHtml(c.name)}</div>
          </div>
        `).join('');
        grid.querySelectorAll('.gallery-item').forEach((el) => {
          const item = cards[Number(el.dataset.idx)];
          el.addEventListener('click', () => openMediaPreview({
            title: item.name,
            url: item.url,
            previewSrc: item.previewSrc,
            thumbSrc: item.thumbSrc,
            posterSrc: item.posterSrc,
            downloadUrl: item.downloadUrl,
            category: item.kind === 'video' ? 'video' : 'image',
            localPath: item.localPath
          }));
        });
      }
    } catch {}
  }

  $('#gallery-src-local').addEventListener('click', () => {
    state.gallerySource = 'local';
    $('#gallery-src-local').classList.add('active');
    $('#gallery-src-history').classList.remove('active');
    loadGallery();
  });
  $('#gallery-src-history').addEventListener('click', () => {
    state.gallerySource = 'history';
    $('#gallery-src-history').classList.add('active');
    $('#gallery-src-local').classList.remove('active');
    loadGallery();
  });

  // ========================
  // Fast Paginated PC File Manager
  // ========================
  function renderDrivesAndBookmarks() {
    if (!state.systemInfo) return;
    const drivesEl = $('#file-drives-row');
    drivesEl.innerHTML = (state.systemInfo.drives || [])
      .map((d) => `<button class="chip ${state.currentDir.toUpperCase().startsWith(d.path) ? 'active' : ''}" data-open-dir="${escapeHtml(d.path)}">${d.letter}: <span class="chip-sub">${formatBytes(d.freeBytes)}</span></button>`)
      .join('');
    drivesEl.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => loadDirectory(b.dataset.openDir, false)));

    const bmEl = $('#file-bookmarks-row');
    bmEl.innerHTML = (state.systemInfo.bookmarks || [])
      .map((b) => `<button class="chip ${state.currentDir.toLowerCase() === b.path.toLowerCase() ? 'active' : ''}" data-open-dir="${escapeHtml(b.path)}">${escapeHtml(b.name)}</button>`)
      .join('');
    bmEl.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => loadDirectory(b.dataset.openDir, false)));
    updateBookmarkToggleBtn();
  }

  function updateBookmarkToggleBtn() {
    const btn = $('#btn-toggle-bookmark');
    if (!state.systemInfo || !state.currentDir) return;
    const exists = (state.systemInfo.bookmarks || []).some((b) => b.path.toLowerCase() === state.currentDir.toLowerCase());
    btn.textContent = exists ? '已收藏' : '收藏';
    btn.classList.toggle('btn-solid', exists);
    btn.classList.toggle('btn-outline', !exists);
  }

  async function loadDirectory(dirPath, append = false) {
    if (state.dirLoading) return;
    state.dirLoading = true;
    try {
      const [sort, order] = state.dirSort.split(':');
      const offset = append ? state.dirOffset : 0;
      const params = new URLSearchParams({ path: dirPath, sort, order, q: state.dirSearch, offset: String(offset), limit: '60' });
      const data = await api(`/api/files/list?${params.toString()}`);
      state.currentDir = data.path;
      state.dirParent = data.parent;
      state.dirTotal = data.total || 0;
      state.dirHasMore = Boolean(data.hasMore);
      state.dirItems = append ? state.dirItems.concat(data.items || []) : (data.items || []);
      state.dirOffset = state.dirItems.length;

      $('#file-current-path').textContent = state.currentDir;
      $('#file-count-badge').textContent = `${state.dirTotal} 项`;
      $('#btn-dir-up').disabled = !state.dirParent;
      renderDrivesAndBookmarks();
      renderFileList(append ? (data.items || []) : null);
    } catch (err) {
      showToast(`打开失败：${err.message}`);
    } finally {
      state.dirLoading = false;
    }
  }

  function buildFileRow(item) {
    const row = document.createElement('div');
    row.className = 'file-row';
    const iconHtml = item.category === 'image'
      ? `<img src="${thumbUrl(item.path, 120)}" loading="lazy" decoding="async" />`
      : fileIconSvg(item.category);
    row.innerHTML = `
      <div class="file-icon">${iconHtml}</div>
      <div class="file-info">
        <div class="file-name">${escapeHtml(item.name)}</div>
        <div class="file-meta">${item.isDirectory ? '文件夹' : formatBytes(item.size)} · ${formatTime(item.mtimeMs)}</div>
      </div>
      <button class="file-more-btn" aria-label="更多">${ICONS.more}</button>
    `;
    row.addEventListener('click', (e) => { if (!e.target.closest('.file-more-btn')) handleFileTap(item); });
    row.querySelector('.file-more-btn').addEventListener('click', (e) => { e.stopPropagation(); openFileActionSheet(item); });
    return row;
  }

  function renderFileList(appendOnlyItems = null) {
    const listEl = $('#file-list');
    const emptyEl = $('#file-empty');
    const moreBtn = $('#btn-files-load-more');

    if (!state.dirItems.length) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      moreBtn.classList.add('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    const frag = document.createDocumentFragment();
    const targetItems = appendOnlyItems || state.dirItems;
    if (!appendOnlyItems) listEl.innerHTML = '';
    for (const item of targetItems) frag.appendChild(buildFileRow(item));
    listEl.appendChild(frag);

    moreBtn.classList.toggle('hidden', !state.dirHasMore);
    if (state.dirHasMore) {
      moreBtn.textContent = `加载更多 (剩 ${state.dirTotal - state.dirItems.length} 项)`;
    }
  }

  function handleFileTap(item) {
    if (item.isDirectory) return loadDirectory(item.path, false);
    if (['image', 'video', 'audio'].includes(item.category)) {
      openMediaPreview({
        title: item.name,
        url: rawUrl(item.path, false),
        previewSrc: item.category === 'image' ? thumbUrl(item.path, 1440) : (item.category === 'video' && (item.size || 0) > 4 * 1024 * 1024 ? videoPreviewUrl(item.path) : null),
        thumbSrc: item.category === 'image' ? thumbUrl(item.path, 120) : null,
        posterSrc: item.category === 'video' ? thumbUrl(item.path, 720) : null,
        downloadUrl: rawUrl(item.path, true),
        category: item.category,
        localPath: item.path,
        size: item.size || 0
      });
    } else if (item.category === 'text' || item.category === 'json') {
      openTextViewer(item);
    } else {
      openFileActionSheet(item);
    }
  }

  function openFileActionSheet(item) {
    $('#action-sheet-title').textContent = item.path;
    const box = $('#action-sheet-items');
    box.innerHTML = '';
    const addBtn = (label, cls, onClick) => {
      const b = document.createElement('button');
      b.className = `btn ${cls} btn-block`;
      b.textContent = label;
      b.addEventListener('click', async () => { closeModal('action-sheet'); await onClick(); });
      box.appendChild(b);
    };
    if (!item.isDirectory) {
      if (item.category === 'json') {
        addBtn('在工作台打开运行', 'btn-solid', async () => { await loadWorkflowByPath(item.path); switchTab('run'); });
      }
      if (['image', 'video', 'audio'].includes(item.category)) {
        addBtn('发送到 ComfyUI Input', 'btn-solid', async () => {
          const res = await api('/api/comfy/input/from-local', { method: 'POST', body: JSON.stringify({ localPath: item.path }) });
          showToast(`已复制：${res.comfyName}`);
        });
      }
      addBtn('下载原文件', 'btn-outline', () => { window.location.href = rawUrl(item.path, true); });
      if (['text', 'json'].includes(item.category)) addBtn('查看 / 编辑', 'btn-outline', () => openTextViewer(item));
    } else {
      addBtn('收藏文件夹', 'btn-outline', async () => {
        const res = await api('/api/bookmarks', { method: 'POST', body: JSON.stringify({ name: item.name, path: item.path }) });
        state.systemInfo.bookmarks = res.bookmarks;
        renderDrivesAndBookmarks();
        showToast('已收藏');
      });
    }
    addBtn('复制完整路径', 'btn-outline', () => copyText(item.path));
    addBtn('重命名', 'btn-outline', async () => {
      const next = await showInputDialog('重命名', item.name, '新名称');
      if (!next || next === item.name) return;
      try { await api('/api/files/rename', { method: 'POST', body: JSON.stringify({ path: item.path, newName: next }) }); showToast('已重命名'); loadDirectory(state.currentDir, false); }
      catch (err) { showErrorModal(err.message); }
    });
    addBtn('删除', 'btn-danger-soft', async () => {
      const ok = await showConfirmDialog('确认删除', `确定永久删除「${item.name}」吗？`, '永久删除', true);
      if (!ok) return;
      try { await api('/api/files/delete', { method: 'POST', body: JSON.stringify({ path: item.path }) }); showToast('已删除'); loadDirectory(state.currentDir, false); }
      catch (err) { showErrorModal(err.message); }
    });
    openModal('action-sheet');
  }

  $('#btn-dir-up').addEventListener('click', () => { if (state.dirParent) loadDirectory(state.dirParent, false); });
  $('#btn-files-load-more').addEventListener('click', () => loadDirectory(state.currentDir, true));
  $('#file-search-input').addEventListener('input', debounce((e) => { state.dirSearch = e.target.value; loadDirectory(state.currentDir, false); }, 250));
  $('#file-sort-select').addEventListener('change', (e) => { state.dirSort = e.target.value; loadDirectory(state.currentDir, false); });

  $('#btn-new-folder').addEventListener('click', async () => {
    const name = await showInputDialog('新建文件夹', '', '文件夹名称');
    if (!name || !name.trim()) return;
    try { await api('/api/files/mkdir', { method: 'POST', body: JSON.stringify({ parentPath: state.currentDir, name: name.trim() }) }); showToast('已创建'); loadDirectory(state.currentDir, false); }
    catch (err) { showErrorModal(err.message); }
  });

  $('#btn-toggle-bookmark').addEventListener('click', async () => {
    if (!state.currentDir || !state.systemInfo) return;
    const exists = (state.systemInfo.bookmarks || []).some((b) => b.path.toLowerCase() === state.currentDir.toLowerCase());
    if (exists) {
      const res = await api(`/api/bookmarks?path=${encodeURIComponent(state.currentDir)}`, { method: 'DELETE' });
      state.systemInfo.bookmarks = res.bookmarks;
      showToast('已取消收藏');
    } else {
      const parts = state.currentDir.split('\\').filter(Boolean);
      const res = await api('/api/bookmarks', { method: 'POST', body: JSON.stringify({ name: parts[parts.length - 1] || state.currentDir, path: state.currentDir }) });
      state.systemInfo.bookmarks = res.bookmarks;
      showToast('已收藏');
    }
    renderDrivesAndBookmarks();
  });

  $('#file-upload-input').addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const box = $('#upload-progress-box');
    const bar = $('#upload-progress-bar');
    const txt = $('#upload-progress-text');
    box.classList.remove('hidden');
    bar.style.width = '0%';
    txt.textContent = `上传 ${files.length} 个文件...`;

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/files/upload?dir=${encodeURIComponent(state.currentDir)}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const pct = Math.round((ev.loaded / ev.total) * 100);
        bar.style.width = `${pct}%`;
        txt.textContent = `${pct}% (${formatBytes(ev.loaded)} / ${formatBytes(ev.total)})`;
      }
    };
    xhr.onload = () => {
      box.classList.add('hidden');
      e.target.value = '';
      if (xhr.status >= 200 && xhr.status < 300) { showToast(`已上传 ${files.length} 个文件`); loadDirectory(state.currentDir, false); }
      else showErrorModal(`上传失败 (${xhr.status})`);
    };
    xhr.onerror = () => { box.classList.add('hidden'); e.target.value = ''; showErrorModal('上传网络错误'); };
    xhr.send(fd);
  });

  // ========================
  // Lightbox / Text Viewer / Picker
  // ========================
  async function openMediaPreview({ title, url, previewSrc = null, thumbSrc = null, posterSrc = null, downloadUrl, category, localPath, size = 0 }) {
    $('#media-modal-title').textContent = title || '预览';
    const token = `${localPath || url}|${Date.now()}`;
    state.activeMediaPath = localPath || null;
    state.activeMediaToken = token;
    const body = $('#media-modal-body');
    const metaBox = $('#media-modal-meta');
    metaBox.classList.add('hidden');
    metaBox.innerHTML = '';

    const footer = $('#media-modal-actions');
    footer.innerHTML = '';

    if (category === 'video') {
      const useFastPreview = Boolean(previewSrc);
      const activeSrc = useFastPreview ? previewSrc : url;
      const posterAttr = posterSrc ? ` poster="${posterSrc}"` : '';
      body.innerHTML = `
        <div class="media-stage">
          <video class="media-preview-video" src="${activeSrc}"${posterAttr} controls playsinline autoplay preload="metadata"></video>
          <div class="media-quality-badge" id="media-quality-badge">${useFastPreview ? '流畅预览 (720p)' : '原画视频'}</div>
        </div>
      `;
      if (useFastPreview) {
        const rawVidBtn = document.createElement('button');
        rawVidBtn.className = 'btn btn-outline btn-sm';
        rawVidBtn.textContent = size > 0 ? `原画 (${formatBytes(size)})` : '切原画视频';
        let showingOriginal = false;
        rawVidBtn.addEventListener('click', () => {
          const vid = body.querySelector('video');
          const badge = body.querySelector('#media-quality-badge');
          if (!vid) return;
          const t = vid.currentTime || 0;
          showingOriginal = !showingOriginal;
          vid.src = showingOriginal ? url : previewSrc;
          vid.addEventListener('loadedmetadata', () => { try { vid.currentTime = t; } catch {} }, { once: true });
          vid.play().catch(() => {});
          if (badge) badge.textContent = showingOriginal ? '原画视频' : '流畅预览 (720p)';
          rawVidBtn.textContent = showingOriginal ? '切回流畅' : (size > 0 ? `原画 (${formatBytes(size)})` : '切原画视频');
        });
        footer.appendChild(rawVidBtn);
      }
    } else if (category === 'audio') {
      body.innerHTML = `<audio src="${url}" controls autoplay></audio>`;
    } else {
      // Progressive instant load: 0ms cached thumb -> <0.5s 1440px HD WebP -> on-demand lossless raw PNG
      const initialSrc = thumbSrc || previewSrc || url;
      const needsUpgrade = Boolean(previewSrc && previewSrc !== initialSrc);
      body.innerHTML = `
        <div class="media-stage">
          <img class="media-preview-img ${needsUpgrade ? 'is-thumb' : ''}" src="${initialSrc}" alt="${escapeHtml(title)}" />
          <div class="media-quality-badge ${needsUpgrade ? 'loading' : ''}" id="media-quality-badge">${needsUpgrade ? '正在加载高清预览...' : (previewSrc ? '高清预览' : '原图')}</div>
        </div>
      `;
      const imgEl = body.querySelector('.media-preview-img');
      const badgeEl = body.querySelector('#media-quality-badge');

      if (previewSrc) {
        const hi = new Image();
        hi.onload = () => {
          if (state.activeMediaToken !== token || !imgEl) return;
          imgEl.src = previewSrc;
          imgEl.classList.remove('is-thumb');
          if (badgeEl) {
            badgeEl.textContent = '高清预览 · WebP';
            badgeEl.classList.remove('loading');
          }
        };
        hi.onerror = () => {
          if (state.activeMediaToken !== token || !imgEl) return;
          imgEl.src = url;
          imgEl.classList.remove('is-thumb');
          if (badgeEl) {
            badgeEl.textContent = '原图';
            badgeEl.classList.remove('loading');
          }
        };
        hi.src = previewSrc;

        const rawBtn = document.createElement('button');
        rawBtn.className = 'btn btn-outline btn-sm';
        rawBtn.textContent = size > 0 ? `原图 (${formatBytes(size)})` : '查看原图';
        rawBtn.addEventListener('click', () => {
          if (rawBtn.disabled) return;
          rawBtn.disabled = true;
          rawBtn.textContent = '加载原图中...';
          if (badgeEl) {
            badgeEl.textContent = '正在加载无损原图...';
            badgeEl.classList.add('loading');
          }
          const rawImg = new Image();
          rawImg.onload = () => {
            if (state.activeMediaToken !== token || !imgEl) return;
            imgEl.src = url;
            imgEl.classList.remove('is-thumb');
            if (badgeEl) {
              badgeEl.textContent = '无损原图';
              badgeEl.classList.remove('loading');
            }
            rawBtn.textContent = '已显示原图';
          };
          rawImg.onerror = () => {
            if (state.activeMediaToken !== token) return;
            rawBtn.disabled = false;
            rawBtn.textContent = '重试原图';
            if (badgeEl) {
              badgeEl.textContent = '原图加载失败';
              badgeEl.classList.remove('loading');
            }
          };
          rawImg.src = url;
        });
        footer.appendChild(rawBtn);
      }
    }

    const dl = document.createElement('a');
    dl.className = 'btn btn-solid btn-sm';
    dl.href = downloadUrl || url;
    dl.download = title || '';
    dl.textContent = category === 'video' ? '下载原视频' : category === 'audio' ? '下载音频' : '下载原图';
    footer.prepend(dl);

    if (localPath && category === 'image') {
      const sendTo = async (matchWfName, openPainter = false, modeHint = '') => {
        try {
          showToast('正在准备图片...');
          const res = await api('/api/comfy/input/from-local', { method: 'POST', body: JSON.stringify({ localPath }) });
          const targetWf =
            state.workflows.find((w) => w.name.includes(matchWfName)) ||
            (matchWfName === '局部重绘' ? state.workflows.find((w) => w.name.includes('重绘')) : null);
          if (targetWf) {
            const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ path: targetWf.path }) });
            closeModal('media-modal');
            setCurrentWorkflow(wf, true);
            const loadNode = wf.nodesMeta.find((n) => n.classType === 'LoadImage');
            if (loadNode) {
              setParamValue(loadNode.id, 'image', res.comfyName);
              state.cleanImageByNode = state.cleanImageByNode || {};
              state.cleanImageByNode[loadNode.id] = { comfyName: res.comfyName, path: localPath };
            }
            const mmNode = wf.nodesMeta.find((n) => n.classType === 'PrimitiveBoolean' && (n.title || '').includes('蒙版'));
            const ksNode = wf.nodesMeta.find((n) => n.classType === 'KSampler');
            if (modeHint === 'i2i') {
              if (mmNode) setParamValue(mmNode.id, 'value', false);
              if (ksNode) setParamValue(ksNode.id, 'denoise', 0.5);
            } else if (modeHint === 'inpaint') {
              if (mmNode) setParamValue(mmNode.id, 'value', true);
              if (ksNode) setParamValue(ksNode.id, 'denoise', 0.62);
            }
            renderWorkflowNodes();
            switchTab('run');
            if (openPainter && loadNode) {
              setTimeout(() => {
                openMaskPainter(rawUrl(localPath, false), async (dataUrl, maskDataUrl) => {
                  const mr = await api('/api/comfy/input/upload-mask', {
                    method: 'POST',
                    body: JSON.stringify({
                      dataUrl,
                      maskDataUrl,
                      sourceLocalPath: localPath,
                      sourceComfyName: res.comfyName,
                      filename: `mask_${res.comfyName}`
                    })
                  });
                  setParamValue(loadNode.id, 'image', mr.comfyName);
                  if (mmNode) setParamValue(mmNode.id, 'value', true);
                  renderWorkflowNodes();
                  showToast('无损蒙版已应用（已开启局部重绘模式）');
                });
              }, 160);
            } else {
              showToast(modeHint === 'i2i' ? `已送入 ${targetWf.name}（全图图生图模式）` : `已送入 ${targetWf.name}`);
            }
          } else {
            showToast(`已复制 ${res.comfyName} 到 Input`);
          }
        } catch (err) { showErrorModal(err.message); }
      };

      if (state.workflows.some((w) => w.name.includes('图生图'))) {
        const i2iBtn = document.createElement('button');
        i2iBtn.className = 'btn btn-outline btn-sm';
        i2iBtn.textContent = '图生图';
        i2iBtn.addEventListener('click', () => sendTo('图生图', false, 'i2i'));
        footer.appendChild(i2iBtn);
      }

      if (state.workflows.some((w) => w.name.includes('局部重绘') || w.name.includes('重绘'))) {
        const inpBtn = document.createElement('button');
        inpBtn.className = 'btn btn-outline btn-sm';
        inpBtn.textContent = '局部重绘';
        inpBtn.addEventListener('click', () => sendTo('局部重绘', true, 'inpaint'));
        footer.appendChild(inpBtn);
      }

      const vidBtn = document.createElement('button');
      vidBtn.className = 'btn btn-outline btn-sm';
      vidBtn.textContent = '转视频';
      vidBtn.addEventListener('click', () => sendTo('图生视频', false));
      footer.appendChild(vidBtn);

      const telaVidBtn = document.createElement('button');
      telaVidBtn.className = 'btn btn-solid btn-sm';
      telaVidBtn.textContent = 'Tela 独立视频';
      telaVidBtn.addEventListener('click', () => {
        const draft = state.telaDraft.i2v;
        draft.imagePath = localPath;
        draft.comfyName = title || localPath.split(/[\\/]/).pop() || '';
        saveTelaDraft();
        closeModal('media-modal');
        switchTab('run');
        openTelaStandalone('__tela_i2v__');
        inspectTelaImageDims(draft, localPath, '');
        showToast('已送入 Tela 独立图生视频');
      });
      footer.appendChild(telaVidBtn);
    }

    if (localPath && category === 'video') {
      const postBtn = document.createElement('button');
      postBtn.className = 'btn btn-outline btn-sm';
      postBtn.textContent = '超分 / 补帧';
      postBtn.addEventListener('click', () => sendVideoPathToPostProcess(localPath));
      footer.appendChild(postBtn);
    }

    openModal('media-modal');

    // Asynchronously load embedded ComfyUI PNG metadata for one-tap parameter reuse!
    if (localPath && category === 'image' && /\.png$/i.test(localPath)) {
      try {
        const meta = await api(`/api/files/metadata?path=${encodeURIComponent(localPath)}`);
        if (state.activeMediaPath !== localPath) return;
        const s = meta.summary || {};
        const finalW = meta.width || s.width;
        const finalH = meta.height || s.height;
        const pills = [];
        if (finalW && finalH) {
          const upscaled = s.latentWidth && s.latentHeight && (finalW !== s.latentWidth || finalH !== s.latentHeight);
          pills.push(upscaled ? `${finalW}×${finalH} (原 ${s.latentWidth}×${s.latentHeight})` : `${finalW}×${finalH}`);
        }
        if (s.model) pills.push(s.model.replace(/\.safetensors$/i, ''));
        if (s.steps) pills.push(`${s.steps}步`);
        if (s.sampler) pills.push(s.sampler);
        if (s.seed !== null && s.seed !== undefined) pills.push(`seed ${s.seed}`);
        if (pills.length || s.positive) {
          metaBox.innerHTML = `
            <div class="media-meta-pills">${pills.map((x) => `<span class="pill-mini">${escapeHtml(x)}</span>`).join('')}</div>
            ${s.positive ? `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.positive)}</div>` : ''}
          `;
          metaBox.classList.remove('hidden');
        }
        if (!meta.hasMetadata) return;

        const reuseBtn = document.createElement('button');
        reuseBtn.className = 'btn btn-solid btn-sm';
        reuseBtn.textContent = '复用参数';
        reuseBtn.addEventListener('click', async () => {
          try {
            const payload = meta.workflow || meta.prompt;
            const wf = await api('/api/workflows/load', { method: 'POST', body: JSON.stringify({ rawJson: payload, name: `复用_${title.replace(/\.png$/i, '')}` }) });
            closeModal('media-modal');
            setCurrentWorkflow(wf, true);
            $('#opt-random-seed').checked = false;
            switchTab('run');
            showToast('已复用该图完整参数（已关闭随机种子）');
          } catch (err) { showErrorModal(`复用失败：${err.message}`); }
        });
        footer.insertBefore(reuseBtn, footer.firstChild);
      } catch {}
    }
  }

  // ========================
  // Touch Mask Painter Modal (for Inpainting)
  // ========================
  function openMaskPainter(imageUrl, onSave) {
    state.maskCallback = onSave;
    const canvas = $('#mask-canvas');
    const ctx = canvas.getContext('2d');
    const brushInput = $('#mask-brush-size');
    const brushLabel = $('#mask-brush-label');
    brushLabel.textContent = `${brushInput.value}px`;
    brushInput.oninput = () => { brushLabel.textContent = `${brushInput.value}px`; };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxSide = 1280;
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(64, Math.round(img.naturalWidth * scale));
      const h = Math.max(64, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      state.maskImageObj = img;

      const strokeCanvas = document.createElement('canvas');
      strokeCanvas.width = w;
      strokeCanvas.height = h;
      state.maskStrokesCanvas = strokeCanvas;

      const redraw = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.drawImage(strokeCanvas, 0, 0);
        ctx.restore();
      };
      redraw();

      let drawing = false;
      let lastPt = null;
      const sCtx = strokeCanvas.getContext('2d');

      const getPt = (e) => {
        const rect = canvas.getBoundingClientRect();
        const touch = e.touches ? e.touches[0] : e;
        return {
          x: ((touch.clientX - rect.left) / rect.width) * w,
          y: ((touch.clientY - rect.top) / rect.height) * h
        };
      };

      const startDraw = (e) => {
        e.preventDefault();
        drawing = true;
        lastPt = getPt(e);
        const r = Number(brushInput.value) * (w / Math.max(300, canvas.getBoundingClientRect().width));
        sCtx.fillStyle = '#ef4444';
        sCtx.beginPath();
        sCtx.arc(lastPt.x, lastPt.y, r / 2, 0, Math.PI * 2);
        sCtx.fill();
        redraw();
      };
      const moveDraw = (e) => {
        if (!drawing) return;
        e.preventDefault();
        const pt = getPt(e);
        const r = Number(brushInput.value) * (w / Math.max(300, canvas.getBoundingClientRect().width));
        sCtx.strokeStyle = '#ef4444';
        sCtx.lineWidth = r;
        sCtx.lineCap = 'round';
        sCtx.lineJoin = 'round';
        sCtx.beginPath();
        sCtx.moveTo(lastPt.x, lastPt.y);
        sCtx.lineTo(pt.x, pt.y);
        sCtx.stroke();
        lastPt = pt;
        redraw();
      };
      const endDraw = () => { drawing = false; lastPt = null; };

      canvas.onpointerdown = startDraw;
      canvas.onpointermove = moveDraw;
      canvas.onpointerup = endDraw;
      canvas.onpointercancel = endDraw;
      canvas.ontouchstart = startDraw;
      canvas.ontouchmove = moveDraw;
      canvas.ontouchend = endDraw;

      $('#mask-clear-btn').onclick = () => {
        sCtx.clearRect(0, 0, w, h);
        redraw();
      };

      $('#mask-save-btn').onclick = () => {
        // Export separate stroke-only maskDataUrl (for lossless full-res server Pillow RGB merge)
        // plus fallback destination-out dataUrl if server Pillow is unavailable.
        const maskDataUrl = strokeCanvas.toDataURL('image/png');
        const outCanvas = document.createElement('canvas');
        outCanvas.width = w;
        outCanvas.height = h;
        const oCtx = outCanvas.getContext('2d');
        oCtx.drawImage(img, 0, 0, w, h);
        oCtx.globalCompositeOperation = 'destination-out';
        oCtx.drawImage(strokeCanvas, 0, 0);
        const dataUrl = outCanvas.toDataURL('image/png');
        closeModal('mask-modal');
        if (state.maskCallback) state.maskCallback(dataUrl, maskDataUrl);
      };

      openModal('mask-modal');
    };
    img.onerror = () => showErrorModal('无法加载底图用于涂抹蒙版');
    img.src = imageUrl;
  }

  async function openTextViewer(item) {
    try {
      const data = await api(`/api/files/text?path=${encodeURIComponent(item.path)}`);
      state.editingTextPath = item.path;
      $('#text-modal-title').textContent = item.name + (data.truncated ? ' (前 512KB)' : '');
      $('#text-modal-editor').value = data.content || '';
      $('#btn-save-text-file').disabled = Boolean(data.truncated);
      openModal('text-modal');
    } catch (err) { showErrorModal(err.message); }
  }

  $('#btn-save-text-file').addEventListener('click', async () => {
    if (!state.editingTextPath) return;
    try {
      await api('/api/files/text', { method: 'POST', body: JSON.stringify({ path: state.editingTextPath, content: $('#text-modal-editor').value }) });
      showToast('已保存');
      closeModal('text-modal');
    } catch (err) { showErrorModal(err.message); }
  });

  function openPcPicker({ title, filterCategory = '', startDir = '', onSelect }) {
    $('#picker-modal-title').textContent = title || '选择文件';
    state.pickerFilter = filterCategory;
    state.pickerOnSelect = onSelect;

    const drivesEl = $('#picker-drives');
    drivesEl.innerHTML = [
      ...(state.systemInfo?.drives || []).map((d) => `<button class="chip" data-pdir="${escapeHtml(d.path)}">${d.letter}:</button>`),
      ...(state.systemInfo?.bookmarks || []).slice(0, 5).map((b) => `<button class="chip" data-pdir="${escapeHtml(b.path)}">${escapeHtml(b.name)}</button>`)
    ].join('');
    drivesEl.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => loadPickerDir(b.dataset.pdir)));
    loadPickerDir(startDir || state.currentDir || state.systemInfo?.comfyInputDir || 'C:\\');
    openModal('picker-modal');
  }

  async function loadPickerDir(dirPath) {
    try {
      const params = new URLSearchParams({ path: dirPath, sort: 'mtime', order: 'desc', category: state.pickerFilter || '', limit: '80' });
      const data = await api(`/api/files/list?${params.toString()}`);
      state.pickerCurrentDir = data.path;
      state.pickerParent = data.parent;
      $('#picker-path').textContent = data.path;
      $('#picker-dir-up').disabled = !data.parent;
      const listEl = $('#picker-list');
      listEl.innerHTML = '';
      if (!data.items.length) { listEl.innerHTML = '<div class="empty-state"><p>无匹配文件</p></div>'; return; }
      const frag = document.createDocumentFragment();
      for (const item of data.items) {
        const row = document.createElement('div');
        row.className = 'file-row';
        row.innerHTML = `<div class="file-icon">${item.category === 'image' ? `<img src="${thumbUrl(item.path, 120)}" loading="lazy" decoding="async" />` : fileIconSvg(item.category)}</div><div class="file-info"><div class="file-name">${escapeHtml(item.name)}</div><div class="file-meta">${item.isDirectory ? '文件夹' : formatBytes(item.size)}</div></div>`;
        row.addEventListener('click', () => {
          if (item.isDirectory) loadPickerDir(item.path);
          else { closeModal('picker-modal'); if (state.pickerOnSelect) state.pickerOnSelect(item); }
        });
        frag.appendChild(row);
      }
      listEl.appendChild(frag);
    } catch (err) { showToast(`无法读取：${err.message}`); }
  }

  $('#picker-dir-up').addEventListener('click', () => { if (state.pickerParent) loadPickerDir(state.pickerParent); });

  // ========================
  // Control Actions (Fast Non-Blocking + Action Lock + Smart Polling)
  // ========================
  const activeActionLocks = new Set();
  async function withActionLock(lockKey, buttons, busyText, fn) {
    if (activeActionLocks.has(lockKey)) return;
    activeActionLocks.add(lockKey);
    const btnList = (Array.isArray(buttons) ? buttons : [buttons]).filter(Boolean);
    const saved = btnList.map((b) => ({ el: b, html: b.innerHTML, disabled: b.disabled }));
    for (const b of btnList) {
      b.disabled = true;
      if (busyText) b.textContent = busyText;
    }
    try {
      return await fn();
    } finally {
      for (const s of saved) {
        s.el.innerHTML = s.html;
        s.el.disabled = s.disabled;
      }
      activeActionLocks.delete(lockKey);
    }
  }

  let comfyLaunchPollTimer = null;
  function stopComfyLaunchPoll() {
    if (comfyLaunchPollTimer) { clearTimeout(comfyLaunchPollTimer); comfyLaunchPollTimer = null; }
  }
  function startComfyLaunchPoll(maxMs = 45000) {
    stopComfyLaunchPoll();
    const deadline = Date.now() + maxMs;
    const tick = async () => {
      await refreshComfyStatus();
      if (state.comfyOnline) {
        stopComfyLaunchPoll();
        showToast('ComfyUI 已上线就绪');
        return;
      }
      if (Date.now() < deadline) {
        comfyLaunchPollTimer = setTimeout(tick, 2500);
      } else {
        comfyLaunchPollTimer = null;
      }
    };
    comfyLaunchPollTimer = setTimeout(tick, 2500);
  }

  async function triggerLaunchComfy(forceRestart = false) {
    await withActionLock('comfy_launch', [$('#btn-launch-comfy'), $('#btn-quick-launch')], forceRestart ? '重启中...' : '启动中...', async () => {
      try {
        const res = await api('/api/comfy/launch', {
          method: 'POST',
          body: JSON.stringify({ forceRestart: Boolean(forceRestart) })
        });
        if (res.alreadyRunning) {
          showToast('ComfyUI 已在线运行');
          refreshComfyStatus();
          return;
        }
        if (res.desktopAlreadyOpen && !forceRestart) {
          const ok = await showConfirmDialog(
            '检测到桌面端已打开',
            'Comfy Desktop 窗口已开着，但 8188 后端未运行。\n是否自动重启桌面端以拉起 ComfyUI？',
            '重启并启动',
            false
          );
          if (ok) {
            setTimeout(() => triggerLaunchComfy(true), 0);
          }
          return;
        }
        showToast(res.restarted ? '正在重启 Comfy Desktop 拉起后端...' : '正在启动 Comfy Desktop...');
        startComfyLaunchPoll(45000);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  }

  async function triggerInterrupt() {
    await withActionLock('comfy_interrupt', [$('#btn-interrupt-task'), $('#btn-banner-interrupt')], '中断中...', async () => {
      try {
        const res = await api('/api/comfy/interrupt', { method: 'POST', body: '{}' });
        showToast(res.pending ? '中断指令已发出，等待当前采样步结束...' : '已中断当前任务');
        setTimeout(refreshComfyStatus, res.pending ? 2000 : 500);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  }

  $('#btn-quick-launch').addEventListener('click', () => triggerLaunchComfy(false));
  $('#btn-launch-comfy').addEventListener('click', () => triggerLaunchComfy(false));
  $('#btn-banner-interrupt').addEventListener('click', triggerInterrupt);
  $('#btn-interrupt-task').addEventListener('click', triggerInterrupt);
  $('#btn-clear-queue').addEventListener('click', () => {
    withActionLock('comfy_clear_queue', $('#btn-clear-queue'), '清空中...', async () => {
      try {
        const res = await api('/api/comfy/queue/clear', { method: 'POST', body: '{}' });
        showToast(res.pending ? '清空队列指令已发出...' : '队列已清空');
        setTimeout(refreshQueue, 400);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  });
  $('#btn-free-vram').addEventListener('click', () => {
    withActionLock('comfy_free', $('#btn-free-vram'), '释放中...', async () => {
      try {
        const res = await api('/api/comfy/free', { method: 'POST', body: JSON.stringify({ unloadModels: true }) });
        showToast(res.pending ? '清理指令已发出，后台释放显存/内存中...' : '已释放显存与内存');
        setTimeout(refreshComfyStatus, res.pending ? 2500 : 600);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  });

  $('#header-status-pill').addEventListener('click', () => { refreshComfyStatus(); showToast('已刷新状态'); });
  $('#btn-refresh-global').addEventListener('click', () => {
    refreshComfyStatus();
    if (state.activeTab === 'run') loadWorkflowList();
    if (state.activeTab === 'gallery') loadGallery();
    if (state.activeTab === 'files' && state.currentDir) loadDirectory(state.currentDir, false);
    showToast('已刷新');
  });
  async function loadGitStatus() {
    const el = $('#control-git-info');
    if (!el) return;
    try {
      const g = await api('/api/git/status');
      if (!g.ok) {
        el.innerHTML = `<div class="kv-row"><span>状态</span><span class="muted-text">${escapeHtml(g.error || '未初始化')}</span></div>`;
        return;
      }
      const repoLabel = (g.remote || '').replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '') || '--';
      el.innerHTML = `
        <div class="kv-row"><span>仓库</span><code>${escapeHtml(repoLabel)}</code></div>
        <div class="kv-row"><span>分支 / 版本</span><code>${escapeHtml(g.branch || 'main')} @ ${escapeHtml(g.commit || '--')}</code></div>
        <div class="kv-row"><span>最新提交</span><span>${escapeHtml(g.subject || '--')}</span></div>
      `;
    } catch {}
  }

  let telaPollTimer = null;
  let telaStatusInFlight = null;
  let telaLaunchDeadline = 0;

  function stopTelaPoll() {
    if (telaPollTimer) { clearTimeout(telaPollTimer); telaPollTimer = null; }
  }

  async function loadTelaStatus() {
    const el = $('#control-tela-info');
    if (!el) return;
    if (telaStatusInFlight) return telaStatusInFlight;
    telaStatusInFlight = (async () => {
      try {
        const t = await api('/api/tela/status');
        state.telaStatus = t;
        renderTelaWorkspaceStatus();
        const isReady = Boolean(t.online && (!t.health || t.health.ready !== false));
        const isLoading = Boolean(t.online && t.health && t.health.ready === false);
        const statusHtml = isReady
          ? '<span style="color:var(--green);font-weight:600;">● 运行中 (已就绪)</span>'
          : isLoading
            ? '<span style="color:#f59e0b;font-weight:600;">◐ 启动中 (正在加载模型权重...)</span>'
            : '<span class="muted-text">○ 未启动</span>';
        el.innerHTML = `
          <div class="kv-row"><span>服务状态</span>${statusHtml}</div>
          <div class="kv-row"><span>本地地址</span><code>${escapeHtml(t.url || 'http://127.0.0.1:8765')}</code></div>
          <div class="kv-row"><span>当前预设</span><code>${escapeHtml(t.preset || 'my-h3')}</code></div>
        `;
        if (isReady) {
          if (telaLaunchDeadline > 0) {
            telaLaunchDeadline = 0;
            showToast('Tela 引擎已就绪');
          }
          stopTelaPoll();
        } else if ((isLoading || Date.now() < telaLaunchDeadline) && !telaPollTimer) {
          telaPollTimer = setTimeout(() => { telaPollTimer = null; loadTelaStatus(); }, 2500);
        } else if (Date.now() >= telaLaunchDeadline) {
          telaLaunchDeadline = 0;
        }
      } catch {}
      finally {
        telaStatusInFlight = null;
      }
    })();
    return telaStatusInFlight;
  }

  $('#btn-tela-launch')?.addEventListener('click', () => {
    withActionLock('tela_launch', [$('#btn-tela-launch'), $('#btn-tela-ws-launch')], '启动中...', async () => {
      try {
        const res = await api('/api/tela/launch', { method: 'POST', body: '{}' });
        if (res.alreadyRunning) {
          showToast('Tela 引擎已在运行');
          loadTelaStatus();
          return;
        }
        showToast('已启动 Tela 引擎（后台自动加载权重约 20~30 秒）');
        telaLaunchDeadline = Date.now() + 60000;
        stopTelaPoll();
        telaPollTimer = setTimeout(() => { telaPollTimer = null; loadTelaStatus(); }, 2000);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  });
  $('#btn-tela-free')?.addEventListener('click', () => {
    withActionLock('tela_free', $('#btn-tela-free'), '释放中...', async () => {
      try {
        const res = await api('/api/tela/free', { method: 'POST', body: '{}' });
        showToast(res.pending ? 'Tela 显存释放指令已发出，后台处理中...' : '已释放 Tela 显存');
        setTimeout(loadTelaStatus, res.pending ? 2000 : 500);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  });
  $('#btn-tela-stop')?.addEventListener('click', () => {
    withActionLock('tela_stop', [$('#btn-tela-stop'), $('#btn-tela-ws-stop')], '停止中...', async () => {
      try {
        telaLaunchDeadline = 0;
        stopTelaPoll();
        await api('/api/tela/stop', { method: 'POST', body: '{}' });
        showToast('已停止 Tela 引擎');
        setTimeout(loadTelaStatus, 400);
      } catch (err) {
        showErrorModal(err.message);
      }
    });
  });
  $('#btn-tela-refresh')?.addEventListener('click', () => { loadTelaStatus(); showToast('已刷新 Tela 状态'); });

  $('#btn-refresh-control').addEventListener('click', () => { loadSystemInfo(); refreshComfyStatus(); syncJobsAfterReconnect(false); loadGitStatus(); loadTelaStatus(); });

  async function triggerGitSync(forceRestart = false) {
    const logEl = $('#control-git-log');
    const btn = forceRestart ? $('#btn-git-force-restart') : $('#btn-git-pull');
    if (btn) btn.disabled = true;
    if (logEl) logEl.textContent = forceRestart ? '正在重启移动控制中心...' : '正在从 GitHub 拉取最新代码...';
    try {
      const res = await api('/api/git/pull', {
        method: 'POST',
        body: JSON.stringify({ forceRestart })
      });
      if (res.restarting) {
        if (logEl) logEl.textContent = res.updated ? `已更新 ${res.before} → ${res.after}，服务重启中，3 秒后自动刷新页面...` : '正在重启服务，3 秒后自动刷新页面...';
        showToast(res.updated ? `已同步到 ${res.after}，正在重启...` : '正在重启服务...');
        setTimeout(() => window.location.reload(), 3200);
      } else {
        if (logEl) logEl.textContent = `已是最新版本 (${res.after})，无需重启。`;
        showToast('已是最新版本');
        loadGitStatus();
      }
    } catch (err) {
      if (logEl) logEl.textContent = `同步失败：${err.message}`;
      showErrorModal(`GitHub 同步失败：${err.message}`);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  $('#btn-git-pull')?.addEventListener('click', () => triggerGitSync(false));
  $('#btn-git-force-restart')?.addEventListener('click', () => triggerGitSync(true));

  $('#btn-enable-notify').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      return showToast('当前浏览器不支持系统通知，解锁回到页面时仍会自动补拉提醒');
    }
    const perm = await Notification.requestPermission();
    showToast(perm === 'granted' ? '已开启完成通知' : '未授权通知，回到页面时仍会自动提醒');
  });

  // Auto-reconnect & catch up missed completions whenever iPhone wakes from lock screen!
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !$('#app-shell').classList.contains('hidden')) {
      connectWebSocket();
      refreshComfyStatus();
      syncJobsAfterReconnect(true);
    }
  });
  window.addEventListener('pageshow', () => {
    if (!$('#app-shell').classList.contains('hidden')) {
      connectWebSocket();
      refreshComfyStatus();
      syncJobsAfterReconnect(true);
    }
  });

  $('#change-password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/auth/change-password', { method: 'POST', body: JSON.stringify({ oldPassword: $('#cp-old').value, newPassword: $('#cp-new').value }) });
      $('#cp-old').value = '';
      $('#cp-new').value = '';
      showToast('密码已更新');
    } catch (err) { showErrorModal(err.message); }
  });

  $('#btn-logout').addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    showAuthScreen();
  });

  $$('[data-close]').forEach((el) => el.addEventListener('click', () => closeModal(el.dataset.close)));

  checkAuth();
})();
