window.WseConfigDrawer = {mount(host) {
  'use strict';
  const { $, E, state, esc, showToast, renderAll } = host;
  // ==================== Business Config Drawer ====================

  function renderConfigDrawer() {
    const drawer = $('config-drawer');
    $('btn-config').setAttribute('aria-expanded', String(state.configOpen));
    if (!state.configOpen || !state.modelDoc) { drawer.hidden = true; return; }
    drawer.hidden = false;
    const dims = state.modelDoc.model.dimensions, labels = state.modelDoc.model.dimensionLabels || {};
    const layerDoc = state.modelDoc.layers.find(l => l.id === state.layerId);
    drawer.innerHTML = `
      <div class="panel-head"><h3>业务输入与模型维度配置</h3><button type="button" id="btn-close-config" aria-label="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button></div>
      <div class="panel-body">
        <dl class="kv-list"><dt>模型名称</dt><dd>${esc(state.modelDoc.model.name)}</dd><dt>配置</dt><dd>${E.modelSignature(state.modelDoc) === state.modelBaselineSig ? '默认' : '自定义'}</dd><dt>总层数</dt><dd>${state.graph.layers.length}</dd><dt>整网 FLOPs</dt><dd>${E.formatFlops(state.graph.totalFlops)}</dd></dl>
        <div class="panel-section"><h4>模型维度（修改后实时重编译）</h4>
          <div class="dims-grid">${Object.entries(dims).map(([k, v]) => `<label class="field">${esc(labels[k] || k)} (${esc(k)})<input type="number" min="1" step="1" data-dim="${esc(k)}" value="${v}"></label>`).join('')}</div>
        </div>
        ${layerDoc ? `<div class="panel-section"><h4>当前层 (${esc(layerDoc.id)}) Family</h4><label class="field"><select id="sel-layer-family">${Object.entries(state.modelDoc.families).map(([id, f]) => `<option value="${esc(id)}" ${id === layerDoc.family ? 'selected' : ''}>${esc(id)} · ${esc(f.title)}</option>`).join('')}</select></label></div>` : ''}
        <div style="display:flex;gap:8px;"><button type="button" class="primary-btn ui-action" id="btn-apply-dims">应用并重编译</button><button type="button" class="secondary-btn ui-action" id="btn-reset-dims">恢复默认</button></div>
      </div>`;
    $('btn-close-config').onclick = () => { state.configOpen = false; renderConfigDrawer(); };
    $('btn-apply-dims').onclick = () => {
      const nextDoc = structuredClone(state.modelDoc);
      drawer.querySelectorAll('[data-dim]').forEach(inp => { nextDoc.model.dimensions[inp.dataset.dim] = Number(inp.value); });
      if ($('sel-layer-family') && layerDoc) {
        const target = nextDoc.layers.find(l => l.id === layerDoc.id);
        if (target) target.family = $('sel-layer-family').value;
      }
      try {
        state.graph = E.compileModel(nextDoc); state.modelDoc = nextDoc;
      state.referenceDoc = JSON.stringify(state.modelDoc) === JSON.stringify(state.modelOrigin) ? state.modelDoc : null;
        showToast('模型已重编译：张量形状与 FLOPs 已更新'); renderAll(false);
      } catch (err) { showToast(err.message, true); }
    };
    $('btn-reset-dims').onclick = () => {
      if (!state.modelOrigin) return;
      state.referenceDoc = state.modelDoc = structuredClone(state.modelOrigin); state.graph = E.compileModel(state.modelDoc);
      showToast('已恢复默认 Reference 配置'); renderAll(false);
    };
  }

  return { renderConfigDrawer };
}};
