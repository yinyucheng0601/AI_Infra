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

  function computeSramProfile(modelDoc, deployDoc, opts = {}) {
    const quantMode = opts.quantMode || 'fp8'; // 'fp8' (deployment) | 'bf16' (golden)
    const hwScale = Number(opts.hwScale) || 128;
    const limitMB = Number(opts.limitMB) || 128;
    const warnMB = opts.warnMB != null ? Number(opts.warnMB) : Math.min(100, limitMB * 0.82);
    const dims = modelDoc?.model?.dimensions || {};
    const totalExperts = dims.V || 384;
    const perChipExperts = Math.max(1, Math.ceil(totalExperts / hwScale));
    const G = dims.G || 8;

    const cores = {};
    for (let i = 0; i < 120; i++) {
      const id = `c${i}`;
      cores[id] = {
        id,
        index: i,
        reticle: `R${Math.floor(i / 30)}`,
        row: Math.floor((i % 30) / 6),
        col: (i % 30) % 6,
        weightB: 0,
        cacheB: 0,
        actByLayer: {},
        portMap: new Map() // port -> { port, label, kind, bytes, layers: Set }
      };
    }

    const tensorEntries = Object.entries(deployDoc?.tensors || {});
    for (const [tid, entry] of tensorEntries) {
      const parts = tid.split('.');
      const port = parts[parts.length - 1];
      const layerId = /^L\d+$/.test(parts[0]) ? parts[0] : 'IO';
      const spec = modelDoc?.tensors?.[port] || modelDoc?.tensors?.[tid];
      if (!spec || !spec.shape) continue;
      let resolved;
      try {
        resolved = spec.shape.map(p => (typeof p === 'number' ? p : dims[p]));
        if (resolved.some(v => !Number.isFinite(v) || v < 1)) continue;
      } catch {
        continue;
      }

      let bits = DTYPE_BITS[spec.dtype] || 16;
      if (quantMode === 'fp8' && spec.kind === 'parameter' && bits === 16 && resolved.length >= 2) {
        bits = 8;
      }
      let totalB = Math.ceil(resolved.reduce((a, b) => a * b, 1) * bits / 8);
      if (port === 'wo_a_weight') totalB = Math.ceil(totalB / G);
      if (port === 'routed_up_weight' || port === 'routed_down_weight') totalB *= perChipExperts;

      const coreList = entry.cores || [];
      if (!coreList.length) continue;
      const isSharded = (entry.split && entry.split.length > 0) || spec.kind === 'parameter' || spec.kind === 'cache';
      const perCoreB = isSharded ? Math.ceil(totalB / coreList.length) : totalB;
      const kind = spec.kind === 'parameter' ? 'parameter' : (spec.kind === 'cache' ? 'cache' : 'activation');

      for (const cid of coreList) {
        const c = cores[cid];
        if (!c) continue;
        if (kind === 'parameter') c.weightB += perCoreB;
        else if (kind === 'cache') c.cacheB += perCoreB;
        else c.actByLayer[layerId] = (c.actByLayer[layerId] || 0) + perCoreB;

        if (kind !== 'activation') {
          let pm = c.portMap.get(port);
          if (!pm) {
            pm = { port, label: spec.label || port, kind, bytes: 0, layers: new Set() };
            c.portMap.set(port, pm);
          }
          pm.bytes += perCoreB;
          pm.layers.add(layerId);
        }
      }
    }

    const byCore = new Map();
    const list = [];
    const reticles = { R0: [], R1: [], R2: [], R3: [] };
    let sumMB = 0;
    let overCount = 0;
    let warnCount = 0;
    let over100Count = 0;
    let over128Count = 0;
    let over142Count = 0;

    for (let i = 0; i < 120; i++) {
      const c = cores[`c${i}`];
      let actPeakB = 0;
      let actPeakLayer = 'L0';
      for (const [lid, b] of Object.entries(c.actByLayer)) {
        if (b > actPeakB) { actPeakB = b; actPeakLayer = lid; }
      }
      const totalB = c.weightB + c.cacheB + actPeakB;
      const totalMB = totalB / 1048576;
      const weightMB = c.weightB / 1048576;
      const cacheMB = c.cacheB / 1048576;
      const actPeakMB = actPeakB / 1048576;
      const ratio = totalMB / limitMB;
      const status = totalMB > limitMB ? 'over' : (totalMB > warnMB ? 'warn' : 'ok');

      if (status === 'over') overCount++;
      else if (status === 'warn') warnCount++;
      if (totalMB > 100) over100Count++;
      if (totalMB > 128) over128Count++;
      if (totalMB > 142) over142Count++;
      sumMB += totalMB;

      const contributors = [...c.portMap.values()]
        .map(pm => ({
          port: pm.port,
          label: pm.label,
          kind: pm.kind,
          bytes: pm.bytes,
          mb: pm.bytes / 1048576,
          layerCount: pm.layers.size,
          share: totalB > 0 ? pm.bytes / totalB : 0
        }))
        .sort((a, b) => b.bytes - a.bytes);
      if (actPeakB > 0) {
        contributors.push({
          port: 'activation_peak',
          label: `峰值激活 (${actPeakLayer})`,
          kind: 'activation',
          bytes: actPeakB,
          mb: actPeakMB,
          layerCount: 1,
          share: totalB > 0 ? actPeakB / totalB : 0
        });
        contributors.sort((a, b) => b.bytes - a.bytes);
      }

      const item = {
        id: c.id,
        index: c.index,
        reticle: c.reticle,
        row: c.row,
        col: c.col,
        weightB: c.weightB,
        cacheB: c.cacheB,
        actPeakB,
        actPeakLayer,
        totalB,
        weightMB,
        cacheMB,
        actPeakMB,
        totalMB,
        ratio,
        overMB: Math.max(0, totalMB - limitMB),
        status,
        contributors: contributors.slice(0, 7)
      };
      byCore.set(c.id, item);
      list.push(item);
      if (reticles[c.reticle]) reticles[c.reticle].push(item);
    }

    const sorted = [...list].sort((a, b) => b.totalMB - a.totalMB);
    const reticleStats = Object.entries(reticles).map(([rid, arr]) => {
      const maxItem = arr.reduce((m, x) => (!m || x.totalMB > m.totalMB ? x : m), null);
      const avg = arr.length ? arr.reduce((s, x) => s + x.totalMB, 0) / arr.length : 0;
      return {
        id: rid,
        maxMB: maxItem ? maxItem.totalMB : 0,
        maxCore: maxItem ? maxItem.id : 'c0',
        avgMB: avg,
        overCount: arr.filter(x => x.status === 'over').length,
        warnCount: arr.filter(x => x.status === 'warn').length
      };
    });

    return {
      quantMode,
      hwScale,
      perChipExperts,
      limitMB,
      warnMB,
      byCore,
      list,
      sorted,
      maxCore: sorted[0] || null,
      minCore: sorted[sorted.length - 1] || null,
      avgMB: list.length ? sumMB / list.length : 0,
      overCount,
      warnCount,
      okCount: list.length - overCount - warnCount,
      over100Count,
      over128Count,
      over142Count,
      reticleStats
    };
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
    sourceLinks,
    computeSramProfile
  };
})();
window.WseAtlasEngine = WseAtlasEngine;
