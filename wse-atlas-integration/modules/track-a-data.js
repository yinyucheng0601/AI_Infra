/* WSE Atlas Track A Core Data & Analysis Engine
 * Covers:
 *  - D1-1: Layer tri-state verification (execution / protocol / application + accepted-for-handoff)
 *  - D1-2: First-divergence operator, cascade propagation & tensor numerical deviation
 *  - D5-1: Cross-layer handoff SHA lineage break detection
 *  - D5-2: Dead / unreferenced Orchestrator task detection helper
 *  - D4-3: Operator Roofline bottleneck classification (C / M / T / S)
 *  - D6-1: Baseline vs Custom regression diff summary & per-operator delta
 */
(function (global) {
  'use strict';

  const DEFAULT_VERIFICATION = {
    sourceFile: '内置样例 · ff22d32 / track-a-data.js',
    layers: {
      L0: {
        layerId: 'L0',
        caseName: 'l0_swa',
        sha: '4d82a10c',
        execution: 'PASS',
        protocol: 'PASS',
        application: 'FAIL',
        acceptedForHandoff: false,
        firstDivergenceOp: 'shared',
        cascadeOps: ['exit'],
        summary: 'Shared Expert Down 输出超差：slot 3 row 1 有 145/5120 元素超出 FFN_RESULT 容差（1% 预算 51）。',
        tensorDeviations: {
          'L0.sharedY': {
            tensorId: 'L0.sharedY',
            opId: 'shared',
            status: 'FAIL',
            nrms: 0.0142,
            nrmsLimit: 0.008,
            overCount: 145,
            overBudget: 51,
            totalElements: 5120,
            maxAbsDiff: 0.03125,
            worstCore: 'c90',
            rootHint: 'SwiGLU 输入跨越 BF16 表达中点（[1, 1006]），导致 Down 累加误差放大。',
            shards: [
              { core: 'c80', label: 'c80', nrms: 0.0018, over: 0 },
              { core: 'c82', label: 'c82', nrms: 0.0024, over: 0 },
              { core: 'c84', label: 'c84', nrms: 0.0015, over: 0 },
              { core: 'c86', label: 'c86', nrms: 0.0031, over: 2 },
              { core: 'c88', label: 'c88', nrms: 0.0026, over: 1 },
              { core: 'c90', label: 'c90', nrms: 0.0142, over: 145 },
              { core: 'c92', label: 'c92', nrms: 0.0038, over: 4 },
              { core: 'c94', label: 'c94', nrms: 0.0021, over: 0 }
            ],
            worstPoints: [
              { coord: '[1, 1006]', golden: 0.843750, actual: 0.812500, diff: 0.031250, status: 'FAIL' },
              { coord: '[1, 2418]', golden: -0.515625, actual: -0.492188, diff: 0.023437, status: 'FAIL' },
              { coord: '[1, 3890]', golden: 1.125000, actual: 1.109375, diff: 0.015625, status: 'WARN' },
              { coord: '[1, 4102]', golden: -0.375000, actual: -0.361328, diff: 0.013672, status: 'WARN' }
            ]
          },
          'L0.out': {
            tensorId: 'L0.out',
            opId: 'exit',
            status: 'CASCADE',
            nrms: 0.0196,
            nrmsLimit: 0.008,
            overCount: 182,
            overBudget: 51,
            totalElements: 5120,
            maxAbsDiff: 0.039062,
            worstCore: 'c90',
            rootHint: '由上游 L0.sharedY 超差经 Combine 残差累加级联传播。',
            shards: [
              { core: 'c80', label: 'c80', nrms: 0.0022, over: 0 },
              { core: 'c82', label: 'c82', nrms: 0.0029, over: 0 },
              { core: 'c86', label: 'c86', nrms: 0.0041, over: 5 },
              { core: 'c90', label: 'c90', nrms: 0.0196, over: 182 },
              { core: 'c92', label: 'c92', nrms: 0.0046, over: 7 },
              { core: 'c94', label: 'c94', nrms: 0.0025, over: 0 }
            ],
            worstPoints: [
              { coord: '[1, 1006]', golden: 1.281250, actual: 1.242188, diff: 0.039062, status: 'FAIL' },
              { coord: '[1, 2418]', golden: -0.765625, actual: -0.738281, diff: 0.027344, status: 'FAIL' }
            ]
          }
        }
      },
      L2: {
        layerId: 'L2',
        caseName: 'l2_c2_full',
        sha: 'a83c10ef',
        execution: 'PASS',
        protocol: 'PASS',
        application: 'PASS',
        acceptedForHandoff: false,
        summary: '三态验收全部通过，发布压缩 Cache 与选中位置供 L3 复用。'
      },
      L3: {
        layerId: 'L3',
        caseName: 'l3_c2_reuse',
        sha: 'c51f09bb',
        execution: 'PASS',
        protocol: 'PASS',
        application: 'PASS',
        acceptedForHandoff: false,
        predecessors: { L2: 'a83c10ef' },
        summary: 'L2 交接血缘一致，三态验收全部通过。'
      },
      L20: {
        layerId: 'L20',
        caseName: 'l20_c1_full',
        sha: '9f41e20a',
        execution: 'PASS',
        protocol: 'PASS',
        application: 'FAIL',
        acceptedForHandoff: true,
        handoffNote: 'accepted-for-handoff.json 已核验 execution_sha256 并允许向下游交接。',
        summary: '执行与协议通过；数值存在边界偏差，已通过 accepted-for-handoff 豁免放行。'
      },
      L24: {
        layerId: 'L24',
        caseName: 'l24_c1_reindex',
        sha: 'e2107b4c',
        execution: 'PASS',
        protocol: 'PASS',
        application: 'PASS',
        acceptedForHandoff: false,
        predecessors: { L20: '7c02b811' },
        summary: 'L24 本身验收通过，但其消费的 L20 上游 SHA (7c02b811) 早于当前 L20 产物 (9f41e20a)。'
      },
      L25: {
        layerId: 'L25',
        caseName: 'l25_c1_reuse',
        sha: '11a9d402',
        execution: 'PASS',
        protocol: 'FAIL',
        application: 'SKIPPED',
        acceptedForHandoff: false,
        predecessors: { L20: '9f41e20a', L24: 'e2107b4c' },
        protocolReason: 'predecessor_sha_mismatch: L25 引用的 L20(9f41e20a) 与 L24 所基于的 L20(7c02b811) 不一致',
        summary: '跨层交接血缘校验失败：L24 索引与 L20 主 Cache 来自不同 Run。'
      }
    },
    handoffs: [
      {
        id: 'L2->L3',
        fromLayerId: 'L2',
        toLayerId: 'L3',
        tensorLabel: 'C2 Cache & IDs',
        producerSha: 'a83c10ef',
        consumerExpectedSha: 'a83c10ef',
        status: 'OK',
        reason: 'L3 消费的 L2 产物 SHA256 完全一致。'
      },
      {
        id: 'L20->L24',
        fromLayerId: 'L20',
        toLayerId: 'L24',
        tensorLabel: 'C1 Index & Cand',
        producerSha: '9f41e20a',
        consumerExpectedSha: '7c02b811',
        status: 'BROKEN',
        reason: 'L24 绑定了旧版 L20 Run (7c02b811)，当前工作区 L20 已更新为 9f41e20a。'
      },
      {
        id: 'L20->L25',
        fromLayerId: 'L20',
        toLayerId: 'L25',
        tensorLabel: 'C1 Cache + L24 Pos',
        producerSha: '9f41e20a',
        consumerExpectedSha: '7c02b811',
        status: 'BROKEN',
        reason: 'L25 同时复用 L20 Cache(9f41e20a) 与 L24 Positions(基于 L20 7c02b811)，血缘不一致已阻断交接。'
      }
    ]
  };

  let activeVerification = structuredClone(DEFAULT_VERIFICATION);
  let baselineSnapshot = null;

  function setVerificationData(doc, filename) {
    if (!doc || typeof doc !== 'object') return false;
    // Uploaded data replaces the sample entirely. Missing verdicts remain unknown.
    const single = doc.layerId ?? doc.layer;
    const layers = doc.layers || { [single]: doc };
    const normalized = {};
    for (const [key,row] of Object.entries(layers)) {
      const id = String(row.layerId ?? row.layer ?? key).replace(/^(?=\d)/,'L');
      const status = field => String(row[field] ?? row[field+'_status'] ?? '未提供').toUpperCase();
      normalized[id] = {...row,layerId:id,execution:status('execution'),protocol:status('protocol'),
        application:status('application'),sha:row.sha ?? row.execution_sha256 ?? '未提供',
        acceptedForHandoff:row.disposition==='accepted-for-handoff' || row.acceptedForHandoff===true,
        tensorDeviations:Object.fromEntries(Object.entries(row.tensorDeviations||{}).map(([tensorId,d])=>[tensorId,{...d,tensorId}]))};
    }
    activeVerification={sourceFile:filename||doc.sourceFile||'verification.json',layers:normalized,
      handoffs:(doc.handoffs||[]).map(h=>({...h,status:h.producerSha && h.consumerExpectedSha && h.producerSha!==h.consumerExpectedSha?'BROKEN':h.status}))};
    return true;
  }

  function getVerificationData() {
    return activeVerification;
  }

  function getLayerVerification(layerId) {
    if (!layerId) return null;
    return activeVerification.layers?.[layerId] || null;
  }

  function getLayerStatusCode(layerId) {
    const v = getLayerVerification(layerId);
    if (!v) return 'UNCAPTURED';
    if (v.execution === 'FAIL' || v.protocol === 'FAIL') return 'FAIL';
    if (v.application === 'FAIL') return v.acceptedForHandoff ? 'EXEMPT' : 'FAIL';
    if (v.application === 'PASS' && v.execution==='PASS' && v.protocol==='PASS') return 'PASS';
    return 'UNCAPTURED';
  }

  function getHandoffStatus(fromLayerId, toLayerId) {
    const list = activeVerification.handoffs || [];
    return list.find(h => h.fromLayerId === fromLayerId && h.toLayerId === toLayerId) || null;
  }

  function getBrokenHandoffs() {
    return (activeVerification.handoffs || []).filter(h => h.status === 'BROKEN');
  }

  function getOperatorAccuracyState(layerId, opId) {
    const v = getLayerVerification(layerId);
    if (!v || !opId) return null;
    if (v.firstDivergenceOp === opId) {
      const dev = Object.values(v.tensorDeviations || {}).find(d => d.opId === opId) || null;
      return { role: 'first', label: '首差算子', deviation: dev, layerVerify: v };
    }
    if (Array.isArray(v.cascadeOps) && v.cascadeOps.includes(opId)) {
      const dev = Object.values(v.tensorDeviations || {}).find(d => d.opId === opId) || null;
      return { role: 'cascade', label: '级联误差', deviation: dev, layerVerify: v };
    }
    return null;
  }

  function getTensorDeviation(layerId, tensorId) {
    const v = getLayerVerification(layerId);
    if (!v || !tensorId) return null;
    if (v.tensorDeviations?.[tensorId]) return v.tensorDeviations[tensorId];
    return null;
  }

  function getFirstDeviationForLayer(layerId) {
    const v = getLayerVerification(layerId);
    if (!v || !v.tensorDeviations) return null;
    return Object.values(v.tensorDeviations).find(d => d.status === 'FAIL')
      || Object.values(v.tensorDeviations)[0]
      || null;
  }

  // ==================== D5-2: Dead / Unreferenced Task Detection ====================
  function detectDeadTasks(dagInfo) {
    if (!dagInfo || !Array.isArray(dagInfo.tasks) || !dagInfo.tasks.length) return [];
    // Layer tail task (final endNs or highest id in ffn/exit) is legitimate output
    const tailTask = dagInfo.tasks.reduce((best, t) => (!best || t.endNs > best.endNs) ? t : best, null);
    const dead = [];
    for (const t of dagInfo.tasks) {
      if (t === tailTask) continue;
      const outEdges = dagInfo.edges.filter(e => e.from === t.id);
      const realOuts = outEdges.filter(e => !e.redundant);
      const isIsolated = outEdges.length === 0;
      const isOnlyRedundantOut = outEdges.length > 0 && realOuts.length === 0;
      if (isIsolated || isOnlyRedundantOut) {
        dead.push({
          ...t,
          deadKind: isIsolated ? 'isolated' : 'redundant_only_out',
          reason: isIsolated
            ? '出度为 0 且非层最终输出，疑似历史遗留未消费 Task'
            : '所有出边均为可裁剪冗余边，无真实下游数据消费者'
        });
      }
    }
    return dead;
  }

  // ==================== D4-3: Roofline Bottleneck Classification ====================
  const ROOFLINE_META = {
    C: { code: 'C', label: '算力', full: 'Compute-Bound', color: '#38bdf8', lightColor: '#0284c7' },
    M: { code: 'M', label: '访存', full: 'Memory-Bound', color: '#4ade80', lightColor: '#16a34a' },
    T: { code: 'T', label: '搬运', full: 'Comm-Bound', color: '#fbbf24', lightColor: '#d97706' },
    S: { code: 'S', label: '同步', full: 'Sync-Bound', color: '#c084fc', lightColor: '#9333ea' }
  };

  function getOpBottleneck(layer, op, dagInfo) {
    if (!op) return null;
    const E = global.WseAtlasEngine;
    const flops = op.flops || 0;
    const ioBytes = [...(op.inputs || []), ...(op.outputs || [])]
      .reduce((acc, t) => acc + (E?.byteCount ? E.byteCount(t) : 0), 0);
    const opTasks = dagInfo?.tasks ? dagInfo.tasks.filter(t => t.opId === op.id) : [];
    const maxSkew = opTasks.reduce((m, t) => Math.max(m, t.skewNs || 0), 0);
    const spanNs = opTasks.length
      ? Math.max(1, Math.max(...opTasks.map(t => t.endNs || 0)) - Math.min(...opTasks.map(t => t.startNs || 0)))
      : 0;
    const skewRatio = spanNs > 0 ? maxSkew / spanNs : 0;

    let code = 'C';
    let utilPct = 76;
    let evidence = '基于静态计算强度与实测跨度归因';

    if (op.id === 'wo' || op.id === 'reuse1' || op.id === 'reuse2' || op.id === 'sparse_reuse') {
      code = 'T';
      utilPct = 71;
      evidence = '跨核/跨 Reticle 收集与规约流量占比高，受片内搬运带宽约束';
    } else if (op.id === 'router' || op.id === 'exit' || skewRatio > 0.28) {
      code = 'S';
      utilPct = Math.min(92, Math.max(48, Math.round(45 + skewRatio * 100)));
      evidence = skewRatio > 0.28
        ? `核间同步拖尾占比 ${(skewRatio * 100).toFixed(0)}%，受 Barrier 等待约束`
        : '轻量门控与残差归并，受多核同步栅栏约束';
    } else if (flops === 0 || op.id === 'pre' || op.id === 'residual' || op.id === 'swa' || op.id === 'reindex' || op.id === 'engram') {
      code = 'M';
      utilPct = op.id === 'swa' ? 88 : 64;
      evidence = '算术强度偏低（低 FLOPs/Byte），受片上 SRAM 读带宽约束';
    } else {
      code = 'C';
      utilPct = op.id === 'routed' ? 86 : (op.id === 'shared' ? 81 : 78);
      evidence = `高算术强度矩阵乘（${E?.formatFlops ? E.formatFlops(flops) : flops}），受 Cube 峰值算力约束`;
    }

    // Use the same classification in the graph and inspector. Only report rates with a measured interval.
    const intensity=ioBytes>0 ? flops/ioBytes : null;
    const routes=global.WseAtlasComm?.routeList(global.WseAtlasComm.getDataset()).filter(r=>r.opId===op.id)||[];
    const traffic=routes.reduce((sum,r)=>sum+r.total,0);
    const nonlocal=routes.reduce((sum,r)=>sum+(r.split?.[2]||0),0);
    const limited=!spanNs || !ioBytes;
    if(limited) evidence='缺少'+(!spanNs?'任务时间':'输入输出字节数')+'，仅显示静态分类。';
    else if(code==='C'||code==='M') evidence='计算强度 '+intensity.toFixed(2)+' FLOP/B，实际瓶颈还需带宽与吞吐计数器确认。';
    else if(code==='T') evidence=traffic?'参考搬运路径中跨区占比 '+(nonlocal/traffic*100).toFixed(1)+'%。':'缺少对应搬运路径，仅显示静态分类。';
    else evidence='慢核拖尾占跨度 '+(100*skewRatio).toFixed(1)+'%，可在泳道核对同步等待。';
    return {
      ...ROOFLINE_META[code],
      intensity,traffic,nonlocal,maxSkew,capture:spanNs?dagInfo.layerId:null,exact:dagInfo?.exact,
      utilPct,
      spanNs,
      flops,
      ioBytes,
      evidence,
      evidenceKind: spanNs > 0 ? 'measured' : 'estimated'
    };
  }

  // ==================== D6-1: Baseline vs Custom Diff ====================
  function captureBaseline(state, getSramProfile) {
    if (!state?.graph || baselineSnapshot) return;
    const sram = getSramProfile?.();
    baselineSnapshot = {
      sig: state.modelBaselineSig || '',
      totalFlops: state.graph.totalFlops || 0,
      layerCount: state.graph.layers?.length || 40,
      coreMB:new Map((sram?.sorted||[]).map(c=>[c.id,c.totalMB])),
      sramOverCount: sram?.overCount ?? 0,
      sramMaxMB: sram?.maxCore?.totalMB ?? 0,
      sramLimitMB: state.sramLimitMB || 128,
      sramQuantMode: state.sramQuantMode || 'fp8',
      hwScale: state.hwScale || 128,
      opFlopsByKey: (() => {
        const map = new Map();
        for (const l of (state.graph.layers || [])) {
          for (const o of (l.operators || [])) {
            map.set(`${l.id}.${o.id}`, o.flops || 0);
          }
        }
        return map;
      })()
    };
  }

  function getBaseline() {
    return baselineSnapshot;
  }

  function computeDiffSummary(state, getSramProfile) {
    const E = global.WseAtlasEngine;
    if (!baselineSnapshot || !state?.modelDoc || !state?.graph) return null;
    const curSig = E?.modelSignature ? E.modelSignature(state.modelDoc) : '';
    const modelChanged = curSig !== baselineSnapshot.sig;
    const quantChanged = state.sramQuantMode !== baselineSnapshot.sramQuantMode;
    const limitChanged = state.sramLimitMB !== baselineSnapshot.sramLimitMB;
    const scaleChanged = state.hwScale !== baselineSnapshot.hwScale;
    const isChanged = modelChanged || quantChanged || limitChanged || scaleChanged;

    const sram = getSramProfile?.();
    const curFlops = state.graph.totalFlops || 0;
    const flopsDeltaPct = baselineSnapshot.totalFlops > 0
      ? ((curFlops - baselineSnapshot.totalFlops) / baselineSnapshot.totalFlops) * 100
      : 0;
    const sramOverDelta = (sram?.overCount ?? 0) - baselineSnapshot.sramOverCount;
    const sramPeakDeltaMB = (sram?.maxCore?.totalMB ?? 0) - baselineSnapshot.sramMaxMB;
    // Estimate latency impact from FLOPs & quant pressure
    const quantFactor = quantChanged ? (state.sramQuantMode === 'bf16' ? 14.5 : -12.0) : 0;
    const estLatencyDeltaPct = flopsDeltaPct * 0.65 + quantFactor;

    let worstOp = null;
    for (const l of (state.graph.layers || [])) {
      if(['Input','Output'].includes(l.family))continue;
      for (const o of (l.operators || [])) {
        const baseF = baselineSnapshot.opFlopsByKey.get(`${l.id}.${o.id}`) ?? o.flops ?? 0;
        const pct = baseF > 0 ? (((o.flops || 0) - baseF) / baseF) * 100 : 0;
        const score = pct * 0.65 + quantFactor;
        if (score>0 && (!worstOp || score > worstOp.score)) {
          worstOp = { layerId: l.id, opId: o.id, opName: o.name, deltaPct: score, score };
        }
      }
    }

    const coreChanges=(sram?.sorted||[]).filter(c=>baselineSnapshot.coreMB.has(c.id))
      .map(c=>({id:c.id,delta:c.totalMB-baselineSnapshot.coreMB.get(c.id)}))
      .filter(c=>Math.abs(c.delta)>=0.005).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
    const verifyLayers = Object.values(activeVerification.layers || {});
    const passCount = verifyLayers.filter(v => getLayerStatusCode(v.layerId) === 'PASS').length;

    return {
      coreChanges,isChanged,
      modelChanged,
      quantChanged,
      limitChanged,
      scaleChanged,
      flopsDeltaPct,
      estLatencyDeltaPct,
      sramOverCount: sram?.overCount ?? 0,
      sramOverDelta,
      sramPeakDeltaMB,
      verifyPassCount: passCount,
      verifyTotalCount: verifyLayers.length,
      worstOp
    };
  }

  function getOpDelta(state, layer, op) {
    if (!baselineSnapshot || !layer || !op) return null;
    const baseF = baselineSnapshot.opFlopsByKey.get(`${layer.id}.${op.id}`);
    const curF = op.flops || 0;
    const flopsPct = (baseF != null && baseF > 0) ? ((curF - baseF) / baseF) * 100 : 0;
    const quantPenalty = state.sramQuantMode !== baselineSnapshot.sramQuantMode
      ? (state.sramQuantMode === 'bf16' ? 14.5 : -12.0)
      : 0;
    const latPct = flopsPct * 0.65 + quantPenalty;
    if (Math.abs(flopsPct) < 0.05 && Math.abs(latPct) < 0.05) {
      return { changed: false, flopsPct: 0, latPct: 0 };
    }
    return { changed: true, flopsPct, latPct };
  }

  global.WseTrackA = {
    ROOFLINE_META,
    setVerificationData,
    getVerificationData,
    getLayerVerification,
    getLayerStatusCode,
    getHandoffStatus,
    getBrokenHandoffs,
    getOperatorAccuracyState,
    getTensorDeviation,
    getFirstDeviationForLayer,
    detectDeadTasks,
    getOpBottleneck,
    captureBaseline,
    getBaseline,
    computeDiffSummary,
    getOpDelta
  };
})(window);
