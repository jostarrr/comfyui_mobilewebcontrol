const fs = require('fs');

// Pure frontend / non-executable UI node types in ComfyUI graphs
const NON_EXEC_NODE_TYPES = new Set([
  'Note',
  'MarkdownNote',
  'Reroute',
  'PrimitiveNode',
  'GetNode',
  'SetNode',
  'Fast Groups Bypasser (rgthree)',
  'Fast Groups Muter (rgthree)',
  'Fast Bypasser (rgthree)',
  'Fast Muter (rgthree)',
  'Bookmark (rgthree)',
  'Label (rgthree)',
  'Anything Everywhere',
  'Anything Everywhere3',
  'Anything Everywhere?',
  'Prompts Everywhere'
]);

const CONTROL_AFTER_GENERATE_VALUES = new Set(['fixed', 'increment', 'decrement', 'randomize']);

const MEDIA_INPUT_NODE_TYPES = new Set([
  'LoadImage',
  'LoadImageMask',
  'LoadImageOutput',
  'VHS_LoadVideo',
  'VHS_LoadVideoPath',
  'LoadAudio',
  'VHS_LoadAudioUpload',
  'LoadVideo'
]);

const MEDIA_FIELD_NAMES = new Set(['image', 'video', 'audio', 'mask', 'file']);

function getAvailableLoras(objectInfo) {
  const list =
    objectInfo?.LoraLoader?.input?.required?.lora_name?.[0] ||
    objectInfo?.LoraLoaderModelOnly?.input?.required?.lora_name?.[0] ||
    [];
  return Array.isArray(list) ? list : [];
}

// Strict logical workflow order on iPhone:
// 1. LoRA -> 2. Input Media -> 3. Aspect/Size -> 4. LoRA Trigger / Prefix ->
// 5. Prompt Switch & Positive -> 6. Negative -> 7. Seed & KSampler -> 8. Output -> (Bottom: Upscale card!)
function computeNodePriority(nodeType, title, params) {
  const t = `${nodeType} ${title || ''}`.toLowerCase();

  // 1. LoRA loaders FIRST
  if (
    nodeType === 'Power Lora Loader (rgthree)' ||
    nodeType === 'Lora Loader (LoraManager)' ||
    nodeType === 'LoraLoaderModelOnly' ||
    nodeType === 'LoraLoader' ||
    t.includes('power lora')
  ) {
    return 100;
  }

  // 2. Image / Video / Audio / Mask inputs (for img2img / inpaint)
  if (MEDIA_INPUT_NODE_TYPES.has(nodeType) || t.includes('loadimage') || t.includes('loadvideo')) {
    return 97;
  }
  if (nodeType === 'PrimitiveBoolean' && (t.includes('蒙版') || t.includes('模式') || t.includes('开关'))) {
    return 96;
  }

  // 3. Aspect ratio & resolution
  if (
    nodeType === 'XB_ImageParamsMaster' ||
    nodeType === 'ResolutionSelector' ||
    nodeType === 'DenoResolutionSetup' ||
    nodeType === 'EmptyLatentImage' ||
    nodeType === 'ImageScaleToMaxDimension' ||
    t.includes('画幅') ||
    t.includes('尺寸')
  ) {
    return 95;
  }
  if (nodeType === 'GrowMask' || nodeType === 'ImageBlur') {
    return 94;
  }

  // 3.9 Keep pure merge/concat separator nodes below main prompts
  if (nodeType === 'StringConcatenate' && t.includes('合并')) {
    return 74;
  }

  // 4. LoRA trigger words & prefix words (BEFORE main prompts!)
  if (
    t.includes('触发词') ||
    t.includes('前缀词') ||
    t.includes('trigger') ||
    nodeType === 'TriggerWord Toggle (LoraManager)'
  ) {
    return 92;
  }

  // 5. Prompt switch & Positive prompts
  if (nodeType === 'ComfySwitchNode') return 91;
  if (t.includes('视频提示词') || t.includes('手动输入提示词') || t.includes('manual prompt')) return 90;
  if (nodeType === 'K2EditorialBuilder' || nodeType === 'MiniMaxH3ImageToVideo' || nodeType === 'EmptyMiniMaxH3LatentAV' || nodeType === 'TelaVideoRender' || nodeType === 'TelaImageRender') return 89;
  if (t.includes('负向') || t.includes('负面') || t.includes('反向') || t.includes('negative')) {
    return 85;
  }
  if (nodeType === 'CLIPTextEncode' || nodeType === 'PrimitiveStringMultiline' || t.includes('正向') || t.includes('提示词') || t.includes('prompt')) {
    return 88;
  }

  // 6. Seed & First-pass KSampler / CustomVideoSampler
  if ((nodeType === 'PrimitiveInt' && t.includes('种子')) || nodeType === 'RandomNoise') return 82;
  if (nodeType === 'KSampler' || nodeType === 'KSamplerAdvanced' || nodeType === 'BasicScheduler') return 81;
  if (nodeType === 'KSamplerSelect' || nodeType === 'MiniMaxH3SigmaShift') return 79;

  // 7. Merge / Concat / Decode / Save
  if (nodeType === 'StringConcatenate' && t.includes('合并')) return 74;
  if (nodeType === 'XB_VAEDecodeTiledImage') return 65;
  if (nodeType === 'SaveImage' || nodeType === 'SaveVideo' || nodeType === 'CreateVideo' || t.includes('save')) return 60;

  // 8. Model loaders & internal auto-FPS helpers (only in "All" view)
  if (
    nodeType === 'UNETLoader' ||
    nodeType === 'CheckpointLoaderSimple' ||
    nodeType === 'CLIPLoader' ||
    nodeType === 'CLIPSetLastLayer' ||
    nodeType === 'VAELoader' ||
    nodeType === 'UpscaleModelLoader' ||
    nodeType === 'FrameInterpolationModelLoader' ||
    nodeType === 'DifferentialDiffusion' ||
    nodeType === 'ImageCompositeMasked' ||
    nodeType === 'GetImageSize' ||
    nodeType === 'ComfyMathExpression' ||
    (nodeType === 'PrimitiveFloat' && t.includes('基础帧率'))
  ) {
    return 45;
  }
  if (params.some((p) => p.type === 'TEXTAREA' || p.isMediaInput || p.isSeed || p.type === 'POWER_LORAS' || p.type === 'LORA_MANAGER_LIST')) {
    return 78;
  }
  return 50;
}

function isApiPromptFormat(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return false;
  if (Array.isArray(json.nodes) && Array.isArray(json.links)) return false;
  const entries = Object.entries(json);
  if (entries.length === 0) return false;
  return entries.some(([, v]) => v && typeof v === 'object' && typeof v.class_type === 'string' && v.inputs && typeof v.inputs === 'object');
}

function isUiGraphFormat(json) {
  return Boolean(json && typeof json === 'object' && Array.isArray(json.nodes));
}

function isLinkValue(val) {
  return Array.isArray(val) && val.length === 2 && typeof val[0] === 'string' && typeof val[1] === 'number';
}

function getInputDefFromObjectInfo(nodeDef, inputName) {
  if (!nodeDef || !nodeDef.input) return null;
  const req = nodeDef.input.required && nodeDef.input.required[inputName];
  if (req) return req;
  const opt = nodeDef.input.optional && nodeDef.input.optional[inputName];
  if (opt) return opt;
  return null;
}

function getOrderedWidgetNamesFromObjectInfo(nodeDef) {
  if (!nodeDef || !nodeDef.input) return [];
  const names = [];
  const addGroup = (group) => {
    if (!group || typeof group !== 'object') return;
    for (const [key, spec] of Object.entries(group)) {
      if (!Array.isArray(spec)) continue;
      const first = spec[0];
      const isWidget =
        Array.isArray(first) ||
        first === 'INT' ||
        first === 'FLOAT' ||
        first === 'STRING' ||
        first === 'BOOLEAN' ||
        first === 'COMBO';
      if (isWidget) {
        names.push(key);
      }
    }
  };
  addGroup(nodeDef.input.required);
  addGroup(nodeDef.input.optional);
  return names;
}

function coerceValueForSpec(value, spec) {
  if (!Array.isArray(spec)) return value;
  const first = spec[0];
  const extra = spec[1] && typeof spec[1] === 'object' ? spec[1] : {};

  if (first === 'BOOLEAN') {
    if (typeof value === 'boolean') return value;
    if (value === 1 || value === '1' || value === 'true') return true;
    if (value === 0 || value === '0' || value === 'false') return false;
    return Boolean(value);
  }
  if (first === 'INT') {
    let n = typeof value === 'number' ? Math.round(value) : parseInt(value, 10);
    if (Number.isNaN(n)) n = typeof extra.default === 'number' ? extra.default : 0;
    if (typeof extra.min === 'number' && n < extra.min) n = extra.min;
    if (typeof extra.max === 'number' && n > extra.max) {
      // Avoid precision overflow beyond MAX_SAFE_INTEGER
      const safeMax = Math.min(extra.max, Number.MAX_SAFE_INTEGER);
      if (n > safeMax) n = n % (safeMax + 1);
    }
    return n;
  }
  if (first === 'FLOAT') {
    let n = typeof value === 'number' ? value : parseFloat(value);
    if (Number.isNaN(n)) n = typeof extra.default === 'number' ? extra.default : 0;
    if (typeof extra.min === 'number' && n < extra.min) n = extra.min;
    if (typeof extra.max === 'number' && n > extra.max) n = extra.max;
    return n;
  }
  return value;
}

function resolveUpstreamLink(linkId, linksById, nodesById, visited = new Set(), enabledSet = null) {
  if (linkId == null) return null;
  if (visited.has(linkId)) return null;
  visited.add(linkId);

  const link = linksById.get(linkId);
  if (!link) return null;

  const [, originId, originSlot, , , linkType] = link;
  const originNode = nodesById.get(originId);
  if (!originNode) return null;

  // Muted node (mode === 2): break link unless explicitly enabled
  const isExplicitlyEnabled = enabledSet && enabledSet.has(String(originId));
  if (originNode.mode === 2 && !isExplicitlyEnabled) return null;

  // Reroute or bypassed node (mode === 4 and NOT in enabledSet): trace through input
  const isBypassed = originNode.mode === 4 && !isExplicitlyEnabled;
  if (originNode.type === 'Reroute' || isBypassed) {
    const inputs = Array.isArray(originNode.inputs) ? originNode.inputs : [];
    const matching =
      inputs.find((inp) => inp.link != null && (inp.type === linkType || inp.type === '*')) ||
      inputs.find((inp) => inp.link != null);
    if (!matching) return null;
    return resolveUpstreamLink(matching.link, linksById, nodesById, visited, enabledSet);
  }

  if (NON_EXEC_NODE_TYPES.has(originNode.type)) {
    return null;
  }

  return [String(originId), originSlot];
}

function isSeedField(nodeType, nodeTitle, fieldName) {
  const lk = String(fieldName).toLowerCase();
  const lt = String(nodeTitle || '').toLowerCase();
  return (
    lk === 'seed' ||
    lk === 'noise_seed' ||
    lk.includes('seed') ||
    lk.includes('种子') ||
    (nodeType === 'PrimitiveInt' && (lt.includes('seed') || lt.includes('种子')) && lk === 'value')
  );
}

function buildInputMeta(nodeType, nodeTitle, fieldName, value, inputObj, objectInfoDef, objectInfo) {
  const def = getInputDefFromObjectInfo(objectInfoDef, fieldName);
  const label = (inputObj && (inputObj.localized_name || inputObj.label)) || fieldName;

  // Special LoraManager list (unwrap {"__value__": [...]} if wrapped!)
  if (nodeType === 'Lora Loader (LoraManager)' && fieldName === 'loras') {
    const arr = Array.isArray(value) ? value : (value && Array.isArray(value.__value__) ? value.__value__ : []);
    return {
      name: fieldName,
      label: 'LoRA 列表 (开关 / 强度)',
      type: 'LORA_MANAGER_LIST',
      value: arr,
      availableLoras: getAvailableLoras(objectInfo)
    };
  }

  let paramType = 'STRING';
  let options = null;
  let min = undefined;
  let max = undefined;
  let step = undefined;
  let multiline = false;

  if (Array.isArray(def)) {
    const first = def[0];
    const extra = def[1] && typeof def[1] === 'object' ? def[1] : {};
    if (Array.isArray(first)) {
      paramType = 'COMBO';
      options = first;
    } else if (first === 'COMBO' && Array.isArray(extra.options)) {
      paramType = 'COMBO';
      options = extra.options;
    } else if (first === 'COMFY_DYNAMICCOMBO_V3' && Array.isArray(extra.options)) {
      paramType = 'COMBO';
      options = extra.options.map((o) => (o && typeof o === 'object' ? o.key : o)).filter((x) => x !== undefined);
    } else if (first === 'INT') {
      paramType = 'INT';
      min = extra.min;
      max = extra.max;
      step = extra.step || 1;
    } else if (first === 'FLOAT') {
      paramType = 'FLOAT';
      min = extra.min;
      max = extra.max;
      step = extra.step || 0.01;
    } else if (first === 'BOOLEAN') {
      paramType = 'BOOLEAN';
    } else if (first === 'STRING') {
      paramType = extra.multiline ? 'TEXTAREA' : 'STRING';
      multiline = Boolean(extra.multiline);
    }
  } else {
    const declaredType = inputObj && inputObj.type;
    if (declaredType === 'BOOLEAN' || typeof value === 'boolean') {
      paramType = 'BOOLEAN';
    } else if (declaredType === 'INT') {
      paramType = 'INT';
      step = 1;
    } else if (declaredType === 'FLOAT') {
      paramType = 'FLOAT';
      step = 0.05;
    } else if (typeof value === 'number') {
      paramType = Number.isInteger(value) ? 'INT' : 'FLOAT';
    } else if (typeof value === 'object' && value !== null) {
      paramType = 'JSON';
    }
  }

  const lowerName = String(fieldName).toLowerCase();
  const isSeed = (paramType === 'INT' || typeof value === 'number') && isSeedField(nodeType, nodeTitle, fieldName);

  // Clamp very large float-unsafe max for JS seed UI
  if (isSeed) {
    if (min === undefined) min = 0;
    if (max === undefined) max = 4294967295;
  }

  if (
    paramType === 'STRING' &&
    (nodeType === 'CLIPTextEncode' ||
      nodeType === 'PrimitiveStringMultiline' ||
      lowerName.includes('prompt') ||
      lowerName.includes('提示词') ||
      lowerName === 'text' ||
      (typeof value === 'string' && (value.length > 60 || value.includes('\n'))))
  ) {
    paramType = 'TEXTAREA';
    multiline = true;
  }

  const isMediaInput =
    (MEDIA_INPUT_NODE_TYPES.has(nodeType) && MEDIA_FIELD_NAMES.has(lowerName)) ||
    (nodeType.toLowerCase().includes('loadimage') && lowerName === 'image') ||
    (nodeType.toLowerCase().includes('loadvideo') && (lowerName === 'video' || lowerName === 'file')) ||
    (nodeType.toLowerCase().includes('loadaudio') && lowerName === 'audio');

  let mediaKind = null;
  if (isMediaInput) {
    if (lowerName.includes('video') || nodeType.toLowerCase().includes('video')) mediaKind = 'video';
    else if (lowerName.includes('audio') || nodeType.toLowerCase().includes('audio')) mediaKind = 'audio';
    else mediaKind = 'image';
  }

  return {
    name: fieldName,
    label,
    type: paramType,
    value,
    options,
    min,
    max,
    step,
    multiline,
    isSeed,
    isMediaInput,
    mediaKind
  };
}

function extractPowerLorasFromUiNode(node) {
  const list = [];
  // Newer ComfyUI Desktop saves Power Lora Loader entries inside widgets_values_named
  if (node.widgets_values_named && typeof node.widgets_values_named === 'object' && !Array.isArray(node.widgets_values_named)) {
    const keys = Object.keys(node.widgets_values_named)
      .filter((k) => /^lora_\d+$/i.test(k))
      .sort((a, b) => Number(a.split('_')[1]) - Number(b.split('_')[1]));
    for (const k of keys) {
      const w = node.widgets_values_named[k];
      if (w && typeof w === 'object' && typeof w.lora === 'string' && w.lora.trim()) {
        const entry = {
          on: Boolean(w.on),
          lora: w.lora,
          strength: typeof w.strength === 'number' ? w.strength : parseFloat(w.strength) || 0
        };
        if (w.strengthTwo !== undefined && w.strengthTwo !== null && w.strengthTwo !== '') {
          entry.strengthTwo = typeof w.strengthTwo === 'number' ? w.strengthTwo : parseFloat(w.strengthTwo);
        }
        list.push(entry);
      }
    }
    if (list.length > 0) return list;
  }
  if (!Array.isArray(node.widgets_values)) return list;
  for (const w of node.widgets_values) {
    if (w && typeof w === 'object' && !Array.isArray(w) && typeof w.lora === 'string' && w.lora.trim()) {
      const entry = {
        on: Boolean(w.on),
        lora: w.lora,
        strength: typeof w.strength === 'number' ? w.strength : parseFloat(w.strength) || 0
      };
      if (w.strengthTwo !== undefined && w.strengthTwo !== null && w.strengthTwo !== '') {
        entry.strengthTwo = typeof w.strengthTwo === 'number' ? w.strengthTwo : parseFloat(w.strengthTwo);
      }
      list.push(entry);
    }
  }
  return list;
}

function buildLoraManagerText(loras) {
  if (!Array.isArray(loras)) return '';
  return loras
    .filter((l) => l && l.name && l.active !== false)
    .map((l) => {
      const s = Number(l.strength ?? 1).toFixed(2);
      const cs = l.clipStrength !== undefined && l.clipStrength !== null ? Number(l.clipStrength).toFixed(2) : s;
      return `<lora:${l.name}:${s}:${cs}>`;
    })
    .join(' ');
}

function collectWorkflowWarnings(prompt, objectInfo) {
  const warnings = [];
  if (!objectInfo || Object.keys(objectInfo).length === 0) return warnings;

  for (const [nodeId, nodeObj] of Object.entries(prompt)) {
    const cls = nodeObj.class_type;
    const def = objectInfo[cls];
    if (!def) {
      warnings.push(`节点 #${nodeId} (${cls}) 在本机未安装对应插件，运行时可能报错`);
      continue;
    }
    const req = def.input?.required || {};
    for (const [k, spec] of Object.entries(req)) {
      const val = nodeObj.inputs?.[k];
      if (isLinkValue(val)) continue;
      if (Array.isArray(spec?.[0]) && val !== undefined && !spec[0].includes(val)) {
        // Ignore LoadImage output suffix hints
        if (cls === 'LoadImage' && typeof val === 'string' && val.includes('[output]')) continue;
        warnings.push(`节点 #${nodeId} (${cls}) 的 ${k} = "${val}" 不在本机可用列表中`);
      }
    }
  }
  return warnings;
}

function buildPipelineStages(nodes, linksById, nodesById, objectInfo) {
  const bypassed = nodes.filter((n) => n.mode === 4 && !NON_EXEC_NODE_TYPES.has(n.type));
  if (bypassed.length === 0) return [];

  const stages = [];
  const usedIds = new Set();

  const extractEditableParams = (node) => {
    const nodeDef = objectInfo[node.type] || null;
    const inputList = Array.isArray(node.inputs) ? node.inputs : [];
    const linkedNames = new Set(inputList.filter((i) => i.link != null).map((i) => i.name));
    const params = [];
    const title = node.title || node.type;

    const namedWidgets =
      node.widgets_values_named && typeof node.widgets_values_named === 'object' && !Array.isArray(node.widgets_values_named)
        ? node.widgets_values_named
        : null;

    if (namedWidgets) {
      for (const [k, rawV] of Object.entries(namedWidgets)) {
        if (k === 'control_after_generate' || k.startsWith('__')) continue;
        if (linkedNames.has(k)) continue;
        const spec = getInputDefFromObjectInfo(nodeDef, k);
        const v = coerceValueForSpec(rawV, spec);
        const inpObj = inputList.find((i) => i.name === k) || null;
        params.push(buildInputMeta(node.type, title, k, v, inpObj, nodeDef, objectInfo));
      }
    } else if (Array.isArray(node.widgets_values)) {
      const widgetInputDefs = inputList.filter((i) => i.widget && i.widget.name);
      const orderedNames =
        widgetInputDefs.length > 0 ? widgetInputDefs.map((w) => w.name) : getOrderedWidgetNamesFromObjectInfo(nodeDef);
      let valIdx = 0;
      for (const fieldName of orderedNames) {
        if (valIdx >= node.widgets_values.length) break;
        const rawVal = node.widgets_values[valIdx++];
        if (!linkedNames.has(fieldName)) {
          const spec = getInputDefFromObjectInfo(nodeDef, fieldName);
          const v = coerceValueForSpec(rawVal, spec);
          const inpObj = inputList.find((i) => i.name === fieldName) || null;
          params.push(buildInputMeta(node.type, title, fieldName, v, inpObj, nodeDef, objectInfo));
        }
        const lower = fieldName.toLowerCase();
        if (
          (lower === 'seed' || lower === 'noise_seed' || lower === 'value' || lower.includes('种子')) &&
          valIdx < node.widgets_values.length &&
          typeof node.widgets_values[valIdx] === 'string' &&
          CONTROL_AFTER_GENERATE_VALUES.has(node.widgets_values[valIdx])
        ) {
          valIdx++;
        }
      }
    }
    return { nodeId: String(node.id), classType: node.type, title, params };
  };

  // Group 1: Latent 轻二采精修 (LatentUpscaleBy + optional XB_VRAM_Cleanup + KSamplerAdvanced)
  const latentUp = bypassed.find((n) => n.type === 'LatentUpscaleBy' || n.type === 'LatentUpscale');
  const kadv = bypassed.find((n) => n.type === 'KSamplerAdvanced');
  const vramClean = bypassed.find((n) => n.type === 'XB_VRAM_Cleanup');
  if (latentUp || kadv) {
    const groupNodes = [latentUp, vramClean, kadv].filter(Boolean);
    groupNodes.forEach((n) => usedIds.add(n.id));
    stages.push({
      key: 'hires_latent',
      label: '轻二采精修（Latent 放大）',
      hint: '在潜空间放大后轻重绘，提升细节与构图完成度（约 +1~2 分钟）',
      enabledByDefault: false,
      nodeIds: groupNodes.map((n) => String(n.id)),
      nodes: [latentUp, kadv].filter(Boolean).map(extractEditableParams)
    });
  }

  // Group 2: 极速超分 (RealESRGAN / AnimeJaNai V3 / SPAN 等可选)
  const modelUp = bypassed.find((n) => n.type === 'ImageUpscaleWithModel');
  if (modelUp) {
    usedIds.add(modelUp.id);
    // Absorb companion ImageScaleBy (#24) so mobile shows a clean unified multiplier picker!
    const compScaleBy = bypassed.find((n) => n.type === 'ImageScaleBy');
    if (compScaleBy) usedIds.add(compScaleBy.id);
    // Find connected UpscaleModelLoader so user can switch between AnimeJaNai V3 & RealESRGAN directly in this card!
    const upLoader = nodes.find((n) => n.type === 'UpscaleModelLoader');
    const stageNodes = [upLoader, modelUp].filter(Boolean).map(extractEditableParams).filter((n) => n.params.length > 0);
    stages.push({
      key: 'realesrgan',
      label: '极速超分（AnimeJaNai V3 / RealESRGAN）',
      hint: '可选 2x AnimeJaNai（小而快、二次元干净）或原版 RealESRGAN 4x（写实），支持自定义目标倍数',
      enabledByDefault: false,
      nodeIds: [String(modelUp.id)],
      scaleByNodeId: compScaleBy ? String(compScaleBy.id) : null,
      nodes: stageNodes
    });
  }

  // Group 2.5: NVIDIA RTX Video Super Resolution (hardware accelerated, zero large model!)
  const rtxVsr = bypassed.find((n) => n.type === 'DenoRTXVFXEasyUpscale' || n.type === 'DenoRTXVFXVideoFinisher');
  if (rtxVsr) {
    usedIds.add(rtxVsr.id);
    stages.push({
      key: 'rtx_vsr',
      label: 'RTX 硬件视频超分 (NVIDIA VSR)',
      hint: '调用 RTX GPU 硬件加速直接放大 2×（极速、几乎不占显存）',
      enabledByDefault: false,
      nodeIds: [String(rtxVsr.id)],
      nodes: [extractEditableParams(rtxVsr)]
    });
  }

  // Group 2.6: RIFE 补帧 (ComfyUI built-in FrameInterpolate)
  const frameInterp = bypassed.find((n) => n.type === 'FrameInterpolate');
  if (frameInterp) {
    usedIds.add(frameInterp.id);
    const fiLoader = nodes.find((n) => n.type === 'FrameInterpolationModelLoader');
    const fiNodes = [fiLoader, frameInterp].filter(Boolean).map(extractEditableParams).filter((n) => n.params.length > 0);
    stages.push({
      key: 'rife_interp',
      label: 'RIFE 丝滑补帧 (24fps → 48fps)',
      hint: '使用 rife_v4.25 (22MB)，开启时自动同步输出帧率避免慢动作',
      enabledByDefault: false,
      nodeIds: [String(frameInterp.id)],
      nodes: fiNodes
    });
  }

  // Group 3: 精准缩放至 4K 长边 (skip ImageScaleBy already absorbed by realesrgan!)
  const scaleMax = bypassed.find((n) => !usedIds.has(n.id) && (n.type === 'ImageScaleToMaxDimension' || n.type === 'ImageScale' || n.type === 'ImageScaleBy'));
  if (scaleMax) {
    usedIds.add(scaleMax.id);
    stages.push({
      key: 'scale_4k',
      label: scaleMax.title || '精准缩放至目标尺寸 (4K)',
      hint: '将超分后的大图按长边限幅缩放，避免文件过大（约 +1 秒）',
      enabledByDefault: false,
      nodeIds: [String(scaleMax.id)],
      nodes: [extractEditableParams(scaleMax)]
    });
  }

  // Group 4: UltimateSDUpscale AI 分块重绘精修
  const usdu = bypassed.find((n) => n.type === 'UltimateSDUpscale' || n.type === 'UltimateSDUpscaleNoUpscale');
  if (usdu) {
    usedIds.add(usdu.id);
    stages.push({
      key: 'usdu',
      label: 'AI 分块重绘超分 (USDU)',
      hint: '逐块 AI 重绘纹理锐化，耗时较长（建议仅在定稿出图时开启）',
      enabledByDefault: false,
      nodeIds: [String(usdu.id)],
      nodes: [extractEditableParams(usdu)]
    });
  }

  // Any remaining bypassed nodes (exclude standalone VRAM cleanup)
  for (const n of bypassed) {
    if (usedIds.has(n.id) || n.type === 'XB_VRAM_Cleanup') continue;
    const isTailFrame = n.type === 'LoadImage' && (n.title || '').includes('尾帧');
    const isBlockSwap = n.type === 'XB_UNetBlockSwap';
    stages.push({
      key: `node_${n.id}`,
      label: isBlockSwap ? '显存分块卸载 (BlockSwap)' : (n.title || n.type),
      hint: isTailFrame
        ? '启用后上传尾帧图，即可生成从首帧过渡到尾帧的视频'
        : isBlockSwap
          ? '高分辨率/长帧爆显存时开启；blocks 越大越省显存但略慢'
          : `可选节点 #${n.id} (${n.type})`,
      enabledByDefault: false,
      nodeIds: [String(n.id)],
      nodes: [extractEditableParams(n)]
    });
  }

  return stages;
}

/**
 * Convert either UI Graph JSON or API Prompt JSON into:
 * { format, prompt, nodesMeta, pipelineStages, warnings }
 */
function parseWorkflow(rawJson, objectInfo = {}, options = {}) {
  const enabledNodeIds = Array.isArray(options.enabledNodeIds)
    ? new Set(options.enabledNodeIds.map((x) => String(x)))
    : null;

  if (isApiPromptFormat(rawJson)) {
    const prompt = JSON.parse(JSON.stringify(rawJson));
    const nodesMeta = [];

    for (const [nodeId, nodeObj] of Object.entries(prompt)) {
      const classType = nodeObj.class_type;
      const title = (nodeObj._meta && nodeObj._meta.title) || classType;
      const nodeDef = objectInfo[classType] || null;
      const params = [];

      if (classType === 'Power Lora Loader (rgthree)') {
        const loraEntries = [];
        for (const [k, v] of Object.entries(nodeObj.inputs || {})) {
          if (k.toLowerCase().startsWith('lora_') && v && typeof v === 'object' && v.lora) {
            loraEntries.push({
              on: Boolean(v.on),
              lora: v.lora,
              strength: typeof v.strength === 'number' ? v.strength : parseFloat(v.strength) || 0,
              ...(v.strengthTwo !== undefined && v.strengthTwo !== null ? { strengthTwo: v.strengthTwo } : {})
            });
          }
        }
        params.push({
          name: '__power_loras',
          label: 'Power LoRA 列表',
          type: 'POWER_LORAS',
          value: loraEntries,
          availableLoras: getAvailableLoras(objectInfo)
        });
      } else {
        for (const [key, val] of Object.entries(nodeObj.inputs || {})) {
          if (isLinkValue(val)) continue;
          const spec = getInputDefFromObjectInfo(nodeDef, key);
          const coerced = coerceValueForSpec(val, spec);
          nodeObj.inputs[key] = coerced;
          params.push(buildInputMeta(classType, title, key, coerced, null, nodeDef, objectInfo));
        }
      }

      if (params.length > 0) {
        const priority = computeNodePriority(classType, title, params);
        nodesMeta.push({
          id: String(nodeId),
          classType,
          title,
          priority,
          isQuick: priority >= 70,
          params
        });
      }
    }

    nodesMeta.sort((a, b) => b.priority - a.priority || Number(a.id) - Number(b.id));
    const warnings = collectWorkflowWarnings(prompt, objectInfo);
    return { format: 'api', prompt, nodesMeta, pipelineStages: [], warnings };
  }

  if (!isUiGraphFormat(rawJson)) {
    throw new Error('无法识别的工作流 JSON 格式（既不是 ComfyUI API 格式，也不是 ComfyUI 节点图格式）');
  }

  const nodes = rawJson.nodes || [];
  const links = rawJson.links || [];
  const nodesById = new Map();
  const linksById = new Map();

  for (const n of nodes) nodesById.set(n.id, n);
  for (const l of links) {
    if (Array.isArray(l) && l.length >= 5) {
      linksById.set(l[0], l);
    }
  }

  const pipelineStages = buildPipelineStages(nodes, linksById, nodesById, objectInfo);
  const prompt = {};
  const nodesMeta = [];

  for (const node of nodes) {
    const isExplicitlyEnabled = enabledNodeIds && enabledNodeIds.has(String(node.id));
    if ((node.mode === 2 || node.mode === 4) && !isExplicitlyEnabled) continue;
    if (NON_EXEC_NODE_TYPES.has(node.type)) continue;

    const nodeDef = objectInfo[node.type] || null;
    const nodeInputs = {};
    const editableParams = [];
    const title = node.title || node.type;

    const inputList = Array.isArray(node.inputs) ? node.inputs : [];
    const widgetInputDefs = [];
    const linkedInputNames = new Set();

    // 1. Resolve all connected links first (passing enabledNodeIds!)
    for (const inp of inputList) {
      if (inp.link != null) {
        const resolved = resolveUpstreamLink(inp.link, linksById, nodesById, new Set(), enabledNodeIds);
        if (resolved) {
          nodeInputs[inp.name] = resolved;
          linkedInputNames.add(inp.name);
        }
      }
      if (inp.widget && inp.widget.name) {
        widgetInputDefs.push(inp);
      }
    }

    // 2. Special handling for Power Lora Loader (rgthree)
    if (node.type === 'Power Lora Loader (rgthree)') {
      const loraEntries = extractPowerLorasFromUiNode(node);
      loraEntries.forEach((entry, idx) => {
        nodeInputs[`lora_${idx + 1}`] = entry;
      });
      editableParams.push({
        name: '__power_loras',
        label: 'Power LoRA 列表',
        type: 'POWER_LORAS',
        value: loraEntries,
        availableLoras: getAvailableLoras(objectInfo)
      });
    } else {
      // 3. Standard widget mapping
      const namedWidgets =
        node.widgets_values_named && typeof node.widgets_values_named === 'object' && !Array.isArray(node.widgets_values_named)
          ? node.widgets_values_named
          : null;

      if (namedWidgets) {
        const validInputNames = new Set(inputList.map((i) => i.name));
        const objectInfoInputNames = new Set([
          ...Object.keys((nodeDef && nodeDef.input && nodeDef.input.required) || {}),
          ...Object.keys((nodeDef && nodeDef.input && nodeDef.input.optional) || {})
        ]);

        for (const [k, rawV] of Object.entries(namedWidgets)) {
          if (k === 'control_after_generate') continue;
          if (k.startsWith('__lm_autocomplete_meta_') || k === 'k2ed-sum') continue;
          if (linkedInputNames.has(k)) continue;
          const isDottedDynamic =
            k.includes('.') &&
            objectInfoInputNames.has(k.split('.')[0]);
          const allowed =
            validInputNames.has(k) ||
            objectInfoInputNames.has(k) ||
            isDottedDynamic ||
            (!nodeDef && !k.startsWith('__'));
          if (!allowed) continue;

          // Hide raw <lora:...> text box on Lora Loader (LoraManager) since mobile has the rich visual card editor!
          if (node.type === 'Lora Loader (LoraManager)' && k === 'text') {
            nodeInputs[k] = rawV;
            continue;
          }

          const spec = getInputDefFromObjectInfo(nodeDef, k);
          const v = coerceValueForSpec(rawV, spec);
          nodeInputs[k] = v;
          const inpObj = inputList.find((i) => i.name === k) || null;
          // Skip dotted dynamic sub-keys inside mobile UI cards if parent combo handles it simply, except keep in prompt JSON
          if (!isDottedDynamic) {
            editableParams.push(buildInputMeta(node.type, title, k, v, inpObj, nodeDef, objectInfo));
          }
        }

        for (const inp of widgetInputDefs) {
          if (linkedInputNames.has(inp.name) || Object.prototype.hasOwnProperty.call(nodeInputs, inp.name)) {
            continue;
          }
          const def = getInputDefFromObjectInfo(nodeDef, inp.name);
          if (Array.isArray(def) && def[1] && Object.prototype.hasOwnProperty.call(def[1], 'default')) {
            nodeInputs[inp.name] = def[1].default;
            editableParams.push(buildInputMeta(node.type, title, inp.name, def[1].default, inp, nodeDef, objectInfo));
          }
        }
      } else if (Array.isArray(node.widgets_values)) {
        const orderedNames =
          widgetInputDefs.length > 0
            ? widgetInputDefs.map((w) => w.name)
            : getOrderedWidgetNamesFromObjectInfo(nodeDef);

        let valIdx = 0;
        for (const fieldName of orderedNames) {
          if (valIdx >= node.widgets_values.length) break;
          const rawVal = node.widgets_values[valIdx++];

          if (!linkedInputNames.has(fieldName)) {
            const spec = getInputDefFromObjectInfo(nodeDef, fieldName);
            const val = coerceValueForSpec(rawVal, spec);
            nodeInputs[fieldName] = val;
            const inpObj = inputList.find((i) => i.name === fieldName) || null;
            editableParams.push(buildInputMeta(node.type, title, fieldName, val, inpObj, nodeDef, objectInfo));
          }

          const lower = fieldName.toLowerCase();
          if (
            (lower === 'seed' || lower === 'noise_seed' || lower === 'value' || lower.includes('种子')) &&
            valIdx < node.widgets_values.length &&
            typeof node.widgets_values[valIdx] === 'string' &&
            CONTROL_AFTER_GENERATE_VALUES.has(node.widgets_values[valIdx])
          ) {
            valIdx++;
          }
        }
      }
    }

    prompt[String(node.id)] = {
      inputs: nodeInputs,
      class_type: node.type,
      _meta: { title }
    };

    if (editableParams.length > 0) {
      const priority = computeNodePriority(node.type, title, editableParams);
      nodesMeta.push({
        id: String(node.id),
        classType: node.type,
        title,
        priority,
        isQuick: priority >= 70,
        params: editableParams
      });
    }
  }

  nodesMeta.sort((a, b) => b.priority - a.priority || Number(a.id) - Number(b.id));
  const warnings = collectWorkflowWarnings(prompt, objectInfo);
  return { format: 'ui', prompt, nodesMeta, pipelineStages, warnings };
}

function expandComfyDatePlaceholders(str) {
  if (typeof str !== 'string' || !str.includes('%')) return str;
  const now = new Date();
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  const yyyy = String(now.getFullYear());
  const yy = yyyy.slice(-2);
  const MM = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const HH = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());

  let out = str.replace(/%date:([^%]+)%/gi, (_, fmt) => {
    return fmt
      .replace(/yyyy/g, yyyy)
      .replace(/yy/g, yy)
      .replace(/MM/g, MM)
      .replace(/dd/g, dd)
      .replace(/HH/g, HH)
      .replace(/hh/g, HH)
      .replace(/mm/g, mm)
      .replace(/ss/g, ss);
  });

  out = out
    .replace(/%year%/gi, yyyy)
    .replace(/%month%/gi, MM)
    .replace(/%day%/gi, dd)
    .replace(/%hour%/gi, HH)
    .replace(/%minute%/gi, mm)
    .replace(/%second%/gi, ss);

  // Strip any leftover illegal Windows filename characters (keep path separators / and \)
  out = out.replace(/[:*?"<>|]/g, '-');
  return out;
}

function lookupLoraMetaEntry(nameOrFile, loraMetaMap) {
  if (!nameOrFile || !loraMetaMap) return null;
  const raw = String(nameOrFile).trim();
  const relWin = raw.replace(/\//g, '\\').replace(/^\\+/, '');
  const relPosix = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  const extRe = /\.(safetensors|ckpt|pt|pth)$/i;
  const relWinNoExt = relWin.replace(extRe, '');
  const relPosixNoExt = relPosix.replace(extRe, '');
  const fname = relPosix.split('/').pop();
  const base = fname.replace(extRe, '');
  return (
    loraMetaMap[raw] ||
    loraMetaMap[relWin] ||
    loraMetaMap[relPosix] ||
    loraMetaMap[relWinNoExt] ||
    loraMetaMap[relPosixNoExt] ||
    loraMetaMap[fname] ||
    loraMetaMap[`${base}.safetensors`] ||
    loraMetaMap[base] ||
    null
  );
}

/**
 * Collect active trigger words from enabled LoRAs across Power Lora Loader / LoraManager nodes.
 */
function collectActiveLoraTriggers(prompt, loraMetaMap = {}) {
  if (!prompt || !loraMetaMap || Object.keys(loraMetaMap).length === 0) return [];
  const triggers = [];
  const seen = new Set();
  const add = (t) => {
    const s = String(t || '').trim();
    if (!s) return;
    const k = s.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      triggers.push(s);
    }
  };

  // Check which Lora Loader (LoraManager) nodes ALREADY wire their trigger_words output (slot 2) downstream!
  const wiredLmIds = new Set();
  for (const [, n] of Object.entries(prompt)) {
    if (!n || !n.inputs) continue;
    for (const v of Object.values(n.inputs)) {
      if (Array.isArray(v) && v.length === 2 && v[1] === 2 && prompt[v[0]]?.class_type === 'Lora Loader (LoraManager)') {
        wiredLmIds.add(v[0]);
      }
    }
  }

  for (const [nodeId, node] of Object.entries(prompt)) {
    if (!node || !node.inputs) continue;
    if (node.class_type === 'Power Lora Loader (rgthree)') {
      for (const [k, v] of Object.entries(node.inputs)) {
        if (!k.toLowerCase().startsWith('lora_') || !v || typeof v !== 'object' || !v.on || !v.lora) continue;
        const entry = lookupLoraMetaEntry(v.lora, loraMetaMap);
        if (entry && Array.isArray(entry.triggers)) entry.triggers.forEach(add);
      }
    } else if (node.class_type === 'Lora Loader (LoraManager)') {
      if (wiredLmIds.has(nodeId)) continue; // LoRA Manager natively emits trigger_words on slot 2!
      const lmList = Array.isArray(node.inputs.loras) ? node.inputs.loras : (node.inputs.loras?.__value__ || []);
      for (const l of lmList) {
        if (!l || l.active === false || !l.name) continue;
        const entry = lookupLoraMetaEntry(l.name, loraMetaMap);
        if (entry && Array.isArray(entry.triggers)) entry.triggers.forEach(add);
      }
    }
  }
  return triggers;
}

function injectTriggersIntoPrompt(prompt, triggers) {
  if (!triggers || triggers.length === 0) return [];
  // Build full existing prompt text to avoid duplicate trigger insertion
  let existingText = '';
  for (const [, node] of Object.entries(prompt)) {
    if (!node || !node.inputs) continue;
    if (node.class_type === 'CLIPTextEncode' && typeof node.inputs.text === 'string') existingText += ' ' + node.inputs.text;
    if (node.class_type === 'StringConcatenate') {
      if (typeof node.inputs.string_a === 'string') existingText += ' ' + node.inputs.string_a;
      if (typeof node.inputs.string_b === 'string') existingText += ' ' + node.inputs.string_b;
    }
    if (node.class_type === 'PrimitiveStringMultiline' && typeof node.inputs.value === 'string') existingText += ' ' + node.inputs.value;
    if (node.class_type === 'K2EditorialBuilder' && typeof node.inputs['覆盖提示词'] === 'string') existingText += ' ' + node.inputs['覆盖提示词'];
  }
  const lowerExisting = existingText.toLowerCase();
  const missing = triggers.filter((t) => !lowerExisting.includes(t.toLowerCase()));
  if (missing.length === 0) return [];

  const prefix = missing.join(', ');

  // Strategy 0: Dedicated "LoRA 触发词" text node (e.g. #302 PrimitiveStringMultiline in PowerLora版)
  for (const [, node] of Object.entries(prompt)) {
    if (!node || !node.inputs) continue;
    const title = String(node._meta?.title || '').toLowerCase();
    if (title.includes('触发词') && node.class_type === 'PrimitiveStringMultiline' && typeof node.inputs.value === 'string' && !isLinkValue(node.inputs.value)) {
      const cur = node.inputs.value.trim();
      node.inputs.value = cur ? `${cur}, ${prefix}` : prefix;
      return missing;
    }
  }

  // Strategy 1: StringConcatenate prefix node that feeds CLIPTextEncode (e.g. #204 / #1135)
  const clipNodes = Object.entries(prompt).filter(([, n]) => n?.class_type === 'CLIPTextEncode');
  for (const [, clipNode] of clipNodes) {
    const textLink = clipNode.inputs?.text;
    if (isLinkValue(textLink)) {
      const upstream = prompt[textLink[0]];
      if (upstream && upstream.class_type === 'StringConcatenate' && typeof upstream.inputs?.string_a === 'string' && !isLinkValue(upstream.inputs.string_a)) {
        const cur = upstream.inputs.string_a.trim();
        upstream.inputs.string_a = cur ? `${prefix}, ${cur}` : prefix;
        return missing;
      }
      // One hop deeper (e.g. #1135 -> #1290)
      if (upstream && upstream.class_type === 'StringConcatenate' && isLinkValue(upstream.inputs?.string_b)) {
        const up2 = prompt[upstream.inputs.string_b[0]];
        if (up2 && up2.class_type === 'StringConcatenate' && typeof up2.inputs?.string_a === 'string' && !isLinkValue(up2.inputs.string_a)) {
          const cur = up2.inputs.string_a.trim();
          up2.inputs.string_a = cur ? `${prefix}, ${cur}` : prefix;
          return missing;
        }
      }
    }
  }

  // Strategy 2: Direct literal positive CLIPTextEncode (e.g. img2img / inpaint)
  for (const [, clipNode] of clipNodes) {
    if (typeof clipNode.inputs?.text === 'string' && !isLinkValue(clipNode.inputs.text)) {
      const cur = clipNode.inputs.text.trim();
      clipNode.inputs.text = cur ? `${prefix}, ${cur}` : prefix;
      return missing;
    }
  }

  return [];
}

/**
 * Apply user-edited overrides ({ [nodeId]: { [paramName]: value } })
 * and safely randomize seeds within each node's declared [min, max]!
 */
function applyOverridesToPrompt(basePrompt, overrides = {}, options = {}) {
  const prompt = JSON.parse(JSON.stringify(basePrompt));
  const { randomizeSeeds = false, objectInfo = {}, autoInjectTriggers = false, loraMetaMap = {}, overrideCreateVideoFps = null } = options;

  for (const [nodeId, fields] of Object.entries(overrides || {})) {
    const node = prompt[nodeId];
    if (!node || !fields || typeof fields !== 'object') continue;
    const nodeDef = objectInfo[node.class_type] || null;

    // Special Power Lora Loader override
    if (node.class_type === 'Power Lora Loader (rgthree)' && Array.isArray(fields.__power_loras)) {
      // Remove existing lora_* entries while preserving model/clip links
      for (const existingKey of Object.keys(node.inputs)) {
        if (existingKey.toLowerCase().startsWith('lora_')) {
          delete node.inputs[existingKey];
        }
      }
      fields.__power_loras.forEach((entry, idx) => {
        if (entry && typeof entry.lora === 'string' && entry.lora.trim()) {
          const item = {
            on: Boolean(entry.on),
            lora: entry.lora.trim(),
            strength: Number(entry.strength ?? 1)
          };
          if (entry.strengthTwo !== undefined && entry.strengthTwo !== null && entry.strengthTwo !== '') {
            item.strengthTwo = Number(entry.strengthTwo);
          }
          node.inputs[`lora_${idx + 1}`] = item;
        }
      });
      continue;
    }

    for (const [k, v] of Object.entries(fields)) {
      if (k === '__power_loras') continue;
      const existing = node.inputs[k];
      if (isLinkValue(existing)) continue;
      const spec = getInputDefFromObjectInfo(nodeDef, k);
      node.inputs[k] = coerceValueForSpec(v, spec);

      // Keep LoraManager text tag list in sync AND wrap loras as { __value__: [...] } so ComfyUI never mistakes a 2-LoRA array for a [nodeId, slot] link!
      if (node.class_type === 'Lora Loader (LoraManager)' && k === 'loras') {
        const arr = Array.isArray(v) ? v : (v && Array.isArray(v.__value__) ? v.__value__ : []);
        node.inputs.loras = { __value__: arr };
        node.inputs.text = buildLoraManagerText(arr);
      }
    }
  }

  // Always wrap Lora Loader (LoraManager).loras as { __value__: [...] } even when not overridden!
  for (const [, node] of Object.entries(prompt)) {
    if (node && (node.class_type === 'Lora Loader (LoraManager)' || node.class_type === 'Lora Stacker (LoraManager)') && Array.isArray(node.inputs?.loras)) {
      node.inputs.loras = { __value__: node.inputs.loras };
    }
  }

  // Final safety clamp on ALL nodes + optional seed randomization respecting min/max
  // Also auto-sync CreateVideo.fps when FrameInterpolate is active (handles both literal fps and GetVideoComponents link!)
  const activeInterp = Object.values(prompt).find((n) => n && n.class_type === 'FrameInterpolate');
  if (activeInterp) {
    const mult = Math.max(1, Number(activeInterp.inputs?.multiplier) || 2);
    for (const [, node] of Object.entries(prompt)) {
      if (node && node.class_type === 'CreateVideo') {
        if (Number(overrideCreateVideoFps) > 0) {
          node.inputs.fps = Number(overrideCreateVideoFps);
        } else if (typeof node.inputs?.fps === 'number') {
          if (node.inputs.fps <= 30) node.inputs.fps = node.inputs.fps * mult;
        } else {
          // Linked fps (e.g. GetVideoComponents -> CreateVideo) fallback to 24 * mult
          node.inputs.fps = 24 * mult;
        }
      }
    }
  }

  for (const [, node] of Object.entries(prompt)) {
    if (!node || !node.inputs) continue;
    const nodeDef = objectInfo[node.class_type] || null;
    const title = (node._meta && node._meta.title) || '';

    for (const [k, v] of Object.entries(node.inputs)) {
      if (isLinkValue(v)) continue;
      const spec = getInputDefFromObjectInfo(nodeDef, k);

      if (randomizeSeeds && typeof v === 'number' && isSeedField(node.class_type, title, k)) {
        const extra = Array.isArray(spec) && spec[1] && typeof spec[1] === 'object' ? spec[1] : {};
        const min = typeof extra.min === 'number' ? Math.max(0, extra.min) : 0;
        // Default max to uint32 (4294967295) to be universally safe across custom nodes!
        const rawMax = typeof extra.max === 'number' ? extra.max : 4294967295;
        const max = Math.max(min, Math.min(rawMax, 4294967295));
        const span = max - min;
        node.inputs[k] = min + Math.floor(Math.random() * Math.min(span, 4294967294));
      } else if (typeof v === 'string' && (k === 'filename_prefix' || node.class_type === 'SaveImage' || node.class_type === 'SaveVideo' || node.class_type === 'SaveAnimatedWEBP' || node.class_type === 'VHS_VideoCombine')) {
        // ComfyUI frontend expands %date:...% before API submission; do it here so Windows doesn't throw WinError 267
        node.inputs[k] = expandComfyDatePlaceholders(v);
      } else if (spec) {
        node.inputs[k] = coerceValueForSpec(v, spec);
      }
    }
  }

  // Auto-inject trigger words for active LoRAs if enabled
  // AND if a wired Lora Loader (LoraManager) emits triggers on slot 2, deduplicate those tokens out of manual trigger box
  // so mobile can visibly show active triggers in the box without sending duplicates to ComfyUI!
  if (loraMetaMap) {
    const wiredLmTriggers = new Set();
    for (const [, n] of Object.entries(prompt)) {
      if (!n || !n.inputs) continue;
      for (const v of Object.values(n.inputs)) {
        if (Array.isArray(v) && v.length === 2 && v[1] === 2 && prompt[v[0]]?.class_type === 'Lora Loader (LoraManager)') {
          const lmNode = prompt[v[0]];
          const lmList = Array.isArray(lmNode.inputs?.loras) ? lmNode.inputs.loras : (lmNode.inputs?.loras?.__value__ || []);
          for (const l of lmList) {
            if (!l || l.active === false || !l.name) continue;
            const entry = lookupLoraMetaEntry(l.name, loraMetaMap);
            if (entry && Array.isArray(entry.triggers)) {
              for (const t of entry.triggers) wiredLmTriggers.add(String(t).trim().toLowerCase());
            }
          }
        }
      }
    }
    if (wiredLmTriggers.size > 0) {
      for (const [, node] of Object.entries(prompt)) {
        if (!node || !node.inputs) continue;
        const title = String(node._meta?.title || '').toLowerCase();
        if (title.includes('触发词') && node.class_type === 'PrimitiveStringMultiline' && typeof node.inputs.value === 'string' && !isLinkValue(node.inputs.value)) {
          const remaining = node.inputs.value
            .split(/[,，]+/)
            .map((s) => s.trim())
            .filter((s) => s && !wiredLmTriggers.has(s.toLowerCase()));
          node.inputs.value = remaining.join(', ');
        }
      }
    }
  }

  if (autoInjectTriggers && loraMetaMap) {
    const activeTriggers = collectActiveLoraTriggers(prompt, loraMetaMap);
    injectTriggersIntoPrompt(prompt, activeTriggers);
  }

  return prompt;
}

/**
 * Safely write mobile overrides (and optional bypassed stage states) back into a ComfyUI UI graph JSON.
 */
function writeOverridesBackToUiGraph(rawJson, overrides = {}, enabledNodeIds = null, objectInfo = {}) {
  const graph = JSON.parse(JSON.stringify(rawJson));
  if (!isUiGraphFormat(graph)) {
    // API prompt format fallback
    return applyOverridesToPrompt(graph, overrides, { randomizeSeeds: false, objectInfo });
  }

  const enabledSet = Array.isArray(enabledNodeIds) ? new Set(enabledNodeIds.map(String)) : null;

  for (const node of graph.nodes || []) {
    const idStr = String(node.id);
    // Toggle mode for pipeline nodes if requested
    if (enabledSet && (node.mode === 4 || enabledSet.has(idStr))) {
      // Only toggle nodes that were part of upscale/second-pass chain
      if (['LatentUpscaleBy', 'LatentUpscale', 'KSamplerAdvanced', 'ImageUpscaleWithModel', 'ImageScaleToMaxDimension', 'ImageScaleBy', 'UltimateSDUpscale', 'UltimateSDUpscaleNoUpscale', 'XB_VRAM_Cleanup', 'XB_UNetBlockSwap', 'FrameInterpolate', 'DenoRTXVFXEasyUpscale', 'DenoRTXVFXVideoFinisher'].includes(node.type)) {
        node.mode = enabledSet.has(idStr) ? 0 : 4;
      }
    }

    const fields = overrides && overrides[idStr];
    if (!fields || typeof fields !== 'object') continue;
    const nodeDef = objectInfo[node.type] || null;

    if (node.type === 'Power Lora Loader (rgthree)' && Array.isArray(fields.__power_loras)) {
      const cleanList = fields.__power_loras
        .filter((x) => x && typeof x.lora === 'string' && x.lora.trim())
        .map((x) => ({
          on: Boolean(x.on),
          lora: x.lora.trim(),
          strength: Number(x.strength ?? 1),
          strengthTwo: x.strengthTwo !== undefined ? Number(x.strengthTwo) : null
        }));
      const named = { divider: {}, PowerLoraLoaderHeaderWidget: { type: 'PowerLoraLoaderHeaderWidget' } };
      cleanList.forEach((item, idx) => { named[`lora_${idx + 1}`] = item; });
      if (node.widgets_values_named) node.widgets_values_named = named;
      node.widgets_values = [{}, { type: 'PowerLoraLoaderHeaderWidget' }, ...cleanList, {}, ''];
      continue;
    }

    const inputList = Array.isArray(node.inputs) ? node.inputs : [];
    const widgetDefs = inputList.filter((i) => i.widget && i.widget.name);
    const orderedNames = widgetDefs.length > 0 ? widgetDefs.map((w) => w.name) : getOrderedWidgetNamesFromObjectInfo(nodeDef);

    for (const [k, rawV] of Object.entries(fields)) {
      if (k === '__power_loras') continue;
      const spec = getInputDefFromObjectInfo(nodeDef, k);
      const val = coerceValueForSpec(rawV, spec);

      if (node.widgets_values_named && typeof node.widgets_values_named === 'object') {
        node.widgets_values_named[k] = val;
      }

      if (Array.isArray(node.widgets_values)) {
        // Compute index accounting for control_after_generate slots
        let idx = 0;
        let matched = false;
        for (const fn of orderedNames) {
          if (idx >= node.widgets_values.length) break;
          if (fn === k) {
            node.widgets_values[idx] = val;
            matched = true;
            break;
          }
          idx++;
          const lower = fn.toLowerCase();
          if (
            (lower === 'seed' || lower === 'noise_seed' || lower === 'value' || lower.includes('种子')) &&
            idx < node.widgets_values.length &&
            typeof node.widgets_values[idx] === 'string' &&
            CONTROL_AFTER_GENERATE_VALUES.has(node.widgets_values[idx])
          ) {
            idx++;
          }
        }
        if (!matched && node.type === 'Lora Loader (LoraManager)' && k === 'loras' && node.widgets_values.length >= 3) {
          node.widgets_values[2] = val;
          node.widgets_values[1] = buildLoraManagerText(val);
        }
      }

      if (node.type === 'Lora Loader (LoraManager)' && k === 'loras' && node.widgets_values_named) {
        node.widgets_values_named.text = buildLoraManagerText(val);
      }
    }
  }
  return graph;
}

function loadOfflineObjectInfo(cachePath) {
  try {
    if (cachePath && fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

module.exports = {
  parseWorkflow,
  applyOverridesToPrompt,
  writeOverridesBackToUiGraph,
  collectActiveLoraTriggers,
  loadOfflineObjectInfo,
  isApiPromptFormat,
  isUiGraphFormat
};
