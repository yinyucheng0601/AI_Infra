/* WSE Atlas Unified Rule Engine
 * Consolidates production validation & diagnostic rules from:
 *  - repo/wse-ide: viewer/analysis.js, viewer/runtime.js, viewer/import.js, viewer/communication.js
 *  - repo/wse-kernel-lib: golden/tolerances.py, golden/predecessor_status.py,
 *                         deploykit/core/plan.py & scope.py, tools/dsv41_audit.py
 *
 * Evaluates both built-in workspace data and user-uploaded real artifacts
 * (wse-deployment v1, wse-trace v1, verification.json, metrics.json, accepted-for-handoff.json,
 *  model/deploy/hardware/capture).
 */
(function (global) {
  'use strict';

  // ==================== Tolerance Rules (ported from wse-kernel-lib/examples/dsv41/golden/tolerances.py) ====================
  const TOLERANCE_RULES = {
    EXACT:            { method: 'exact',    atol: 0,    rtol: 0,        maxErrorRatio: 0,    source: 'tolerances.py::EXACT' },
    HC_PRE_Y:         { method: 'reldiff',  diffThd: 4e-3, pctThd: 0.02,                     source: 'tolerances.py::HC_PRE_Y' },
    HC_PRE_POST:      { method: 'reldiff',  diffThd: 1e-4, pctThd: 5e-3,                     source: 'tolerances.py::HC_PRE_POST' },
    GATE_WEIGHT:      { method: 'allclose', atol: 1e-3, rtol: 1e-2,     maxErrorRatio: 0,    source: 'tolerances.py::GATE_WEIGHT' },
    QKV:              { method: 'allclose', atol: 1e-2, rtol: 1 / 128,  maxErrorRatio: 5e-3, source: 'tolerances.py::QKV' },
    INDEX_WEIGHTS:    { method: 'allclose', atol: 3e-3, rtol: 1 / 128,  maxErrorRatio: 0,    source: 'tolerances.py::INDEX_WEIGHTS' },
    SPARSE_ATTENTION: { method: 'allclose', atol: 3e-3, rtol: 0.03,     maxErrorRatio: 0,    source: 'tolerances.py::SPARSE_ATTENTION' },
    WO:               { method: 'allclose', atol: 3e-3, rtol: 1 / 128,  maxErrorRatio: 0,    source: 'tolerances.py::WO' },
    ATTN_RESIDUAL:    { method: 'reldiff',  diffThd: 1e-2, pctThd: 0.05,                     source: 'tolerances.py::ATTN_RESIDUAL' },
    MOE_OUTPUT:       { method: 'allclose', atol: 1e-2, rtol: 1e-2,     maxErrorRatio: 1e-2, source: 'tolerances.py::MOE_OUTPUT' },
    LAYER_OUTPUT:     { method: 'allclose', atol: 1e-2, rtol: 1e-2,     maxErrorRatio: 1e-2, source: 'tolerances.py::LAYER_OUTPUT' },
    FFN_RESULT:       { method: 'result',   diffThd: 2e-3, pctThd: 1e-2, nrmsLimit: 0.008,   source: 'tolerances.py::FFN_RESULT' },
    O_PROJECTION:     { method: 'allclose', atol: 1e-2, rtol: 1 / 128,  maxErrorRatio: 5e-3, source: 'tolerances.py::O_PROJECTION' },
    PARTIAL_ROPE:     { method: 'reldiff',  diffThd: 1e-4, pctThd: 5e-4, maxDiffHd: 1e-4,    source: 'tolerances.py::PARTIAL_ROPE' }
  };

  const CLOCK_SCALE_NS = { ns: 1, us: 1000, ms: 1000000, s: 1000000000 };

  function toNum(v, fallback = NaN) {
    if (v === undefined || v === null || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function isPowerOfTwo(n) {
    return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
  }

  // Exact interval union (ported from wse-kernel-lib/tools/dsv41_audit.py::union_bytes)
  function unionBytes(intervals) {
    const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
    let total = 0;
    let end = 0;
    for (const [start, size] of sorted) {
      if (size <= 0) continue;
      const hi = start + size;
      total += Math.max(0, hi - Math.max(end, start));
      if (hi > end) end = hi;
    }
    return total;
  }

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GiB`;
    if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(2)} MiB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1)} KiB`;
    return `${n} B`;
  }

  function fmtRate(val, unit) {
    if (!Number.isFinite(val)) return '—';
    if (unit === 'byte/s') {
      if (val >= 1e9) return `${(val / 1e9).toFixed(2)} GB/s`;
      if (val >= 1e6) return `${(val / 1e6).toFixed(2)} MB/s`;
      return `${val.toFixed(0)} B/s`;
    }
    if (val >= 1e9) return `${(val / 1e9).toFixed(2)} Gops/s`;
    if (val >= 1e6) return `${(val / 1e6).toFixed(2)} Mops/s`;
    return `${val.toFixed(0)} op/s`;
  }

  function inferToleranceRule(name) {
    const s = String(name || '').toLowerCase();
    if (/route|index|id|pos|slot|table|mask|code/.test(s)) return { key: 'EXACT', ...TOLERANCE_RULES.EXACT };
    if (/gate|rw/.test(s)) return { key: 'GATE_WEIGHT', ...TOLERANCE_RULES.GATE_WEIGHT };
    if (/rope/.test(s)) return { key: 'PARTIAL_ROPE', ...TOLERANCE_RULES.PARTIAL_ROPE };
    if (/hc_pre|pre_mix/.test(s)) return { key: 'HC_PRE_Y', ...TOLERANCE_RULES.HC_PRE_Y };
    if (/qkv|query|window|kv/.test(s)) return { key: 'QKV', ...TOLERANCE_RULES.QKV };
    if (/swa|sparse|attn|ctx/.test(s)) return { key: 'SPARSE_ATTENTION', ...TOLERANCE_RULES.SPARSE_ATTENTION };
    if (/wo|projected/.test(s)) return { key: 'WO', ...TOLERANCE_RULES.WO };
    if (/ffn|shared|routed|down|expert/.test(s)) return { key: 'FFN_RESULT', ...TOLERANCE_RULES.FFN_RESULT };
    if (/moe/.test(s)) return { key: 'MOE_OUTPUT', ...TOLERANCE_RULES.MOE_OUTPUT };
    return { key: 'LAYER_OUTPUT', ...TOLERANCE_RULES.LAYER_OUTPUT };
  }

  // ==================== 1. wse-ide v1 Deployment Rules (IDE-MEM-01, KL-DEP-01) ====================
  function evaluateIdeDeployment(bundle, filename, actions) {
    const findings = [];
    if (!bundle || bundle.format !== 'wse-deployment') return findings;

    const hw = bundle.parts?.hardware;
    const pl = bundle.parts?.placement;
    const memById = new Map((hw?.memory || []).map(m => [m.id, m]));
    const disabledNodes = new Set((hw?.nodes || []).filter(n => n.enabled === false || n.disabled === true).map(n => n.id));
    const cases = pl?.cases || [];

    for (const c of cases) {
      const allocs = c.allocations || [];
      const views = c.views || [];
      const allocById = new Map(allocs.map(a => [a.id, a]));

      // Group allocations by memory region
      const byMem = new Map();
      for (const a of allocs) {
        const base = toNum(a.base, 0);
        const bytes = toNum(a.bytes, 0);
        if (!byMem.has(a.memory)) byMem.set(a.memory, []);
        byMem.get(a.memory).push({ id: a.id, base, bytes, alignment: toNum(a.alignment, NaN) });

        // KL-DEP-01a: Alignment power-of-two check (deploykit/core/plan.py)
        if (Number.isFinite(toNum(a.alignment, NaN)) && !isPowerOfTwo(toNum(a.alignment))) {
          findings.push({
            id: `dep-align-${c.id}-${a.id}`,
            ruleId: 'KL-DEP-01',
            domain: 'memory',
            severity: 'error',
            evidenceKind: 'static',
            category: '对齐约束违规',
            badge: `align=${a.alignment}`,
            title: `Case ${c.id} · 分配 ${a.id} 对齐值非 2 的幂`,
            desc: `存储区 ${a.memory} 上的分配 ${a.id} 声明 alignment=${a.alignment}，违反 deploykit 对齐必须为 2 的幂的硬约束。`,
            source: `${filename} · KL-DEP-01 · ${c.id}/${a.id}`,
            cta: '查看芯片存储 →',
            action: actions?.openChipSram
          });
        }
      }

      // IDE-MEM-01: Static distinct physical capacity vs capacityB (wse-ide/viewer/analysis.js)
      // KL-DEP-01b: Independent allocation overlap detection
      for (const [memId, list] of byMem.entries()) {
        const mem = memById.get(memId);
        const intervals = list.map(x => [x.base, x.bytes]);
        const distinctReserved = unionBytes(intervals);
        const cap = mem && mem.capacityB !== undefined ? toNum(mem.capacityB, NaN) : NaN;

        if (Number.isFinite(cap) && distinctReserved > cap) {
          const shortfall = distinctReserved - cap;
          findings.push({
            id: `ide-mem-shortfall-${c.id}-${memId}`,
            ruleId: 'IDE-MEM-01',
            domain: 'memory',
            severity: 'error',
            evidenceKind: 'static',
            category: '物理容量超限',
            badge: `超 ${fmtBytes(shortfall)}`,
            title: `${memId} (${mem.owner || mem.domain || 'SRAM'}) 物理去重占用超出容量上限`,
            desc: `Case ${c.id} 在 ${memId} 物理去重占用 ${fmtBytes(distinctReserved)}，超出可用容量 ${fmtBytes(cap)}（Shortfall ${fmtBytes(shortfall)}）。`,
            source: `${filename} · IDE-MEM-01 · ${memId}`,
            cta: '定位芯片 SRAM →',
            action: () => actions?.openChipCore?.(mem.owner)
          });
        }

        // Check pairwise overlap of distinct allocations
        const sorted = [...list].sort((a, b) => a.base - b.base);
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1];
          const curr = sorted[i];
          if (curr.base < prev.base + prev.bytes) {
            const overlap = Math.min(prev.base + prev.bytes, curr.base + curr.bytes) - curr.base;
            findings.push({
              id: `dep-overlap-${c.id}-${memId}-${prev.id}-${curr.id}`,
              ruleId: 'KL-DEP-01',
              domain: 'memory',
              severity: 'error',
              evidenceKind: 'static',
              category: '核内地址重叠',
              badge: `重叠 ${fmtBytes(overlap)}`,
              title: `${memId} 独立分配 ${prev.id} 与 ${curr.id} 物理区间踩踏`,
              desc: `${prev.id} [${prev.base}, ${prev.base + prev.bytes}) 与 ${curr.id} [${curr.base}, ${curr.base + curr.bytes}) 重叠 ${fmtBytes(overlap)}。`,
              source: `${filename} · KL-DEP-01 · ${memId}`,
              cta: '定位冲突核 →',
              action: () => actions?.openChipCore?.(mem?.owner)
            });
            break;
          }
        }
      }

      // KL-DEP-01c: View bounds overflow
      for (const v of views) {
        const alloc = allocById.get(v.allocation);
        if (!alloc) continue;
        const off = toNum(v.offset, 0);
        const bytes = toNum(v.bytes, 0);
        const aBytes = toNum(alloc.bytes, 0);
        if (off < 0 || off + bytes > aBytes) {
          findings.push({
            id: `dep-view-oob-${c.id}-${v.id}`,
            ruleId: 'KL-DEP-01',
            domain: 'memory',
            severity: 'error',
            evidenceKind: 'static',
            category: '视图越界',
            badge: `越界 ${fmtBytes(off + bytes - aBytes)}`,
            title: `视图 ${v.id} 超出宿主分配 ${alloc.id} 边界`,
            desc: `视图区间 [${off}, ${off + bytes}) 超出 ${alloc.id} 总大小 ${fmtBytes(aBytes)}。`,
            source: `${filename} · KL-DEP-01 · view/${v.id}`,
            cta: '检查存储布局 →',
            action: actions?.openChipSram
          });
        }
      }

      // Disabled core binding check (wse-ide F24)
      if (disabledNodes.size) {
        for (const asg of (c.assignments || [])) {
          const hit = [...(asg.workers || []), ...(asg.outputs || [])].filter(id => disabledNodes.has(id));
          if (hit.length) {
            findings.push({
              id: `ide-disabled-core-${c.id}-${asg.id}`,
              ruleId: 'KL-DEP-01',
              domain: 'contract',
              severity: 'error',
              evidenceKind: 'static',
              category: '禁用核绑定',
              badge: `${hit.length} 核已禁用`,
              title: `算子 ${asg.operation} 绑定了已禁用的物理核`,
              desc: `Assignment ${asg.id} 将工作/输出映射到禁用核：${[...new Set(hit)].join(', ')}。`,
              source: `${filename} · F24 · ${asg.id}`,
              cta: '定位芯片核 →',
              action: () => actions?.openChipCore?.(hit[0])
            });
          }
        }
      }
    }

    // Evaluate embedded traces inside complete.json
    if (Array.isArray(bundle.traces)) {
      for (const tr of bundle.traces) {
        findings.push(...evaluateIdeTrace(tr, `${filename}#trace:${tr.run || '0'}`, bundle, actions));
      }
    }

    return findings;
  }

  // ==================== 2. wse-ide v1 Trace & Bottleneck Rules (IDE-TRC-01, IDE-ANA-01, IDE-ANA-02) ====================
  function evaluateIdeTrace(trace, filename, deploymentBundle, actions) {
    const findings = [];
    if (!trace || trace.format !== 'wse-trace') return findings;

    // IDE-TRC-01: Revision / Deployment identity mismatch (wse-ide F6)
    if (deploymentBundle && (
      (trace.deployment && deploymentBundle.deployment && trace.deployment !== deploymentBundle.deployment) ||
      (trace.revision && deploymentBundle.revision && trace.revision !== deploymentBundle.revision)
    )) {
      findings.push({
        id: `ide-trc-rev-${trace.run || filename}`,
        ruleId: 'IDE-TRC-01',
        domain: 'contract',
        severity: 'error',
        evidenceKind: 'measured',
        category: 'Trace 版本冲突',
        badge: `${trace.revision || '?'} ≠ ${deploymentBundle.revision || '?'}`,
        title: `Trace (${trace.run || filename}) 与当前部署版本不匹配`,
        desc: `Trace 声明 ${trace.deployment}@${trace.revision}，当前部署为 ${deploymentBundle.deployment}@${deploymentBundle.revision}，已禁止用于派生速率统计。`,
        source: `${filename} · IDE-TRC-01`,
        cta: '打开上传契约检查 →',
        action: actions?.openUploadModal
      });
      return findings;
    }

    const clockById = new Map((trace.clocks || []).map(c => [c.id, c]));
    const events = trace.events || [];
    const eventById = new Map(events.map(e => [e.id, e]));
    const matchedCase = deploymentBundle?.parts?.placement?.cases?.find(c => c.id === trace.case)
      || deploymentBundle?.parts?.placement?.cases?.[0]
      || null;
    const validOps = new Set((deploymentBundle?.parts?.model?.operations || []).map(o => o.id));
    const transfersById = new Map((matchedCase?.transfers || []).map(t => [t.id, t]));
    const baselines = matchedCase?.baselines || [];

    let unmatchedCount = 0;
    let missingEvidenceCount = 0;

    for (const ev of events) {
      if (validOps.size && ev.operation && !validOps.has(ev.operation)) {
        unmatchedCount++;
        continue;
      }
      const clk = clockById.get(ev.clock);
      const scaleNs = clk ? (CLOCK_SCALE_NS[clk.unit] || 1) : NaN;
      const start = toNum(ev.start, NaN);
      const end = toNum(ev.end, NaN);
      const durNs = (Number.isFinite(scaleNs) && Number.isFinite(start) && Number.isFinite(end)) ? (end - start) * scaleNs : NaN;

      // IDE-ANA-01: Throughput vs Baseline & Evidence Gap (wse-ide/viewer/analysis.js)
      const isCompute = ev.kind === 'compute';
      const plan = ev.transfer ? transfersById.get(ev.transfer) : null;
      const numerator = isCompute ? toNum(ev.workOps, NaN) : toNum(plan?.plannedB ?? ev.observedB, NaN);
      const activeNs = isCompute ? (ev.busyTicks !== undefined ? toNum(ev.busyTicks, NaN) * scaleNs : NaN) : durNs;

      if (!Number.isFinite(numerator) || !Number.isFinite(activeNs) || activeNs <= 0) {
        missingEvidenceCount++;
      } else {
        const unit = isCompute ? 'op/s' : 'byte/s';
        const rate = (numerator * 1e9) / activeNs;
        const bl = baselines.find(b =>
          b.kind === ev.kind &&
          (!b.resource || b.resource === ev.resource) &&
          (!b.operation || b.operation === ev.operation) &&
          (!b.metric || b.metric === unit)
        );
        if (bl && Number(bl.value) > 0) {
          const sharePct = (rate / Number(bl.value)) * 100;
          if (sharePct < 75) {
            findings.push({
              id: `ide-ana-rate-${ev.id}`,
              ruleId: 'IDE-ANA-01',
              domain: ev.kind === 'transfer' ? 'comm' : 'timeline',
              severity: sharePct < 45 ? 'error' : 'warn',
              evidenceKind: plan ? 'estimated' : 'measured',
              category: ev.kind === 'transfer' ? '传输速率瓶颈' : (isCompute ? '算力利用率偏低' : '访存带宽瓶颈'),
              badge: `${sharePct.toFixed(0)}% 基线`,
              title: `${ev.operation} (${ev.resource}) 实测速率仅达参考基线 ${sharePct.toFixed(1)}%`,
              desc: `事件 ${ev.id} 速率 ${fmtRate(rate, unit)}（参考基线 ${bl.id}: ${fmtRate(Number(bl.value), unit)}），持续 ${(activeNs / 1000).toFixed(2)} µs。`,
              source: `${filename} · IDE-ANA-01 · event/${ev.id}`,
              cta: '打开泳道核查 →',
              action: actions?.openSwimlane
            });
          }
        }
      }

      // IDE-ANA-02: Dependency Wait & Clock Domain check (wse-ide/viewer/analysis.js::analysisWait)
      if (ev.wait?.event) {
        const pred = eventById.get(ev.wait.event);
        if (pred) {
          const pClk = clockById.get(pred.clock);
          const cross = pClk && clk && pClk.id !== clk.id;
          if (cross && (!pClk.domain || pClk.domain !== clk.domain || pClk.originNs === undefined || clk.originNs === undefined)) {
            findings.push({
              id: `ide-wait-clk-${ev.id}`,
              ruleId: 'IDE-ANA-02',
              domain: 'contract',
              severity: 'warn',
              evidenceKind: 'measured',
              category: '时钟域缺失',
              badge: `${pClk.id} ↔ ${clk.id}`,
              title: `事件 ${ev.id} 跨时钟域等待 ${pred.id} 缺少对齐原点`,
              desc: `时钟 ${pClk.id} 与 ${clk.id} 缺少公共 domain 或 originNs，无法计算可信等待时长。`,
              source: `${filename} · IDE-ANA-02 · event/${ev.id}/wait`,
              cta: '打开泳道检查 →',
              action: actions?.openSwimlane
            });
          } else if (pClk && clk) {
            const pScale = CLOCK_SCALE_NS[pClk.unit] || 1;
            const pEnd = toNum(pred.end, 0) * pScale;
            const pStart = toNum(pred.start, 0) * pScale;
            const release = toNum(ev.start, 0) * scaleNs;
            const since = toNum(ev.wait.since, 0) * scaleNs;
            const waitOverlap = release - Math.max(since, pStart);
            if (release === pEnd && waitOverlap > 0 && Number.isFinite(durNs) && durNs > 0 && waitOverlap / (waitOverlap + durNs) >= 0.35) {
              const waitPct = ((waitOverlap / (waitOverlap + durNs)) * 100).toFixed(0);
              findings.push({
                id: `ide-wait-stall-${ev.id}`,
                ruleId: 'IDE-ANA-02',
                domain: 'timeline',
                severity: 'warn',
                evidenceKind: 'measured',
                category: '前驱同步等待',
                badge: `等待占 ${waitPct}%`,
                title: `${ev.operation} (${ev.id}) 等待前驱 ${pred.id} 耗时 ${(waitOverlap / 1000).toFixed(2)} µs`,
                desc: `等待区间与前驱 ${pred.operation} (${pred.kind}) 重叠 ${(waitOverlap / 1000).toFixed(2)} µs，占总周期 ${waitPct}%。`,
                source: `${filename} · IDE-ANA-02 · ${ev.id} waits ${pred.id}`,
                cta: '打开泳道定位 →',
                action: actions?.openSwimlane
              });
            }
          }
        }
      }
    }

    if (unmatchedCount > 0) {
      findings.push({
        id: `ide-trc-unmatched-${trace.run || filename}`,
        ruleId: 'IDE-TRC-01',
        domain: 'contract',
        severity: 'warn',
        evidenceKind: 'measured',
        category: 'Trace 事件未匹配',
        badge: `${unmatchedCount} 条隔离`,
        title: `${filename} 存在 ${unmatchedCount} 条未匹配当前模型算子的事件`,
        desc: '依据 wse-ide F6 契约，未匹配事件已自动隔离，不参与算子速率与瓶颈归因。',
        source: `${filename} · IDE-TRC-01`,
        cta: '打开上传清单 →',
        action: actions?.openUploadModal
      });
    }

    if (missingEvidenceCount > 0 && events.length > 0) {
      findings.push({
        id: `ide-ana-gap-${trace.run || filename}`,
        ruleId: 'IDE-ANA-01',
        domain: 'contract',
        severity: 'info',
        evidenceKind: 'measured',
        category: '运行态证据缺口',
        badge: `${missingEvidenceCount}/${events.length} 缺字段`,
        title: `${filename} 有 ${missingEvidenceCount} 条事件缺少 workOps / busyTicks / observedB`,
        desc: '依据 wse-ide F7 规则，缺少分母或工作量计数的事件已扣留速率结论，避免估算失真。',
        source: `${filename} · IDE-ANA-01`,
        cta: '查看泳道原始事件 →',
        action: actions?.openSwimlane
      });
    }

    return findings;
  }

  // ==================== 3. wse-kernel-lib Verification & Metrics Rules (KL-VER-01, KL-TOL-01) ====================
  function evaluateVerificationFile(doc, filename, handoffDoc, actions) {
    const findings = [];
    if (!doc || typeof doc !== 'object') return findings;

    // Single-layer real verification.json from wse-kernel-lib
    if (doc.execution_status || doc.protocol_status || doc.application_status || doc.status) {
      const layerId = doc.layerId || doc.layer || (/L(\d+)/i.exec(filename || '') ? `L${RegExp.$1}` : 'L0');
      const execSt = String(doc.execution_status || doc.status || 'PASS').toUpperCase();
      const protoSt = String(doc.protocol_status || 'PASS').toUpperCase();
      const appSt = String(doc.application_status || doc.status || 'PASS').toUpperCase();
      const errors = Array.isArray(doc.errors) ? doc.errors : [];
      const checked = toNum(doc.elements_checked, NaN);
      const isExempt = Boolean(
        execSt === 'PASS' && protoSt === 'PASS' && appSt === 'FAIL' &&
        (handoffDoc?.disposition === 'accepted-for-handoff' && doc.execution_sha256 && handoffDoc.execution_sha256 === doc.execution_sha256 || doc.disposition === 'accepted-for-handoff')
      );

      if (execSt !== 'PASS' || protoSt !== 'PASS') {
        findings.push({
          id: `kl-ver-hard-${layerId}-${filename}`,
          ruleId: 'KL-VER-01',
          domain: 'contract',
          severity: 'error',
          evidenceKind: 'measured',
          category: execSt !== 'PASS' ? '执行阶段失败' : '交接协议失败',
          badge: `${execSt !== 'PASS' ? 'EXEC' : 'PROTO'} FAIL`,
          title: `${layerId} 验收阻断：execution=${execSt} · protocol=${protoSt}`,
          desc: errors.length ? String(errors[0]) : (doc.summary || '前置执行或协议未通过，禁止向下游层交接。'),
          source: `${filename} · KL-VER-01`,
          cta: `定位 ${layerId} →`,
          action: () => actions?.openLayerIso?.(layerId)
        });
      } else if (appSt !== 'PASS' || errors.length > 0 || (Number.isFinite(checked) && checked <= 0)) {
        findings.push({
          id: `kl-ver-num-${layerId}-${filename}`,
          ruleId: 'KL-VER-01',
          domain: 'accuracy',
          severity: isExempt ? 'warn' : 'error',
          evidenceKind: 'measured',
          category: isExempt ? '数值豁免交接' : '数值验收失败',
          badge: isExempt ? 'EXEMPT' : (errors.length ? `${errors.length} 项超差` : 'APP FAIL'),
          title: `${layerId} 数值校验未通过${isExempt ? '（已核验 accepted-for-handoff 豁免）' : ''}`,
          desc: errors.length
            ? `${String(errors[0])}${errors.length > 1 ? ` 等共 ${errors.length} 项` : ''}`
            : (Number.isFinite(checked) && checked <= 0 ? 'elements_checked <= 0，未完成有效元素验收。' : 'application_status=FAIL，请检查对应 metrics.json。'),
          source: `${filename} · KL-VER-01`,
          cta: `定位 ${layerId} 计算图 →`,
          action: () => actions?.openLayerFront?.(layerId)
        });
      }
    }
    return findings;
  }

  function evaluateMetricsFile(doc, filename, actions) {
    const findings = [];
    const rows = Array.isArray(doc) ? doc : (Array.isArray(doc?.metrics) ? doc.metrics : (Array.isArray(doc?.shards) ? doc.shards : []));
    if (!rows.length) return findings;

    const layerId = doc?.layerId || (/L(\d+)/i.exec(filename || '') ? `L${RegExp.$1}` : '未指定层');
    let failCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || typeof r !== 'object') continue;
      const name = r.tensor || r.name || r.output || r.id || `shard_${i}`;
      const rule = (r.rule && TOLERANCE_RULES[r.rule]) ? { key: r.rule, ...TOLERANCE_RULES[r.rule] } : inferToleranceRule(name);
      const nrms = toNum(r.nrms ?? r.shard_nrms, NaN);
      const maxAbs = toNum(r.max_abs_diff ?? r.max_abs ?? r.maxAbsDiff, NaN);
      const errRatio = toNum(r.error_ratio ?? r.over_ratio ?? (r.over_count != null && r.total_elements ? r.over_count / r.total_elements : NaN), NaN);

      const reasons = [];
      if (rule.method === 'exact' && ((Number.isFinite(maxAbs) && maxAbs > 0) || (Number.isFinite(errRatio) && errRatio > 0))) {
        reasons.push(`精确匹配失败 (max_abs=${maxAbs})`);
      }
      if (rule.nrmsLimit && Number.isFinite(nrms) && nrms > rule.nrmsLimit) {
        reasons.push(`NRMS ${nrms.toFixed(4)} > ${rule.nrmsLimit}`);
      }
      if (rule.pctThd != null && Number.isFinite(errRatio) && errRatio > rule.pctThd) {
        reasons.push(`超差比例 ${(errRatio * 100).toFixed(2)}% > ${(rule.pctThd * 100).toFixed(2)}%`);
      } else if (rule.maxErrorRatio != null && Number.isFinite(errRatio) && errRatio > rule.maxErrorRatio) {
        reasons.push(`超差比例 ${(errRatio * 100).toFixed(2)}% > ${(rule.maxErrorRatio * 100).toFixed(2)}%`);
      }
      if (rule.atol > 0 && Number.isFinite(maxAbs) && maxAbs > rule.atol * 10 && !reasons.length) {
        reasons.push(`MaxAbs ${maxAbs.toFixed(5)} 显著超 atol=${rule.atol}`);
      }

      if (reasons.length) {
        failCount++;
        if (failCount <= 4) {
          findings.push({
            id: `kl-tol-${layerId}-${name}-${i}`,
            ruleId: 'KL-TOL-01',
            domain: 'accuracy',
            severity: 'error',
            evidenceKind: 'measured',
            category: `容差红线 (${rule.key})`,
            badge: Number.isFinite(nrms) ? `NRMS ${nrms.toFixed(3)}` : '超容差',
            title: `${layerId} · ${name} 超出 ${rule.key} 数值容差`,
            desc: `${reasons.join('；')}（依据 ${rule.source}）${r.owner || r.core ? `，落核 ${r.owner || r.core}` : ''}。`,
            source: `${filename} · KL-TOL-01 · ${name}`,
            cta: layerId==='未指定层'?'检查上传文件':'定位计算层 →',
            action: () => actions?.openLayerFront?.(layerId, r.owner || r.core)
          });
        }
      }
    }
    return findings;
  }

  // ==================== Master Evaluate Entry ====================
  function evaluateUploadedArtifacts(uploaded, actions) {
    const findings = [];
    if (!uploaded) return findings;

    const depEntry = uploaded.ideDeployment;
    const trcEntry = uploaded.ideTrace;
    const verEntry = uploaded.verification;
    const metEntry = uploaded.metrics;
    const hofEntry = uploaded.handoff;

    const v = verEntry?.doc, h = hofEntry?.doc;
    if (v && h && (!v.execution_sha256 || h.execution_sha256 !== v.execution_sha256)) {
      findings.push({id:'handoff-mismatch',ruleId:'KL-VER-02',domain:'contract',severity:'error',
        evidenceKind:'measured',category:'交接凭证',badge:'SHA',title:'执行摘要不一致或缺失',
        desc:'凭证无法对应本次执行，未授予豁免。',source:hofEntry.file,cta:'检查上传文件',action:actions?.openUploadModal});
    }
    if (depEntry?.doc) {
      findings.push(...evaluateIdeDeployment(depEntry.doc, depEntry.file, actions));
    }
    if (trcEntry?.doc) {
      findings.push(...evaluateIdeTrace(trcEntry.doc, trcEntry.file, depEntry?.doc || null, actions));
    }
    if (verEntry?.doc) {
      findings.push(...evaluateVerificationFile(verEntry.doc, verEntry.file, hofEntry?.doc || null, actions));
    }
    if (metEntry?.doc) {
      findings.push(...evaluateMetricsFile(metEntry.doc, metEntry.file, actions));
    }

    return findings;
  }

  global.WseRuleEngine = {
    TOLERANCE_RULES,
    unionBytes,
    inferToleranceRule,
    evaluateIdeDeployment,
    evaluateIdeTrace,
    evaluateVerificationFile,
    evaluateMetricsFile,
    evaluateUploadedArtifacts
  };
})(window);
