/* WSE Atlas AI-Workspace Bridge Module
 * Encapsulates high-level AI <-> Canvas interactions:
 *   1. Direct canvas highlighting (redundant edges, covering paths, tasks, comm flows, swimlane gaps)
 *   2. What-if parameter simulation (SRAM limit / quantization) with one-click snapshot revert
 *   3. Inline contextual "Ask AI" triggers across Inspectors & Diagnostics Center
 */
(function (global) {
  'use strict';

  let whatIfSnapshot = null;

  const EXTRA_TOOLS = [
    {
      type: 'function',
      function: {
        name: 'highlight_redundant_edge',
        description: '直接在计算图上高亮某条 Orchestrator 冗余依赖边（标红）及其绿色传递覆盖路径，并自动展开对应算子展示内部 Task。',
        parameters: {
          type: 'object',
          properties: {
            layerId: { type: 'string', description: '层 ID，如 L0、L2、L24' },
            edgeId: { type: 'string', description: '可选，边 ID（如 "4->8"）；不填则自动高亮该层第一条冗余边' }
          },
          required: ['layerId']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'simulate_sram_what_if',
        description: '对全网累加 SRAM 进行 What-if 假设推演（调整红线阈值 MB 或切换 fp8/bf16 量化），对比推演前后超限核数与峰值，并可实时应用到芯片 SRAM 热力图（支持一键还原）。',
        parameters: {
          type: 'object',
          properties: {
            limitMB: { type: 'number', description: '新的 SRAM 红线阈值（MB），如 100、128、142' },
            quantMode: { type: 'string', enum: ['fp8', 'bf16'], description: '新的量化精度，fp8 或 bf16' },
            applyToCanvas: { type: 'boolean', description: '是否同步在芯片画布实时预览，默认 true' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'focus_chip_comm',
        description: '切到芯片「搬运」镜头，展示 2.5D 跨核搬运流线动画，可选聚焦特定 Kernel 或物理核的收发流量。',
        parameters: {
          type: 'object',
          properties: {
            kernelId: { type: 'number', description: '可选，Kernel ID（如 134 稀疏注意力计算）' },
            coreId: { type: 'string', description: '可选，物理核 ID（如 c0、c32）' },
            dir: { type: 'string', enum: ['recv', 'send'], description: '可选，查看接收或外发方向' }
          }
        }
      }
    }
  ];

  function handleExtendedAction(act, host) {
    if (!act || !act.type || !host) return false;
    const { state, hasView, isSplit, setViews, renderAll, showToast, stopAnimations } = host;

    if (act.type === 'highlight-edge') {
      stopAnimations?.();
      state.tensorViewOpen = false;
      state.modelCamera = 'front';
      state.graphMode = 'tasks'; state.taskInline=true; state.pendingTaskFocus=true;
      state.taskEdgeFilter = 'all';
      if (act.layerId) state.layerId = act.layerId;
      else if (!state.layerId) state.layerId = 'L0';
      const layer = state.graph?.layers?.find(l => l.id === state.layerId) || null;
      const dag = global.WseTaskDag?.analyzeCapture?.(state.layerId, layer?.family || null);
      const targetEdge = dag
        ? (act.edgeId ? dag.edges.find(e => e.id === act.edgeId) : dag.redundantEdges[0])
        : null;
      state.selectedTaskEdgeId = targetEdge?.id || null;
      state.selectedTaskId = null;
      state.activeTaskCores = null;
      if (targetEdge && dag) {
        const fromOp = dag.taskById.get(targetEdge.from)?.opId;
        const toOp = dag.taskById.get(targetEdge.to)?.opId;
        if (fromOp) state.openOps.add(fromOp);
        if (toOp) state.openOps.add(toOp);
      }
      if (!isSplit()) state.opInspectorOpen = true;
      if (!hasView('graph')) setViews(['graph', state.views[0] || 'chip'], { syncHardware: false });
      else renderAll(false);
      return true;
    }

    if (act.type === 'highlight-task') {
      stopAnimations?.();
      state.tensorViewOpen = false;
      state.modelCamera = 'front';
      state.graphMode = 'tasks'; state.taskInline=true; state.pendingTaskFocus=true;
      if (act.layerId) state.layerId = act.layerId;
      else if (!state.layerId) state.layerId = 'L0';
      const layer = state.graph?.layers?.find(l => l.id === state.layerId) || null;
      const dag = global.WseTaskDag?.analyzeCapture?.(state.layerId, layer?.family || null);
      const t = (dag && act.taskId != null) ? dag.taskById.get(Number(act.taskId)) : null;
      if (t) {
        state.selectedTaskId = t.id;
        state.selectedTaskEdgeId = null;
        state.activeTaskCores = t.coreList;
        if (t.opId) {
          state.operatorId = t.opId;
          state.openOps.add(t.opId);
        }
      }
      if (!isSplit()) state.opInspectorOpen = true;
      if (!hasView('graph')) setViews(['graph', state.views[0] || 'chip'], { syncHardware: false });
      else renderAll(false);
      return true;
    }

    if (act.type === 'focus-comm') {
      const C = global.WseAtlasComm;
      state.hwLevel = 'chip';
      state.chipOverlay = 'deploy';
      state.hwOverlayMode = 'task';
      if (act.kernelId != null) state.commKernelId = Number(act.kernelId);
      else if (C?.getDataset()) {
        const ds = C.getDataset();
        const curOv = C.computeRoleOverlay(ds, state.commKernelId);
        if (!curOv?.hasRoute) {
          const rk = C.kernelList(ds).find(it => it.k === 134 && it.hasRoute) || C.kernelList(ds).find(it => it.hasRoute);
          if (rk) state.commKernelId = rk.k;
        }
      }
      state.focusCore = act.coreId || null;
      if (act.dir === 'send' || act.dir === 'recv') state.commTrafficDir = act.dir;
      if (!hasView('chip')) setViews(hasView('graph') ? ['graph', 'chip'] : ['chip'], { syncHardware: false });
      else renderAll(true);
      return true;
    }

    if (act.type === 'what-if-sram') {
      if (!whatIfSnapshot) {
        whatIfSnapshot = {
          sramLimitMB: state.sramLimitMB,
          sramQuantMode: state.sramQuantMode,
          chipOverlay: state.chipOverlay,
          hwOverlayMode: state.hwOverlayMode,
          hwLevel: state.hwLevel, hwInspectorOpen:state.hwInspectorOpen, views:[...state.views], focusCore:state.focusCore, hwReticleFilter:state.hwReticleFilter
        };
      }
      if (act.limitMB) state.sramLimitMB = Number(act.limitMB);
      if (act.quantMode === 'fp8' || act.quantMode === 'bf16') state.sramQuantMode = act.quantMode;
      state.hwLevel = 'chip';
      state.chipOverlay = 'sram';
      state.hwOverlayMode = 'deploy';
      state.hwInspectorOpen = true;
      if (!hasView('chip')) setViews(hasView('graph') ? ['graph', 'chip'] : ['chip'], { syncHardware: false });
      else renderAll(false);
      showToast?.(`What-if 预览：SRAM 阈值 ${state.sramLimitMB} MB · ${state.sramQuantMode.toUpperCase()}`);
      return true;
    }

    if (act.type === 'revert-what-if') {
      if (!whatIfSnapshot) {
        showToast?.('当前没有待还原的 What-if 推演状态');
        return true;
      }
      const {views,...settings}=whatIfSnapshot;
      Object.assign(state,settings);
      whatIfSnapshot=null;
      setViews(views,{syncHardware:false});
      showToast?.('已还原到 What-if 推演前配置');
      return true;
    }

    return false;
  }

  function executeExtendedTool(name, args, ctx, onAction, collectedActions) {
    const E = global.WseAtlasEngine;
    const { graph, deployDoc, layer, state } = ctx;

    if (name === 'highlight_redundant_edge') {
      const lid = String(args.layerId || layer?.id || 'L0').toUpperCase();
      const targetLayer = graph?.layers?.find(l => l.id === lid) || layer;
      const dag = global.WseTaskDag?.analyzeCapture?.(lid, targetLayer?.family || null);
      if (!dag) return { handled: true, result: { error: '未载入 Orchestrator Task 采集数据' } };
      const edge = args.edgeId
        ? dag.edges.find(e => e.id === args.edgeId)
        : dag.redundantEdges[0];
      if (!edge) return { handled: true, result: { error: `在 ${lid} 未找到目标边 ${args.edgeId || ''}` } };
      const act = { type: 'highlight-edge', layerId: lid, edgeId: edge.id };
      onAction?.(act);
      collectedActions.push({ label: `高亮 ${lid} · T${edge.from}→T${edge.to}`, action: act });
      return {
        handled: true,
        result: {
          ok: true,
          layerId: lid,
          edge: `T${edge.from} (${edge.fromName}) -> T${edge.to} (${edge.toName})`,
          kind: edge.kind,
          overlapCores: edge.overlapCount,
          coveringPath: (edge.coveringPath || []).map(id => `T${id}`).join(' -> ')
        }
      };
    }

    if (name === 'simulate_sram_what_if') {
      if (!E?.computeSramProfile) return { handled: true, result: { error: 'SRAM 评估引擎未加载' } };
      const curLimit = state?.sramLimitMB || 128;
      const curQuant = state?.sramQuantMode || 'fp8';
      const nextLimit = Number(args.limitMB) || curLimit;
      const nextQuant = (args.quantMode === 'fp8' || args.quantMode === 'bf16') ? args.quantMode : curQuant;

      const before = E.computeSramProfile(ctx.modelDoc, deployDoc, { hwScale:state.hwScale, limitMB: curLimit, quantMode: curQuant });
      const after = E.computeSramProfile(ctx.modelDoc, deployDoc, { hwScale:state.hwScale, limitMB: nextLimit, quantMode: nextQuant });
      const apply = args.applyToCanvas !== false;

      if (apply) {
        onAction?.({ type: 'what-if-sram', limitMB: nextLimit, quantMode: nextQuant });
        collectedActions.push(
          { label: `预览 ${nextLimit} MB · ${nextQuant.toUpperCase()}`, action: { type: 'what-if-sram', limitMB: nextLimit, quantMode: nextQuant } },
          { label: '↩ 一键还原推演前配置', action: { type: 'revert-what-if' } }
        );
      }

      return {
        handled: true,
        result: {
          before: { limitMB: curLimit, quantMode: curQuant, overCount: before.overCount, peakMB: +(before.maxCore?.totalMB || 0).toFixed(1) },
          after: { limitMB: nextLimit, quantMode: nextQuant, overCount: after.overCount, peakMB: +(after.maxCore?.totalMB || 0).toFixed(1) },
          deltaOverCores: after.overCount - before.overCount,
          appliedToCanvas: apply
        }
      };
    }

    if (name === 'focus_chip_comm') {
      const act = {
        type: 'focus-comm',
        kernelId: args.kernelId != null ? Number(args.kernelId) : undefined,
        coreId: args.coreId || undefined,
        dir: args.dir || undefined
      };
      onAction?.(act);
      collectedActions.push({
        label: act.coreId ? `聚焦 ${act.coreId} 跨核搬运` : '打开芯片 2.5D 搬运流线',
        action: act
      });
      return { handled: true, result: { ok: true, focused: act } };
    }

    return { handled: false };
  }

  global.WseAiBridge = {
    EXTRA_TOOLS,
    handleExtendedAction,
    executeExtendedTool
  };
})(window);
