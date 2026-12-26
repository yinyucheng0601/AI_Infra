// Unified Core + 4-PE Deployment Rules, Left-Pane Tensor Sharding Drill-Down,
// and Right-Pane 480-PE Focus Inspector for WSE Atlas (wse-ide/Design).
const WseTensorObserve = (() => {
  'use strict';

  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  const RETICLES = 4;
  const ROWS = 5;
  const COLS = 6;
  const WINDOW_SPLITS = [[0, 26], [26, 52], [52, 78], [78, 103], [103, 128]];

  // Precompute 16 FA groups x 5 rows = 80 FA cores (matches models/dsv41/common/topology.py)
  const FA_GROUPS = [];
  const FA_CORE_INFO = new Map();
  const FA_ROOTS = new Set();
  for (let token = 0; token < 8; token++) {
    const reticle = Math.floor(token / 2);
    const baseCol = (token % 2) * 3;
    for (let half = 0; half < 2; half++) {
      const col = baseCol + half;
      const headStart = half * 32;
      const headEnd = headStart + 32;
      const groupId = token * 2 + half;
      const members = [];
      for (let row = 0; row < ROWS; row++) {
        const idx = (reticle * ROWS + row) * COLS + col;
        const cid = `c${idx}`;
        members.push(cid);
        if (row === 0) FA_ROOTS.add(cid);
        FA_CORE_INFO.set(cid, {
          groupId, token, half, headStart, headEnd, row,
          isRoot: row === 0,
          rootCore: `c${reticle * 30 + col}`,
          winRange: WINDOW_SPLITS[row]
        });
      }
      FA_GROUPS.push({ groupId, token, half, headStart, headEnd, reticle, col, rootCore: members[0], members });
    }
  }
  const FFN_ROUTED_ROOTS = new Set(['c0', 'c30', 'c60']);
  const FFN_SHARED_ROOTS = new Set(['c90']);

  function coreMeta(cid) {
    const n = Number(String(cid || 'c0').replace(/^c/, '')) || 0;
    const reticle = Math.floor(n / 30);
    const local = n % 30;
    return { index: n, id: `c${n}`, reticle, reticleId: `D${reticle}`, row: Math.floor(local / COLS), col: local % COLS };
  }

  function findTensorObj(graph, layer, tensorId) {
    if (!graph || !tensorId) return null;
    const w = graph.writers.get(tensorId);
    if (w?.tensor) return { tensor: w.tensor, producer: w.opName, producerId: w.opId, layerId: w.layerId };
    const r = graph.reads.find(item => item.id === tensorId);
    if (r) return { tensor: r, producer: (graph.sources.has(tensorId) ? '权重 / 外部输入' : '上游供给'), producerId: null, layerId: r.layerId };
    if (layer) {
      for (const op of layer.operators) {
        for (const t of [...op.inputs, ...op.outputs]) {
          if (t.id === tensorId) return { tensor: t, producer: op.name, producerId: op.id, layerId: layer.id };
        }
        for (let si = 0; si < (op.steps || []).length; si++) {
          const st = op.steps[si];
          for (const t of (st.outputs || [])) {
            if (t.id === tensorId) return { tensor: t, producer: `${op.name} · ${st.name}`, producerId: op.id, stepIndex: si, isInternal: true, layerId: layer.id };
          }
          for (const t of (st.inputs || [])) {
            if (t.id === tensorId) return { tensor: t, producer: `${op.name} 内部输入`, producerId: op.id, stepIndex: si, isInternal: true, layerId: layer.id };
          }
        }
      }
    }
    return null;
  }

  function consumersOf(graph, layer, tensorId) {
    if (!graph || !tensorId) return [];
    const seen = new Set();
    const out = [];
    for (const r of graph.reads) {
      if (r.id !== tensorId) continue;
      if (layer && r.layerId !== layer.id) continue;
      if (!seen.has(r.opId)) { seen.add(r.opId); out.push({ id: r.opId, name: r.opName }); }
    }
    if (!out.length && layer) {
      for (const op of layer.operators) {
        for (const st of (op.steps || [])) {
          if ((st.inputs || []).some(t => t.id === tensorId)) {
            const key = `${op.id}:${st.name}`;
            if (!seen.has(key)) { seen.add(key); out.push({ id: op.id, name: `${op.name} · ${st.name}` }); }
          }
        }
      }
    }
    return out;
  }

  function opPeModes(opId) {
    if (opId === 'pre' || opId === 'residual') {
      return [
        { id: 'mix', label: '混合与归一化（按 Token 切）' },
        { id: 'proj', label: '投影阶段（按输出通道切）' }
      ];
    }
    if (opId === 'wo') {
      return [
        { id: 'compute', label: '投影生产（c0–c63）' },
        { id: 'reduce', label: '定向归约（c0–c79）' }
      ];
    }
    return [];
  }

  function effectiveOpCores(deployDoc, layer, op, modeId) {
    if (!deployDoc || !layer || !op) return [];
    if (op.id === 'wo' && modeId === 'reduce') {
      return Array.from({ length: 80 }, (_, i) => `c${i}`);
    }
    return WseAtlasEngine.placementOf(deployDoc, layer.id, op.id);
  }

  // Exact PE-level description for an operator on a specific core (with universal fallback)
  function describeOpCore(deployDoc, layer, op, cid, modeId) {
    if (!op || !layer) return null;
    const cores = effectiveOpCores(deployDoc, layer, op, modeId);
    const inOp = cores.includes(cid);
    const idx = Number(String(cid).slice(1));

    // 1. Pre-attention mix / Post-attention mix (hc_qa / hc_ffn)
    if (op.id === 'pre' || op.id === 'residual') {
      if (!inOp || idx >= 80) return null;
      const h0 = idx * 64, h1 = h0 + 64;
      if (modeId === 'proj') {
        return {
          verified: true,
          role: `参与核 · 隐藏维输入切片 H [${h0}, ${h1})`,
          note: '4 个执行单元共享本核 8 行激活，沿输出通道 A(1280) 均分 4 份，各算 320 列。',
          pes: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            sliceLabel: `输出通道 [${p * 320}, ${(p + 1) * 320})`,
            shape: '[8, 320]',
            detail: `复用本核输入 H[${h0}..${h1 - 1}]，依次完成 10 个 N32 面板累加`
          }))
        };
      }
      return {
        verified: true,
        role: `参与核 · 隐藏维切片 H [${h0}, ${h1})`,
        note: '本核持有全部 8 个 token 的 64 列；核内 4 个执行单元按 token 均分，各处理 2 行。',
        pes: [0, 1, 2, 3].map(p => ({
          pe: p, inactive: false,
          sliceLabel: `Token ${p * 2}–${p * 2 + 1} · H [${h0}, ${h1})`,
          shape: '[2, 4, 64]',
          detail: `处理第 ${p * 2}、${p * 2 + 1} 行残差混合与归一化，跨 80 核汇总统计`
        }))
      };
    }

    // 2. Attention family (swa / sparse_build / sparse_reuse / reuse1 / reuse2)
    if (['swa', 'sparse_build', 'sparse_reuse', 'reuse1', 'reuse2'].includes(op.id)) {
      if (!inOp) return null;
      const info = FA_CORE_INFO.get(cid);
      if (!info) return null;
      const [w0, w1] = info.winRange;
      return {
        verified: true,
        role: `${info.isRoot ? '组根核（汇总输出）' : '组内工作核'} · Token ${info.token} · 头 ${info.headStart}–${info.headEnd - 1} · 窗口 [${w0}, ${w1})`,
        note: `同列 5 核共同覆盖窗口/检索序列；核内 4 个执行单元各领 8 个头，完成后汇合到根核 ${info.rootCore}。`,
        pes: [0, 1, 2, 3].map(p => {
          const h0 = info.headStart + p * 8;
          return {
            pe: p, inactive: false,
            sliceLabel: `Token ${info.token} · 头 ${h0}–${h0 + 7}`,
            shape: '[1, 8, 512]',
            detail: info.isRoot
              ? `计算本行键值段并归并同列 5 核的头 ${h0}–${h0 + 7} 输出至根核`
              : `计算本行键值段的局部峰值与加权和，回传至 ${info.rootCore} PE${p}`
          };
        })
      };
    }

    // 3. Output projection (wo)
    if (op.id === 'wo') {
      if (modeId === 'reduce') {
        if (idx >= 80) return null;
        const h0 = idx * 64, h1 = h0 + 64;
        const even = idx % 2 === 0;
        return {
          verified: true,
          role: `归约归属核 · 隐藏维 H [${h0}, ${h1})（${even ? '偶数核：PE0/1 读' : '奇数核：PE2/3 读'}）`,
          note: '按奇偶核配对，读块执行单元编号与 64 核生产端写块编号严格一致，免跨 PE 搬运。',
          pes: [0, 1, 2, 3].map(p => {
            const active = even ? (p < 2) : (p >= 2);
            const sub = even ? p : p - 2;
            const c0 = h0 + sub * 32;
            return {
              pe: p, inactive: !active,
              sliceLabel: active ? `归约 H [${c0}, ${c0 + 32})` : '本阶段空闲',
              shape: active ? '[8, 32]' : '—',
              detail: active
                ? `按序累加 64 个生产核的块 ${idx * 2 + sub}，直接写出紧凑 BF16`
                : `由同核 ${even ? 'PE0/PE1' : 'PE2/PE3'} 负责本核 64 列归约`
            };
          })
        };
      }
      if (idx >= 64) return null;
      const g = Math.floor(idx / 8), j = idx % 8;
      const kStart = g * 1024 + j * 128;
      return {
        verified: true,
        role: `投影生产核 · 组 ${g} 成员 ${j} · 输入 K [${kStart}, ${kStart + 128})`,
        note: '全宽输出 5120 按 32 列切 160 块，核内 4 个执行单元按块号模 4 轮转各算 40 块（1280 列）。',
        pes: [0, 1, 2, 3].map(p => ({
          pe: p, inactive: false,
          sliceLabel: `轮转列块 b≡${p} (mod 4) · 40 块 × 32 列`,
          shape: '[8, 1280]',
          detail: `首块 H [${p * 32}, ${p * 32 + 32})，步长 128 列，写回本核部分和`
        }))
      };
    }

    // 4. Router (gate)
    if (op.id === 'router') {
      if (!inOp || idx >= 80) return null;
      const h0 = idx * 64;
      return {
        verified: true,
        role: `路由打分核 · 输入 H [${h0}, ${h0 + 64})`,
        note: '80 核沿输入维 K 切分，核内 4 个执行单元沿 384 个专家均分，每 PE 算 96 个专家打分。',
        pes: [0, 1, 2, 3].map(p => ({
          pe: p, inactive: false,
          sliceLabel: `专家列 [${p * 96}, ${(p + 1) * 96})`,
          shape: '[8, 96]',
          detail: `生成 96 个专家的 FP32 部分和，随后跨 80 核求和并选 Top-6`
        }))
      };
    }

    // 5. Routed experts / Shared expert
    if (op.id === 'routed') {
      if (!inOp || idx >= 80) return null;
      const h0 = idx * 64;
      return {
        verified: true,
        role: `路由专家核（slot 0–2）· 输出 H [${h0}, ${h0 + 64})`,
        note: '前 80 核各承担 3 个路由专家的 64 列下投影；核内 4 个执行单元各算 16 列。',
        pes: [0, 1, 2, 3].map(p => ({
          pe: p, inactive: false,
          sliceLabel: `3 路由专家 · H [${h0 + p * 16}, ${h0 + (p + 1) * 16})`,
          shape: '3 × [C, 16]',
          detail: '下投影计算块 M8×N16，直接转 BF16 写出供根核 c0/c30/c60 收集'
        }))
      };
    }
    if (op.id === 'shared') {
      if (!inOp || idx < 80) return null;
      const h0 = (idx - 80) * 128;
      return {
        verified: true,
        role: `共享专家核（slot 3）· 输出 H [${h0}, ${h0 + 128})`,
        note: '后 40 核（c80–c119）平分 5120 输出宽度，每核 128 列；核内 4 个执行单元各算 32 列。',
        pes: [0, 1, 2, 3].map(p => ({
          pe: p, inactive: false,
          sliceLabel: `共享专家 · H [${h0 + p * 32}, ${h0 + (p + 1) * 32})`,
          shape: '[C, 32]',
          detail: '下投影计算块 M8×N32，写出供根核 c90 收集'
        }))
      };
    }

    // 6. Universal fallback for other operators (window / c1 / c2 / li / qw2 / reindex / exit / head / engram)
    if (!inOp) return null;
    const rank = cores.indexOf(cid);
    return {
      verified: false,
      role: `参与核 · ${op.name}（第 ${rank + 1} / ${cores.length} 核）`,
      note: '核心落点来自真实部署映射；该算子核内分工暂按 4 个执行单元均衡并行推导展示。',
      pes: [0, 1, 2, 3].map(p => ({
        pe: p, inactive: false,
        sliceLabel: `核内并行分片 ${p + 1} / 4`,
        shape: '1/4 核内负载',
        detail: `${op.name} 在 ${cid} 上的第 ${p} 号执行单元（核心实测 · 核内推导）`
      }))
    };
  }

  // Exact or generic Tensor Sharding descriptor for ANY tensor across all 40 layers
  function describeTensor(modelDoc, deployDoc, graph, layer, tensorId) {
    if (!tensorId || !modelDoc || !deployDoc) return null;
    const found = findTensorObj(graph, layer, tensorId);
    if (!found) return null;
    const tensor = found.tensor;
    const port = tensor.port || tensorId.split('.').pop();
    const rawSInfo = WseAtlasEngine.sliceInfo(modelDoc, deployDoc, tensorId);
    const fallbackCores = (!rawSInfo.cores.length && found.producerId && layer)
      ? WseAtlasEngine.placementOf(deployDoc, layer.id, found.producerId)
      : [];
    const sInfo = fallbackCores.length
      ? { ...rawSInfo, cores: fallbackCores, summary: `${WseAtlasEngine.corePhrase(fallbackCores)} · 算子内中间张量（沿所属算子核集驻留）` }
      : rawSInfo;
    const entry = deployDoc.tensors?.[tensorId];
    const dims = modelDoc.model?.dimensions || {};
    const dimLabels = modelDoc.model?.dimensionLabels || {};
    const consumers = consumersOf(graph, layer, tensorId);
    const totalBytes = WseAtlasEngine.byteCount(tensor);
    const shapeStr = WseAtlasEngine.shapeText(tensor);

    // Determine specialized real-rule visualization mode
    const isQuery = port === 'query' && sInfo.cores.length >= 80;
    const isCtx = port === 'ctx' && sInfo.cores.length >= 16;
    const isWin = (port === 'win' || port === 'window0') && sInfo.cores.length >= 80;
    const isWoA = port === 'wo_a_weight' && sInfo.cores.length === 64;
    const isWoB = port === 'wo_b_weight' && sInfo.cores.length === 64;
    const isWoOut = port === 'projected' && sInfo.cores.length === 80;
    const isRoutedOut = port === 'routedY' && sInfo.cores.length === 80;
    const isSharedOut = port === 'sharedY' && sInfo.cores.length === 40;
    const isResInput = ['residual', 'streams', 'hidden', 'res2', 'ffnin', 'out'].includes(port) && sInfo.cores.length === 80 && sInfo.split?.[0] === 'H';

    // Infer sharding axis when deploy.json left split:[] on multi-core tensors (e.g., weights / multi-dim activations)
    let inferredSplitAxis = entry?.split?.[0] || null;
    let inferredTotal = inferredSplitAxis ? dims[inferredSplitAxis] : null;
    if (!inferredSplitAxis && sInfo.cores.length > 1 && (tensor.resolved?.length || 0) >= 2) {
      const nCores = sInfo.cores.length;
      const resolved = tensor.resolved;
      const shapeSym = tensor.shape || [];
      let bestIdx = resolved.findIndex(v => v >= nCores && v % nCores === 0);
      if (bestIdx < 0) {
        bestIdx = 0;
        for (let i = 1; i < resolved.length; i++) if (resolved[i] > resolved[bestIdx]) bestIdx = i;
      }
      inferredSplitAxis = String(shapeSym[bestIdx] || `Dim${bestIdx}`);
      inferredTotal = resolved[bestIdx];
    }

    let mode = 'generic-linear';
    let verifiedPe = false;
    let coreRule = sInfo.summary;
    let peRule = '核内 4 个执行单元沿切分维均分本核切片（核心实测 · 切分推导）。';
    let roots = new Set();

    if (isWoA) {
      mode = 'linear-woa-64';
      verifiedPe = true;
      inferredSplitAxis = 'G×Z';
      inferredTotal = (dims.G || 8) * (dims.Z || 1024);
      coreRule = '64 核按 8 组（G）× 每组 8 核切分：核 8g+j 持有第 g 组内连续 128 个输出列（Z [128j, 128j+128)）。';
      peRule = '核内 4 个执行单元沿本核 128 个输出列均分，每个执行单元负责连续 32 列（N32）。';
    } else if (isWoB) {
      mode = 'linear-wob-64';
      verifiedPe = true;
      inferredSplitAxis = 'G×Z';
      inferredTotal = (dims.G || 8) * (dims.Z || 1024);
      coreRule = '64 核沿输入维 K（G×Z = 8192）均分 64 份，核 idx 持有连续 128 列权重片 [5120, 128]。';
      peRule = '核内 4 个执行单元沿输出维 H (5120) 按 32 列块模 4 轮转各算 40 块（共 1280 列）。';
    } else if (isQuery) {
      mode = 'grid-token-head';
      verifiedPe = true;
      roots = FA_ROOTS;
      coreRule = '按 Token (8) × 半组头 (2×32) 分为 16 组，每组 1 列 5 核（80 个注意力核），同列 5 核各存一份 [1, 32, 512]。';
      peRule = '核内 4 个执行单元沿注意力头轴（32）均分，每 PE 独享 8 个头（[1, 8, 512]）。';
    } else if (isCtx) {
      mode = 'grid-roots-16';
      verifiedPe = true;
      roots = FA_ROOTS;
      coreRule = '同列 5 核归约完成后，输出紧凑落在 16 个组根核（每列首行），每根持 [1, 32, 512]。';
      peRule = '根核内 4 个执行单元各自写出归约好的 8 个头（每 PE 8 KiB）。';
    } else if (isWin) {
      mode = 'grid-window-pos';
      verifiedPe = true;
      coreRule = '分布在 80 个注意力核；同列 5 核沿 128 个窗口槽位切分为 26 / 26 / 26 / 25 / 25。';
      peRule = '核内 4 个执行单元共享读取本核窗口段，各自配对自己的 8 个查询头。';
    } else if (isWoOut) {
      mode = 'linear-h80-parity';
      verifiedPe = true;
      coreRule = '由 64 个生产核定向归约回前 80 核（c0–c79），每核连续 64 列（[8, 64]）。';
      peRule = '核内分两块 32 列：偶数核由 PE0/PE1 各写一块，奇数核由 PE2/PE3 各写一块，其余 2 个 PE 空闲。';
    } else if (isRoutedOut) {
      mode = 'linear-h80-cols';
      verifiedPe = true;
      roots = FFN_ROUTED_ROOTS;
      coreRule = '前 80 核（c0–c79）各算 3 个路由专家的连续 64 列，随后汇集至 3 个路由槽根核 c0 / c30 / c60。';
      peRule = '核内 4 个执行单元沿隐藏维横切，每 PE 计算 16 列（M8×N16）。';
    } else if (isSharedOut) {
      mode = 'linear-h40-cols';
      verifiedPe = true;
      roots = FFN_SHARED_ROOTS;
      coreRule = '后 40 核（c80–c119）平分 5120 宽度，每核 128 列，随后汇集至共享槽根核 c90。';
      peRule = '核内 4 个执行单元沿隐藏维横切，每 PE 计算 32 列（M8×N32）。';
    } else if (isResInput) {
      mode = 'linear-h80-token';
      verifiedPe = true;
      coreRule = '沿隐藏维 H (5120) 均分到前 80 核（c0–c79），每核连续 64 列，保留全部 8 个 token。';
      peRule = '核内 4 个执行单元沿 Token 轴（8）均分，每 PE 处理连续 2 个 token。';
    } else if (!inferredSplitAxis) {
      mode = 'replicated';
      coreRule = `${WseAtlasEngine.corePhrase(sInfo.cores)} 持有完整张量（小张量未沿维度切分）。`;
      peRule = '核内 4 个执行单元共享读取本核副本。';
    } else if (!entry?.split?.length) {
      coreRule = `分布于 ${WseAtlasEngine.corePhrase(sInfo.cores)}，按 ${inferredSplitAxis} 维切分为 ${sInfo.cores.length} 片展示（核集实测 · 切分轴推导）。`;
    }

    const axes = (tensor.shape || []).map(p => {
      if (typeof p === 'number') return String(p);
      return `${dimLabels[p] || p} ${p}(${dims[p] ?? '?'})`;
    });

    const owners = isCtx ? [...FA_ROOTS] : (isQuery || isWin ? [...FA_CORE_INFO.keys()] : (sInfo.cores || []));
    const lineByCore = new Map((sInfo.lines || []).map(l => [l.core, l.range]));

    function sliceForCore(cid) {
      if (!owners.includes(cid)) return null;
      const idx = Number(String(cid).slice(1));
      if (isWoA) {
        const g = Math.floor(idx / 8), j = idx % 8;
        const z0 = j * 128, z1 = z0 + 128;
        const perCoreB = totalBytes ? Math.round(totalBytes / 64) : null;
        const perPeB = perCoreB ? Math.round(perCoreB / 4) : null;
        return {
          core: cid,
          coord: `组 G=${g} · Z [${z0}, ${z1})（128 列）`,
          localShape: '[1, 128, 4096]',
          bytes: perCoreB ? WseAtlasEngine.formatBytes(perCoreB) : '8 MiB',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `Z [${z0 + p * 32}..${z0 + (p + 1) * 32 - 1}]`,
            range: `组 G=${g} · Z[${z0 + p * 32}..${z0 + (p + 1) * 32 - 1}] × 4096`,
            shape: '[32, 4096]',
            bytes: perPeB ? WseAtlasEngine.formatBytes(perPeB) : '2 MiB'
          }))
        };
      }
      if (isWoB) {
        const k0 = idx * 128, k1 = k0 + 128;
        const perCoreB = totalBytes ? Math.round(totalBytes / 64) : null;
        const perPeB = perCoreB ? Math.round(perCoreB / 4) : null;
        return {
          core: cid,
          coord: `输入维 K [${k0}, ${k1}) · 输出全宽 H [0, 5120)`,
          localShape: '[5120, 128]',
          bytes: perCoreB ? WseAtlasEngine.formatBytes(perCoreB) : '1.25 MiB',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `H 块 b≡${p} (mod 4)`,
            range: `40 块 × 32 列（1280 列）× K[${k0}..${k1 - 1}]`,
            shape: '[1280, 128]',
            bytes: perPeB ? WseAtlasEngine.formatBytes(perPeB) : '320 KiB'
          }))
        };
      }
      if (isQuery) {
        const info = FA_CORE_INFO.get(cid);
        if (!info) return null;
        return {
          core: cid,
          coord: `Token ${info.token} · 头 [${info.headStart}, ${info.headEnd}) · 列内第 ${info.row} 份副本`,
          localShape: '[1, 32, 512]',
          bytes: '32 KiB',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `头 ${info.headStart + p * 8}–${info.headStart + p * 8 + 7}`,
            range: `T${info.token} × H[${info.headStart + p * 8}..${info.headStart + p * 8 + 7}] × 512`,
            shape: '[1, 8, 512]', bytes: '8 KiB'
          }))
        };
      }
      if (isCtx) {
        const info = FA_CORE_INFO.get(cid);
        if (!info || !info.isRoot) return null;
        return {
          core: cid,
          coord: `组根核 · Token ${info.token} · 头 [${info.headStart}, ${info.headEnd})`,
          localShape: '[1, 32, 512]',
          bytes: '32 KiB',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `写出头 ${info.headStart + p * 8}–${info.headStart + p * 8 + 7}`,
            range: `T${info.token} × H[${info.headStart + p * 8}..${info.headStart + p * 8 + 7}] × 512`,
            shape: '[1, 8, 512]', bytes: '8 KiB'
          }))
        };
      }
      if (isWin) {
        const info = FA_CORE_INFO.get(cid);
        if (!info) return null;
        const [w0, w1] = info.winRange;
        return {
          core: cid,
          coord: `组 ${info.groupId}（Token ${info.token}）· 窗口槽 [${w0}, ${w1})`,
          localShape: `[${w1 - w0}, 544 B] 有效`,
          bytes: `${((w1 - w0) * 544 / 1024).toFixed(1)} KiB`,
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `共享槽 [${w0}..${w1 - 1}]`,
            range: `共享读取，配合头 ${info.headStart + p * 8}–${info.headStart + p * 8 + 7}`,
            shape: `[${w1 - w0}, 544 B]`, bytes: '共享读'
          }))
        };
      }
      if (isWoOut) {
        const h0 = idx * 64, even = idx % 2 === 0;
        return {
          core: cid,
          coord: `Token [0, 8) · H [${h0}, ${h0 + 64})（${even ? '偶数核' : '奇数核'}）`,
          localShape: '[8, 64]',
          bytes: '1 KiB',
          peSlices: [0, 1, 2, 3].map(p => {
            const active = even ? (p < 2) : (p >= 2);
            const sub = even ? p : p - 2;
            const c0 = h0 + sub * 32;
            return {
              pe: p, inactive: !active,
              label: active ? `H [${c0}..${c0 + 31}]` : '本阶段空闲',
              range: active ? `T[0..7] × H[${c0}..${c0 + 31}]` : '不参与该核归约',
              shape: active ? '[8, 32]' : '—', bytes: active ? '512 B' : '0 B'
            };
          })
        };
      }
      if (isRoutedOut) {
        const h0 = idx * 64;
        return {
          core: cid,
          coord: `${FFN_ROUTED_ROOTS.has(cid) ? '路由槽根核 · ' : ''}H [${h0}, ${h0 + 64})`,
          localShape: '3 × [C, 64]',
          bytes: '6 KiB/片',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `H [${h0 + p * 16}..${h0 + (p + 1) * 16 - 1}]`,
            range: `3 路由专家 · 16 列`,
            shape: '3 × [C, 16]', bytes: '1.5 KiB'
          }))
        };
      }
      if (isSharedOut) {
        const h0 = (idx - 80) * 128;
        return {
          core: cid,
          coord: `${FFN_SHARED_ROOTS.has(cid) ? '共享槽根核 · ' : ''}H [${h0}, ${h0 + 128})`,
          localShape: '[C, 128]',
          bytes: '4 KiB/片',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `H [${h0 + p * 32}..${h0 + (p + 1) * 32 - 1}]`,
            range: `共享专家 · 32 列`,
            shape: '[C, 32]', bytes: '1 KiB'
          }))
        };
      }
      if (isResInput) {
        const h0 = idx * 64;
        const hasR = (tensor.shape || []).includes('R');
        return {
          core: cid,
          coord: `Token [0, 8) · H [${h0}, ${h0 + 64})`,
          localShape: hasR ? '[8, 4, 64]' : '[8, 64]',
          bytes: hasR ? '4 KiB' : '1 KiB',
          peSlices: [0, 1, 2, 3].map(p => ({
            pe: p, inactive: false,
            label: `Token ${p * 2}–${p * 2 + 1}`,
            range: `T[${p * 2}..${p * 2 + 1}] × H[${h0}..${h0 + 63}]`,
            shape: hasR ? '[2, 4, 64]' : '[2, 64]', bytes: hasR ? '1 KiB' : '256 B'
          }))
        };
      }
      // Generic core slice (uses deploy.json range, or derived axis range when multi-core)
      const corePos = owners.indexOf(cid);
      let range = lineByCore.get(cid);
      if (!range && inferredSplitAxis && inferredTotal && owners.length > 1) {
        const s0 = Math.floor(corePos * inferredTotal / owners.length);
        const s1 = Math.floor((corePos + 1) * inferredTotal / owners.length);
        range = `${inferredSplitAxis} [${s0.toLocaleString('en-US')}, ${s1.toLocaleString('en-US')})`;
      }
      if (!range) range = '完整张量副本';
      const isSharded = Boolean(inferredSplitAxis && owners.length > 1);
      const perCoreB = totalBytes && isSharded ? Math.round(totalBytes / owners.length) : totalBytes;
      return {
        core: cid,
        coord: range,
        localShape: isSharded ? `1/${owners.length} 切片` : shapeStr,
        bytes: perCoreB ? WseAtlasEngine.formatBytes(perCoreB) : '—',
        peSlices: [0, 1, 2, 3].map(p => {
          let subLbl = isSharded ? `子片 ${p + 1}/4` : '共享访问';
          if (isSharded && inferredTotal >= owners.length * 4) {
            const c0 = Math.floor(corePos * inferredTotal / owners.length);
            const c1 = Math.floor((corePos + 1) * inferredTotal / owners.length);
            const w = c1 - c0;
            const p0 = c0 + Math.floor(p * w / 4);
            const p1 = c0 + Math.floor((p + 1) * w / 4);
            subLbl = `${inferredSplitAxis} [${p0}..${p1 - 1}]`;
          }
          return {
            pe: p, inactive: false,
            label: subLbl,
            range: `${range} · PE${p}`,
            shape: isSharded ? '1/4 本地切片' : '共享读',
            bytes: perCoreB ? (isSharded ? WseAtlasEngine.formatBytes(Math.max(1, Math.round(perCoreB / 4))) : '共享') : '—'
          };
        })
      };
    }

    return {
      id: tensorId,
      kind: tensor.kind,
      port,
      name: tensor.label || port,
      logicalShape: shapeStr,
      dtype: tensor.dtype || '—',
      totalBytes: totalBytes ? WseAtlasEngine.formatBytes(totalBytes) : '未定尺寸',
      producer: found.producer,
      producerId: found.producerId,
      consumers,
      owners,
      roots,
      axes,
      mode,
      verifiedPe,
      splitAxis: inferredSplitAxis,
      splitTotal: inferredTotal,
      extents: entry?.extents || null,
      coreRule,
      peRule,
      sInfo,
      sliceForCore
    };
  }

  // Compute per-core 4-PE activity map across all 120 cores for the Die renderer
  function computeDiePeActivity(modelDoc, deployDoc, graph, layer, op, tensorId, opModeMap) {
    const modeId = op ? (opModeMap?.[op.id] || opPeModes(op.id)[0]?.id || null) : null;
    const tDesc = tensorId ? describeTensor(modelDoc, deployDoc, graph, layer, tensorId) : null;
    const byCore = new Map();
    let activePeTotal = 0, runPeTotal = 0, holdPeTotal = 0;
    const runCores = new Set();
    const holdCores = new Set();
    const roots = new Set(tDesc ? tDesc.roots : []);
    if (op && ['swa', 'sparse_build', 'sparse_reuse'].includes(op.id)) FA_ROOTS.forEach(c => roots.add(c));
    if (op && op.id === 'routed') FFN_ROUTED_ROOTS.forEach(c => roots.add(c));
    if (op && op.id === 'shared') FFN_SHARED_ROOTS.forEach(c => roots.add(c));

    // When no operator selected, use layer-level cores as all-4-PE active
    const layerCores = (!op && layer && deployDoc) ? new Set(WseAtlasEngine.layerCores(deployDoc, layer)) : null;

    for (let i = 0; i < 120; i++) {
      const cid = `c${i}`;
      const runPes = [false, false, false, false];
      const holdPes = [false, false, false, false];
      const opInfo = op ? describeOpCore(deployDoc, layer, op, cid, modeId) : null;
      const tSlice = tDesc ? tDesc.sliceForCore(cid) : null;

      if (opInfo) {
        opInfo.pes.forEach(p => { if (!p.inactive) runPes[p.pe] = true; });
      } else if (layerCores && layerCores.has(cid)) {
        runPes[0] = runPes[1] = runPes[2] = runPes[3] = true;
      }
      if (tSlice) {
        tSlice.peSlices.forEach(p => { if (!p.inactive) holdPes[p.pe] = true; });
      }

      const anyRun = runPes.some(Boolean);
      const anyHold = holdPes.some(Boolean);
      if (anyRun) runCores.add(cid);
      if (anyHold) holdCores.add(cid);
      for (let p = 0; p < 4; p++) {
        if (runPes[p]) runPeTotal++;
        if (holdPes[p]) holdPeTotal++;
        if (runPes[p] || holdPes[p]) activePeTotal++;
      }
      byCore.set(cid, { runPes, holdPes, anyRun, anyHold, opInfo, tSlice, isRoot: roots.has(cid) });
    }
    return { byCore, activePeTotal, runPeTotal, holdPeTotal, runCores, holdCores, roots, tDesc, modeId };
  }

  // ==================== 2.5D Isometric & Ortho 3D Tensor Geometry Builders ====================
  const COS30 = 0.8660254;
  const isoP = (x, y, z = 0) => [(x - y) * COS30, (x + y) * 0.5 - z];
  const isoPts = (verts) => verts.map(v => isoP(v[0], v[1], v[2]).map(n => n.toFixed(1)).join(',')).join(' ');

  function isoBox(x, y, z, w, d, h, topFill, leftFill, rightFill, stroke, sw = 0.7, dash = '') {
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    const left = `<polygon points="${isoPts([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${leftFill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${da}/>`;
    const right = `<polygon points="${isoPts([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])}" fill="${rightFill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${da}/>`;
    const top = `<polygon points="${isoPts([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${topFill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${da}/>`;
    return left + right + top;
  }

  function isoWire(x, y, z, w, d, h, stroke, sw = 0.9, dash = '4 3') {
    const p = (dx, dy, dz) => isoP(x + dx, y + dy, z + dz).map(n => n.toFixed(1)).join(',');
    const dStr = `M${p(0, d, h)}L${p(0, 0, h)}L${p(w, 0, h)}L${p(w, d, h)}Z ` +
      `M${p(0, d, h)}L${p(0, d, 0)}L${p(w, d, 0)}L${p(w, 0, 0)}L${p(w, 0, h)} M${p(w, d, h)}L${p(w, d, 0)}`;
    return `<path d="${dStr}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-dasharray="${dash}" stroke-linejoin="round" pointer-events="none"/>`;
  }

  function dimLabels3D(tDesc) {
    const sym = tDesc.axes || [];
    if (sym.length >= 3) return [sym[0], sym[1], sym.slice(2).join('×')];
    if (sym.length === 2) return [sym[0], sym[1], tDesc.dtype || '1'];
    return [sym[0] || tDesc.logicalShape, '1', tDesc.dtype || '1'];
  }

  // ---------- 2.5D Full Tensor (3D Volumetric Cuboid with Popped Active Core Slice) ----------
  function tensorSurface(tDesc, isIso) {
    const {variant,color} = PtoTensorRoleGlyph.role(tDesc.kind);
    const light = document.documentElement.dataset.theme === 'light';
    const mix = (amount, base = light ? '#ffffff' : '#10151d') =>
      '#' + [1,3,5].map(i => {
        const channel = hex => parseInt(hex.slice(i,i+2),16);
        return Math.round(channel(color)*amount + channel(base)*(1-amount)).toString(16).padStart(2,'0');
      }).join('');
    const pal = {stroke:mix(.47),selStroke:mix(.72,'#18314b'),wire:mix(.28),ghost:mix(.08)};
    const planes = isIso ? {Top:[COS30,.5,-COS30,.5],Left:[COS30,.5,0,1],Right:[COS30,-.5,0,1]} : {Flat:[1,0,0,1]};
    let defs = '';
    for (const [face,basis] of Object.entries(planes)) {
      const shade = {Top:0,Left:.08,Right:.16,Flat:0}[face];
      const matrix = basis.map(v=>v*(isIso ? .55 : 1));
      for(const prefix of ['', 'alt', 'sel']) {
        const key = prefix ? prefix+face : face.toLowerCase();
        const id = 'to-face-'+key;
        const selected = prefix==='sel';
        const level = (prefix==='alt' ? .32 : .36)-shade;
        const tint = n => selected ? mix(n,'#18314b') : mix(n,light?'#f6f9fc':'#10151d');
        const base = selected ? tint(.72-shade) : light ? mix(.53+shade,'#d4dfec') : tint(level-.1);
        const tile = selected ? tint(1-shade) : light ? mix(.4+shade,'#f5f8fc') : tint(level);
        defs += PtoTensorRoleGlyph.surface(id,variant,base,tile,matrix);
        pal[key] = 'url(#'+id+')';
      }
    }
    return {pal,defs,variant,color};
  }

  function buildFullTensorIso(tDesc, focusCore, pal) {
    const mode = tDesc.mode;
    const owners = tDesc.owners;

    // 1. Token (8) x Head-Group (2) x D (512) 3D Grid
    if (mode === 'grid-token-head' || mode === 'grid-roots-16') {
      const W = 210, D = 104, H = 56;
      const cellW = W / 8, cellD = D / 2, gapW = 2.4, gapD = 4;
      const faInfo = FA_CORE_INFO.get(focusCore);
      const isRep = mode === 'grid-token-head';
      let body = isoWire(0, 0, 0, W, D, H, pal.wire, 0.9, '4 3');


      // Back-to-front painter's order: y (half 0->1), x (token 0->7)
      for (let half = 0; half < 2; half++) {
        for (let t = 0; t < 8; t++) {
          const grp = FA_GROUPS[t * 2 + half];
          const isSel = faInfo && faInfo.token === t && faInfo.half === half && (isRep || faInfo.isRoot);
          const target = isSel ? focusCore : grp.rootCore;
          const x = t * cellW + gapW * 0.5;
          const y = half * cellD + gapD * 0.5;
          const w = cellW - gapW, d = cellD - gapD;
          const zLift = isSel ? 12 : 0;
          const box = `<g class="to-hit" data-to-core="${target}" data-iso-box="${x.toFixed(2)},${y.toFixed(2)},${zLift.toFixed(2)},${w.toFixed(2)},${d.toFixed(2)},${H.toFixed(2)}">
            ${isoBox(x, y, zLift, w, d, H,
              isSel ? pal.selTop : ((t + half) % 2 ? pal.altTop : pal.top),
              isSel ? pal.selLeft : ((t + half) % 2 ? pal.altLeft : pal.left),
              isSel ? pal.selRight : ((t + half) % 2 ? pal.altRight : pal.right),
              isSel ? pal.selStroke : pal.stroke, isSel ? 1.4 : 0.65)}
            <title>Token ${t} · 头 ${grp.headStart}–${grp.headEnd - 1} · 组根 ${grp.rootCore}</title>
          </g>`;
          if (isSel) {
            body += `<g class="to-iso-flush" data-to-flush="${target}">${isoBox(x, y, 0, w, d, H, (t + half) % 2 ? pal.altTop : pal.top, (t + half) % 2 ? pal.altLeft : pal.left, (t + half) % 2 ? pal.altRight : pal.right, pal.stroke, 0.65)}</g>`;
            body += box;
          } else {
            body += box;
          }
        }
      }
      const pX = isoP(W * 0.5, D + 14, 0);
      const pY = isoP(-14, D * 0.5, 0);
      const pZ = isoP(-10, 0, H * 0.5);
      const selTag = faInfo ? (() => {
        const pT = isoP(faInfo.token * cellW + cellW * 0.5, faInfo.half * cellD + cellD * 0.5, H + 22);
        return `<text x="${pT[0].toFixed(1)}" y="${pT[1].toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" class="to-txt-focus to-pop-label to-static-focus">${esc(focusCore)} · T${faInfo.token} · H${faInfo.headStart}–${faInfo.headEnd - 1}</text>`;
      })() : '';
      return `<svg class="to-svg is-iso" viewBox="-126 -62 340 218">
        ${body}${selTag}
        <text x="${pX[0].toFixed(1)}" y="${pX[1].toFixed(1)}" text-anchor="middle" class="to-tick">Token 0 → 7</text>
        <text x="${pY[0].toFixed(1)}" y="${pY[1].toFixed(1)}" text-anchor="end" class="to-tick">Heads 64</text>
        <text x="${pZ[0].toFixed(1)}" y="${pZ[1].toFixed(1)}" text-anchor="end" class="to-tick">D=512</text>
      </svg>`;
    }

    // 2. Window KV: 5 unequal 3D prisms (26/26/26/25/25)
    if (mode === 'grid-window-pos') {
      const W = 220, D = 84, H = 56, gap = 4;
      const faInfo = FA_CORE_INFO.get(focusCore);
      const grp = faInfo ? FA_GROUPS[faInfo.groupId] : FA_GROUPS[0];
      let body = isoWire(0, 0, 0, W, D, H, pal.wire, 0.9, '4 3');

      WINDOW_SPLITS.forEach(([a, b], row) => {
        const x = (a / 128) * W + gap * 0.5;
        const w = ((b - a) / 128) * W - gap;
        const cid = grp.members[row];
        const isSel = focusCore === cid;
        const zLift = isSel ? 12 : 0;
        const pMid = isoP(x + w * 0.5, D * 0.5, zLift + H + 1);
        const box = `<g class="to-hit" data-to-core="${cid}" data-iso-box="${x.toFixed(2)},0,${zLift.toFixed(2)},${w.toFixed(2)},${D.toFixed(2)},${H.toFixed(2)}">
          ${isoBox(x, 0, zLift, w, D, H,
            isSel ? pal.selTop : (row % 2 ? pal.altTop : pal.top),
            isSel ? pal.selLeft : (row % 2 ? pal.altLeft : pal.left),
            isSel ? pal.selRight : (row % 2 ? pal.altRight : pal.right),
            isSel ? pal.selStroke : pal.stroke, isSel ? 1.5 : 0.7)}
          <text x="${pMid[0].toFixed(1)}" y="${pMid[1].toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" class="${isSel ? 'to-txt-sel' : 'to-txt'}" pointer-events="none">${cid}</text>
          <title>${cid} · 槽 [${a}, ${b})（${b - a} 槽）</title>
        </g>`;
        if (isSel) {
          body += `<g class="to-iso-flush" data-to-flush="${cid}">${isoBox(x, 0, 0, w, D, H, row % 2 ? pal.altTop : pal.top, row % 2 ? pal.altLeft : pal.left, row % 2 ? pal.altRight : pal.right, pal.stroke, 0.7)}</g>`;
          body += box;
        } else {
          body += box;
        }
      });
      const pX = isoP(W * 0.5, D + 14, 0);
      const pY = isoP(-12, D * 0.5, 0);
      return `<svg class="to-svg is-iso" viewBox="-108 -64 330 206">
        ${body}
        <text x="${pX[0].toFixed(1)}" y="${pX[1].toFixed(1)}" text-anchor="middle" class="to-tick">Window Slots 0 → 128 (26/26/26/25/25)</text>
        <text x="${pY[0].toFixed(1)}" y="${pY[1].toFixed(1)}" text-anchor="end" class="to-tick">544 B/slot</text>
      </svg>`;
    }

    // 3. Replicated small tensor: single sleek 3D block
    if (mode === 'replicated') {
      const W = 170, D = 88, H = 56;
      const firstCore = owners[0] || 'c0';
      const pTop = isoP(W * 0.5, D * 0.5, H + 1);
      const pX = isoP(W * 0.5, D + 14, 0);
      return `<svg class="to-svg is-iso" viewBox="-115 -56 300 194">
        <g class="to-hit" data-to-core="${owners.includes(focusCore) ? focusCore : firstCore}" data-iso-box="0,0,0,${W},${D},${H}">
          ${isoBox(0, 0, 0, W, D, H, pal.selTop, pal.selLeft, pal.selRight, pal.selStroke, 1.2)}
          <text x="${pTop[0].toFixed(1)}" y="${pTop[1].toFixed(1)}" text-anchor="middle" font-size="10" font-weight="600" class="to-txt-sel" pointer-events="none">${esc(tDesc.dtype)} · ${esc(tDesc.totalBytes)}</text>
        </g>
        <text x="${pX[0].toFixed(1)}" y="${pX[1].toFixed(1)}" text-anchor="middle" class="to-tick">${owners.length} 核各自持有副本</text>
      </svg>`;
    }

    // 4. Linear Sharded 3D Tensor Cuboid (sliced into N 3D wafers along X; selected core pops upward!)
    const W = 228, D = 88, H = 58;
    const count = Math.max(1, owners.length);
    const axis = tDesc.splitAxis || '轴';
    const extents = tDesc.extents;
    const totalW = extents ? extents.reduce((a, b) => a + b, 0) : (tDesc.splitTotal || (axis === 'H' ? 5120 : count));

    // Render crisp individual slices up to 80/120 with clean stride visual
    let body = '';
    let popped = '';
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      const cid = owners[i];
      const wVal = extents ? extents[i] : (totalW / count);
      const x = (cursor / totalW) * W;
      const sw = Math.max(1.4, (wVal / totalW) * W);
      const isSel = cid === focusCore;
      const cSlice = tDesc.sliceForCore(cid);
      const rangeTxt = tDesc.sInfo.lines[i]?.range || cSlice?.coord || `${axis} #${i}`;
      const zLift = isSel ? 24 : 0;
      const wafer = `<g class="to-hit" data-to-core="${cid}" data-iso-box="${x.toFixed(2)},0,${zLift.toFixed(2)},${sw.toFixed(2)},${D.toFixed(2)},${H.toFixed(2)}">
        ${isoBox(x, 0, zLift, sw, D, H,
          isSel ? pal.selTop : (i % 2 ? pal.altTop : pal.top),
          isSel ? pal.selLeft : (i % 2 ? pal.altLeft : pal.left),
          isSel ? pal.selRight : (i % 2 ? pal.altRight : pal.right),
          isSel ? pal.selStroke : pal.stroke, isSel ? 1.5 : 0.35)}
        <title>${cid} · ${rangeTxt}</title>
      </g>`;
      if (isSel) {
        body += `<g class="to-iso-flush" data-to-flush="${cid}">${isoBox(x, 0, 0, sw, D, H, i % 2 ? pal.altTop : pal.top, i % 2 ? pal.altLeft : pal.left, i % 2 ? pal.altRight : pal.right, pal.stroke, 0.35)}</g>`;
        const pLbl = isoP(x + sw * 0.5, D * 0.15, zLift + H + 10);
        const shortR = rangeTxt.length > 22 ? rangeTxt.slice(0, 21) + '…' : rangeTxt;
        body += wafer;
        popped = `<text x="${pLbl[0].toFixed(1)}" y="${pLbl[1].toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" class="to-txt-focus to-pop-label to-static-focus">${cid} · ${esc(shortR)}</text>`;
      } else {
        body += wafer;
      }
      cursor += wVal;
    }

    const [d0, d1, d2] = dimLabels3D(tDesc);
    const p0 = isoP(0, D + 14, 0);
    const pEnd = isoP(W, D + 14, 0);
    const pMidX = isoP(W * 0.5, D + 18, 0);
    const pY = [-84, 21];
    const pZ = [-84, -8];

    return `<svg class="to-svg is-iso" viewBox="-138 -92 356 272">
      ${isoWire(0, 0, 0, W, D, H, pal.wire, 0.85, '4 3')}
      ${body}
      ${popped}
      <text x="${p0[0].toFixed(1)}" y="${p0[1].toFixed(1)}" text-anchor="start" class="to-tick">0</text>
      <text x="${pMidX[0].toFixed(1)}" y="${pMidX[1].toFixed(1)}" text-anchor="middle" class="to-tick">${esc(axis)} · ${count} 核</text>
      <text x="${pEnd[0].toFixed(1)}" y="${pEnd[1].toFixed(1)}" text-anchor="end" class="to-tick">${totalW.toLocaleString('en-US')}</text>
      <text x="${pY[0].toFixed(1)}" y="${pY[1].toFixed(1)}" text-anchor="end" class="to-tick">${esc(d0.split(' ')[0])}</text>
      <text x="${pZ[0].toFixed(1)}" y="${pZ[1].toFixed(1)}" text-anchor="end" class="to-tick">${esc(d2.split(' ')[0])}</text>
    </svg>`;
  }

  // ---------- 2.5D Core -> 4 PE Exploded 3D Sub-Tensor ----------
  function buildPeZoomIso(tDesc, slice, focusPe) {
    const mode = tDesc.mode;
    const light = document.documentElement.dataset.theme === 'light';
    const pal = light
      ? { top: '#b8dfd0', left: '#94c7b3', right: '#7ab59e', stroke: 'rgba(18,74,52,0.35)', selTop: '#35a978', selLeft: '#24895e', selRight: '#1d714d', selStroke: '#d97706', idleStroke: 'rgba(0,0,0,0.22)', idleFill: 'rgba(0,0,0,0.03)' }
      : { top: '#1d4034', left: '#153128', right: '#112620', stroke: 'rgba(110,214,168,0.35)', selTop: '#45b885', selLeft: '#2d8f65', selRight: '#247351', selStroke: '#ffd866', idleStroke: 'rgba(255,255,255,0.2)', idleFill: 'rgba(255,255,255,0.02)' };

    // Shared-read (Window KV / Replicated): 1 floating 3D shared block over 4 isometric PE pads
    if (mode === 'grid-window-pos' || mode === 'replicated') {
      const W = 188, D = 72, H = 30;
      const padW = (W - 18) / 4;
      let pads = '';
      slice.peSlices.forEach((p, i) => {
        const x = i * (padW + 6);
        const sel = focusPe === p.pe;
        const pc = isoP(x + padW * 0.5, D * 0.5, 10);
        pads += `<g class="to-hit" data-to-pe="${p.pe}">
          ${isoBox(x, 0, 0, padW, D, 8, sel ? pal.selTop : pal.top, sel ? pal.selLeft : pal.left, sel ? pal.selRight : pal.right, sel ? pal.selStroke : pal.stroke, sel ? 1.5 : 0.7)}
          <text x="${pc[0].toFixed(1)}" y="${pc[1].toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" class="${sel ? 'to-txt-sel' : 'to-txt'}" pointer-events="none">PE${p.pe}</text>
        </g>`;
      });
      const topMid = isoP(W * 0.5, D * 0.5, 24 + H);
      return `<svg class="to-svg is-iso" viewBox="-98 -68 298 188">
        ${pads}
        ${isoBox(0, 0, 24, W, D, H, pal.selTop, pal.selLeft, pal.selRight, pal.selStroke, 1.1)}
        <text x="${topMid[0].toFixed(1)}" y="${topMid[1].toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" class="to-txt-sel" pointer-events="none">共享片上块 · ${esc(slice.localShape)}</text>
      </svg>`;
    }

    // Stacked along Y (Token / Head horizontal split) vs Exploded along X (Column split / Parity)
    const stackY = (mode === 'linear-h80-token' || mode === 'grid-token-head' || mode === 'grid-roots-16');
    const W = 186, D = 84, H = 42, gap = 7;
    let body = '';
    let popped = '';

    slice.peSlices.forEach((p, i) => {
      const sel = focusPe === p.pe;
      const zLift = sel && !p.inactive ? 9 : 0;
      const x = stackY ? 0 : i * ((W - gap * 3) / 4 + gap);
      const y = stackY ? i * ((D - gap * 3) / 4 + gap) : 0;
      const w = stackY ? W : (W - gap * 3) / 4;
      const d = stackY ? (D - gap * 3) / 4 : D;
      const h = p.inactive ? 14 : H;

      let shapeMarkup;
      if (p.inactive) {
        shapeMarkup = isoBox(x, y, 0, w, d, h, pal.idleFill, pal.idleFill, pal.idleFill, sel ? pal.selStroke : pal.idleStroke, sel ? 1.4 : 0.85, '3 2');
      } else {
        shapeMarkup = isoBox(x, y, zLift, w, d, h,
          sel ? pal.selTop : pal.top, sel ? pal.selLeft : pal.left, sel ? pal.selRight : pal.right,
          sel ? pal.selStroke : pal.stroke, sel ? 1.6 : 0.8);
      }

      const pMid = isoP(x + w * 0.5, y + d * 0.5, zLift + h + 1);
      const pSub = isoP(x + w * 0.5, y + d + 11, 0);
      const shortLbl = p.inactive ? '空闲' : (p.label.length > 14 ? p.label.slice(0, 13) + '…' : p.label);
      const grp = `<g class="to-hit" data-to-pe="${p.pe}">
        ${shapeMarkup}
        <text x="${pMid[0].toFixed(1)}" y="${pMid[1].toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="600" class="${p.inactive ? 'to-tick' : (sel ? 'to-txt-sel' : 'to-txt')}" pointer-events="none">PE${p.pe}</text>
        ${!stackY ? `<text x="${pSub[0].toFixed(1)}" y="${pSub[1].toFixed(1)}" text-anchor="middle" font-size="8.5" class="${sel ? 'to-txt-focus' : 'to-tick'}" pointer-events="none">${esc(shortLbl)}</text>` : ''}
        <title>PE${p.pe} · ${esc(p.label)} · ${esc(p.shape)}</title>
      </g>`;

      if (sel) popped += grp;
      else body += grp;
    });

    const stackLabels = stackY ? slice.peSlices.map((p, i) => {
      const y = i * ((D - gap * 3) / 4 + gap) + (D - gap * 3) / 8;
      const pt = isoP(W + 10, y, 16);
      const sel = focusPe === p.pe;
      return `<text x="${pt[0].toFixed(1)}" y="${pt[1].toFixed(1)}" font-size="9" class="${sel ? 'to-txt-focus' : 'to-tick'}">PE${p.pe} · ${esc(p.label)}</text>`;
    }).join('') : '';

    return `<svg class="to-svg is-iso" viewBox="-106 -58 332 192">
      ${body}${popped}${stackLabels}
    </svg>`;
  }

  // ==================== Ortho (2D Top-Down) Tensor Geometry Builders ====================
  function buildFullTensorSvg(tDesc, focusCore) {
    const mode = tDesc.mode;
    const owners = tDesc.owners;
    const focusIdx = Number(String(focusCore || 'c0').replace(/^c/, '')) || 0;

    if (mode === 'grid-token-head' || mode === 'grid-roots-16') {
      const W = 460, H = 178, x0 = 52, y0 = 26, bw = 396, bh = 142;
      const cellW = bw / 2, cellH = bh / 8;
      const faInfo = FA_CORE_INFO.get(focusCore);
      const isRep = mode === 'grid-token-head';
      let cells = '';
      for (let t = 0; t < 8; t++) {
        const cy = y0 + t * cellH;
        cells += `<text x="${x0 - 8}" y="${cy + cellH / 2 + 3.5}" text-anchor="end" class="to-tick">T${t}</text>`;
        for (let half = 0; half < 2; half++) {
          const cx = x0 + half * cellW;
          const grp = FA_GROUPS[t * 2 + half];
          const isSel = faInfo && faInfo.token === t && faInfo.half === half && (isRep || faInfo.isRoot);
          const target = isSel ? focusCore : grp.rootCore;
          const lbl = isRep ? `${grp.rootCore} 等 5 核 · 头 ${grp.headStart}–${grp.headEnd - 1}` : `根核 ${grp.rootCore} · 头 ${grp.headStart}–${grp.headEnd - 1}`;
          cells += `<g class="to-hit" data-to-core="${target}">
            <rect x="${cx + 1.5}" y="${cy + 1}" width="${cellW - 3}" height="${cellH - 2}" rx="3" class="to-cell ${isSel ? 'is-sel' : ''}"/>
            <text x="${cx + 8}" y="${cy + cellH / 2 + 3.5}" font-size="9.5" class="${isSel ? 'to-txt-sel' : 'to-txt'}">${lbl}</text>
            <title>Token ${t} · 头 ${grp.headStart}–${grp.headEnd - 1} · 组根 ${grp.rootCore}</title>
          </g>`;
        }
      }
      return {
        svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
          <text x="${x0 + cellW / 2}" y="15" text-anchor="middle" class="to-axis">头 0–31（32 头）</text>
          <text x="${x0 + cellW * 1.5}" y="15" text-anchor="middle" class="to-axis">头 32–63（32 头）</text>
          <text x="12" y="${y0 + bh / 2}" class="to-axis" transform="rotate(-90 12 ${y0 + bh / 2})" text-anchor="middle">Token (0–7)</text>
          ${cells}
        </svg>`,
        note: isRep ? '纵轴 Token × 横轴 64 头切为 16 块（每块在同列 5 核各存一份，头宽 D=512 不切）。' : '5 核归约后每块仅落在 1 个组根核（共 16 块拼成完整 [8, 64, 512]）。'
      };
    }

    if (mode === 'grid-window-pos') {
      const W = 460, H = 136, x0 = 18, y0 = 32, bw = 424, bh = 74;
      const faInfo = FA_CORE_INFO.get(focusCore);
      const grp = faInfo ? FA_GROUPS[faInfo.groupId] : FA_GROUPS[0];
      let segs = '';
      WINDOW_SPLITS.forEach(([a, b], row) => {
        const sx = x0 + (a / 128) * bw, sw = ((b - a) / 128) * bw;
        const cid = grp.members[row];
        const isSel = focusCore === cid;
        segs += `<g class="to-hit" data-to-core="${cid}">
          <rect x="${(sx + 1).toFixed(1)}" y="${y0}" width="${(sw - 2).toFixed(1)}" height="${bh}" rx="4" class="to-cell ${isSel ? 'is-sel' : ''}"/>
          <text x="${(sx + sw / 2).toFixed(1)}" y="${y0 + 27}" text-anchor="middle" font-size="11" font-weight="600" class="${isSel ? 'to-txt-sel' : 'to-txt'}">${cid}（行 ${row}）</text>
          <text x="${(sx + sw / 2).toFixed(1)}" y="${y0 + 45}" text-anchor="middle" font-size="10" class="to-tick">槽 [${a}, ${b})</text>
          <text x="${(sx + sw / 2).toFixed(1)}" y="${y0 + 60}" text-anchor="middle" font-size="9.5" class="to-tick">${b - a} 槽</text>
        </g>`;
      });
      const ticks = [0, 26, 52, 78, 103, 128].map(v => `<text x="${(x0 + (v / 128) * bw).toFixed(1)}" y="${y0 + bh + 15}" text-anchor="middle" class="to-tick">${v}</text>`).join('');
      return {
        svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
          <text x="${x0}" y="16" class="to-axis">当前列组：Token ${grp.token} · 头 ${grp.headStart}–${grp.headEnd - 1} · 128 个窗口槽位</text>
          ${segs}${ticks}
        </svg>`,
        note: '16 个注意力组结构相同；点击任一窗口段切换至同列对应行核心。'
      };
    }

    if (mode === 'replicated') {
      const W = 460, H = 114, x0 = 24, y0 = 30, bw = 412, bh = 62;
      const firstCore = owners[0] || 'c0';
      const shortName = tDesc.name.length > 26 ? tDesc.name.slice(0, 25) + '…' : tDesc.name;
      return {
        svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
          <text x="${x0}" y="16" class="to-axis">小张量未切分 · 共 ${owners.length} 个核心各自持有完整副本</text>
          <g class="to-hit" data-to-core="${owners.includes(focusCore) ? focusCore : firstCore}">
            <rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="6" class="to-cell is-sel"/>
            <text x="${x0 + bw / 2}" y="${y0 + 26}" text-anchor="middle" font-size="11.5" font-weight="600" class="to-txt-sel">${esc(shortName)}</text>
            <text x="${x0 + bw / 2}" y="${y0 + 45}" text-anchor="middle" font-size="10" class="to-txt">${esc(tDesc.dtype)} · ${esc(tDesc.totalBytes)}（单核完整副本）</text>
          </g>
        </svg>`,
        note: '在右侧芯片上点击任意青绿色核心，均可查看该核内 4 个执行单元如何使用此张量。'
      };
    }

    // Linear sharded axis (64 / 80 / 40 / 120 / N cores with uniform or custom extents)
    const W = 460, H = 152, x0 = 48, y0 = 32, bw = 398, bh = 90;
    const count = Math.max(1, owners.length);
    const axis = tDesc.splitAxis || '轴';
    const extents = tDesc.extents;
    const totalW = extents ? extents.reduce((a, b) => a + b, 0) : (tDesc.splitTotal || (axis === 'H' ? 5120 : count));
    let cursor = 0;
    let strips = '';
    let activeRect = '';
    for (let i = 0; i < count; i++) {
      const cid = owners[i];
      const wVal = extents ? extents[i] : (totalW / count);
      const sx = x0 + (cursor / totalW) * bw;
      const sw = (wVal / totalW) * bw;
      const isSel = cid === focusCore;
      const cSlice = tDesc.sliceForCore(cid);
      const rangeTxt = tDesc.sInfo.lines[i]?.range || cSlice?.coord || `${axis} 片 ${i}`;
      strips += `<g class="to-hit" data-to-core="${cid}">
        <rect x="${sx.toFixed(2)}" y="${y0}" width="${Math.max(1.2, sw).toFixed(2)}" height="${bh}" class="to-strip ${i % 2 ? 'alt' : ''} ${isSel ? 'is-sel' : ''}"/>
        <title>${cid} · ${rangeTxt}</title>
      </g>`;
      if (isSel) {
        const shortRange = rangeTxt.length > 26 ? rangeTxt.slice(0, 25) + '…' : rangeTxt;
        const lx = Math.min(x0 + bw - 140, Math.max(x0, sx - 10));
        activeRect = `<g class="to-static-focus">
          <rect x="${sx.toFixed(2)}" y="${y0}" width="${Math.max(2, sw).toFixed(2)}" height="${bh}" fill="none" stroke="var(--focus, #ffd866)" stroke-width="2" pointer-events="none"/>
          <text x="${lx.toFixed(1)}" y="${y0 - 7}" font-size="10" fill="var(--focus, #ffd866)" font-weight="600">${cid}: ${esc(shortRange)}</text>
        </g>`;
      }
      cursor += wVal;
    }

    const tickVals = [0, 0.25, 0.5, 0.75, 1];
    const ticks = tickVals.map((frac, idx) => {
      const tx = x0 + frac * bw;
      const val = Math.round(frac * totalW);
      return `<line x1="${tx}" y1="${y0 + bh}" x2="${tx}" y2="${y0 + bh + 4}" stroke="currentColor" opacity="0.35"/>
        <text x="${tx}" y="${y0 + bh + 15}" text-anchor="${idx === 0 ? 'start' : idx === 4 ? 'end' : 'middle'}" class="to-tick">${val.toLocaleString('en-US')}</text>`;
    }).join('');

    const perSlice = Math.round(totalW / count);
    const axisHeader = extents
      ? `横轴：沿 ${axis} 维切分为 ${count} 核（变长分片）`
      : `横轴：沿 ${axis} 维（0 → ${totalW.toLocaleString('en-US')}）切分为 ${count} 核（每核 ${perSlice}）`;

    return {
      svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
        <text x="${x0}" y="14" class="to-axis">${esc(axisHeader)}</text>
        <text x="12" y="${y0 + bh / 2}" class="to-axis" transform="rotate(-90 12 ${y0 + bh / 2})" text-anchor="middle">非切分维</text>
        ${strips}${activeRect}${ticks}
      </svg>`,
      note: '点击横轴任意切片区间，右侧 120 核芯片同步定位到对应核心。'
    };
  }

  function buildPeZoomSvg(tDesc, slice, focusPe) {
    const W = 460, H = 144, x0 = 44, y0 = 26, bw = 402, bh = 108;
    const mode = tDesc.mode;

    if (mode === 'linear-h80-token' || mode === 'grid-token-head' || mode === 'grid-roots-16') {
      const rowH = bh / 4;
      const isHead = mode !== 'linear-h80-token';
      const blocks = slice.peSlices.map((p, i) => {
        const y = y0 + i * rowH;
        const sel = focusPe === p.pe;
        return `<g class="to-hit" data-to-pe="${p.pe}">
          <rect x="${x0}" y="${(y + 1.5).toFixed(1)}" width="${bw}" height="${(rowH - 3).toFixed(1)}" rx="4" class="to-pe-box ${sel ? 'is-sel' : ''}"/>
          <text x="${x0 + 12}" y="${(y + rowH / 2 + 4).toFixed(1)}" font-size="11.5" font-weight="600" class="${sel ? 'to-txt-focus' : 'to-txt'}">PE${p.pe} · ${esc(p.label)}</text>
          <text x="${x0 + bw - 12}" y="${(y + rowH / 2 + 4).toFixed(1)}" text-anchor="end" font-size="10.5" class="to-tick">${esc(p.shape)} · ${esc(p.bytes)}</text>
        </g>`;
      }).join('');
      return {
        svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
          <text x="${x0}" y="14" class="to-axis">${isHead ? '横轴：头宽 D (512，不切)' : '横轴：本核隐藏维 64 列（不切）'}</text>
          <text x="14" y="${y0 + bh / 2}" class="to-axis" transform="rotate(-90 14 ${y0 + bh / 2})" text-anchor="middle">${isHead ? '纵切 4×8 头' : '纵切 4×2 Token'}</text>
          ${blocks}
        </svg>`,
        note: `单核本地切片 ${slice.localShape} 沿纵轴均分给 4 个执行单元；点击任一块与右侧 2×2 小格同步聚焦。`
      };
    }

    if (mode === 'grid-window-pos' || mode === 'replicated') {
      const subW = bw / 4;
      const peTabs = slice.peSlices.map((p, i) => {
        const sx = x0 + i * subW;
        const sel = focusPe === p.pe;
        return `<g class="to-hit" data-to-pe="${p.pe}">
          <rect x="${(sx + 2).toFixed(1)}" y="${y0 + 64}" width="${(subW - 4).toFixed(1)}" height="40" rx="4" class="to-pe-box ${sel ? 'is-sel' : ''}"/>
          <text x="${(sx + subW / 2).toFixed(1)}" y="${y0 + 82}" text-anchor="middle" font-size="11.5" font-weight="600" class="${sel ? 'to-txt-focus' : 'to-txt'}">PE${p.pe}</text>
          <text x="${(sx + subW / 2).toFixed(1)}" y="${y0 + 96}" text-anchor="middle" font-size="9.5" class="to-tick">共享读取</text>
        </g>`;
      }).join('');
      return {
        svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
          <text x="${x0}" y="14" class="to-axis">本核数据块不二次切分，核内 4 个执行单元共享读取</text>
          <rect x="${x0}" y="${y0}" width="${bw}" height="44" rx="5" class="to-cell is-sel"/>
          <text x="${x0 + bw / 2}" y="${y0 + 20}" text-anchor="middle" font-size="11.5" font-weight="600" class="to-txt-sel">本核共享块 · ${esc(slice.coord)}</text>
          <text x="${x0 + bw / 2}" y="${y0 + 35}" text-anchor="middle" font-size="10" class="to-txt">${esc(slice.localShape)} · ${esc(slice.bytes)}</text>
          <line x1="${x0 + bw / 2}" y1="${y0 + 44}" x2="${x0 + bw / 2}" y2="${y0 + 64}" stroke="var(--data-green, #45b885)" stroke-dasharray="3 2"/>
          ${peTabs}
        </svg>`,
        note: '核内 4 个执行单元读取同一份片上块，各自处理负责的通道或注意力头。'
      };
    }

    // Vertical column cuts (4 PEs side-by-side, showing idle PEs as dashed boxes)
    const allSlices = slice.peSlices;
    const activeSlices = allSlices.filter(p => !p.inactive);
    const colW = bw / allSlices.length;
    const cols = allSlices.map((p, i) => {
      const sx = x0 + i * colW;
      const sel = focusPe === p.pe;
      if (p.inactive) {
        return `<g class="to-hit" data-to-pe="${p.pe}">
          <rect x="${(sx + 2).toFixed(1)}" y="${y0}" width="${(colW - 4).toFixed(1)}" height="${bh}" rx="5" class="to-pe-idle ${sel ? 'is-sel' : ''}"/>
          <text x="${(sx + colW / 2).toFixed(1)}" y="${y0 + 44}" text-anchor="middle" font-size="12" font-weight="600" class="to-tick">PE${p.pe}</text>
          <text x="${(sx + colW / 2).toFixed(1)}" y="${y0 + 64}" text-anchor="middle" font-size="10" class="to-tick">本阶段空闲</text>
        </g>`;
      }
      return `<g class="to-hit" data-to-pe="${p.pe}">
        <rect x="${(sx + 2).toFixed(1)}" y="${y0}" width="${(colW - 4).toFixed(1)}" height="${bh}" rx="5" class="to-pe-box ${sel ? 'is-sel' : ''}"/>
        <text x="${(sx + colW / 2).toFixed(1)}" y="${y0 + 38}" text-anchor="middle" font-size="12" font-weight="600" class="${sel ? 'to-txt-focus' : 'to-txt'}">PE${p.pe}</text>
        <text x="${(sx + colW / 2).toFixed(1)}" y="${y0 + 58}" text-anchor="middle" font-size="10.5" class="to-txt">${esc(p.shape)}</text>
        <text x="${(sx + colW / 2).toFixed(1)}" y="${y0 + 78}" text-anchor="middle" font-size="9.5" class="to-tick">${esc(p.label.replace(/^H\s+/, ''))}</text>
      </g>`;
    }).join('');

    const note = mode === 'linear-h80-parity'
      ? `按奇偶核配对：本核仅 ${activeSlices.map(p => 'PE' + p.pe).join('/')} 沿横轴各归约 32 列，其余 2 个执行单元空闲。`
      : mode === 'linear-woa-64'
        ? '本核 128 个输出列沿横轴均分给 4 个执行单元，每个执行单元负责 32 列（N32）。'
        : mode === 'linear-wob-64'
          ? '本核 4 个执行单元沿输出维 H (5120) 按 32 列块模 4 轮转各算 40 块（共 1280 列）。'
          : tDesc.verifiedPe
            ? `沿横轴隐藏维均分 4 份（每个执行单元负责 ${mode === 'linear-h40-cols' ? '32' : '16'} 列）。`
            : '本核切片按 4 个执行单元均衡拆分（核集实测 · 切分推导）。';

    return {
      svg: `<svg class="to-svg" viewBox="0 0 ${W} ${H}">
        <text x="${x0}" y="14" class="to-axis">横轴：本核切片在核内 4 个执行单元之间的切分</text>
        <text x="14" y="${y0 + bh / 2}" class="to-axis" transform="rotate(-90 14 ${y0 + bh / 2})" text-anchor="middle">核内切分</text>
        ${cols}
      </svg>`,
      note
    };
  }

  // ==================== Choreographed Cross-Stage Sharding Animation ====================
  const NS_SVG = 'http://www.w3.org/2000/svg';
  let activeAnim = null;

  function makeOverlayEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS(NS_SVG, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text != null) el.textContent = text;
    return el;
  }

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp01(t) { return Math.max(0, Math.min(1, t)); }

  function findVisibleRect(selector) {
    const nodes = document.querySelectorAll(selector);
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return { el, rect: r };
    }
    return null;
  }

  function findVisibleNodes(selector) {
    const out = [];
    document.querySelectorAll(selector).forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push({ el, rect: r });
    });
    return out;
  }

  function clearAnimClasses() {
    document.querySelectorAll('.to-anim-running, .to-anim-extracted, .to-anim-slot-dashed, .to-anim-dim, .to-anim-lit, .to-anim-head, .to-anim-done').forEach(el => {
      el.classList.remove('to-anim-running', 'to-anim-extracted', 'to-anim-slot-dashed', 'to-anim-dim', 'to-anim-lit', 'to-anim-head', 'to-anim-done');
    });
    document.querySelectorAll('.to-iso-flush.is-shown').forEach(el => {
      el.classList.remove('is-shown');
    });
  }

  function stopAnimation() {
    if (activeAnim) {
      activeAnim.cancelled = true;
      if (activeAnim.raf) cancelAnimationFrame(activeAnim.raf);
      const root = activeAnim.container;
      window.atlasTransport.update(root,0,false,'切分');
      setStatusText(root,'');
      activeAnim = null;
    }
    clearAnimClasses();
    const overlay = document.getElementById('shard-anim-overlay');
    if (overlay) overlay.replaceChildren();

  }

  function setStatusText(container, text) {
    const el = container?.querySelector('#to-anim-status');
    if (el) el.textContent = text;
  }

  // Play either full sequence (slow first core split -> fly into PEs -> accelerating marquee across all cores)
  // or single-core split -> fly when user clicks a specific strip.
  function playShardingAnimation(tDesc, container, opts = {}) {
    if (!container?.isConnected) return;
    stopAnimation();
    const overlay = document.getElementById('shard-anim-overlay');
    if (!overlay || !tDesc || !tDesc.owners?.length || !container?.isConnected) return;

    const owners = tDesc.owners;
    const singleCore = opts.singleCore || null;
    const startCore = singleCore || owners[0];
    const slice = tDesc.sliceForCore(startCore);
    if (!slice) return;

    const srcHit = container.querySelector(`[data-to-core="${startCore}"]`);
    if (!srcHit) return;
    const srcRect = srcHit.getBoundingClientRect();
    if (!srcRect.width || !srcRect.height) return;

    // Determine target active PEs on the right Die
    const activePes = slice.peSlices.filter(p => !p.inactive);
    const peTargets = activePes.map(p => {
      const hit = findVisibleRect(`[data-die-core="${startCore}"][data-die-pe="${p.pe}"]`);
      return {
        pe: p.pe,
        label: p.label,
        shape: p.shape,
        el: hit?.el || null,
        rect: hit?.rect || null
      };
    }).filter(t => t.rect);

    if (!peTargets.length) return;

    const anim = { container, cancelled:false, raf:0, paused:!!opts.paused, singleCore };
    activeAnim = anim;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    overlay.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    overlay.replaceChildren();

    // Collect left strips and right active PE polygons for fast class toggling during full animation
    const leftMap = new Map();
    container.querySelectorAll('[data-to-core]').forEach(el => {
      if (!leftMap.has(el.dataset.toCore)) leftMap.set(el.dataset.toCore, el);
    });
    const rightPeMap = new Map();
    findVisibleNodes('[data-die-core][data-die-pe][data-pe-active="1"]').forEach(({ el }) => {
      const cid = el.getAttribute('data-die-core');
      if (!rightPeMap.has(cid)) rightPeMap.set(cid, []);
      rightPeMap.get(cid).push(el);
    });

    if (!singleCore) {
      // Dim all strips & active right PEs so they progressively light up as pieces land
      leftMap.forEach(el => el.classList.add('to-anim-dim'));
      rightPeMap.forEach(list => list.forEach(el => el.classList.add('to-anim-dim')));
    }

    // Detect whether left stage is in 2.5D isometric mode
    const isoSvg = srcHit.closest('svg.is-iso');
    const isoRaw = isoSvg ? srcHit.dataset.isoBox : null;
    const isIsoAnim = Boolean(isoSvg && isoRaw);
    const lightTheme = document.documentElement.dataset.theme === 'light';
    const animPal = {
      top: isIsoAnim ? 'url(#to-face-selTop)' : 'url(#to-face-selFlat)',
      left: 'url(#to-face-selLeft)', right: 'url(#to-face-selRight)',
      stroke: lightTheme ? tensorSurface(tDesc,isIsoAnim).pal.selStroke : PtoTensorRoleGlyph.role(tDesc.kind).color
    };

    // Geometry for Phase 1 (Extract -> Split into N pieces -> Slow fly to PE targets)
    const pieceCount = peTargets.length;
    const tExtract = singleCore ? 420 : 800;
    const tSplit = singleCore ? 600 : 1140;
    const tFly = singleCore ? 880 : 1580;
    const stagger = singleCore ? 130 : 290;
    const totalPhase1 = tExtract + tSplit + tFly + stagger * (pieceCount - 1) + 220;

    // 2D ortho geometry
    const baseW = Math.max(16, Math.min(34, srcRect.width * 2.2));
    const baseH = Math.max(56, Math.min(130, srcRect.height));
    const sx = srcRect.left + srcRect.width / 2 - baseW / 2;
    const sy = srcRect.top + srcRect.height / 2 - baseH / 2;
    const extractX = sx + 26;
    const extractY = sy - 10;
    const gap = pieceCount <= 2 ? 16 : 8;
    const pieceH = (baseH - gap * (pieceCount - 1)) / pieceCount;

    // 2.5D isometric screen-space geometry (exact pixel match via SVG CTM)
    let isoGeo = null;
    if (isIsoAnim) {
      const [bx, by, bz, bw, bd, bh] = isoRaw.split(',').map(Number);
      const ctm = isoSvg.getScreenCTM();
      const scale = ctm ? (Math.hypot(ctm.a, ctm.b) || 1) : 1;
      const [imx, imy] = isoP(bx + bw * 0.5, by + bd * 0.5, bz + bh * 0.5);
      const srcCx = ctm ? (imx * ctm.a + imy * ctm.c + ctm.e) : (srcRect.left + srcRect.width * 0.5);
      const srcCy = ctm ? (imx * ctm.b + imy * ctm.d + ctm.f) : (srcRect.top + srcRect.height * 0.5);
      const w0 = Math.max(3, bw * scale);
      const d0 = Math.max(16, bd * scale);
      const h0 = Math.max(24, bh * scale);
      const wExt = Math.max(12, Math.min(w0 < 10 ? 15 : w0, 44));
      const dExt = Math.max(26, Math.min(d0, 96));
      const hExt = Math.max(pieceCount >= 4 ? 86 : 74, Math.min(h0, 102));
      const extCx = srcCx + 24;
      const extCy = srcCy - 34;
      const gapZ = pieceCount <= 2 ? 18 : 9;
      const subH = hExt / pieceCount;
      isoGeo = { srcCx, srcCy, w0, d0, h0, wExt, dExt, hExt, extCx, extCy, gapZ, subH };
    }

    // Create SVG elements for Phase 1
    const trailLayer = makeOverlayEl('g');
    const pieceLayer = makeOverlayEl('g');
    const fxLayer = makeOverlayEl('g');
    overlay.append(trailLayer, pieceLayer, fxLayer);

    const cutLines = [];
    if (isIsoAnim) {
      for (let k = 0; k < Math.max(1, pieceCount - 1); k++) {
        const pl = makeOverlayEl('polyline', {
          fill: 'none', stroke: animPal.stroke, 'stroke-width': 2.1,
          'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0
        });
        fxLayer.append(pl);
        cutLines.push(pl);
      }
    } else {
      const cutLine = makeOverlayEl('line', {
        stroke: animPal.stroke, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0
      });
      fxLayer.append(cutLine);
      cutLines.push(cutLine);
    }

    function setIsoPrism(p, cx, cy, w, d, h, opacity = 0.98) {
      const pt = (ox, oy, oz) => {
        const dx = ox * w, dy = oy * d, dz = oz * h;
        return `${(cx + (dx - dy) * COS30).toFixed(1)},${(cy + (dx + dy) * 0.5 - dz).toFixed(1)}`;
      };
      p.left.setAttribute('points', `${pt(-0.5, 0.5, -0.5)} ${pt(0.5, 0.5, -0.5)} ${pt(0.5, 0.5, 0.5)} ${pt(-0.5, 0.5, 0.5)}`);
      p.right.setAttribute('points', `${pt(0.5, -0.5, -0.5)} ${pt(0.5, 0.5, -0.5)} ${pt(0.5, 0.5, 0.5)} ${pt(0.5, -0.5, 0.5)}`);
      p.top.setAttribute('points', `${pt(-0.5, -0.5, 0.5)} ${pt(0.5, -0.5, 0.5)} ${pt(0.5, 0.5, 0.5)} ${pt(-0.5, 0.5, 0.5)}`);
      p.g.setAttribute('opacity', opacity.toFixed(2));
    }

    function setIsoCutPolyline(pl, cx, cy, w, d, alpha) {
      const ex = 6;
      const p1x = cx + (-0.5 * w - 0.5 * d) * COS30 - ex;
      const p1y = cy + (-0.5 * w + 0.5 * d) * 0.5 - ex * 0.45;
      const p2x = cx + (0.5 * w - 0.5 * d) * COS30;
      const p2y = cy + (0.5 * w + 0.5 * d) * 0.5;
      const p3x = cx + (0.5 * w + 0.5 * d) * COS30 + ex;
      const p3y = cy + (0.5 * w - 0.5 * d) * 0.5 - ex * 0.45;
      pl.setAttribute('points', `${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)} ${p3x.toFixed(1)},${p3y.toFixed(1)}`);
      pl.setAttribute('opacity', alpha.toFixed(2));
    }

    const pieces = peTargets.map((tgt, i) => {
      const g = makeOverlayEl('g');
      let rect = null, left = null, right = null, top = null;
      if (isIsoAnim) {
        left = makeOverlayEl('polygon', { fill: animPal.left, stroke: animPal.stroke, 'stroke-width': 1.25, 'stroke-linejoin': 'round' });
        right = makeOverlayEl('polygon', { fill: animPal.right, stroke: animPal.stroke, 'stroke-width': 1.25, 'stroke-linejoin': 'round' });
        top = makeOverlayEl('polygon', { fill: animPal.top, stroke: animPal.stroke, 'stroke-width': 1.35, 'stroke-linejoin': 'round' });
        g.append(left, right, top);
      } else {
        rect = makeOverlayEl('rect', {
          rx: 3, fill: animPal.top, stroke: animPal.stroke, 'stroke-width': 1.6
        });
        g.append(rect);
      }
      const lbl = makeOverlayEl('text', {
        fill: animPal.stroke, 'font-size': 10.5, 'font-weight': 600,
        'font-family': 'var(--font-mono)', opacity: 0
      }, `PE${tgt.pe}`);
      g.append(lbl);

      const trail = makeOverlayEl('path', {
        fill: 'none', stroke: animPal.stroke, 'stroke-width': 1.25,
        'stroke-dasharray': '4 3', opacity: 0
      });
      trailLayer.append(trail);

      return { g, rect, left, right, top, lbl, trail, tgt, idx: i, landed: false };
    });

    // Painter's order: in 2.5D, lower-Z pieces (larger index) render beneath higher-Z pieces (index 0 on top)
    if (isIsoAnim) {
      for (let i = pieces.length - 1; i >= 0; i--) pieceLayer.append(pieces[i].g);
    } else {
      pieces.forEach(p => pieceLayer.append(p.g));
    }

    function spawnRipple(cx, cy, color = animPal.stroke, maxR = 20) {
      if (anim.paused) return;
      const ring = makeOverlayEl('circle', {
        cx: cx.toFixed(1), cy: cy.toFixed(1), r: 4,
        fill: 'none', stroke: color, 'stroke-width': 1.8, opacity: 0.95
      });
      fxLayer.append(ring);
      const t0 = performance.now();
      function step(now) {
        if (anim.cancelled) return;
        const u = clamp01((now - t0) / 420);
        ring.setAttribute('r', (4 + easeOutCubic(u) * maxR).toFixed(1));
        ring.setAttribute('opacity', (1 - u).toFixed(2));
        if (u < 1) requestAnimationFrame(step);
        else ring.remove();
      }
      requestAnimationFrame(step);
    }

    const peNames = peTargets.map(t => `PE${t.pe}`).join(' / ');
    // One clock covers extraction, splitting, flight and the accelerating core sweep.
    const sweep = [];
    let duration = totalPhase1;
    if (!singleCore) for (let i=1;i<owners.length;i++) {
      sweep.push(duration);
      duration += Math.max(14, Math.round(230 * Math.pow(0.83, i-1)));
    }
    let elapsed = duration * clamp01((opts.progress || 0)/100);
    let last = performance.now();
    let swept = 0;
    function tick(now) {
      if (anim.cancelled) return;
      if (!container.isConnected) { stopAnimation(); return; }
      if (!anim.paused) elapsed += Math.max(0,now-last)*(container.playRate || 1);
      last = now;
      if (elapsed >= duration) { finishAnim(); return; }
      if (!swept) framePhase1(elapsed);
      while (swept < sweep.length && elapsed >= sweep[swept]) startMarquee(++swept);
      window.atlasTransport.update(container,100*elapsed/duration,!anim.paused,'切分');
      if (!anim.paused) anim.raf = requestAnimationFrame(tick);
    }
    anim.toggle = () => {
      cancelAnimationFrame(anim.raf);
      anim.paused = !anim.paused;
      last = performance.now();
      tick(last);
    };
    const leftSvg = srcHit.closest('svg');
    if (leftSvg) leftSvg.classList.add('to-anim-running');
    const flushSlotEl = isIsoAnim ? container.querySelector(`[data-to-flush="${startCore}"]`) : null;
    if (isIsoAnim && !singleCore) {
      container.querySelectorAll('[data-to-flush]').forEach(fEl => {
        const fCid = fEl.dataset.toFlush;
        if (fCid && fCid !== startCore && leftMap.has(fCid)) {
          leftMap.get(fCid).classList.add('to-anim-extracted');
          fEl.classList.add('is-shown', 'to-anim-dim');
          leftMap.set(fCid, fEl);
        }
      });
    }
    if (leftMap.has(startCore)) {
      leftMap.get(startCore).classList.remove('to-anim-dim');
      if (isIsoAnim) {
        // Hide static 2.5D wafer so the original slot shows its dashed wireframe while the 3D prism extracts & splits
        leftMap.get(startCore).classList.add('to-anim-extracted');
      } else {
        // In ortho (top-down), show the original slot as a hollow dashed outline while extracted & split
        leftMap.get(startCore).classList.add('to-anim-slot-dashed');
      }
    }

    function framePhase1(elapsed) {

      if (isIsoAnim) {
        const g = isoGeo;
        if (elapsed < tExtract) {
          setStatusText(container, `① 提取 ${startCore} 切片（${slice.coord}）`);
          const u = easeOutCubic(elapsed / tExtract);
          const curCx = g.srcCx + (g.extCx - g.srcCx) * u;
          const curCy = g.srcCy + (g.extCy - g.srcCy) * u;
          const curW = g.w0 + (g.wExt - g.w0) * u;
          const curD = g.d0 + (g.dExt - g.d0) * u;
          const curH = g.h0 + (g.hExt - g.h0) * u;
          // Draw single unified 3D slab during extraction (no premature seam)
          pieces.forEach((p, i) => {
            if (i === 0) setIsoPrism(p, curCx, curCy, curW, curD, curH, 0.98);
            else p.g.setAttribute('opacity', '0');
            p.lbl.setAttribute('opacity', '0');
          });
        } else if (elapsed < tExtract + tSplit) {
          setStatusText(container, `② 沿核内切分为 ${pieceCount} 块（${peNames}）`);
          const u = easeInOutCubic((elapsed - tExtract) / tSplit);
          const curGap = g.gapZ * u;
          const totalH = g.hExt + curGap * (pieceCount - 1);
          const cutAlpha = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) : 0;

          for (let k = 0; k < pieceCount - 1; k++) {
            const cutY = g.extCy - totalH * 0.5 + (k + 1) * g.subH + k * curGap + curGap * 0.5;
            if (cutLines[k]) setIsoCutPolyline(cutLines[k], g.extCx, cutY, g.wExt, g.dExt, cutAlpha);
          }

          pieces.forEach((p, i) => {
            const py = g.extCy - totalH * 0.5 + i * (g.subH + curGap) + g.subH * 0.5;
            setIsoPrism(p, g.extCx, py, g.wExt, g.dExt, g.subH, 0.98);
            const lx = g.extCx + (0.5 * g.wExt + 0.5 * g.dExt) * COS30 + 9;
            const ly = py + (0.5 * g.wExt - 0.5 * g.dExt) * 0.5 + 3.5;
            p.lbl.setAttribute('x', lx.toFixed(1));
            p.lbl.setAttribute('y', ly.toFixed(1));
            p.lbl.setAttribute('opacity', Math.max(0, (u - 0.22) / 0.78).toFixed(2));
          });
        } else {
          cutLines.forEach(cl => cl.setAttribute('opacity', '0'));
          setStatusText(container, `③ 落入右侧 ${startCore} 的 ${peNames}`);
          const flyBase = elapsed - (tExtract + tSplit);
          const totalH = g.hExt + g.gapZ * (pieceCount - 1);

          pieces.forEach((p, i) => {
            const localT = flyBase - i * stagger;
            const startCx = g.extCx;
            const startCy = g.extCy - totalH * 0.5 + i * (g.subH + g.gapZ) + g.subH * 0.5;
            const endCx = p.tgt.rect.left + p.tgt.rect.width * 0.5;
            const endCy = p.tgt.rect.top + p.tgt.rect.height * 0.5;
            const tgtSpan = Math.max(8, Math.min(p.tgt.rect.width, p.tgt.rect.height));
            const endW = tgtSpan * 0.78;
            const endD = tgtSpan * 0.78;
            const endH = 3.5;

            const ctrlX = (startCx + endCx) * 0.5;
            const ctrlY = Math.min(startCy, endCy) - 46 - i * 16;

            if (localT <= 0) {
              setIsoPrism(p, startCx, startCy, g.wExt, g.dExt, g.subH, 0.98);
              p.lbl.setAttribute('opacity', '1');
              return;
            }

            const u = clamp01(localT / tFly);
            const e = easeInOutCubic(u);
            const inv = 1 - e;
            const cx = inv * inv * startCx + 2 * inv * e * ctrlX + e * e * endCx;
            const cy = inv * inv * startCy + 2 * inv * e * ctrlY + e * e * endCy;
            const cw = g.wExt + (endW - g.wExt) * e;
            const cd = g.dExt + (endD - g.dExt) * e;
            const ch = g.subH + (endH - g.subH) * e;
            const alpha = u > 0.88 ? (1 - u) / 0.12 : 0.96;

            setIsoPrism(p, cx, cy, cw, cd, ch, alpha);
            const lx = cx + (0.5 * cw + 0.5 * cd) * COS30 + 7;
            const ly = cy + (0.5 * cw - 0.5 * cd) * 0.5 + 3.5;
            p.lbl.setAttribute('x', lx.toFixed(1));
            p.lbl.setAttribute('y', ly.toFixed(1));
            p.lbl.setAttribute('opacity', Math.max(0, 1 - u * 1.4).toFixed(2));

            p.trail.setAttribute('d', `M${startCx.toFixed(1)},${startCy.toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${endCx.toFixed(1)},${endCy.toFixed(1)}`);
            p.trail.setAttribute('opacity', (u < 0.85 ? 0.45 : Math.max(0, (1 - u) * 3)).toFixed(2));

            if (u >= 1 && !p.landed) {
              p.landed = true;
              if (p.tgt.el) {
                p.tgt.el.classList.remove('to-anim-dim');
                p.tgt.el.classList.add('to-anim-lit');
              }
              spawnRipple(endCx, endCy, animPal.stroke, 18);
            }
          });
        }
      } else {
        // 2D Ortho Phase 1
        const cutLine = cutLines[0];
        if (elapsed < tExtract) {
          setStatusText(container, `① 提取 ${startCore} 切片（${slice.coord}）`);
          const u = easeOutCubic(elapsed / tExtract);
          const curX = sx + (extractX - sx) * u;
          const curY = sy + (extractY - sy) * u;
          const curW = srcRect.width + (baseW - srcRect.width) * u;
          const curFullH = srcRect.height + (baseH - srcRect.height) * u;
          const subH = curFullH / pieceCount;
          pieces.forEach((p, i) => {
            p.rect.setAttribute('x', curX.toFixed(1));
            p.rect.setAttribute('y', (curY + i * subH).toFixed(1));
            p.rect.setAttribute('width', curW.toFixed(1));
            p.rect.setAttribute('height', (subH + 0.4).toFixed(1));
            p.lbl.setAttribute('opacity', '0');
          });
        } else if (elapsed < tExtract + tSplit) {
          setStatusText(container, `② 沿核内切分为 ${pieceCount} 块（${peNames}）`);
          const u = easeInOutCubic((elapsed - tExtract) / tSplit);
          const curGap = gap * u;
          const curPieceH = (baseH - curGap * (pieceCount - 1)) / pieceCount;
          const cutAlpha = u < 0.45 ? Math.sin((u / 0.45) * Math.PI) : 0;
          const midY = extractY + baseH / 2;
          cutLine.setAttribute('x1', (extractX - 10).toFixed(1));
          cutLine.setAttribute('x2', (extractX + baseW + 10).toFixed(1));
          cutLine.setAttribute('y1', midY.toFixed(1));
          cutLine.setAttribute('y2', midY.toFixed(1));
          cutLine.setAttribute('opacity', cutAlpha.toFixed(2));

          pieces.forEach((p, i) => {
            const py = extractY + i * (curPieceH + curGap);
            p.rect.setAttribute('x', extractX.toFixed(1));
            p.rect.setAttribute('y', py.toFixed(1));
            p.rect.setAttribute('width', baseW.toFixed(1));
            p.rect.setAttribute('height', curPieceH.toFixed(1));
            p.lbl.setAttribute('x', (extractX + baseW + 8).toFixed(1));
            p.lbl.setAttribute('y', (py + curPieceH / 2 + 3.5).toFixed(1));
            p.lbl.setAttribute('opacity', Math.max(0, (u - 0.25) / 0.75).toFixed(2));
          });
        } else {
          cutLine.setAttribute('opacity', '0');
          setStatusText(container, `③ 落入右侧 ${startCore} 的 ${peNames}`);
          const flyBase = elapsed - (tExtract + tSplit);
          pieces.forEach((p, i) => {
            const localT = flyBase - i * stagger;
            const startPx = extractX;
            const startPy = extractY + i * (pieceH + gap);
            const startCx = startPx + baseW / 2;
            const startCy = startPy + pieceH / 2;
            const endCx = p.tgt.rect.left + p.tgt.rect.width / 2;
            const endCy = p.tgt.rect.top + p.tgt.rect.height / 2;
            const endW = Math.max(7, p.tgt.rect.width * 0.9);
            const endH = Math.max(7, p.tgt.rect.height * 0.9);

            const ctrlX = (startCx + endCx) * 0.5;
            const ctrlY = Math.min(startCy, endCy) - 42 - i * 16;

            if (localT <= 0) {
              p.rect.setAttribute('x', startPx.toFixed(1));
              p.rect.setAttribute('y', startPy.toFixed(1));
              p.rect.setAttribute('width', baseW.toFixed(1));
              p.rect.setAttribute('height', pieceH.toFixed(1));
              p.lbl.setAttribute('opacity', '1');
              return;
            }

            const u = clamp01(localT / tFly);
            const e = easeInOutCubic(u);
            const inv = 1 - e;
            const cx = inv * inv * startCx + 2 * inv * e * ctrlX + e * e * endCx;
            const cy = inv * inv * startCy + 2 * inv * e * ctrlY + e * e * endCy;
            const cw = baseW + (endW - baseW) * e;
            const ch = pieceH + (endH - pieceH) * e;

            p.rect.setAttribute('x', (cx - cw / 2).toFixed(1));
            p.rect.setAttribute('y', (cy - ch / 2).toFixed(1));
            p.rect.setAttribute('width', cw.toFixed(1));
            p.rect.setAttribute('height', ch.toFixed(1));
            p.rect.setAttribute('opacity', u > 0.88 ? ((1 - u) / 0.12).toFixed(2) : '0.96');
            p.lbl.setAttribute('x', (cx + cw / 2 + 6).toFixed(1));
            p.lbl.setAttribute('y', (cy + 3.5).toFixed(1));
            p.lbl.setAttribute('opacity', Math.max(0, 1 - u * 1.4).toFixed(2));

            p.trail.setAttribute('d', `M${startCx.toFixed(1)},${startCy.toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${endCx.toFixed(1)},${endCy.toFixed(1)}`);
            p.trail.setAttribute('opacity', (u < 0.85 ? 0.45 : Math.max(0, (1 - u) * 3)).toFixed(2));

            if (u >= 1 && !p.landed) {
              p.landed = true;
              if (p.tgt.el) {
                p.tgt.el.classList.remove('to-anim-dim');
                p.tgt.el.classList.add('to-anim-lit');
              }
              spawnRipple(endCx, endCy, animPal.stroke, 18);
            }
          });
        }
      }

      if (elapsed >= totalPhase1) {
        if (isIsoAnim && flushSlotEl) {
          // Keep popped wafer hidden during Phase 2; reveal flush z=0 wafer in calm done state
          flushSlotEl.classList.add('is-shown', 'to-anim-done');
        } else if (leftMap.has(startCore)) {
          leftMap.get(startCore).classList.remove('to-anim-extracted', 'to-anim-slot-dashed', 'to-anim-head');
          leftMap.get(startCore).classList.add('to-anim-done');
        }
        if (singleCore || owners.length <= 1) {
          finishAnim();
        } else {
          overlay.replaceChildren(marqueeArc, marqueeRing);

        }
      }
    }

    // Phase 2: Accelerating marquee sweep across remaining owners (speed ramps up exponentially!)
    let prevMarqueeCore = null;
    const marqueeArc = makeOverlayEl('path', {
      fill: 'none', stroke: animPal.stroke, 'stroke-width': 1.15, 'stroke-dasharray': '3 3', opacity: 0
    });
    const marqueeRing = makeOverlayEl('circle', {
      r: 12, fill: 'none', stroke: animPal.stroke, 'stroke-width': 1.6, opacity: 0
    });

    function startMarquee(idx) {
      if (anim.cancelled) return;
      if (idx >= owners.length) {
        finishAnim();
        return;
      }

      const cid = owners[idx];
      if (prevMarqueeCore && leftMap.has(prevMarqueeCore)) {
        leftMap.get(prevMarqueeCore).classList.remove('to-anim-head');
        leftMap.get(prevMarqueeCore).classList.add('to-anim-done');
      }
      prevMarqueeCore = cid;

      const lEl = leftMap.get(cid);
      if (lEl) {
        lEl.classList.remove('to-anim-dim');
        lEl.classList.add('to-anim-head');
      }

      const rNodes = rightPeMap.get(cid) || [];
      let avgX = 0, avgY = 0, rCount = 0;
      rNodes.forEach(el => {
        el.classList.remove('to-anim-dim');
        el.classList.add('to-anim-lit');
        const rr = el.getBoundingClientRect();
        if (rr.width > 0) { avgX += rr.left + rr.width / 2; avgY += rr.top + rr.height / 2; rCount++; }
      });

      if (rCount > 0) {
        const rx = avgX / rCount, ry = avgY / rCount;
        marqueeRing.setAttribute('cx', rx.toFixed(1));
        marqueeRing.setAttribute('cy', ry.toFixed(1));
        marqueeRing.setAttribute('opacity', '0.9');

        // Draw crisp linking arc for the first few readable steps, then pure high-speed light wave
        if (idx <= 5 && lEl) {
          const lr = lEl.getBoundingClientRect();
          const lx = lr.left + lr.width / 2, ly = lr.top + lr.height / 2;
          const mx = (lx + rx) * 0.5, my = Math.min(ly, ry) - 26;
          marqueeArc.setAttribute('d', `M${lx.toFixed(1)},${ly.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${rx.toFixed(1)},${ry.toFixed(1)}`);
          marqueeArc.setAttribute('opacity', '0.5');
        } else {
          marqueeArc.setAttribute('opacity', '0');
        }
      }

      setStatusText(container, `④ 走马灯映射 · ${cid}（${idx + 1} / ${owners.length} 核）`);

    }

    function finishAnim() {
      if (anim.cancelled) return;
      marqueeArc.setAttribute('opacity', '0');
      marqueeRing.setAttribute('opacity', '0');
      clearAnimClasses();
      overlay.replaceChildren();
      activeAnim = null;
      window.atlasTransport.update(container,100,false,'切分');
      setStatusText(container, singleCore
        ? `${startCore} 切分演示完成 · 点击其他细条可单核重放`
        : `切分映射完成 · ${owners.length} 核已全部就位`);
    }

    tick(last);
  }

  // Render Left-Pane Drilled-In Tensor Sharding View (Single Clean Full-Tensor Stage, No Lower Sub-View)
  function renderTensorDrill(container, ctx, callbacks) {
    const {
      modelDoc, deployDoc, graph, layer, op, tensorId, focusCore,
      tensorProjection = 'ortho', autoPlay = false,
      embedded = false, chipVisible = true
    } = ctx;
    const tDesc = describeTensor(modelDoc, deployDoc, graph, layer, tensorId);
    if (!tDesc) {
      stopAnimation();
      container.hidden = true;
      return;
    }
    container.hidden = false;

    const isIso = tensorProjection === '2.5d';
    const fullOrtho = isIso ? null : buildFullTensorSvg(tDesc, focusCore);
    const {pal,defs,variant,color} = tensorSurface(tDesc,isIso);
    const rawSvg = isIso ? buildFullTensorIso(tDesc, focusCore, pal) : fullOrtho.svg;
    const fullSvg = rawSvg.replace('<svg ', `<svg data-tensor-variant="${variant}" style="--data-role:${color}" `)
      .replace('>', `><defs>${defs}</defs>`);

    // Thin isometric slices share the Tiling overview for precise core selection.
    const strip = isIso && tDesc.owners.length > 16 && !tDesc.extents &&
      !tDesc.mode?.startsWith('grid-') && tDesc.mode !== 'replicated'
      ? window.WseTensorSplit.buildCoreTilingSvg(tDesc, focusCore) : '';
    const specItemsHtml = embedded
      ? `<span><b>${esc(tDesc.producer)}</b> → <b>${esc(tDesc.consumers.map(c => c.name).join(' / ') || '层输出')}</b></span>`
      : `<span><b>${esc(tDesc.logicalShape)}</b></span>
         <span>${esc(tDesc.dtype)} · ${esc(tDesc.totalBytes)}</span>
         <span>${tDesc.owners.length} 核</span>
         <span>${esc(tDesc.producer)} → ${esc(tDesc.consumers.map(c => c.name).join(' / ') || '层输出')}</span>`;

    container.innerHTML = `
      <div class="to-body is-spatial is-single-stage${embedded ? ' is-embedded' : ''}">
        <div class="to-spec-strip">
          <div class="to-spec-items">${specItemsHtml}</div>

        </div>
        <section class="to-stage-block is-main">
          ${fullSvg}
        </section>
        ${strip ? `<div class="td-core-strip" style="--data-role:${color}">${strip}</div>` : ''}
        ${window.atlasTransport.render('切分')}
        <div class="to-anim-bar">
          <span id="to-anim-status" class="to-anim-status"></span>
        </div>
      </div>`;

    container.querySelectorAll('[data-to-proj]').forEach(b => {
      b.onclick = () => { stopAnimation(); callbacks.onPickProj && callbacks.onPickProj(b.dataset.toProj); };
    });
    const control = name => container.querySelector('[data-ts-'+name+']');
    const range = control('progress');
    container.playRate = autoPlay?.rate || 1;
    control('rate').textContent = container.playRate+'×';
    window.atlasTransport.update(container,0,false,'切分');
    function run(options={}) {
      if (!chipVisible) {
        callbacks.onRequestChipSplit?.({...options,rate:container.playRate});
        return;
      }
      playShardingAnimation(tDesc,container,options);
      if (!activeAnim && options.progress !== 100) setStatusText(container,'当前张量没有可用的落核位置');
    }
    control('play').onclick = () => {
      if (activeAnim?.container === container) activeAnim.toggle();
      else run();
    };
    control('reset').onclick = () => run();
    control('rate').onclick = e => {
      container.playRate = container.playRate===1 ? 2 : container.playRate===2 ? .5 : 1;
      e.currentTarget.textContent = container.playRate+'×';
    };
    range.oninput = () => run({progress:Number(range.value),paused:true,singleCore:activeAnim?.singleCore});
    container.querySelectorAll('[data-to-core],[data-ts-core]').forEach(el => {
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.dispatchEvent(new MouseEvent('click',{bubbles:true})); } };
      el.onclick = () => {
        const cid = el.dataset.toCore || el.dataset.tsCore;
        stopAnimation();
        callbacks.onPickCore(cid);
        if (chipVisible) {
          const current = document.getElementById('td-spatial-slot') || container;
          requestAnimationFrame(() => playShardingAnimation(tDesc, current, { singleCore: cid }));
        }
      };
    });

    if (autoPlay && chipVisible) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (container.isConnected && activeAnim?.container !== container) run(autoPlay === true ? {} : autoPlay);
      }));
    }
  }

  // Render Right-Pane Overlaid 480-PE Focus Panel (inside #hw-split-footer when hwLevel === 'die')
  function renderRightPeDock(footerEl, ctx, peActivity, callbacks) {
    const { layer, op, focusCore, focusPe, opModeMap } = ctx;
    const cid = focusCore || 'c0';
    const meta = coreMeta(cid);
    const coreAct = peActivity.byCore.get(cid) || { runPes: [false, false, false, false], holdPes: [false, false, false, false], opInfo: null, tSlice: null };
    const modeId = op ? (opModeMap?.[op.id] || opPeModes(op.id)[0]?.id || null) : null;
    const modes = op ? opPeModes(op.id) : [];

    const activeCount = [0, 1, 2, 3].filter(p => coreAct.runPes[p] || coreAct.holdPes[p]).length;
    const modeHtml = modes.length > 1
      ? `<div class="to-mode-pills">${modes.map(m => `<button type="button" data-to-mode="${esc(m.id)}" aria-pressed="${modeId === m.id}">${esc(m.label)}</button>`).join('')}</div>`
      : '';

    const peTabsHtml = [0, 1, 2, 3].map(p => {
      const isAct = coreAct.runPes[p] || coreAct.holdPes[p];
      const isSel = focusPe === p;
      return `<button type="button" class="to-pe-tab${isAct ? ' is-act' : ' is-off'}${isSel ? ' is-sel' : ''}" data-to-pe="${p}" aria-pressed="${isSel}"><i></i>PE${p}</button>`;
    }).join('');

    const opEntry = coreAct.opInfo?.pes?.[focusPe] || null;
    const tEntry = coreAct.tSlice?.peSlices?.[focusPe] || null;
    const tDesc = peActivity.tDesc;

    let detailLine = '';
    if (opEntry) {
      const tPart = tEntry
        ? `<div class="to-dock-tensor">持有 ${esc(tDesc.name)}：${tEntry.inactive ? '本 PE 空闲（不读写该分片）' : `${esc(tEntry.range)} · ${esc(tEntry.bytes)}`}</div>`
        : tDesc ? `<div class="to-dock-tensor is-muted">该核心不持有 ${esc(tDesc.name)}</div>` : '';
      detailLine = `
        <div class="to-dock-detail${opEntry.inactive ? ' is-off' : ''}">
          <div class="to-dock-dhead">
            <b>PE${focusPe} · ${opEntry.inactive ? '空闲' : '活跃'} · ${esc(opEntry.sliceLabel)}</b>
            <span>${esc(opEntry.shape)}</span>
          </div>
          <p>${esc(opEntry.detail)}</p>
          ${tPart}
        </div>`;
    } else if (tEntry) {
      detailLine = `
        <div class="to-dock-detail${tEntry.inactive ? ' is-off' : ''}">
          <div class="to-dock-dhead">
            <b>PE${focusPe} · ${tEntry.inactive ? '空闲' : '持有分片'} · ${esc(tEntry.label)}</b>
            <span>${esc(tEntry.shape)}</span>
          </div>
          <p>${esc(tEntry.range)} · ${esc(tEntry.bytes)}</p>
        </div>`;
    } else {
      detailLine = `
        <div class="to-dock-detail is-off">
          <div class="to-dock-dhead"><b>PE${focusPe} · 空闲</b><span>—</span></div>
          <p>当前核心未参与所选算子与张量；点击上方任意点亮的 2×2 执行单元小格即可定位。</p>
        </div>`;
    }

    const scopeLabel = op ? `${layer ? layer.label + ' · ' : ''}${op.name}` : (layer ? `${layer.label} (${layer.family})` : '整网');
    const statsLine = `活跃 PE：<b>${peActivity.activePeTotal} / 480</b> · 计算 <b style="color:var(--token-blue)">${peActivity.runCores.size}</b> 核 (${peActivity.runPeTotal} PE)${peActivity.holdCores.size ? ` · 张量 <b style="color:var(--data-green)">${peActivity.holdCores.size}</b> 核 (${peActivity.holdPeTotal} PE)` : ''}`;

    footerEl.classList.add('is-pe-dock');
    footerEl.innerHTML = `
      <div class="to-dock-top">
        <div class="to-dock-stats">${statsLine}</div>
        <div class="to-dock-actions">
          <button type="button" class="pill-toggle" id="btn-split-drill-core" style="background:var(--token-blue);color:#fff;">下钻 ${esc(cid)} 3D 封装 →</button>
          <button type="button" class="pill-toggle" id="btn-split-hw-fit">Fit</button>
        </div>
      </div>
      <div class="to-dock-core">
        <div class="to-dock-chead">
          <span class="to-core-badge">${esc(cid)} · PE${focusPe}</span>
          <span class="to-core-loc">${esc(meta.reticleId)} 行${meta.row}列${meta.col}</span>
          <span class="to-core-scope">${esc(scopeLabel)} · 本核活跃 ${activeCount}/4 PE</span>
          ${modeHtml}
        </div>
        <div class="to-pe-tabs" role="tablist" aria-label="切换核内执行单元">${peTabsHtml}</div>
        ${detailLine}
      </div>`;

    footerEl.querySelectorAll('[data-to-pe]').forEach(b => {
      b.onclick = () => callbacks.onPickPe(Number(b.dataset.toPe));
    });
    footerEl.querySelectorAll('[data-to-mode]').forEach(b => {
      b.onclick = () => callbacks.onPickMode(op.id, b.dataset.toMode);
    });
    const drillBtn = footerEl.querySelector('#btn-split-drill-core');
    if (drillBtn) drillBtn.onclick = () => callbacks.onDrillCore(cid);
    const fitBtn = footerEl.querySelector('#btn-split-hw-fit');
    if (fitBtn) fitBtn.onclick = () => callbacks.onFit();
  }

  return {
    FA_CORE_INFO,
    FA_ROOTS,
    opPeModes,
    effectiveOpCores,
    describeOpCore,
    describeTensor,
    computeDiePeActivity,
    renderTensorDrill,
    renderRightPeDock,
    playShardingAnimation,
    stopAnimation
  };
})();
window.WseTensorObserve = WseTensorObserve;
