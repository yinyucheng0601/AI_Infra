/* Embedded DeepSeek V4.1 6-Layer 480-PE Execution Swimlane Panel for WSE Atlas
 * Driven 100% by real WSEsim PR #3778 6-layer capture data (data/pr3778-6layers-capture.js):
 *   L0 (SWA), L2 (C2 Full), L3 (C2 Reuse), L20 (C1 Full), L24 (C1 Reindex), L25 (C1 Reuse).
 * Supports dynamic layer switching, bidirectional operator sync, and same-core Spatial <-> Temporal sync.
 */
(function (global) {
  'use strict';

  const FAMILY_TO_CAPTURE_LAYER = {
    'SWA': 0,
    'SWA-Engram': 0,
    'C2S-Full': 2,
    'C2S-Full-Engram': 2,
    'C2F': 3,
    'C1KS': 20,
    'C1S': 24,
    'C1F': 25,
  };

  const PHASE_META = {
    front:             { short: 'Attn Prep',  compact: 'Attn',  title: 'mHC–Attention 前置', fill: '#636c77' },
    compressor:        { short: 'Compress',   compact: 'Cmp',   title: 'Token Compressor 压缩', fill: '#7e7366' },
    index_project:     { short: 'Index Proj', compact: 'Idx',   title: 'Index Projection 索引投影', fill: '#65728a' },
    retrieve:          { short: 'Retrieve',   compact: 'Ret',   title: 'Top-K 候选块检索', fill: '#756a8a' },
    reindex:           { short: 'Reindex',    compact: 'ReIdx', title: 'Per-token 候选重索引', fill: '#756a8a' },
    swa:               { short: 'SWA',        compact: 'SWA',   title: 'Sliding-Window Attention', fill: '#848e9a' },
    indexed_attention: { short: 'Sparse Attn',compact: 'SpA',   title: 'Indexed Sparse Attention', fill: '#887b84' },
    wo_input:          { short: 'Output Prep',compact: 'OutIn', title: 'Grouped Output 前置', fill: '#6d7580' },
    wo_projection:     { short: 'Output Proj',compact: 'Out',   title: 'Grouped Output Projection', fill: '#798390' },
    hc_ffn:            { short: 'mHC–FFN',    compact: 'mHC',   title: 'mHC–FFN 前置混合', fill: '#656e78' },
    gate:              { short: 'Router',     compact: 'Gate',  title: 'Router 专家路由', fill: '#7c8692' },
    ffn:               { short: 'MoE Experts',compact: 'MoE',   title: 'MoE Experts 与汇聚', fill: '#8e97a3' },
  };

  const OP_TO_CAPTURE = {
    pre:          { phases: ['front'], kernels: [201, 229, 1, 14], title: 'Pre-attention mix · mHC 前置' },
    window:       { phases: ['front'], kernels: null, title: 'Queries and window · 投影与窗口 KV' },
    c1:           { phases: ['compressor'], kernels: null, title: 'Token compressor (C1)' },
    c2:           { phases: ['compressor'], kernels: null, title: 'Token compressor (C2)' },
    qw2:          { phases: ['index_project', 'retrieve'], kernels: null, title: 'Index projection & retrieve (C2)' },
    li:           { phases: ['index_project', 'retrieve'], kernels: null, title: 'Index projection & retrieve (C1)' },
    reindex:      { phases: ['index_project', 'reindex'], kernels: null, title: 'Reindex candidates (C1S)' },
    swa:          { phases: ['swa'], kernels: null, title: 'Sliding-window attention (SWA)' },
    reuse1:       { phases: ['indexed_attention'], kernels: null, title: 'Reuse C1 selections' },
    reuse2:       { phases: ['indexed_attention'], kernels: null, title: 'Reuse C2 selections' },
    sparse_build: { phases: ['indexed_attention'], kernels: null, title: 'Sparse attention (build)' },
    sparse_reuse: { phases: ['indexed_attention'], kernels: null, title: 'Sparse attention (reuse)' },
    wo:           { phases: ['wo_input', 'wo_projection'], kernels: null, title: 'Output projection' },
    residual:     { phases: ['hc_ffn'], kernels: null, title: 'Post-attention mix · mHC–FFN' },
    router:       { phases: ['gate'], kernels: null, title: 'Expert gate · Router' },
    shared:       { phases: ['ffn'], kernels: null, title: 'Shared expert（合并于 MoE Experts）' },
    routed:       { phases: ['ffn'], kernels: null, title: 'Routed experts（合并于 MoE Experts）' },
    exit:         { phases: ['ffn'], kernels: null, title: 'Combine and residual（合并于 MoE Experts）' },
  };

  function phaseToOpForLayer(phaseId, captureLayerNum, kid) {
    if (phaseId === 'front') return (kid === 201 || kid === 229) ? 'pre' : 'window';
    if (phaseId === 'compressor') return captureLayerNum === 2 ? 'c2' : 'c1';
    if (phaseId === 'index_project' || phaseId === 'retrieve') {
      if (captureLayerNum === 2) return 'qw2';
      if (captureLayerNum === 24) return 'reindex';
      return 'li';
    }
    if (phaseId === 'reindex') return 'reindex';
    if (phaseId === 'swa') return 'swa';
    if (phaseId === 'indexed_attention') {
      return (captureLayerNum === 3 || captureLayerNum === 25) ? 'sparse_reuse' : 'sparse_build';
    }
    if (phaseId === 'wo_input' || phaseId === 'wo_projection') return 'wo';
    if (phaseId === 'hc_ffn') return 'residual';
    if (phaseId === 'gate') return 'router';
    if (phaseId === 'ffn') return 'routed';
    return null;
  }

  const pad2 = n => String(n).padStart(2, '0');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const nm = n => Number(n).toLocaleString('en-US');
  const fmtMs = ns => (ns / 1e6).toFixed(2) + ' ms';
  const fmtMs3 = ns => (ns / 1e6).toFixed(3) + ' ms';
  const fmtDuration = ns => {
    if (ns >= 1e9) return (ns / 1e9).toFixed(3) + ' s';
    if (ns >= 1e6) return (ns / 1e6).toFixed(2) + ' ms';
    if (ns >= 1e3) return (ns / 1e3).toFixed(1) + ' µs';
    return Math.round(ns) + ' ns';
  };
  const fmtPct = ratio => (ratio * 100).toFixed(1) + '%';

  const GAP_CAUSES = {
    host: { id: 'host', label: 'Host 下发空洞', short: 'Host 空洞', color: '#a855f7', fill: 'rgba(168, 85, 247, 0.20)' },
    sync: { id: 'sync', label: '核间同步 Wait', short: '同步 Wait', color: '#f59e0b', fill: 'rgba(245, 158, 11, 0.20)' },
    skew: { id: 'skew', label: '慢核拖尾等待', short: '慢核拖尾', color: '#ef4444', fill: 'rgba(239, 68, 68, 0.20)' },
  };

  function buildLayerModel(layerData, kernelsDict) {
    const totalNs = layerData.ns || Math.max(1, ...layerData.events.map(e => e[0] + e[1]));
    const slots = Array.from({ length: 480 }, () => []);
    const phaseMap = new Map();
    const kernelMap = new Map();
    const peBusy = new Float64Array(480);

    const kernelRawName = kid => kid === 134 ? 'SWA' : (kernelsDict[String(kid)] || ('K' + kid));

    for (let i = 0; i < layerData.names.length; i++) {
      const pid = layerData.names[i];
      const pm = PHASE_META[pid] || { short: pid, compact: pid.slice(0, 4), title: pid, fill: '#767e88' };
      phaseMap.set(pid, {
        id: pid, index: i, shortLabel: pm.short, compactLabel: pm.compact, title: pm.title, fill: pm.fill,
        start: Infinity, end: 0, count: 0, cores: new Set(), kernelList: [],
      });
    }

    for (let i = 0; i < layerData.events.length; i++) {
      const e = layerData.events[i];
      const [t, len, lane, , , , kid, group] = e;
      if (lane >= 0 && lane < 480) {
        slots[lane].push(e);
        peBusy[lane] += len;
      }
      const pid = layerData.names[group];
      const ps = phaseMap.get(pid);
      if (ps) {
        if (t < ps.start) ps.start = t;
        if (t + len > ps.end) ps.end = t + len;
        ps.count++;
        ps.cores.add(Math.floor(lane / 4));
      }
      let ks = kernelMap.get(kid);
      if (!ks) {
        ks = { id: kid, phase: pid, name: kernelRawName(kid), start: Infinity, end: 0, count: 0, cores: new Set() };
        kernelMap.set(kid, ks);
      }
      if (t < ks.start) ks.start = t;
      if (t + len > ks.end) ks.end = t + len;
      ks.count++;
      ks.cores.add(Math.floor(lane / 4));
    }

    for (const list of slots) list.sort((a, b) => a[0] - b[0]);

    const phaseStats = [];
    for (const ps of phaseMap.values()) {
      if (ps.count === 0) continue;
      ps.span = Math.max(0, ps.end - ps.start);
      ps.share = ps.span / totalNs;
      phaseStats.push(ps);
    }
    phaseStats.sort((a, b) => a.start - b.start);

    for (const ks of kernelMap.values()) {
      ks.span = Math.max(0, ks.end - ks.start);
      ks.share = ks.span / totalNs;
      ks.coreCount = ks.cores.size;
      const ps = phaseMap.get(ks.phase);
      if (ps) ps.kernelList.push(ks);
    }
    for (const ps of phaseStats) ps.kernelList.sort((a, b) => a.start - b.start);

    // Build real Task Dependency DAG & Sync Barriers FIRST so Gap root-cause classification has exact predecessor/barrier facts
    const taskMap = new Map(); // `${dev}:${localTask}` -> task info + real per-core timing
    const rawTaskInfo = layerData.taskInfo || {};
    for (const val of Object.values(rawTaskInfo)) {
      const [dev, localTask, kid, coreCount, preds] = val;
      const key = `${dev}:${localTask}`;
      taskMap.set(key, {
        dev, localTask, kid, name: kernelRawName(kid),
        coreCount: coreCount || 0,
        preds: Array.isArray(preds) ? preds : [],
        succs: [],
        phase: null,
        start: Infinity, end: 0,
        coreSpans: new Map(), // core(0..29) -> { start, end, lane, peBusy: [0,0,0,0] }
      });
    }
    for (let i = 0; i < layerData.events.length; i++) {
      const e = layerData.events[i];
      const [t, len, lane, devIdx, localTask, , , group] = e;
      const tObj = taskMap.get(`${devIdx}:${localTask}`);
      if (!tObj) continue;
      if (!tObj.phase) tObj.phase = layerData.names[group];
      if (t < tObj.start) tObj.start = t;
      if (t + len > tObj.end) tObj.end = t + len;
      const core = Math.floor((lane % 120) / 4);
      const pe = lane % 4;
      let cs = tObj.coreSpans.get(core);
      if (!cs) { cs = { start: t, end: t + len, lane, peBusy: [0, 0, 0, 0] }; tObj.coreSpans.set(core, cs); }
      else {
        if (t < cs.start) { cs.start = t; cs.lane = lane; }
        if (t + len > cs.end) cs.end = t + len;
      }
      if (pe >= 0 && pe < 4) cs.peBusy[pe] += len;
    }

    // Wire successors & compute straggler / avgEnd / per-task PE skew & staircase waves
    const worstTaskSkewByCore = new Map(); // globalCoreIdx(0..119) -> best skew record
    const waveCandidates = [];
    for (const tObj of taskMap.values()) {
      for (const pId of tObj.preds) {
        const pObj = taskMap.get(`${tObj.dev}:${pId}`);
        if (pObj) pObj.succs.push(tObj.localTask);
      }
      let sumEnd = 0, cnt = 0, straggler = null;
      const coreStarts = [];
      const coreDurs = [];
      for (const [core, cs] of tObj.coreSpans.entries()) {
        sumEnd += cs.end; cnt++;
        coreStarts.push(cs.start);
        coreDurs.push(Math.max(1, cs.end - cs.start));
        if (!straggler || cs.end > straggler.end) straggler = { dev: tObj.dev, core, lane: cs.lane, end: cs.end };

        const mx = Math.max(...cs.peBusy);
        const mn = Math.min(...cs.peBusy);
        const activePeCount = cs.peBusy.filter(v => v > 0).length;
        if (mx > 50000) {
          const ratio = (mx - mn) / mx;
          const globalCore = tObj.dev * 30 + core;
          const prevBest = worstTaskSkewByCore.get(globalCore);
          if (!prevBest || ratio > prevBest.ratio) {
            const maxPe = cs.peBusy.indexOf(mx);
            const minPe = cs.peBusy.indexOf(mn);
            worstTaskSkewByCore.set(globalCore, {
              ratio,
              activePeCount,
              localTask: tObj.localTask,
              kid: tObj.kid,
              name: tObj.name,
              dev: tObj.dev,
              core,
              coreId: `c${globalCore}`,
              maxPe,
              minPe,
              pesMs: cs.peBusy.map(v => v / 1e6),
              startNs: cs.start,
              endNs: cs.end,
            });
          }
        }
      }
      tObj.avgEnd = cnt ? sumEnd / cnt : tObj.end;
      tObj.straggler = straggler;
      tObj.skewNs = straggler ? Math.max(0, straggler.end - tObj.avgEnd) : 0;

      // Staircase / batched wave serialization check (cores inside same task launched in >=2 non-overlapping waves)
      if (coreStarts.length >= 6) {
        coreStarts.sort((a, b) => a - b);
        coreDurs.sort((a, b) => a - b);
        const medDur = coreDurs[Math.floor(coreDurs.length / 2)] || 1;
        const stepThreshold = Math.max(medDur * 0.65, 1.5e6);
        let waves = 1;
        for (let i = 1; i < coreStarts.length; i++) {
          if (coreStarts[i] - coreStarts[i - 1] >= stepThreshold) waves++;
        }
        if (waves >= 2) {
          waveCandidates.push({
            localTask: tObj.localTask,
            kid: tObj.kid,
            name: tObj.name,
            dev: tObj.dev,
            coreId: straggler ? `c${straggler.dev * 30 + straggler.core}` : `c${tObj.dev * 30}`,
            waveCount: waves,
            groupPeakMs: 0,
            startNs: tObj.start,
            endNs: tObj.end,
            reason: `同任务 ${coreStarts.length} 核呈 ${waves} 批台阶状错峰启动，疑似槽位上限隐式串行化`,
          });
        }
      }
    }

    // Aggregate Sync Barriers per localTask (for tasks with >= 1 predecessor)
    const barrierByLocal = new Map();
    for (const tObj of taskMap.values()) {
      if (!tObj.preds.length || tObj.start === Infinity) continue;
      let b = barrierByLocal.get(tObj.localTask);
      if (!b) {
        const p0 = taskMap.get(`${tObj.dev}:${tObj.preds[tObj.preds.length - 1]}`);
        const predCores = p0 ? (p0.coreSpans.size || p0.coreCount) : 0;
        const succCores = tObj.coreSpans.size || tObj.coreCount;
        let pattern = `${predCores}↔${succCores} 同步`;
        if (tObj.kid === 244) pattern = 'All-to-All';
        else if (tObj.preds.length > 1) pattern = `Join ×${tObj.preds.length}`;
        else if (succCores > predCores) pattern = `${predCores}→${succCores} 广播`;
        else if (succCores < predCores) pattern = `${predCores}→${succCores} 规约`;
        b = {
          localTask: tObj.localTask,
          kid: tObj.kid,
          phase: tObj.phase,
          succName: tObj.name,
          predNames: tObj.preds.map(pid => taskMap.get(`${tObj.dev}:${pid}`)?.name || `T${pid}`),
          predTasks: [...tObj.preds],
          predCores, succCores, pattern,
          tEnd: 0, tStart: Infinity, maxSkewNs: 0,
          byDev: new Map(),
        };
        barrierByLocal.set(tObj.localTask, b);
      }
      // Find critical (latest-finishing) predecessor on this device
      let critPred = null;
      for (const pid of tObj.preds) {
        const pObj = taskMap.get(`${tObj.dev}:${pid}`);
        if (pObj && pObj.end > 0 && (!critPred || pObj.end > critPred.end)) critPred = pObj;
      }
      if (!critPred) continue;
      if (critPred.end > b.tEnd) b.tEnd = critPred.end;
      if (tObj.start < b.tStart) b.tStart = tObj.start;
      if (critPred.skewNs > b.maxSkewNs) b.maxSkewNs = critPred.skewNs;
      b.byDev.set(tObj.dev, {
        predTask: critPred,
        succTask: tObj,
        predMaxEnd: critPred.end,
        succMinStart: tObj.start,
        straggler: critPred.straggler,
        skewNs: critPred.skewNs,
      });
    }
    const barriers = [...barrierByLocal.values()]
      .filter(b => b.tEnd > 0 && b.tStart < Infinity)
      .sort((a, b) => a.tEnd - b.tEnd)
      .map((b, idx) => ({ ...b, index: idx, gapNs: Math.max(0, b.tStart - b.tEnd) }));

    // D4-2: 4-PE Load Skew Profile across all 120 cores
    const peByCore = new Map();
    const skewedCores = [];
    for (let c = 0; c < 120; c++) {
      const dev = Math.floor(c / 30);
      const localCore = c % 30;
      const busy = [peBusy[c * 4], peBusy[c * 4 + 1], peBusy[c * 4 + 2], peBusy[c * 4 + 3]];
      const mx = Math.max(...busy), mn = Math.min(...busy);
      const aggSkewRatio = mx > 0 ? (mx - mn) / mx : 0;
      const peUtil = busy.map(v => totalNs > 0 ? v / totalNs : 0);
      const worstTaskSkew = worstTaskSkewByCore.get(c) || null;
      const rec = {
        coreIdx: c,
        coreId: `c${c}`,
        dev,
        localCore,
        peBusy: busy,
        peUtil,
        aggSkewRatio,
        worstTaskSkew,
        effectiveSkew: worstTaskSkew ? worstTaskSkew.ratio : aggSkewRatio,
      };
      peByCore.set(rec.coreId, rec);
      if (rec.effectiveSkew >= 0.35) skewedCores.push(rec);
    }
    skewedCores.sort((a, b) => b.effectiveSkew - a.effectiveSkew);
    const peSkewStats = {
      byCore: peByCore,
      skewedCores,
      skewedCount: skewedCores.length,
      worstCore: skewedCores[0] || [...peByCore.values()].sort((a, b) => b.effectiveSkew - a.effectiveSkew)[0] || null,
    };

    // D4-2: Implicit Serialization (L3 real group_peak + staircase wave detection)
    const l3Report = global.DSV41_LEVEL3_REPORTS?.[layerData.layer] || null;
    const serialTasks = [];
    const seenSerialTask = new Set();
    if (l3Report?.ranks?.length) {
      const r0 = l3Report.ranks[0];
      for (const tid of (r0.findings?.group || []).slice(0, 6)) {
        const t = (r0.tasks || []).find(x => String(x.id) === String(tid));
        if (!t || !t.group_peak || t.group_peak.ns < 15e6) continue;
        const k0 = t.k?.[0] ?? 0;
        const gMs = t.group_peak.ns / 1e6;
        const localCore = t.group_peak.core ?? 0;
        seenSerialTask.add(String(t.id));
        serialTasks.push({
          localTask: Number(t.id),
          l3TaskId: String(t.id),
          l3BlockIdx: t.group_peak.block ?? 0,
          kid: k0,
          name: t.info?.name || kernelRawName(k0),
          dev: r0.device ?? 0,
          core: localCore,
          coreId: `c${(r0.device ?? 0) * 30 + localCore}`,
          pe: Number(t.group_peak.pe ?? 0),
          groupPeakMs: gMs,
          waitPeakMs: t.wait_peak ? t.wait_peak.ns / 1e6 : 0,
          waveCount: 0,
          startNs: t.a ?? 0,
          endNs: t.z ?? 0,
          source: 'l3_group',
          reason: `同步启动等待峰值达 ${gMs.toFixed(1)} ms（D${r0.device ?? 0}/C${pad2(localCore)}/PE${t.group_peak.pe ?? 0}），存在 Group 分批串行风险`,
        });
      }
    }
    for (const wc of waveCandidates) {
      if (seenSerialTask.has(String(wc.localTask))) continue;
      seenSerialTask.add(String(wc.localTask));
      serialTasks.push({ ...wc, source: 'wave' });
    }
    serialTasks.sort((a, b) => (b.groupPeakMs || b.waveCount * 10) - (a.groupPeakMs || a.waveCount * 10));
    const serializationStats = {
      detected: serialTasks.length > 0,
      tasks: serialTasks.slice(0, 6),
      topTask: serialTasks[0] || null,
    };

    // D4-1: Layer Bubble (Gap) Root-Cause Classification & Wait-For Blocker Linkage
    let longestGap = [0, 0];
    for (const g of layerData.gaps || []) {
      if (g[1] - g[0] > longestGap[1] - longestGap[0]) longestGap = g;
    }
    const gapCauseCounts = { host: 0, sync: 0, skew: 0 };
    const gapEntries = (layerData.gaps || []).map(([a, b], index) => {
      let prevEv = null, nextEv = null;
      for (let i = 0; i < layerData.events.length; i++) {
        const e = layerData.events[i], eEnd = e[0] + e[1];
        if (eEnd <= a + 100 && (!prevEv || eEnd > prevEv[0] + prevEv[1])) prevEv = e;
        if (e[0] >= b - 100 && (!nextEv || e[0] < nextEv[0])) nextEv = e;
      }
      const prevPhase = prevEv ? layerData.names[prevEv[7]] : null;
      const nextPhase = nextEv ? layerData.names[nextEv[7]] : null;
      const prevLabel = prevEv ? kernelRawName(prevEv[6]) : '起点';
      const nextLabel = nextEv ? kernelRawName(nextEv[6]) : '终点';
      const prevTask = prevEv ? taskMap.get(`${prevEv[3]}:${prevEv[4]}`) : null;
      const nextTask = nextEv ? taskMap.get(`${nextEv[3]}:${nextEv[4]}`) : null;
      const matchedBarrier = nextEv ? barrierByLocal.get(nextEv[4]) : null;
      const span = b - a;
      const prevSkewNs = Math.max(prevTask?.skewNs || 0, matchedBarrier?.maxSkewNs || 0);
      const nextPredCount = nextTask?.preds?.length || 0;
      const isMultiPredSync = Boolean(
        nextPredCount >= 2 ||
        (matchedBarrier && (matchedBarrier.pattern === 'All-to-All' || matchedBarrier.pattern.includes('Join')))
      );

      let cause = 'host';
      let causeDetail = `跨阶段/任务全芯空转 ${fmtMs(span)}，单前驱尾偏仅 ${fmtDuration(prevSkewNs)}，疑似 Host/编排下发空洞`;
      if (prevSkewNs >= 1.0e6 || (prevSkewNs >= 0.45e6 && span > 0 && prevSkewNs / span >= 0.30)) {
        cause = 'skew';
        const st = prevTask?.straggler;
        const stTxt = st ? `D${st.dev}/C${pad2(st.core)}` : '前驱慢核';
        causeDetail = `前驱 ${prevLabel} 最慢核 ${stTxt} 滞后 +${fmtDuration(prevSkewNs)}（占空窗 ${Math.round((prevSkewNs / Math.max(1, span)) * 100)}%），拖慢后继 ${nextLabel}`;
      } else if (isMultiPredSync) {
        cause = 'sync';
        const pat = matchedBarrier?.pattern || `${nextPredCount} 路 Join 同步`;
        causeDetail = `后继 ${nextLabel} 触发 ${pat} 多前驱核间硬同步等待（空窗 ${fmtMs(span)}）`;
      }
      gapCauseCounts[cause] += 1;
      const causeMeta = GAP_CAUSES[cause];

      const blockerCoreObj = prevTask?.straggler || (prevEv ? {
        dev: prevEv[3],
        core: Math.floor((prevEv[2] % 120) / 4),
        lane: prevEv[2],
        end: prevEv[0] + prevEv[1],
      } : null);
      const succCoreObj = nextEv ? {
        dev: nextEv[3],
        core: Math.floor((nextEv[2] % 120) / 4),
        lane: nextEv[2],
        start: nextEv[0],
      } : null;

      return {
        index, order: index + 1, start: a, end: b, span,
        isLongest: a === longestGap[0] && b === longestGap[1],
        prevPhase, nextPhase, prevLabel, nextLabel,
        transition: `${prevLabel} → ${nextLabel}`,
        phaseIds: new Set([prevPhase, nextPhase].filter(Boolean)),
        cause,
        causeLabel: causeMeta.label,
        causeShort: causeMeta.short,
        causeColor: causeMeta.color,
        causeFill: causeMeta.fill,
        causeDetail,
        prevSkewNs,
        blocker: blockerCoreObj,
        successor: succCoreObj,
      };
    });
    const gapEntriesByDuration = [...gapEntries].sort((a, b) => b.span - a.span);

    return {
      layer: layerData,
      totalNs,
      slots,
      phaseStats,
      phaseById: phaseMap,
      kernelStats: kernelMap,
      longestGap,
      gapEntries,
      gapEntriesByDuration,
      gapCauseCounts,
      kernelRawName,
      taskMap,
      barriers,
      peSkewStats,
      serializationStats,
    };
  }

  // Shared module-level cache so Diagnostics Center & Chip Controller can inspect runtime diagnostics even before mounting Swimlane
  const sharedModelCache = new Map();
  function resolveCaptureLayer(layerId, layerFamily) {
    const multi = global.DSV41_PR3778_CAPTURE;
    const fallback = global.DSV41_L0_CAPTURE;
    if (!multi && !fallback) return null;
    const allLayers = multi ? multi.data : [fallback.layer];
    const kernelsDict = multi ? multi.kernels : fallback.kernels;
    const num = layerId && /^L(\d+)$/.test(layerId) ? Number(layerId.slice(1)) : null;
    const exactLd = num != null ? allLayers.find(l => l.layer === num) : null;
    const targetNum = exactLd ? exactLd.layer : (FAMILY_TO_CAPTURE_LAYER[layerFamily] ?? allLayers[0].layer);
    const ld = allLayers.find(l => l.layer === targetNum) || allLayers[0];
    if (!sharedModelCache.has(ld.layer)) {
      sharedModelCache.set(ld.layer, buildLayerModel(ld, kernelsDict));
    }
    return {
      model: sharedModelCache.get(ld.layer),
      exact: Boolean(exactLd),
      layerNum: ld.layer,
    };
  }

  function getLayerDiagnostics(layerId, layerFamily) {
    const res = resolveCaptureLayer(layerId, layerFamily);
    if (!res) return null;
    const m = res.model;
    return {
      layerNum: res.layerNum,
      layerId: `L${res.layerNum}`,
      label: m.layer.label,
      exact: res.exact,
      totalNs: m.totalNs,
      gapEntries: m.gapEntries,
      gapEntriesByDuration: m.gapEntriesByDuration,
      gapCauseCounts: m.gapCauseCounts,
      topGap: m.gapEntriesByDuration[0] || null,
      peSkewStats: m.peSkewStats,
      serializationStats: m.serializationStats,
    };
  }

  function getCorePeProfile(layerId, layerFamily, coreId) {
    const res = resolveCaptureLayer(layerId, layerFamily);
    if (!res || !coreId) return null;
    const rec = res.model.peSkewStats?.byCore?.get(coreId);
    if (!rec) return null;
    return { ...rec, layerNum: res.layerNum, layerLabel: res.model.layer.label, exact: res.exact };
  }

  function mount(container, callbacks = {}) {
    // Prefer full 6-layer PR #3778 capture; fall back to single-layer L0 capture if unavailable
    const multi = global.DSV41_PR3778_CAPTURE;
    const fallback = global.DSV41_L0_CAPTURE;
    if (!multi && !fallback) {
      container.innerHTML = `<div style="padding:24px;color:#888;font-family:var(--font-mono);">未加载 PR #3778 仿真采集数据</div>`;
      return null;
    }

    const allLayers = multi ? multi.data : [fallback.layer];
    const kernelsDict = multi ? multi.kernels : fallback.kernels;
    const getModel = (layerNum) => {
      const ld = allLayers.find(l => l.layer === layerNum) || allLayers[0];
      if (!sharedModelCache.has(ld.layer)) sharedModelCache.set(ld.layer, buildLayerModel(ld, kernelsDict));
      return sharedModelCache.get(ld.layer);
    };

    let cur = getModel(allLayers[0].layer);
    const phaseHeading = ps => !ps ? '' : (ps.title.startsWith(ps.shortLabel) ? ps.title : `${ps.shortLabel} · ${ps.title}`);

    container.innerHTML = `
      <div class="sw-root">
        <div class="sw-reading">
          <div class="sw-reading-left">
            <button id="capture-info" type="button" popovertarget="capture-details" aria-label="泳道采集信息" title="泳道采集信息">
              <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.5"/>
                <circle cx="10" cy="6.5" r="1.1" fill="currentColor"/>
                <path d="M10 10v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
              </svg>
            </button>
            <div class="sw-select-group" role="group" aria-label="层、设备与视图切换">
              <div class="sw-select-pill" title="切换实测代表层">
                <svg class="sw-pill-svg" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <path d="M9 2.5 15.5 6 9 9.5 2.5 6Z" stroke="#c8ced6" stroke-width="1.25" stroke-linejoin="round"/>
                  <path d="M2.5 9.2 9 12.7 15.5 9.2M2.5 12.2 9 15.7 15.5 12.2" stroke="#8a929e" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <select class="sw-select" data-sw="layer-select" aria-label="选择实测层"></select>
              </div>
              <div class="sw-select-pill" data-sw="dev-pill" title="切换全机 (4 DEV) 或单设备 (30 Core)">
                <i class="sw-pill-led" aria-hidden="true"></i>
                <svg class="sw-pill-svg" viewBox="0 0 36 36" aria-hidden="true">
                  <rect x="2" y="2" width="32" height="32" rx="3" class="hw-pcb"/>
                  <rect x="6" y="6" width="10.5" height="10.5" rx="1.2" class="hw-die" data-mini-dev="0"/>
                  <rect x="19.5" y="6" width="10.5" height="10.5" rx="1.2" class="hw-die" data-mini-dev="1"/>
                  <rect x="6" y="19.5" width="10.5" height="10.5" rx="1.2" class="hw-die" data-mini-dev="2"/>
                  <rect x="19.5" y="19.5" width="10.5" height="10.5" rx="1.2" class="hw-die" data-mini-dev="3"/>
                </svg>
                <select class="sw-select" data-sw="dev-select" aria-label="选择设备范围">
                  <option value="-1">4 DEV · 全机</option>
                  <option value="0">D0 (R0) · 30 Core</option>
                  <option value="1">D1 (R1) · 30 Core</option>
                  <option value="2">D2 (R2) · 30 Core</option>
                  <option value="3">D3 (R3) · 30 Core</option>
                </select>
              </div>
              <div class="sw-select-pill" data-sw="core-pill" title="切换全部 30 Core 或单个 Core 的 4 PE 执行轨" hidden>
                <i class="sw-pill-led" aria-hidden="true"></i>
                <svg class="sw-pill-svg" data-sw="mini-cores" viewBox="0 0 36 36" aria-hidden="true"></svg>
                <select class="sw-select" data-sw="core-select" aria-label="选择物理核"></select>
              </div>
              <div class="sw-select-pill is-accent" data-sw="coresub-pill" title="切换 Core 实测等待拆解、计划排程或 120 PE 原始轨" hidden>
                <svg class="sw-pill-svg" viewBox="0 0 36 36" aria-hidden="true">
                  <rect x="2" y="2" width="32" height="32" rx="3" class="hw-pcb"/>
                  <line x1="6" y1="9" x2="30" y2="9" class="hw-rail-bg"/><line x1="8" y1="9" x2="25" y2="9" class="hw-rail-bar"/>
                  <line x1="6" y1="15" x2="30" y2="15" class="hw-rail-bg"/><line x1="10" y1="15" x2="28" y2="15" class="hw-rail-bar"/>
                  <line x1="6" y1="21" x2="30" y2="21" class="hw-rail-bg"/><line x1="7" y1="21" x2="26" y2="21" class="hw-rail-bar"/>
                  <line x1="6" y1="27" x2="30" y2="27" class="hw-rail-bg"/><line x1="9" y1="27" x2="27" y2="27" class="hw-rail-bar"/>
                </svg>
                <select class="sw-select" data-sw="coresub-select" aria-label="选择 Core 视图模式">
                  <option value="l3_real">Core 实测 (L3)</option>
                  <option value="l3_plan">Core 计划 (tick)</option>
                  <option value="pe_raw">120 PE 原始轨</option>
                </select>
              </div>
            </div>
            <span class="sw-reading-div"></span>
            <div class="sw-metric"><span>跨度</span><strong data-sw="m-span">—</strong></div>
            <div class="sw-metric"><span>最长空白</span><strong class="is-anomaly" data-sw="m-gap">—</strong></div>
            <div class="sw-metric"><span>区间</span><strong data-sw="m-events">—</strong></div>
          </div>
          <div class="sw-tools-right ui-switch">
            <button type="button" class="sw-peak-btn is-wait" data-sw="l3-peak-wait" hidden title="一键放大单个 PE 累计等前驱最长的 Block"><i></i><span>等前驱峰值</span></button>
            <button type="button" class="sw-peak-btn is-group" data-sw="l3-peak-group" hidden title="一键放大单个 PE 累计等同步启动最长的 Block"><i></i><span>等启动峰值</span></button>
            <button type="button" class="sw-sync-btn" data-sw="sync-btn" aria-pressed="false" title="显示核间同步栅栏、慢核尾延迟与按需流向弧线">
              <i class="sw-sync-dot"></i>
              <span>同步/通信</span>
            </button>
            <div class="sw-gap-wrap" data-sw="gap-wrap">
              <button type="button" class="sw-gap-btn" data-sw="gap-btn" aria-expanded="false">
                <span>空白</span>
                <span class="sw-gap-badge" data-sw="gap-badge">10</span>
                <span class="sw-gap-caret">▾</span>
              </button>
              <div class="sw-gap-dropdown" data-sw="gap-drop" hidden>
                <div class="sw-gap-head">
                  <div><strong>全层空白</strong><span data-sw="gap-summary">—</span></div>
                  <button type="button" data-sw="gap-clear" hidden>清除</button>
                </div>
                <div class="sw-gap-list" data-sw="gap-list"></div>
              </div>
            </div>
          </div>
          <div id="swim-bar"></div>
        </div>
        <aside id="capture-details" popover aria-label="泳道采集信息">
          <button class="pane-icon-btn" popovertarget="capture-details" popovertargetaction="hide" aria-label="关闭采集详情" style="float:right" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button><div id="capture-summary"></div>
          <div class="sw-notice-bar" data-sw="notice" hidden>
          <span data-sw="notice-text"></span>
          <button type="button" data-sw="jump-exact">切到实测代表层 →</button>
        </div>
        </aside>
        <div class="sw-workspace" data-sw="workspace">
          <div class="sw-main-col">
            <div class="sw-diag-strip" data-sw="diag-strip" hidden></div>
            <div class="sw-ribbon-wrap" data-sw="ribbon-wrap">
              <span class="sw-ribbon-label">阶段</span>
              <div class="sw-ribbon" data-sw="ribbon"></div>
            </div>
            <div class="sw-l3-legend" data-sw="l3-legend" hidden></div>
            <div class="sw-canvas-area">
              <canvas class="sw-canvas" data-sw="canvas" tabindex="0"></canvas>
              <button type="button" class="sw-gap-ai-fab" data-sw="gap-ai-fab" hidden title="调用 AI 助手分析此段全层空白根因">AI 分析空白</button>
            </div>
          </div>
          <aside class="sw-l3-drawer fit-panel" data-sw="l3-drawer" aria-label="Level 3 Core 诊断面板" hidden></aside>
        </div>
        <div class="sw-banner" data-sw="banner" hidden>
          <div class="sw-banner-main">
            <span class="sw-banner-dot" data-sw="banner-dot"></span>
            <span class="sw-banner-title" data-sw="banner-title"></span>
            <span class="sw-banner-meta" data-sw="banner-meta"></span>
          </div>
          <div class="sw-banner-actions">
            <button type="button" class="is-ai" data-sw="banner-ai" hidden title="携带当前选中对象上下文向 AI 助手提问">AI 分析</button>
            <button type="button" class="is-primary" data-sw="banner-drill-core" hidden>下钻 Core 诊断 →</button>
            <button type="button" class="is-primary" data-sw="banner-spatial" hidden>空间看此核 →</button>
            <button type="button" data-sw="banner-clear">清除</button><button type="button" data-sw="banner-close" aria-label="关闭泳道详情" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
        </div>
        <div class="sw-bottom-bar">
          <div class="sw-zoom-dock ui-zoom" role="group" aria-label="时间轴缩放" data-liquid-glass="control">
            ${AtlasControls.zoom('swim','1.0×')}
          </div>
          <div class="sw-seq-rail"><div class="sw-seq-track" data-sw="seq-track"></div></div>
        </div>
      </div>
    `;

    let tipEl = document.getElementById('sw-floating-tip');
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'sw-floating-tip';
      tipEl.hidden = true;
      document.body.appendChild(tipEl);
    }

    const q = sel => container.querySelector(`[data-sw="${sel}"]`);
    const layerSelectEl = q('layer-select');
    const devPillEl = q('dev-pill');
    const devSelectEl = q('dev-select');
    const corePillEl = q('core-pill');
    const coreSelectEl = q('core-select');
    const coreSubPillEl = q('coresub-pill');
    const coreSubSelectEl = q('coresub-select');
    const info = container.querySelector('#capture-info');
    const details = container.querySelector('#capture-details');
    details.addEventListener('beforetoggle', e => {
      if (e.newState !== 'open') return;
      const rect = info.getBoundingClientRect();
      details.style.left = rect.left + 'px';
      details.style.top = rect.bottom + 6 + 'px';
    });
    const noticeEl = q('notice');
    const noticeTextEl = q('notice-text');
    const diagStripEl = q('diag-strip');
    const jumpExactBtn = q('jump-exact');
    const workspaceEl = q('workspace');
    const l3PeakWaitBtn = q('l3-peak-wait');
    const l3PeakGroupBtn = q('l3-peak-group');
    const l3LegendEl = q('l3-legend');
    const l3DrawerEl = q('l3-drawer');
    const ribbonWrapEl = q('ribbon-wrap');
    const gapWrapEl = q('gap-wrap');
    const bannerDrillCoreBtn = q('banner-drill-core');
    const syncBtn = q('sync-btn');
    const gapBtn = q('gap-btn');
    const gapDropEl = q('gap-drop');
    const gapListEl = q('gap-list');
    const gapClearBtn = q('gap-clear');
    const miniCoresSvg = q('mini-cores');
    const ribbonEl = q('ribbon');
    const swimCanvas = q('canvas');
    const swimCtx = swimCanvas.getContext('2d');
    const baseCanvas = document.createElement('canvas');
    const baseCtx = baseCanvas.getContext('2d');
    const bannerEl = q('banner');
    const bannerDot = q('banner-dot');
    const bannerTitle = q('banner-title');
    const bannerMeta = q('banner-meta');
    const bannerSpatialBtn = q('banner-spatial');
    const bannerAiBtn = q('banner-ai');
    const gapAiFab = q('gap-ai-fab');
    const seqTrackEl = q('seq-track');
    const zoomReadout = q('zoom-readout');

    (() => {
      const ns = 'http://www.w3.org/2000/svg';
      const pcb = document.createElementNS(ns, 'rect');
      pcb.setAttribute('x', '2'); pcb.setAttribute('y', '2'); pcb.setAttribute('width', '32'); pcb.setAttribute('height', '32'); pcb.setAttribute('rx', '2.5'); pcb.setAttribute('class', 'hw-pcb');
      miniCoresSvg.appendChild(pcb);
      for (let c = 0; c < 30; c++) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(4.75 + (c % 6) * 4.6));
        r.setAttribute('y', String(7.05 + Math.floor(c / 6) * 4.6));
        r.setAttribute('width', '3.5'); r.setAttribute('height', '3.5'); r.setAttribute('rx', '0.5');
        r.setAttribute('class', 'hw-die'); r.dataset.miniCore = String(c);
        miniCoresSvg.appendChild(r);
      }
    })();

    const state = {
      low: 0, high: cur.totalNs,
      dev: -1, core: -1, focusPe: -1, lastDev: 0, lastCore: 0,
      dieOpen: false,
      activeGapIndex: -1, hoveredGapIndex: -1, gapMenuOpen: false,
      showSync: false,
      activeBarrierIndex: -1,
      hoveredBarrierIndex: -1,
      selection: null, hover: null,
      activeOpId: null,
      requestedLayerId: 'L0',
      // Level 3 Core Swimlane & Plan Mode state (active when drilled down to Floor 1: 30 Core)
      coreSubMode: 'l3_real', // 'l3_real' | 'l3_plan' | 'pe_raw'
      l3Dev: 0,
      l3TaskId: null,
      l3BlockIdx: 0,
      l3Edge: null,
      l3Low: 0,
      l3High: 1,
      l3DrawerOpen: true,
      l3Tab: 'block', // 'block' | 'audit'
    };

    const escHtml = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const l3Cache = new WeakMap();
    function getLevel3Report(layerNum = cur.layer.layer) {
      return global.DSV41_LEVEL3_REPORTS?.[layerNum] || null;
    }
    function getLevel3Rank(layerNum = cur.layer.layer, devIdx = (state.dev >= 0 ? state.dev : state.l3Dev)) {
      const rep = getLevel3Report(layerNum);
      if (!rep || !Array.isArray(rep.ranks) || !rep.ranks.length) return null;
      const r = rep.ranks.find(rk => rk.device === devIdx) || rep.ranks[0];
      if (!l3Cache.has(r)) {
        const taskById = new Map(r.tasks.map(t => [String(t.id), t]));
        const blocks = r.tasks.flatMap(t => t.blocks);
        const minT = blocks.reduce((lo, b) => Math.min(lo, b.waitRanges?.[0]?.[0] ?? 0, b.groupRanges?.[0]?.[0] ?? 0), 0);
        const maxT = Math.max(1, ...r.tasks.map(t => t.z || 0));
        const maxTick = Math.max(1, ...r.tasks.map(t => (t.hi ?? 0) + 1));
        l3Cache.set(r, { report: rep, rank: r, taskById, extent: [minT, maxT], maxTick });
      }
      return l3Cache.get(r);
    }
    const isL3Mode = () => state.dev >= 0 && state.core < 0 && (state.coreSubMode === 'l3_real' || state.coreSubMode === 'l3_plan') && Boolean(getLevel3Rank(cur.layer.layer, state.dev));
    const l3TaskLabel = t => (t.k || []).map(n => 'K' + n).join('+') + ' · T' + t.id;
    const l3RangesText = vals => {
      const a = [...new Set(vals || [])].sort((x, y) => x - y);
      const out = [];
      for (let i = 0; i < a.length;) {
        let j = i;
        while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
        out.push('C' + a[i] + (j > i ? '–' + a[j] : ''));
        i = j + 1;
      }
      return out.join('、') || '无';
    };
    const l3OriginMeta = {
      call: ['is-call', '编排'],
      core: ['is-core', '核复用'],
      creator: ['is-auto', 'Creator'],
      tensormap: ['is-auto', 'TensorMap'],
      explicit_unresolved: ['is-weak', '显式待归因'],
      unknown: ['is-weak', '其他来源'],
    };
    const l3ReadMeta = {
      local: ['is-data', '本核直读'],
      pull: ['is-call', '跨核收集'],
      mixed: ['is-core', '按角色混合'],
      unknown: ['is-weak', '待核实'],
    };
    function l3Incoming(r, tid) {
      const t = r.taskById.get(String(tid));
      if (!t) return [];
      return (t.order || []).map(a => r.rank.edges.find(e => e.a === a && e.b === String(tid))).filter(Boolean);
    }
    function l3Outgoing(r, tid) {
      return r.rank.edges.filter(e => e.a === String(tid));
    }
    function l3TensorName(r, e) {
      const t = r.taskById.get(String(e.b));
      return (t?.info?.inputs || []).filter(v => String(v.task) === String(e.a)).map(v => v.tensor).join('、');
    }
    function ensureL3Selection(resetTime = false) {
      const l3 = getLevel3Rank();
      if (!l3) return null;
      if (resetTime || state.l3High <= state.l3Low) {
        state.l3Low = l3.extent[0];
        state.l3High = l3.extent[1];
      }
      let t = state.l3TaskId != null ? l3.taskById.get(String(state.l3TaskId)) : null;
      if (!t) {
        t = l3.rank.tasks.find(x => l3Incoming(l3, x.id).some(e => e.cores?.length && !e.call))
          || l3.rank.tasks.find(x => l3Incoming(l3, x.id).length > 1)
          || l3.rank.tasks[0];
        state.l3TaskId = String(t.id);
        state.l3BlockIdx = 0;
      }
      const blk = t.blocks[state.l3BlockIdx] || t.blocks[0];
      state.l3BlockIdx = blk ? blk.b : 0;
      if (!state.l3Edge || (state.l3Edge.a !== String(t.id) && state.l3Edge.b !== String(t.id))) {
        const ins = l3Incoming(l3, t.id);
        state.l3Edge = ins.find(e => e.cores?.includes(blk?.c)) || ins[0] || l3Outgoing(l3, t.id)[0] || null;
      }
      return { l3, task: t, block: blk };
    }
    function focusL3Block(tid, bIdx = 0, edgeObj = undefined, { zoomToBlock = false, notifyOp = true } = {}) {
      const l3 = getLevel3Rank();
      if (!l3) return;
      const t = l3.taskById.get(String(tid)) || l3.rank.tasks[0];
      if (!t) return;
      const blk = t.blocks[bIdx] || t.blocks[0];
      state.l3TaskId = String(t.id);
      state.l3BlockIdx = blk ? blk.b : 0;
      const ins = l3Incoming(l3, t.id);
      state.l3Edge = edgeObj === null
        ? null
        : (edgeObj || ins.find(e => e.cores?.includes(blk?.c)) || ins[0] || l3Outgoing(l3, t.id)[0] || null);
      if (zoomToBlock && blk && state.coreSubMode === 'l3_real') {
        const lo = Math.min(blk.a, blk.waitRanges?.[0]?.[0] ?? blk.a, blk.groupRanges?.[0]?.[0] ?? blk.a);
        const hi = Math.max(blk.z, blk.waitRanges?.at(-1)?.[1] ?? blk.z, blk.groupRanges?.at(-1)?.[1] ?? blk.z);
        const span = Math.max(1e6, hi - lo);
        const pad = Math.min((l3.extent[1] - l3.extent[0]) * 0.05, span * 0.65);
        state.l3Low = clamp(lo - pad, l3.extent[0], l3.extent[1] - 1000);
        state.l3High = clamp(hi + pad, state.l3Low + 1000, l3.extent[1]);
      }
      const kid = t.k?.[0];
      const ks = kid != null ? cur.kernelStats.get(kid) : null;
      const opId = ks ? phaseToOpForLayer(ks.phase, cur.layer.layer, kid) : null;
      state.selection = {
        source: 'l3_block',
        opId,
        l3Dev: l3.rank.device,
        l3Core: blk?.c ?? 0,
        title: `${l3TaskLabel(t)} ${t.info?.name || ''}`,
        subtitle: blk
          ? `D${l3.rank.device}/C${pad2(blk.c)}/B${blk.b} (c${l3.rank.device * 30 + blk.c}) · ${state.coreSubMode === 'l3_plan' ? `计划 t${blk.tick}` : `${fmtMs3(blk.a)} – ${fmtMs3(blk.z)}`}`
          : '',
      };
      refreshAll();
      if (notifyOp && opId && callbacks.onSelectOperator) {
        callbacks.onSelectOperator(opId, state.selection, `L${cur.layer.layer}`);
      }
    }
    function findLevel3MatchForEvent(ev) {
      if (!ev) return null;
      const lane = ev[2];
      const d = Math.floor(lane / 120);
      const c = Math.floor((lane % 120) / 4);
      const localTask = ev[4];
      const kid = ev[6];
      const rep = getLevel3Report(cur.layer.layer);
      if (!rep || !Array.isArray(rep.ranks)) return null;
      const rk = rep.ranks.find(r => r.device === d);
      if (!rk) return null;
      const l3 = getLevel3Rank(cur.layer.layer, d);
      if (!l3) return null;
      const byId = l3.taskById.get(String(localTask));
      const t = (byId && (!byId.k?.length || byId.k.includes(kid)))
        ? byId
        : l3.rank.tasks.find(tk => tk.k?.includes(kid) && tk.blocks?.some(b => b.c === c));
      if (!t || !t.blocks?.length) return null;
      const blk = t.blocks.find(b => b.c === c) || t.blocks[0];
      return { l3, dev: d, core: c, task: t, block: blk };
    }
    function drillDownEventToCore(ev) {
      const hit = findLevel3MatchForEvent(ev);
      if (!hit) {
        if (ev) setHardwareLevel(Math.floor(ev[2] / 120), -1);
        return;
      }
      const { l3, dev: d, task: t, block: blk } = hit;
      state.coreSubMode = 'l3_real';
      state.l3Dev = d;
      state.dev = d; state.lastDev = d;
      state.core = -1;
      state.l3Tab = 'block';
      state.l3DrawerOpen = true;
      state.l3Low = l3.extent[0];
      state.l3High = l3.extent[1];
      focusL3Block(t.id, blk.b, undefined, { zoomToBlock: true, notifyOp: false });
      if (callbacks.onHardwareChange) callbacks.onHardwareChange({ dev: state.dev, core: state.core });
    }
    function focusL3Peak(phase = 'wait') {
      if (state.dev < 0) { state.dev = state.lastDev; state.core = -1; }
      const l3 = getLevel3Rank(cur.layer.layer, state.dev);
      if (!l3) return;
      const list = l3.rank.findings?.[phase] || [];
      if (!list.length) return;
      const t = l3.taskById.get(String(list[0]));
      const p = t?.[phase + '_peak'];
      if (!t || !p) return;
      const blk = t.blocks[p.block];
      const ranges = blk?.[phase + 'Ranges'];
      state.coreSubMode = 'l3_real';
      state.l3Tab = 'block';
      state.l3DrawerOpen = true;
      focusL3Block(t.id, blk.b, undefined, { zoomToBlock: false, notifyOp: true });
      if (ranges?.length) {
        const lo = ranges[0][0], hi = ranges.at(-1)[1];
        const pad = Math.max(5e5, Math.min((l3.extent[1] - l3.extent[0]) * 0.04, (hi - lo) * 0.75));
        state.l3Low = clamp(lo - pad, l3.extent[0], l3.extent[1] - 1000);
        state.l3High = clamp(hi + pad, state.l3Low + 1000, l3.extent[1]);
        refreshAll();
      }
    }

    const showTip = (html, cx, cy) => {
      tipEl.innerHTML = html;
      tipEl.hidden = false;
      const pad = 12, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      let x = cx + 14, y = cy + 14;
      if (x + w > window.innerWidth - pad) x = cx - w - 14;
      if (y + h > window.innerHeight - pad) y = cy - h - 14;
      tipEl.style.left = clamp(x, pad, window.innerWidth - w - pad) + 'px';
      tipEl.style.top = clamp(y, pad, window.innerHeight - h - pad) + 'px';
    };
    const hideTip = () => { tipEl.hidden = true; };

    const activeFilter = () => state.selection || state.hover;
    const isEventHighlighted = e => {
      const f = activeFilter();
      if (!f) return 'normal';
      const pid = cur.layer.names[e[7]], kid = e[6];
      if (f.kernelIds && f.kernelIds.size) {
        if (f.kernelIds.has(kid)) return 'primary';
        if (f.phaseIds && f.phaseIds.has(pid)) return 'context';
        return 'dim';
      }
      if (f.phaseIds && f.phaseIds.size) return f.phaseIds.has(pid) ? 'primary' : 'dim';
      return 'normal';
    };

    const focusTimeRange = (a, b, padFrac = 0.12) => {
      const rawW = Math.max(1000, b - a);
      const pad = Math.min(rawW * padFrac, cur.totalNs * 0.08);
      const lo = clamp(Math.floor(a - pad), 0, cur.totalNs);
      const hi = clamp(Math.ceil(b + pad), 0, cur.totalNs);
      const w = clamp(Math.max(hi - lo, 2000), 2000, cur.totalNs);
      state.low = clamp(Math.round((lo + hi - w) / 2), 0, cur.totalNs - w);
      state.high = state.low + w;
    };

    const computeRange = (phaseIds, kernelIds) => {
      let a = Infinity, b = 0;
      if (kernelIds && kernelIds.size) {
        for (const kid of kernelIds) {
          const ks = cur.kernelStats.get(kid);
          if (ks) { if (ks.start < a) a = ks.start; if (ks.end > b) b = ks.end; }
        }
      }
      if (b <= a && phaseIds && phaseIds.size) {
        for (const pid of phaseIds) {
          const ps = cur.phaseById.get(pid);
          if (ps) { if (ps.start < a) a = ps.start; if (ps.end > b) b = ps.end; }
        }
      }
      return b > a ? [a, b] : [0, cur.totalNs];
    };

    const currentFloor = () => state.dev < 0 ? 0 : (state.core < 0 ? 1 : 2);

    const activeCoresOnDevice = devId => {
      const active = new Set(), f = activeFilter(), startLane = devId * 120;
      for (let c = 0; c < 30; c++) {
        let hit = false;
        for (let pe = 0; pe < 4 && !hit; pe++) {
          const list = cur.slots[startLane + c * 4 + pe];
          for (let i = 0; i < list.length; i++) {
            if (!f || isEventHighlighted(list[i]) === 'primary') { hit = true; break; }
          }
        }
        if (hit) active.add(c);
      }
      return active;
    };

    function syncLayerMetricsDom() {
      q('m-span').textContent = fmtDuration(cur.totalNs);
      q('m-gap').textContent = fmtMs(cur.longestGap[1] - cur.longestGap[0]);
      q('m-events').textContent = nm(cur.layer.events.length);
      q('gap-badge').textContent = String(cur.gapEntries.length);
      q('gap-summary').textContent = `${cur.gapEntries.length} 处 · 合计 ${fmtMs(cur.layer.gap_ns)}`;

      layerSelectEl.replaceChildren();
      for (const l of allLayers) {
        const opt = document.createElement('option');
        opt.value = String(l.layer);
        const hasL3 = Boolean(getLevel3Report(l.layer));
        opt.textContent = `L${l.layer} · ${l.label}${hasL3 ? ' (L3)' : ''}`;
        layerSelectEl.appendChild(opt);
      }
      layerSelectEl.value = String(cur.layer.layer);
    }

    function switchCaptureLayer(layerNum, requestedLayerId = null, resetView = true) {
      const next = getModel(layerNum);
      const changed = next.layer.layer !== cur.layer.layer;
      cur = next;
      state.requestedLayerId = requestedLayerId || '__MODEL__';
      const isModelScope = state.requestedLayerId === '__MODEL__';
      const isExact = !isModelScope && state.requestedLayerId === `L${cur.layer.layer}`;
      noticeEl.hidden = isExact;
      if (!isExact) {
        noticeTextEl.textContent = isModelScope
          ? `当前为整网总览，全网泳道数据未采集，以代表层 L${cur.layer.layer} (${cur.layer.label}) 示意展示。`
          : `${state.requestedLayerId} 泳道数据未采集，当前以同构层 L${cur.layer.layer} (${cur.layer.label}) 示意展示。`;
        jumpExactBtn.textContent = `切到 L${cur.layer.layer} 实测层 →`;
      }
      if (changed || resetView) {
        state.low = 0; state.high = cur.totalNs;
        state.selection = null; state.hover = null;
        state.activeGapIndex = -1; state.hoveredGapIndex = -1; state.gapMenuOpen = false;
        state.activeBarrierIndex = -1; state.hoveredBarrierIndex = -1;
        state.l3TaskId = null; state.l3BlockIdx = 0; state.l3Edge = null;
        state.l3Low = 0; state.l3High = 0;
      }
      syncLayerMetricsDom();
      refreshAll();
    }

    function setHardwareLevel(dev, core, { closeDie = true, notify = true, focusPe = -1 } = {}) {
      const prevDev = state.dev, prevCore = state.core;
      if (dev >= 0) {
        state.dev = clamp(dev, 0, 3); state.lastDev = state.dev; state.l3Dev = state.dev;
        if (core >= 0) { state.core = clamp(core, 0, 29); state.lastCore = state.core; }
        else state.core = -1;
      } else {
        state.dev = -1; state.core = -1;
      }
      state.focusPe = (state.dev >= 0 && state.core >= 0 && focusPe >= 0 && focusPe < 4) ? focusPe : -1;
      if (state.dev !== prevDev && state.dev >= 0 && state.core < 0) {
        state.l3TaskId = null; state.l3BlockIdx = 0; state.l3Edge = null;
        state.l3Low = 0; state.l3High = 0;
      }
      if (prevDev !== state.dev || prevCore !== state.core) {
        if (state.selection?.source === 'l3_block' && !(state.dev >= 0 && state.core < 0)) state.selection = null;
      }
      refreshAll();
      if (notify && callbacks.onHardwareChange) callbacks.onHardwareChange({ dev: state.dev, core: state.core });
    }

    function stepUpHardwareFloor() {
      if (state.core >= 0) { setHardwareLevel(state.dev, -1); return true; }
      if (state.dev >= 0) { setHardwareLevel(-1, -1); return true; }
      return false;
    }

    function clearSelection({ notify = true } = {}) {
      state.selection = null; state.activeOpId = null;
      state.activeGapIndex = -1; state.hoveredGapIndex = -1; state.gapMenuOpen = false;
      state.low = 0; state.high = cur.totalNs;
      refreshAll();
      if (notify && callbacks.onSelectOperator) callbacks.onSelectOperator(null, null);
    }

    function selectOperator(opId, { zoom = true } = {}) {
      if (!opId || !OP_TO_CAPTURE[opId]) { clearSelection({ notify: false }); return; }
      const rule = OP_TO_CAPTURE[opId];
      const validPhases = rule.phases.filter(p => cur.phaseById.has(p));
      if (!validPhases.length) { clearSelection({ notify: false }); return; }
      state.activeOpId = opId; state.activeGapIndex = -1; state.gapMenuOpen = false;
      const phaseIds = new Set(validPhases);
      const kernelIds = rule.kernels ? new Set(rule.kernels.filter(k => cur.kernelStats.has(k))) : null;
      const useKernels = kernelIds && kernelIds.size ? kernelIds : null;
      const [a, b] = computeRange(phaseIds, useKernels);
      if (zoom) focusTimeRange(a, b, 0.14);
      const spanNs = b - a;
      state.selection = {
        source: 'graph', opId, phaseIds, kernelIds: useKernels,
        title: rule.title,
        subtitle: `L${cur.layer.layer} · ${validPhases.map(p => cur.phaseById.get(p)?.shortLabel || p).join(' + ')} · ${fmtMs(spanNs)} (${fmtPct(spanNs / cur.totalNs)})`,
      };
      refreshAll();
    }

    function selectPhase(phaseId, { zoomToPhase = true } = {}) {
      if (state.selection?.source === 'phase' && state.selection.phaseIds.has(phaseId) && state.selection.phaseIds.size === 1) {
        clearSelection(); return;
      }
      const ps = cur.phaseById.get(phaseId);
      if (!ps) return;
      state.activeGapIndex = -1; state.gapMenuOpen = false;
      if (zoomToPhase) focusTimeRange(ps.start, ps.end, 0.12);
      const opId = phaseToOpForLayer(phaseId, cur.layer.layer, null);
      state.activeOpId = opId;
      state.selection = {
        source: 'phase', opId, phaseIds: new Set([phaseId]), kernelIds: null,
        title: phaseHeading(ps),
        subtitle: `L${cur.layer.layer} · ${fmtMs(ps.start)} – ${fmtMs(ps.end)} · 跨度 ${fmtMs(ps.span)} (${fmtPct(ps.share)}) · ${nm(ps.count)} 区间`,
      };
      refreshAll();
      if (callbacks.onSelectOperator) callbacks.onSelectOperator(opId, state.selection, `L${cur.layer.layer}`);
    }

    function selectKernel(kid, { zoomToKernel = false, event = null } = {}) {
      const ks = cur.kernelStats.get(kid);
      if (!ks) return;
      state.activeGapIndex = -1; state.gapMenuOpen = false;
      if (zoomToKernel) focusTimeRange(ks.start, ks.end, 0.16);
      const phaseMeta = cur.phaseById.get(ks.phase);
      let subtitle = `${phaseMeta?.shortLabel || ks.phase} · ${fmtMs(ks.span)} (${fmtPct(ks.share)})`;
      if (event) {
        const d = Math.floor(event[2] / 120), c = Math.floor((event[2] % 120) / 4), pe = event[2] % 4;
        subtitle = `D${d}/C${pad2(c)}/PE${pe} (c${d * 30 + c}) · 持续 ${fmtDuration(event[1])} · K${kid}`;
      }
      const opId = phaseToOpForLayer(ks.phase, cur.layer.layer, kid);
      state.activeOpId = opId;
      state.selection = {
        source: event ? 'event' : 'kernel', opId, event,
        phaseIds: new Set([ks.phase]), kernelIds: new Set([kid]),
        title: cur.kernelRawName(kid),
        subtitle,
      };
      refreshAll();
      if (callbacks.onSelectOperator) callbacks.onSelectOperator(opId, state.selection, `L${cur.layer.layer}`);
    }

    function buildGapTipHtml(g) {
      return `<strong>L${cur.layer.layer} 全层空白 #${g.order} · ${fmtMs(g.span)}${g.isLongest ? '（最长）' : ''}</strong>` +
        `根因分类：${g.causeLabel}\n衔接：${g.transition}\n时间：${fmtMs3(g.start)} – ${fmtMs3(g.end)}\n依据：${g.causeDetail}` +
        `<span class="tip-link">点击锁定空白并绘制 Wait-For 阻塞链</span>`;
    }

    function setHoveredGap(index, cx, cy) {
      state.hoveredGapIndex = index;
      ribbonEl.querySelectorAll('.sw-ribbon-gap').forEach(el => {
        const i = Number(el.dataset.gapIndex);
        el.classList.toggle('is-hovered', i === state.hoveredGapIndex);
        el.classList.toggle('is-selected', i === state.activeGapIndex);
      });
      seqTrackEl.querySelectorAll('.sw-seq-gap').forEach(el => {
        const i = Number(el.dataset.gapIndex);
        el.classList.toggle('is-hovered', i === state.hoveredGapIndex);
        el.classList.toggle('is-selected', i === state.activeGapIndex);
      });
      renderSwimlaneOverlay();
      if (index >= 0 && cx !== undefined) {
        const g = cur.gapEntries[index];
        if (g) showTip(buildGapTipHtml(g), cx, cy);
      } else hideTip();
    }

    function selectGap(index) {
      const g = cur.gapEntries[index];
      if (!g) return;
      if (state.activeGapIndex === index && state.selection?.source === 'gap') { clearSelection(); return; }
      state.activeGapIndex = index; state.hoveredGapIndex = -1; state.gapMenuOpen = false;
      hideTip();
      const pad = Math.max(g.span * 2.2, 8e6);
      focusTimeRange(g.start - pad, g.end + pad, 0);
      const opId = phaseToOpForLayer(g.nextPhase || g.prevPhase, cur.layer.layer, null);
      state.activeOpId = opId;
      state.selection = {
        source: 'gap', gapIndex: index, gapCause: g.cause, opId, phaseIds: new Set(g.phaseIds), kernelIds: null,
        title: `L${cur.layer.layer} 空白 #${g.order} · ${g.causeLabel} (${fmtMs(g.span)})`,
        subtitle: `${g.causeDetail} · ${fmtMs3(g.start)} – ${fmtMs3(g.end)}`,
      };
      refreshAll();
      if (callbacks.onSelectOperator) callbacks.onSelectOperator(opId, state.selection, `L${cur.layer.layer}`);
    }

    function buildGapAiPrompt(g) {
      if (!g || !cur) return '';
      const layerId = `L${cur.layer.layer}`;
      const share = cur.totalNs > 0 ? ((g.span / cur.totalNs) * 100).toFixed(1) + '%' : '—';
      return `分析 ${layerId}（${cur.layer.label}）泳道中的「${g.isLongest ? '最长空白' : `全层空白 #${g.order}`}」：` +
        `时长 ${fmtDuration(g.span)}（占全层 ${share}），时间区间 ${fmtMs3(g.start)}–${fmtMs3(g.end)}，位于阶段过渡「${g.transition}」。` +
        `请判断这段全核空白更可能是 Host 下发空洞、核间同步/Wait 硬等，还是前驱慢核拖尾导致，并给出排查与优化建议。`;
    }

    function buildSelectionAiPrompt() {
      const sel = state.selection;
      if (!sel || !cur) return '';
      const layerId = `L${cur.layer.layer}`;
      if (sel.source === 'gap' && sel.gapIndex != null) {
        const g = cur.gapEntries[sel.gapIndex];
        if (g) return buildGapAiPrompt(g);
      }
      if (sel.source === 'barrier' && sel.barrierIndex != null) {
        const b = cur.barriers?.[sel.barrierIndex];
        if (b) {
          return `分析 ${layerId} 泳道同步栅栏「${b.pattern} → ${b.succName}」：` +
            `前驱 ${b.predNames.join(' + ')}，慢核尾偏 +${fmtDuration(b.maxSkewNs)}，同步间隔 ${fmtDuration(b.gapNs)}。` +
            `请解释该同步栅栏的阻塞根因，定位慢核/关键路径并给出降低尾延迟的建议。`;
        }
      }
      if(sel.event){
        const [start,len,lane,,task,block,kid]=sel.event;
        return `分析 ${layerId} · K${kid} ${sel.title} · T${task} / Block ${block}，物理核 c${Math.floor(lane/4)} PE${lane%4}，起点 ${start} ns，持续 ${len} ns。请说明前驱和执行瓶颈。`;
      }
      return `分析 ${layerId}（${cur.layer.label}）泳道当前选中对象「${sel.title}」（${sel.subtitle}）的执行耗时、跨核负载均衡与潜在瓶颈，并给出优化建议。`;
    }

    function placeGapMenu() {
      if (gapDropEl.hidden) return;
      const pane = container.getBoundingClientRect();
      const anchor = gapWrapEl.getBoundingClientRect();
      const width = Math.min(340, pane.width - 24);
      const left = Math.max(pane.left + 12, Math.min(anchor.right - width, pane.right - 12 - width));
      gapDropEl.style.width = width + 'px';
      gapDropEl.style.right = (anchor.right - left - width) + 'px';
      gapDropEl.style.maxHeight = Math.min(400, pane.bottom - anchor.bottom - 22) + 'px';
    }

    function renderGapDropdown() {
      gapDropEl.hidden = !state.gapMenuOpen;
      gapBtn.setAttribute('aria-expanded', String(state.gapMenuOpen));
      gapBtn.classList.toggle('is-active', state.activeGapIndex >= 0);
      gapClearBtn.hidden = state.activeGapIndex < 0;
      if (!state.gapMenuOpen) return;
      placeGapMenu();
      const maxSpan = cur.longestGap[1] - cur.longestGap[0] || 1;
      const cc = cur.gapCauseCounts || { host: 0, sync: 0, skew: 0 };
      gapListEl.replaceChildren();
      const leg = document.createElement('div');
      leg.className = 'sw-gap-cause-legend';
      leg.innerHTML =
        `<span class="sw-cause-pill is-host"><i></i>Host 空洞 ${cc.host}</span>` +
        `<span class="sw-cause-pill is-sync"><i></i>同步 Wait ${cc.sync}</span>` +
        `<span class="sw-cause-pill is-skew"><i></i>慢核拖尾 ${cc.skew}</span>`;
      gapListEl.appendChild(leg);
      for (const g of cur.gapEntriesByDuration) {
        const row = document.createElement('div');
        row.className = 'sw-gap-row';
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = `sw-gap-option is-cause-${g.cause}`;
        btn.setAttribute('aria-selected', String(state.activeGapIndex === g.index));
        const pct = Math.max(8, (g.span / maxSpan) * 100).toFixed(1);
        btn.innerHTML = `<span class="sw-gap-idx">#${g.order}</span><span class="sw-gap-title">${g.transition} <em class="sw-gap-cause-tag is-${g.cause}">${g.causeShort}</em></span><span class="sw-gap-dur">${fmtMs(g.span)}</span><span class="sw-gap-sub">${(g.start / 1e6).toFixed(1)} – ${(g.end / 1e6).toFixed(1)} ms${g.isLongest ? ' · <em class="sw-gap-max">最长</em>' : ''}</span><span class="sw-gap-bar"><i style="width:${pct}%;background:${g.causeColor}"></i></span>`;
        btn.addEventListener('pointerenter', () => setHoveredGap(g.index));
        btn.addEventListener('pointerleave', () => setHoveredGap(-1));
        btn.addEventListener('click', () => selectGap(g.index));
        row.appendChild(btn);
        if (callbacks.onAskAi) {
          const aiBtn = document.createElement('button');
          aiBtn.type = 'button'; aiBtn.className = 'sw-gap-ai-mini';
          aiBtn.title = `AI 分析空白 #${g.order} (${fmtMs(g.span)}) 根因`;
          aiBtn.setAttribute('aria-label', aiBtn.title);
          aiBtn.addEventListener('click', ev => {
            ev.stopPropagation();
            selectGap(g.index);
            callbacks.onAskAi(buildGapAiPrompt(g));
          });
          row.appendChild(aiBtn);
        }
        gapListEl.appendChild(row);
      }
    }

    let comparison=null;
    function renderDiagStrip() {
      if (!diagStripEl) return;
      if (isL3Mode()) { diagStripEl.hidden = true; return; }
      const ser = cur.serializationStats;
      const skew = cur.peSkewStats;
      const diffData = comparison;
      const hasDiff = Boolean(diffData?.active && diffData?.hasDiff);
      const hasSer = Boolean(ser?.detected && ser.topTask);
      const hasSkew = Boolean(skew?.skewedCount > 0 && skew.worstCore);
      if (!hasSer && !hasSkew && !hasDiff) { diagStripEl.hidden = true; return; }
      diagStripEl.hidden = false;
      const parts = [];
      if (hasDiff) {
        const dp = diffData.estLatencyDeltaPct || 0;
        const cls = dp > 0.5 ? 'is-skew' : 'is-ok';
        parts.push(`<span class="sw-diag-item ${cls}"><i class="sw-diag-dot"></i>整网估算 Δ · ${diffData.badgeSummary}${Math.abs(dp) >= 0.5 ? `（耗时 ${dp > 0 ? '+' : ''}${dp.toFixed(1)}%）` : ''}</span>`);
      }
      if (hasSer) {
        const t = ser.topTask;
        const metricTxt = t.groupPeakMs > 0 ? `同步启动峰值 ${t.groupPeakMs.toFixed(1)} ms` : `${t.waveCount} 批错峰执行`;
        parts.push(`<span class="sw-diag-item is-warn"><i class="sw-diag-dot"></i>疑似串行化：<b>${String(t.name).replaceAll("&","&amp;").replaceAll("<","&lt;")}</b>（${metricTxt}）</span>`);
      }
      if (hasSkew) {
        const wc = skew.worstCore;
        parts.push(`<span class="sw-diag-item is-skew"><i class="sw-diag-dot"></i>4-PE 负载偏斜：<b>${skew.skewedCount}</b> 核（峰值 <b>${wc.coreId}</b> ${(wc.effectiveSkew * 100).toFixed(0)}%）</span>`);
      }
      diagStripEl.innerHTML = `
        <div class="sw-diag-left">${parts.join('<span class="sw-diag-sep">·</span>')}</div>
        <div class="sw-diag-actions">
          ${hasSer ? `<button type="button" class="sw-diag-btn" data-sw-act="jump-serial">定位串行任务</button>` : ''}
          ${hasSkew ? `<button type="button" class="sw-diag-btn" data-sw-act="jump-skew">定位偏斜核 ${skew.worstCore.coreId}</button>` : ''}
        </div>`;
      const btnSer = diagStripEl.querySelector('[data-sw-act="jump-serial"]');
      if (btnSer && ser.topTask) {
        btnSer.onclick = () => focusSerializationTask(ser.topTask);
      }
      const btnSkew = diagStripEl.querySelector('[data-sw-act="jump-skew"]');
      if (btnSkew && skew.worstCore) {
        btnSkew.onclick = () => focusCoreSkew(skew.worstCore.dev, skew.worstCore.localCore, skew.worstCore.worstTaskSkew?.maxPe ?? -1);
      }
    }

    function focusSerializationTask(taskInfo) {
      if (!taskInfo) return;
      if (taskInfo.source === 'l3_group' && getLevel3Report(cur.layer.layer)) {
        state.dev = taskInfo.dev ?? 0;
        state.core = -1;
        state.coreSubMode = 'l3_real';
        state.l3Dev = state.dev;
        state.l3DrawerOpen = true;
        state.l3Tab = 'block';
        focusL3Block(taskInfo.l3TaskId, taskInfo.l3BlockIdx ?? 0, undefined, { zoomToBlock: true, notifyOp: true });
        return;
      }
      state.dev = taskInfo.dev ?? 0;
      state.core = -1;
      if (taskInfo.kid) selectKernel(taskInfo.kid, { zoomToKernel: true });
      else refreshAll();
    }

    function focusCoreSkew(dev, core, focusPe = -1) {
      setHardwareLevel(dev, core, { notify: true, focusPe });
      const rec = cur.peSkewStats?.byCore?.get(`c${dev * 30 + core}`);
      if (rec?.worstTaskSkew && rec.worstTaskSkew.endNs > rec.worstTaskSkew.startNs) {
        const pad = Math.max((rec.worstTaskSkew.endNs - rec.worstTaskSkew.startNs) * 1.6, 5e6);
        focusTimeRange(rec.worstTaskSkew.startNs - pad, rec.worstTaskSkew.endNs + pad, 0);
        const opId = phaseToOpForLayer(null, cur.layer.layer, rec.worstTaskSkew.kid);
        state.selection = {
          source: 'pe_skew',
          opId,
          phaseIds: new Set(),
          kernelIds: new Set([rec.worstTaskSkew.kid]),
          title: `4-PE 负载偏斜 · ${rec.coreId} (${rec.worstTaskSkew.name})`,
          subtitle: `偏斜度 ${(rec.worstTaskSkew.ratio * 100).toFixed(1)}% · PE0–3 耗时 [${rec.worstTaskSkew.pesMs.map(v => v.toFixed(2)).join(' / ')}] ms`,
        };
        refreshAll();
      }
    }

    function renderPhaseRibbon() {
      const viewSpan = state.high - state.low, f = activeFilter();
      ribbonEl.replaceChildren();
      for (const g of cur.gapEntries) {
        if (g.end < state.low || g.start > state.high) continue;
        const lp = clamp(((g.start - state.low) / viewSpan) * 100, 0, 100);
        const rp = clamp(((g.end - state.low) / viewSpan) * 100, 0, 100);
        const slit = document.createElement('button');
        slit.type = 'button'; slit.className = `sw-ribbon-gap is-cause-${g.cause}`; slit.dataset.gapIndex = String(g.index);
        slit.style.left = lp.toFixed(3) + '%'; slit.style.width = Math.max(0.28, rp - lp).toFixed(3) + '%';
        if (state.hoveredGapIndex === g.index) slit.classList.add('is-hovered');
        if (state.activeGapIndex === g.index) slit.classList.add('is-selected');
        slit.addEventListener('pointerenter', ev => { ev.stopPropagation(); setHoveredGap(g.index, ev.clientX, ev.clientY); });
        slit.addEventListener('pointermove', ev => { if (state.hoveredGapIndex === g.index) showTip(buildGapTipHtml(g), ev.clientX, ev.clientY); });
        slit.addEventListener('pointerleave', () => setHoveredGap(-1));
        slit.addEventListener('click', ev => { ev.stopPropagation(); selectGap(g.index); });
        ribbonEl.appendChild(slit);
      }
      let prevRightPct = 0;
      for (const ps of cur.phaseStats) {
        if (ps.end < state.low || ps.start > state.high) continue;
        const rawLeft = clamp(((ps.start - state.low) / viewSpan) * 100, 0, 100);
        const rp = clamp(((ps.end - state.low) / viewSpan) * 100, 0, 100);
        const lp = Math.max(rawLeft, prevRightPct);
        const wp = rp - lp;
        if (wp < 0.4) continue;
        prevRightPct = rp;
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'sw-ribbon-seg';
        btn.style.left = lp.toFixed(3) + '%'; btn.style.width = `calc(${wp.toFixed(3)}% - 2px)`;
        if (state.selection?.phaseIds?.has(ps.id)) btn.classList.add('is-selected');
        else if (state.hover?.phaseIds?.has(ps.id)) btn.classList.add('is-hovered');
        else if (f?.phaseIds?.size) btn.classList.add('is-dimmed');
        if (wp > 14) btn.innerHTML = `<span>${ps.shortLabel}</span><small>${fmtMs(ps.span)}</small>`;
        else if (wp > 8.5) btn.innerHTML = `<span>${ps.shortLabel}</span>`;
        else if (wp > 4.2) btn.innerHTML = `<span>${ps.compactLabel || ps.shortLabel}</span>`;
        btn.addEventListener('click', () => selectPhase(ps.id, { zoomToPhase: true }));
        btn.addEventListener('pointerenter', ev => {
          state.hover = { source: 'phase', phaseIds: new Set([ps.id]), kernelIds: null };
          showTip(`<strong>L${cur.layer.layer} · ${phaseHeading(ps)}</strong>时间窗：${fmtMs(ps.start)} – ${fmtMs(ps.end)}\n跨度：${fmtMs(ps.span)} (${fmtPct(ps.share)}) · ${ps.kernelList.length} Kernels<span class="tip-link">点击聚焦并联动左侧算子</span>`, ev.clientX, ev.clientY);
          renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
        });
        btn.addEventListener('pointerleave', () => { state.hover = null; hideTip(); renderPhaseRibbon(); renderSequenceRail(); renderSwimlane(); });
        ribbonEl.appendChild(btn);
      }
    }

    function renderSequenceRail() {
      seqTrackEl.replaceChildren();
      if (isL3Mode()) {
        const l3 = getLevel3Rank(cur.layer.layer, state.dev);
        if (!l3) return;
        const isReal = state.coreSubMode === 'l3_real';
        const [eLo, eHi] = isReal ? l3.extent : [0, l3.maxTick];
        const total = Math.max(1, eHi - eLo);
        for (const t of l3.rank.tasks) {
          const lo = isReal ? t.a : t.lo;
          const hi = isReal ? t.z : (t.hi + 1);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'sw-seq-seg';
          btn.style.left = (clamp((lo - eLo) / total, 0, 1) * 100).toFixed(3) + '%';
          btn.style.width = `max(4px, calc(${(clamp((hi - lo) / total, 0, 1) * 100).toFixed(3)}% - 2px))`;
          if (String(t.id) === String(state.l3TaskId)) btn.setAttribute('aria-current', 'step');
          btn.title = `${l3TaskLabel(t)} ${t.info?.name || ''} · ${isReal ? `${fmtMs3(t.a)} – ${fmtMs3(t.z)}` : `t${t.lo}–t${t.hi}`}`;
          btn.addEventListener('click', ev => {
            ev.stopPropagation();
            state.l3Tab = 'block';
            focusL3Block(t.id, 0, undefined, { zoomToBlock: isReal, notifyOp: true });
          });
          seqTrackEl.appendChild(btn);
        }
        const win = document.createElement('div');
        win.className = 'sw-seq-win';
        if (isReal) {
          const leftFrac = clamp((state.l3Low - eLo) / total, 0, 1);
          const widthFrac = clamp((state.l3High - state.l3Low) / total, 0, 1);
          win.style.left = (leftFrac * 100).toFixed(3) + '%';
          win.style.width = Math.max(1.2, widthFrac * 100).toFixed(3) + '%';
          const zv = total / Math.max(1, state.l3High - state.l3Low);
          zoomReadout.textContent = zv >= 10 ? Math.round(zv) + '×' : zv.toFixed(1) + '×';
        } else {
          win.style.left = '0%';
          win.style.width = '100%';
          zoomReadout.textContent = 'PLAN';
        }
        seqTrackEl.appendChild(win);
        return;
      }
      for (const ps of cur.phaseStats) {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'sw-seq-seg';
        btn.style.left = ((ps.start / cur.totalNs) * 100).toFixed(3) + '%';
        btn.style.width = `max(4px, calc(${((ps.span / cur.totalNs) * 100).toFixed(3)}% - 2px))`;
        if (state.selection?.phaseIds?.has(ps.id)) btn.setAttribute('aria-current', 'step');
        if (state.hover?.phaseIds?.has(ps.id)) btn.classList.add('is-hovered');
        btn.title = `${ps.shortLabel} · ${fmtMs(ps.span)} (${fmtPct(ps.share)})`;
        btn.addEventListener('click', () => selectPhase(ps.id, { zoomToPhase: true }));
        seqTrackEl.appendChild(btn);
      }
      for (const g of cur.gapEntries) {
        const m = document.createElement('button');
        m.type = 'button'; m.className = `sw-seq-gap is-cause-${g.cause}`; m.dataset.gapIndex = String(g.index);
        m.style.left = ((g.start / cur.totalNs) * 100).toFixed(3) + '%';
        if (state.hoveredGapIndex === g.index) m.classList.add('is-hovered');
        if (state.activeGapIndex === g.index) m.classList.add('is-selected');
        m.addEventListener('pointerenter', ev => { ev.stopPropagation(); setHoveredGap(g.index, ev.clientX, ev.clientY); });
        m.addEventListener('pointerleave', () => setHoveredGap(-1));
        m.addEventListener('click', ev => { ev.stopPropagation(); selectGap(g.index); });
        seqTrackEl.appendChild(m);
      }
      const win = document.createElement('div');
      win.className = 'sw-seq-win';
      win.style.left = ((state.low / cur.totalNs) * 100).toFixed(3) + '%';
      win.style.width = Math.max(1.2, ((state.high - state.low) / cur.totalNs) * 100).toFixed(3) + '%';
      seqTrackEl.appendChild(win);
      const zv = cur.totalNs / Math.max(1, state.high - state.low);
      zoomReadout.textContent = zv >= 10 ? Math.round(zv) + '×' : zv.toFixed(1) + '×';
    }

    function renderHardwareControls() {
      const floor = currentFloor();
      devPillEl.classList.toggle('is-active', floor === 0 || floor === 1);
      corePillEl.classList.toggle('is-active', floor === 2);
      container.querySelectorAll('[data-mini-dev]').forEach(el => {
        const d = Number(el.dataset.miniDev);
        el.classList.toggle('is-lit', state.dev === d);
        el.classList.toggle('is-dim', state.dev >= 0 && state.dev !== d);
      });
      miniCoresSvg.querySelectorAll('[data-mini-core]').forEach(el => {
        const c = Number(el.dataset.miniCore);
        el.classList.toggle('is-lit', state.core === c);
        el.classList.toggle('is-dim', state.core >= 0 && state.core !== c);
      });

      devSelectEl.value = String(state.dev);
      corePillEl.hidden = state.dev < 0;
      if (state.dev >= 0) {
        if (!coreSelectEl.options.length) {
          const allOpt = document.createElement('option');
          allOpt.value = '-1';
          allOpt.textContent = '全部 30 Core';
          coreSelectEl.appendChild(allOpt);
          for (let c = 0; c < 30; c++) {
            const opt = document.createElement('option');
            opt.value = String(c);
            opt.textContent = `C${pad2(c)} · 4 PE`;
            coreSelectEl.appendChild(opt);
          }
        }
        coreSelectEl.value = String(state.core);
      }
    }

    let swimGeom = { W: 0, H: 0, L: 44, R: 0, Y: 24, B: 0, scale: 1, rows: [], hitTargets: [], floor: 0 };
    let swimHoverPt = null, swimHoverEvent = null, swimHoverTarget = null, swimDrag = null;
    const timeToX = t => swimGeom.L + (t - state.low) * swimGeom.scale;
    const xToTime = x => Math.round(state.low + (x - swimGeom.L) / swimGeom.scale);
    const prettyStep = target => {
      const base = 10 ** Math.floor(Math.log10(Math.max(1, target)));
      return base * ([1, 2, 2.5, 5, 10].find(v => v * base >= target) || 10);
    };

    function drawDeviceBadge(ctx, cx, cy, devIndex, isHovered, compact) {
      const light=document.documentElement.dataset.theme==="light";
      ctx.save();
      const r = compact ? 8.5 : 10, s = compact ? 0.78 : 0.9;
      ctx.fillStyle = isHovered ? (light ? '#d0d6df' : '#333338') : (light ? '#e0e3e8' : '#212124');
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      if (isHovered) { ctx.strokeStyle = 'rgba(242,242,242,0.45)'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.strokeStyle = isHovered ? (light ? '#13151a' : '#f2f2f2') : (light ? '#434b58' : '#9c9ca4'); ctx.lineWidth = 1.1;
      ctx.strokeRect(cx - 4 * s, cy - 4 * s, 8 * s, 8 * s);
      ctx.fillStyle = isHovered ? (light ? '#111111' : '#ffffff') : (light ? '#23262b' : '#e2e2e6');
      ctx.font = `500 ${compact ? 11 : 12}px "Inter", "PingFang SC", sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(`Device ${devIndex} (R${devIndex})`, cx + r + 6, cy + 0.5);
      ctx.restore();
    }

    let l3HitBoxes = [];
    let l3Geom = null;

    function renderL3Chrome() {
      const floor = currentFloor();
      const l3 = floor === 1 ? getLevel3Rank(cur.layer.layer, state.dev) : null;
      const hasFloor1L3 = Boolean(l3);
      const activeL3 = isL3Mode();
      const isRealL3 = activeL3 && state.coreSubMode === 'l3_real';
      l3PeakWaitBtn.hidden = !(isRealL3 && l3?.rank?.findings?.wait?.length);
      l3PeakGroupBtn.hidden = !(isRealL3 && l3?.rank?.findings?.group?.length);
      syncBtn.hidden = activeL3;
      gapWrapEl.hidden = activeL3;
      ribbonWrapEl.hidden = activeL3;
      l3LegendEl.hidden = !activeL3;
      coreSubPillEl.hidden = !hasFloor1L3;
      if (hasFloor1L3) coreSubSelectEl.value = state.coreSubMode;
      const showDrawer = activeL3 && state.l3DrawerOpen;
      l3DrawerEl.hidden = !showDrawer;
      workspaceEl.classList.toggle('has-l3-drawer', showDrawer);

      if (activeL3 && l3) {
        const isPlan = state.coreSubMode === 'l3_plan';
        const ticks = l3.maxTick;
        const leftHtml = `
          <span><i style="background:#eceef2"></i>选中 Task</span>
          <span><i style="background:#4d8ce8"></i>关联 Task</span>
          <span><i class="is-line" style="background:#fb923c"></i>核复用</span>
          <span><i class="is-underline" style="background:#2dd4bf"></i>数据来源</span>
          ${!isPlan && l3.rank.level >= 3 ? `
            <span><i class="is-band" style="background:#b794f4"></i>等前驱</span>
            <span><i class="is-band" style="background:#e8b954"></i>等同步启动</span>
            <span><i class="is-dot" style="background:#fd5644"></i>未就绪核</span>` : ''}
          ${isPlan ? `<span>单核最大负载 <b>${l3.rank.load}</b> 块 · 共 <b>${ticks}</b> tick</span>` : ''}`;
        l3LegendEl.innerHTML = `
          <div class="sw-l3-legend-items">${leftHtml}</div>
          <div class="sw-l3-dev-pills">
            <button type="button" data-l3drawer-toggle="1" aria-pressed="${state.l3DrawerOpen}" title="展开/收起 Level 3 诊断抽屉">${state.l3DrawerOpen ? '诊断 ▸' : '◂ 诊断'}</button>
          </div>`;
        const tgl = l3LegendEl.querySelector('[data-l3drawer-toggle]');
        if (tgl) {
          tgl.onclick = () => {
            state.l3DrawerOpen = !state.l3DrawerOpen;
            renderL3Chrome();
            requestAnimationFrame(() => renderSwimlane());
          };
        }
      }
    }

    function renderL3Drawer() {
      if (!isL3Mode() || !state.l3DrawerOpen) return;
      const sel = ensureL3Selection(false);
      if (!sel) return;
      const { l3, task: t, block: blk } = sel;
      const r = l3.rank;
      const isReal = state.coreSubMode === 'l3_real';
      const ins = l3Incoming(l3, t.id);
      const outs = l3Outgoing(l3, t.id);
      const tagHtml = (cls, txt) => `<span class="sw-l3-tag ui-tag ${cls}">${escHtml(txt)}</span>`;
      const originTagsHtml = e => (e.origins || []).map(k => {
        const m = l3OriginMeta[k] || ['is-weak', k];
        const nmTxt = (k === 'core' && Array.isArray(l3.taskById.get(e.b)?.info?.call) && !e.call) ? '核复用新增' : m[1];
        return tagHtml(m[0], nmTxt);
      }).join('');

      let bodyHtml = '';
      if (state.l3Tab === 'block') {
        const taskOpts = r.tasks.map(tk =>
          `<option value="${escHtml(tk.id)}" ${tk === t ? 'selected' : ''}>${escHtml(l3TaskLabel(tk))} ${escHtml(tk.info?.name || '')}</option>`
        ).join('');
        const blockOpts = (t.blocks || []).map(q =>
          `<option value="${q.b}" ${q === blk ? 'selected' : ''}>B${q.b} · C${q.c}</option>`
        ).join('');
        const roleTxt = blk ? t.info?.roles?.[r.device]?.[blk.c] : null;
        const srcLink = /^https?:\/\//.test(t.info?.source || '')
          ? ` <a href="${escHtml(t.info.source)}" target="_blank" rel="noopener">源码 ↗</a>` : '';
        const usedCores = new Set((t.blocks || []).map(q => q.c));
        const usedRangesTxt = l3RangesText([...usedCores]);
        bodyHtml += `
          <div>
            <div class="sw-l3-title-row">
              <select class="sw-l3-title-select" data-l3task-sel="1" aria-label="切换算子 Task" title="点击切换当前设备的其他 Task">${taskOpts}</select>
              <select class="sw-l3-block-select" data-l3block-sel="1" aria-label="切换 Block" title="点击切换当前 Task 内的 Block (B# · C#)">${blockOpts}</select>
            </div>
            <p class="sw-l3-sub" style="margin-top:4px;">${escHtml(t.info?.summary || '')}${srcLink}</p>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:5px;">
              ${tagHtml('is-weak', `${t.blocks.length} Blocks`)}
              ${tagHtml(t.sync ? 'is-call' : 'is-weak', t.sync ? '同步启动' : '非同步启动')}
              <span class="sw-l3-tag ui-tag is-weak" title="物理核分布：${escHtml(usedRangesTxt)}">占 ${usedCores.size}/${r.cores} 核</span>
            </div>
          </div>`;

        if (blk) {
          if (roleTxt) {
            const mCounts = /去重来源核数[：:]\s*本核\s*(\d+)[，,]\s*同设备其他核\s*(\d+)[，,]\s*跨设备\s*(\d+)/.exec(roleTxt);
            const mShards = /分片来源(?:（[^）]*）)?\s*(.+)$/.exec(roleTxt);
            if (mCounts) {
              const nLocal = Number(mCounts[1]), nSame = Number(mCounts[2]), nCross = Number(mCounts[3]);
              const nTot = Math.max(1, nLocal + nSame + nCross);
              const prefix = roleTxt.slice(0, mCounts.index).replace(/[·\s]+$/, '');
              const shardChips = mShards
                ? mShards[1].split(/[，,、]/).map(s => s.trim()).filter(Boolean).map(s => `<span class="sw-l3-shard-chip">${escHtml(s)}</span>`).join('')
                : '';
              bodyHtml += `<div class="sw-l3-card is-role">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong>D${r.device} / C${blk.c} / B${blk.b} 核角色</strong>
                  <span style="font:10px/1 var(--font-mono);opacity:0.85;">来源 ${nLocal + nSame + nCross} 核</span>
                </div>
                ${prefix ? `<div style="font-size:11px;margin-top:3px;color:#d1fae5;">${escHtml(prefix)}</div>` : ''}
                <div class="sw-l3-role-bar" title="本核 ${nLocal} / 同设备他核 ${nSame} / 跨设备 ${nCross}">
                  ${nLocal ? `<i style="width:${(nLocal / nTot * 100).toFixed(1)}%;background:#2dd4bf"></i>` : ''}
                  ${nSame ? `<i style="width:${(nSame / nTot * 100).toFixed(1)}%;background:#4d8ce8"></i>` : ''}
                  ${nCross ? `<i style="width:${(nCross / nTot * 100).toFixed(1)}%;background:#b794f4"></i>` : ''}
                </div>
                <div class="sw-l3-role-stats">
                  <span><i style="background:#2dd4bf"></i>本核 <b>${nLocal}</b></span>
                  <span><i style="background:#4d8ce8"></i>同设备 <b>${nSame}</b></span>
                  <span><i style="background:#b794f4"></i>跨设备 <b>${nCross}</b></span>
                </div>
                ${shardChips ? `<div class="sw-l3-shard-chips">${shardChips}</div>` : ''}
              </div>`;
            } else {
              bodyHtml += `<div class="sw-l3-card is-role"><strong>D${r.device} / C${blk.c} / B${blk.b} 核角色</strong><br>${escHtml(roleTxt)}</div>`;
            }
          }
          bodyHtml += `<div><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin:2px 0 5px;">
            <div class="sw-l3-sec-title" style="margin:0;">选中块 · C${blk.c} / B${blk.b} ${isReal ? '(ms)' : `(计划 t${blk.tick})`}</div>
            <button type="button" class="sw-l3-tag ui-action is-call" data-l3spatial="1" style="margin:0;cursor:pointer;" title="在芯片视图中定位此物理核">空间看此核 →</button>
          </div>`;
          if (isReal) {
            const peEntries = Object.entries(blk.pe || {}).map(([pe, ts]) => {
              const execNs = Math.max(0, ts[1] - ts[0]);
              const waitNs = blk.wait?.[pe] || 0;
              const groupNs = blk.group?.[pe] || 0;
              return { pe, start: ts[0], end: ts[1], execNs, waitNs, groupNs, totNs: waitNs + groupNs + execNs };
            });
            const sumWait = peEntries.reduce((s, p) => s + p.waitNs, 0);
            const sumGroup = peEntries.reduce((s, p) => s + p.groupNs, 0);
            const sumExec = peEntries.reduce((s, p) => s + p.execNs, 0);
            const sumAll = Math.max(1, sumWait + sumGroup + sumExec);
            const avgWaitPct = (sumWait / sumAll) * 100;
            const avgGroupPct = (sumGroup / sumAll) * 100;
            const avgExecPct = (sumExec / sumAll) * 100;
            const maxWait = Math.max(0, ...peEntries.map(p => p.waitNs));
            const maxGroup = Math.max(0, ...peEntries.map(p => p.groupNs));
            const maxExec = Math.max(0, ...peEntries.map(p => p.execNs));
            const minEnd = peEntries.length ? Math.min(...peEntries.map(p => p.end)) : 0;
            const maxEnd = peEntries.length ? Math.max(...peEntries.map(p => p.end)) : 0;
            const skewNs = Math.max(0, maxEnd - minEnd);

            const cellBar = (val, maxVal, cls) => {
              const pct = maxVal > 0 ? Math.max(val > 0 ? 8 : 0, (val / maxVal) * 100) : 0;
              const isPeak = maxVal > 0 && val === maxVal;
              return `<div class="sw-l3-pe-cell ${cls}${isPeak ? ' is-peak' : ''}">
                <span class="sw-l3-pe-val">${(val / 1e6).toFixed(3)}</span>
                <div class="sw-l3-pe-mini"><i style="width:${pct.toFixed(1)}%"></i></div>
              </div>`;
            };

            bodyHtml += `<div class="sw-l3-pe-card">
              <div class="sw-l3-pe-summary">
                <div class="sw-l3-pe-legend">
                  <span><i class="is-wait"></i>等前驱 <b>${avgWaitPct.toFixed(1)}%</b></span>
                  <span><i class="is-group"></i>等启动 <b>${avgGroupPct.toFixed(1)}%</b></span>
                  <span><i class="is-exec"></i>执行 <b>${avgExecPct.toFixed(1)}%</b></span>
                </div>
                <span class="sw-l3-pe-skew" title="4 个 PE 完成时刻最大差值">尾偏 Δ${(skewNs / 1e6).toFixed(3)} ms</span>
              </div>
              <div class="sw-l3-pe-macro" title="均值占比：等前驱 ${avgWaitPct.toFixed(1)}% · 等启动 ${avgGroupPct.toFixed(1)}% · 执行 ${avgExecPct.toFixed(1)}%">
                ${sumWait > 0 ? `<i class="is-wait" style="width:${Math.max(1.5, avgWaitPct).toFixed(2)}%"></i>` : ''}
                ${sumGroup > 0 ? `<i class="is-group" style="width:${Math.max(1.5, avgGroupPct).toFixed(2)}%"></i>` : ''}
                <i class="is-exec" style="width:${avgExecPct.toFixed(2)}%"></i>
              </div>
              <div class="sw-l3-pe-grid">
                <div class="sw-l3-pe-grid-head">
                  <span>PE</span><span>等前驱</span><span>等启动</span><span>执行</span><span style="text-align:right;">起止 (ms)</span>
                </div>
                ${peEntries.map(p => {
                  const isSlow = maxEnd > 0 && p.end === maxEnd && skewNs > 0;
                  return `<div class="sw-l3-pe-grid-row${isSlow ? ' is-slow' : ''}" title="PE${p.pe} · 开始 ${(p.start / 1e6).toFixed(3)} ms → 结束 ${(p.end / 1e6).toFixed(3)} ms">
                    <div class="sw-l3-pe-id">PE${p.pe}</div>
                    ${cellBar(p.waitNs, maxWait, 'is-wait')}
                    ${cellBar(p.groupNs, maxGroup, 'is-group')}
                    ${cellBar(p.execNs, maxExec, 'is-exec')}
                    <div class="sw-l3-pe-span"><span>${(p.start / 1e6).toFixed(3)}</span><span>→ ${(p.end / 1e6).toFixed(3)}</span></div>
                  </div>`;
                }).join('')}
              </div>
            </div>`;
          } else {
            bodyHtml += `<div class="sw-l3-card">逻辑排程 <b>t${blk.tick}</b> · PE ${Object.keys(blk.pe || {}).join('、')}</div>`;
          }
          bodyHtml += `</div>`;
        }

        // Scope divider: Task-level dependencies vs selected Block above
        bodyHtml += `<div class="sw-l3-scope-divider"><span>算子级依赖 · T${escHtml(t.id)}（全 ${usedCores.size} 核）</span></div>`;

        // Direct predecessors (clickable to highlight core reuse & miss cores)
        bodyHtml += `<div><div class="sw-l3-sec-title">直接前驱 · 原始 waits (${ins.length})</div>`;
        if (ins.length) {
          const succCoreCnt = Math.max(1, usedCores.size);
          bodyHtml += ins.map(e => {
            const idx = r.edges.indexOf(e);
            const active = e === state.l3Edge;
            const ten = l3TensorName(l3, e);
            const missN = Array.isArray(e.miss_cores) ? e.miss_cores.length : null;
            const missPct = missN != null ? Math.min(100, (missN / succCoreCnt) * 100) : 0;
            let selfBadge = '';
            if (blk) {
              const hitMiss = Array.isArray(e.miss_cores) && e.miss_cores.includes(blk.c);
              const hitReuse = Array.isArray(e.cores) && e.cores.includes(blk.c);
              if (missN != null) {
                selfBadge = hitMiss
                  ? `<span class="sw-l3-self-pill ui-tag is-miss" title="当前选中核 C${blk.c} 首次读取该前驱完成字时未就绪">C${blk.c} 未就绪</span>`
                  : `<span class="sw-l3-self-pill ui-tag is-ok" title="当前选中核 C${blk.c} 检查时该前驱已就绪">C${blk.c} 已就绪</span>`;
              } else if (hitReuse) {
                selfBadge = `<span class="sw-l3-self-pill ui-tag is-reuse" title="当前选中核 C${blk.c} 触发核复用依赖">C${blk.c} 复用</span>`;
              }
            }
            return `<button type="button" class="sw-l3-edge-btn ui-card ${active ? 'is-active' : ''}" data-l3edge="${idx}">
              <div class="sw-l3-edge-head">
                <strong>${escHtml(l3TaskLabel(l3.taskById.get(e.a)))} → ${escHtml(l3TaskLabel(t))}</strong>
                ${selfBadge}
              </div>
              <div>${originTagsHtml(e)}${ten ? tagHtml('is-data', `交接·${ten}`) : ''}</div>
              ${missN != null ? `<div class="sw-l3-miss-meter"><span>全算子未就绪 ${missN}/${succCoreCnt} 核</span><div class="sw-l3-miss-bar"><i style="width:${missPct.toFixed(1)}%"></i></div></div>` : ''}
            </button>`;
          }).join('');
        } else {
          bodyHtml += `<div class="sw-l3-sub">无本地 Task 前驱</div>`;
        }
        bodyHtml += `</div>`;

        // Selected edge 30-Core impact matrix + completion-word evidence
        if (state.l3Edge && isReal) {
          const e = state.l3Edge;
          const reuseSet = new Set(e.cores || []);
          const missSet = new Set(Array.isArray(e.miss_cores) ? e.miss_cores : []);
          const pubCore = e.pub ? e.pub[0] : -1;
          const pubTxt = e.pub ? `C${e.pub[0]}/B${e.pub[1] ?? '?'}/PE${e.pub[2]} @ ${(e.pub[3] / 1e6).toFixed(3)} ms` : '未采集';
          const missTxt = Array.isArray(e.miss_cores) ? l3RangesText(e.miss_cores) : '未知';
          const matrixCells = Array.from({ length: r.cores }, (_, c) => {
            const cls = [
              'sw-l3-cm-cell',
              missSet.has(c) ? 'is-miss' : '',
              reuseSet.has(c) ? 'is-reuse' : '',
              pubCore === c ? 'is-pub' : '',
              blk?.c === c ? 'is-cur' : ''
            ].filter(Boolean).join(' ');
            return `<span class="${cls}" title="C${c}${blk?.c === c ? ' · 当前选中核' : ''}${reuseSet.has(c) ? ' · 核复用' : ''}${missSet.has(c) ? ' · 曾未就绪' : ''}${pubCore === c ? ' · 达标发布核' : ''}">${c}</span>`;
          }).join('');
          bodyHtml += `<div class="sw-l3-card">
            <div class="sw-l3-sec-title">选中边 · T${e.a} → T${e.b} 核影响矩阵</div>
            <div class="sw-l3-cm-legend">
              <span><i style="background:#fb923c"></i>复用 ${reuseSet.size}</span>
              <span><i style="background:rgba(253,86,68,0.45)"></i>未就绪 ${missSet.size}</span>
              ${pubCore >= 0 ? `<span><i style="background:#eceef2"></i>达标 C${pubCore}</span>` : ''}
            </div>
            <div class="sw-l3-core-matrix">${matrixCells}</div>
            <div class="sw-l3-sub">复用触发：${escHtml(l3RangesText(e.cores))} · 未就绪：${escHtml(missTxt)}</div>
            <div class="sw-l3-sub">完成计数达标：${escHtml(pubTxt)}</div>
          </div>`;
        }

        // Data handoffs (source-annotated inputs)
        const handoffList = t.info?.inputs || [];
        if (handoffList.length) {
          bodyHtml += `<div><div class="sw-l3-sec-title">源码标注 · 数据交接 (${handoffList.length})</div>`;
          bodyHtml += handoffList.map(v => {
            const rm = l3ReadMeta[v.read_mode] || l3ReadMeta.unknown;
            return `<div class="sw-l3-card" style="margin-bottom:5px;">
              <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                <button type="button" class="sw-l3-tag ui-action is-call" data-l3jump="${escHtml(v.task)}">T${escHtml(v.task)}</button>
                <span style="color:#64748b;font-size:10px;">──▶</span>
                ${tagHtml('is-data', v.tensor)}
                ${tagHtml(rm[0], rm[1])}
              </div>
              <div class="sw-l3-sub">${escHtml(v.producer_action || '')}</div>
              <div class="sw-l3-sub">${escHtml(v.read_detail || '')}</div>
            </div>`;
          }).join('') + `</div>`;
        }

        // First-read completion word table for selected block (with mini completion bars)
        if (isReal && blk && ins.length && ins.every(e => e.miss_cores !== null)) {
          const headCols = ins.map(e => `<th>T${escHtml(e.a)}</th>`).join('');
          const peRows = Object.keys(blk.pe || {}).map(p => {
            const cells = ins.map(e => {
              const rec = e.first?.[blk.b + '/' + p];
              if (!rec) return '<td>—</td>';
              const ok = rec[1] === rec[2];
              const pct = rec[2] > 0 ? Math.min(100, (rec[1] / rec[2]) * 100) : 100;
              const col = ok ? '#2dd4bf' : '#fb923c';
              return `<td><div class="sw-l3-fr-pill" title="首读 ${(rec[0] / 1e6).toFixed(3)} ms · 完成 ${rec[1]}/${rec[2]}">
                <span style="color:${col}">${(rec[0] / 1e6).toFixed(1)} · ${rec[1]}/${rec[2]}</span>
                <div class="sw-l3-fr-bar"><i style="width:${pct.toFixed(0)}%;background:${col}"></i></div>
              </div></td>`;
            }).join('');
            return `<tr><td>PE${p}</td>${cells}</tr>`;
          }).join('');
          bodyHtml += `<details><summary>选中块首次读取完成字 (C${blk.c}/B${blk.b})</summary>
            <div style="overflow-x:auto;margin-top:6px;"><table class="sw-l3-table"><thead><tr><th>PE</th>${headCols}</tr></thead><tbody>${peRows}</tbody></table></div>
          </details>`;
        }

        if (outs.length) {
          bodyHtml += `<div><div class="sw-l3-sec-title">直接后继 (${outs.length})</div><div>` +
            outs.map(e => `<button type="button" class="sw-l3-tag ui-action is-weak" data-l3jump="${escHtml(e.b)}">T${escHtml(e.b)} ${escHtml(l3.taskById.get(e.b)?.info?.name || '')}</button>`).join('') +
            `</div></div>`;
        }
      } else {
        // Full-layer Level 3 Audit Tab
        const f = r.findings || {};
        const wt = f.wait?.length ? l3.taskById.get(String(f.wait[0])) : null;
        const gt = f.group?.length ? l3.taskById.get(String(f.group[0])) : null;
        const lt = f.longest != null ? l3.taskById.get(String(f.longest)) : null;
        bodyHtml += `
          <div class="sw-l3-kpi-grid">
            <button type="button" class="sw-l3-kpi ui-card is-wait" data-l3peak="wait">
              <span>最长等前驱 (PE)</span>
              <strong>${wt?.wait_peak ? (wt.wait_peak.ns / 1e6).toFixed(3) + ' ms' : '无'}</strong>
              <small>${wt?.wait_peak ? `T${wt.id} · C${wt.wait_peak.core}/B${wt.wait_peak.block}/PE${wt.wait_peak.pe}` : '—'}</small>
            </button>
            <button type="button" class="sw-l3-kpi ui-card is-group" data-l3peak="group">
              <span>最长等启动 (PE)</span>
              <strong>${gt?.group_peak ? (gt.group_peak.ns / 1e6).toFixed(3) + ' ms' : '无'}</strong>
              <small>${gt?.group_peak ? `T${gt.id} · C${gt.group_peak.core}/B${gt.group_peak.block}/PE${gt.group_peak.pe}` : '—'}</small>
            </button>
          </div>
          ${lt ? `<div class="sw-l3-card"><strong>最长 Kernel 跨度：</strong>${((lt.z - lt.a) / 1e6).toFixed(3)} ms · <button type="button" class="sw-l3-tag ui-action is-call" data-l3jump="${escHtml(lt.id)}">${escHtml(l3TaskLabel(lt))} ${escHtml(lt.info?.name || '')}</button></div>` : ''}
          <div>
            <div class="sw-l3-sec-title">各 Task 等待峰值排名（点击定位）</div>
            <table class="sw-l3-table">
              <thead><tr><th>Task</th><th>等前驱</th><th>等启动</th></tr></thead>
              <tbody>
                ${r.tasks.slice().sort((a, b) => (b.wait_peak?.ns || 0) - (a.wait_peak?.ns || 0)).map(tk => `
                  <tr>
                    <td><button type="button" class="sw-l3-tag ui-action is-weak" data-l3jump="${escHtml(tk.id)}" data-l3blk="${tk.wait_peak?.block ?? 0}">T${escHtml(tk.id)} ${escHtml((tk.info?.name || '').slice(0, 8))}</button></td>
                    <td class="is-wait">${tk.wait_peak ? (tk.wait_peak.ns / 1e6).toFixed(2) : '—'}</td>
                    <td class="is-group">${tk.group_peak ? (tk.group_peak.ns / 1e6).toFixed(2) : '—'}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="sw-l3-card">
            <div class="sw-l3-sec-title">依赖与校验摘要</div>
            <div class="sw-l3-sub">D${r.device} · ${r.tasks.length} Tasks · ${r.edges.length} 条 Runtime waits · Level ${r.level}</div>
            <div class="sw-l3-sub">其中 ${r.edges.filter(e => !e.kept).length} 条可传递约简 · 校验 ${l3.report.checks || 0} 项通过</div>
          </div>`;
      }

      if (callbacks.onAskAi) {
        const l3Prompt = state.l3Tab === 'block' && blk
          ? `分析 L${cur.layer.layer} D${r.device} C${blk.c} / B${blk.b}（${l3TaskLabel(t)} ${t.info?.name || ''}）的 L3 执行拆解（${isReal ? fmtMs3(blk.a)+" – "+fmtMs3(blk.z) : "计划 tick "+blk.tick}）：${ins.length} 条前驱依赖、${outs.length} 条后继依赖，请诊断等前驱/等同步启动占比偏高的根因并给出优化建议。`
          : `分析 L${cur.layer.layer} D${r.device} 的 Level 3 全层等待峰值与 ${r.edges.filter(e => !e.kept).length} 条可传递约简依赖，找出主要阻塞 Task 与优化建议。`;
        bodyHtml += `<button type="button" class="sw-l3-ai-btn" data-l3ai="1" data-l3prompt="${escHtml(l3Prompt)}">${state.l3Tab === 'block' ? 'AI 分析当前块等待与依赖' : 'AI 诊断全层等待峰值'}</button>`;
      }

      l3DrawerEl.innerHTML = `
        <div class="sw-l3-resizer" data-l3resizer="1" title="左右拖动调整诊断面板宽度"></div>
        <div class="sw-l3-drawer-head">
          <div class="sw-l3-tabs ui-switch" role="group">
            <button type="button" data-l3tab="block" aria-pressed="${state.l3Tab === 'block'}">块与依赖</button>
            <button type="button" data-l3tab="audit" aria-pressed="${state.l3Tab === 'audit'}">全层诊断</button>
          </div>
          <button type="button" data-l3close="1" title="收起诊断抽屉" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
        <div class="sw-l3-drawer-body">${bodyHtml}</div>`;

      const resizer = l3DrawerEl.querySelector('[data-l3resizer]');
      if (resizer) {
        resizer.onpointerdown = ev => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          resizer.setPointerCapture(ev.pointerId);
          resizer.classList.add('is-dragging');
          const startX = ev.clientX;
          const startW = l3DrawerEl.getBoundingClientRect().width;
          const maxW = Math.max(360, Math.min(680, workspaceEl.getBoundingClientRect().width - 260));
          const onMove = mv => {
            const nextW = clamp(Math.round(startW + (startX - mv.clientX)), 260, maxW);
            workspaceEl.style.setProperty('--l3-drawer-w', nextW + 'px');
          };
          const onUp = () => {
            resizer.classList.remove('is-dragging');
            resizer.removeEventListener('pointermove', onMove);
            resizer.removeEventListener('pointerup', onUp);
            resizer.removeEventListener('pointercancel', onUp);
          };
          resizer.addEventListener('pointermove', onMove);
          resizer.addEventListener('pointerup', onUp);
          resizer.addEventListener('pointercancel', onUp);
        };
      }
      const taskSel = l3DrawerEl.querySelector('[data-l3task-sel]');
      if (taskSel) {
        taskSel.onchange = () => {
          focusL3Block(taskSel.value, 0, undefined, { zoomToBlock: false, notifyOp: true });
        };
      }
      const blockSel = l3DrawerEl.querySelector('[data-l3block-sel]');
      if (blockSel) {
        blockSel.onchange = () => {
          focusL3Block(t.id, Number(blockSel.value), state.l3Edge, { zoomToBlock: false, notifyOp: false });
        };
      }
      const spatialBtn = l3DrawerEl.querySelector('[data-l3spatial]');
      if (spatialBtn && blk) {
        spatialBtn.onclick = () => callbacks.onJumpSpatial && callbacks.onJumpSpatial({ dev: r.device, core: blk.c });
      }
      const l3AiBtn = l3DrawerEl.querySelector('[data-l3ai]');
      if (l3AiBtn && callbacks.onAskAi) {
        l3AiBtn.onclick = () => callbacks.onAskAi(l3AiBtn.dataset.l3prompt);
      }
      l3DrawerEl.querySelectorAll('[data-l3tab]').forEach(b => {
        b.onclick = () => { state.l3Tab = b.dataset.l3tab; renderL3Drawer(); };
      });
      const closeBtn = l3DrawerEl.querySelector('[data-l3close]');
      if (closeBtn) closeBtn.onclick = () => { state.l3DrawerOpen = false; renderL3Chrome(); requestAnimationFrame(() => renderSwimlane()); };
      l3DrawerEl.querySelectorAll('[data-l3edge]').forEach(b => {
        b.onclick = () => {
          state.l3Edge = r.edges[Number(b.dataset.l3edge)] || null;
          refreshAll();
        };
      });
      l3DrawerEl.querySelectorAll('[data-l3jump]').forEach(b => {
        b.onclick = () => {
          state.l3Tab = 'block';
          focusL3Block(b.dataset.l3jump, Number(b.dataset.l3blk || 0), undefined, { zoomToBlock: true, notifyOp: true });
        };
      });
      l3DrawerEl.querySelectorAll('[data-l3peak]').forEach(b => {
        b.onclick = () => focusL3Peak(b.dataset.l3peak);
      });
    }

    function renderLevel3Swimlane(W, H) {
      const light = document.documentElement.dataset.theme === "light";
      const sel = ensureL3Selection(false);
      if (!sel) return;
      const { l3, task: curTask, block: curBlock } = sel;
      const r = l3.rank;
      const isReal = state.coreSubMode === 'l3_real';
      const L = 44, R = W - 8, headerH = 26, Y = 24 + headerH, B = H - 6;
      const minV = isReal ? state.l3Low : 0;
      const maxV = isReal ? state.l3High : l3.maxTick;
      const spanV = Math.max(1, maxV - minV);
      const scale = (R - L) / spanV;
      const toX = v => L + (clamp(v, minV, maxV) - minV) * scale;
      const toRawX = v => L + (v - minV) * scale;

      // Strict uniform 1-row-per-Core layout: every Core has equal height and all tasks on the same Core align horizontally
      const pitch = (B - Y) / Math.max(1, r.cores);
      const rowY = q => Y + q.c * pitch;

      const hitTargets = [];
      swimGeom = { W, H, L, R, Y, B, scale, rows: [], hitTargets, floor: 1 };
      l3Geom = { L, R, Y, B, minV, maxV, scale, isReal, extent: l3.extent };
      l3HitBoxes = [];

      baseCtx.fillStyle = (light ? '#f6f6f6' : '#111111');
      baseCtx.fillRect(0, 0, W, H);

      // Native Floor-1 Device header bar with "↑ 返回全机" button
      const bandTop = 24;
      const isUpHover = swimHoverTarget?.type === 'up';
      drawDeviceBadge(baseCtx, L + 10, bandTop + headerH / 2, r.device, isUpHover, false);
      baseCtx.fillStyle = (light ? '#50545c' : '#8e8e96'); baseCtx.font = '500 10.5px "JetBrains Mono", Consolas, monospace';
      baseCtx.textAlign = 'left'; baseCtx.textBaseline = 'middle';
      baseCtx.fillText(`· 30 Core · ${isReal ? 'Level 3 实测等待拆解' : `计划排程 (${l3.maxTick} tick)`}`, L + 124, bandTop + headerH / 2 + 0.5);
      const backW = 84, backH = 20, backX = R - backW, backY = bandTop + (headerH - backH) / 2;
      baseCtx.fillStyle = isUpHover ? (light ? '#d0d6df' : '#2c2c32') : (light ? '#eceef1' : '#1b1b1e'); baseCtx.strokeStyle = isUpHover ? '#6a6a72' : (light ? '#d0d6df' : '#303036'); baseCtx.lineWidth = 1;
      baseCtx.beginPath(); baseCtx.roundRect(backX, backY, backW, backH, 10); baseCtx.fill(); baseCtx.stroke();
      baseCtx.fillStyle = isUpHover ? (light ? '#111111' : '#ffffff') : (light ? '#3d414a' : '#c8c8ce'); baseCtx.font = '500 10.5px "Inter", "PingFang SC", sans-serif';
      baseCtx.textAlign = 'center'; baseCtx.fillText('↑ 返回全机', backX + backW / 2, bandTop + headerH / 2 + 0.5);
      hitTargets.push({ type: 'up', dev: r.device, x: backX, y: backY, w: backW, h: backH });
      baseCtx.fillStyle = (light ? '#d8dce2' : '#26262a'); baseCtx.fillRect(L, Y - 1, R - L, 1);

      // Time / tick grid & ruler
      baseCtx.textBaseline = 'middle';
      baseCtx.font = '10px "JetBrains Mono", Consolas, monospace';
      if (isReal) {
        const tick = prettyStep(spanV / Math.max(1, Math.floor((R - L) / 96)));
        const unit = tick >= 1e9 ? 1e9 : tick >= 1e6 ? 1e6 : tick >= 1e3 ? 1e3 : 1;
        const unitTag = { 1: 'ns', 1000: 'µs', 1e6: 'ms', 1e9: 's' }[unit];
        const places = Math.max(0, Math.ceil(-Math.log10(tick / unit))) + ((tick / unit) % 1 !== 0 ? 1 : 0);
        baseCtx.textAlign = 'right'; baseCtx.fillStyle = (light ? '#555960' : '#767676');
        baseCtx.fillText(unitTag, L - 8, 11);
        for (let j = Math.ceil(minV / tick); j * tick <= maxV; j++) {
          const x = toRawX(tick * j);
          if (x < L || x > R) continue;
          baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255, 255, 255, 0.045)'); baseCtx.fillRect(Math.round(x), Y, 1, B - Y);
          baseCtx.fillStyle = (light ? '#555960' : '#7e7e7e'); baseCtx.textAlign = 'center';
          baseCtx.fillText((tick * j / unit).toFixed(places), clamp(x, L + 16, R - 18), 12);
        }
      } else {
        baseCtx.textAlign = 'right'; baseCtx.fillStyle = (light ? '#555960' : '#767676');
        baseCtx.fillText('tick', L - 8, 11);
        for (let tk = 0; tk <= maxV; tk++) {
          const x = toRawX(tk);
          baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255, 255, 255, 0.05)'); baseCtx.fillRect(Math.round(x), Y, 1, B - Y);
          if (tk < maxV) {
            baseCtx.fillStyle = (light ? '#555960' : '#8b8b95'); baseCtx.textAlign = 'center';
            baseCtx.fillText('t' + tk, x + scale * 0.5, 12);
          }
        }
      }

      // Core backgrounds, labels & miss-core dots
      const edge = state.l3Edge;
      const reuseCores = new Set(edge?.cores || []);
      const missCores = new Set(Array.isArray(edge?.miss_cores) ? edge.miss_cores : []);
      const dataSrcTasks = new Set((curTask?.info?.inputs || []).map(v => String(v.task)));

      for (let c = 0; c < r.cores; c++) {
        const cy = Y + c * pitch;
        const ch = pitch;
        const isHit = reuseCores.has(c);
        const isCoreHover = swimHoverTarget?.type === 'core' && swimHoverTarget.core === c;
        hitTargets.push({ type: 'core', dev: r.device, core: c, x: 0, y: cy, w: L - 2, h: ch });
        if (isCoreHover) { baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255, 255, 255, 0.06)'); baseCtx.fillRect(0, cy, R, ch); }
        else if (isHit) { baseCtx.fillStyle = 'rgba(249, 115, 22, 0.13)'; baseCtx.fillRect(L, cy, R - L, ch); }
        else if (c % 2 === 1) { baseCtx.fillStyle = (light ? '#eaecf0' : '#16161a'); baseCtx.fillRect(L, cy, R - L, ch); }
        baseCtx.textAlign = 'right'; baseCtx.textBaseline = 'middle';
        baseCtx.font = (isCoreHover || isHit ? '600 ' : '400 ') + '10px "JetBrains Mono", monospace';
        baseCtx.fillStyle = isCoreHover ? (light ? '#111111' : '#ffffff') : (isHit ? '#fb923c' : (light ? '#50545c' : '#7a7a84'));
        baseCtx.fillText('C' + pad2(c), L - 12, cy + ch / 2);
        if (isReal && missCores.has(c)) {
          baseCtx.fillStyle = '#fd5644';
          baseCtx.beginPath(); baseCtx.arc(L - 5.5, cy + ch / 2, 2.8, 0, Math.PI * 2); baseCtx.fill();
        }
      }

      // Draw blocks + Level 3 wait/group bands
      const hasBands = isReal && r.level >= 3 && pitch >= 12;
      const barH = hasBands ? Math.max(4, pitch * 0.48) : Math.max(4, pitch * 0.72);
      const bandH = hasBands ? Math.max(2, pitch * 0.18) : 0;

      for (const t of r.tasks) {
        const isHot = t === curTask;
        const isPeer = edge && (t.id === edge.a || t.id === edge.b);
        const isDataSrc = dataSrcTasks.has(String(t.id));
        const fillCol = isHot ? '#eceef2' : (isPeer ? '#4d8ce8' : '#3d4552');
        const kLbl = (t.k || []).map(n => 'K' + n).join('+');

        for (const q of t.blocks) {
          const y0 = rowY(q);
          const barY = y0 + (hasBands ? pitch * 0.08 : (pitch - barH) / 2);

          // Level 3 violet (wait) & sand-gold (group) bands below kernel bar
          if (hasBands) {
            for (const [key, col, yOff] of [['wait', '#b794f4', barY + barH + 1], ['group', '#e8b954', barY + barH + bandH + 2]]) {
              for (const [a, b] of q[key + 'Ranges'] || []) {
                if (b < minV || a > maxV) continue;
                const lx = toX(a), rx = toX(b), bw = Math.max(1.5, rx - lx);
                baseCtx.fillStyle = col;
                baseCtx.globalAlpha = q === curBlock ? 0.98 : 0.84;
                baseCtx.fillRect(lx, yOff, bw, bandH);
                l3HitBoxes.push({ kind: key, t, q, a, b, x: lx, y: yOff, w: bw, h: Math.max(4, bandH) });
              }
            }
            baseCtx.globalAlpha = 1;
          }

          // Kernel bar
          const bLo = isReal ? q.a : q.tick;
          const bHi = isReal ? q.z : q.tick + 1;
          if (bHi < minV || bLo > maxV) continue;
          const x = toX(bLo);
          const x2 = toX(bHi) - (isReal ? 0 : 2);
          const w = Math.max(1.5, x2 - x);
          baseCtx.fillStyle = fillCol;
          baseCtx.globalAlpha = isHot || isPeer ? 0.96 : 0.78;
          baseCtx.beginPath();
          baseCtx.roundRect(x, barY, w, barH, Math.min(2.5, barH / 2));
          baseCtx.fill();
          baseCtx.globalAlpha = 1;

          if (q === curBlock) {
            baseCtx.strokeStyle = isHot ? '#6cb0ff' : (light ? '#111111' : '#ffffff');
            baseCtx.lineWidth = 1.8;
            baseCtx.strokeRect(x - 0.5, barY - 0.5, w + 1, barH + 1);
          }
          if (isDataSrc) {
            baseCtx.fillStyle = '#2dd4bf';
            baseCtx.fillRect(x, barY + barH - 2, w, 2);
          }
          if (w > 26 && barH >= 9) {
            baseCtx.fillStyle = isHot ? '#111317' : (isPeer ? (light ? '#111111' : '#ffffff') : '#c8d0dc');
            baseCtx.font = (isHot ? '600 ' : '500 ') + '9.5px "JetBrains Mono", monospace';
            baseCtx.textAlign = 'center'; baseCtx.textBaseline = 'middle';
            const txt = w > 64 ? `${kLbl} B${q.b}` : kLbl;
            baseCtx.fillText(txt, x + w / 2, barY + barH / 2 + 0.5);
          }
          l3HitBoxes.push({ kind: 'block', t, q, x, y: barY, w, h: barH });
        }
      }

      // Draw orange core-reuse links for selected edge
      if (edge && edge.cores?.length) {
        const ta = l3.taskById.get(String(edge.a));
        const tb = l3.taskById.get(String(edge.b));
        if (ta && tb) {
          baseCtx.save();
          baseCtx.strokeStyle = '#fb923c';
          baseCtx.fillStyle = '#fb923c';
          baseCtx.lineWidth = 1.6;
          for (const c of edge.cores) {
            const aa = ta.blocks.filter(q => q.c === c);
            const bb = tb.blocks.filter(q => q.c === c);
            if (!aa.length || !bb.length) continue;
            const last = aa.reduce((p, n) => ((isReal ? n.z > p.z : n.tick > p.tick) ? n : p));
            const first = bb.reduce((p, n) => ((isReal ? n.a < p.a : n.tick < p.tick) ? n : p));
            const x1 = toX(isReal ? last.z : last.tick + 1) - (isReal ? 0 : 2);
            const x2 = toX(isReal ? first.a : first.tick);
            if (isReal && x2 <= x1) continue;
            const y1 = rowY(last) + barH * 0.55;
            const y2 = rowY(first) + barH * 0.55;
            baseCtx.beginPath(); baseCtx.moveTo(x1, y1); baseCtx.lineTo(x2, y2); baseCtx.stroke();
            baseCtx.beginPath(); baseCtx.arc(x2, y2, 2.5, 0, Math.PI * 2); baseCtx.fill();
          }
          baseCtx.restore();
        }
      }

      // Update zoom readout
      if (isReal) {
        const zv = (l3.extent[1] - l3.extent[0]) / Math.max(1, state.l3High - state.l3Low);
        zoomReadout.textContent = zv >= 10 ? Math.round(zv) + '×' : zv.toFixed(1) + '×';
      } else {
        zoomReadout.textContent = 'PLAN';
      }
      renderSwimlaneOverlay();
    }

    function renderSwimlane() {
      const light = document.documentElement.dataset.theme === "light";
      const bounds = swimCanvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const W = Math.round(bounds.width), H = Math.round(bounds.height);
      for (const c of [swimCanvas, baseCanvas]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      swimCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (isL3Mode()) {
        renderLevel3Swimlane(W, H);
        return;
      }

      const L = 44, R = W, Y = state.showSync ? 46 : 24, B = H - 4;
      const ns = Math.max(1, state.high - state.low), scale = (R - L) / ns;
      const rows = [], hitTargets = [], floor = currentFloor();
      swimGeom = { W, H, L, R, Y, B, scale, rows, hitTargets, floor };

      baseCtx.fillStyle = (light ? '#f6f6f6' : '#111111');
      baseCtx.fillRect(0, 0, W, H);

      const tick = prettyStep(ns / Math.max(1, Math.floor((R - L) / 96)));
      const unit = tick >= 1e9 ? 1e9 : tick >= 1e6 ? 1e6 : tick >= 1e3 ? 1e3 : 1;
      const unitTag = { 1: 'ns', 1000: 'µs', 1e6: 'ms', 1e9: 's' }[unit];
      const places = Math.max(0, Math.ceil(-Math.log10(tick / unit))) + ((tick / unit) % 1 !== 0 ? 1 : 0);
      baseCtx.textBaseline = 'middle'; baseCtx.textAlign = 'right';
      baseCtx.font = '10px "JetBrains Mono", Consolas, monospace'; baseCtx.fillStyle = (light ? '#555960' : '#767676');
      baseCtx.fillText(unitTag, L - 8, 11);
      for (let j = Math.ceil(state.low / tick); j * tick <= state.high; j++) {
        const x = timeToX(tick * j);
        if (x < L || x > R) continue;
        baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255, 255, 255, 0.045)'); baseCtx.fillRect(Math.round(x), Y, 1, B - Y);
        baseCtx.fillStyle = (light ? '#555960' : '#7e7e7e'); baseCtx.textAlign = 'center';
        baseCtx.fillText((tick * j / unit).toFixed(places), clamp(x, L + 16, R - 18), 12);
      }
      for (const [ga, gb] of cur.layer.gaps || []) {
        if (gb < state.low || ga > state.high) continue;
        const gx = Math.max(L, timeToX(ga)), gw = Math.max(1.5, Math.min(R, timeToX(gb)) - gx);
        baseCtx.fillStyle = 'rgba(253, 86, 68, 0.65)'; baseCtx.fillRect(gx, Y - 4, gw, 3);
      }

      if (floor === 2) {
        const d = state.dev, c = state.core, availH = Math.max(120, B - Y);
        const lanePitch = clamp(Math.floor((availH - 56) / 4), 40, 84);
        const groupH = lanePitch * 4;
        const startY = Y + Math.max(36, Math.round((availH - groupH) * 0.34));
        const headerY = startY - 22;
        drawDeviceBadge(baseCtx, L + 10, headerY, d, false, false);
        baseCtx.fillStyle = (light ? '#50545c' : '#8e8e96'); baseCtx.font = '500 11.5px "JetBrains Mono", Consolas, monospace';
        baseCtx.textAlign = 'left'; baseCtx.textBaseline = 'middle';
        baseCtx.fillText(`· C${pad2(c)} (c${d * 30 + c}) · L${cur.layer.layer} ${cur.layer.label}`, L + 124, headerY + 0.5);

        const backW = 98, backH = 21, backX = R - backW, backY = headerY - backH / 2;
        const backHover = swimHoverTarget?.type === 'up';
        baseCtx.fillStyle = backHover ? (light ? '#d0d6df' : '#2c2c32') : (light ? '#eceef1' : '#1b1b1e');
        baseCtx.strokeStyle = backHover ? '#6a6a72' : (light ? '#d0d6df' : '#303036'); baseCtx.lineWidth = 1;
        baseCtx.beginPath(); baseCtx.roundRect(backX, backY, backW, backH, 10.5); baseCtx.fill(); baseCtx.stroke();
        baseCtx.fillStyle = backHover ? (light ? '#111111' : '#ffffff') : (light ? '#3d414a' : '#c8c8ce'); baseCtx.font = '500 10.5px "Inter", "PingFang SC", sans-serif';
        baseCtx.textAlign = 'center'; baseCtx.fillText('↑ 返回 30 Core', backX + backW / 2, headerY + 0.5);
        hitTargets.push({ type: 'up', x: backX, y: backY, w: backW, h: backH });

        baseCtx.fillStyle = (light ? '#d8dce2' : '#242428'); baseCtx.fillRect(L, startY - 6, R - L, 1);
        for (let pe = 0; pe < 4; pe++) {
          const lane = d * 120 + c * 4 + pe, rowY = startY + pe * lanePitch, railY = Math.round(rowY + lanePitch * 0.62);
          const isPeFocus = state.focusPe === pe;
          rows.push({ lane, y: rowY, h: lanePitch, railY, dev: d, core: c, pe, thin: true });
          if (isPeFocus) {
            baseCtx.fillStyle = 'rgba(49, 135, 236, 0.14)';
            baseCtx.fillRect(L, rowY + 4, R - L, lanePitch - 8);
          }
          baseCtx.textAlign = 'right'; baseCtx.textBaseline = 'middle';
          baseCtx.font = (isPeFocus ? '700 ' : '500 ') + '11px "JetBrains Mono", monospace';
          baseCtx.fillStyle = isPeFocus ? (light ? '#1258af' : '#7dbbff') : (light ? '#484c54' : '#b4b4bc'); baseCtx.fillText(`PE${pe}`, L - 8, railY - 4);
          // D4-2: per-PE utilization micro-bar under PE label in Floor 2
          const coreRec = cur.peSkewStats?.byCore?.get(`c${state.dev * 30 + state.core}`);
          const peUtilVal = coreRec ? (coreRec.peUtil[pe] || 0) : 0;
          const maxPeUtil = coreRec ? Math.max(0.01, ...coreRec.peUtil) : 1;
          const relRatio = clamp(peUtilVal / maxPeUtil, 0, 1);
          const barW = 28, barX = L - 8 - barW, barY = railY + 5;
          baseCtx.fillStyle = light?'#ddd':'rgba(255,255,255,0.1)'; baseCtx.fillRect(barX, barY, barW, 3);
          baseCtx.fillStyle = (coreRec && coreRec.effectiveSkew >= 0.4 && relRatio < 0.7) ? '#f59e0b' : '#38bdf8';
          baseCtx.fillRect(barX, barY, Math.max(2, Math.round(barW * relRatio)), 3);
          baseCtx.fillStyle = isPeFocus ? 'rgba(125, 187, 255, 0.55)' : (light ? '#d8dce2' : '#252529'); baseCtx.fillRect(L, railY, R - L, 1);

          const list = cur.slots[lane];
          let lastLabelRight = -Infinity;
          for (let ei = 0; ei < list.length; ei++) {
            const e = list[ei];
            if (e[0] >= state.high) break;
            if (e[0] + e[1] <= state.low) continue;
            const x = Math.max(L, timeToX(e[0])), end = Math.min(R, timeToX(e[0] + e[1])), w = Math.max(1.5, end - x);
            const mode = isEventHighlighted(e), isPrimary = mode === 'primary';
            const lineH = isPrimary ? 7 : 5;
            const pid = cur.layer.names[e[7]];
            if (isPrimary) { baseCtx.globalAlpha = 1; baseCtx.fillStyle = (light ? '#13151a' : '#f4f4f4'); }
            else if (mode === 'context') { baseCtx.globalAlpha = 0.58; baseCtx.fillStyle = '#8b94a0'; }
            else if (mode === 'dim') { baseCtx.globalAlpha = 0.22; baseCtx.fillStyle = '#5a6068'; }
            else { baseCtx.globalAlpha = 0.95; baseCtx.fillStyle = PHASE_META[pid]?.fill || '#8a939e'; }
            baseCtx.fillRect(x, railY - lineH / 2, w, lineH);
            if (w >= 6) { baseCtx.fillRect(x, railY - 5, 1, 10); baseCtx.fillRect(end - 1, railY - 5, 1, 10); }
            if (w >= 22 && x >= lastLabelRight + 5) {
              const lbl = cur.kernelRawName(e[6]);
              baseCtx.font = (isPrimary ? '600 ' : '500 ') + '10.5px "JetBrains Mono", monospace';
              const lw = baseCtx.measureText(lbl).width;
              const nextEv = list[ei + 1];
              const availW = nextEv && nextEv[0] < state.high ? Math.max(w, timeToX(nextEv[0]) - x - 6) : Math.max(w, R - x - 4);
              if (lw <= Math.min(availW, w + 18)) {
                baseCtx.textAlign = 'left'; baseCtx.textBaseline = 'alphabetic';
                baseCtx.fillStyle = isPrimary ? (light ? '#13151a' : '#f4f4f4') : (mode === 'dim' ? '#58585e' : (light ? '#35383c' : '#c8ccd2'));
                baseCtx.globalAlpha = mode === 'dim' ? 0.5 : 1;
                baseCtx.fillText(lbl, x, railY - 10);
                lastLabelRight = x + lw;
              }
            }
            baseCtx.globalAlpha = 1;
          }
        }
        renderSwimlaneOverlay();
        return;
      }

      const devices = state.dev < 0 ? [0, 1, 2, 3] : [state.dev];
      const gapBetweenDevs = devices.length > 1 ? 8 : 0;
      const bandHeaderH = floor === 0 ? 22 : 26;
      const bandTotalH = (B - Y - (devices.length - 1) * gapBetweenDevs) / devices.length;
      const bandBodyH = Math.max(40, bandTotalH - bandHeaderH);
      const coreGap = floor === 1 ? 2 : 0;
      const corePitch = (bandBodyH - coreGap * 29) / 30;
      const peRowH = floor === 1 ? corePitch / 4 : bandBodyH / 120;

      for (let i = 0; i < devices.length; i++) {
        const d = devices[i], bandTop = Y + (bandTotalH + gapBetweenDevs) * i, bodyTop = bandTop + bandHeaderH;
        if (floor === 0) {
          const isDevHover = swimHoverTarget?.type === 'dev' && swimHoverTarget.dev === d;
          if (isDevHover) { baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,0.045)'); baseCtx.fillRect(L, bandTop, R - L, bandHeaderH); }
          drawDeviceBadge(baseCtx, L + 9, bandTop + bandHeaderH / 2, d, isDevHover, true);
          hitTargets.push({ type: 'dev', dev: d, x: L, y: bandTop, w: 150, h: bandHeaderH });
        } else {
          const isUpHover = swimHoverTarget?.type === 'up';
          drawDeviceBadge(baseCtx, L + 10, bandTop + bandHeaderH / 2, d, isUpHover, false);
          const backW = 84, backH = 20, backX = R - backW, backY = bandTop + (bandHeaderH - backH) / 2;
          baseCtx.fillStyle = isUpHover ? (light ? '#d0d6df' : '#2c2c32') : (light ? '#eceef1' : '#1b1b1e'); baseCtx.strokeStyle = isUpHover ? '#6a6a72' : (light ? '#d0d6df' : '#303036'); baseCtx.lineWidth = 1;
          baseCtx.beginPath(); baseCtx.roundRect(backX, backY, backW, backH, 10); baseCtx.fill(); baseCtx.stroke();
          baseCtx.fillStyle = isUpHover ? (light ? '#111111' : '#ffffff') : (light ? '#3d414a' : '#c8c8ce'); baseCtx.font = '500 10.5px "Inter", "PingFang SC", sans-serif';
          baseCtx.textAlign = 'center'; baseCtx.fillText('↑ 返回全机', backX + backW / 2, bandTop + bandHeaderH / 2 + 0.5);
          hitTargets.push({ type: 'up', dev: d, x: backX, y: backY, w: backW, h: backH });
        }

        baseCtx.fillStyle = (light ? '#f1f2f4' : '#141416'); baseCtx.fillRect(L, bodyTop, R - L, bandBodyH);
        for (let c = 0; c < 30; c++) {
          const coreTop = bodyTop + c * (corePitch + coreGap);
          const isCoreHover = floor === 1 && swimHoverTarget?.type === 'core' && swimHoverTarget.core === c;
          if (floor === 1) {
            hitTargets.push({ type: 'core', dev: d, core: c, x: 0, y: coreTop, w: L - 2, h: corePitch + coreGap });
            if (isCoreHover) { baseCtx.fillStyle = (light ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,0.05)'); baseCtx.fillRect(0, coreTop, R, corePitch); }
            else if (c % 2 === 1) { baseCtx.fillStyle = (light ? '#eaecf0' : '#17171a'); baseCtx.fillRect(L, coreTop, R - L, corePitch); }
            baseCtx.textAlign = 'right'; baseCtx.textBaseline = 'middle';
            baseCtx.font = (isCoreHover ? '600 ' : '400 ') + '10px "JetBrains Mono", monospace';
            baseCtx.fillStyle = isCoreHover ? (light ? '#111111' : '#ffffff') : (light ? '#50545c' : '#7a7a82');
            baseCtx.fillText(`C${pad2(c)}`, L - 8, coreTop + corePitch / 2);
            const cSkew = cur.peSkewStats?.byCore?.get(`c${d * 30 + c}`);
            const skewVal = cSkew ? cSkew.effectiveSkew : 0;
            baseCtx.fillStyle = isCoreHover ? '#ffffff' : (skewVal >= 0.55 ? '#ff7b86' : (skewVal >= 0.35 ? '#fbbf24' : '#7a7a82'));
            baseCtx.fillText(`C${pad2(c)}`, L - 10, coreTop + corePitch / 2);
            // D4-2: 4-PE load skew micro-bar at the right edge of core label
            if (skewVal >= 0.2) {
              const mh = Math.max(3, Math.min(corePitch - 2, Math.round(corePitch * 0.72)));
              baseCtx.fillStyle = skewVal >= 0.55 ? '#ef4444' : (skewVal >= 0.35 ? '#f59e0b' : 'rgba(56,189,248,0.45)');
              baseCtx.fillRect(L - 6, coreTop + (corePitch - mh) / 2, 3, mh);
            }
          } else {
            if (c % 2 === 1) { baseCtx.fillStyle = (light ? '#eaecf0' : '#17171a'); baseCtx.fillRect(L, coreTop, R - L, corePitch); }
            if (c % 10 === 0 && bandBodyH > 84) {
              baseCtx.textAlign = 'right'; baseCtx.textBaseline = 'middle'; baseCtx.fillStyle = (light ? '#555960' : '#62626a');
              baseCtx.font = '9.5px "JetBrains Mono", monospace';
              baseCtx.fillText(`C${pad2(c)}`, L - 8, coreTop + Math.max(5, corePitch / 2));
            }
          }
          for (let pe = 0; pe < 4; pe++) rows.push({ lane: d * 120 + c * 4 + pe, y: coreTop + pe * peRowH, h: peRowH, dev: d, core: c, pe, thin: false });
        }
        baseCtx.fillStyle = (light ? '#d8dce2' : '#26262a'); baseCtx.fillRect(L, bodyTop, R - L, 1);
      }

      for (let ri = 0; ri < rows.length; ri++) {
        const { lane, y, h } = rows[ri], list = cur.slots[lane];
        const padY = floor === 1 ? Math.max(0.5, h * 0.16) : (h >= 3 ? 0.35 : 0);
        const barH = Math.max(0.85, h - 2 * padY);
        for (let ei = 0; ei < list.length; ei++) {
          const e = list[ei];
          if (e[0] >= state.high) break;
          if (e[0] + e[1] <= state.low) continue;
          const x = Math.max(L, timeToX(e[0])), end = Math.min(R, timeToX(e[0] + e[1])), w = Math.max(1.0, end - x);
          const mode = isEventHighlighted(e);
          const pid = cur.layer.names[e[7]];
          if (mode === 'primary') { baseCtx.globalAlpha = 1; baseCtx.fillStyle = (light ? '#13151a' : '#f2f2f2'); }
          else if (mode === 'context') { baseCtx.globalAlpha = 0.52; baseCtx.fillStyle = '#7a838e'; }
          else if (mode === 'dim') { baseCtx.globalAlpha = 0.16; baseCtx.fillStyle = '#4e545c'; }
          else { baseCtx.globalAlpha = 0.92; baseCtx.fillStyle = PHASE_META[pid]?.fill || '#767e88'; }
          baseCtx.fillRect(x, y + padY, w, barH);
          baseCtx.globalAlpha = 1;
        }
      }
      renderSwimlaneOverlay();
    }

    function renderSwimlaneOverlay() {
      const { W, H, L, R, Y, B, rows } = swimGeom;
      if (!W || !H) return;
      swimCtx.clearRect(0, 0, W, H);
      swimCtx.drawImage(baseCanvas, 0, 0, W, H);

      let gapFabShown = false;
      if (!isL3Mode()) {
        const drawWaitForChain = (ag) => {
          const gx = clamp(timeToX(ag.start), L, R);
          const gend = clamp(timeToX(ag.end), L, R);
          const col = ag.causeColor || '#fd5644';
          // Top overhead Wait-For dashed critical blocking chain arrow across the bubble
          const yChain = Y + 26;
          swimCtx.save();
          swimCtx.strokeStyle = col;
          swimCtx.fillStyle = col;
          swimCtx.lineWidth = 1.8;
          swimCtx.setLineDash([5, 3]);
          const x1 = Math.max(L + 8, gx - 18);
          const x2 = Math.min(R - 8, Math.max(gend, gx + 24));
          swimCtx.beginPath();
          swimCtx.moveTo(x1, yChain);
          swimCtx.lineTo(x2, yChain);
          swimCtx.stroke();
          swimCtx.setLineDash([]);
          // Arrowhead pointing into stalled successor
          swimCtx.beginPath();
          swimCtx.moveTo(x2, yChain);
          swimCtx.lineTo(x2 - 6.5, yChain - 3.6);
          swimCtx.lineTo(x2 - 6.5, yChain + 3.6);
          swimCtx.closePath();
          swimCtx.fill();
          // Source blocker dot & vertical guide to blocker core row
          if (ag.blocker) {
            const by = rowMidY(ag.blocker.dev, ag.blocker.core);
            const bx = clamp(timeToX(ag.blocker.end), L, R);
            if (by != null) {
              swimCtx.globalAlpha = 0.85;
              swimCtx.setLineDash([3, 3]);
              swimCtx.beginPath();
              swimCtx.moveTo(bx, by);
              swimCtx.lineTo(x1, yChain);
              swimCtx.stroke();
              swimCtx.setLineDash([]);
              swimCtx.beginPath();
              swimCtx.arc(bx, by, 3.6, 0, Math.PI * 2);
              swimCtx.fill();
            }
          }
          if (ag.successor) {
            const sy = rowMidY(ag.successor.dev, ag.successor.core);
            const sx = clamp(timeToX(ag.successor.start), L, R);
            if (sy != null) {
              swimCtx.globalAlpha = 0.85;
              swimCtx.setLineDash([3, 3]);
              swimCtx.beginPath();
              swimCtx.moveTo(x2, yChain);
              swimCtx.lineTo(sx, sy);
              swimCtx.stroke();
              swimCtx.setLineDash([]);
              swimCtx.beginPath();
              swimCtx.arc(sx, sy, 3.2, 0, Math.PI * 2);
              swimCtx.fill();
            }
          }
          // Overhead pill label
          const blockerTag = ag.blocker ? `D${ag.blocker.dev}/C${pad2(ag.blocker.core)}` : ag.prevLabel;
          const chainLbl = `Wait-For · ${ag.causeShort} (${blockerTag} → ${ag.nextLabel})`;
          swimCtx.font = '600 10px "JetBrains Mono", monospace';
          const tw = swimCtx.measureText(chainLbl).width + 14;
          const px = clamp((x1 + x2) / 2 - tw / 2, L + 6, R - tw - 6);
          const py = Y + 4;
          swimCtx.globalAlpha = 0.96;
          swimCtx.fillStyle = '#14171d';
          swimCtx.strokeStyle = col;
          swimCtx.lineWidth = 1.1;
          swimCtx.beginPath();
          swimCtx.roundRect(px, py, tw, 17, 8.5);
          swimCtx.fill();
          swimCtx.stroke();
          swimCtx.fillStyle = col;
          swimCtx.textAlign = 'center';
          swimCtx.textBaseline = 'middle';
          swimCtx.fillText(chainLbl, px + tw / 2, py + 8.5);
          swimCtx.restore();
        };

        if (state.hoveredGapIndex >= 0 && state.hoveredGapIndex !== state.activeGapIndex) {
          const hg = cur.gapEntries[state.hoveredGapIndex];
          if (hg && hg.end >= state.low && hg.start <= state.high) {
            const hx = Math.max(L, timeToX(hg.start)), hend = Math.min(R, timeToX(hg.end));
            swimCtx.fillStyle = hg.causeFill || 'rgba(253, 86, 68, 0.24)';
            swimCtx.fillRect(hx, Y, Math.max(2, hend - hx), B - Y);
          }
        }
        if (state.activeGapIndex >= 0) {
          const ag = cur.gapEntries[state.activeGapIndex];
          if (ag) {
            const gx = Math.max(L, timeToX(ag.start)), gend = Math.min(R, timeToX(ag.end));
            if (gend > gx) {
              const cx = clamp((gx + gend) / 2, L + 54, R - 54);
              swimCtx.fillStyle = ag.causeFill || 'rgba(253, 86, 68, 0.16)'; swimCtx.fillRect(gx, Y, gend - gx, B - Y);
              swimCtx.strokeStyle = ag.causeColor || '#fd5644'; swimCtx.lineWidth = 1.3;
              swimCtx.strokeRect(gx + 0.5, Y + 0.5, Math.max(2, gend - gx - 1), B - Y - 1);
              swimCtx.fillStyle = ag.causeColor || '#fd5644'; swimCtx.font = '600 10.5px "JetBrains Mono", monospace';
              swimCtx.textAlign = 'center'; swimCtx.textBaseline = 'top';
              swimCtx.fillText(ag.isLongest ? `最长空白 ${fmtMs(ag.span)}` : `空白 #${ag.order} · ${fmtMs(ag.span)}`, cx, Y + 6);
              if (gapAiFab && callbacks.onAskAi) {
                gapAiFab.hidden = false;
                gapAiFab.style.left = `${Math.round(clamp(cx, L + 58, R - 58))}px`;
                gapAiFab.style.top = `${Math.round(Y + 23)}px`;
                gapFabShown = true;
              }
            }
            drawWaitForChain(ag);
          }
        }

        const selEv = state.selection?.event;
        if (selEv) {
          const row = rows.find(r => r.lane === selEv[2]);
          if (row) {
            const x = Math.max(L, timeToX(selEv[0])), end = Math.min(R, timeToX(selEv[0] + selEv[1]));
            if (end >= x) {
              swimCtx.strokeStyle = '#ffffff'; swimCtx.lineWidth = 1.6;
              if (row.thin) swimCtx.strokeRect(x - 2, row.railY - 7, Math.max(5, end - x + 4), 14);
              else swimCtx.strokeRect(x - 1, row.y - 1, Math.max(4, end - x + 2), Math.max(4, row.h + 2));
            }
          }
        }

        // Inter-Core Sync Barriers, Straggler Wait Bubbles & On-Demand Flow Arcs
        renderSyncOverlay();
      }
      if (gapAiFab && !gapFabShown) gapAiFab.hidden = true;

      if (swimDrag && swimDrag.mode === 'zoom') {
        const x0 = Math.min(swimDrag.sx, swimDrag.nowX), w = Math.abs(swimDrag.nowX - swimDrag.sx);
        swimCtx.fillStyle = 'rgba(242,242,242,0.12)'; swimCtx.fillRect(x0, Y, w, B - Y);
        swimCtx.strokeStyle = 'rgba(242,242,242,0.55)'; swimCtx.lineWidth = 1; swimCtx.strokeRect(x0 + 0.5, Y + 0.5, Math.max(1, w - 1), B - Y - 1);
      } else if (swimHoverPt && swimHoverPt.x >= L && swimHoverPt.x <= R && swimHoverPt.y >= Y && swimHoverPt.y <= B) {
        swimCtx.fillStyle = 'rgba(255,255,255,0.25)'; swimCtx.fillRect(Math.round(swimHoverPt.x), Y, 1, B - Y);
        if (swimGeom.floor !== 2) { swimCtx.fillStyle = 'rgba(255,255,255,0.12)'; swimCtx.fillRect(L, Math.round(swimHoverPt.y), R - L, 1); }
      }
    }

    let barrierHitBoxes = [];

    function rowMidY(dev, core) {
      const { rows } = swimGeom;
      let ySum = 0, cnt = 0;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.dev === dev && r.core === core) {
          ySum += r.thin ? r.railY : (r.y + r.h / 2);
          cnt++;
        }
      }
      return cnt ? ySum / cnt : null;
    }

    function drawFlowArc(x1, y1, x2, y2, color, dashed = false, alpha = 0.85, width = 1.4) {
      swimCtx.save();
      swimCtx.strokeStyle = color;
      swimCtx.fillStyle = color;
      swimCtx.globalAlpha = alpha;
      swimCtx.lineWidth = width;
      if (dashed) swimCtx.setLineDash([4, 3]);
      const dx = Math.max(14, Math.abs(x2 - x1) * 0.45);
      swimCtx.beginPath();
      swimCtx.moveTo(x1, y1);
      swimCtx.bezierCurveTo(x1 + dx, y1, x2 - dx, y2, x2, y2);
      swimCtx.stroke();
      swimCtx.setLineDash([]);
      // Small crisp arrowhead at (x2, y2)
      swimCtx.beginPath();
      swimCtx.moveTo(x2, y2);
      swimCtx.lineTo(x2 - 5.5, y2 - 3);
      swimCtx.lineTo(x2 - 5.5, y2 + 3);
      swimCtx.closePath();
      swimCtx.fill();
      swimCtx.restore();
    }

    // Device Perf Lane hues for existing sync labels only.
    function barrierFill(b) {
      if (b.kid === 244) return '#bca0f3';
      if (b.predTasks.length > 1) return '#087cfa';
      if (b.succCores > b.predCores) return '#79d4f2';
      if (b.succCores < b.predCores) return '#f2c45f';
      return '#33c69a';
    }

    function renderSyncOverlay() {
      barrierHitBoxes = [];
      if (!state.showSync || !cur.barriers?.length) return;
      const { L, R, Y, B, floor } = swimGeom;
      const activeDevs = state.dev < 0 ? [0, 1, 2, 3] : [state.dev];

      // 1. Macro Sync Barrier Curtains + Compact Top Badges + Barrier Wait Bubbles + Straggler Core Markers
      let lastBadgeRight = L + 4;
      for (const b of cur.barriers) {
        if (b.tStart < state.low && b.tEnd < state.low) continue;
        if (b.tEnd > state.high && b.tStart > state.high) continue;
        const xEnd = clamp(timeToX(b.tEnd), L, R);
        const xStart = clamp(timeToX(Math.max(b.tEnd, b.tStart)), L, R);
        const isActive = state.activeBarrierIndex === b.index;
        const isHover = state.hoveredBarrierIndex === b.index;
        const dimmed = (state.activeBarrierIndex >= 0 && !isActive && !isHover);
        const col = b.pattern === 'All-to-All' ? '#bca0f3' : '#3cc6cc';

        // Translucent sync curtain + crisp dashed barrier line
        swimCtx.save();
        if (xStart - xEnd > 1.5) {
          swimCtx.fillStyle = col;
          swimCtx.globalAlpha = isActive ? 0.18 : (isHover ? 0.14 : (dimmed ? 0.03 : 0.07));
          swimCtx.fillRect(xEnd, Y, xStart - xEnd, B - Y);
        }
        swimCtx.strokeStyle = col;
        swimCtx.globalAlpha = isActive ? 0.95 : (isHover ? 0.85 : (dimmed ? 0.18 : 0.48));
        swimCtx.lineWidth = isActive || isHover ? 1.5 : 1;
        swimCtx.setLineDash(isActive ? [] : [3, 3]);
        swimCtx.beginPath();
        swimCtx.moveTo(Math.round(xEnd) + 0.5, Y);
        swimCtx.lineTo(Math.round(xEnd) + 0.5, B);
        swimCtx.stroke();
        swimCtx.setLineDash([]);

        // Compact top badge (anti-overlap)
        const lbl = b.pattern;
        swimCtx.font = '600 9.5px "JetBrains Mono", monospace';
        const tw = swimCtx.measureText(lbl).width + 10;
        const bx = clamp(xEnd - tw / 2, L + 2, R - tw - 2);
        const by = Y - 22;
        if (isActive || isHover || bx >= lastBadgeRight + 4) {
          swimCtx.globalAlpha = dimmed ? 0.55 : 1;
          swimCtx.fillStyle = barrierFill(b);
          const height = isActive || isHover ? 19 : 15;
          swimCtx.beginPath();
          swimCtx.roundRect(bx, by + (15 - height) / 2, tw, height, height / 2);
          swimCtx.fill();
          swimCtx.fillStyle = b.predTasks.length > 1 && b.kid !== 244 ? '#fff' : '#101114';
          swimCtx.textAlign = 'center';
          swimCtx.textBaseline = 'middle';
          swimCtx.fillText(lbl, bx + tw / 2, by + 7.5);
          if (!isActive && !isHover) lastBadgeRight = bx + tw;
          barrierHitBoxes.push({ barrier: b, x: bx - 2, y: by - 2, w: tw + 4, h: 19 });
        }
        // Thin vertical hit zone along the barrier line itself
        barrierHitBoxes.push({ barrier: b, x: xEnd - 4, y: Y, w: Math.max(8, xStart - xEnd + 8), h: B - Y });

        // Per-device Wait Bubbles (fast cores waiting for straggler) + Amber Straggler Core Marker
        if (floor < 2 && !dimmed) {
          for (const d of activeDevs) {
            const devInfo = b.byDev.get(d);
            if (!devInfo || !devInfo.predTask) continue;
            const bX = clamp(timeToX(devInfo.predMaxEnd), L, R);
            // Draw faint wait bubbles for cores that finished before predMaxEnd
            for (const [c, cs] of devInfo.predTask.coreSpans.entries()) {
              const cxEnd = timeToX(cs.end);
              const wWait = bX - cxEnd;
              if (wWait >= 2.2 && bX > L && cxEnd < R) {
                const my = rowMidY(d, c);
                if (my != null) {
                  const bh = floor === 1 ? 5 : 1.8;
                  swimCtx.fillStyle = '#f6b042';
                  swimCtx.globalAlpha = isActive || isHover ? 0.34 : 0.16;
                  swimCtx.fillRect(Math.max(L, cxEnd), my - bh / 2, Math.min(R, bX) - Math.max(L, cxEnd), bh);
                }
              }
            }
            // Mark Critical Straggler Core (the slowest core gating this barrier)
            if (devInfo.straggler && devInfo.skewNs > 10000) {
              const sy = rowMidY(d, devInfo.straggler.core);
              if (sy != null && bX >= L && bX <= R) {
                const r = floor === 1 ? 3.8 : 2.5;
                swimCtx.globalAlpha = isActive || isHover ? 1 : 0.85;
                swimCtx.fillStyle = '#f6b042';
                swimCtx.beginPath();
                swimCtx.moveTo(bX, sy - r);
                swimCtx.lineTo(bX + r, sy);
                swimCtx.lineTo(bX, sy + r);
                swimCtx.lineTo(bX - r, sy);
                swimCtx.closePath();
                swimCtx.fill();
              }
            }
          }
        }
        swimCtx.restore();
      }

      // 2. On-Demand Focused Flow Arcs (ONLY for selected barrier OR selected event/kernel — never global hairball!)
      const activeBarrier = state.activeBarrierIndex >= 0
        ? cur.barriers[state.activeBarrierIndex]
        : (state.hoveredBarrierIndex >= 0 ? cur.barriers[state.hoveredBarrierIndex] : null);

      const drawBarrierFlows = (b) => {
        for (const d of activeDevs) {
          const info = b.byDev.get(d);
          if (!info || !info.predTask || !info.succTask) continue;
          const pTask = info.predTask, sTask = info.succTask;
          const hubX = clamp(timeToX((info.predMaxEnd + Math.max(info.predMaxEnd, info.succMinStart)) / 2), L, R);
          // Collect up to 8 representative source cores (always including Straggler) and 8 target cores
          const srcCores = [...pTask.coreSpans.entries()];
          const dstCores = [...sTask.coreSpans.entries()];
          if (!srcCores.length || !dstCores.length) continue;
          const midSrcY = srcCores.reduce((acc, [c]) => acc + (rowMidY(d, c) || 0), 0) / srcCores.length;
          const midDstY = dstCores.reduce((acc, [c]) => acc + (rowMidY(d, c) || 0), 0) / dstCores.length;
          const hubY = (midSrcY + midDstY) / 2;

          // Bundled upstream fan-in (cyan solid) -> hub
          const stepS = Math.max(1, Math.floor(srcCores.length / 7));
          for (let i = 0; i < srcCores.length; i += stepS) {
            const [c, cs] = srcCores[i];
            const y1 = rowMidY(d, c), x1 = timeToX(cs.end);
            if (y1 != null && x1 >= L - 40 && x1 <= R + 40) {
              drawFlowArc(clamp(x1, L, R), y1, hubX, hubY, '#3cc6cc', false, 0.55, 1.15);
            }
          }
          // Highlight Critical Straggler -> hub in bright amber
          if (info.straggler) {
            const sy = rowMidY(d, info.straggler.core);
            const sx = timeToX(info.straggler.end);
            if (sy != null) drawFlowArc(clamp(sx, L, R), sy, hubX, hubY, '#f6b042', false, 0.95, 1.8);
          }
          // Bundled downstream fan-out (purple dashed) hub -> target cores
          const stepD = Math.max(1, Math.floor(dstCores.length / 7));
          for (let i = 0; i < dstCores.length; i += stepD) {
            const [c, cs] = dstCores[i];
            const y2 = rowMidY(d, c), x2 = timeToX(cs.start);
            if (y2 != null && x2 >= L - 40 && x2 <= R + 40) {
              drawFlowArc(hubX, hubY, clamp(x2, L, R), y2, '#bca0f3', true, 0.72, 1.25);
            }
          }
        }
      };

      if (activeBarrier) {
        drawBarrierFlows(activeBarrier);
      } else if (state.selection?.event) {
        // Selected a specific PE execution block: draw its upstream predecessor(s) and downstream successor(s)!
        const ev = state.selection.event;
        const dev = ev[3], localTask = ev[4], lane = ev[2];
        const core = Math.floor((lane % 120) / 4);
        const tObj = cur.taskMap.get(`${dev}:${localTask}`);
        const myY = rowMidY(dev, core);
        if (tObj && myY != null) {
          const myX1 = clamp(timeToX(ev[0]), L, R);
          const myX2 = clamp(timeToX(ev[0] + ev[1]), L, R);
          // Upstream predecessors -> this core
          for (const pid of tObj.preds) {
            const pObj = cur.taskMap.get(`${dev}:${pid}`);
            if (!pObj) continue;
            if (pObj.straggler) {
              const py = rowMidY(dev, pObj.straggler.core);
              if (py != null) drawFlowArc(clamp(timeToX(pObj.straggler.end), L, R), py, myX1, myY, '#f6b042', false, 0.95, 1.7);
            }
            const localPred = pObj.coreSpans.get(core);
            if (localPred && pObj.straggler?.core !== core) {
              drawFlowArc(clamp(timeToX(localPred.end), L, R), myY, myX1, myY, '#3cc6cc', false, 0.85, 1.4);
            }
          }
          // This core -> downstream successors
          for (const sid of tObj.succs) {
            const sObj = cur.taskMap.get(`${dev}:${sid}`);
            if (!sObj) continue;
            const dsts = [...sObj.coreSpans.entries()];
            const step = Math.max(1, Math.floor(dsts.length / 6));
            for (let i = 0; i < dsts.length; i += step) {
              const [dc, dcs] = dsts[i];
              const dy = rowMidY(dev, dc);
              if (dy != null) drawFlowArc(myX2, myY, clamp(timeToX(dcs.start), L, R), dy, '#bca0f3', true, 0.72, 1.25);
            }
          }
        }
      }
    }

    function hitBarrier(x, y) {
      if (!state.showSync || !barrierHitBoxes.length) return null;
      for (let i = 0; i < barrierHitBoxes.length; i++) {
        const hb = barrierHitBoxes[i];
        if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) return hb.barrier;
      }
      return null;
    }

    function buildBarrierTipHtml(b) {
      const d0 = b.byDev.get(state.dev >= 0 ? state.dev : 0) || [...b.byDev.values()][0];
      const stragTxt = d0?.straggler ? `D${d0.straggler.dev}/C${pad2(d0.straggler.core)} (c${d0.straggler.dev * 30 + d0.straggler.core}) · 尾偏 +${fmtDuration(d0.skewNs)}` : '—';
      return `<strong>同步栅栏 · ${b.pattern}</strong>` +
        `前驱：${b.predNames.join(' + ')}\n` +
        `后继：${b.succName} (K${b.kid})\n` +
        `关键慢核 (Straggler)：${stragTxt}\n` +
        `栅栏等待间隔：${fmtDuration(b.gapNs)}\n` +
        `口径：PR #3778 Task DAG 与 Core 完成时刻实测` +
        `<span class="tip-link">点击锁定此同步栅栏并展开核间流向束</span>`;
    }

    function selectBarrier(b) {
      if (state.activeBarrierIndex === b.index && state.selection?.source === 'barrier') {
        state.activeBarrierIndex = -1;
        clearSelection();
        return;
      }
      state.activeBarrierIndex = b.index;
      state.activeGapIndex = -1;
      state.gapMenuOpen = false;
      const span = Math.max(b.gapNs, b.maxSkewNs, 12e6);
      focusTimeRange(b.tEnd - span * 1.4, b.tStart + span * 1.4, 0);
      const opId = phaseToOpForLayer(b.phase, cur.layer.layer, b.kid);
      state.activeOpId = opId;
      state.selection = {
        source: 'barrier', barrierIndex: b.index, opId,
        phaseIds: new Set([b.phase].filter(Boolean)), kernelIds: new Set([b.kid]),
        title: `同步栅栏 · ${b.pattern} → ${b.succName}`,
        subtitle: `前驱 ${b.predNames.join('+')} · 慢核尾偏 +${fmtDuration(b.maxSkewNs)} · 同步间隔 ${fmtDuration(b.gapNs)}`,
      };
      refreshAll();
      if (callbacks.onSelectOperator) callbacks.onSelectOperator(opId, state.selection, `L${cur.layer.layer}`);
    }

    let foldedSelection;
    function toggleBanner(){
      foldedSelection=foldedSelection===state.selection ? null : state.selection;
      renderSelectionBanner();
    }
    q('banner-close').onclick=toggleBanner;
    function renderSelectionBanner() {
      bannerEl.toggleAttribute('data-selected',!!state.selection && !isL3Mode());
      if(foldedSelection===state.selection){bannerEl.hidden=true;return}
      if (isL3Mode() || !state.selection) { bannerEl.hidden = true; return; }
      bannerEl.hidden = false;
      const causeCls = state.selection.source === 'gap'
        ? ` is-gap is-cause-${state.selection.gapCause || 'skew'}`
        : (state.selection.source === 'pe_skew' ? ' is-cause-sync' : '');
      bannerDot.className = 'sw-banner-dot' + causeCls;
      bannerTitle.textContent = state.selection.title;
      bannerMeta.textContent = state.selection.subtitle;
      bannerSpatialBtn.hidden = !(state.core >= 0 || Boolean(state.selection.event) || state.selection.source === 'l3_block');
      bannerDrillCoreBtn.hidden = !(currentFloor() === 0 && Boolean(findLevel3MatchForEvent(state.selection.event)));
      if (bannerAiBtn) {
        bannerAiBtn.hidden = !callbacks.onAskAi;
        bannerAiBtn.textContent = state.selection.source === 'gap'
          ? 'AI 查空白根因'
          : (state.selection.source === 'barrier' ? 'AI 查同步阻塞' : 'AI 分析');
      }
    }

    function refreshAll() {
      renderL3Chrome();
      renderHardwareControls();
      renderDiagStrip();
      renderSequenceRail();
      if (!isL3Mode()) {
        renderPhaseRibbon();
        renderGapDropdown();
      } else {
        renderL3Drawer();
      }
      renderSwimlane();
      renderSelectionBanner();
    }

    const hitHeaderTarget = (x, y) => (swimGeom.hitTargets || []).find(t => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) || null;
    const hitSwimlane = (x, y) => {
      const { L, R, rows } = swimGeom;
      if (x < L || x > R) return null;
      const row = rows.find(r => r.thin ? Math.abs(y - r.railY) <= 22 : (y >= r.y && y < r.y + r.h));
      if (!row) return null;
      let best = null, bestDist = Infinity;
      const list = cur.slots[row.lane];
      for (let i = 0; i < list.length; i++) {
        const e = list[i], a = timeToX(e[0]);
        if (a > x + 4) break;
        const b = timeToX(e[0] + e[1]);
        if (b < L || a > R) continue;
        const dist = Math.max(0, a - x, x - b);
        if (dist < bestDist && dist <= 4) { best = e; bestDist = dist; if (dist === 0) break; }
      }
      return best;
    };
    const ptrPos = ev => { const r = swimCanvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };

    const hitL3Box = (x, y) => {
      for (let i = l3HitBoxes.length - 1; i >= 0; i--) {
        const b = l3HitBoxes[i];
        if (x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.y + b.h + 1) return b;
      }
      return null;
    };

    swimCanvas.addEventListener('pointermove', ev => {
      const pt = ptrPos(ev);
      if (isL3Mode()) {
        if (swimDrag && l3Geom?.isReal) {
          swimDrag.nowX = clamp(pt.x, l3Geom.L, l3Geom.R);
          if (!swimDrag.moved && Math.abs(swimDrag.nowX - swimDrag.sx) > 4) {
            swimDrag.moved = true;
            swimCanvas.classList.add(swimDrag.mode === 'zoom' ? 'is-zooming' : 'is-panning');
          }
          if (swimDrag.moved && swimDrag.mode === 'pan') {
            const dt = (swimDrag.nowX - swimDrag.sx) / l3Geom.scale;
            const span = swimDrag.origHigh - swimDrag.origLow;
            state.l3Low = clamp(Math.round(swimDrag.origLow - dt), l3Geom.extent[0], l3Geom.extent[1] - span);
            state.l3High = state.l3Low + span;
            renderSequenceRail(); renderSwimlane();
          } else renderSwimlaneOverlay();
          return;
        }
        swimHoverPt = pt;
        const target = hitHeaderTarget(pt.x, pt.y);
        if ((target?.type !== swimHoverTarget?.type) || (target?.dev !== swimHoverTarget?.dev) || (target?.core !== swimHoverTarget?.core)) {
          swimHoverTarget = target;
          swimCanvas.classList.toggle('is-pointer', Boolean(target));
          renderSwimlane();
        }
        if (target) {
          if (target.type === 'core') showTip(`<strong>Device ${target.dev} / C${pad2(target.core)} (c${target.dev * 30 + target.core})</strong>4 条 PE 执行轨<span class="tip-link">点击继续下钻至 4 PE 细线</span>`, ev.clientX, ev.clientY);
          else hideTip();
          return;
        }
        const hit = hitL3Box(pt.x, pt.y);
        swimCanvas.classList.toggle('is-pointer', Boolean(hit));
        renderSwimlaneOverlay();
        if (hit) {
          const { kind, t, q } = hit;
          if (kind === 'wait' || kind === 'group') {
            const labelKind = kind === 'wait' ? '紫色 · 等前驱 (WAIT_PREDECESSORS)' : '金色 · 等同步启动 (WAIT_GROUP_START)';
            showTip(`<strong>${l3TaskLabel(t)} ${t.info?.name || ''} · C${q.c}/B${q.b}</strong>${labelKind}\n区间：${fmtMs3(hit.a)} – ${fmtMs3(hit.b)}\n时长：${fmtDuration(hit.b - hit.a)}<span class="tip-link">点击查看逐 PE 明细 · 双击下钻该核 4 PE</span>`, ev.clientX, ev.clientY);
          } else {
            const timeLine = state.coreSubMode === 'l3_plan'
              ? `逻辑排程：t${q.tick}`
              : `起止：${fmtMs3(q.a)} – ${fmtMs3(q.z)} (跨度 ${fmtDuration(q.z - q.a)})`;
            showTip(`<strong>${l3TaskLabel(t)} ${t.info?.name || ''}</strong>位置：D${state.dev}/C${pad2(q.c)}/B${q.b}\n${timeLine}<span class="tip-link">点击锁定查看依赖与完成字 · 双击下钻该核 4 PE</span>`, ev.clientX, ev.clientY);
          }
        } else hideTip();
        return;
      }
      if (swimDrag) {
        swimDrag.nowX = clamp(pt.x, swimGeom.L, swimGeom.R);
        if (!swimDrag.moved && Math.abs(swimDrag.nowX - swimDrag.sx) > 4) {
          swimDrag.moved = true;
          swimCanvas.classList.add(swimDrag.mode === 'zoom' ? 'is-zooming' : 'is-panning');
        }
        if (swimDrag.moved && swimDrag.mode === 'pan') {
          const dt = (swimDrag.nowX - swimDrag.sx) / swimGeom.scale;
          const span = swimDrag.origHigh - swimDrag.origLow;
          state.low = clamp(Math.round(swimDrag.origLow - dt), 0, cur.totalNs - span);
          state.high = state.low + span;
          renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
        } else renderSwimlaneOverlay();
        return;
      }

      swimHoverPt = pt;
      const target = hitHeaderTarget(pt.x, pt.y);
      if ((target?.type !== swimHoverTarget?.type) || (target?.dev !== swimHoverTarget?.dev) || (target?.core !== swimHoverTarget?.core)) {
        swimHoverTarget = target;
        swimCanvas.classList.toggle('is-pointer', Boolean(target));
        renderSwimlane();
      }
      if (target) {
        if (swimHoverEvent) { swimHoverEvent = null; state.hover = null; renderPhaseRibbon(); renderSequenceRail(); renderSwimlane(); }
        if (target.type === 'dev') showTip(`<strong>Device ${target.dev} (R${target.dev})</strong>30 Cores · 120 PE 泳道<span class="tip-link">点击进入单设备 30 Core 视图</span>`, ev.clientX, ev.clientY);
        else if (target.type === 'core') showTip(`<strong>Device ${target.dev} / C${pad2(target.core)} (c${target.dev * 30 + target.core})</strong>4 条 PE 执行轨<span class="tip-link">点击进入 4 PE 细线</span>`, ev.clientX, ev.clientY);
        else hideTip();
        return;
      }

      // Check hover on Sync Barrier badge/line first when Sync overlay is active
      const bHit = hitBarrier(pt.x, pt.y);
      const nextBIdx = bHit ? bHit.index : -1;
      if (nextBIdx !== state.hoveredBarrierIndex) {
        state.hoveredBarrierIndex = nextBIdx;
        swimCanvas.classList.toggle('is-pointer', Boolean(bHit));
        renderSwimlaneOverlay();
      }
      if (bHit) {
        showTip(buildBarrierTipHtml(bHit), ev.clientX, ev.clientY);
        return;
      }

      const hit = hitSwimlane(pt.x, pt.y);
      if (hit !== swimHoverEvent) {
        swimHoverEvent = hit;
        state.hover = hit ? { source: 'swimlane', phaseIds: new Set([cur.layer.names[hit[7]]]), kernelIds: new Set([hit[6]]), event: hit } : null;
        renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
      } else renderSwimlaneOverlay();

      if (hit) {
        const [t, len, lane, , task, block, kid, group] = hit;
        const pid = cur.layer.names[group], ps = cur.phaseById.get(pid);
        const d = Math.floor(lane / 120), c = Math.floor((lane % 120) / 4), pe = lane % 4;
        const hasL3 = swimGeom.floor === 0 && Boolean(findLevel3MatchForEvent(hit));
        const actionHint = hasL3
          ? '点击锁定并联动左侧算子 · 含 L3 等待拆解（双击下钻 Core 诊断）'
          : `点击锁定并联动左侧算子${swimGeom.floor < 2 ? ' · 双击下钻该核' : ''}`;
        showTip(`<strong>L${cur.layer.layer} · ${cur.kernelRawName(kid)}</strong>阶段：${ps?.shortLabel || pid} (K${kid})\n位置：D${d}/C${pad2(c)}/PE${pe} (物理核 c${d * 30 + c})\n任务：Task ${task} · Block ${block}\n起点：${fmtMs3(t)} · 持续：${fmtDuration(len)}<span class="tip-link">${actionHint}</span>`, ev.clientX, ev.clientY);
      } else hideTip();
    });

    swimCanvas.addEventListener('pointerleave', () => {
      swimHoverPt = null; swimHoverEvent = null;
      if (swimHoverTarget) { swimHoverTarget = null; swimCanvas.classList.remove('is-pointer'); }
      if (!swimDrag) { state.hover = null; hideTip(); renderPhaseRibbon(); renderSequenceRail(); renderSwimlane(); }
    });

    swimCanvas.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      const pt = ptrPos(ev);
      const target = hitHeaderTarget(pt.x, pt.y);
      if (target) {
        hideTip();
        if (target.type === 'dev') setHardwareLevel(target.dev, -1);
        else if (target.type === 'core') setHardwareLevel(target.dev, target.core);
        else if (target.type === 'up') stepUpHardwareFloor();
        return;
      }
      if (isL3Mode()) {
        if (!l3Geom || pt.x < l3Geom.L || pt.x > l3Geom.R || pt.y < 24) return;
        hideTip();
        swimCanvas.setPointerCapture(ev.pointerId);
        swimDrag = { mode: (ev.shiftKey || pt.y < l3Geom.Y) ? 'zoom' : 'pan', sx: pt.x, sy: pt.y, nowX: pt.x, origLow: state.l3Low, origHigh: state.l3High, moved: false };
        return;
      }
      if (pt.x < swimGeom.L || pt.x > swimGeom.R) return;
      hideTip();
      swimCanvas.setPointerCapture(ev.pointerId);
      swimDrag = { mode: (ev.shiftKey || pt.y < swimGeom.Y) ? 'zoom' : 'pan', sx: pt.x, sy: pt.y, nowX: pt.x, origLow: state.low, origHigh: state.high, moved: false };
    });

    swimCanvas.addEventListener('pointerup', () => {
      if (!swimDrag) return;
      const d = swimDrag; swimDrag = null;
      swimCanvas.classList.remove('is-panning', 'is-zooming');
      if (isL3Mode()) {
        if (d.moved && d.mode === 'zoom' && l3Geom?.isReal) {
          const toT = px => Math.round(l3Geom.minV + (px - l3Geom.L) / l3Geom.scale);
          const a = toT(Math.min(d.sx, d.nowX)), b = toT(Math.max(d.sx, d.nowX));
          if (b - a > 1000) {
            state.l3Low = clamp(a, l3Geom.extent[0], l3Geom.extent[1] - 1000);
            state.l3High = clamp(b, state.l3Low + 1000, l3Geom.extent[1]);
            renderSequenceRail(); renderSwimlane();
          }
        } else if (!d.moved) {
          const hit = hitL3Box(d.sx, d.sy);
          if (hit) {
            state.l3Tab = 'block';
            focusL3Block(hit.t.id, hit.q.b, undefined, { zoomToBlock: false, notifyOp: true });
          }
        }
        return;
      }
      if (d.moved && d.mode === 'zoom') {
        focusTimeRange(xToTime(Math.min(d.sx, d.nowX)), xToTime(Math.max(d.sx, d.nowX)), 0);
        renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
      } else if (!d.moved) {
        const bHit = hitBarrier(d.sx, d.sy);
        if (bHit) { selectBarrier(bHit); return; }
        const hit = hitSwimlane(d.sx, d.sy);
        if (hit) { state.activeBarrierIndex = -1; selectKernel(hit[6], { zoomToKernel: false, event: hit }); }
        else { state.activeBarrierIndex = -1; clearSelection(); }
      }
    });

    swimCanvas.addEventListener('dblclick', ev => {
      const pt = ptrPos(ev);
      if (hitHeaderTarget(pt.x, pt.y)) return;
      if (isL3Mode()) {
        const hit = hitL3Box(pt.x, pt.y);
        if (hit) {
          // Double-click a Core block in Floor 1 -> drill down to that Core's 4 PE lines (Floor 2)
          setHardwareLevel(state.dev, hit.q.c);
          return;
        }
        if (l3Geom?.isReal) {
          state.l3Low = l3Geom.extent[0];
          state.l3High = l3Geom.extent[1];
          renderSequenceRail(); renderSwimlane();
        }
        return;
      }
      const row = swimGeom.rows.find(r => r.thin ? Math.abs(pt.y - r.railY) <= 22 : (pt.y >= r.y && pt.y < r.y + r.h));
      if (!row) return;
      const hit = hitSwimlane(pt.x, pt.y);
      if (state.dev < 0) {
        if (hit && findLevel3MatchForEvent(hit)) {
          drillDownEventToCore(hit);
          return;
        }
        state.coreSubMode = 'pe_raw';
        setHardwareLevel(row.dev, -1);
      } else if (state.core < 0) {
        setHardwareLevel(row.dev, row.core);
        if (hit) { const m = Math.max(12000, hit[1] * 2.2); focusTimeRange(hit[0] - m, hit[0] + hit[1] + m, 0); }
      } else setHardwareLevel(state.dev, -1);
      refreshAll();
    });

    const zoomSwim = (factor, anchorFrac = 0.5) => {
      if (isL3Mode()) {
        if (!l3Geom?.isReal) return;
        const [eLo, eHi] = l3Geom.extent;
        const span = state.l3High - state.l3Low, anchor = state.l3Low + anchorFrac * span;
        const nextSpan = clamp(Math.round(span * factor), 2000, eHi - eLo);
        state.l3Low = clamp(Math.round(anchor - (anchor - state.l3Low) * (nextSpan / span)), eLo, eHi - nextSpan);
        state.l3High = state.l3Low + nextSpan;
        renderSequenceRail(); renderSwimlane();
        return;
      }
      const span = state.high - state.low, anchor = state.low + anchorFrac * span;
      const nextSpan = clamp(Math.round(span * factor), 2000, cur.totalNs);
      state.low = clamp(Math.round(anchor - (anchor - state.low) * (nextSpan / span)), 0, cur.totalNs - nextSpan);
      state.high = state.low + nextSpan;
      renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
    };
    swimCanvas.addEventListener('wheel', ev => {
      ev.preventDefault();
      const pt = ptrPos(ev);
      zoomSwim(ev.deltaY > 0 ? 1.32 : 1 / 1.32, clamp((pt.x - swimGeom.L) / Math.max(1, swimGeom.R - swimGeom.L), 0, 1));
    }, { passive: false });

    syncBtn.addEventListener('click', () => {
      state.showSync = !state.showSync;
      if (!state.showSync) { state.activeBarrierIndex = -1; state.hoveredBarrierIndex = -1; }
      syncBtn.setAttribute('aria-pressed', String(state.showSync));
      renderSwimlaneOverlay();
    });
    gapBtn.addEventListener('click', () => { state.gapMenuOpen = !state.gapMenuOpen; renderGapDropdown(); });
    gapClearBtn.addEventListener('click', () => clearSelection());
    q('zoom-out').addEventListener('click', () => zoomSwim(1.5));
    q('zoom-in').addEventListener('click', () => zoomSwim(1 / 1.5));
    layerSelectEl.addEventListener('change', () => {
      const layerNum = Number(layerSelectEl.value);
      switchCaptureLayer(layerNum, `L${layerNum}`, true);
      if (callbacks.onSelectLayer) callbacks.onSelectLayer(`L${layerNum}`);
    });
    devSelectEl.addEventListener('change', () => {
      const dev = Number(devSelectEl.value);
      setHardwareLevel(dev, -1);
    });
    coreSelectEl.addEventListener('change', () => {
      const core = Number(coreSelectEl.value);
      setHardwareLevel(state.dev >= 0 ? state.dev : state.lastDev, core);
    });
    coreSubSelectEl.addEventListener('change', () => {
      const next = coreSubSelectEl.value;
      if (next === state.coreSubMode) return;
      state.coreSubMode = next;
      if (next !== 'pe_raw') ensureL3Selection(true);
      refreshAll();
    });
    l3PeakWaitBtn.addEventListener('click', () => focusL3Peak('wait'));
    l3PeakGroupBtn.addEventListener('click', () => focusL3Peak('group'));
    bannerDrillCoreBtn.addEventListener('click', () => {
      if (state.selection?.event) drillDownEventToCore(state.selection.event);
    });
    if (bannerAiBtn) {
      bannerAiBtn.addEventListener('click', () => {
        const prompt = buildSelectionAiPrompt();
        if (prompt && callbacks.onAskAi) callbacks.onAskAi(prompt);
      });
    }
    if (gapAiFab) {
      gapAiFab.addEventListener('click', ev => {
        ev.stopPropagation();
        const g = state.activeGapIndex >= 0 ? cur.gapEntries[state.activeGapIndex] : null;
        if (g && callbacks.onAskAi) callbacks.onAskAi(buildGapAiPrompt(g));
      });
    }
    q('fit').addEventListener('click', () => {
      if (isL3Mode()) {
        if (l3Geom?.isReal) { state.l3Low = l3Geom.extent[0]; state.l3High = l3Geom.extent[1]; renderSequenceRail(); renderSwimlane(); }
        return;
      }
      state.low = 0; state.high = cur.totalNs; renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
    });
    // Click / drag on bottom sequence rail to scrub & locate time window in both 480-PE and L3 Core modes
    let seqScrubbing = false;
    const scrubSeqAt = clientX => {
      const rect = seqTrackEl.getBoundingClientRect();
      if (!rect.width) return;
      const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
      if (isL3Mode()) {
        if (!l3Geom?.isReal) return;
        const [eLo, eHi] = l3Geom.extent;
        const span = state.l3High - state.l3Low;
        const center = eLo + frac * (eHi - eLo);
        state.l3Low = clamp(Math.round(center - span / 2), eLo, eHi - span);
        state.l3High = state.l3Low + span;
        renderSequenceRail(); renderSwimlane();
      } else {
        const span = state.high - state.low;
        const center = frac * cur.totalNs;
        state.low = clamp(Math.round(center - span / 2), 0, cur.totalNs - span);
        state.high = state.low + span;
        renderPhaseRibbon(); renderSequenceRail(); renderSwimlane();
      }
    };
    seqTrackEl.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 || ev.target !== seqTrackEl) return;
      seqScrubbing = true;
      seqTrackEl.setPointerCapture(ev.pointerId);
      scrubSeqAt(ev.clientX);
    });
    seqTrackEl.addEventListener('pointermove', ev => { if (seqScrubbing) scrubSeqAt(ev.clientX); });
    seqTrackEl.addEventListener('pointerup', () => { seqScrubbing = false; });
    seqTrackEl.addEventListener('pointercancel', () => { seqScrubbing = false; });
    q('banner-clear').addEventListener('click', () => clearSelection());
    bannerSpatialBtn.addEventListener('click', () => {
      if (!callbacks.onJumpSpatial) return;
      if (state.selection?.source === 'l3_block') {
        callbacks.onJumpSpatial({ dev: state.selection.l3Dev, core: state.selection.l3Core });
      } else if (state.core >= 0) callbacks.onJumpSpatial({ dev: state.dev, core: state.core });
      else if (state.selection?.event) {
        const lane = state.selection.event[2];
        callbacks.onJumpSpatial({ dev: Math.floor(lane / 120), core: Math.floor((lane % 120) / 4) });
      }
    });
    jumpExactBtn.addEventListener('click', () => callbacks.onSelectLayer && callbacks.onSelectLayer(`L${cur.layer.layer}`));

    const ro = new ResizeObserver(() => { renderSwimlane(); placeGapMenu(); });
    ro.observe(swimCanvas.parentElement || swimCanvas);

    syncLayerMetricsDom();
    refreshAll();

    return {
      selectOperator,
      setComparison(next){comparison=next;renderDiagStrip();},
      toggleBanner,
      selectGap,
      focusCoreSkew,
      focusSerializationTask,
      clearSelection,
      setHardwareLevel: (d, c, focusPe = -1) => setHardwareLevel(d, c, { notify: false, focusPe }),
      getHardwareLevel: () => ({ dev: state.dev, core: state.core }),
      setLayerContext(layerId, layerFamily) {
        const num = layerId && /^L(\d+)$/.test(layerId) ? Number(layerId.slice(1)) : null;
        const exact = num != null ? allLayers.find(l => l.layer === num) : null;
        const targetNum = exact
          ? exact.layer
          : (FAMILY_TO_CAPTURE_LAYER[layerFamily] ?? 0);
        const reqId = layerId || '__MODEL__';
        if (targetNum !== cur.layer.layer || reqId !== state.requestedLayerId) {
          switchCaptureLayer(targetNum, reqId, targetNum !== cur.layer.layer);
        }
      },
      getCurrentCaptureInfo: () => ({
        layer: cur.layer.layer,
        label: cur.layer.label,
        exact: state.requestedLayerId === `L${cur.layer.layer}`,
        requestedLayerId: state.requestedLayerId,
        capturedLayers: allLayers.map(l => `L${l.layer}`)
      }),
      resize() { requestAnimationFrame(() => renderSwimlane()); },
    };
  }

  global.WseSwimlanePanel = {
    mount,
    FAMILY_TO_CAPTURE_LAYER,
    OP_TO_CAPTURE,
    GAP_CAUSES,
    getLayerDiagnostics,
    getCorePeProfile,
  };
})(window);
