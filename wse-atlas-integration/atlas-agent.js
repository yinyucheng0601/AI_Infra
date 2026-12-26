/* WSE Atlas Online Assistant (Copilot-style floating chat panel)
 * Grounded 100% in live loaded model graph, deployment placement, hardware specs,
 * tensor sharding rules, and WSEsim PR #3778 6-layer capture data.
 * Supports contextual @-references, actionable workspace navigation chips, and expand/dock modes.
 */
(function (global) {
  'use strict';

  const esc = v => String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  const fmtMs = ns => (ns / 1e6).toFixed(2) + ' ms';
  const fmtDur = ns => {
    if (ns >= 1e9) return (ns / 1e9).toFixed(3) + ' s';
    if (ns >= 1e6) return (ns / 1e6).toFixed(2) + ' ms';
    if (ns >= 1e3) return (ns / 1e3).toFixed(1) + ' µs';
    return Math.round(ns) + ' ns';
  };

  function analyzeCaptureLayers() {
    const multi = global.DSV41_PR3778_CAPTURE;
    const fallback = global.DSV41_L0_CAPTURE;
    const list = multi?.data?.length ? multi.data : (fallback?.layer ? [fallback.layer] : []);
    const kernels = multi?.kernels || fallback?.kernels || {};
    return list.map(ld => {
      const totalNs = ld.ns || Math.max(1, ...(ld.events || []).map(e => e[0] + e[1]));
      let longestGap = [0, 0];
      for (const g of ld.gaps || []) {
        if (g[1] - g[0] > longestGap[1] - longestGap[0]) longestGap = g;
      }
      // Phase span breakdown
      const phases = new Map();
      for (const e of ld.events || []) {
        const pid = ld.names?.[e[7]] || 'other';
        let p = phases.get(pid);
        if (!p) { p = { id: pid, start: Infinity, end: 0, count: 0 }; phases.set(pid, p); }
        if (e[0] < p.start) p.start = e[0];
        if (e[0] + e[1] > p.end) p.end = e[0] + e[1];
        p.count++;
      }
      const phaseList = [...phases.values()]
        .map(p => ({ ...p, span: Math.max(0, p.end - p.start), share: Math.max(0, p.end - p.start) / totalNs }))
        .sort((a, b) => b.span - a.span);

      // Find transition around longest gap
      let prevLabel = '起点', nextLabel = '终点';
      if (longestGap[1] > longestGap[0]) {
        let prevEv = null, nextEv = null;
        for (const e of ld.events || []) {
          const eEnd = e[0] + e[1];
          if (eEnd <= longestGap[0] + 100 && (!prevEv || eEnd > prevEv[0] + prevEv[1])) prevEv = e;
          if (e[0] >= longestGap[1] - 100 && (!nextEv || e[0] < nextEv[0])) nextEv = e;
        }
        const kName = kid => kid === 134 ? 'SWA' : (kernels[String(kid)] || `K${kid}`);
        if (prevEv) prevLabel = kName(prevEv[6]);
        if (nextEv) nextLabel = kName(nextEv[6]);
      }

      return {
        layer: ld.layer,
        id: `L${ld.layer}`,
        label: ld.label || `L${ld.layer}`,
        totalNs,
        gapCount: (ld.gaps || []).length,
        gapNs: ld.gap_ns || (ld.gaps || []).reduce((s, g) => s + (g[1] - g[0]), 0),
        longestGapNs: Math.max(0, longestGap[1] - longestGap[0]),
        longestGapTransition: `${prevLabel} → ${nextLabel}`,
        eventCount: (ld.events || []).length,
        topPhases: phaseList.slice(0, 3)
      };
    });
  }

  function findCaptureForLayer(captures, layer) {
    if (!captures.length) return { cap: null, exact: false };
    if (!layer) return { cap: captures[0], exact: false };
    const num = /^L(\d+)$/.test(layer.id) ? Number(layer.id.slice(1)) : -1;
    const exact = captures.find(c => c.layer === num);
    if (exact) return { cap: exact, exact: true };
    const map = global.WseSwimlanePanel?.FAMILY_TO_CAPTURE_LAYER || {};
    const repNum = map[layer.family] ?? 0;
    const rep = captures.find(c => c.layer === repNum) || captures[0];
    return { cap: rep, exact: false };
  }

  function resolveMentionTargets(text, ctx) {
    const { graph, layer } = ctx;
    const found = { layerId: null, opId: null, tensorId: null };
    if (!graph) return found;

    // Layer mention: L0..L39 or 第 24 层
    const lm = text.match(/\bL(\d{1,2})\b/i) || text.match(/第\s*(\d{1,2})\s*层/);
    if (lm) {
      const lid = `L${Number(lm[1])}`;
      if (graph.layers.some(l => l.id === lid)) found.layerId = lid;
    }

    const targetLayer = found.layerId
      ? graph.layers.find(l => l.id === found.layerId)
      : layer;

    if (targetLayer) {
      const lower = text.toLowerCase();
      for (const o of targetLayer.operators) {
        if (lower.includes(o.name.toLowerCase()) || new RegExp(`\\b${o.id}\\b`, 'i').test(text)) {
          found.opId = o.id;
          break;
        }
      }
      for (const o of targetLayer.operators) {
        for (const t of [...o.inputs, ...o.outputs]) {
          if (t.label && lower.includes(t.label.toLowerCase())) {
            found.tensorId = t.id;
            if (!found.opId) found.opId = o.id;
            break;
          }
        }
        if (found.tensorId) break;
      }
    }
    return found;
  }

  function generateReply(query, ctx) {
    const E = global.WseAtlasEngine;
    const TO = global.WseTensorObserve;
    const { state, graph, modelDoc, deployDoc, hwDoc, layer, op, tensorId, paint } = ctx;
    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const captures = analyzeCaptureLayers();
    const mentioned = resolveMentionTargets(q, ctx);

    const effLayer = mentioned.layerId
      ? graph?.layers.find(l => l.id === mentioned.layerId) || layer
      : layer;
    const effOp = effLayer && (mentioned.opId
      ? effLayer.operators.find(o => o.id === mentioned.opId)
      : op);
    const effTensorId = mentioned.tensorId || tensorId;

    const actions = [];
    const lines = [];

    // 1. Direct view / navigation commands
    const wantsChipSwim = /(芯片.*泳道|泳道.*芯片|chip.*泳道|泳道.*chip)/i.test(q);
    const wantsGraphChip = /(计算图.*芯片|芯片.*计算图|分屏看芯片|看芯片|打开芯片)/i.test(q);
    const wantsGraphSwim = /(计算图.*泳道|泳道.*计算图|打开泳道|看泳道)/i.test(q);
    const wantsFullModel = /(回到整网|返回整网|整网总览|全模型总览)/i.test(q);

    if (wantsFullModel) {
      return {
        text: '已切回整网模型总览（40 层）。你可以直接点选任意一层下钻，或继续让我对比各层计算量与实测耗时。',
        immediateAction: { type: 'scope-model' },
        actions: [
          { label: '打开计算图 + 芯片', action: { type: 'views', views: ['graph', 'chip'] } },
          { label: '对比 6 个实测层耗时', prompt: '对比 6 个实测层的耗时和空白' }
        ]
      };
    }

    // 1.5. 40-layer cumulative SRAM occupancy & redline alert
    if (/(sram|红线|超限|热力图|100\s*m|128\s*m|142\s*m|40\s*层.*占|内存超)/i.test(q)) {
      const sram = paint?.sramProfile || E?.computeSramProfile?.(modelDoc, deployDoc, { quantMode: state.sramQuantMode || 'fp8', hwScale: state.hwScale || 128, limitMB: state.sramLimitMB || 128 });
      if (sram) {
        lines.push(`**40 层累加每核 SRAM 占用诊断**（${sram.quantMode === 'fp8' ? 'FP8 部署态' : 'BF16 Golden 态'} · EP=${sram.hwScale}，每芯 ${sram.perChipExperts} 个路由专家）：`);
        lines.push(`- **超过 100 MiB**：**${sram.over100Count} / 120 核**`);
        lines.push(`- **超过 128 MiB 红线**：**${sram.over128Count} / 120 核**（超过 142 MiB：${sram.over142Count} 核）`);
        if (sram.maxCore) {
          lines.push(`- **全芯峰值核**：**${sram.maxCore.id}**（${sram.maxCore.reticle}），累计 **${sram.maxCore.totalMB.toFixed(1)} MiB**（权重 ${sram.maxCore.weightMB.toFixed(1)} / 缓存 ${sram.maxCore.cacheMB.toFixed(1)} / 峰值激活 ${sram.maxCore.actPeakMB.toFixed(1)} MiB）`);
        }
        lines.push('\n点击下方按钮可直接在芯片视图叠加 **40 层 SRAM 热力图**，并支持切换 100 / 128 / 142 MiB 红线与定位最满核。');
        actions.push(
          { label: '打开 40 层 SRAM 热力图 (128M 红线)', action: { type: 'chip-sram', limitMB: 128 } },
          { label: `定位最满核 ${sram.maxCore?.id || 'c0'}`, action: { type: 'chip-sram', limitMB: 128, focusCore: sram.maxCore?.id || 'c0' } },
          { label: '按 100 MiB 红线复核', action: { type: 'chip-sram', limitMB: 100 } }
        );
        return { text: lines.join('\n'), immediateAction: { type: 'chip-sram', limitMB: state.sramLimitMB || 128 }, actions };
      }
    }

    // 1.6. Orchestrator real-dispatched Task DAG & redundant dependency edge diagnostics
    if (/(orchestrator|task|冗余|core_tail|依赖边|传递覆盖|真实下发)/i.test(q)) {
      const dag = global.WseTaskDag?.analyzeCapture?.(effLayer?.id || 'L0', effLayer?.family || 'SWA');
      if (dag) {
        const pct = dag.edges.length ? ((dag.redundantEdges.length / dag.edges.length) * 100).toFixed(1) : '0.0';
        lines.push(`**${dag.layerId} (${dag.label}) Orchestrator 真实下发 Task 依赖诊断**：`);
        lines.push(`- **实际下发 Task**：共 **${dag.tasks.length} 个阶段**，声明依赖边 **${dag.edges.length} 条**`);
        lines.push(`- **真实数据/控制依赖**：**${dag.dataEdges.length} 条**`);
        lines.push(`- **可裁剪冗余边**：**${dag.redundantEdges.length} 条**（占 ${pct}%），其中 **${dag.coreTailEdges.length} 条** 为 \`core_tail\` 核复用追加依赖`);
        if (dag.coreTailEdges.length) {
          const sample = dag.coreTailEdges.slice(0, 3).map(e => `\`T${e.from}→T${e.to}\`（共享 ${e.overlapCount} 核，被 ${(e.coveringPath || []).map(x => `T${x}`).join('→')} 覆盖）`).join('；');
          lines.push(`- **典型冗余边**：${sample}`);
        }
        actions.push(
          { label: `打开 ${dag.layerId} Orchestrator Task 视图`, action: { type: 'task-dag', layerId: dag.layerId } },
          { label: `芯片 + 泳道核验 (${dag.layerId})`, action: { type: 'goto', layerId: dag.layerId, views: ['chip', 'swimlane'] } }
        );
        return { text: lines.join('\n'), immediateAction: { type: 'task-dag', layerId: dag.layerId }, actions };
      }
    }

    // 2. Compare all captured layers
    if (/(对比|比较|最慢|排名|所有.*层|6\s*个|实测层)/i.test(q) && captures.length > 1) {
      const sorted = [...captures].sort((a, b) => b.totalNs - a.totalNs);
      const maxGapLayer = [...captures].sort((a, b) => b.longestGapNs - a.longestGapNs)[0];
      lines.push(`已读取当前载入的 **${captures.length} 个实测采集层**仿真数据（按总跨度从高到低）：`);
      for (const c of sorted) {
        lines.push(`- **${c.id} (${c.label})**：总耗时 **${fmtDur(c.totalNs)}**，空白 ${c.gapCount} 处（最长 **${fmtMs(c.longestGapNs)}**，位于 ${c.longestGapTransition}）`);
      }
      lines.push(`\n耗时最长的是 **${sorted[0].id}**（${fmtDur(sorted[0].totalNs)}），单次空白最长的是 **${maxGapLayer.id}**（${fmtMs(maxGapLayer.longestGapNs)}）。`);
      actions.push(
        { label: `打开 ${sorted[0].id} 计算图 + 泳道`, action: { type: 'goto', layerId: sorted[0].id, views: ['graph', 'swimlane'] } },
        { label: `查看 ${maxGapLayer.id} 芯片 + 泳道`, action: { type: 'goto', layerId: maxGapLayer.id, views: ['chip', 'swimlane'] } }
      );
      return { text: lines.join('\n'), actions };
    }

    // 3. Swimlane / bottleneck / gap / timing analysis
    if (/(瓶颈|空白|gap|耗时|拖尾|慢|泳道|同步|通信|时间)/i.test(q) || wantsChipSwim || wantsGraphSwim) {
      const { cap, exact } = findCaptureForLayer(captures, effLayer);
      if (!cap) {
        return { text: '当前工作区尚未载入仿真执行记录，请先点击右上角「上传产物」导入执行记录文件。', actions: [] };
      }
      const headNote = effLayer
        ? (exact
            ? `**${effLayer.id} (${effLayer.family})** 实测执行分析：`
            : `**${effLayer.id} (${effLayer.family})** 尚未采集实测泳道，以下基于同构代表层 **${cap.id} (${cap.label})** 分析：`)
        : `当前为整网视角，以下以代表层 **${cap.id} (${cap.label})** 的 480-PE 实测数据为例：`;
      lines.push(headNote);
      lines.push(`- **整层跨度**：${fmtDur(cap.totalNs)}（共 ${cap.eventCount.toLocaleString('en-US')} 条执行区间）`);
      lines.push(`- **空白间隔**：${cap.gapCount} 处，累计 **${fmtMs(cap.gapNs)}**；最长空白 **${fmtMs(cap.longestGapNs)}**，出现在 **${cap.longestGapTransition}** 衔接处`);
      if (cap.topPhases.length) {
        lines.push(`- **主要耗时阶段**：${cap.topPhases.map(p => `${p.id} (${fmtMs(p.span)}, ${(p.share * 100).toFixed(1)}%)`).join('、')}`);
      }
      lines.push('\n建议同时打开**芯片 + 泳道**对照，点选最长空白或主要耗时阶段，检查对应核区域是否存在负载倾斜或跨 Device 同步等待。');

      const immediateAction = wantsChipSwim
        ? { type: 'goto', layerId: effLayer?.id || cap.id, opId: effOp?.id || null, views: ['chip', 'swimlane'] }
        : (wantsGraphSwim ? { type: 'goto', layerId: effLayer?.id || cap.id, opId: effOp?.id || null, views: ['graph', 'swimlane'] } : null);

      actions.push(
        { label: `芯片 + 泳道对照 (${cap.id})`, action: { type: 'goto', layerId: cap.id, opId: effOp?.id || null, views: ['chip', 'swimlane'] } },
        { label: `计算图 + 泳道 (${cap.id})`, action: { type: 'goto', layerId: cap.id, opId: effOp?.id || null, views: ['graph', 'swimlane'] } }
      );
      return { text: lines.join('\n'), immediateAction, actions };
    }

    // 4. Tensor sharding / tiling / shape / compute explanation
    if (/(张量|tensor|切分|tiling|shape|形状|内存|显存|权重|缓存|计算过程)/i.test(q) || (effTensorId && /(讲|解释|怎么算|切|分析)/i.test(q))) {
      const targetLayer = effLayer || graph?.layers.find(l => l.id === 'L24') || graph?.layers[0];
      let targetTid = effTensorId;
      if (!targetTid && targetLayer) {
        const refOp = effOp || targetLayer.operators[0];
        targetTid = refOp?.outputs?.[0]?.id || refOp?.inputs?.[0]?.id || null;
      }
      const tDesc = (TO && targetLayer && targetTid)
        ? TO.describeTensor(modelDoc, deployDoc, graph, targetLayer, targetTid)
        : null;
      if (tDesc) {
        lines.push(`**${tDesc.name}**（${targetLayer.id} · ${tDesc.producer} → ${tDesc.consumers.map(c => c.name).join(' / ') || '层输出'}）`);
        lines.push(`- **规格**：形状 \`${tDesc.logicalShape}\`，精度 **${tDesc.dtype}**，总量 **${tDesc.totalBytes}**`);
        lines.push(`- **核级切分**：分布在 **${tDesc.owners.length} 个核**，${tDesc.coreRule}`);
        lines.push(`- **核内切分**：${tDesc.peRule}`);
        actions.push(
          { label: '查看计算过程', action: { type: 'tensor', layerId: targetLayer.id, tensorId: targetTid, tab: 'compute' } },
          { label: '切分与落核 + 芯片对照', action: { type: 'tensor-chip', layerId: targetLayer.id, tensorId: targetTid } }
        );
        return { text: lines.join('\n'), actions };
      }
    }

    // 5. Chip placement / hardware topology / cores
    if (/(芯片|落核|核|core|reticle|bailu|集群|supernode|硬件|部署|专家)/i.test(q) || wantsGraphChip) {
      const pkg = hwDoc?.parts?.hardware?.packages?.[0];
      const tot = pkg ? E.hwTotals(pkg) : null;
      const Vtot = modelDoc?.model?.dimensions?.V || 384;
      const perChip = Math.max(1, Math.ceil(Vtot / state.hwScale));
      const scopeLayer = effLayer;
      const scopeOp = effOp;
      const cores = scopeLayer
        ? (scopeOp ? E.placementOf(deployDoc, scopeLayer.id, scopeOp.id) : E.layerCores(deployDoc, scopeLayer))
        : [];

      lines.push(scopeLayer
        ? `**${scopeLayer.id}${scopeOp ? ` · ${scopeOp.name}` : ` (${scopeLayer.family})`}** 的硬件落核情况：`
        : `**整网 ${graph?.layers.length || 40} 层** 的集群与单芯部署概览：`);
      if (scopeLayer) {
        lines.push(`- **计算落核**：占用 **${cores.length} / ${tot?.enabled || 120} 核**（${E.corePhrase(cores)}）`);
      }
      lines.push(`- **集群并行**：当前 Supernode 规模 **${state.hwScale} 芯**（EP=${state.hwScale}），每颗芯片驻留 **${perChip}/${Vtot}** 个路由专家 + 40 层公共权重`);
      if (tot) {
        lines.push(`- **单芯规格**：${tot.enabled} 使能核（4 个 Device × 30 核），片上 L1 ${tot.l1}，每核 4 个执行单元 + 142 MB 3D SRAM`);
      }
      const immediateAction = wantsGraphChip
        ? { type: 'goto', layerId: scopeLayer?.id || null, opId: scopeOp?.id || null, views: ['graph', 'chip'] }
        : null;
      actions.push(
        { label: '打开计算图 + 芯片', action: { type: 'goto', layerId: scopeLayer?.id || 'L24', opId: scopeOp?.id || null, views: ['graph', 'chip'] } },
        { label: '芯片 + 泳道对照', action: { type: 'goto', layerId: scopeLayer?.id || 'L24', opId: scopeOp?.id || null, views: ['chip', 'swimlane'] } }
      );
      return { text: lines.join('\n'), immediateAction, actions };
    }

    // 6. Direct jump to a mentioned layer / operator
    if (mentioned.layerId && /(打开|切到|跳到|查看|进入|看看)/i.test(q)) {
      const tl = effLayer;
      const topOps = [...tl.operators].sort((a, b) => (b.flops || 0) - (a.flops || 0)).slice(0, 3);
      lines.push(`已定位到 **${tl.id} (${tl.family})**${effOp ? ` › **${effOp.name}**` : ''}：`);
      lines.push(`- **计算量**：${E.formatFlops(effOp ? effOp.flops : tl.flops)}，共 ${tl.operators.length} 个算子`);
      lines.push(`- **计算量前三算子**：${topOps.map(o => `${o.name} (${E.formatFlops(o.flops)})`).join('、')}`);
      return {
        text: lines.join('\n'),
        immediateAction: { type: 'goto', layerId: tl.id, opId: effOp?.id || null, views: state.views.includes('graph') ? state.views : ['graph', state.views[0]] },
        actions: [
          { label: `分屏看 ${tl.id} 芯片`, action: { type: 'goto', layerId: tl.id, opId: effOp?.id || null, views: ['graph', 'chip'] } },
          { label: `分屏看 ${tl.id} 泳道`, action: { type: 'goto', layerId: tl.id, opId: effOp?.id || null, views: ['graph', 'swimlane'] } }
        ]
      };
    }

    // 7. Contextual summary (default / "总结" / general question)
    if (effLayer) {
      const records = E.scopeTensors(graph, effLayer, effOp);
      const totalBytes = records.reduce((s, r) => s + (E.byteCount(r.tensor) || 0), 0);
      const cores = effOp ? E.placementOf(deployDoc, effLayer.id, effOp.id) : E.layerCores(deployDoc, effLayer);
      const topOps = [...effLayer.operators].sort((a, b) => (b.flops || 0) - (a.flops || 0)).slice(0, 3);
      const { cap, exact } = findCaptureForLayer(captures, effLayer);

      lines.push(`当前焦点：**${effLayer.id} (${effLayer.family})**${effOp ? ` › **${effOp.name}**` : ''}`);
      lines.push(`- **计算与数据**：${E.formatFlops(effOp ? effOp.flops : effLayer.flops)}，涉及张量合计 **${E.formatBytes(totalBytes)}**`);
      lines.push(`- **核落点**：使用 **${cores.length} 核**（${E.corePhrase(cores)}）`);
      if (!effOp) {
        lines.push(`- **核心算子**：${topOps.map(o => `${o.name} (${E.formatFlops(o.flops)})`).join('、')}`);
      }
      if (cap) {
        lines.push(`- **执行参考**：${exact ? '本层实测' : `同构层 ${cap.id} 示意`}跨度 **${fmtDur(cap.totalNs)}**，最长空白 **${fmtMs(cap.longestGapNs)}**`);
      }
      actions.push(
        { label: '分析耗时与空白瓶颈', prompt: `分析 ${effLayer.id} 的耗时和空白瓶颈` },
        { label: '打开计算图 + 芯片', action: { type: 'goto', layerId: effLayer.id, opId: effOp?.id || null, views: ['graph', 'chip'] } },
        { label: '打开芯片 + 泳道', action: { type: 'goto', layerId: effLayer.id, opId: effOp?.id || null, views: ['chip', 'swimlane'] } }
      );
      return { text: lines.join('\n'), actions };
    }

    // Full-model overview summary
    const bb = graph ? graph.layers.filter(l => l.family !== 'Input' && l.family !== 'Output') : [];
    const famCounts = new Map();
    bb.forEach(l => famCounts.set(l.family, (famCounts.get(l.family) || 0) + 1));
    const famSummary = [...famCounts.entries()].map(([k, v]) => `${k} ×${v}`).join('、');
    lines.push(`**${modelDoc?.model?.name || 'DeepSeek V4.1-Flash'} 整网概览**（共 ${bb.length} 个主干层）：`);
    lines.push(`- **整网矩阵计算量**：**${E.formatFlops(graph?.totalFlops || 0)}**`);
    lines.push(`- **层类型构成**：${famSummary}`);
    lines.push(`- **已载入实测泳道**：${captures.map(c => c.id).join(' / ') || '无'}（共 ${captures.length} 层）`);
    lines.push('\n你可以直接问某层的耗时瓶颈、某算子的落核分布、某张量的切分方式，或输入 `@` 引用具体层与算子。');
    actions.push(
      { label: '检查 40 层 SRAM 红线超限', prompt: '检查 40 层 SRAM 红线超限情况' },
      { label: '诊断 Orchestrator Task 冗余边', prompt: '诊断 L0 Orchestrator Task 冗余依赖边' },
      { label: '对比 6 个实测层耗时', prompt: '对比 6 个实测层的耗时和空白' }
    );
    return { text: lines.join('\n'), actions };
  }

  function renderRichMarkdown(text) {
    const safe = esc(text);
    const lines = safe.split('\n');
    let html = '';
    let inList = false;
    const inline = s => s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

    for (const line of lines) {
      if (line.startsWith('- ')) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += `<li>${inline(line.slice(2))}</li>`;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (line.trim()) html += `<p>${inline(line)}</p>`;
      }
    }
    if (inList) html += '</ul>';
    return html;
  }

  const LLM_CFG_KEY = 'wse_atlas_llm_cfg_v1';

  const LLM_PRESETS = [
    { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { id: 'glm', label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.5' },
    { id: 'qwen', label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    { id: 'ollama', label: '本地 Ollama', baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:14b' }
  ];

  function loadLlmCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(LLM_CFG_KEY) || '{}');
      return {
        mode: raw.mode === 'local' ? 'local' : (raw.mode === 'llm' ? 'llm' : 'auto'),
        baseUrl: String(raw.baseUrl || ''),
        apiKey: '',
        model: String(raw.model || ''),
        temperature: Number.isFinite(Number(raw.temperature)) ? Number(raw.temperature) : 0.2
      };
    } catch {
      return { mode: 'auto', baseUrl: '', apiKey: '', model: '', temperature: 0.2 };
    }
  }

  function saveLlmCfg(cfg) {
    try { localStorage.setItem(LLM_CFG_KEY, JSON.stringify({...cfg,apiKey:undefined})); } catch {}
  }

  const AGENT_TOOLS = [
    {
      type: 'function',
      function: {
        name: 'get_workspace_overview',
        description: '获取当前载入的整网模型概览、已实测层列表、以及用户当前聚焦的视角/层/算子/张量。',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'inspect_layer',
        description: '查询指定层（如 L0、L2、L24、L25）的算子构成、FLOPs、落核数、实测耗时与最长空白瓶颈。',
        parameters: {
          type: 'object',
          properties: { layerId: { type: 'string', description: '层 ID，例如 L0、L25' } },
          required: ['layerId']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'diagnose_redundant_edges',
        description: '分析指定层的 Orchestrator 真实下发 Task 依赖图，返回可裁剪的 core_tail 冗余边及传递覆盖路径。',
        parameters: {
          type: 'object',
          properties: { layerId: { type: 'string', description: '层 ID，例如 L0、L2、L24' } },
          required: ['layerId']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'check_sram_redline',
        description: '检查全网累加静态权重/KV 在单芯 120 物理核上的 SRAM 占用，返回超限核数与峰值核明细。',
        parameters: {
          type: 'object',
          properties: {
            limitMB: { type: 'number', description: 'SRAM 红线阈值（MB），默认 128' },
            quantMode: { type: 'string', enum: ['fp8', 'bf16'], description: '量化精度，默认 fp8' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'navigate_canvas',
        description: '控制 WSE Atlas 画布联动：切换计算图/芯片/泳道视角、定位到指定层或算子、打开编排 Task 视图或芯片 SRAM 热力图。',
        parameters: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['goto', 'task-dag', 'chip-sram'], description: '动作类型' },
            layerId: { type: 'string', description: '目标层 ID，如 L0' },
            opId: { type: 'string', description: '目标算子 ID，如 swa、wo、routed' },
            views: { type: 'array', items: { type: 'string', enum: ['graph', 'chip', 'swimlane'] }, description: '要打开的 1~2 个视图' },
            limitMB: { type: 'number', description: 'chip-sram 时的红线阈值' }
          },
          required: ['type']
        }
      }
    }
  ];

  function executeAgentTool(name, rawArgs, ctx, onAction, collectedActions) {
    const E = global.WseAtlasEngine;
    const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
    const { graph, deployDoc, modelDoc, layer, op, tensorId, views } = ctx;
    const captures = analyzeCaptureLayers();

    if (name === 'get_workspace_overview') {
      const bb = graph ? graph.layers.filter(l => l.family !== 'Input' && l.family !== 'Output') : [];
      return {
        model: modelDoc?.model?.name || 'DeepSeek V4.1-Flash',
        totalLayers: bb.length,
        totalFlops: E ? E.formatFlops(graph?.totalFlops || 0) : '',
        activeViews: views || [],
        focusLayer: layer ? { id: layer.id, family: layer.family, opCount: layer.operators.length } : null,
        focusOp: op ? { id: op.id, name: op.name, flops: E?.formatFlops(op.flops) } : null,
        focusTensor: tensorId || null,
        capturedLayers: captures.map(c => ({ id: c.id, label: c.label, total: fmtDur(c.totalNs), longestGap: fmtMs(c.longestGapNs) }))
      };
    }

    if (name === 'inspect_layer') {
      const lid = String(args.layerId || layer?.id || 'L0').toUpperCase();
      const target = graph?.layers?.find(l => l.id === lid) || layer || graph?.layers?.[0];
      if (!target) return { error: `未找到层 ${lid}` };
      const { cap, exact } = findCaptureForLayer(captures, target);
      const cores = E ? E.layerCores(deployDoc, target) : [];
      return {
        layerId: target.id,
        family: target.family,
        flops: E?.formatFlops(target.flops),
        coreCount: cores.length,
        operators: target.operators.map(o => ({
          id: o.id,
          name: o.name,
          flops: E?.formatFlops(o.flops),
          steps: o.steps.length,
          cores: E ? E.placementOf(deployDoc, target.id, o.id).length : 0
        })),
        capture: cap ? {
          exact,
          sourceLayer: cap.id,
          totalSpan: fmtDur(cap.totalNs),
          gapCount: cap.gapCount,
          longestGap: fmtMs(cap.longestGapNs),
          longestGapTransition: cap.longestGapTransition,
          topPhases: cap.topPhases.map(p => ({ phase: p.id, span: fmtDur(p.span), sharePct: +(p.share * 100).toFixed(1) }))
        } : null
      };
    }

    if (name === 'diagnose_redundant_edges') {
      const lid = String(args.layerId || layer?.id || 'L0').toUpperCase();
      const target = graph?.layers?.find(l => l.id === lid) || layer;
      const dag = global.WseTaskDag?.analyzeCapture?.(lid, target?.family || null);
      if (!dag) return { error: '未载入 Orchestrator Task 采集数据' };
      return {
        layerId: dag.layerId,
        label: dag.label,
        exact: dag.exact,
        taskCount: dag.tasks.length,
        totalEdges: dag.edges.length,
        essentialEdges: dag.dataEdges.length,
        redundantCount: dag.redundantEdges.length,
        coreTailCount: dag.coreTailEdges.length,
        redundantEdges: dag.redundantEdges.slice(0, 12).map(e => ({
          edge: `T${e.from} (${e.fromName}) -> T${e.to} (${e.toName})`,
          kind: e.kind,
          overlapCores: e.overlapCount,
          coveringPath: (e.coveringPath || []).map(id => `T${id}`).join(' -> ')
        }))
      };
    }

    if (name === 'check_sram_redline') {
      if (!E?.computeSramProfile) return { error: 'SRAM 评估引擎未加载' };
      const limitMB = Number(args.limitMB) || ctx.state.sramLimitMB;
      const quantMode = args.quantMode ?? ctx.state.sramQuantMode;
      const prof = E.computeSramProfile(modelDoc, deployDoc, { hwScale:ctx.state.hwScale, limitMB, quantMode });
      return {
        limitMB,
        quantMode,
        overCount: prof.overCount,
        totalCores: prof.list.length,
        topCores: (prof.sorted || []).slice(0, 8).map(c => ({
          coreId: c.id,
          totalMB: +c.totalMB.toFixed(1),
          overMB: +Math.max(0, c.totalMB - limitMB).toFixed(1),
          topItems: c.contributors.slice(0,3)
        }))
      };
    }

    if (name === 'navigate_canvas') {
      const act = {
        type: args.type || 'goto',
        layerId: args.layerId || undefined,
        opId: args.opId || undefined,
        views: Array.isArray(args.views) ? args.views : undefined,
        limitMB: args.limitMB || undefined
      };
      onAction?.(act);
      collectedActions.push({
        label: act.type === 'chip-sram'
          ? `查看芯片 SRAM 热力图`
          : (act.type === 'task-dag'
            ? `打开 ${act.layerId || '当前层'} 编排 Task`
            : `定位 ${act.layerId || '画布'}`),
        action: act
      });
      return { ok: true, navigated: act };
    }

    const ext = global.WseAiBridge?.executeExtendedTool?.(name, args, ctx, onAction, collectedActions);
    if (ext?.handled) return ext.result;

    return { error: `未知工具: ${name}` };
  }

  function buildSystemPrompt(ctx) {
    const E = global.WseAtlasEngine;
    const focusParts = [];
    if (ctx.layer) focusParts.push(`当前层: ${ctx.layer.id} (${ctx.layer.family})`);
    if (ctx.op) focusParts.push(`当前算子: ${ctx.op.name} (${ctx.op.id})`);
    if (ctx.tensorId) focusParts.push(`当前张量: ${ctx.tensorLabel || ctx.tensorId}`);
    if (ctx.views?.length) focusParts.push(`当前打开视图: ${ctx.views.join(' + ')}`);
    const modelName = ctx.modelDoc?.model?.name || 'DeepSeek V4.1-Flash';
    const layerCnt = ctx.graph ? ctx.graph.layers.filter(l => l.family !== 'Input' && l.family !== 'Output').length : 40;
    const totalFlops = (E && ctx.graph) ? E.formatFlops(ctx.graph.totalFlops) : '';

    return [
      `你是 WSE Atlas 的 AI 性能与部署分析助手，专门帮助芯片架构师和算子工程师分析 ${modelName}（${layerCnt} 层，${totalFlops}）在晶圆级硬件上的计算图、编排 Task 冗余边、物理核落点、跨核搬运、SRAM 红线与执行泳道瓶颈。`,
      `当前画布焦点：${focusParts.join('；') || '整网总览'}。`,
      `回答规范：`,
      `1. 优先调用工具获取精确数据，绝不编造层号、核号、耗时或字节数。`,
      `2. 回答简洁、结构化（善用加粗和列表），给出可执行的优化建议。`,
      `3. 当用户要求查看、定位、切屏、高亮某层/核/冗余边/SRAM 时，主动调用 navigate_canvas 联动画布。`
    ].join('\n');
  }

  function buildCompletionsUrl(baseUrl) {
    const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return '';
    if (/\/chat\/completions$/i.test(clean)) return clean;
    return `${clean}/chat/completions`;
  }

  async function postChatCompletion({ messages, tools, tool_choice, temperature, stream, override, signal }) {
    const proxyBody = { messages, tools, tool_choice, temperature, stream, override };
    let resp = null;
    try {
      resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify(proxyBody)
      });
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      resp = null;
    }

    // If the page is served by a static server without /api/chat (404/405/501) and the user provided baseUrl + model,
    // automatically fall back to direct browser fetch to the OpenAI-compatible endpoint.
    if ((!resp || resp.status === 404 || resp.status === 405 || resp.status === 501) && override?.baseUrl && override?.model) {
      const endpoint = buildCompletionsUrl(override.baseUrl);
      const directPayload = {
        model: override.model,
        messages,
        temperature: typeof temperature === 'number' ? temperature : 0.2,
        stream: Boolean(stream)
      };
      if (Array.isArray(tools) && tools.length) {
        directPayload.tools = tools;
        if (tool_choice) directPayload.tool_choice = tool_choice;
      }
      const headers = { 'Content-Type': 'application/json' };
      if (override.apiKey) headers.Authorization = `Bearer ${override.apiKey}`;
      try {
        return await fetch(endpoint, {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify(directPayload)
        });
      } catch (directErr) {
        if (directErr?.name === 'AbortError') throw directErr;
        throw new Error(`直连失败（可能是跨域 CORS 限制，请重启 serve.mjs 启用本地代理）：${directErr?.message || String(directErr)}`);
      }
    }

    if (!resp) throw new Error('无法连接本地代理 /api/chat，请确认已重启 serve.mjs 或填写 Base URL 与 Model');
    return resp;
  }

  async function runLlmConversation({ messages, ctx, llmCfg, onAction, onDelta, onToolStatus, signal }) {
    const collectedActions = [];
    const wireMessages = [
      { role: 'system', content: buildSystemPrompt(ctx) },
      ...messages.slice(-10).map(m => ({ role: m.role, content: m.text }))
    ];
    const override = (llmCfg.baseUrl && llmCfg.model)
      ? { baseUrl: llmCfg.baseUrl, apiKey: llmCfg.apiKey, model: llmCfg.model }
      : undefined;

    for (let round = 0; round < 4; round++) {
      const toolsList = [...AGENT_TOOLS, ...(global.WseAiBridge?.EXTRA_TOOLS || [])];
      const resp = await postChatCompletion({
        messages: wireMessages,
        tools: toolsList,
        tool_choice: 'auto',
        temperature: llmCfg.temperature ?? 0.2,
        stream: true,
        override,
        signal
      });

      if (!resp.ok) {
        let msg = `HTTP ${resp.status}`;
        try {
          const txt = await resp.text();
          try {
            const j = JSON.parse(txt);
            if (j?.error?.message) msg = j.error.message;
            else if (typeof j?.error === 'string') msg = j.error;
            else if (txt) msg = `HTTP ${resp.status}: ${txt.slice(0, 200)}`;
          } catch {
            if (txt) msg = `HTTP ${resp.status}: ${txt.slice(0, 200)}`;
          }
        } catch {}
        throw new Error(msg);
      }

      const contentType = resp.headers.get('content-type') || '';
      let contentAcc = '';
      const toolCallsMap = new Map();

      if (contentType.includes('text/event-stream') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === '[DONE]') continue;
            let chunk;
            try { chunk = JSON.parse(dataStr); } catch { continue; }
            const delta = chunk?.choices?.[0]?.delta;
            if (!delta) continue;
            if (delta.content) {
              contentAcc += delta.content;
              onDelta?.(contentAcc);
            }
            if (Array.isArray(delta.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                let cur = toolCallsMap.get(idx);
                if (!cur) {
                  cur = { id: tc.id || `call_${round}_${idx}`, type: 'function', function: { name: '', arguments: '' } };
                  toolCallsMap.set(idx, cur);
                }
                if (tc.id) cur.id = tc.id;
                if (tc.function?.name) cur.function.name += tc.function.name;
                if (tc.function?.arguments) cur.function.arguments += tc.function.arguments;
              }
            }
          }
        }
      } else {
        const data = await resp.json();
        const msg = data?.choices?.[0]?.message || {};
        contentAcc = msg.content || '';
        if (contentAcc) onDelta?.(contentAcc);
        if (Array.isArray(msg.tool_calls)) {
          msg.tool_calls.forEach((tc, i) => toolCallsMap.set(i, tc));
        }
      }

      const toolCalls = [...toolCallsMap.values()].filter(tc => tc.function?.name);
      if (!toolCalls.length) {
        return { text: contentAcc || '（模型未返回内容）', actions: collectedActions };
      }

      wireMessages.push({
        role: 'assistant',
        content: contentAcc || null,
        tool_calls: toolCalls
      });

      for (const tc of toolCalls) {
        const fnName = tc.function.name;
        onToolStatus?.(`正在调用分析工具：${fnName}…`);
        let parsedArgs = {};
        try { parsedArgs = JSON.parse(tc.function.arguments || '{}'); } catch {}
        const result = executeAgentTool(fnName, parsedArgs, ctx, onAction, collectedActions);
        wireMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: fnName,
          content: JSON.stringify(result)
        });
      }
      onToolStatus?.('');
    }

    return { text: '分析轮次已达上限，请缩小问题范围后重试。', actions: collectedActions };
  }

  function mount(panelEl, getContext, onAction) {
    if (!panelEl) return null;

    const agentState = {
      open: false,
      expanded: false,
      settingsOpen: false,
      contextAttached: true,
      mentionOpen: false,
      busy: false,
      abortCtrl: null,
      llmCfg: loadLlmCfg(),
      serverCfg: { serverConfigured: false, model: '' },
      messages: []
    };

    const isLlmReady = () => {
      if (agentState.llmCfg.mode === 'local') return false;
      const hasByok = Boolean(agentState.llmCfg.baseUrl && agentState.llmCfg.model);
      return hasByok || agentState.serverCfg.serverConfigured;
    };

    const activeModelLabel = () => {
      if (!isLlmReady()) return '本地规则';
      const name = agentState.llmCfg.model || agentState.serverCfg.model || 'AI 大模型';
      return name.length > 16 ? name.slice(0, 15) + '…' : name;
    };

    panelEl.innerHTML = `
      <header class="ag-head">
        <div class="ag-head-left">
          <span class="ag-grip" aria-hidden="true">⋮⋮</span>
          <span class="ag-title">WSE 助手</span>
        </div>
        <div class="ag-head-actions">
          <button type="button" class="pane-icon-btn" data-ag="settings" title="配置大模型 API" aria-label="配置大模型 API"><svg class="ui-icon" aria-hidden="true"><use href="#ui-settings"/></svg></button>
          <button type="button" class="pane-icon-btn" data-ag="new" title="新建对话"><svg class="ui-icon" aria-hidden="true"><use href="#ui-plus"/></svg></button>
          <button type="button" class="pane-icon-btn" data-ag="expand" title="展开 / 还原窗口"><svg class="ui-icon" aria-hidden="true"><use href="#ui-fit"/></svg></button>
          <button type="button" class="pane-icon-btn" data-ag="close" title="关闭助手 (Esc)" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
      </header>
      <div class="ag-settings" data-ag="settings-pane" hidden></div>
      <div class="ag-body" data-ag="body"></div>
      <div class="ag-composer-wrap">
        <div class="ag-mention-pop glass" data-ag="mention-pop" hidden></div>
        <div class="ag-composer">
          <div class="ag-context-row" data-ag="context-row"></div>
          <textarea class="ag-input" data-ag="input" rows="2" placeholder="提问模型、落核、张量切分或泳道瓶颈，输入 @ 引用对象"></textarea>
          <div class="ag-composer-bar">
            <div class="ag-composer-left">
              <button type="button" class="ag-mini-btn" data-ag="attach" title="附加或引用当前对象 ( @ )"><svg class="ui-icon" aria-hidden="true"><use href="#ui-plus"/></svg></button>
              <button type="button" class="ag-mode-pill is-clickable" data-ag="mode-pill" title="点击配置或切换大模型 / 本地规则">本地规则</button>
            </div>
            <button type="button" class="ag-send-btn" data-ag="send" aria-label="发送" title="发送 (Enter)"><svg class="ui-icon" aria-hidden="true"><use href="#ui-send"/></svg></button>
          </div>
        </div>
      </div>
    `;

    const q = name => panelEl.querySelector(`[data-ag="${name}"]`);
    const bodyEl = q('body');
    const settingsPane = q('settings-pane');
    const modePillEl = q('mode-pill');
    const ctxRowEl = q('context-row');
    const inputEl = q('input');
    const sendBtn = q('send');
    const mentionPop = q('mention-pop');

    function updateModePill() {
      if (!modePillEl) return;
      const on = isLlmReady();
      modePillEl.textContent = on ? `AI · ${activeModelLabel()}` : '本地规则 · 配置模型';
      modePillEl.classList.toggle('is-llm', on);
      q('settings')?.setAttribute('aria-pressed', String(agentState.settingsOpen));
    }

    // Probe server-side LLM configuration once
    fetch('/api/llm-config').then(r => r.ok ? r.json() : null).then(d => {
      if (d) {
        agentState.serverCfg = d;
        updateModePill();
      }
    }).catch(() => {});

    function renderSettingsPane() {
      if (!settingsPane) return;
      settingsPane.hidden = !agentState.settingsOpen;
      updateModePill();
      if (!agentState.settingsOpen) return;
      const c = agentState.llmCfg;
      settingsPane.innerHTML = `
        <div class="ag-set-head">
          <strong>大模型接口配置（OpenAI 兼容）</strong>
          <span class="ag-set-hint">${agentState.serverCfg.serverConfigured ? `服务端已配置 ${esc(agentState.serverCfg.model)}` : '支持 DeepSeek / 智谱 GLM / Qwen / OpenAI / 内网 vLLM & Ollama'}</span>
        </div>
        <div class="ag-set-presets">
          ${LLM_PRESETS.map(p => `<button type="button" class="ag-preset-btn" data-ag-preset="${p.id}">${esc(p.label)}</button>`).join('')}
        </div>
        <label class="ag-set-field">
          <span>Base URL</span>
          <input type="url" data-ag-f="baseUrl" value="${esc(c.baseUrl)}" placeholder="例如 https://api.deepseek.com/v1">
        </label>
        <label class="ag-set-field">
          <span>API Key（本地 Ollama 或服务端已配时可留空）</span>
          <input type="password" data-ag-f="apiKey" value="${esc(c.apiKey)}" placeholder="仅当前会话有效">
        </label>
        <div class="ag-set-row2">
          <label class="ag-set-field">
            <span>Model</span>
            <input type="text" data-ag-f="model" value="${esc(c.model)}" placeholder="例如 deepseek-chat">
          </label>
          <label class="ag-set-field">
            <span>模式</span>
            <select data-ag-f="mode">
              <option value="auto" ${c.mode !== 'local' ? 'selected' : ''}>优先大模型</option>
              <option value="local" ${c.mode === 'local' ? 'selected' : ''}>仅本地规则</option>
            </select>
          </label>
        </div>
        <div class="ag-set-status" data-ag-set-status></div>
        <div class="ag-set-actions">
          <button type="button" class="secondary-btn" data-ag-set-test>测试连接</button>
          <button type="button" class="primary-btn" data-ag-set-save>保存配置</button>
        </div>`;

      const readForm = () => ({
        baseUrl: settingsPane.querySelector('[data-ag-f="baseUrl"]').value.trim(),
        apiKey: settingsPane.querySelector('[data-ag-f="apiKey"]').value.trim(),
        model: settingsPane.querySelector('[data-ag-f="model"]').value.trim(),
        mode: settingsPane.querySelector('[data-ag-f="mode"]').value,
        temperature: 0.2
      });
      const statusEl = settingsPane.querySelector('[data-ag-set-status]');

      settingsPane.querySelectorAll('[data-ag-preset]').forEach(btn => {
        btn.onclick = () => {
          const p = LLM_PRESETS.find(x => x.id === btn.dataset.agPreset);
          if (!p) return;
          settingsPane.querySelector('[data-ag-f="baseUrl"]').value = p.baseUrl;
          settingsPane.querySelector('[data-ag-f="model"]').value = p.model;
          settingsPane.querySelector('[data-ag-f="mode"]').value = 'auto';
        };
      });

      settingsPane.querySelector('[data-ag-set-save]').onclick = () => {
        agentState.llmCfg = readForm();
        saveLlmCfg(agentState.llmCfg);
        agentState.settingsOpen = false;
        renderSettingsPane();
      };

      settingsPane.querySelector('[data-ag-set-test]').onclick = async () => {
        const draft = readForm();
        statusEl.textContent = '正在测试模型连接…';
        statusEl.className = 'ag-set-status';
        try {
          const r = await postChatCompletion({
            messages: [{ role: 'user', content: '回复 OK' }],
            stream: false,
            temperature: 0,
            override: (draft.baseUrl && draft.model) ? { baseUrl: draft.baseUrl, apiKey: draft.apiKey, model: draft.model } : undefined
          });
          const rawTxt = await r.text().catch(() => '');
          let data = {};
          try { data = JSON.parse(rawTxt || '{}'); } catch {}
          if (!r.ok) {
            const errMsg = data?.error?.message || (typeof data?.error === 'string' ? data.error : '') || (rawTxt ? `HTTP ${r.status}: ${rawTxt.slice(0, 180)}` : `HTTP ${r.status}`);
            throw new Error(errMsg);
          }
          const replyTxt = data?.choices?.[0]?.message?.content || 'OK';
          statusEl.textContent = `连接成功：${replyTxt.slice(0, 40)}`;
          statusEl.className = 'ag-set-status is-ok';
          agentState.llmCfg = draft;
          saveLlmCfg(draft);
          updateModePill();
        } catch (err) {
          statusEl.textContent = `连接失败：${err?.message || String(err)}`;
          statusEl.className = 'ag-set-status is-err';
        }
      };
    }

    updateModePill();

    function currentContextLabel(ctx) {
      if (ctx.tensorId && ctx.layer) return `${ctx.layer.label} · ${ctx.tensorLabel || ctx.tensorId}`;
      if (ctx.op && ctx.layer) return `${ctx.layer.label} · ${ctx.op.name}`;
      if (ctx.layer) return `${ctx.layer.label} · ${ctx.layer.family}`;
      return `${ctx.modelDoc?.model?.name || 'DeepSeek V4.1'} · 整网`;
    }

    function renderContextChip() {
      const ctx = getContext();
      if (!agentState.contextAttached) {
        ctxRowEl.innerHTML = '';
        ctxRowEl.hidden = true;
        return;
      }
      ctxRowEl.hidden = false;
      ctxRowEl.innerHTML = `
        <span class="ag-ctx-chip ui-tag">
          <i class="ag-ctx-dot" aria-hidden="true"></i>
          <span>${esc(currentContextLabel(ctx))}</span>
          <button type="button" data-ag-detach aria-label="移除当前上下文引用" title="移除引用">✕</button>
        </span>`;
      ctxRowEl.querySelector('[data-ag-detach]').onclick = () => {
        agentState.contextAttached = false;
        renderContextChip();
      };
    }

    function quickPrompts(ctx) {
      if (ctx.tensorId && ctx.layer) {
        return [
          `解释当前张量的切分规则`,
          `分析 ${ctx.layer.label} 耗时与空白瓶颈`,
          `查看当前算子在芯片上的落核`
        ];
      }
      if (ctx.layer) {
        return [
          `总结 ${ctx.layer.label} 结构与计算量`,
          `分析 ${ctx.layer.label} 耗时与最长空白`,
          `对比 6 个实测层的耗时和空白`
        ];
      }
      return [
        `总结当前整网结构与计算量`,
        `对比 6 个实测层的耗时和空白`,
        `查看集群部署与单芯规格`
      ];
    }

    function renderBody() {
      const ctx = getContext();
      if (!agentState.messages.length) {
        const prompts = quickPrompts(ctx);
        bodyEl.innerHTML = `
          <div class="ag-empty">
            <div class="ag-emblem" aria-hidden="true">
              <svg viewBox="0 0 40 40" width="38" height="38">
                <rect x="6" y="10" width="28" height="20" rx="8" fill="var(--surface)" stroke="var(--ink)" stroke-width="1.5"/>
                <circle cx="15.5" cy="20" r="2.6" fill="var(--token-blue)"/>
                <circle cx="24.5" cy="20" r="2.6" fill="var(--data-green)"/>
                <path d="M16 7h8M20 7v3" stroke="var(--muted)" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </div>
            <div class="ag-quick-list">
              ${prompts.map(p => `<button type="button" class="ag-quick-pill" data-ag-prompt="${esc(p)}">${esc(p)}</button>`).join('')}
            </div>
            <p class="ag-disclaimer">基于当前载入的模型、部署映射与仿真数据实时分析，支持直接联动画布。</p>
          </div>`;
        bodyEl.querySelectorAll('[data-ag-prompt]').forEach(btn => {
          btn.onclick = () => submitPrompt(btn.dataset.agPrompt);
        });
        return;
      }

      bodyEl.innerHTML = agentState.messages.map((m, idx) => {
        if (m.role === 'user') {
          return `<div class="ag-msg is-user"><div class="ag-bubble">${esc(m.text)}</div></div>`;
        }
        const chipsHtml = (m.actions || []).length
          ? `<div class="ag-action-row">${m.actions.map((a, ai) =>
              `<button type="button" class="ag-action-chip" data-msg-idx="${idx}" data-act-idx="${ai}">${esc(a.label)}</button>`
            ).join('')}</div>`
          : '';
        const statusHtml = m.status ? `<div class="ag-tool-status">${esc(m.status)}</div>` : '';
        const bodyHtml = m.text
          ? renderRichMarkdown(m.text)
          : (m.streaming ? '<div class="ag-typing">思考中…</div>' : '');
        return `
          <div class="ag-msg is-assistant ${m.streaming ? 'is-streaming' : ''}">
            <div class="ag-bubble">${statusHtml}${bodyHtml}${chipsHtml}</div>
          </div>`;
      }).join('');

      bodyEl.querySelectorAll('[data-msg-idx]').forEach(btn => {
        btn.onclick = () => {
          const msg = agentState.messages[Number(btn.dataset.msgIdx)];
          const act = msg?.actions?.[Number(btn.dataset.actIdx)];
          if (!act) return;
          if (act.prompt) submitPrompt(act.prompt);
          else if (act.action) onAction?.(act.action);
        };
      });
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }

    function openMentionPicker() {
      const ctx = getContext();
      const items = [];
      if (ctx.layer) {
        items.push({ label: `${ctx.layer.label} (${ctx.layer.family})`, insert: ctx.layer.label });
        ctx.layer.operators.slice(0, 6).forEach(o => items.push({ label: `${ctx.layer.label} › ${o.name}`, insert: `${ctx.layer.label} ${o.name}` }));
      } else {
        ['L0', 'L2', 'L3', 'L20', 'L24', 'L25'].forEach(lid => items.push({ label: `${lid} (实测层)`, insert: lid }));
      }
      mentionPop.innerHTML = `
        <div class="ag-mention-head">选择引用对象</div>
        <div class="ag-mention-list">${items.map(it => `<button type="button" data-ins="${esc(it.insert)}">${esc(it.label)}</button>`).join('')}</div>`;
      mentionPop.hidden = false;
      agentState.mentionOpen = true;
      mentionPop.querySelectorAll('[data-ins]').forEach(b => {
        b.onclick = () => {
          const val = inputEl.value;
          const next = val.endsWith('@') ? val.slice(0, -1) + b.dataset.ins + ' ' : (val ? val + ' ' + b.dataset.ins + ' ' : b.dataset.ins + ' ');
          inputEl.value = next;
          mentionPop.hidden = true;
          agentState.mentionOpen = false;
          inputEl.focus();
        };
      });
    }

    async function submitPrompt(rawText, { forceLocal = false } = {}) {
      if (agentState.busy && !forceLocal) {
        agentState.abortCtrl?.abort();
        return;
      }
      const text = String(rawText ?? inputEl.value ?? '').trim();
      if (!text) return;
      inputEl.value = '';
      mentionPop.hidden = true;
      agentState.mentionOpen = false;
      agentState.settingsOpen = false;
      renderSettingsPane();

      agentState.messages.push({ role: 'user', text });
      const rawCtx = getContext();
      const ctx = agentState.contextAttached ? rawCtx : { ...rawCtx, layer: null, op: null, tensorId: null };

      if (forceLocal || !isLlmReady()) {
        const reply = generateReply(text, ctx);
        agentState.messages.push({ role: 'assistant', text: reply.text, actions: reply.actions || [] });
        if (reply.immediateAction) onAction?.(reply.immediateAction);
        renderBody();
        renderContextChip();
        return;
      }

      const assistantMsg = { role: 'assistant', text: '', status: '', actions: [], streaming: true };
      agentState.messages.push(assistantMsg);
      agentState.busy = true;
      agentState.abortCtrl = new AbortController();
      sendBtn.textContent = '■';
      sendBtn.setAttribute('aria-label','停止生成');
      sendBtn.title = '停止生成';
      renderBody();
      renderContextChip();

      try {
        const res = await runLlmConversation({
          messages: agentState.messages.slice(0, -1),
          ctx,
          llmCfg: agentState.llmCfg,
          onAction,
          signal: agentState.abortCtrl.signal,
          onDelta: partial => {
            assistantMsg.text = partial;
            assistantMsg.status = '';
            renderBody();
          },
          onToolStatus: st => {
            assistantMsg.status = st;
            renderBody();
          }
        });
        assistantMsg.text = res.text;
        assistantMsg.actions = res.actions || [];
      } catch (err) {
        if (err?.name === 'AbortError') {
          assistantMsg.text = assistantMsg.text ? `${assistantMsg.text}\n\n*（已停止生成）*` : '已停止生成。';
        } else {
          const fallback = generateReply(text, ctx);
          assistantMsg.text = `**大模型调用失败**：${err?.message || String(err)}\n\n已自动降级为本地实时分析：\n\n${fallback.text}`;
          assistantMsg.actions = fallback.actions || [];
        }
      } finally {
        assistantMsg.streaming = false;
        assistantMsg.status = '';
        agentState.busy = false;
        agentState.abortCtrl = null;
        sendBtn.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#ui-send"/></svg>';
        sendBtn.setAttribute('aria-label','发送');
        sendBtn.title = '发送 (Enter)';
        renderBody();
      }
    }

    q('settings').onclick = () => {
      agentState.settingsOpen = !agentState.settingsOpen;
      renderSettingsPane();
    };
    modePillEl.onclick = () => {
      agentState.settingsOpen = !agentState.settingsOpen;
      renderSettingsPane();
    };
    q('new').onclick = () => {
      agentState.abortCtrl?.abort();
      agentState.messages = [];
      agentState.contextAttached = true;
      renderBody();
      renderContextChip();
      inputEl.focus();
    };
    q('expand').onclick = () => {
      agentState.expanded = !agentState.expanded;
      panelEl.classList.toggle('is-expanded', agentState.expanded);
    };
    q('close').onclick = () => api.setOpen(false);
    q('attach').onclick = () => {
      agentState.contextAttached = true;
      renderContextChip();
      if (agentState.mentionOpen) { mentionPop.hidden = true; agentState.mentionOpen = false; }
      else openMentionPicker();
    };
    sendBtn.onclick = () => submitPrompt();

    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitPrompt();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (agentState.mentionOpen) {
          mentionPop.hidden = true;
          agentState.mentionOpen = false;
        } else {
          api.setOpen(false);
        }
      }
    });
    inputEl.addEventListener('input', () => {
      if (inputEl.value.endsWith('@')) openMentionPicker();
      else if (agentState.mentionOpen && !inputEl.value.includes('@')) {
        mentionPop.hidden = true;
        agentState.mentionOpen = false;
      }
    });

    const api = {
      isOpen: () => agentState.open,
      setOpen(next) {
        agentState.open = Boolean(next);
        panelEl.hidden = !agentState.open;
        if (agentState.open) {
          agentState.contextAttached = true;
          renderContextChip();
          renderBody();
          requestAnimationFrame(() => inputEl.focus());
        } else {
          mentionPop.hidden = true;
          agentState.mentionOpen = false;
        }
        onAction?.({ type: 'toggle-state', open: agentState.open });
      },
      toggle() { api.setOpen(!agentState.open); },
      syncContext() {
        if (!agentState.open) return;
        renderContextChip();
        if (!agentState.messages.length) renderBody();
      },
      ask(promptText) {
        if (!promptText) return;
        if (!agentState.open) api.setOpen(true);
        agentState.contextAttached = true;
        renderContextChip();
        submitPrompt(promptText);
      }
    };
    return api;
  }

  global.WseAtlasAgent = { mount };
})(window);
