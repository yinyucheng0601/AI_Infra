window.WseSwimlaneController = {mount(host) {
  'use strict';
  const { ask, $, C, HW_ORDER, state, runtime, hasView, isSplit, esc, currentLayer, syncGraphToComm, applySwimlaneLevelToChip, setViews, soloView, closeView, setScopeLayer, paneActions, renderGraphCanvas, triggerHwZoomAnim, renderChipPane, renderAll } = host;
  // ==================== Pane 3: 480-PE Execution Swimlane ====================

  function ensureSwimlaneMounted() {
    if (runtime.swimPanel || !window.WseSwimlanePanel) return runtime.swimPanel;
    const wrap = $('swimlane-mount');
    runtime.swimPanel = window.WseSwimlanePanel.mount(wrap, {
      onAskAi:ask,
      onSelectOperator: (opId, selInfo, capLayerId) => {
        runtime.suppressSwimOpPush = true;
        state.filterFamily = null;
        if (selInfo?.event) {
          state.hwPe = selInfo.event[2] % 4;
        }
        if (opId) {
          const curL = currentLayer();
          const curMapped = curL ? window.WseSwimlanePanel.FAMILY_TO_CAPTURE_LAYER[curL.family] : null;
          const capNum = capLayerId && /^L(\d+)$/.test(capLayerId) ? Number(capLayerId.slice(1)) : null;
          if (!curL || (capNum != null && curL.id !== capLayerId && curMapped !== capNum)) {
            state.layerId = capLayerId || 'L0';
          }
          if (hasView('graph')) state.modelCamera = 'front';
          state.operatorId = opId;
          const evKid = selInfo?.event?.[3];
          const ds = C?.getDataset();
          if (ds && evKid != null && ds.nodes?.[evKid]) {
            if (state.commKernelId !== evKid) {
              state.commKernelId = evKid;
              state.focusCore = null;
            }
          } else {
            syncGraphToComm(opId, null);
          }
        } else {
          state.operatorId = null;
        }
        runtime.lastSyncedSwimOp = state.operatorId;
        renderAll(false);
        runtime.suppressSwimOpPush = false;
      },
      onSelectLayer: layerId => {
        state.filterFamily = null;
        state.focusCore = null;
        setScopeLayer(layerId, { openFront: hasView('graph') });
      },
      onHardwareChange: ({ dev, core }) => {
        const prevIdx = HW_ORDER.indexOf(state.hwLevel);
        const levelChanged = applySwimlaneLevelToChip(dev, core);
        const nextIdx = HW_ORDER.indexOf(state.hwLevel);
        if (hasView('chip')) {
          renderChipPane(levelChanged);
          if (levelChanged) triggerHwZoomAnim(nextIdx - prevIdx);
        }
        if (hasView('graph')) renderGraphCanvas(false);
      },
      onJumpSpatial: ({ dev, core }) => {
        if (dev >= 0 && core >= 0) {
          state.hwReticle = 'R' + dev;
          state.hwCore = 'c' + (dev * 30 + core);
          state.focusCore = state.hwCore;
          state.hwLevel = 'core';
        }
        if (!hasView('chip')) setViews(['chip', 'swimlane'], { syncHardware: false });
        else renderAll(true);
      }
    });
    return runtime.swimPanel;
  }

  function renderSwimlanePane() {
    if (!hasView('swimlane')) return;
    const sp = ensureSwimlaneMounted();
    const bar = $('swim-bar');
    const curL = currentLayer();
    if (!sp) return;

    const prevCap = sp.getCurrentCaptureInfo().layer;
    sp.setLayerContext(curL?.id || null, curL?.family || null);
    const diff=state.showDiffOverlay?window.WseTrackA.computeDiffSummary(state,host.getSramProfile):null;
    sp.setComparison(diff?.isChanged?{active:true,hasDiff:true,badgeSummary:'Trace 保持原值',estLatencyDeltaPct:diff.estLatencyDeltaPct}:null);
    const capInfo = sp.getCurrentCaptureInfo();
    if (capInfo.layer !== prevCap) runtime.lastSyncedSwimOp = undefined;

    $('capture-info').classList.toggle('is-example', !capInfo.exact);
    $('capture-summary').innerHTML = `
      <span class="swim-status-badge ${capInfo.exact ? 'is-real' : 'is-schematic'}">${capInfo.exact ? '实测采集' : '代表层'} · L${capInfo.layer}</span>
      <span>${esc(capInfo.label)} · 480 PE 仿真泳道</span>
      <small>WSEsim PR #3778</small>`;
    bar.innerHTML = isSplit() ? `
        ${paneActions('swim', '泳道')}` : '';

    if ($('btn-solo-swim')) $('btn-solo-swim').onclick = () => soloView('swimlane');
    if ($('btn-close-swim')) $('btn-close-swim').onclick = () => closeView('swimlane');

    if (!runtime.suppressSwimOpPush && state.operatorId !== runtime.lastSyncedSwimOp) {
      runtime.lastSyncedSwimOp = state.operatorId;
      sp.selectOperator(state.operatorId, { zoom: Boolean(state.operatorId) });
    }
    sp.resize();
  }

  return { ensureSwimlaneMounted, renderSwimlanePane };
}};
