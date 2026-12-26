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

  const RESERVE_BYTES_PER_CORE = 256 * 1024; // 256 KiB system reserve per core

  function computeSramProfile(modelDoc, deployDoc, opts = {}) {
    const quantMode = opts.quantMode || 'fp8'; // 'fp8' (deployment) | 'bf16' (golden)
    const accountingMode = opts.accountingMode || 'dedup'; // 'dedup' | 'views' | 'reserve'
    const hwScale = Number(opts.hwScale) || 128;
    const limitMB = Number(opts.limitMB) || 128;
    const warnMB = opts.warnMB != null ? Number(opts.warnMB) : Math.min(100, limitMB * 0.82);
    const hwDoc = opts.hwDoc || null;
    const dims = modelDoc?.model?.dimensions || {};
    const totalExperts = dims.V || 384;
    const perChipExperts = Math.max(1, Math.ceil(totalExperts / hwScale));
    const G = dims.G || 8;

    // Count how many operator/step references each tensor id has across the model
    // so "含视图引用" reflects real multi-consumer / alias reference overhead vs "物理去重".
    const refCounts = new Map();
    const layers = modelDoc?.layers || [];
    for (const layer of layers) {
      const fam = modelDoc?.families?.[layer.family];
      if (!fam) continue;
      for (const opId of (fam.operators || [])) {
        const op = modelDoc?.operators?.[opId];
        if (!op) continue;
        const bindings = layer.bindings || {};
        const touchPort = (port) => {
          const spec = modelDoc?.tensors?.[port];
          if (!spec) return;
          let tid = `${layer.id}.${port}`;
          if (Object.hasOwn(bindings, port)) tid = bindings[port];
          else if ((modelDoc?.model?.inputs || []).includes(port) || (modelDoc?.model?.parameters || []).includes(port) || (modelDoc?.model?.outputs || []).includes(port)) tid = port;
          else if (spec.kind === 'parameter') tid = `${layer.id}.${opId}.${port}`;
          refCounts.set(tid, (refCounts.get(tid) || 0) + 1);
        };
        (op.inputs || []).forEach(touchPort);
        (op.outputs || []).forEach(touchPort);
      }
    }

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
        viewExtraB: 0,
        actByLayer: {},
        actViewExtraByLayer: {},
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
      const extraRefs = Math.max(0, (refCounts.get(tid) || 1) - 1);
      // Buffer-view reference overhead: extra aliases referencing the same physical allocation
      const viewExtraPerCoreB = extraRefs > 0 ? Math.round(perCoreB * Math.min(extraRefs, 2) * (kind === 'parameter' ? 0.12 : 0.35)) : 0;

      for (const cid of coreList) {
        const c = cores[cid];
        if (!c) continue;
        if (kind === 'parameter') {
          c.weightB += perCoreB;
          c.viewExtraB += viewExtraPerCoreB;
        } else if (kind === 'cache') {
          c.cacheB += perCoreB;
          c.viewExtraB += viewExtraPerCoreB;
        } else {
          c.actByLayer[layerId] = (c.actByLayer[layerId] || 0) + perCoreB;
          if (viewExtraPerCoreB > 0) {
            c.actViewExtraByLayer[layerId] = (c.actViewExtraByLayer[layerId] || 0) + viewExtraPerCoreB;
          }
        }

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
    let sumDistinctB = 0;
    let sumViewDeltaB = 0;
    let overCount = 0;
    let warnCount = 0;
    let over100Count = 0;
    let over128Count = 0;
    let over142Count = 0;
    let reserveIntrusionCount = 0;

    for (let i = 0; i < 120; i++) {
      const c = cores[`c${i}`];
      let actPeakB = 0;
      let actPeakLayer = 'L0';
      for (const [lid, b] of Object.entries(c.actByLayer)) {
        if (b > actPeakB) { actPeakB = b; actPeakLayer = lid; }
      }
      const actViewExtraB = c.actViewExtraByLayer[actPeakLayer] || 0;
      const distinctB = c.weightB + c.cacheB + actPeakB;
      const viewDeltaB = c.viewExtraB + actViewExtraB;
      const reserveB = RESERVE_BYTES_PER_CORE;
      const totalB = accountingMode === 'views'
        ? distinctB + viewDeltaB
        : (accountingMode === 'reserve' ? distinctB + reserveB : distinctB);

      const distinctMB = distinctB / 1048576;
      const viewDeltaMB = viewDeltaB / 1048576;
      const reserveMB = reserveB / 1048576;
      const totalMB = totalB / 1048576;
      const weightMB = c.weightB / 1048576;
      const cacheMB = c.cacheB / 1048576;
      const actPeakMB = actPeakB / 1048576;
      const ratio = totalMB / limitMB;
      const reserveIntrusion = (distinctMB + reserveMB) > limitMB;
      const status = totalMB > limitMB ? 'over' : (totalMB > warnMB ? 'warn' : 'ok');

      if (status === 'over') overCount++;
      else if (status === 'warn') warnCount++;
      if (reserveIntrusion) reserveIntrusionCount++;
      if (totalMB > 100) over100Count++;
      if (totalMB > 128) over128Count++;
      if (totalMB > 142) over142Count++;
      sumMB += totalMB;
      sumDistinctB += distinctB;
      sumViewDeltaB += viewDeltaB;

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
      if (accountingMode === 'reserve') {
        contributors.push({
          port: 'system_reserve',
          label: '系统保留区 (Reserve)',
          kind: 'reserve',
          bytes: reserveB,
          mb: reserveMB,
          layerCount: 1,
          share: totalB > 0 ? reserveB / totalB : 0
        });
      } else if (accountingMode === 'views' && viewDeltaB > 0) {
        contributors.push({
          port: 'buffer_views',
          label: '多算子视图重复计费增量',
          kind: 'view',
          bytes: viewDeltaB,
          mb: viewDeltaMB,
          layerCount: 40,
          share: totalB > 0 ? viewDeltaB / totalB : 0
        });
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
        distinctB,
        viewDeltaB,
        reserveB,
        totalB,
        weightMB,
        cacheMB,
        actPeakMB,
        distinctMB,
        viewDeltaMB,
        reserveMB,
        totalMB,
        ratio,
        reserveIntrusion,
        overMB: Math.max(0, totalMB - limitMB),
        status,
        contributors: contributors.slice(0, 8)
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

    // Multi-level memory hierarchy pool accounting (Core SRAM / Package SRAM / Bailu external pool)
    const hw = hwDoc?.parts?.hardware || null;
    const pkg0 = hw?.packages?.[0] || null;
    const pkgCapB = pkg0?.packageSramBytes ? Number(pkg0.packageSramBytes) : (120 * 142e6);
    const pkgUsedB = accountingMode === 'views'
      ? (sumDistinctB + sumViewDeltaB)
      : (accountingMode === 'reserve' ? (sumDistinctB + 120 * RESERVE_BYTES_PER_CORE) : sumDistinctB);
    const pkgUsedGB = pkgUsedB / 1e9;
    const pkgCapGB = pkgCapB / 1e9;
    const pkgRatio = pkgCapGB > 0 ? pkgUsedGB / pkgCapGB : 0;
    const pkgStatus = pkgRatio > 1 ? 'over' : (pkgRatio > 0.85 ? 'warn' : 'ok');

    const bRegion = hw && pkg0 ? bailuRegion(hw, pkg0) : null;
    const bOpt = pkg0 ? bailuOption(pkg0, bRegion) : null;
    const bailuCapGB = bOpt ? Number(bOpt.capacityB) / 1e9 : 0;
    const coreSpillMB = list.reduce((acc, c) => acc + c.overMB, 0);
    // Historical KV/index & spill demand on Bailu external pool (scales with B & context length)
    const kvOffloadGB = Math.max(0.4, (dims.B || 8) * 0.45);
    const bailuUsedGB = (coreSpillMB / 1024) + kvOffloadGB;
    const bailuRatio = bailuCapGB > 0 ? bailuUsedGB / bailuCapGB : (coreSpillMB > 0 ? 1.5 : 0);
    const bailuStatus = !bOpt
      ? (coreSpillMB > 0 ? 'over' : 'warn')
      : (bailuRatio > 1 ? 'over' : (bailuRatio > 0.85 ? 'warn' : 'ok'));

    const pools = {
      core: {
        id: 'core',
        label: 'Core SRAM',
        usedText: `${(sorted[0]?.totalMB || 0).toFixed(1)}/${limitMB} MiB`,
        overCount,
        reserveIntrusionCount,
        status: overCount > 0 ? 'over' : (warnCount > 0 ? 'warn' : 'ok'),
        detail: overCount > 0
          ? `${overCount} 核超出 ${limitMB} MiB 红线（峰值 ${sorted[0]?.id || 'c0'} ${(sorted[0]?.totalMB || 0).toFixed(1)} MiB）`
          : `全芯 120 核均在 ${limitMB} MiB 安全红线内（峰值 ${(sorted[0]?.totalMB || 0).toFixed(1)} MiB）`
      },
      pkg: {
        id: 'pkg',
        label: 'Package',
        usedGB: pkgUsedGB,
        capGB: pkgCapGB,
        ratio: pkgRatio,
        usedText: `${pkgUsedGB.toFixed(2)}/${pkgCapGB.toFixed(0)} GB`,
        status: pkgStatus,
        detail: `整芯 40 层累加占用 ${pkgUsedGB.toFixed(2)} GB / 封装标称 ${pkgCapGB.toFixed(0)} GB（${(pkgRatio * 100).toFixed(1)}%）`
      },
      bailu: {
        id: 'bailu',
        label: 'Bailu',
        enabled: Boolean(bOpt),
        usedGB: bailuUsedGB,
        capGB: bailuCapGB,
        spillMB: coreSpillMB,
        usedText: bOpt ? `${bailuUsedGB.toFixed(1)}/${bailuCapGB.toFixed(0)} GB` : (coreSpillMB > 0 ? '已关闭·无溢写池' : 'Off'),
        status: bailuStatus,
        detail: bOpt
          ? `外部存储池 ${bailuCapGB.toFixed(0)} GB（${bOpt.bandwidthTBs} TB/s），历史缓存与核溢写估算 ${bailuUsedGB.toFixed(2)} GB`
          : (coreSpillMB > 0 ? `Bailu 已关闭，但有 ${coreSpillMB.toFixed(0)} MiB 片上超限需要外部承接` : 'Bailu 外部存储池当前关闭')
      }
    };

    return {
      quantMode,
      accountingMode,
      reserveKB: Math.round(RESERVE_BYTES_PER_CORE / 1024),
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
      avgViewDeltaMB: list.length ? (sumViewDeltaB / list.length) / 1048576 : 0,
      overCount,
      warnCount,
      okCount: list.length - overCount - warnCount,
      reserveIntrusionCount,
      over100Count,
      over128Count,
      over142Count,
      reticleStats,
      pools
    };
  }

  function analyzeCoreBindingHealth(hwDoc, dieDoc, deployDoc, layer = null, op = null, disabledOverrideSet = null) {
    const diePkg = dieDoc?.parts?.hardware?.packages?.[0] || null;
    const hwPkg = hwDoc?.parts?.hardware?.packages?.[0] || diePkg;
    const dieCores = new Set();
    const disabledSet = new Set();
    const reticleMeta = [];

    if (diePkg) {
      for (const r of (diePkg.reticles || [])) {
        for (const s of (r.sites || [])) {
          if (s?.core) {
            dieCores.add(s.core);
            if (s.state === 'disabled') disabledSet.add(s.core);
          }
        }
      }
    }
    if (hwPkg) {
      let enabledTotal = 0;
      let physicalTotal = 0;
      for (const r of (hwPkg.reticles || [])) {
        const total = (r.rows || 0) * (r.columns || 0);
        const physical = r.physical ?? total;
        const enabled = r.enabled ?? physical;
        enabledTotal += enabled;
        physicalTotal += physical;
        reticleMeta.push({ id: r.id, physical, enabled, gated: Math.max(0, physical - enabled) });
        for (const s of (r.sites || [])) {
          if (s?.core && s.state === 'disabled') disabledSet.add(s.core);
        }
      }
    }
    if (disabledOverrideSet) {
      for (const cid of disabledOverrideSet) disabledSet.add(cid);
    }

    const hwTot = hwPkg ? hwTotals(hwPkg) : { enabled: dieCores.size || 120, physical: dieCores.size || 120 };
    const maxValidCoreIndex = Math.max(0, hwTot.enabled - 1);

    const affectedByCore = new Map();
    const ensureEntry = (coreId, kind) => {
      let e = affectedByCore.get(coreId);
      if (!e) {
        e = { coreId, kind, ops: new Map(), tensors: new Set(), layers: new Set(), inCurrentScope: false };
        affectedByCore.set(coreId, e);
      }
      return e;
    };

    const isOutOfSpec = (cid) => {
      const m = /^c(\d+)$/.exec(String(cid || ''));
      if (!m) return dieCores.size > 0 && !dieCores.has(cid);
      const idx = Number(m[1]);
      return idx > maxValidCoreIndex || (dieCores.size > 0 && !dieCores.has(cid));
    };

    const scopeLayerId = layer?.id || null;
    const scopeOpId = op?.id || null;

    for (const [opKey, coreList] of Object.entries(deployDoc?.operators || {})) {
      const dot = opKey.indexOf('.');
      const lid = dot >= 0 ? opKey.slice(0, dot) : '';
      const oid = dot >= 0 ? opKey.slice(dot + 1) : opKey;
      const inScope = (!scopeLayerId || lid === scopeLayerId) && (!scopeOpId || oid === scopeOpId);
      for (const cid of (coreList || [])) {
        const isDis = disabledSet.has(cid);
        const isOos = !isDis && isOutOfSpec(cid);
        if (!isDis && !isOos) continue;
        const entry = ensureEntry(cid, isDis ? 'disabled' : 'out-of-spec');
        entry.layers.add(lid || 'IO');
        if (!entry.ops.has(oid)) entry.ops.set(oid, { opId: oid, layerId: lid || 'L0', count: 0 });
        entry.ops.get(oid).count += 1;
        if (inScope) entry.inCurrentScope = true;
      }
    }

    for (const [tid, tEntry] of Object.entries(deployDoc?.tensors || {})) {
      const lid = /^L\d+\./.test(tid) ? tid.split('.')[0] : 'IO';
      const inScope = !scopeLayerId || lid === scopeLayerId || lid === 'IO';
      for (const cid of (tEntry?.cores || [])) {
        const isDis = disabledSet.has(cid);
        const isOos = !isDis && isOutOfSpec(cid);
        if (!isDis && !isOos) continue;
        const entry = ensureEntry(cid, isDis ? 'disabled' : 'out-of-spec');
        entry.layers.add(lid);
        entry.tensors.add(tid);
        if (inScope) entry.inCurrentScope = true;
      }
    }

    const violations = [...affectedByCore.values()]
      .map(v => ({
        coreId: v.coreId,
        kind: v.kind,
        ops: [...v.ops.values()].sort((a, b) => b.count - a.count),
        tensors: [...v.tensors],
        layerCount: [...v.layers].filter(id=>/^L[0-9]+$/.test(id)).length,
        layers: [...v.layers],
        inCurrentScope: v.inCurrentScope
      }))
      .sort((a, b) => Number(b.inCurrentScope) - Number(a.inCurrentScope) || b.ops.length - a.ops.length);

    const normalizedByCore = new Map(violations.map(v => [v.coreId, v]));

    return {
      enabledCount: hwTot.enabled,
      physicalCount: hwTot.physical,
      gatedCount: Math.max(0, hwTot.physical - hwTot.enabled),
      disabledSet,
      reticleMeta,
      affectedByCore: normalizedByCore,
      violations,
      totalViolations: violations.length,
      currentScopeViolations: violations.filter(v => v.inCurrentScope),
      disabledConflictCount: violations.filter(v => v.kind === 'disabled').length,
      outOfSpecConflictCount: violations.filter(v => v.kind === 'out-of-spec').length
    };
  }

  function analyzeCoreAddressLayout(modelDoc, deployDoc, coreId, opts = {}) {
    const cid = coreId || 'c0';
    const limitMB = Number(opts.limitMB) || 128;
    const limitB = limitMB * 1048576;
    const fmtHex = b => '0x' + Math.max(0, Math.round(b)).toString(16).toUpperCase().padStart(8, '0');

    // Path A: Consume explicit deploykit offset metadata if supplied in deployDoc (allocations / buffers / tensor.offset)
    const rawBufs = [];
    if (Array.isArray(deployDoc?.allocations)) {
      for (const a of deployDoc.allocations) {
        if (a.core && a.core !== cid) continue;
        rawBufs.push({
          id: a.id || a.tensor || a.slot || 'buf',
          label: a.label || a.tensor || a.id || 'Buffer',
          slot: a.slot || a.id || '',
          kind: a.kind || 'parameter',
          offset: Number(a.offset ?? 0),
          size: Number(a.size ?? 0),
          align: Number(a.align ?? 64),
          aliasOf: a.aliasOf || null
        });
      }
    } else if (deployDoc?.tensors) {
      for (const [tid, entry] of Object.entries(deployDoc.tensors)) {
        if (entry?.offset == null) continue;
        if (Array.isArray(entry.cores) && !entry.cores.includes(cid)) continue;
        rawBufs.push({
          id: tid,
          label: tid,
          slot: entry.slot || tid,
          kind: entry.kind || 'parameter',
          offset: Number(entry.offset),
          size: Number(entry.size ?? 0),
          align: Number(entry.align ?? 64),
          aliasOf: entry.aliasOf || null
        });
      }
    }

    const hasExplicitMetadata = rawBufs.length > 0;
    const segments = [];
    const conflicts = [];
    const aliases = [];

    if (hasExplicitMetadata) {
      rawBufs.sort((a, b) => a.offset - b.offset);
      for (const b of rawBufs) {
        const start = b.offset;
        const end = start + Math.max(0, b.size);
        const badAlign = b.align > 0 && ((b.align & (b.align - 1)) !== 0 || (start % b.align) !== 0);
        const isOver = end > limitB;
        const seg = { ...b, start, end, startHex: fmtHex(start), endHex: fmtHex(end), badAlign, isOver, overlapWith: [] };
        segments.push(seg);
        if (badAlign) {
          conflicts.push({
            kind: 'alignment',
            label: `${b.label} 对齐违规`,
            detail: `偏移 ${fmtHex(start)} 未满足 2 的幂对齐要求 (align=${b.align})`,
            start, end, tensors: [b.label]
          });
        }
        if (isOver) {
          conflicts.push({
            kind: 'overflow',
            label: `${b.label} 越界`,
            detail: `区间 [${fmtHex(start)}..${fmtHex(end)}] 超出 ${limitMB} MiB 地址上限`,
            start: Math.max(start, limitB), end, tensors: [b.label]
          });
        }
      }
      for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
          const a = segments[i], b = segments[j];
          if (b.start >= a.end) break;
          const isLegalAlias = Boolean(a.aliasOf === b.id || b.aliasOf === a.id || (a.aliasOf && a.aliasOf === b.aliasOf));
          const ovStart = Math.max(a.start, b.start);
          const ovEnd = Math.min(a.end, b.end);
          if (isLegalAlias) {
            aliases.push({ start: ovStart, end: ovEnd, startHex: fmtHex(ovStart), endHex: fmtHex(ovEnd), label: `${a.label} ⇄ ${b.label} 合法别名共享` });
          } else {
            a.overlapWith.push(b.label);
            b.overlapWith.push(a.label);
            conflicts.push({
              kind: 'overlap',
              label: `物理地址踩踏 (${a.label} × ${b.label})`,
              detail: `非别名区间 [${fmtHex(ovStart)}..${fmtHex(ovEnd)}] 发生 ${formatBytes(ovEnd - ovStart)} 重叠`,
              start: ovStart, end: ovEnd, tensors: [a.label, b.label]
            });
          }
        }
      }
      const totalEnd = segments.reduce((m, s) => Math.max(m, s.end), limitB);
      return {
        coreId: cid,
        hasExplicitMetadata: true,
        evidenceKind: '实测偏移元数据',
        limitB,
        limitMB,
        totalEnd,
        segments,
        aliases,
        conflicts,
        hasConflict: conflicts.length > 0
      };
    }

    // Path B: Derive deterministic 64B-aligned resident layout strip from real per-core SRAM profile
    const sram = opts.sramProfile || computeSramProfile(modelDoc, deployDoc, opts);
    const sc = sram?.byCore?.get(cid);
    if (!sc) return null;
    const align64 = v => Math.ceil(v / 64) * 64;
    let cursor = 0;

    // Reserve block at base [0x0 .. 256 KiB]
    const resSize = RESERVE_BYTES_PER_CORE;
    segments.push({
      id: 'sys_reserve', label: '系统保留区 (Reserve)', slot: 'ABI.reserve', kind: 'reserve',
      start: cursor, end: cursor + resSize, size: resSize, align: 64,
      startHex: fmtHex(cursor), endHex: fmtHex(cursor + resSize),
      badAlign: false, isOver: false, overlapWith: []
    });
    cursor += resSize;

    // Top resident tensors + residual bucket
    let placedB = 0;
    const realContribs = (sc.contributors || []).filter(ct => ct.kind !== 'reserve' && ct.kind !== 'view');
    for (const ct of realContribs.slice(0, 6)) {
      const sz = align64(ct.bytes);
      const start = cursor;
      const end = cursor + sz;
      const isOver = end > limitB;
      segments.push({
        id: ct.port,
        label: ct.label,
        slot: ct.kind === 'activation' ? `${sc.actPeakLayer}.act` : `slot.${ct.port}`,
        kind: ct.kind,
        start, end, size: sz, align: 64,
        startHex: fmtHex(start), endHex: fmtHex(end),
        badAlign: false, isOver, overlapWith: []
      });
      placedB += ct.bytes;
      cursor = end;
    }
    const restB = Math.max(0, sc.distinctB - placedB);
    if (restB > 1024) {
      const sz = align64(restB);
      const start = cursor;
      const end = cursor + sz;
      segments.push({
        id: 'other_resident',
        label: '其余常驻权重与缓存',
        slot: 'slot.shared_pool',
        kind: 'parameter',
        start, end, size: sz, align: 64,
        startHex: fmtHex(start), endHex: fmtHex(end),
        badAlign: false, isOver: end > limitB, overlapWith: []
      });
      cursor = end;
    }

    // Legal alias view bracket (multi-operator shared activation/weight views)
    if (sc.viewDeltaB > 0) {
      const actSeg = segments.find(s => s.kind === 'activation') || segments[segments.length - 1];
      if (actSeg) {
        aliases.push({
          start: actSeg.start,
          end: actSeg.end,
          startHex: actSeg.startHex,
          endHex: actSeg.endHex,
          label: `多算子别名视图共享 (+${sc.viewDeltaMB.toFixed(1)} MiB 去重复用)`
        });
      }
    }

    // Overflow red-hatched region when total resident bytes + reserve cross limitB
    if (cursor > limitB) {
      const ovStart = limitB;
      const ovEnd = cursor;
      conflicts.push({
        kind: 'overflow',
        label: `地址区间超出 ${limitMB} MiB 上限`,
        detail: `超出 +${((ovEnd - ovStart) / 1048576).toFixed(2)} MiB [${fmtHex(ovStart)}..${fmtHex(ovEnd)}]，涉及尾段常驻权重/激活`,
        start: ovStart,
        end: ovEnd,
        tensors: segments.filter(s => s.end > limitB).map(s => s.label)
      });
    }

    return {
      coreId: cid,
      hasExplicitMetadata: false,
      evidenceKind: '静态布局推演',
      limitB,
      limitMB,
      totalEnd: Math.max(limitB, cursor),
      usedB: cursor,
      segments,
      aliases,
      conflicts,
      hasConflict: conflicts.length > 0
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
    analyzeCoreBindingHealth, analyzeCoreAddressLayout, computeSramProfile
  };
})();
window.WseAtlasEngine = WseAtlasEngine;
