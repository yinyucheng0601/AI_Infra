// Generated from WSE Atlas by sync-atlas.cjs.
// WSE Business Data & Compilation Engine
// Grounds the DeepSeek V4.1 Atlas UI in real prototype JSON inputs:
// - dsv41-flash.json (model architecture, dimensions, families, operators, steps, tensors, FLOPs)
// - dsv41-die.json & wse-lite-package.json / wse-lite-sites.json (hardware hierarchy & constraints)
// - dsv41-deploy.json (operator core placement & tensor sharding across the 120-core die)
const WseAtlasEngine = (() => {
  const DTYPE_BITS = Object.freeze({ BF16: 16, FP32: 32, FP16: 16, FP8: 8, FP4: 4, I32: 32, I8: 8, U8: 8 });
  const SCALES = Object.freeze([32, 64, 128]);
  const CHIPS_PER_SERVER = 16;
  const HOSTS = Object.freeze({
    '1:1': { name: 'Kunpeng 1:1', cpu: 'Kunpeng', part: 'Hi1660 SV160', memory: '512 GB–1 TB', h2d: '384 GB/s', rate: 0.384, note: '首选配置：每颗芯片独享 1 颗 Kunpeng 与内存通道。' },
    '1:4': { name: 'Kunpeng 1:4', cpu: 'Kunpeng', part: 'Kunpeng', memory: '128 GB', h2d: '256 GB/s', rate: 0.256, note: '备选配置：4 颗芯片共享 1 颗 Kunpeng 内存与 H2D 链路。' },
    '1:8': { name: 'Kunpeng 1:8', cpu: 'Kunpeng', part: 'PC16', memory: '96 GB', h2d: '112 GB/s', rate: 0.112, note: '备选配置：最小主存溢写层级（8 芯片共享 1 CPU）。' }
  });

  const FAMILY_META = Object.freeze({
    'Input': { short: 'Input', role: 'io', color: '#7a869a', badge: 'Embedding' },
    'SWA': { short: 'SWA', role: 'swa', color: '#5ea8e6', badge: '滑动窗口' },
    'SWA-Engram': { short: 'SWA+Eng', role: 'swa', color: '#4dc4b8', badge: '窗口 + Engram' },
    'C2S-Full': { short: 'C2S-Full', role: 'c2', color: '#3187ec', badge: 'r2 · 索引生成' },
    'C2S-Full-Engram': { short: 'C2S+Eng', role: 'c2', color: '#3b9ff5', badge: 'r2 · 索引 + Engram' },
    'C2F': { short: 'C2F', role: 'c2', color: '#6b7de0', badge: 'r2 · 复用' },
    'C1KS': { short: 'C1KS', role: 'c1', color: '#9c7cf0', badge: 'r1 · KV + 索引生成' },
    'C1S': { short: 'C1S', role: 'c1', color: '#b47ef0', badge: 'r1 · 索引重算' },
    'C1F': { short: 'C1F', role: 'c1', color: '#8695e8', badge: 'r1 · 复用' },
    'Output': { short: 'Output', role: 'io', color: '#eab84d', badge: 'LM Head' }
  });

  const COMPUTE_UNITS = Object.freeze([
    {
      id: 'cube', name: 'Cube 矩阵单元', short: 'Cube', role: '矩阵乘累加', colorVar: 'var(--wse-cube)',
      desc: '高吞吐二维脉动矩阵引擎，从 Shared Tile (SharedMatrixLeft/Right) 读取操作数，输出直接落入本 PE 的 Local CUBE_M32 寄存器，供同 PE Vector 融合后处理。',
      specs: [['输入来源', 'Shared Tile (Left / Right)'], ['输出落点', 'PE Local (CUBE_M32 / Acc)'], ['典型算子', 'MatMul / QK / PV / FFN']]
    },
    {
      id: 'vector', name: 'Vector 向量单元', short: 'Vector', role: '128B SIMD', colorVar: 'var(--wse-vector)',
      desc: '每 PE 128B 宽向量引擎，直接读写本 PE 私有 Local TileReg (CellReg M32/M16)，执行归约、归一化、RoPE、Softmax 与在线量化。',
      specs: [['向量宽度', '128B / PE (M32 / M16)'], ['直接访存', 'PE 私有 Local / CellReg'], ['典型算子', 'RMSNorm / RoPE / Softmax / Quant']]
    },
    {
      id: 'scalar', name: 'Scalar 标量控制单元', short: 'Scalar', role: '控制流与调度', colorVar: 'var(--wse-scalar)',
      desc: 'PE 内标量控制处理器，负责循环与分片索引、SRAM 偏移寻址、TLSU (TLOAD/TSTORE) 访存发射、SYNC.CORE 核内同步及向 Cube/Vector 派发指令。',
      specs: [['核心职责', 'Loop / 地址计算 / 指令派发'], ['同步控制', 'SYNC.CORE / Barrier / TLSU'], ['协同关系', '调度 Cube / Vector / DMA']]
    },
    {
      id: 'local-mem', name: 'PE 私有 Local / TileReg', short: 'PE Local', role: 'PE 私有高速层', colorVar: 'var(--wse-local)',
      desc: 'PE 内部私有高速缓冲与 CellReg Tile 寄存器层（M32/M16/N8），支持通过 GMOV 与同核其他 PE 直接搬运，无需回落 Core SRAM。',
      specs: [['归属范围', '单 PE 私有（每核 4 份）'], ['核内直连', 'GMOV 跨 PE Local 搬运'], ['典型载体', 'CellReg (M32 / M16 / CUBE_M32)']]
    },
    {
      id: 'shared-mem', name: 'Shared Tile / ShareTileReg', short: 'Shared', role: '核内共享高速层', colorVar: 'var(--wse-shared)',
      desc: '位于 Core SRAM 与 PE Local 之间的核内共享高速层，存放 TLOAD 载入的 SharedMatrixLeft/Right 及共享 Tile，供 4 PE 共享读取。',
      specs: [['归属范围', 'Core 内 4 PE 共享'], ['载入方式', 'TLOAD (Core SRAM → Shared)'], ['典型载体', 'SharedMatrixLeft / Right / ND']]
    },
    {
      id: 'core-sram', name: 'Core 共享 SRAM (GM)', short: 'Core SRAM', role: '核级片上主存 (142 MB)', colorVar: 'var(--wse-sram)',
      desc: '3D 堆叠在 Logic Die 之上的物理 Core 大容量片上 SRAM（约 142 MB/Core），本地读带宽 ≈1.4 TB/s，NoC 跨核 ≈245 GB/s，通过 TLOAD/TSTORE 访存。',
      specs: [['参考容量', '142 MB / Core (4 SRAM Dies)'], ['本地读带宽', '≈ 1.4 TB/s'], ['跨核 / Bailu', 'NoC ≈245 GB/s · Bailu ≈18 GB/s']]
    }
  ]);

  function decimalGB(bytes) {
    try {
      const b = BigInt(bytes);
      const whole = b / 1000000000n;
      const fraction = String(b % 1000000000n).padStart(9, '0').replace(/0+$/, '');
      return whole + (fraction ? '.' + fraction : '') + ' GB';
    } catch {
      return String(bytes);
    }
  }

  function formatBytes(bytes) {
    if (bytes == null) return 'Unsized';
    if (bytes >= 1024 ** 3) return (bytes / 1024 ** 3).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' GiB';
    if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' MiB';
    if (bytes >= 1024) return (bytes / 1024).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' KiB';
    return bytes.toLocaleString('en-US') + ' B';
  }

  function formatFlops(flops) {
    if (!flops) return '0 FLOPs';
    if (flops >= 1e12) return (flops / 1e12).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' TFLOPs';
    if (flops >= 1e9) return (flops / 1e9).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' GFLOPs';
    if (flops >= 1e6) return (flops / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' MFLOPs';
    return Math.round(flops).toLocaleString('en-US') + ' FLOPs';
  }

  function productOf(dimensions, parts, label) {
    if (!Array.isArray(parts) || !parts.length) throw new Error(`${label} is missing computation factors.`);
    return parts.reduce((product, part) => {
      const value = typeof part === 'number' ? part : dimensions[part];
      if (typeof part === 'string' && !Object.hasOwn(dimensions, part)) throw new Error(`${label} refers to unknown dimension ${part}.`);
      if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${label} has a computation factor that does not resolve.`);
      return product * value;
    }, 1);
  }

  function flopsOf(dimensions, step) {
    const compute = step.compute;
    if (!compute) return null;
    if (compute.kind !== 'gemm') throw new Error(`${step.name} uses unknown computation kind ${compute.kind}.`);
    const copies = compute.copies ?? 1;
    if (!Number.isSafeInteger(copies) || copies < 1) throw new Error(`${step.name} has an invalid repeat count.`);
    const width = productOf(dimensions, compute.n, step.name) + (compute.nSum ? productOf(dimensions, compute.nSum, step.name) : 0);
    return 2 * copies * productOf(dimensions, compute.m, step.name) * productOf(dimensions, compute.k, step.name) * width;
  }

  function byteCount(tensor) {
    if (!tensor?.resolved?.length) return null;
    const bits = DTYPE_BITS[tensor.dtype];
    if (!bits) return null;
    return Math.ceil(tensor.resolved.reduce((product, value) => product * value, 1) * bits / 8);
  }

  function shapeText(tensor) {
    if (!tensor?.shape) return 'Unsized';
    const symbolic = tensor.shape.map(part => String(part)).join(' × ');
    const resolved = tensor.resolved.map(value => value.toLocaleString('en-US')).join(' × ');
    return symbolic === tensor.resolved.join(' × ') ? resolved : `${symbolic} = ${resolved}`;
  }

  function compileModel(doc) {
    const model = doc?.model;
    if (!model || !Array.isArray(doc.layers) || !doc.tensors || !doc.operators || !doc.families) {
      throw new Error('模型 JSON 缺少必需字段：model, tensors, operators, families, layers。');
    }
    const dimensions = model.dimensions || {};
    for (const [key, value] of Object.entries(dimensions)) {
      if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key) || !Number.isSafeInteger(value) || value < 1 || value > 16777216) {
        throw new Error(`维度 ${model.dimensionLabels?.[key] || key} 必须是 1 到 16,777,216 之间的整数。`);
      }
    }
    const sources = new Set([...(model.inputs || []), ...(model.parameters || [])]);
    const writers = new Map();
    const reads = [];
    const seenLayers = new Set();
    const compiledLayers = [];

    const resolveShape = (label, shape) => {
      if (shape == null) return null;
      if (!Array.isArray(shape)) throw new Error(`Tensor ${label} has no shape list.`);
      return shape.map(part => {
        if (typeof part === 'number') {
          if (!Number.isSafeInteger(part) || part < 1) throw new Error(`Tensor ${label} has invalid shape entry.`);
          return part;
        }
        if (typeof part !== 'string' || !Object.hasOwn(dimensions, part)) {
          throw new Error(`Tensor ${label} refers to unknown dimension ${part}.`);
        }
        return dimensions[part];
      });
    };

    doc.layers.forEach((layer, layerIndex) => {
      if (!layer?.id || seenLayers.has(layer.id)) throw new Error('每一层必须具有唯一的 id。');
      seenLayers.add(layer.id);
      const family = doc.families[layer.family];
      if (!family) throw new Error(`${layer.label || layer.id} 使用了未知 family ${layer.family}。`);
      const producedHere = new Set();
      const compiledOps = [];
      let layerFlops = 0;

      family.operators.forEach((opId, opIndex) => {
        const operator = doc.operators[opId];
        if (!operator) throw new Error(`Family ${layer.family} 使用了未知算子 ${opId}。`);
        const bindings = layer.bindings || {};
        const locate = (port) => {
          if (producedHere.has(port)) return (model.outputs || []).includes(port) ? port : `${layer.id}.${port}`;
          if (Object.hasOwn(bindings, port)) return bindings[port];
          if ((model.inputs || []).includes(port) || (model.parameters || []).includes(port)) return port;
          const spec = doc.tensors[port];
          if (!spec) throw new Error(`未知张量 ${port}。`);
          if (spec.kind === 'parameter') return `${layer.id}.${opId}.${port}`;
          if (spec.supplied) return `${layer.id}.${port}`;
          throw new Error(`${layer.label || layer.id} ${operator.name} 读取了未生成的张量 ${spec.label} (${port})。`);
        };
        const inputs = operator.inputs.map(port => {
          const id = locate(port);
          const spec = doc.tensors[port];
          const bound = !producedHere.has(port) && Object.hasOwn(bindings, port);
          if (!bound && (spec.kind === 'parameter' || spec.supplied)) sources.add(id);
          const tensor = { port, id, label: spec.label, shape: spec.shape || null, resolved: resolveShape(spec.label, spec.shape), dtype: spec.dtype, kind: spec.kind };
          reads.push({ ...tensor, layerIndex, layerId: layer.id, layerLabel: layer.label || layer.id, opIndex, opId, opName: operator.name });
          return tensor;
        });
        const outputs = operator.outputs.map(port => {
          const spec = doc.tensors[port];
          const id = (model.outputs || []).includes(port) ? port : `${layer.id}.${port}`;
          if (writers.has(id)) throw new Error(`${id} 被重复写入。`);
          const tensor = { port, id, label: spec.label, shape: spec.shape || null, resolved: resolveShape(spec.label, spec.shape), dtype: spec.dtype, kind: spec.kind };
          writers.set(id, { layerIndex, layerId: layer.id, layerLabel: layer.label || layer.id, opIndex, opId, opName: operator.name, tensor });
          producedHere.add(port);
          return tensor;
        });
        const available = new Set(operator.inputs);
        const stepWrites = new Set();
        let opFlops = 0;
        const steps = (operator.steps || []).map(item => {
          for (const name of item.inputs || []) {
            if (!available.has(name)) throw new Error(`${operator.name} step ${item.name} 读取了未就绪的 ${name}。`);
          }
          for (const name of item.outputs || []) {
            if (stepWrites.has(name)) throw new Error(`${operator.name} 重复写入 ${name}。`);
            stepWrites.add(name);
            available.add(name);
          }
          const bind = (name) => {
            const spec = doc.tensors[name];
            const boundary = [...inputs, ...outputs].find(entry => entry.port === name);
            const id = boundary ? boundary.id : `${layer.id}.${opId}.${name}`;
            return { port: name, id, label: spec.label, shape: spec.shape || null, resolved: resolveShape(spec.label, spec.shape), dtype: spec.dtype, kind: spec.kind };
          };
          const flops = flopsOf(dimensions, item);
          if (flops) opFlops += flops;
          return { name: item.name, inputs: (item.inputs || []).map(bind), outputs: (item.outputs || []).map(bind), compute: item.compute || null, flops };
        });
        layerFlops += opFlops;
        compiledOps.push({ id: opId, name: operator.name, summary: operator.summary || '', index: opIndex, inputs, outputs, steps, flops: opFlops });
      });

      compiledLayers.push({
        id: layer.id,
        label: layer.label || layer.id,
        family: layer.family,
        familyTitle: family.title,
        index: layerIndex,
        operators: compiledOps,
        flops: layerFlops
      });
    });

    for (const read of reads) {
      const writer = writers.get(read.id);
      if (!writer && !sources.has(read.id)) throw new Error(`张量 ${read.id} 没有写入方。`);
      if (writer && (writer.layerIndex > read.layerIndex || (writer.layerIndex === read.layerIndex && writer.opIndex >= read.opIndex))) {
        throw new Error(`${read.layerLabel} ${read.opName} 读取了尚未生成的 ${read.id}。`);
      }
    }

    const totalFlops = compiledLayers.reduce((s, l) => s + l.flops, 0);
    return { layers: compiledLayers, writers, reads, sources, totalFlops };
  }

  function modelSignature(model) {
    return JSON.stringify({
      dimensions: model.model.dimensions,
      layers: model.layers.map(layer => ({
        id: layer.id,
        family: layer.family,
        bindings: Object.fromEntries(Object.entries(layer.bindings || {}).sort(([a], [b]) => a.localeCompare(b)))
      }))
    });
  }

  function crossLayerDependencies(graph, layerId) {
    const incoming = [];
    const outgoing = [];
    const seenIn = new Set();
    const seenOut = new Set();

    for (const read of graph.reads) {
      const writer = graph.writers.get(read.id);
      if (!writer || writer.layerId === read.layerId) continue;
      if (read.layerId === layerId) {
        const key = `${writer.layerId}|${read.id}`;
        if (!seenIn.has(key)) {
          seenIn.add(key);
          incoming.push({ fromLayerId: writer.layerId, fromIndex: writer.layerIndex, fromOp: writer.opName, tensorId: read.id, label: read.label, port: read.port });
        }
      } else if (writer.layerId === layerId) {
        const key = `${read.layerId}|${read.id}`;
        if (!seenOut.has(key)) {
          seenOut.add(key);
          outgoing.push({ toLayerId: read.layerId, toIndex: read.layerIndex, toOp: read.opName, tensorId: read.id, label: read.label, port: read.port });
        }
      }
    }
    return { incoming, outgoing };
  }

  function layerOpEdges(layer) {
    const writer = new Map();
    layer.operators.forEach(op => op.outputs.forEach(o => writer.set(o.id, op)));
    const edges = [];
    const seen = new Map();
    layer.operators.forEach(op => {
      op.inputs.forEach(inp => {
        const from = writer.get(inp.id);
        if (!from || from === op) return;
        const key = `${from.id}->${op.id}`;
        if (!seen.has(key)) {
          const e = { from: from.id, to: op.id, labels: [inp.label], tensors: [inp.id] };
          seen.set(key, e);
          edges.push(e);
        } else {
          const e = seen.get(key);
          if (!e.labels.includes(inp.label)) e.labels.push(inp.label);
          if (!e.tensors.includes(inp.id)) e.tensors.push(inp.id);
        }
      });
    });
    return edges;
  }

  function scopeTensors(graph, layer, operator) {
    const layers = layer ? [layer] : graph.layers;
    const ops = operator ? [operator] : layers.flatMap(l => l.operators);
    const map = new Map();
    const touch = (tensor, role) => {
      if (!tensor?.id) return;
      if (!map.has(tensor.id)) map.set(tensor.id, { tensor, read: false, write: false });
      map.get(tensor.id)[role] = true;
    };
    for (const op of ops) {
      op.inputs.forEach(t => touch(t, 'read'));
      op.outputs.forEach(t => touch(t, 'write'));
      op.steps.forEach(st => {
        st.inputs.forEach(t => touch(t, 'read'));
        st.outputs.forEach(t => touch(t, 'write'));
      });
    }
    return [...map.values()];
  }

  function placementOf(deploy, layerId, opId) {
    return deploy?.operators?.[`${layerId}.${opId}`] || [];
  }

  function layerCores(deploy, layer) {
    const set = new Set();
    if (!deploy || !layer) return [];
    for (const op of layer.operators) {
      for (const c of placementOf(deploy, layer.id, op.id)) set.add(c);
    }
    return [...set];
  }

  function corePhrase(cores) {
    if (!cores?.length) return '0 核';
    const nums = cores.map(id => Number(String(id).replace(/^c/, ''))).filter(n => !Number.isNaN(n)).sort((a, b) => a - b);
    const contiguous = nums.length > 1 && nums.every((v, i) => i === 0 || v === nums[i - 1] + 1);
    if (nums.length === 1) return `c${nums[0]}`;
    if (contiguous) return `c${nums[0]}–c${nums[nums.length - 1]} (${cores.length} 核)`;
    return `${cores.length} 核`;
  }

  function sliceInfo(doc, deploy, tensorId) {
    const entry = deploy?.tensors?.[tensorId];
    if (!entry) return { summary: '该张量未包含在部署映射中', cores: [], lines: [], split: [] };
    if (!entry.split?.length) {
      return { summary: `${corePhrase(entry.cores)} 持有完整张量（未切分）`, cores: entry.cores, lines: [], split: [] };
    }
    const axis = entry.split[0];
    const size = doc?.model?.dimensions?.[axis];
    if (entry.extents) {
      let cursor = 0;
      const lines = entry.cores.map((core, i) => {
        const w = entry.extents[i];
        const range = `${axis} [${cursor.toLocaleString('en-US')}, ${(cursor + w).toLocaleString('en-US')})`;
        cursor += w;
        return { core, range };
      });
      const widths = [...new Set(entry.extents)].map(w => w.toLocaleString('en-US')).join(' / ');
      return { summary: `沿 ${axis} 维切分为 ${entry.cores.length} 片（每片宽 ${widths}）`, cores: entry.cores, lines, split: entry.split };
    }
    if (!Number.isSafeInteger(size) || size % entry.cores.length !== 0) {
      return { summary: `${axis}=${size} 无法均分到 ${entry.cores.length} 核`, cores: entry.cores, lines: [], split: entry.split };
    }
    const extent = size / entry.cores.length;
    const lines = entry.cores.map((core, i) => ({
      core,
      range: `${axis} [${(i * extent).toLocaleString('en-US')}, ${((i + 1) * extent).toLocaleString('en-US')})`
    }));
    return { summary: `沿 ${axis} 维均分为 ${entry.cores.length} 片，每片 ${extent.toLocaleString('en-US')}`, cores: entry.cores, lines, split: entry.split };
  }

  function validateHardware(hw) {
    if (!hw || !Array.isArray(hw.packages) || !hw.packages.length) throw new Error('硬件 JSON 缺少 packages 定义。');
    for (const pkg of hw.packages) {
      for (const reticle of pkg.reticles || []) {
        const total = reticle.rows * reticle.columns;
        const physical = reticle.physical ?? total;
        const enabled = reticle.enabled ?? physical;
        if (enabled > physical || physical > total) throw new Error(`${reticle.id}: 需满足 enabled ≤ physical ≤ rows×columns。`);
      }
    }
  }

  function hwTotals(pkg) {
    let enabled = 0, physical = 0;
    for (const r of pkg.reticles || []) {
      const total = r.rows * r.columns;
      const p = r.physical ?? total;
      const e = r.enabled ?? p;
      physical += p;
      enabled += e;
    }
    return {
      enabled,
      physical,
      l1: pkg.l1BytesPerCore ? decimalGB(BigInt(enabled) * BigInt(pkg.l1BytesPerCore)) : '—'
    };
  }

  function bailuRegion(hw, pkg) {
    if (!hw || !pkg?.bailu) return null;
    return (hw.memory || []).find(m => m.id === pkg.bailu.region) || null;
  }

  function bailuOption(pkg, region) {
    if (!pkg?.bailu || !region) return null;
    return (pkg.bailu.options || []).find(o => o.capacityB === region.capacityB) || null;
  }

  function sourceLinks(doc, kind, familyId, opId) {
    let list = [];
    if (kind === 'model') list = doc?.model?.sources || [];
    else if (kind === 'layer') list = doc?.families?.[familyId]?.sources || [];
    else list = doc?.families?.[familyId]?.operatorSources?.[opId] || doc?.operators?.[opId]?.sources || [];
    const repo = doc?.repository || {};
    return list.map(item => {
      const path = String(item.path || '').replace(/^\/+/, '');
      const isTree = !path.split('/').pop().includes('.');
      const href = repo.url && repo.revision ? `${String(repo.url).replace(/\/$/, '')}/${isTree ? 'tree' : 'blob'}/${repo.revision}/${path}` : '';
      return { label: item.label, path, href };
    });
  }

  return {
    SCALES,
    CHIPS_PER_SERVER,
    HOSTS,
    FAMILY_META,
    COMPUTE_UNITS,
    decimalGB,
    formatBytes,
    formatFlops,
    byteCount,
    shapeText,
    compileModel,
    modelSignature,
    crossLayerDependencies,
    layerOpEdges,
    scopeTensors,
    placementOf,
    layerCores,
    corePhrase,
    sliceInfo,
    validateHardware,
    hwTotals,
    bailuRegion,
    bailuOption,
    sourceLinks
  };
})();
window.WseAtlasEngine = WseAtlasEngine;

const atlasHardware = (makeInteractive,isoTextTransform) => {
  const NS = 'http://www.w3.org/2000/svg';
  const COS30 = Math.sqrt(3) / 2;
  const PES_PER_CORE = 4;

  const isLight = () => document.documentElement.dataset.theme === 'light';

  function shade(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
    const b = Math.min(255, Math.round((n & 255) * factor));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function palette() {
    const light = isLight();
    return {
      light,
      bg: light ? '#f6f6f6' : '#111111',
      panel: light ? '#ffffff' : '#1c1c1c',
      surface: light ? '#e6e6e6' : '#292929',
      plane: light ? '#efefef' : '#131313',
      selectedPlane: light ? '#dedede' : '#1b1b1b',
      op: light ? '#d5d5d5' : '#494949',
      ink: light ? '#252525' : '#eeeeee',
      muted: light ? '#626262' : '#aaaaaa',
      line: light ? '#999999' : '#555555',
      die: light ? '#d8dce0' : '#23262b',
      reticle: light ? '#c7cdd4' : '#31363e',
      reticleStroke: light ? '#8d96a0' : '#58606d',
      core: light ? '#b6bec7' : '#424954',
      coreAlt: light ? '#aab3bd' : '#4b5360',
      gated: light ? '#d5d9de' : '#282d34',
      sram: light ? '#2875d1' : '#2a6ec0',
      sharedMem: light ? '#4c5ec2' : '#6373cf',
      localMem: light ? '#3684c8' : '#539ad6',
      pe: light ? '#cfd5dc' : '#3d4450',
      wire: light ? '#555555' : '#dddddd',
      bus: light ? '#7a8490' : '#8590a0',
      cube: light ? '#2c9ec4' : '#7ad7f0',
      vector: light ? '#5ca62d' : '#9ee05a',
      scalar: light ? '#d4941a' : '#eab84d',
      compute: '#3187ec',
      data: light ? '#2b9c6c' : '#45b885',
      bailu: light ? '#d4941a' : '#e0a23a',
      host: light ? '#7f8a99' : '#8a97ab',
      focus: '#ffd866'
    };
  }

  function svgEl(tag, attrs = {}, inner = '') {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (inner) node.innerHTML = inner;
    return node;
  }

  function esc(str) {
    return String(str ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }


  function ptsStr(P, vertices) {
    return vertices.map(v => P(v[0], v[1], v[2]).map(n => n.toFixed(4)).join(',')).join(' ');
  }


  function blockMarkup(P, mode, x, y, z, w, d, h, color, opts = {}) {
    const stroke = opts.stroke || 'none';
    const sw = opts.strokeWidth || 0.8;
    const op = opts.opacity != null ? ` fill-opacity="${opts.opacity}"` : '';
    if (mode === 'top') {
      return `<polygon points="${ptsStr(P, [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${shade(color, 0.96)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    }
    const faces = opts.faces;
    const topOp = opts.topOpacity == null ? op : ` fill-opacity="${opts.topOpacity}"`;
    const leftFace = `<polygon points="${ptsStr(P, [[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${faces?.left ?? shade(color, 0.80)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const rightFace = `<polygon points="${ptsStr(P, [[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])}" fill="${faces?.right ?? shade(color, 1.04)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const topFace = `<polygon points="${ptsStr(P, [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${faces?.top ?? shade(color, 0.94)}"${topOp} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const surface = leftFace + rightFace + topFace;
    if (P.volume && h > 0) return P.volume(P(x,y,z),w,d,h,surface);
    if (!P.materials) return surface;
    // Retain the SVG faces as the picking mesh and the non-WebGL renderer.
    P.materials.push({ x, y, z, w, d, h, ...opts.material });
    return `<g class="chip-surface">${surface}</g>`;
  }

  function wireframeMarkup(P, mode, x, y, z, w, d, h, stroke, sw = 1.5, dash = '') {
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    if (mode === 'top') {
      return `<polygon points="${ptsStr(P, [[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]])}" fill="none" stroke="${stroke}" stroke-width="${sw}"${da} pointer-events="none"/>`;
    }
    const p = (dx, dy, dz) => P(x + dx, y + dy, z + dz).map(n => n.toFixed(4)).join(',');
    const dStr = `M${p(0, d, h)}L${p(0, 0, h)}L${p(w, 0, h)}L${p(w, d, h)}Z ` +
      `M${p(0, d, h)}L${p(0, d, 0)}L${p(w, d, 0)}L${p(w, 0, 0)}L${p(w, 0, h)} ` +
      `M${p(w, d, h)}L${p(w, d, 0)}`;
    return `<path class="wse-focus-ring" d="${dStr}" fill="none" stroke="${stroke}" stroke-width="${sw}"${da} stroke-linejoin="round" pointer-events="none"/>`;
  }

  function line3D(P, a, b, stroke, sw = 1.4, dash = '') {
    const [x1, y1] = P(a[0], a[1], a[2]);
    const [x2, y2] = P(b[0], b[1], b[2]);
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"${da} pointer-events="none"/>`;
  }


  const graphite = {
    base: { top: '#28282a', left: '#49494c', right: '#1b1b1d' },
    body: { top: '#333334', left: '#48484e', right: '#1e1e24' },
    cap: { top: '#333334', left: '#555557', right: '#1b1b1d' },
    litCap: { top: '#747474', left: '#999999', right: '#474747' },
    lit: { top: '#747474', left: '#918aef', right: '#6863aa' },
    memory: { top: '#434347', left: '#616166', right: '#29292e' }
  };

  function installChipLighting(world, compact) {
    world.append(svgEl('defs', {},
      '<linearGradient id="wse-spectrum"><stop stop-color="#db47ff"/><stop offset=".48" stop-color="#36cef8"/><stop offset="1" stop-color="#cdff23"/></linearGradient>' +
      `<filter id="wse-footlight" x="-60%" y="-130%" width="220%" height="360%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${compact ? 2.2 : 5}"/></filter>`
    ));
  }

  function graphiteBlock(P, x, y, z, w, d, h, faces, opts = {}) {
    const { lit, grid, opacity, edge = '#85858b', weight = 0.9 } = opts;
    const surface = blockMarkup(P, '2.5d', x, y, z, w, d, h, faces.top, {
      material: { lit, grid, opacity, dim: opts.dim, finish: opts.finish || (lit ? 'lit' :
        faces === graphite.base ? 'base' : faces === graphite.litCap ? 'bright' : 'matte') },
      faces: lit ? graphite.lit : faces, stroke: edge, strokeWidth: weight,
      opacity: !lit && opacity != null ? 0.72 : undefined, topOpacity: opacity
    });
    let detail = '';
    if (grid) {
      // Recessed SRAM tile seams on the top plane only.
      const cols = Math.round(w / 22), rows = Math.round(d / 22);
      let seams = '';
      const point = (a, b) => P(x + a, y + b, z + h).map(n => n.toFixed(4)).join(',');
      for (let i = 1; i < cols; i++) seams += `M${point(w * i / cols, 0)}L${point(w * i / cols, d)}`;
      for (let i = 1; i < rows; i++) seams += `M${point(0, d * i / rows)}L${point(w, d * i / rows)}`;
      detail = `<g pointer-events="none" fill="none"><path d="${seams}" stroke="#161619" stroke-width="2"/><path d="${seams}" stroke="#67676d" stroke-width=".65"/></g>`;
    }
    if (detail) detail = `<g class="chip-fallback">${detail}</g>`;
    if (!lit) return surface + detail;

    // The luminous seam follows only the two visible lower faces. Keep all hits on the original mesh.
    const scale = Math.min(1.3, w / 110);
    const foot = [[x, y + d, z], [x + w, y + d, z], [x + w, y, z]];
    const band = Math.min(10, h * 0.23);
    const strip = (a, b, fill) => {
      const raised = ([u, v]) => [u, v, z + band];
      return `<polygon points="${ptsStr(P, [a, b, raised(b), raised(a)])}" fill="${fill}"/>`;
    };
    const line = ptsStr(P, foot);
    const seam = `<polyline points="${line}" fill="none" stroke="url(#wse-spectrum)" pointer-events="none"`;
    return `<g class="chip-fallback">${seam} stroke-width="${13 * scale}" filter="url(#wse-footlight)" opacity=".86"/></g>` +
      surface + detail + '<g class="chip-fallback"><g pointer-events="none">' +
      strip(foot[0], foot[1], '#cf82d5') + strip(foot[1], foot[2], '#995ab1') +
      `</g>${seam} stroke-width="${Math.max(1.6, 2.4 * scale)}"/></g>`;
  }


  function buildDeployDieScene(world, P, mode, dieHw, pkgHw, modelDoc, paint, state, pal, callbacks) {
    const pkg = dieHw?.packages?.[0];
    if (!pkg) return;
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const serverIdx = state.hwServer || 1;
    const chipIdx = state.hwChip || 1;
    const globalChip = (serverIdx - 1) * WseAtlasEngine.CHIPS_PER_SERVER + (chipIdx - 1);
    const eLo = globalChip * meta.perChip;
    const eHi = Math.min(meta.totalExperts - 1, eLo + meta.perChip - 1);

    // Optional Bailu memory wings from wse-lite-package.json
    const refPkg = pkgHw?.packages?.[0];
    const bailuReg = refPkg ? WseAtlasEngine.bailuRegion(pkgHw, refPkg) : null;
    const bailuOpt = refPkg ? WseAtlasEngine.bailuOption(refPkg, bailuReg) : null;
    const bailuLabel = bailuOpt ? WseAtlasEngine.decimalGB(bailuOpt.capacityB) : 'Off';

    const r0 = pkg.reticles[0] || { rows: 5, columns: 6 };
    const cell = 28, gap = 6, padX = 18, padY = 18;
    const retW = r0.columns * cell + (r0.columns - 1) * gap + padX * 2;
    const retD = r0.rows * cell + (r0.rows - 1) * gap + padY * 2;
    const retGap = 28, diePad = 24;
    const bailuW = 46, bailuGap = 18;
    const coreAreaW = retW * 2 + retGap;
    const dieW = coreAreaW + (bailuW + bailuGap) * 2 + diePad * 2;
    const dieD = retD * 2 + retGap + diePad * 2;
    const coreOffsetX = diePad + bailuW + bailuGap;
    const retFilter = state.hwReticleFilter || null;
    const corePos = new Map();
    const retCenters = [];

    const iso = mode === '2.5d';
    // Use neutral compute tiles in the overview. Preserve blue/green for selective deployment.
    const overview = iso && !paint.op && !paint.hold.size && !state.anomalyCase &&
      (paint.peActivity ? paint.peActivity.runPeTotal === paint.peActivity.byCore.size * PES_PER_CORE :
        paint.run.size === pkg.reticles.reduce((n, ret) => n + ret.rows * ret.columns, 0));
    const peAct = paint.peActivity || null;
    const subLine = peAct
      ? `${peAct.activePeTotal}/480 PE · 计算 ${paint.run.size} 核${paint.hold.size ? ` · 张量 ${paint.hold.size} 核` : ''}`
      : `计算 ${paint.run.size} 核${paint.hold.size ? ` · 张量 ${paint.hold.size} 核` : ''}`;

    // 1. Back layer: base substrate + Bailu L (smaller x -> behind the 4 reticles in isometric painter's order)
    world.append(svgEl('g', { 'pointer-events': 'none' },
      blockMarkup(P, mode, diePad, diePad, 14, bailuW, dieD - diePad * 2, bailuOpt ? 24 : 10, bailuOpt ? pal.bailu : pal.gated, { material: { finish: bailuOpt ? 'wing' : 'base', dim: !!retFilter }, faces: iso && bailuOpt ? graphite.litCap : undefined, stroke: iso ? '#96989d' : pal.wire, strokeWidth: 0.8, opacity: retFilter ? 0.35 : 0.92 }) +
      `<text transform="${isoTextTransform(P, mode, diePad + bailuW / 2, dieD / 2, bailuOpt ? 39 : 25, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${iso ? '#f3f3f4' : bailuOpt ? '#1a1204' : pal.muted}" opacity="${retFilter ? 0.35 : 1}">Bailu L</text>`
    ));

    // 2. Middle layer: 4 Reticles (R0..R3) & 120 Cores (each core top face subdivided into 2x2 PE cells)
    pkg.reticles.forEach((reticle, idx) => {
      const rx = coreOffsetX + (idx % 2) * (retW + retGap);
      const ry = diePad + Math.floor(idx / 2) * (retD + retGap);
      retCenters.push({ id: reticle.id, idx, rx, ry, cx: rx + retW / 2, cy: ry + retD / 2, rows: reticle.rows, cols: reticle.columns });
      const sites = new Map((reticle.sites || []).map(s => [`${s.row},${s.column}`, s]));
      const isFocusedRet = retFilter === reticle.id;
      const isDimRet = Boolean(retFilter && !isFocusedRet);

      const retG = svgEl('g', { class: 'wse-iso-hit', opacity: isDimRet ? '0.24' : '1' },
        blockMarkup(P, mode, rx, ry, 26, retW, retD, 0, pal.reticle, {opacity:0}) +
        `<text transform="${isoTextTransform(P, mode, rx + 8, ry + retD + 12, 20, 'left')}" font-size="12" font-weight="700" font-family="var(--font-mono)" fill="${iso ? '#f3f3f4' : isFocusedRet ? pal.focus : pal.ink}" pointer-events="none">${esc(reticle.id)}</text>`
      );
      makeInteractive(
        retG,
        `Reticle ${reticle.id}`,
        isFocusedRet ? `点击取消 ${reticle.id} 聚焦，恢复全芯片 4 Reticles` : `点击原地聚焦 ${reticle.id} (30 核)`,
        () => callbacks.onFocusReticle && callbacks.onFocusReticle(isFocusedRet ? null : reticle.id)
      );
      world.append(retG);

      for (let row = 0; row < reticle.rows; row++) {
        for (let col = 0; col < reticle.columns; col++) {
          const site = sites.get(`${row},${col}`);
          if (!site?.core) continue;
          const coreId = site.core;
          const ownerNum = Number(coreId.replace(/^c/, ''));
          const cx = rx + padX + col * (cell + gap);
          const cy = ry + padY + row * (cell + gap);

          const cAct = peAct?.byCore?.get(coreId) || null;
          const runs = cAct ? cAct.anyRun : paint.run.has(coreId);
          const holds = cAct ? cAct.anyHold : paint.hold.has(coreId);
          const focused = state.focusCore === coreId;
          const isAnomCore = Boolean(state.anomalyCase && state.anomalyCase.hotspotCore === coreId);

          const baseCoreFill = (row + col) % 2 === 0 ? pal.core : pal.coreAlt;
          let fill = baseCoreFill;
          let h = 11, stroke = pal.light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)', sw = 0.7;

          if (isAnomCore) { fill = '#fd5644'; h = 34; stroke = '#fff0ee'; sw = 2.4; }
          else if (runs && holds) { fill = pal.light ? '#256c54' : '#1b362d'; h = 24; stroke = pal.compute; sw = 1.6; }
          else if (holds) { fill = pal.light ? '#2d7d5e' : '#193129'; h = 19; stroke = pal.light ? '#1b6d4a' : '#45b885'; sw = 1.1; }
          else if (runs) { fill = pal.light ? '#2a5f9e' : '#1a2c44'; h = 19; stroke = pal.light ? '#1b5399' : '#6cb0ff'; sw = 1.2; }
          if (focused && !isAnomCore) { stroke = pal.focus; sw = 2.3; }

          h = 5;
          const zTop = 26 + h;
          callbacks.onSite(coreId, reticle.id, cx, cy, cell, zTop);
          corePos.set(coreId, {
            id: coreId, ownerNum, retIdx: idx, retId: reticle.id, row, col,
            x: cx + cell * 0.5, y: cy + cell * 0.5, z: zTop + 2.5,
            runs, holds, isAnomCore
          });
          const cg = svgEl('g', { class: 'wse-iso-hit', 'data-core': coreId, opacity: isDimRet ? '0.22' : '1' },
            iso && !isAnomCore
              ? graphiteBlock(P, cx, cy, 26, cell, cell, h, graphite.cap, { lit: focused, dim: isDimRet, edge: '#919197' })
              : blockMarkup(P, mode, cx, cy, 26, cell, cell, h, fill, { stroke, strokeWidth: sw, material: { finish: 'alert', dim: isDimRet } })
          );

          // Subdivide core top face into 2x2 PE cells (PE0 TL, PE1 TR, PE2 BL, PE3 BR) in BOTH 2.5D & Ortho
          const pad = 2.2, gHalf = 0.85, mid = cell * 0.5;
          const quads = [
            [cx + pad, cy + pad, cx + mid - gHalf, cy + mid - gHalf],
            [cx + mid + gHalf, cy + pad, cx + cell - pad, cy + mid - gHalf],
            [cx + pad, cy + mid + gHalf, cx + mid - gHalf, cy + cell - pad],
            [cx + mid + gHalf, cy + mid + gHalf, cx + cell - pad, cy + cell - pad]
          ];
          const idlePeFill = pal.light ? '#c4cbd4' : '#242933';
          const idlePeStroke = pal.light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';

          quads.forEach(([x0, y0, x1, y1], p) => {
            const rOn = cAct ? cAct.runPes[p] : runs;
            const hOn = cAct ? cAct.holdPes[p] : holds;
            const peFocus = focused && (state.hwPe === p);
            let pFill = idlePeFill;
            let pStroke = idlePeStroke;
            let pSw = 0.5;
            if (rOn && hOn) { pFill = pal.data; pStroke = pal.light ? '#1a5fb4' : '#8ec4ff'; pSw = 0.9; }
            else if (hOn) { pFill = pal.data; pStroke = pal.light ? '#1b6d4a' : '#7ee2b4'; pSw = 0.7; }
            else if (rOn) { pFill = pal.compute; pStroke = pal.light ? '#1b5399' : '#a8d1ff'; pSw = 0.7; }
            if (iso) {
              if (!rOn && !hOn) pFill = '#242427';
              if (overview && rOn) pFill = focused ? '#918aef' : '#555557';
              if (peFocus && !isAnomCore) pFill = '#f4bbff';
              pStroke = rOn && hOn ? pal.compute : '#29292c';
            } else if (peFocus) { pStroke = pal.focus; pSw = 1.6; }

            const poly = svgEl('polygon', {
              points: ptsStr(P, [[x0, y0, zTop + 0.3], [x1, y0, zTop + 0.3], [x1, y1, zTop + 0.3], [x0, y1, zTop + 0.3]]),
              fill: pFill,
              stroke: pStroke,
              'stroke-width': pSw,
              'stroke-linejoin': 'round',
              class: iso && !peFocus && !isAnomCore && (overview || (!rOn && !hOn)) ? 'chip-tile' : undefined,
              'data-die-core': coreId,
              'data-die-pe': String(p),
              'data-pe-active': (rOn || hOn) ? '1' : '0'
            });
            const pState = rOn && hOn ? '计算 + 张量分片' : rOn ? '计算活跃' : hOn ? '持有张量分片' : '空闲';
            makeInteractive(
              poly, `${coreId} · PE${p}`, `${coreId} PE${p} (${reticle.id}, r${row}c${col}) · ${pState} · 单击定位，双击下钻 Core 3D 封装`,
              () => callbacks.onSelectCore(coreId, reticle.id, p),
              () => callbacks.onZoomHw('core', { coreId, reticleId: reticle.id, pe: p })
            );
            cg.append(poly);
          });

          // Optional amber dot for true gather root cores
          if (cAct?.isRoot) {
            const [rxp, ryp] = P(cx + cell - 3.2, cy + 3.2, zTop + 0.7);
            cg.append(svgEl('circle', {
              cx: rxp.toFixed(1), cy: ryp.toFixed(1), r: 2.3,
              fill: '#f5b95b', stroke: '#0b1016', 'stroke-width': 0.6, 'pointer-events': 'none'
            }));
          }

          // Subtle centered core number with halo so both core ID and 4 PE states read cleanly
          const numG = svgEl('g', {
            transform: isoTextTransform(P, mode, cx + cell * 0.5, cy + cell * 0.52, zTop + 0.8, 'top'),
            'pointer-events': 'none'
          });
          if (runs || holds) {
            numG.append(svgEl('rect', {
              x: -8.5, y: -5.5, width: 17, height: 11, rx: 2.5,
              fill: iso && focused && !isAnomCore ? '#a8a0ff' :
                pal.light && !iso ? 'rgba(255,255,255,0.82)' : 'rgba(11,16,22,0.72)'
            }));
          }
          numG.append(svgEl('text', {
            'text-anchor': 'middle', 'dominant-baseline': 'central',
            'font-size': 8.2, 'font-weight': runs || holds ? 700 : 500,
            'font-family': 'var(--font-mono)',
            fill: iso ? (focused && !isAnomCore && (runs || holds) ? '#111122' : '#f3f3f4') :
              runs || holds ? (pal.light ? '#0b1016' : '#f1f5f9') : pal.muted
          }, String(ownerNum)));
          cg.append(numG);

          world.append(cg);
        }
      }
    });

    // 3. Front layer: Bailu R (larger x -> in front of reticles in isometric painter's order) + outer wireframe & title
    world.append(svgEl('g', { 'pointer-events': 'none' },
      blockMarkup(P, mode, dieW - diePad - bailuW, diePad, 14, bailuW, dieD - diePad * 2, bailuOpt ? 24 : 10, bailuOpt ? pal.bailu : pal.gated, { material: { finish: bailuOpt ? 'wing' : 'base', dim: !!retFilter }, faces: iso && bailuOpt ? graphite.litCap : undefined, stroke: iso ? '#96989d' : pal.wire, strokeWidth: 0.8, opacity: retFilter ? 0.35 : 0.92 }) +
      `<text transform="${isoTextTransform(P, mode, dieW - diePad - bailuW / 2, dieD / 2, bailuOpt ? 39 : 25, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${iso ? '#f3f3f4' : bailuOpt ? '#1a1204' : pal.muted}" opacity="${retFilter ? 0.35 : 1}">Bailu R</text>` +
      `<g transform="${mode === 'top' ? isoTextTransform(P, mode, 0, -34, 0, 'right') : isoTextTransform(P, mode, 0, dieD * 0.88, 62, 'right')}">` +
        `<text font-size="21" font-weight="700" fill="${pal.ink}">S${serverIdx} / Chip #${chipIdx} · E${eLo}–E${eHi}${retFilter ? ` · ${retFilter}` : ''}</text>` +
        `<text y="19" font-size="11" fill="${pal.muted}">120 Cores + Bailu (${bailuLabel}) · ${subLine} · 点 R0–R3 聚焦，双击核进 Core 3D</text>` +
      `</g>`
    ));

    // 4. On-Demand Inter-Core NoC Visualization Layer ('paths' | 'collective' | 'heatmap')
    const nocMode = state.nocMode || 'off';
    if (nocMode !== 'off' && corePos.size > 0) {
      const nocG = svgEl('g', { 'data-noc-overlay': nocMode, 'pointer-events': 'none' });
      nocG.append(svgEl('defs', {},
        `<marker id="noc-arr-in" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#3cc6cc"/></marker>` +
        `<marker id="noc-arr-out" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#bca0f3"/></marker>` +
        `<marker id="noc-arr-red" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#fd5644"/></marker>` +
        `<marker id="noc-arr-grn" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#45b885"/></marker>` +
        `<marker id="noc-arr-amb" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#eab84d"/></marker>`
      ));

      const zLink = 52;
      const manhattanPath = (a, b, z = zLink, bendYFirst = false) => {
        const p1 = P(a.x, a.y, z);
        const mid = bendYFirst ? P(a.x, b.y, z) : P(b.x, a.y, z);
        const p2 = P(b.x, b.y, z);
        return `M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${mid[0].toFixed(1)} ${mid[1].toFixed(1)} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      };
      const hopDist = (a, b) => {
        const ax = (a.retIdx % 2) * 6 + a.col, ay = Math.floor(a.retIdx / 2) * 5 + a.row;
        const bx = (b.retIdx % 2) * 6 + b.col, by = Math.floor(b.retIdx / 2) * 5 + b.row;
        return Math.abs(ax - bx) + Math.abs(ay - by);
      };

      if (nocMode === 'paths') {
        const targetId = (state.focusCore && corePos.has(state.focusCore))
          ? state.focusCore
          : (state.anomalyCase?.hotspotCore && corePos.has(state.anomalyCase.hotspotCore) ? state.anomalyCase.hotspotCore : 'c20');
        const tgt = corePos.get(targetId);
        if (tgt) {
          const allCores = [...corePos.values()].filter(c => c.id !== tgt.id);
          const activeList = allCores.filter(c => c.runs || c.holds);
          const pool = activeList.length >= 6 ? activeList : allCores;
          const sameRet = pool.filter(c => c.retIdx === tgt.retIdx).sort((a, b) => hopDist(a, tgt) - hopDist(b, tgt));
          const otherRet = pool.filter(c => c.retIdx !== tgt.retIdx).sort((a, b) => hopDist(a, tgt) - hopDist(b, tgt));
          const sources = [sameRet[0], sameRet[2], otherRet[0]].filter(Boolean);
          const dsts = [sameRet[1], sameRet[3], otherRet[1]].filter(Boolean);

          let html = '';
          let totalHops = 0;
          sources.forEach((s, i) => {
            const hops = hopDist(s, tgt);
            totalHops += hops;
            const cross = s.retIdx !== tgt.retIdx;
            const d = manhattanPath(s, tgt, zLink + i * 1.2, i % 2 === 1);
            html += `<path d="${d}" fill="none" stroke="#3cc6cc" stroke-width="${cross ? 2.2 : 1.7}" stroke-linejoin="round" marker-end="url(#noc-arr-in)" opacity="0.92"/>`;
            const mp = P((s.x + tgt.x) / 2, (s.y + tgt.y) / 2, zLink + 4);
            const tag = cross ? `${s.retId}→${tgt.retId} · ${hops}跳` : `${hops}跳`;
            const bw = cross ? 68 : 34;
            html += `<rect x="${(mp[0] - bw / 2).toFixed(1)}" y="${(mp[1] - 8).toFixed(1)}" width="${bw}" height="15" rx="7.5" fill="rgba(14,20,24,0.88)" stroke="#3cc6cc" stroke-width="0.9"/>` +
              `<text x="${mp[0].toFixed(1)}" y="${(mp[1] + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="8.5" font-weight="600" font-family="var(--font-mono)" fill="#7ee8ed">${tag}</text>`;
          });
          dsts.forEach((dst, i) => {
            const d = manhattanPath(tgt, dst, zLink + 2 + i * 1.2, i % 2 === 0);
            html += `<path d="${d}" fill="none" stroke="#bca0f3" stroke-width="1.6" stroke-dasharray="5 3" stroke-linejoin="round" marker-end="url(#noc-arr-out)" opacity="0.88"/>`;
          });
          const opId = paint?.op?.id || '';
          const usesBailu = bailuOpt && (!opId || /swa|sparse|li|qw2|reindex|window/.test(opId));
          if (usesBailu) {
            const isLeft = (tgt.retIdx % 2) === 0;
            const bEdge = { x: isLeft ? (diePad + bailuW) : (dieW - diePad - bailuW), y: tgt.y };
            const d = manhattanPath(bEdge, tgt, zLink + 3, false);
            html += `<path d="${d}" fill="none" stroke="#eab84d" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#noc-arr-amb)" opacity="0.92"/>`;
          }
          const tp = P(tgt.x, tgt.y, zLink + 2);
          html += `<circle cx="${tp[0].toFixed(1)}" cy="${tp[1].toFixed(1)}" r="10" fill="none" stroke="#f6b042" stroke-width="2" opacity="0.95"/>`;
          const avgHops = sources.length ? (totalHops / sources.length).toFixed(1) : '0';
          const badgePt = P(diePad, dieD + 16, 14);
          html += `<text x="${badgePt[0].toFixed(1)}" y="${badgePt[1].toFixed(1)}" font-size="11" font-weight="600" font-family="var(--font-mono)" fill="#7ee8ed">NoC 路径 · ${esc(tgt.id)} (${tgt.retId}) · 青=上游入(${sources.length}) · 紫=下游出(${dsts.length})${usesBailu ? ' · 黄=Bailu KV' : ''} · 均 ${avgHops} 跳</text>`;
          nocG.innerHTML += html;
        }
      } else if (nocMode === 'collective') {
        const opId = paint?.op?.id || '';
        const isAllToAll = ['routed', 'exit'].includes(opId);
        const isReduce = ['wo', 'swa', 'sparse_build', 'sparse_reuse'].includes(opId);
        let html = '';
        if (isAllToAll) {
          const pairs = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
          const anomRet = state.anomalyCase ? state.anomalyCase.hotspotDev : -1;
          pairs.forEach(([ia, ib]) => {
            const ra = retCenters[ia], rb = retCenters[ib];
            if (!ra || !rb) return;
            const hot = anomRet === ia || anomRet === ib;
            const p1 = P(ra.cx, ra.cy, zLink + 4), p2 = P(rb.cx, rb.cy, zLink + 4);
            const col = hot ? '#fd5644' : '#bca0f3';
            const mk = hot ? 'url(#noc-arr-red)' : 'url(#noc-arr-out)';
            html += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="${col}" stroke-width="${hot ? 2.8 : 2.0}" stroke-dasharray="${hot ? '' : '6 3'}" marker-end="${mk}" opacity="${hot ? 0.96 : 0.78}"/>`;
          });
          retCenters.forEach(r => {
            const p = P(r.cx, r.cy, zLink + 6);
            const hot = state.anomalyCase?.hotspotDev === r.idx;
            html += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="12" fill="${hot ? '#fd5644' : '#231c30'}" stroke="${hot ? '#fff' : '#bca0f3'}" stroke-width="1.8"/>` +
              `<text x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="#fff">${r.id}</text>`;
          });
          const badgePt = P(diePad, dieD + 16, 14);
          html += `<text x="${badgePt[0].toFixed(1)}" y="${badgePt[1].toFixed(1)}" font-size="11" font-weight="600" font-family="var(--font-mono)" fill="#d6c2ff">集合通信 · MoE All-to-All (4 Reticles 跨区全互联 · 245 GB/s NoC)</text>`;
        } else if (isReduce) {
          retCenters.forEach(r => {
            for (let row = 0; row < r.rows; row += 2) {
              const y = r.ry + padY + row * (cell + gap) + cell / 2;
              const pL = P(r.rx + padX + 4, y, zLink + 2);
              const pM = P(r.cx, y, zLink + 2);
              const pR = P(r.rx + retW - padX - 4, y, zLink + 2);
              html += `<line x1="${pL[0].toFixed(1)}" y1="${pL[1].toFixed(1)}" x2="${pM[0].toFixed(1)}" y2="${pM[1].toFixed(1)}" stroke="#45b885" stroke-width="1.6" marker-end="url(#noc-arr-grn)" opacity="0.82"/>`;
              html += `<line x1="${pR[0].toFixed(1)}" y1="${pR[1].toFixed(1)}" x2="${pM[0].toFixed(1)}" y2="${pM[1].toFixed(1)}" stroke="#45b885" stroke-width="1.6" marker-end="url(#noc-arr-grn)" opacity="0.82"/>`;
            }
          });
          [[2, 0], [3, 1]].forEach(([srcI, dstI]) => {
            const rs = retCenters[srcI], rd = retCenters[dstI];
            if (!rs || !rd) return;
            const p1 = P(rs.cx, rs.cy, zLink + 5), p2 = P(rd.cx, rd.cy, zLink + 5);
            html += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="#45b885" stroke-width="2.6" marker-end="url(#noc-arr-grn)" opacity="0.92"/>`;
          });
          const badgePt = P(diePad, dieD + 16, 14);
          html += `<text x="${badgePt[0].toFixed(1)}" y="${badgePt[1].toFixed(1)}" font-size="11" font-weight="600" font-family="var(--font-mono)" fill="#7ee3b5">集合通信 · 2D Row→Col 规约汇聚 (${paint.run.size} 核收敛)</text>`;
        } else {
          [[0, 1], [0, 2], [1, 3], [2, 3]].forEach(([srcI, dstI]) => {
            const rs = retCenters[srcI], rd = retCenters[dstI];
            if (!rs || !rd) return;
            const p1 = P(rs.cx, rs.cy, zLink + 5), p2 = P(rd.cx, rd.cy, zLink + 5);
            html += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="#3cc6cc" stroke-width="2.5" marker-end="url(#noc-arr-in)" opacity="0.92"/>`;
          });
          retCenters.forEach(r => {
            for (let row = 0; row < r.rows; row += 2) {
              const y = r.ry + padY + row * (cell + gap) + cell / 2;
              const pM = P(r.cx, y, zLink + 2);
              const pL = P(r.rx + padX + 4, y, zLink + 2);
              const pR = P(r.rx + retW - padX - 4, y, zLink + 2);
              html += `<line x1="${pM[0].toFixed(1)}" y1="${pM[1].toFixed(1)}" x2="${pL[0].toFixed(1)}" y2="${pL[1].toFixed(1)}" stroke="#3cc6cc" stroke-width="1.5" marker-end="url(#noc-arr-in)" opacity="0.78"/>`;
              html += `<line x1="${pM[0].toFixed(1)}" y1="${pM[1].toFixed(1)}" x2="${pR[0].toFixed(1)}" y2="${pR[1].toFixed(1)}" stroke="#3cc6cc" stroke-width="1.5" marker-end="url(#noc-arr-in)" opacity="0.78"/>`;
            }
          });
          const badgePt = P(diePad, dieD + 16, 14);
          html += `<text x="${badgePt[0].toFixed(1)}" y="${badgePt[1].toFixed(1)}" font-size="11" font-weight="600" font-family="var(--font-mono)" fill="#7ee8ed">集合通信 · 2D 广播分发 (跨 4 Reticles · ${paint.run.size} 活跃核)</text>`;
        }
        nocG.innerHTML += html;
      } else if (nocMode === 'heatmap') {
        const gridLookup = new Map();
        for (const c of corePos.values()) gridLookup.set(`${c.retIdx}:${c.row}:${c.col}`, c);
        const linkStyle = (u) => {
          if (u >= 0.85) return { col: '#fd5644', w: 2.8, op: 0.96 };
          if (u >= 0.65) return { col: '#f6b042', w: 2.2, op: 0.9 };
          if (u >= 0.35) return { col: '#3cc6cc', w: 1.6, op: 0.78 };
          return { col: '#3a5674', w: 1.0, op: 0.45 };
        };
        let html = '';
        const drawMeshLink = (a, b, isSeam = false) => {
          if (!a || !b) return;
          let u = 0.2;
          if (a.isAnomCore || b.isAnomCore) u = 0.98;
          else if ((a.runs || a.holds) && (b.runs || b.holds)) u = isSeam ? 0.82 : 0.56;
          else if (a.runs || b.runs || a.holds || b.holds) u = isSeam ? 0.62 : 0.36;
          if (state.focusCore && (a.id === state.focusCore || b.id === state.focusCore)) u = Math.max(u, 0.75);
          const st = linkStyle(u);
          const p1 = P(a.x, a.y, zLink), p2 = P(b.x, b.y, zLink);
          html += `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="${st.col}" stroke-width="${st.w}" opacity="${st.op}" stroke-linecap="round"/>`;
          if (isSeam && u >= 0.65) {
            const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
            html += `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="2.6" fill="${st.col}" opacity="0.95"/>`;
          }
        };
        for (const c of corePos.values()) {
          drawMeshLink(c, gridLookup.get(`${c.retIdx}:${c.row}:${c.col + 1}`), false);
          drawMeshLink(c, gridLookup.get(`${c.retIdx}:${c.row + 1}:${c.col}`), false);
        }
        for (let row = 0; row < 5; row++) {
          drawMeshLink(gridLookup.get(`0:${row}:5`), gridLookup.get(`1:${row}:0`), true);
          drawMeshLink(gridLookup.get(`2:${row}:5`), gridLookup.get(`3:${row}:0`), true);
        }
        for (let col = 0; col < 6; col++) {
          drawMeshLink(gridLookup.get(`0:4:${col}`), gridLookup.get(`2:0:${col}`), true);
          drawMeshLink(gridLookup.get(`1:4:${col}`), gridLookup.get(`3:0:${col}`), true);
        }
        const badgePt = P(diePad, dieD + 16, 14);
        html += `<text x="${badgePt[0].toFixed(1)}" y="${badgePt[1].toFixed(1)}" font-size="11" font-weight="600" font-family="var(--font-mono)" fill="#f6b042">2D Mesh NoC 热力 · 蓝低 / 青中 / 橙高 / 红拥塞 · 重点标注跨 Reticle 桥接缝</text>`;
        nocG.innerHTML += html;
      }
      world.append(nocG);
    }
  }

  function clusterDeployMeta(modelDoc, paint, hwScale) {
    const dims = modelDoc?.model?.dimensions || {};
    const totalExperts = dims.V || 384;
    const routes = dims.L || 6;
    const batch = dims.B || 8;
    const chips = hwScale || 128;
    const perChip = Math.max(1, Math.ceil(totalExperts / chips));
    const perServer = perChip * WseAtlasEngine.CHIPS_PER_SERVER;
    const opId = paint?.op?.id || '';
    const isEpComm = ['routed', 'router', 'exit'].includes(opId);
    const layerLabel = paint?.layer ? paint.layer.label : '40 Layers';
    return { totalExperts, routes, batch, chips, perChip, perServer, isEpComm, opId, layerLabel };
  }

  function buildSupernodeScene(world, P, mode, modelDoc, paint, state, pal, callbacks) {
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const servers = Math.max(2, Math.floor(state.hwScale / WseAtlasEngine.CHIPS_PER_SERVER));
    const sw = 48, sd = 104, gap = 14, pad = 28;
    const totalW = servers * sw + (servers - 1) * gap + pad * 2;
    const totalD = sd + 124;
    const epColor = '#bca0f3';
    const isLocalOp = Boolean(paint?.op && !meta.isEpComm);
    const fabricCol = meta.isEpComm ? epColor : (isLocalOp ? pal.muted : pal.compute);
    const suLabel = meta.isEpComm
      ? `EP All-to-All (${paint.op.name}) · SU Plane · 800 GB/s/chip`
      : isLocalOp
        ? `SU Plane 空闲 · ${paint.op.name} 为片内本地并行 (${paint.run.size}/120 核/芯)`
        : `SU Plane · ${meta.chips} Chips (EP=${meta.chips}, ${meta.perChip} Experts/Chip) · 800 GB/s/chip`;
    const subLine = meta.isEpComm
      ? `当前算子 ${paint.op.name} 触发跨芯 EP All-to-All 通信 · 点击 Server 下钻查看 16 芯路由`
      : isLocalOp
        ? `当前算子 ${paint.op.name} (${paint.run.size}/120 核/芯 · ${WseAtlasEngine.formatFlops(paint.op.flops)}) 在 128 芯本地并行，无跨芯通信`
        : `${meta.totalExperts} 路由专家均分至 ${meta.chips} 芯（每芯 ${meta.perChip} 专家 · 40 层时间复用）· 点击 Server 下钻，点 SU Plane 高亮 EP 算子`;

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<g transform="${mode === 'top' ? isoTextTransform(P, mode, 0, -34, 0, 'right') : isoTextTransform(P, mode, 0, totalD * 0.88, 82, 'right')}">` +
        `<text font-size="21" font-weight="700" fill="${pal.ink}">UBL${meta.chips} Supernode · ${paint?.op ? paint.op.name : `整网部署 (EP=${meta.chips})`}</text>` +
        `<text y="19" font-size="11" fill="${meta.isEpComm ? epColor : pal.muted}">${esc(subLine)}</text>` +
      `</g>`
    ));

    // Interactive SU Plane (clicking selects Routed experts EP All-to-All on left model graph)
    const suG = svgEl('g', { class: 'wse-iso-hit' },
      blockMarkup(P, mode, pad, 16, 12, totalW - pad * 2, 46, 18, fabricCol, { opacity: meta.isEpComm ? 0.48 : (isLocalOp ? 0.14 : 0.25), stroke: fabricCol, strokeWidth: meta.isEpComm ? 2.0 : 1.1 }) +
      `<text transform="${isoTextTransform(P, mode, pad + 10, 44, 31, 'top')}" font-size="11" font-weight="700" fill="${isLocalOp ? pal.muted : pal.ink}" pointer-events="none">${esc(suLabel)}</text>`
    );
    makeInteractive(suG, 'SU Plane (EP All-to-All)', '点击联动左侧计算图，高亮触发跨芯 EP 通信的 Routed experts 算子', () => callbacks.onSelectEpComm && callbacks.onSelectEpComm());
    world.append(suG);

    for (let i = 0; i < servers; i++) {
      const sx = pad + i * (sw + gap), sy = 80;
      const eStart = i * meta.perServer;
      const eEnd = Math.min(meta.totalExperts - 1, eStart + meta.perServer - 1);
      const chipColor = meta.isEpComm ? epColor : pal.compute;
      const link = line3D(P, [sx + sw / 2, 62, 21], [sx + sw / 2, sy, 21], fabricCol, meta.isEpComm ? 2.6 : (isLocalOp ? 1.0 : 1.8), meta.isEpComm ? '5 3' : (isLocalOp ? '2 4' : ''));
      const g = svgEl('g', { class: 'wse-iso-hit' },
        link +
        blockMarkup(P, mode, sx, sy, 12, sw, sd, 50, pal.reticle, { stroke: meta.isEpComm ? epColor : (isLocalOp ? pal.compute : pal.wire), strokeWidth: (meta.isEpComm || isLocalOp) ? 1.5 : 1 }) +
        blockMarkup(P, mode, sx + 6, sy + 10, 62, sw - 12, 32, isLocalOp ? 14 : 9, chipColor) +
        blockMarkup(P, mode, sx + 6, sy + 52, 62, sw - 12, 32, isLocalOp ? 14 : 9, chipColor) +
        `<text transform="${isoTextTransform(P, mode, sx + sw / 2, mode === 'top' ? sy + sd + 14 : sy + sd + 1, 44, 'left')}" text-anchor="middle" font-size="10.5" font-weight="700" font-family="var(--font-mono)" fill="${pal.ink}" pointer-events="none">S${i + 1}</text>` +
        `<text transform="${isoTextTransform(P, mode, sx + sw / 2, mode === 'top' ? sy + sd + 26 : sy + sd + 1, 24, 'left')}" text-anchor="middle" font-size="8.5" font-family="var(--font-mono)" fill="${isLocalOp ? pal.compute : epColor}" pointer-events="none">${isLocalOp ? `${paint.run.size}C` : `E${eStart}-${eEnd}`}</text>`
      );
      makeInteractive(
        g,
        `Server ${i + 1}`,
        `Server S${i + 1} · 16 WSE-lite Chips · 驻留路由专家 E${eStart}–E${eEnd} (${meta.perChip} 专家/芯) + 全 40 层公共权重 · 本地 B=${meta.batch} tokens/芯 · 点击下钻 S${i + 1}`,
        () => callbacks.onZoomHw('server', { serverIdx: i + 1 })
      );
      world.append(g);
    }
  }

  function buildServerScene(world, modelDoc, paint, state, pal, callbacks) {
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const serverIdx = Math.max(1, Math.min(Math.floor(state.hwScale / WseAtlasEngine.CHIPS_PER_SERVER), state.hwServer || 1));
    const srvBaseChip = (serverIdx - 1) * WseAtlasEngine.CHIPS_PER_SERVER;
    const srvELo = srvBaseChip * meta.perChip;
    const srvEHi = Math.min(meta.totalExperts - 1, srvELo + meta.perServer - 1);
    const host = WseAtlasEngine.HOSTS[state.hwHost] || WseAtlasEngine.HOSTS['1:1'];
    const cpus = WseAtlasEngine.CHIPS_PER_SERVER / (Number(state.hwHost.split(':')[1]) || 1);
    const epColor = '#bca0f3';
    const meshCol = meta.isEpComm ? epColor : pal.compute;

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<text x="20" y="24" font-size="19" font-weight="700" fill="${pal.ink}">Server S${serverIdx} · 16 Chips · 专家落点 (E${srvELo}–E${srvEHi})</text>` +
      `<text x="20" y="42" font-size="11" fill="${pal.muted}">每芯驻留 ${meta.perChip} 个 Routed Experts + 全 40 层 Attention/Shared + 本地 B=${meta.batch} tokens · ${meta.isEpComm ? `当前 ${paint.op.name}：Full Mesh + SU Plane 执行 EP All-to-All` : '点击任意芯片下钻'}</text>` +
      `<rect x="20" y="54" width="640" height="28" rx="6" fill="${meta.isEpComm ? 'rgba(188,160,243,0.18)' : 'rgba(49,135,236,0.14)'}" stroke="${meshCol}" stroke-width="${meta.isEpComm ? 1.8 : 1.2}"/>` +
      `<text x="340" y="72" text-anchor="middle" font-size="11.5" font-family="var(--font-mono)" fill="${pal.ink}">${meta.isEpComm ? 'EP Dispatch / Combine → SU Plane (800 GB/s/chip · 跨机路由)' : 'Uplink → SU Plane · 800 GB/s per chip'}</text>`
    ));

    [180, 500].forEach((cx, frame) => {
      const cy = 204, radius = 92, pts = [];
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 4 + Math.PI / 8;
        pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
      }
      let mesh = `<line x1="${cx}" y1="82" x2="${cx}" y2="${cy - radius - 14}" stroke="${meshCol}" stroke-width="${meta.isEpComm ? 2.4 : 1.8}" ${meta.isEpComm ? 'stroke-dasharray="5 3"' : ''}/>`;
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
        mesh += `<line x1="${pts[i][0].toFixed(1)}" y1="${pts[i][1].toFixed(1)}" x2="${pts[j][0].toFixed(1)}" y2="${pts[j][1].toFixed(1)}" stroke="${meshCol}" stroke-opacity="${meta.isEpComm ? 0.65 : 0.36}" stroke-width="${meta.isEpComm ? 1.4 : 1.1}" ${meta.isEpComm ? 'stroke-dasharray="4 3"' : ''}/>`;
      }
      world.append(svgEl('g', { 'pointer-events': 'none' }, mesh +
        `<text x="${cx}" y="328" text-anchor="middle" font-size="12" font-weight="600" fill="${pal.ink}">Frame ${frame + 1} · 8-Card Full Mesh</text>` +
        `<text x="${cx}" y="344" text-anchor="middle" font-size="10.5" font-family="var(--font-mono)" fill="${pal.muted}">784 GB/s (7 × UB X4) · ${meta.perChip * 8} Experts</text>`
      ));
      pts.forEach((pt, i) => {
        const localChip = frame * 8 + i + 1;
        const globalChip = srvBaseChip + localChip - 1;
        const eLo = globalChip * meta.perChip;
        const eHi = Math.min(meta.totalExperts - 1, eLo + meta.perChip - 1);
        const isCurrent = state.hwChip === localChip;
        const g = svgEl('g', { class: 'wse-iso-hit' },
          `<rect class="wse-focus-ring" x="${(pt[0] - 24).toFixed(1)}" y="${(pt[1] - 18).toFixed(1)}" width="48" height="36" rx="6" fill="${meta.isEpComm ? epColor : pal.compute}" stroke="${isCurrent ? pal.focus : pal.ink}" stroke-width="${isCurrent ? 2.2 : 1}"/>` +
          `<text x="${pt[0].toFixed(1)}" y="${(pt[1] - 2).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" font-family="var(--font-mono)" fill="#0b1016" pointer-events="none">#${localChip}</text>` +
          `<text x="${pt[0].toFixed(1)}" y="${(pt[1] + 11).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="600" font-family="var(--font-mono)" fill="#0b1016" pointer-events="none">E${eLo}-${eHi}</text>`
        );
        makeInteractive(
          g,
          `S${serverIdx} · Chip #${localChip} (E${eLo}-${eHi})`,
          `S${serverIdx} / Chip #${localChip} · 驻留路由专家 E${eLo}–E${eHi} (${meta.perChip} 个) + 全 40 层公共权重 + 本地 B=${meta.batch} tokens · 点击下钻`,
          () => callbacks.onZoomHw('chip', { serverIdx, chipIdx: localChip })
        );
        world.append(g);
      });
    });

    const bw = 34, bh = 48, gap = 6, startX = (680 - (cpus * bw + (cpus - 1) * gap)) / 2;
    let hostHtml = `<text x="20" y="376" font-size="12" font-weight="600" fill="${pal.ink}">${esc(host.name)} · ${esc(host.part)} · ${esc(host.memory)} · H2D ${esc(host.h2d)}</text>`;
    const perCpu = WseAtlasEngine.CHIPS_PER_SERVER / cpus;
    for (let i = 0; i < cpus; i++) {
      const x = startX + i * (bw + gap), s = i * perCpu + 1, e = s + perCpu - 1;
      hostHtml += `<rect x="${x.toFixed(1)}" y="388" width="${bw}" height="${bh}" rx="4" fill="${pal.host}"/>` +
        `<text x="${(x + bw / 2).toFixed(1)}" y="416" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0b1016">CPU</text>` +
        `<text x="${(x + bw / 2).toFixed(1)}" y="450" text-anchor="middle" font-size="9.5" font-family="var(--font-mono)" fill="${pal.muted}">${s === e ? s : s + '–' + e}</text>`;
    }
    world.append(svgEl('g', { 'pointer-events': 'none' }, hostHtml));
  }


  function buildCoreIsoScene(world, P, state, pal, callbacks) {
    const W = 290, D = 310, H = 266, coreLabel = state.hwCore || 'c0';
    world.append(svgEl('g', { 'pointer-events': 'none' },
      graphiteBlock(P, 4, 4, 0, W - 8, D - 8, 10, graphite.base, { edge: '#96989d' }) +
      `<text transform="${isoTextTransform(P, '2.5d', 18, D - 3.5, 5, 'left')}" font-size="9.5" font-family="var(--font-mono)" fill="#e3e3e6">Logic Die · ${esc(coreLabel)} 计算基片</text>`
    ));

    const peW = 112, peD = 94, peGapX = 24, peGapY = 80;
    const startX = (W - (peW * 2 + peGapX)) / 2, startY = (D - (peD * 2 + peGapY)) / 2;
    [{ id: 0, gx: 0, gy: 0 }, { id: 1, gx: 1, gy: 0 }, { id: 2, gx: 0, gy: 1 }, { id: 3, gx: 1, gy: 1 }].forEach(pos => {
      const px = startX + pos.gx * (peW + peGapX), py = startY + pos.gy * (peD + peGapY), uPad = 8;
      const lit = pos.id === state.hwPe;
      const cap = lit ? graphite.litCap : graphite.cap;
      const g = svgEl('g', { class: 'wse-iso-hit' },
        graphiteBlock(P, px, py, 12, peW, peD, 22, lit ? graphite.lit : graphite.body) +
        callbacks.privateUnits(P, pos.id, px, py, peW, peD) +
        line3D(P, [px + peW * 0.35, py + peD * 0.5, 41], [px + peW * 0.35, py + peD * 0.5, 166], '#ababaf', 1.5, '3 3') +
        line3D(P, [px + peW * 0.65, py + peD * 0.5, 41], [px + peW * 0.65, py + peD * 0.5, 166], '#88888e', 1.5, '3 3') +
        `<text transform="${isoTextTransform(P, '2.5d', px + 8, py + peD + 0.5, 24, 'left')}" font-size="13" font-weight="700" font-family="var(--font-mono)" fill="${lit ? '#111122' : '#f3f3f4'}" pointer-events="none">PE${pos.id}</text>`
      );
      if (P.materials) g.setAttribute('data-pe-body', pos.id);
      makeInteractive(g, `PE${pos.id}`, `${coreLabel} · PE${pos.id} · 点击下钻`, () => callbacks.onZoomHw('pe', { pe: pos.id }));
      world.append(g);
    });

    world.append(svgEl('g', { 'pointer-events': 'none' },
      '<g data-shared-tile="">' + graphiteBlock(P, 18, 18, 166, W - 36, D - 36, 18, {top:'#343342',left:'#595576',right:'#282638'}, { opacity: 0.9 }) +
      `<text transform="${isoTextTransform(P, '2.5d', 28, D - 17.5, 176, 'left')}" font-size="11" font-weight="600" fill="#ffffff">L1 · Shared Tile / ShareTileReg</text></g>`
    ));
  }

  function buildCoreFrontScene(world, state, pal, callbacks) {
    const coreLabel = state.hwCore || 'c0', W = 680, x0 = 24, innerW = W - x0 * 2;
    const yL1 = 162, hL1 = 42, yPeTop = 240, hPe = 124, yDie = 372, hDie = 24;

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<rect data-shared-tile="" x="${x0 + 10}" y="${yL1}" width="${innerW - 20}" height="${hL1}" rx="6" fill="${pal.sharedMem}" stroke="${pal.light ? '#374596' : '#9aa7f5'}" stroke-width="1.1"/>` +
      `<text x="${x0 + 26}" y="${yL1 + 25}" font-size="12.5" font-weight="600" fill="#ffffff">L1 · Shared Tile / ShareTileReg（核内 4 PE 共享高速层）</text>`
    ));

    const peGap = 14, peW = (innerW - peGap * 3) / 4;
    for (let i = 0; i < PES_PER_CORE; i++) {
      const px = x0 + i * (peW + peGap), pad = 8, unitY = yPeTop + 42, unitH = 52, unitW = (peW - pad * 2 - 8) / 3;
      const g = svgEl('g', { class: 'wse-iso-hit' },
        `<line x1="${(px + peW * 0.5).toFixed(1)}" y1="${yL1 + hL1}" x2="${(px + peW * 0.5).toFixed(1)}" y2="${yPeTop}" stroke="${pal.localMem}" stroke-width="2" stroke-dasharray="3 3" pointer-events="none"/>` +
        `<rect class="wse-focus-ring" x="${px.toFixed(1)}" y="${yPeTop}" width="${peW.toFixed(1)}" height="${hPe}" rx="6" fill="${pal.pe}" stroke="${pal.wire}" stroke-width="1.1"/>` +
        `<rect x="${(px + 5).toFixed(1)}" y="${yPeTop + 6}" width="${(peW - 10).toFixed(1)}" height="28" rx="4" fill="${pal.localMem}"/>` +
        `<text x="${(px + peW / 2).toFixed(1)}" y="${yPeTop + 24}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#ffffff" pointer-events="none">L0 · PE${i} Local</text>` +
        `<rect x="${(px + pad).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.cube}"/>` +
        `<text x="${(px + pad + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#101820" pointer-events="none">Cube</text>` +
        `<rect x="${(px + pad + unitW + 4).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.vector}"/>` +
        `<text x="${(px + pad + unitW + 4 + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#101a0b" pointer-events="none">Vec</text>` +
        `<rect x="${(px + pad + (unitW + 4) * 2).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.scalar}"/>` +
        `<text x="${(px + pad + (unitW + 4) * 2 + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e1505" pointer-events="none">Sca</text>` +
        `<text x="${(px + peW / 2).toFixed(1)}" y="${yPeTop + hPe - 10}" text-anchor="middle" font-size="12" font-weight="700" font-family="var(--font-mono)" fill="${pal.ink}" pointer-events="none">PE${i}</text>`
      );
      makeInteractive(g, `PE${i}`, `${coreLabel} · PE${i} · 点击下钻`, () => callbacks.onZoomHw('pe', { pe: i }));
      world.append(g);
    }

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<rect x="${x0}" y="${yDie}" width="${innerW}" height="${hDie}" rx="4" fill="${pal.die}" stroke="${pal.reticleStroke}" stroke-width="1"/>` +
      `<text x="${x0 + innerW / 2}" y="${yDie + 16}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="${pal.muted}">Logic Die · ${esc(coreLabel)} 计算硅片（底层）</text>`
    ));
  }


 return {palette, installChipLighting, buildSupernodeScene, buildServerScene, buildDeployDieScene, buildCoreIsoScene, buildCoreFrontScene, blockMarkup}
}
const atlasSource = {"model":{"repository":{"name":"wse-kernel-lib","url":"https://github.com/zhusy54/wse-kernel-lib","revision":"18c9a399f1ece448f012828d9d27b76f922724be"},"model":{"name":"DSv4.1 flash","source":"examples/dsv41/golden/layer_math.py · wse-kernel-lib 18c9a399","note":"Shapes multiply the named dimensions. Pooled rows, KV scale groups, and candidate blocks are their own values.","dimensions":{"B":8,"R":4,"H":5120,"A":1280,"J":64,"D":512,"I":32,"E":128,"F":2304,"V":384,"L":6,"Voc":129280,"W":128,"T":512,"S":131072,"G":8,"Z":1024,"Half":4,"Sg":32,"Cand":2048},"dimensionLabels":{"B":"Tokens","R":"Residual streams","H":"Hidden width","A":"QA width","J":"Attention heads","D":"Head width","I":"Index heads","E":"Index width","F":"Expert width","V":"Experts scored","L":"Routes per token","Voc":"Vocabulary","W":"Window positions","T":"Selected positions","S":"History length","G":"Output groups","Z":"Group width","Half":"Pooled rows","Sg":"KV scale groups","Cand":"Candidate blocks"},"inputs":["tokens"],"outputs":["logits"],"parameters":["embedding_table","ngram_memory","final_norm_weight","vocab_weight"],"sources":[{"label":"Golden modules","path":"examples/dsv41/golden"},{"label":"Layer reference","path":"examples/dsv41/golden/layer_math.py"}]},"tensors":{"tokens":{"label":"Token IDs","dtype":"I32","kind":"activation","shape":["B"]},"embedding_table":{"label":"Embedding table","dtype":"BF16","kind":"parameter","shape":["Voc","H"]},"embed":{"label":"Embeddings","dtype":"BF16","kind":"activation","shape":["B","H"]},"streams":{"label":"Residual streams","dtype":"BF16","kind":"activation","shape":["B","R","H"]},"mix":{"label":"Mixing coefficients","dtype":"FP32","kind":"activation","shape":["B","R"]},"ngram_memory":{"label":"N-gram memory","dtype":"BF16","kind":"parameter"},"ngram_features":{"label":"Retrieved n-gram features","dtype":"BF16","kind":"activation","shape":["B","R","H"]},"residual":{"label":"Attention residual","dtype":"BF16","kind":"activation","shape":["B","R","H"]},"pre_gamma":{"label":"Attention RMS weight","dtype":"BF16","kind":"parameter","shape":["H"]},"mixed":{"label":"Mixed hidden","dtype":"BF16","kind":"activation","shape":["B","H"]},"hidden":{"label":"Normalized hidden","dtype":"BF16","kind":"activation","shape":["B","H"]},"attnPre":{"label":"Pre-expert mix","dtype":"FP32","kind":"activation","shape":["B","R"]},"post":{"label":"Post mix weights","dtype":"FP32","kind":"activation","shape":["B","R"]},"comb":{"label":"Residual mix matrix","dtype":"FP32","kind":"activation","shape":["B","R","R"]},"window0":{"label":"Prior window","dtype":"FP8","kind":"cache","supplied":true,"shape":["B","W","D"]},"kv_weight":{"label":"KV weight","dtype":"BF16","kind":"parameter","shape":["D","H"]},"kv_gamma":{"label":"KV RMS weight","dtype":"BF16","kind":"parameter","shape":["D"]},"qa_weight":{"label":"QA weight","dtype":"BF16","kind":"parameter","shape":["A","H"]},"qa_gamma":{"label":"QA RMS weight","dtype":"BF16","kind":"parameter","shape":["A"]},"q_weight":{"label":"Q weight","dtype":"BF16","kind":"parameter","shape":["J","D","A"]},"kv_proj":{"label":"KV projection","dtype":"BF16","kind":"activation","shape":["B","D"]},"kv_norm":{"label":"Normalized KV","dtype":"BF16","kind":"activation","shape":["B","D"]},"rotated_kv":{"label":"Rotated KV","dtype":"BF16","kind":"activation","shape":["B","D"]},"win":{"label":"Updated window","dtype":"FP8","kind":"activation","shape":["B","W","D"]},"qa_proj":{"label":"QA projection","dtype":"BF16","kind":"activation","shape":["B","A"]},"qa":{"label":"Normalized QA","dtype":"BF16","kind":"activation","shape":["B","A"]},"q_proj":{"label":"Q projection","dtype":"BF16","kind":"activation","shape":["B","J","D"]},"query":{"label":"Window queries","dtype":"BF16","kind":"activation","shape":["B","J","D"]},"sink":{"label":"Attention sink","dtype":"BF16","kind":"parameter","shape":["J"]},"ctx":{"label":"Attention heads","dtype":"BF16","kind":"activation","shape":["B","J","D"]},"oldkv":{"label":"Prior compressed KV","dtype":"FP4","kind":"cache","supplied":true,"shape":["S","D"]},"c2_kv_weight":{"label":"C2 KV weight","dtype":"BF16","kind":"parameter","shape":["D","H"]},"c2_gate_weight":{"label":"C2 gate weight","dtype":"BF16","kind":"parameter","shape":["H"]},"c2_gamma":{"label":"C2 RMS weight","dtype":"BF16","kind":"parameter","shape":["D"]},"c2_kv_proj":{"label":"C2 KV projection","dtype":"BF16","kind":"activation","shape":["B","D"]},"gate_logits":{"label":"Compression gate logits","dtype":"FP32","kind":"activation","shape":["B"]},"pool_weights":{"label":"Pooling weights","dtype":"FP32","kind":"activation","shape":["B"]},"pooled":{"label":"Pooled projection","dtype":"BF16","kind":"activation","shape":["Half","D"]},"pair":{"label":"Pooled latent","dtype":"BF16","kind":"activation","shape":["Half","D"]},"kv":{"label":"Compressed KV","dtype":"FP4","kind":"cache","shape":["S","D"]},"kscale":{"label":"KV group scales","dtype":"BF16","kind":"cache","shape":["S","Sg"]},"c1_kv_weight":{"label":"C1 KV weight","dtype":"BF16","kind":"parameter","shape":["D","H"]},"c1_gamma":{"label":"C1 RMS weight","dtype":"BF16","kind":"parameter","shape":["D"]},"c1_proj":{"label":"C1 projection","dtype":"BF16","kind":"activation","shape":["B","D"]},"latent":{"label":"Compressed latent","dtype":"BF16","kind":"activation","shape":["B","D"]},"history":{"label":"Historical index keys","dtype":"FP4","kind":"cache","supplied":true,"shape":["S","E"]},"index_weight":{"label":"Index weight projection","dtype":"BF16","kind":"parameter","shape":["I","H"]},"index_q_weight":{"label":"Index query weight","dtype":"BF16","kind":"parameter","shape":["I","E","A"]},"index_k_weight":{"label":"Index key weight","dtype":"BF16","kind":"parameter","shape":["E","D"]},"index_weights":{"label":"Index head weights","dtype":"BF16","kind":"activation","shape":["B","I"]},"index_q":{"label":"Index query","dtype":"BF16","kind":"activation","shape":["B","I","E"]},"index_q_rot":{"label":"Rotated index query","dtype":"BF16","kind":"activation","shape":["B","I","E"]},"index_k":{"label":"Index keys","dtype":"BF16","kind":"activation","shape":["B","E"]},"ids":{"label":"Selected positions","dtype":"I32","kind":"cache","shape":["B","T"]},"cand":{"label":"Candidate blocks","dtype":"I32","kind":"cache","shape":["B","Cand"]},"selected":{"label":"Retrieved records","dtype":"FP4","kind":"activation","shape":["B","T","D"]},"gathered":{"label":"Gathered records","dtype":"FP4","kind":"activation","shape":["B","T","D"]},"wo_a_weight":{"label":"Output projection A","dtype":"BF16","kind":"parameter","shape":["G","Z","J","D"]},"wo_b_weight":{"label":"Output projection B","dtype":"BF16","kind":"parameter","shape":["H","G","Z"]},"unrotated":{"label":"Unrotated heads","dtype":"BF16","kind":"activation","shape":["B","J","D"]},"wo_mid":{"label":"Output group projection","dtype":"BF16","kind":"activation","shape":["B","G","Z"]},"projected":{"label":"Projected attention","dtype":"BF16","kind":"activation","shape":["B","H"]},"moe_gamma":{"label":"Expert RMS weight","dtype":"BF16","kind":"parameter","shape":["H"]},"mixed_ffn":{"label":"Mixed expert input","dtype":"BF16","kind":"activation","shape":["B","H"]},"res2":{"label":"Saved residual","dtype":"BF16","kind":"activation","shape":["B","R","H"]},"ffnin":{"label":"Normalized expert input","dtype":"BF16","kind":"activation","shape":["B","H"]},"gate_weight":{"label":"Expert gate weight","dtype":"BF16","kind":"parameter","shape":["V","H"]},"expert_logits":{"label":"Expert logits","dtype":"FP32","kind":"activation","shape":["B","V"]},"route":{"label":"Route IDs","dtype":"I32","kind":"activation","shape":["B","L"]},"rw":{"label":"Route weights","dtype":"FP32","kind":"activation","shape":["B","L"]},"shared_up_weight":{"label":"Shared gate and up weight","dtype":"BF16","kind":"parameter","shape":[2,"F","H"]},"shared_down_weight":{"label":"Shared down weight","dtype":"BF16","kind":"parameter","shape":["H","F"]},"shared_planes":{"label":"Shared gate and up","dtype":"BF16","kind":"activation","shape":["B",2,"F"]},"shared_mid":{"label":"Shared SwiGLU output","dtype":"BF16","kind":"activation","shape":["B","F"]},"sharedY":{"label":"Shared expert output","dtype":"BF16","kind":"activation","shape":["B","H"]},"routed_up_weight":{"label":"Routed gate and up weight","dtype":"BF16","kind":"parameter","shape":[2,"F","H"]},"routed_down_weight":{"label":"Routed down weight","dtype":"BF16","kind":"parameter","shape":["H","F"]},"routed_planes":{"label":"Routed gate and up","dtype":"BF16","kind":"activation","shape":["B","L",2,"F"]},"routed_mid":{"label":"Routed SwiGLU output","dtype":"BF16","kind":"activation","shape":["B","L","F"]},"routedY":{"label":"Routed expert rows","dtype":"BF16","kind":"activation","shape":["B","L","H"]},"routed_mix":{"label":"Weighted routed rows","dtype":"BF16","kind":"activation","shape":["B","L","H"]},"combined":{"label":"Combined expert output","dtype":"BF16","kind":"activation","shape":["B","H"]},"out":{"label":"Updated residual streams","dtype":"BF16","kind":"activation","shape":["B","R","H"]},"nextmix":{"label":"Next mixing coefficients","dtype":"FP32","kind":"activation","shape":["B","R"]},"final_norm_weight":{"label":"Final RMS weight","dtype":"BF16","kind":"parameter","shape":["H"]},"collapsed":{"label":"Collapsed streams","dtype":"BF16","kind":"activation","shape":["B","H"]},"final":{"label":"Final hidden","dtype":"BF16","kind":"activation","shape":["B","H"]},"vocab_weight":{"label":"Vocabulary weight","dtype":"BF16","kind":"parameter","shape":["Voc","H"]},"logits":{"label":"Vocabulary logits","dtype":"FP32","kind":"activation","shape":["B","Voc"]}},"operators":{"input":{"name":"Token embeddings","summary":"Look up a hidden row for each token id.","inputs":["tokens","embedding_table"],"outputs":["embed"],"steps":[{"name":"Embedding lookup","inputs":["tokens","embedding_table"],"outputs":["embed"]}],"sources":[{"label":"Input fixture","path":"examples/dsv41/golden/mhc.py"}]},"initMix":{"name":"Initialize residual streams","summary":"Repeat the embedding across residual streams and set the initial mix.","inputs":["embed"],"outputs":["streams","mix"],"steps":[{"name":"Broadcast embedding to streams","inputs":["embed"],"outputs":["streams"]},{"name":"Initialize mixing coefficients","inputs":[],"outputs":["mix"]}],"sources":[{"label":"Stream mix","path":"examples/dsv41/golden/mix.py"}]},"engram":{"name":"Engram","summary":"Apply learned n-gram features to the residual streams.","inputs":["streams","tokens","ngram_memory"],"outputs":["residual"],"steps":[{"name":"Retrieve n-gram features","inputs":["tokens","ngram_memory"],"outputs":["ngram_features"]},{"name":"Apply features to residual streams","inputs":["streams","ngram_features"],"outputs":["residual"]}]},"pre":{"name":"Pre-attention mix","summary":"Mix the residual streams, then normalize the attention input.","inputs":["residual","mix","pre_gamma"],"outputs":["hidden","attnPre","post","comb"],"steps":[{"name":"Mix streams before attention","inputs":["residual","mix"],"outputs":["mixed","attnPre","post","comb"]},{"name":"RMSNorm","inputs":["mixed","pre_gamma"],"outputs":["hidden"]}],"sources":[{"label":"hc_qa","path":"examples/dsv41/operators/hc_qa/golden.py"}]},"window":{"name":"Queries and window","summary":"Project QA and Q, and rotate the new KV rows into this layer's window.","inputs":["hidden","window0","kv_weight","kv_gamma","qa_weight","qa_gamma","q_weight"],"outputs":["qa","query","win"],"steps":[{"name":"Project KV","inputs":["hidden","kv_weight"],"outputs":["kv_proj"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["D"]}},{"name":"RMSNorm KV","inputs":["kv_proj","kv_gamma"],"outputs":["kv_norm"]},{"name":"Rotate KV","inputs":["kv_norm"],"outputs":["rotated_kv"]},{"name":"Pack window","inputs":["rotated_kv","window0"],"outputs":["win"]},{"name":"Project QA","inputs":["hidden","qa_weight"],"outputs":["qa_proj"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["A"]}},{"name":"RMSNorm QA","inputs":["qa_proj","qa_gamma"],"outputs":["qa"]},{"name":"Project Q","inputs":["qa","q_weight"],"outputs":["q_proj"],"compute":{"kind":"gemm","m":["B"],"k":["A"],"n":["J","D"]}},{"name":"Rotate Q","inputs":["q_proj"],"outputs":["query"]}],"sources":[{"label":"hc_qa","path":"examples/dsv41/operators/hc_qa/golden.py"},{"label":"qa_norm","path":"examples/dsv41/operators/qa_norm/golden.py"},{"label":"window_qkv","path":"examples/dsv41/operators/window_qkv/golden.py"},{"label":"window_cache","path":"examples/dsv41/operators/window_cache/golden.py"}]},"swa":{"name":"Sliding-window attention","summary":"Attend over this layer's window and include the sink.","inputs":["query","win","sink"],"outputs":["ctx"],"steps":[{"name":"Attend over the window","inputs":["query","win","sink"],"outputs":["ctx"],"compute":{"kind":"gemm","m":["B","J"],"k":["D"],"n":["W"],"copies":2}}],"sources":[{"label":"swa","path":"examples/dsv41/operators/swa/golden.py"}]},"c2":{"name":"Pair compressor","summary":"Pool token pairs into a compressed cache and keep the pooled latent.","inputs":["hidden","oldkv","c2_kv_weight","c2_gate_weight","c2_gamma"],"outputs":["pair","kv","kscale"],"steps":[{"name":"Project compressor KV","inputs":["hidden","c2_kv_weight"],"outputs":["c2_kv_proj"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["D"]}},{"name":"Project compression gate","inputs":["hidden","c2_gate_weight"],"outputs":["gate_logits"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":[1]}},{"name":"Softmax pooling weights","inputs":["gate_logits"],"outputs":["pool_weights"]},{"name":"Pool pairs","inputs":["c2_kv_proj","pool_weights"],"outputs":["pooled"]},{"name":"RMSNorm compressed latent","inputs":["pooled","c2_gamma"],"outputs":["pair"]},{"name":"Update compressed cache","inputs":["pair","oldkv"],"outputs":["kv","kscale"]}],"sources":[{"label":"c2_compressor","path":"examples/dsv41/operators/c2_compressor/golden.py"},{"label":"c2_retrieval","path":"examples/dsv41/operators/c2_retrieval/golden.py"}]},"c1":{"name":"Token compressor","summary":"Write one compressed record per token.","inputs":["hidden","oldkv","c1_kv_weight","c1_gamma"],"outputs":["latent","kv","kscale"],"steps":[{"name":"Project latent","inputs":["hidden","c1_kv_weight"],"outputs":["c1_proj"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["D"]}},{"name":"RMSNorm latent","inputs":["c1_proj","c1_gamma"],"outputs":["latent"]},{"name":"Update compressed cache","inputs":["latent","oldkv"],"outputs":["kv","kscale"]}],"sources":[{"label":"c1_compressor","path":"examples/dsv41/operators/c1_compressor/golden.py"},{"label":"c1_index_qw","path":"examples/dsv41/operators/c1_index_qw/golden.py"},{"label":"c1_retrieval","path":"examples/dsv41/operators/c1_retrieval/golden.py"}]},"qw2":{"name":"C2 index selection","summary":"Score the pooled latent against index history and keep the selected positions.","inputs":["qa","hidden","pair","history","index_weight","index_q_weight","index_k_weight"],"outputs":["ids"],"steps":[{"name":"Project index weights","inputs":["hidden","index_weight"],"outputs":["index_weights"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["I"]}},{"name":"Project index query","inputs":["qa","index_q_weight"],"outputs":["index_q"],"compute":{"kind":"gemm","m":["B"],"k":["A"],"n":["I","E"]}},{"name":"Rotate index query","inputs":["index_q"],"outputs":["index_q_rot"]},{"name":"Project index keys","inputs":["pair","index_k_weight"],"outputs":["index_k"],"compute":{"kind":"gemm","m":["Half"],"k":["D"],"n":["E"]}},{"name":"Select positions","inputs":["index_q_rot","index_weights","index_k","history"],"outputs":["ids"],"compute":{"kind":"gemm","m":["B","I"],"k":["E"],"n":["S"]}}],"sources":[{"label":"c2_index_qw","path":"examples/dsv41/operators/c2_index_qw/golden.py"},{"label":"c2_retrieval","path":"examples/dsv41/operators/c2_retrieval/golden.py"}]},"li":{"name":"Lightning indexer","summary":"Select positions from the per-token latent and publish candidate blocks.","inputs":["qa","hidden","latent","history","index_weight","index_q_weight","index_k_weight"],"outputs":["ids","cand"],"steps":[{"name":"Project index weights","inputs":["hidden","index_weight"],"outputs":["index_weights"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["I"]}},{"name":"Project index query","inputs":["qa","index_q_weight"],"outputs":["index_q"],"compute":{"kind":"gemm","m":["B"],"k":["A"],"n":["I","E"]}},{"name":"Rotate index query","inputs":["index_q"],"outputs":["index_q_rot"]},{"name":"Project index keys","inputs":["latent","index_k_weight"],"outputs":["index_k"],"compute":{"kind":"gemm","m":["B"],"k":["D"],"n":["E"]}},{"name":"Select positions and candidate blocks","inputs":["index_q_rot","index_weights","index_k","history"],"outputs":["ids","cand"],"compute":{"kind":"gemm","m":["B","I"],"k":["E"],"n":["S"]}}],"sources":[{"label":"q","path":"examples/dsv41/operators/q/golden.py"},{"label":"weights","path":"examples/dsv41/operators/weights/golden.py"},{"label":"k","path":"examples/dsv41/operators/k/golden.py"},{"label":"qli","path":"examples/dsv41/operators/qli/golden.py"}]},"reindex":{"name":"Reindex candidates","summary":"Rescore the candidate blocks and publish new positions.","inputs":["qa","hidden","history","cand","index_weight","index_q_weight"],"outputs":["ids"],"steps":[{"name":"Project index weights","inputs":["hidden","index_weight"],"outputs":["index_weights"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["I"]}},{"name":"Project index query","inputs":["qa","index_q_weight"],"outputs":["index_q"],"compute":{"kind":"gemm","m":["B"],"k":["A"],"n":["I","E"]}},{"name":"Rotate index query","inputs":["index_q"],"outputs":["index_q_rot"]},{"name":"Rescore candidate blocks","inputs":["index_q_rot","index_weights","history","cand"],"outputs":["ids"],"compute":{"kind":"gemm","m":["B","I"],"k":["E"],"n":[8,"Cand"]}}],"sources":[{"label":"c1_reindex_qw","path":"examples/dsv41/operators/c1_reindex_qw/golden.py"},{"label":"c1_reindex_fa","path":"examples/dsv41/operators/c1_reindex_fa/golden.py"}]},"reuse2":{"name":"Reuse C2 selections","summary":"Gather compressed records at the positions selected earlier.","inputs":["ids","kv","kscale"],"outputs":["selected"],"steps":[{"name":"Gather selected cache records","inputs":["ids","kv","kscale"],"outputs":["selected"]}],"sources":[{"label":"c2_reuse_fa","path":"examples/dsv41/operators/c2_reuse_fa/golden.py"}]},"reuse1":{"name":"Reuse C1 selections","summary":"Gather compressed records at the positions selected earlier.","inputs":["ids","kv","kscale"],"outputs":["selected"],"steps":[{"name":"Gather selected cache records","inputs":["ids","kv","kscale"],"outputs":["selected"]}],"sources":[{"label":"c1_reuse_fa","path":"examples/dsv41/operators/c1_reuse_fa/golden.py"}]},"sparse_build":{"name":"Sparse attention","summary":"Attend over this layer's window and the records just selected.","inputs":["query","win","ids","kv","kscale","sink"],"outputs":["ctx"],"steps":[{"name":"Gather records by position","inputs":["ids","kv","kscale"],"outputs":["gathered"]},{"name":"Attend over window and retrieved records","inputs":["query","win","gathered","sink"],"outputs":["ctx"],"compute":{"kind":"gemm","m":["B","J"],"k":["D"],"n":["W"],"copies":2,"nSum":["T"]}}]},"sparse_reuse":{"name":"Sparse attention","summary":"Attend over this layer's window and the retrieved records.","inputs":["query","win","selected","sink"],"outputs":["ctx"],"steps":[{"name":"Attend over window and retrieved records","inputs":["query","win","selected","sink"],"outputs":["ctx"],"compute":{"kind":"gemm","m":["B","J"],"k":["D"],"n":["W"],"copies":2,"nSum":["T"]}}]},"wo":{"name":"Output projection","summary":"Undo the query rotation and project the heads back to the hidden width.","inputs":["ctx","wo_a_weight","wo_b_weight"],"outputs":["projected"],"steps":[{"name":"Inverse rotate heads","inputs":["ctx"],"outputs":["unrotated"]},{"name":"Project output groups","inputs":["unrotated","wo_a_weight"],"outputs":["wo_mid"],"compute":{"kind":"gemm","m":["B"],"k":["J","D"],"n":["Z"]}},{"name":"Project hidden width","inputs":["wo_mid","wo_b_weight"],"outputs":["projected"],"compute":{"kind":"gemm","m":["B"],"k":["G","Z"],"n":["H"]}}],"sources":[{"label":"wo_input","path":"examples/dsv41/operators/wo_input/golden.py"},{"label":"wo_projection","path":"examples/dsv41/operators/wo_projection/golden.py"}]},"residual":{"name":"Post-attention mix","summary":"Mix attention into the residual streams and normalize the expert input.","inputs":["residual","projected","attnPre","post","comb","moe_gamma"],"outputs":["res2","ffnin"],"steps":[{"name":"Mix attention into residual streams","inputs":["residual","projected","post","comb"],"outputs":["res2"]},{"name":"Mix before experts","inputs":["res2","attnPre"],"outputs":["mixed_ffn"]},{"name":"RMSNorm","inputs":["mixed_ffn","moe_gamma"],"outputs":["ffnin"]}],"sources":[{"label":"hc_ffn","path":"examples/dsv41/operators/hc_ffn/golden.py"}]},"router":{"name":"Expert gate","summary":"Score every expert and keep the routed set for each token.","inputs":["ffnin","gate_weight"],"outputs":["route","rw"],"steps":[{"name":"Project expert logits","inputs":["ffnin","gate_weight"],"outputs":["expert_logits"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["V"]}},{"name":"Select routes","inputs":["expert_logits"],"outputs":["route","rw"]}],"sources":[{"label":"gate","path":"examples/dsv41/operators/gate/golden.py"}]},"shared":{"name":"Shared expert","summary":"Run the shared feed-forward on every token.","inputs":["ffnin","shared_up_weight","shared_down_weight"],"outputs":["sharedY"],"steps":[{"name":"Gate and up projection","inputs":["ffnin","shared_up_weight"],"outputs":["shared_planes"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["F"],"copies":2}},{"name":"SwiGLU","inputs":["shared_planes"],"outputs":["shared_mid"]},{"name":"Down projection","inputs":["shared_mid","shared_down_weight"],"outputs":["sharedY"],"compute":{"kind":"gemm","m":["B"],"k":["F"],"n":["H"]}}],"sources":[{"label":"ffn","path":"examples/dsv41/operators/ffn/golden.py"}]},"routed":{"name":"Routed experts","summary":"Run the selected experts on their routed rows.","inputs":["ffnin","route","routed_up_weight","routed_down_weight"],"outputs":["routedY"],"steps":[{"name":"Gate and up projection","inputs":["ffnin","route","routed_up_weight"],"outputs":["routed_planes"],"compute":{"kind":"gemm","m":["B","L"],"k":["H"],"n":["F"],"copies":2}},{"name":"SwiGLU","inputs":["routed_planes"],"outputs":["routed_mid"]},{"name":"Down projection","inputs":["routed_mid","routed_down_weight"],"outputs":["routedY"],"compute":{"kind":"gemm","m":["B","L"],"k":["F"],"n":["H"]}}],"sources":[{"label":"ffn","path":"examples/dsv41/operators/ffn/golden.py"}]},"exit":{"name":"Combine and residual","summary":"Add the shared and weighted routed outputs, then update the residual streams.","inputs":["res2","rw","sharedY","routedY"],"outputs":["out","nextmix"],"steps":[{"name":"Weight routed rows","inputs":["routedY","rw"],"outputs":["routed_mix"]},{"name":"Add shared expert","inputs":["routed_mix","sharedY"],"outputs":["combined"]},{"name":"Mix into residual streams","inputs":["res2","combined"],"outputs":["out","nextmix"]}]},"finalMix":{"name":"Collapse streams","summary":"Mix the residual streams and apply the final normalization.","inputs":["out","nextmix","final_norm_weight"],"outputs":["final"],"steps":[{"name":"Mix residual streams","inputs":["out","nextmix"],"outputs":["collapsed"]},{"name":"Final RMSNorm","inputs":["collapsed","final_norm_weight"],"outputs":["final"]}],"sources":[{"label":"Stream mix","path":"examples/dsv41/golden/mix.py"}]},"head":{"name":"Vocabulary projection","summary":"Project the final hidden rows across the vocabulary.","inputs":["final","vocab_weight"],"outputs":["logits"],"steps":[{"name":"Vocabulary projection","inputs":["final","vocab_weight"],"outputs":["logits"],"compute":{"kind":"gemm","m":["B"],"k":["H"],"n":["Voc"]}}],"sources":[{"label":"lm_head","path":"examples/dsv41/operators/lm_head/golden.py"}]}},"families":{"Input":{"title":"Token embedding","operators":["input","initMix"],"sources":[{"label":"Input fixture","path":"examples/dsv41/golden/mhc.py"}]},"SWA":{"title":"Sliding-window attention","operators":["pre","window","swa","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l0_swa","path":"examples/dsv41/layers/l0_swa/golden.py"}]},"SWA-Engram":{"title":"Sliding-window attention with Engram","operators":["engram","pre","window","swa","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l0_swa","path":"examples/dsv41/layers/l0_swa/golden.py"}]},"C2S-Full":{"title":"Pair-compressed cache build and selection","operators":["pre","window","c2","qw2","sparse_build","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l2_c2_full","path":"examples/dsv41/layers/l2_c2_full/golden.py"}],"operatorSources":{"sparse_build":[{"label":"c2_retrieval","path":"examples/dsv41/operators/c2_retrieval/golden.py"}]}},"C2S-Full-Engram":{"title":"Pair-compressed cache build with Engram","operators":["engram","pre","window","c2","qw2","sparse_build","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l2_c2_full","path":"examples/dsv41/layers/l2_c2_full/golden.py"}],"operatorSources":{"sparse_build":[{"label":"c2_retrieval","path":"examples/dsv41/operators/c2_retrieval/golden.py"}]}},"C2F":{"title":"Pair-compressed cache reuse","operators":["pre","window","reuse2","sparse_reuse","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l3_c2_reuse","path":"examples/dsv41/layers/l3_c2_reuse/golden.py"}],"operatorSources":{"sparse_reuse":[{"label":"c2_reuse_fa","path":"examples/dsv41/operators/c2_reuse_fa/golden.py"}]}},"C1KS":{"title":"Per-token cache build and selection","operators":["pre","window","c1","li","sparse_build","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l20_c1_full","path":"examples/dsv41/layers/l20_c1_full/golden.py"},{"label":"Indexer front end","path":"examples/dsv41/layers/li_frontend/golden.py"}],"operatorSources":{"sparse_build":[{"label":"c1_retrieval","path":"examples/dsv41/operators/c1_retrieval/golden.py"}]}},"C1S":{"title":"Per-token cache reindexing","operators":["pre","window","reindex","sparse_build","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l24_c1_reindex","path":"examples/dsv41/layers/l24_c1_reindex/golden.py"}],"operatorSources":{"sparse_build":[{"label":"c1_reindex_fa","path":"examples/dsv41/operators/c1_reindex_fa/golden.py"}]}},"C1F":{"title":"Per-token cache reuse","operators":["pre","window","reuse1","sparse_reuse","wo","residual","router","shared","routed","exit"],"sources":[{"label":"l25_c1_reuse","path":"examples/dsv41/layers/l25_c1_reuse/golden.py"}],"operatorSources":{"sparse_reuse":[{"label":"c1_reuse_fa","path":"examples/dsv41/operators/c1_reuse_fa/golden.py"}]}},"Output":{"title":"Vocabulary projection head","operators":["finalMix","head"],"sources":[{"label":"lm_head","path":"examples/dsv41/layers/lm_head/golden.py"}]}},"layers":[{"id":"input","label":"Input","family":"Input","bindings":{}},{"id":"L0","label":"L0","family":"SWA","bindings":{"mix":"input.mix","residual":"input.streams"}},{"id":"L1","label":"L1","family":"SWA-Engram","bindings":{"mix":"L0.nextmix","streams":"L0.out"}},{"id":"L2","label":"L2","family":"C2S-Full","bindings":{"mix":"L1.nextmix","residual":"L1.out"}},{"id":"L3","label":"L3","family":"C2F","bindings":{"mix":"L2.nextmix","residual":"L2.out","kv":"L2.kv","kscale":"L2.kscale","ids":"L2.ids"}},{"id":"L4","label":"L4","family":"C2F","bindings":{"mix":"L3.nextmix","residual":"L3.out","kv":"L2.kv","kscale":"L2.kscale","ids":"L2.ids"}},{"id":"L5","label":"L5","family":"C2F","bindings":{"mix":"L4.nextmix","residual":"L4.out","kv":"L2.kv","kscale":"L2.kscale","ids":"L2.ids"}},{"id":"L6","label":"L6","family":"C2F","bindings":{"mix":"L5.nextmix","residual":"L5.out","kv":"L2.kv","kscale":"L2.kscale","ids":"L2.ids"}},{"id":"L7","label":"L7","family":"C2F","bindings":{"mix":"L6.nextmix","residual":"L6.out","kv":"L2.kv","kscale":"L2.kscale","ids":"L2.ids"}},{"id":"L8","label":"L8","family":"C2S-Full","bindings":{"mix":"L7.nextmix","residual":"L7.out"}},{"id":"L9","label":"L9","family":"C2F","bindings":{"mix":"L8.nextmix","residual":"L8.out","kv":"L8.kv","kscale":"L8.kscale","ids":"L8.ids"}},{"id":"L10","label":"L10","family":"C2F","bindings":{"mix":"L9.nextmix","residual":"L9.out","kv":"L8.kv","kscale":"L8.kscale","ids":"L8.ids"}},{"id":"L11","label":"L11","family":"C2F","bindings":{"mix":"L10.nextmix","residual":"L10.out","kv":"L8.kv","kscale":"L8.kscale","ids":"L8.ids"}},{"id":"L12","label":"L12","family":"C2F","bindings":{"mix":"L11.nextmix","residual":"L11.out","kv":"L8.kv","kscale":"L8.kscale","ids":"L8.ids"}},{"id":"L13","label":"L13","family":"C2F","bindings":{"mix":"L12.nextmix","residual":"L12.out","kv":"L8.kv","kscale":"L8.kscale","ids":"L8.ids"}},{"id":"L14","label":"L14","family":"C2S-Full-Engram","bindings":{"mix":"L13.nextmix","streams":"L13.out"}},{"id":"L15","label":"L15","family":"C2F","bindings":{"mix":"L14.nextmix","residual":"L14.out","kv":"L14.kv","kscale":"L14.kscale","ids":"L14.ids"}},{"id":"L16","label":"L16","family":"C2F","bindings":{"mix":"L15.nextmix","residual":"L15.out","kv":"L14.kv","kscale":"L14.kscale","ids":"L14.ids"}},{"id":"L17","label":"L17","family":"C2F","bindings":{"mix":"L16.nextmix","residual":"L16.out","kv":"L14.kv","kscale":"L14.kscale","ids":"L14.ids"}},{"id":"L18","label":"L18","family":"C2F","bindings":{"mix":"L17.nextmix","residual":"L17.out","kv":"L14.kv","kscale":"L14.kscale","ids":"L14.ids"}},{"id":"L19","label":"L19","family":"C2F","bindings":{"mix":"L18.nextmix","residual":"L18.out","kv":"L14.kv","kscale":"L14.kscale","ids":"L14.ids"}},{"id":"L20","label":"L20","family":"C1KS","bindings":{"mix":"L19.nextmix","residual":"L19.out"}},{"id":"L21","label":"L21","family":"C1F","bindings":{"mix":"L20.nextmix","residual":"L20.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L20.ids"}},{"id":"L22","label":"L22","family":"C1F","bindings":{"mix":"L21.nextmix","residual":"L21.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L20.ids"}},{"id":"L23","label":"L23","family":"C1F","bindings":{"mix":"L22.nextmix","residual":"L22.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L20.ids"}},{"id":"L24","label":"L24","family":"C1S","bindings":{"mix":"L23.nextmix","residual":"L23.out","kv":"L20.kv","kscale":"L20.kscale","cand":"L20.cand"}},{"id":"L25","label":"L25","family":"C1F","bindings":{"mix":"L24.nextmix","residual":"L24.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L24.ids"}},{"id":"L26","label":"L26","family":"C1F","bindings":{"mix":"L25.nextmix","residual":"L25.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L24.ids"}},{"id":"L27","label":"L27","family":"C1F","bindings":{"mix":"L26.nextmix","residual":"L26.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L24.ids"}},{"id":"L28","label":"L28","family":"C1S","bindings":{"mix":"L27.nextmix","residual":"L27.out","kv":"L20.kv","kscale":"L20.kscale","cand":"L20.cand"}},{"id":"L29","label":"L29","family":"C1F","bindings":{"mix":"L28.nextmix","residual":"L28.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L28.ids"}},{"id":"L30","label":"L30","family":"C1F","bindings":{"mix":"L29.nextmix","residual":"L29.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L28.ids"}},{"id":"L31","label":"L31","family":"C1F","bindings":{"mix":"L30.nextmix","residual":"L30.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L28.ids"}},{"id":"L32","label":"L32","family":"C1S","bindings":{"mix":"L31.nextmix","residual":"L31.out","kv":"L20.kv","kscale":"L20.kscale","cand":"L20.cand"}},{"id":"L33","label":"L33","family":"C1F","bindings":{"mix":"L32.nextmix","residual":"L32.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L32.ids"}},{"id":"L34","label":"L34","family":"C1F","bindings":{"mix":"L33.nextmix","residual":"L33.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L32.ids"}},{"id":"L35","label":"L35","family":"C1F","bindings":{"mix":"L34.nextmix","residual":"L34.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L32.ids"}},{"id":"L36","label":"L36","family":"C1S","bindings":{"mix":"L35.nextmix","residual":"L35.out","kv":"L20.kv","kscale":"L20.kscale","cand":"L20.cand"}},{"id":"L37","label":"L37","family":"C1F","bindings":{"mix":"L36.nextmix","residual":"L36.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L36.ids"}},{"id":"L38","label":"L38","family":"C1F","bindings":{"mix":"L37.nextmix","residual":"L37.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L36.ids"}},{"id":"L39","label":"L39","family":"C1F","bindings":{"mix":"L38.nextmix","residual":"L38.out","kv":"L20.kv","kscale":"L20.kscale","ids":"L36.ids"}},{"id":"output","label":"Output","family":"Output","bindings":{"out":"L39.out","nextmix":"L39.nextmix"}}]},"die":{"format":"wse-deployment","version":1,"deployment":"dsv41-die","revision":"18c9a399","displayName":"DSv4.1 120-core die","parts":{"hardware":{"packages":[{"id":"die","reticles":[{"id":"R0","rows":5,"columns":6,"sites":[{"row":0,"column":0,"core":"c0"},{"row":0,"column":1,"core":"c1"},{"row":0,"column":2,"core":"c2"},{"row":0,"column":3,"core":"c3"},{"row":0,"column":4,"core":"c4"},{"row":0,"column":5,"core":"c5"},{"row":1,"column":0,"core":"c6"},{"row":1,"column":1,"core":"c7"},{"row":1,"column":2,"core":"c8"},{"row":1,"column":3,"core":"c9"},{"row":1,"column":4,"core":"c10"},{"row":1,"column":5,"core":"c11"},{"row":2,"column":0,"core":"c12"},{"row":2,"column":1,"core":"c13"},{"row":2,"column":2,"core":"c14"},{"row":2,"column":3,"core":"c15"},{"row":2,"column":4,"core":"c16"},{"row":2,"column":5,"core":"c17"},{"row":3,"column":0,"core":"c18"},{"row":3,"column":1,"core":"c19"},{"row":3,"column":2,"core":"c20"},{"row":3,"column":3,"core":"c21"},{"row":3,"column":4,"core":"c22"},{"row":3,"column":5,"core":"c23"},{"row":4,"column":0,"core":"c24"},{"row":4,"column":1,"core":"c25"},{"row":4,"column":2,"core":"c26"},{"row":4,"column":3,"core":"c27"},{"row":4,"column":4,"core":"c28"},{"row":4,"column":5,"core":"c29"}]},{"id":"R1","rows":5,"columns":6,"sites":[{"row":0,"column":0,"core":"c30"},{"row":0,"column":1,"core":"c31"},{"row":0,"column":2,"core":"c32"},{"row":0,"column":3,"core":"c33"},{"row":0,"column":4,"core":"c34"},{"row":0,"column":5,"core":"c35"},{"row":1,"column":0,"core":"c36"},{"row":1,"column":1,"core":"c37"},{"row":1,"column":2,"core":"c38"},{"row":1,"column":3,"core":"c39"},{"row":1,"column":4,"core":"c40"},{"row":1,"column":5,"core":"c41"},{"row":2,"column":0,"core":"c42"},{"row":2,"column":1,"core":"c43"},{"row":2,"column":2,"core":"c44"},{"row":2,"column":3,"core":"c45"},{"row":2,"column":4,"core":"c46"},{"row":2,"column":5,"core":"c47"},{"row":3,"column":0,"core":"c48"},{"row":3,"column":1,"core":"c49"},{"row":3,"column":2,"core":"c50"},{"row":3,"column":3,"core":"c51"},{"row":3,"column":4,"core":"c52"},{"row":3,"column":5,"core":"c53"},{"row":4,"column":0,"core":"c54"},{"row":4,"column":1,"core":"c55"},{"row":4,"column":2,"core":"c56"},{"row":4,"column":3,"core":"c57"},{"row":4,"column":4,"core":"c58"},{"row":4,"column":5,"core":"c59"}]},{"id":"R2","rows":5,"columns":6,"sites":[{"row":0,"column":0,"core":"c60"},{"row":0,"column":1,"core":"c61"},{"row":0,"column":2,"core":"c62"},{"row":0,"column":3,"core":"c63"},{"row":0,"column":4,"core":"c64"},{"row":0,"column":5,"core":"c65"},{"row":1,"column":0,"core":"c66"},{"row":1,"column":1,"core":"c67"},{"row":1,"column":2,"core":"c68"},{"row":1,"column":3,"core":"c69"},{"row":1,"column":4,"core":"c70"},{"row":1,"column":5,"core":"c71"},{"row":2,"column":0,"core":"c72"},{"row":2,"column":1,"core":"c73"},{"row":2,"column":2,"core":"c74"},{"row":2,"column":3,"core":"c75"},{"row":2,"column":4,"core":"c76"},{"row":2,"column":5,"core":"c77"},{"row":3,"column":0,"core":"c78"},{"row":3,"column":1,"core":"c79"},{"row":3,"column":2,"core":"c80"},{"row":3,"column":3,"core":"c81"},{"row":3,"column":4,"core":"c82"},{"row":3,"column":5,"core":"c83"},{"row":4,"column":0,"core":"c84"},{"row":4,"column":1,"core":"c85"},{"row":4,"column":2,"core":"c86"},{"row":4,"column":3,"core":"c87"},{"row":4,"column":4,"core":"c88"},{"row":4,"column":5,"core":"c89"}]},{"id":"R3","rows":5,"columns":6,"sites":[{"row":0,"column":0,"core":"c90"},{"row":0,"column":1,"core":"c91"},{"row":0,"column":2,"core":"c92"},{"row":0,"column":3,"core":"c93"},{"row":0,"column":4,"core":"c94"},{"row":0,"column":5,"core":"c95"},{"row":1,"column":0,"core":"c96"},{"row":1,"column":1,"core":"c97"},{"row":1,"column":2,"core":"c98"},{"row":1,"column":3,"core":"c99"},{"row":1,"column":4,"core":"c100"},{"row":1,"column":5,"core":"c101"},{"row":2,"column":0,"core":"c102"},{"row":2,"column":1,"core":"c103"},{"row":2,"column":2,"core":"c104"},{"row":2,"column":3,"core":"c105"},{"row":2,"column":4,"core":"c106"},{"row":2,"column":5,"core":"c107"},{"row":3,"column":0,"core":"c108"},{"row":3,"column":1,"core":"c109"},{"row":3,"column":2,"core":"c110"},{"row":3,"column":3,"core":"c111"},{"row":3,"column":4,"core":"c112"},{"row":3,"column":5,"core":"c113"},{"row":4,"column":0,"core":"c114"},{"row":4,"column":1,"core":"c115"},{"row":4,"column":2,"core":"c116"},{"row":4,"column":3,"core":"c117"},{"row":4,"column":4,"core":"c118"},{"row":4,"column":5,"core":"c119"}]}]}]}}},"pkg":{"format":"wse-deployment","version":1,"deployment":"wse-lite-package","revision":"1","displayName":"WSE-lite · guide package","parts":{"hardware":{"namespace":"pv690-guide","nodes":[{"id":"wse-lite","kind":"chip"},{"id":"R0","kind":"reticle","parent":"wse-lite"},{"id":"R1","kind":"reticle","parent":"wse-lite"},{"id":"R2","kind":"reticle","parent":"wse-lite"},{"id":"R3","kind":"reticle","parent":"wse-lite"},{"id":"io-left","kind":"io-die","parent":"wse-lite"},{"id":"io-right","kind":"io-die","parent":"wse-lite"}],"memory":[{"id":"bailu","owner":"wse-lite","accessibleBy":["wse-lite"],"domain":"Bailu","capacityB":"64000000000"}],"links":[],"packages":[{"chip":"wse-lite","columns":2,"packageSramBytes":"22000000000","l1BytesPerCore":"142000000","reference":"Programming WSE-lite §§2.1, 6.7 · PV690 V100 · rounded nominal values","reticles":[{"id":"R0","rows":6,"columns":7,"physical":40,"enabled":36,"logicDies":1,"sramDies":4,"sites":[]},{"id":"R1","rows":6,"columns":7,"physical":40,"enabled":36,"logicDies":1,"sramDies":4,"sites":[]},{"id":"R2","rows":6,"columns":7,"physical":40,"enabled":36,"logicDies":1,"sramDies":4,"sites":[]},{"id":"R3","rows":6,"columns":7,"physical":40,"enabled":36,"logicDies":1,"sramDies":4,"sites":[]}],"bailu":{"region":"bailu","options":[{"capacityB":"64000000000","bandwidthTBs":1.28},{"capacityB":"128000000000","bandwidthTBs":2.56}]},"ioSides":{"left":"io-left","right":"io-right"},"interconnect":"SIO/CLINK between reticles · CLINK to I/O dies","nocRate":"7.84 TB/s at 32 AIC under the byte/s interpretation in guide table 9; original unit uncertain."}]}}},"map":{"L0.exit":0,"L0.pre":0,"L0.residual":0,"L0.routed":0,"L0.router":0,"L0.shared":1,"L0.swa":2,"L0.window":3,"L0.wo":4,"L1.engram":0,"L1.exit":0,"L1.pre":0,"L1.residual":0,"L1.routed":0,"L1.router":0,"L1.shared":1,"L1.swa":2,"L1.window":3,"L1.wo":4,"L10.exit":0,"L10.pre":0,"L10.residual":0,"L10.reuse2":2,"L10.routed":0,"L10.router":0,"L10.shared":1,"L10.sparse_reuse":2,"L10.window":3,"L10.wo":4,"L11.exit":0,"L11.pre":0,"L11.residual":0,"L11.reuse2":2,"L11.routed":0,"L11.router":0,"L11.shared":1,"L11.sparse_reuse":2,"L11.window":3,"L11.wo":4,"L12.exit":0,"L12.pre":0,"L12.residual":0,"L12.reuse2":2,"L12.routed":0,"L12.router":0,"L12.shared":1,"L12.sparse_reuse":2,"L12.window":3,"L12.wo":4,"L13.exit":0,"L13.pre":0,"L13.residual":0,"L13.reuse2":2,"L13.routed":0,"L13.router":0,"L13.shared":1,"L13.sparse_reuse":2,"L13.window":3,"L13.wo":4,"L14.c2":0,"L14.engram":0,"L14.exit":0,"L14.pre":0,"L14.qw2":3,"L14.residual":0,"L14.routed":0,"L14.router":0,"L14.shared":1,"L14.sparse_build":3,"L14.window":3,"L14.wo":4,"L15.exit":0,"L15.pre":0,"L15.residual":0,"L15.reuse2":2,"L15.routed":0,"L15.router":0,"L15.shared":1,"L15.sparse_reuse":2,"L15.window":3,"L15.wo":4,"L16.exit":0,"L16.pre":0,"L16.residual":0,"L16.reuse2":2,"L16.routed":0,"L16.router":0,"L16.shared":1,"L16.sparse_reuse":2,"L16.window":3,"L16.wo":4,"L17.exit":0,"L17.pre":0,"L17.residual":0,"L17.reuse2":2,"L17.routed":0,"L17.router":0,"L17.shared":1,"L17.sparse_reuse":2,"L17.window":3,"L17.wo":4,"L18.exit":0,"L18.pre":0,"L18.residual":0,"L18.reuse2":2,"L18.routed":0,"L18.router":0,"L18.shared":1,"L18.sparse_reuse":2,"L18.window":3,"L18.wo":4,"L19.exit":0,"L19.pre":0,"L19.residual":0,"L19.reuse2":2,"L19.routed":0,"L19.router":0,"L19.shared":1,"L19.sparse_reuse":2,"L19.window":3,"L19.wo":4,"L2.c2":0,"L2.exit":0,"L2.pre":0,"L2.qw2":3,"L2.residual":0,"L2.routed":0,"L2.router":0,"L2.shared":1,"L2.sparse_build":3,"L2.window":3,"L2.wo":4,"L20.c1":0,"L20.exit":0,"L20.li":3,"L20.pre":0,"L20.residual":0,"L20.routed":0,"L20.router":0,"L20.shared":1,"L20.sparse_build":3,"L20.window":3,"L20.wo":4,"L21.exit":0,"L21.pre":0,"L21.residual":0,"L21.reuse1":2,"L21.routed":0,"L21.router":0,"L21.shared":1,"L21.sparse_reuse":2,"L21.window":3,"L21.wo":4,"L22.exit":0,"L22.pre":0,"L22.residual":0,"L22.reuse1":2,"L22.routed":0,"L22.router":0,"L22.shared":1,"L22.sparse_reuse":2,"L22.window":3,"L22.wo":4,"L23.exit":0,"L23.pre":0,"L23.residual":0,"L23.reuse1":2,"L23.routed":0,"L23.router":0,"L23.shared":1,"L23.sparse_reuse":2,"L23.window":3,"L23.wo":4,"L24.exit":0,"L24.pre":0,"L24.reindex":3,"L24.residual":0,"L24.routed":0,"L24.router":0,"L24.shared":1,"L24.sparse_build":3,"L24.window":3,"L24.wo":4,"L25.exit":0,"L25.pre":0,"L25.residual":0,"L25.reuse1":2,"L25.routed":0,"L25.router":0,"L25.shared":1,"L25.sparse_reuse":2,"L25.window":3,"L25.wo":4,"L26.exit":0,"L26.pre":0,"L26.residual":0,"L26.reuse1":2,"L26.routed":0,"L26.router":0,"L26.shared":1,"L26.sparse_reuse":2,"L26.window":3,"L26.wo":4,"L27.exit":0,"L27.pre":0,"L27.residual":0,"L27.reuse1":2,"L27.routed":0,"L27.router":0,"L27.shared":1,"L27.sparse_reuse":2,"L27.window":3,"L27.wo":4,"L28.exit":0,"L28.pre":0,"L28.reindex":3,"L28.residual":0,"L28.routed":0,"L28.router":0,"L28.shared":1,"L28.sparse_build":3,"L28.window":3,"L28.wo":4,"L29.exit":0,"L29.pre":0,"L29.residual":0,"L29.reuse1":2,"L29.routed":0,"L29.router":0,"L29.shared":1,"L29.sparse_reuse":2,"L29.window":3,"L29.wo":4,"L3.exit":0,"L3.pre":0,"L3.residual":0,"L3.reuse2":2,"L3.routed":0,"L3.router":0,"L3.shared":1,"L3.sparse_reuse":2,"L3.window":3,"L3.wo":4,"L30.exit":0,"L30.pre":0,"L30.residual":0,"L30.reuse1":2,"L30.routed":0,"L30.router":0,"L30.shared":1,"L30.sparse_reuse":2,"L30.window":3,"L30.wo":4,"L31.exit":0,"L31.pre":0,"L31.residual":0,"L31.reuse1":2,"L31.routed":0,"L31.router":0,"L31.shared":1,"L31.sparse_reuse":2,"L31.window":3,"L31.wo":4,"L32.exit":0,"L32.pre":0,"L32.reindex":3,"L32.residual":0,"L32.routed":0,"L32.router":0,"L32.shared":1,"L32.sparse_build":3,"L32.window":3,"L32.wo":4,"L33.exit":0,"L33.pre":0,"L33.residual":0,"L33.reuse1":2,"L33.routed":0,"L33.router":0,"L33.shared":1,"L33.sparse_reuse":2,"L33.window":3,"L33.wo":4,"L34.exit":0,"L34.pre":0,"L34.residual":0,"L34.reuse1":2,"L34.routed":0,"L34.router":0,"L34.shared":1,"L34.sparse_reuse":2,"L34.window":3,"L34.wo":4,"L35.exit":0,"L35.pre":0,"L35.residual":0,"L35.reuse1":2,"L35.routed":0,"L35.router":0,"L35.shared":1,"L35.sparse_reuse":2,"L35.window":3,"L35.wo":4,"L36.exit":0,"L36.pre":0,"L36.reindex":3,"L36.residual":0,"L36.routed":0,"L36.router":0,"L36.shared":1,"L36.sparse_build":3,"L36.window":3,"L36.wo":4,"L37.exit":0,"L37.pre":0,"L37.residual":0,"L37.reuse1":2,"L37.routed":0,"L37.router":0,"L37.shared":1,"L37.sparse_reuse":2,"L37.window":3,"L37.wo":4,"L38.exit":0,"L38.pre":0,"L38.residual":0,"L38.reuse1":2,"L38.routed":0,"L38.router":0,"L38.shared":1,"L38.sparse_reuse":2,"L38.window":3,"L38.wo":4,"L39.exit":0,"L39.pre":0,"L39.residual":0,"L39.reuse1":2,"L39.routed":0,"L39.router":0,"L39.shared":1,"L39.sparse_reuse":2,"L39.window":3,"L39.wo":4,"L4.exit":0,"L4.pre":0,"L4.residual":0,"L4.reuse2":2,"L4.routed":0,"L4.router":0,"L4.shared":1,"L4.sparse_reuse":2,"L4.window":3,"L4.wo":4,"L5.exit":0,"L5.pre":0,"L5.residual":0,"L5.reuse2":2,"L5.routed":0,"L5.router":0,"L5.shared":1,"L5.sparse_reuse":2,"L5.window":3,"L5.wo":4,"L6.exit":0,"L6.pre":0,"L6.residual":0,"L6.reuse2":2,"L6.routed":0,"L6.router":0,"L6.shared":1,"L6.sparse_reuse":2,"L6.window":3,"L6.wo":4,"L7.exit":0,"L7.pre":0,"L7.residual":0,"L7.reuse2":2,"L7.routed":0,"L7.router":0,"L7.shared":1,"L7.sparse_reuse":2,"L7.window":3,"L7.wo":4,"L8.c2":0,"L8.exit":0,"L8.pre":0,"L8.qw2":3,"L8.residual":0,"L8.routed":0,"L8.router":0,"L8.shared":1,"L8.sparse_build":3,"L8.window":3,"L8.wo":4,"L9.exit":0,"L9.pre":0,"L9.residual":0,"L9.reuse2":2,"L9.routed":0,"L9.router":0,"L9.shared":1,"L9.sparse_reuse":2,"L9.window":3,"L9.wo":4,"input.initMix":0,"input.input":0,"output.finalMix":0,"output.head":3},"groups":[["c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","c10","c11","c12","c13","c14","c15","c16","c17","c18","c19","c20","c21","c22","c23","c24","c25","c26","c27","c28","c29","c30","c31","c32","c33","c34","c35","c36","c37","c38","c39","c40","c41","c42","c43","c44","c45","c46","c47","c48","c49","c50","c51","c52","c53","c54","c55","c56","c57","c58","c59","c60","c61","c62","c63","c64","c65","c66","c67","c68","c69","c70","c71","c72","c73","c74","c75","c76","c77","c78","c79"],["c80","c81","c82","c83","c84","c85","c86","c87","c88","c89","c90","c91","c92","c93","c94","c95","c96","c97","c98","c99","c100","c101","c102","c103","c104","c105","c106","c107","c108","c109","c110","c111","c112","c113","c114","c115","c116","c117","c118","c119"],["c0","c6","c12","c18","c24","c1","c7","c13","c19","c25","c3","c9","c15","c21","c27","c4","c10","c16","c22","c28","c30","c36","c42","c48","c54","c31","c37","c43","c49","c55","c33","c39","c45","c51","c57","c34","c40","c46","c52","c58","c60","c66","c72","c78","c84","c61","c67","c73","c79","c85","c63","c69","c75","c81","c87","c64","c70","c76","c82","c88","c90","c96","c102","c108","c114","c91","c97","c103","c109","c115","c93","c99","c105","c111","c117","c94","c100","c106","c112","c118"],["c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","c10","c11","c12","c13","c14","c15","c16","c17","c18","c19","c20","c21","c22","c23","c24","c25","c26","c27","c28","c29","c30","c31","c32","c33","c34","c35","c36","c37","c38","c39","c40","c41","c42","c43","c44","c45","c46","c47","c48","c49","c50","c51","c52","c53","c54","c55","c56","c57","c58","c59","c60","c61","c62","c63","c64","c65","c66","c67","c68","c69","c70","c71","c72","c73","c74","c75","c76","c77","c78","c79","c80","c81","c82","c83","c84","c85","c86","c87","c88","c89","c90","c91","c92","c93","c94","c95","c96","c97","c98","c99","c100","c101","c102","c103","c104","c105","c106","c107","c108","c109","c110","c111","c112","c113","c114","c115","c116","c117","c118","c119"],["c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","c10","c11","c12","c13","c14","c15","c16","c17","c18","c19","c20","c21","c22","c23","c24","c25","c26","c27","c28","c29","c30","c31","c32","c33","c34","c35","c36","c37","c38","c39","c40","c41","c42","c43","c44","c45","c46","c47","c48","c49","c50","c51","c52","c53","c54","c55","c56","c57","c58","c59","c60","c61","c62","c63"]]}
