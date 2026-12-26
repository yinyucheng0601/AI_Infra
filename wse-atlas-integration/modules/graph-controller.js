window.WseGraphController = {mount(host) {
  'use strict';
  const { getAgentApi, $, E, V, TO, TS, C, state, runtime, hasView, isSplit, isTensorViewActive, inlineTasks, clearTask, isTaskDagActive, esc, showToast, backboneLayers, currentLayer, currentOperator, syncGraphToComm, syncStepTensor, alignOpForTensor, setViews, setScopeFullModel, setScopeLayer, enterTensorView, renderChipPane, renderSwimlanePane, renderAll } = host;
  // ==================== Pane 1: Graph & Model Stack ====================

  function activeDataMode() {
    return state.modelCamera === 'front' ? state.frontDataMode : state.dataMode;
  }

  function renderViewLayersControl() {
    const btn = $('btn-view-layers');
    const dot = $('view-layers-dot');
    const pop = $('view-layers-popover');
    const toolsBar = document.querySelector('#pane-graph .canvas-tools');
    if (!btn || !pop || !hasView('graph')) return;

    const inDrill = isTensorViewActive() || isTaskDagActive();
    if (toolsBar) toolsBar.hidden = isTaskDagActive() && !inlineTasks();
    if (inDrill) {
      pop.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      return;
    }

    const isFront = state.modelCamera === 'front';
    const hasActiveOverlay = isFront
      ? (state.frontDataMode !== 'off' || state.showDeps || state.openOps.size > 0 || state.opInspectorOpen || state.showConfigSnippet)
      : (state.dataMode !== 'off' || state.showDeps || state.showConfigSnippet);

    if (dot) dot.hidden = !hasActiveOverlay;
    btn.setAttribute('aria-expanded', String(Boolean(state.viewMenuOpen)));
    if (!state.viewMenuOpen) { pop.hidden = true; return; }

    pop.hidden = false;
    const dm = activeDataMode();
    const layer = currentLayer();
    const anyOpen = state.openOps.size > 0;
    const dataTitle = isFront ? '图内张量托盘' : '底部张量观察坞';
    pop.innerHTML = `
      <div class="vl-head">
        <h4>${isFront ? '计算图视图与图层' : '模型视图与图层'}</h4>
        <button type="button" class="vl-close" id="btn-close-vl" aria-label="收起图层面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
      </div>
      <div class="vl-group">
        <div class="vl-label">${dataTitle}</div>
        <div class="seg vl-seg ui-switch" role="group" aria-label="数据显示模式">
          <button type="button" data-dmode="off" aria-pressed="${dm === 'off'}">关</button>
          <button type="button" data-dmode="relevant" aria-pressed="${dm === 'relevant'}">相关</button>
          <button type="button" data-dmode="all" aria-pressed="${dm === 'all'}">全部</button>
        </div>
      </div>
      <div class="vl-group">
        <div class="vl-label">画布图层</div>
        <div class="vl-rows">
          <button type="button" class="vl-row" id="btn-toggle-deps" aria-pressed="${state.showDeps}">
            <span>${isFront ? '层内依赖连线' : '跨层依赖连线'}</span>
            <i class="vl-switch" aria-hidden="true"></i>
          </button>
          ${isFront ? `
          <button type="button" class="vl-row" id="btn-toggle-all-ops" aria-pressed="${anyOpen}">
            <span>${anyOpen ? '收起全部算子步骤' : '展开全部算子步骤'}</span>
            <em class="vl-tag ui-tag">${anyOpen ? `${state.openOps.size} 已展开` : '已收起'}</em>
          </button>` : ''}
        </div>
      </div>
      <div class="vl-group">
        <div class="vl-label">辅助面板</div>
        <div class="vl-rows">
          ${isFront ? `
          <button type="button" class="vl-row" id="btn-toggle-op-inspector" aria-pressed="${state.opInspectorOpen}">
            <span>算子详情面板</span>
            <i class="vl-switch" aria-hidden="true"></i>
          </button>` : ''}
          <button type="button" class="vl-row" id="btn-toggle-cfg-snip" aria-pressed="${state.showConfigSnippet}">
            <span>配置 JSON 片段</span>
            <i class="vl-switch" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    `;

    $('btn-close-vl').onclick = () => { state.viewMenuOpen = false; renderViewLayersControl(); };
    pop.querySelectorAll('[data-dmode]').forEach(b => {
      b.onclick = () => {
        if (isFront) state.frontDataMode = b.dataset.dmode;
        else {
          state.dataMode = b.dataset.dmode;
          if (state.dataMode === 'off') { state.selectedTensorKey = null; state.previewTensorKey = null; }
        }
        renderAll(false);
      };
    });
    $('btn-toggle-deps').onclick = () => { state.showDeps = !state.showDeps; renderAll(false); };
    $('btn-toggle-cfg-snip').onclick = () => { state.showConfigSnippet = !state.showConfigSnippet; renderAll(false); };
    if ($('btn-toggle-all-ops') && layer) {
      $('btn-toggle-all-ops').onclick = () => {
        if (state.openOps.size > 0) { state.portOverview=null; state.openOps.clear(); }
        else layer.operators.forEach(o => { if (o.steps.length) state.openOps.add(o.id); });
        renderAll(true);
      };
    }
    if ($('btn-toggle-op-inspector')) {
      $('btn-toggle-op-inspector').onclick = () => {
        state.opInspectorOpen = !state.opInspectorOpen;
        renderViewLayersControl();
        renderOpInspector();
        renderGraphCanvas(true);
      };
    }
  }

  function splitValueUnit(str) {
    const m = String(str || '').match(/^([\d.,]+)\s*(.*)$/);
    return m ? { num: m[1], unit: m[2] } : { num: str, unit: '' };
  }

  function bucketBytes(records) {
    let bytes = 0, unsized = 0;
    for (const r of records) {
      const b = E.byteCount(r.tensor);
      if (b == null) unsized += 1;
      else bytes += b;
    }
    return { bytes, unsized };
  }

  function renderMetricsHud() {
    const hud = $('metrics-hud');
    hud.classList.toggle('task-summary',inlineTasks());
    if (!hasView('graph') || !state.graph || isTensorViewActive() || (isTaskDagActive() && !inlineTasks())) { hud.hidden = true; return; }
    hud.hidden = false;
    const layer = currentLayer();
    if (state.modelCamera === 'front' && isTaskDagActive()) {
      const dag = window.WseTaskDag?.analyzeCapture?.(layer?.id || 'L0', layer?.family || 'SWA') || null;
      hud.classList.add('is-compact');
      if (!dag) {
        hud.innerHTML = `<div class="mh-vhead"><span>编排依赖</span></div><div class="mh-vempty">当前未载入采集数据</div>`;
        return;
      }
      const totalEdges = dag.edges.length;
      const dataCnt = dag.dataEdges.length;
      const redCnt = dag.redundantEdges.length;
      const dataPct = totalEdges ? (dataCnt / totalEdges) * 100 : 100;
      const redPct = totalEdges ? (redCnt / totalEdges) * 100 : 0;
      const allTasksOpen = dag.tasks.length > 0 && dag.tasks.every(t => !t.opId || state.openOps.has(t.opId));
      hud.innerHTML = `
        <div class="mh-vhead">
          <span>编排依赖概览</span>
          ${!dag.exact && layer ? `<em class="mh-vtag" title="${esc(layer.id)} 映射至同构实测代表层 ${dag.layerId}">映射 ${dag.layerId}</em>` : `<em class="mh-vtag">${esc(dag.layerId)} 实测</em>`}
        </div>
        <div class="mh-vkpi-grid">
          <div class="mh-vkpi"><b>${dag.tasks.length}</b><span>下发 Task</span></div>
          <div class="mh-vkpi"><b>${totalEdges}</b><span>总依赖边</span></div>
        </div>
        <div class="mh-vbar" aria-hidden="true">
          ${dataCnt ? `<span style="width:${dataPct.toFixed(1)}%;background:#6cb0ff"></span>` : ''}
          ${redCnt ? `<span style="width:${redPct.toFixed(1)}%;background:#f59e0b"></span>` : ''}
        </div>
        <div class="mh-vrows">
          <div class="mh-vrow"><span class="mh-vkey"><i style="background:#6cb0ff"></i>真实依赖</span><span class="mh-vval"><b>${dataCnt}</b><em>${dataPct.toFixed(0)}%</em></span></div>
          <div class="mh-vrow ${redCnt ? 'is-warn' : ''}"><span class="mh-vkey"><i style="background:#f59e0b"></i>可裁剪冗余</span><span class="mh-vval"><b>${redCnt}</b><em>${redPct.toFixed(0)}%</em></span></div>
        </div>
        <div class="mh-vdiv"></div>
        <div class="mh-vsec-lbl">任务与依赖筛选</div>
        <div class="mh-vseg" role="group" aria-label="Task 依赖边筛选">
          <button type="button" data-task-ef="all" aria-pressed="${state.taskEdgeFilter === 'all'}">全部</button>
          <button type="button" data-task-ef="redundant" aria-pressed="${state.taskEdgeFilter === 'redundant'}">仅冗余</button>
          <button type="button" data-task-ef="dead" aria-pressed="${state.taskEdgeFilter==='dead'}">仅孤立 (${dag.deadTasks.length})</button>
          <button type="button" data-task-ef="clean"  aria-pressed="${state.taskEdgeFilter === 'clean'}">裁剪预览</button>
        </div>
        <div class="mh-vactions">
          <button type="button" class="mh-vbtn" id="btn-toggle-all-tasks" title="${allTasksOpen ? '收起算子内的 Task 卡片，回归紧凑底图' : '展开全部算子内部的 Task 卡片'}">
            <span>${allTasksOpen ? '收起全部 Task' : '展开全部 Task'}</span>
          </button>
          ${!state.opInspectorOpen ? `<button type="button" class="mh-vbtn is-accent" id="btn-reopen-task-diag">诊断列表 (${redCnt})</button>` : ''}
        </div>`;
      hud.querySelectorAll('[data-task-ef]').forEach(btn => {
        btn.onclick = () => {
          clearTask();
          state.taskEdgeFilter = btn.dataset.taskEf;
          if(state.taskEdgeFilter==='dead'){
            state.operatorId=null;
            state.openOps=new Set(dag.deadTasks.map(t=>t.opId).filter(Boolean));
            state.opInspectorOpen=true;
          }
          renderAll(false);
        };
      });
      if ($('btn-toggle-all-tasks') && layer) {
        $('btn-toggle-all-tasks').onclick = () => {
          if (allTasksOpen) state.openOps.clear();
          else state.openOps=new Set(dag.tasks.map(t=>t.opId).filter(Boolean));
          renderAll(false);
        };
      }
      if ($('btn-reopen-task-diag')) {
        $('btn-reopen-task-diag').onclick = () => {
          state.opInspectorOpen = true;
          renderAll(false);
        };
      }
      return;
    }
    const op = state.modelCamera === 'front' ? currentOperator(layer) : null;
    const records = E.scopeTensors(state.graph, layer, op);
    const inStat = bucketBytes(records.filter(r => r.read && !r.write));
    const outStat = bucketBytes(records.filter(r => r.write && !r.read));
    const midStat = bucketBytes(records.filter(r => r.read && r.write));
    const totalBytes = inStat.bytes + outStat.bytes + midStat.bytes;
    const flops = op ? op.flops : (layer ? layer.flops : state.graph.totalFlops);

    const flopsParts = splitValueUnit(E.formatFlops(flops));
    const dataParts = splitValueUnit(E.formatBytes(totalBytes));
    const visWeight = b => (b > 0 ? Math.max(6, Math.log10(b + 10) * 10) : 0);
    const wIn = visWeight(inStat.bytes), wMid = visWeight(midStat.bytes), wOut = visWeight(outStat.bytes);
    const wSum = (wIn + wMid + wOut) || 1;

    const scopeLabel = op
      ? `${layer.label} · ${op.name}`
      : layer
        ? `${layer.label} · ${layer.family}`
        : `${state.graph.layers.length} Layers · Full Model`;

    const isFront = state.modelCamera === 'front';
    hud.classList.toggle('is-compact', isFront);
    if (isFront) {
      hud.innerHTML = `
        <span class="mh-chip"><b>${flopsParts.num}</b> ${flopsParts.unit}</span>
        <span class="mh-chip"><b>${dataParts.num}</b> ${dataParts.unit}</span>
        <span class="mh-chip is-sub"><i style="background:var(--token-blue)"></i>In ${E.formatBytes(inStat.bytes)}</span>
        <span class="mh-chip is-sub"><i style="background:var(--data-green)"></i>Mid ${E.formatBytes(midStat.bytes)}</span>
        <span class="mh-chip is-sub"><i style="background:var(--wse-scalar)"></i>Out ${E.formatBytes(outStat.bytes)}</span>`;
      return;
    }

    hud.innerHTML = `
      <div class="mh-scope">
        <span>${esc(scopeLabel)}</span>
        ${layer && state.modelCamera !== 'front' ? `<button type="button" id="btn-clear-layer">全部</button>` : ''}
      </div>
      <div>
        <div class="mh-hero">
          <span class="mh-num">${flopsParts.num}</span>
          <span class="mh-unit">${flopsParts.unit}</span>
        </div>
        <div class="mh-cap">Matrix products</div>
      </div>
      <div>
        <div class="mh-hero">
          <span class="mh-num sm">${dataParts.num}</span>
          <span class="mh-unit">${dataParts.unit}${inStat.unsized ? ` + ${inStat.unsized} unsized` : ''}</span>
        </div>
        <div class="mh-bar" aria-hidden="true">
          ${wIn ? `<span style="width:${(wIn / wSum * 100).toFixed(1)}%;background:var(--token-blue)"></span>` : ''}
          ${wMid ? `<span style="width:${(wMid / wSum * 100).toFixed(1)}%;background:var(--data-green)"></span>` : ''}
          ${wOut ? `<span style="width:${(wOut / wSum * 100).toFixed(1)}%;background:var(--wse-scalar)"></span>` : ''}
        </div>
        <div class="mh-micro-legend">
          <span><i style="background:var(--token-blue)"></i>In <b>${E.formatBytes(inStat.bytes)}</b></span>
          <span><i style="background:var(--data-green)"></i>Mid <b>${E.formatBytes(midStat.bytes)}</b></span>
          <span><i style="background:var(--wse-scalar)"></i>Out <b>${E.formatBytes(outStat.bytes)}</b></span>
        </div>
      </div>
    `;
    if ($('btn-clear-layer')) {
      $('btn-clear-layer').onclick = () => setScopeFullModel();
    }
  }

  function renderIdentityAndDial() {
    const idBox = $('identity');
    const title = $('identity-title');
    const sub = $('identity-sub');
    const dial = $('view-dial');
    if (!hasView('graph') || isTensorViewActive() || isTaskDagActive()) { idBox.hidden = true; dial.hidden = true; return; }

    const layer = currentLayer();
    idBox.hidden = state.modelCamera === 'front' || !layer;
    dial.hidden = false;
    if (layer) {
      const cores = E.layerCores(state.deployDoc, layer);
      title.textContent = layer.label;
      sub.textContent = `${layer.family} · ${layer.operators.length} 算子 · ${cores.length} 核`;
    }
    drawDial(dial,state.modelCamera);
  }

  function drawDial(dial,mode,flatLabel='Front') {
    const cap = mode === 'iso' ? '2.5D' : mode === 'front' ? flatLabel : 'Side';
    dial.querySelector('.dial-caption').textContent = cap;
    dial.querySelector('g:has(.dial-marker)').setAttribute('transform', 'rotate(' + ({iso:-35,front:0,side:90})[mode] + ' 74 74)');
    const cubePaths = mode === 'iso'
      ? ['M74 45 99 59 74 74 49 59Z', 'M49 59 74 74 74 103 49 88Z', 'M74 74 99 59 99 88 74 103Z']
      : ['M49 49H99V99H49Z', 'M49 49H99V99H49Z', 'M49 49H99V99H49Z'];
    dial.querySelectorAll('.dial-cube path').forEach((p, i) => p.setAttribute('d', cubePaths[i]));
  }

  function renderLayerTypesDock() {
    const dock = $('layer-types-dock');
    if (!hasView('graph') || state.modelCamera === 'front' || isTaskDagActive() || !state.graph || !state.modelDoc) {
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    const counts = new Map();
    for (const l of backboneLayers()) counts.set(l.family, (counts.get(l.family) || 0) + 1);
    const families = Object.entries(state.modelDoc.families || {}).filter(([id]) => counts.has(id));
    dock.innerHTML = families.map(([famId, fam]) => {
      const cnt = counts.get(famId) || 0;
      const meta = E.FAMILY_META[famId] || { color: '#6cb0ff' };
      const pressed = state.filterFamily === famId;
      const src = (fam.sources || []).map(s => s.label).join(' · ');
      const tip = `${famId} · ${fam.title} · ${cnt} layer${cnt === 1 ? '' : 's'}${src ? ' · Golden: ' + src : ''} · 点击锁定筛选，悬停预览分布`;
      return `<button type="button" class="lt-chip" data-lt="${esc(famId)}" data-tooltip="${esc(tip)}" aria-pressed="${pressed}" style="--lt-color:${meta.color}"><i></i><span>${esc(famId)}</span><em>${cnt}</em></button>`;
    }).join('');

    dock.querySelectorAll('[data-lt]').forEach(btn => {
      const famId = btn.dataset.lt;
      btn.onpointerenter = () => { if (state.previewFamily !== famId) { state.previewFamily = famId; renderGraphCanvas(false); } };
      btn.onpointerleave = () => { if (state.previewFamily) { state.previewFamily = null; renderGraphCanvas(false); } };
      btn.onclick = () => {
        state.previewFamily = null;
        if (state.filterFamily === famId) state.filterFamily = null;
        else {
          state.filterFamily = famId;
          const match = backboneLayers().find(l => l.family === famId);
          if (match) {
            state.layerId = match.id;
            state.operatorId = null;
            state.stepIndex = null;
            state.portOverview = null; state.openOps.clear();
          }
        }
        renderAll(false);
      };
    });
  }

  function buildAggregatedTensors() {
    const map = new Map();
    if (!state.graph) return map;
    const layer = currentLayer();
    const layers = (state.dataMode === 'relevant' && layer) ? [layer] : state.graph.layers;
    for (const l of layers) {
      const seenInLayer = new Map();
      const touch = (t, role) => {
        if (!t?.id) return;
        const key = `${t.label}|${t.dtype || ''}|${t.kind || ''}|${E.shapeText(t)}`;
        if (!map.has(key)) {
          map.set(key, {
            key, label: t.label, dtype: t.dtype || '—', kind: t.kind || 'activation',
            shape: E.shapeText(t), sampleId: t.id, count: 0, totalBytes: 0,
            readLayers: new Set(), writeLayers: new Set()
          });
        }
        const g = map.get(key);
        if (!seenInLayer.has(t.id)) {
          seenInLayer.set(t.id, true);
          g.count += 1;
          const b = E.byteCount(t);
          if (b) g.totalBytes += b;
          if (l.id === state.layerId) g.sampleId = t.id;
        }
        if (role === 'read') g.readLayers.add(l.id);
        else g.writeLayers.add(l.id);
      };
      for (const op of l.operators) {
        op.inputs.forEach(t => touch(t, 'read'));
        op.outputs.forEach(t => touch(t, 'write'));
      }
    }
    return map;
  }

  function renderDataDock() {
    const dock = $('data-dock');
    if (!hasView('graph') || state.modelCamera === 'front' || state.dataMode === 'off' || isTaskDagActive() || !state.graph) {
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    state.tensorGroups = buildAggregatedTensors();
    const allGroups = [...state.tensorGroups.values()];
    const rawCount = allGroups.reduce((s, g) => s + g.count, 0);
    const filtered = state.dataCat === 'all'
      ? allGroups
      : allGroups.filter(g => state.dataCat === 'activation' ? (g.kind !== 'parameter' && g.kind !== 'cache') : g.kind === state.dataCat);
    filtered.sort((a, b) => b.totalBytes - a.totalBytes || b.count - a.count);

    const cardsHtml = filtered.map(g => {
      const glyph = PtoTensorRoleGlyph.render({
        id:g.key, ...PtoTensorRoleGlyph.role(g.kind), label:g.label,
        width:266, height:62,
        metadata:`${g.dtype} · ${E.formatBytes(g.totalBytes)} · R:${g.readLayers.size} W:${g.writeLayers.size}`
      });
      const pressed = state.selectedTensorKey === g.key;
      const tip = `${g.label} · ${g.dtype} · ${g.shape} · 共 ${g.count} 个实例 (${E.formatBytes(g.totalBytes)}) · 悬停高亮关联层，点击锁定`;
      return `<button type="button" class="td-card" data-tkey="${esc(g.key)}" data-tooltip="${esc(tip)}" aria-pressed="${pressed}">
        ${glyph}<span class="td-count" aria-label="${g.count} 个实例">×${g.count}</span>
      </button>`;
    }).join('');

    const selGrp = state.selectedTensorKey ? state.tensorGroups.get(state.selectedTensorKey) : null;
    dock.innerHTML = `
      <div class="data-dock-head">
        <h4>${state.dataMode === 'relevant' ? `${currentLayer()?.label || ''} 相关张量` : '全模型聚合张量'}</h4>
        <span class="data-dock-meta">${filtered.length} 类（已聚合 ${rawCount} 项）</span>
        <div class="seg ui-switch" role="group" aria-label="张量分类" style="margin-left:auto;">
          <button type="button" data-dcat="all" aria-pressed="${state.dataCat === 'all'}">全部</button>
          <button type="button" data-dcat="parameter" aria-pressed="${state.dataCat === 'parameter'}">权重</button>
          <button type="button" data-dcat="cache" aria-pressed="${state.dataCat === 'cache'}">缓存</button>
          <button type="button" data-dcat="activation" aria-pressed="${state.dataCat === 'activation'}">激活</button>
        </div>
        ${selGrp ? `
          <button type="button" class="pill-toggle" id="btn-dock-tensor-drawer">计算与切分</button>
          <button type="button" class="pill-toggle" id="btn-dock-to-chip">芯片分片 →</button>` : ''}
      </div>
      <div class="data-dock-strip">${cardsHtml || '<div style="font-size:12px;color:var(--muted);padding:6px;">该分类下无张量</div>'}</div>
    `;

    dock.querySelectorAll('[data-dcat]').forEach(b => {
      b.onclick = () => { state.dataCat = b.dataset.dcat; renderDataDock(); };
    });
    if ($('btn-dock-tensor-drawer') && selGrp) {
      $('btn-dock-tensor-drawer').onclick = () => enterTensorView(selGrp.sampleId);
    }
    if ($('btn-dock-to-chip') && selGrp) {
      $('btn-dock-to-chip').onclick = () => {
        state.tensorId = selGrp.sampleId;
        state.hwLevel = 'chip';
        state.hwReticleFilter = null;
        if (!state.focusCore) state.focusCore = 'c0';
        setViews(['graph', 'chip'], { syncHardware: false });
      };
    }
    dock.querySelectorAll('[data-tkey]').forEach(btn => {
      const key = btn.dataset.tkey;
      btn.onpointerenter = () => { if (state.previewTensorKey !== key) { state.previewTensorKey = key; renderGraphCanvas(false); } };
      btn.onpointerleave = () => { if (state.previewTensorKey) { state.previewTensorKey = null; renderGraphCanvas(false); } };
      btn.onclick = () => {
        state.previewTensorKey = null;
        state.selectedTensorKey = state.selectedTensorKey === key ? null : key;
        const g = state.selectedTensorKey ? state.tensorGroups.get(state.selectedTensorKey) : null;
        if (g) state.tensorId = g.sampleId;
        renderAll(false);
      };
    });
  }

  function renderLayerScrubber() {
    const scrubber = $('layer-scrubber');
    if (!hasView('graph') || !state.graph || isTensorViewActive()) { scrubber.hidden = true; return; }
    const layer = currentLayer();
    const tasks = isTaskDagActive();
    const capture = tasks && window.WseTaskDag?.analyzeCapture(layer?.id || 'L0', layer?.family || 'SWA');
    const layers = tasks ? (capture?.allLayers || []).map(d => ({
      id: 'L' + d.layer, label: 'L' + d.layer + ' ' + d.label
    })) : backboneLayers();
    scrubber.hidden = !layers.length;
    scrubber.classList.toggle('capture-steps', tasks);
    const mapping = $('layer-mapping');
    mapping.hidden = !capture || capture.exact || !layer;
    mapping.textContent = mapping.hidden ? '' : layer.id + ' 映射至同构代表层 ' + capture.layerId;
    const idx = layers.findIndex(l => l.id === (tasks ? capture?.layerId : layer?.id));
    const range = $('layer-range');
    // Center the 8px thumb on the first and last equal slots (3px gap).
    if (tasks && layers.length) range.style.setProperty('--step-inset', 'calc((100% + 3px) / ' + (2 * layers.length) + ' - 5.5px)');
    range.dataset.ids = JSON.stringify(layers.map(l => l.id));
    range.setAttribute('aria-label', tasks ? '选择实测代表层' : '选择模型层');
    range.setAttribute('aria-valuetext', layers[idx]?.label || '模型');
    range.max = String(layers.length - 1);
    range.value = String(idx >= 0 ? idx : 0);
    range.dataset.labels = JSON.stringify(layers.map(l => l.label));
    $('layer-count').textContent = (idx < 0 ? "0" : idx + 1) + ' / ' + layers.length;
  }

  function currentConfigSnippet() {
    if (!state.modelDoc) return null;
    const layer = state.modelDoc.layers.find(l => l.id === state.layerId) || null;
    const op = state.operatorId ? state.modelDoc.operators[state.operatorId] : null;
    if (state.modelCamera === 'front' && op) {
      if (state.stepIndex != null && op.steps?.[state.stepIndex]) {
        return { title: op.steps[state.stepIndex].name, where: `operators · ${state.operatorId} · steps[${state.stepIndex}]`, value: op.steps[state.stepIndex] };
      }
      return { title: op.name, where: `operators · ${state.operatorId}`, value: op };
    }
    if (layer) return { title: `${layer.label || layer.id} · ${layer.family}`, where: `layers · ${layer.id}`, value: layer };
    return null;
  }

  function configSnippetSectionHtml() {
    if (!state.showConfigSnippet) return '';
    const snip = currentConfigSnippet();
    if (!snip) return '';
    const raw = JSON.stringify(snip.value, null, 2);
    return `
      <div class="panel-section">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
          <h4 style="margin:0;">配置 JSON · ${esc(snip.where)}</h4>
          <button type="button" class="pill-toggle" id="btn-copy-snippet" style="padding:2px 8px;">复制</button>
        </div>
        <pre class="json-snippet" id="snippet-pre">${esc(raw)}</pre>
      </div>`;
  }

  function bindCopySnippet() {
    if ($('btn-copy-snippet') && $('snippet-pre')) {
      $('btn-copy-snippet').onclick = async () => {
        try {
          await navigator.clipboard.writeText($('snippet-pre').textContent);
          showToast('已复制配置 JSON 到剪贴板');
        } catch { showToast('复制失败，请手动选择复制', true); }
      };
    }
  }

  function renderOpInspector() {
    const panel = $('op-inspector');
    if (!hasView('graph') || isTensorViewActive() || (isTaskDagActive() && !inlineTasks())) { panel.hidden = true; return; }

    if (state.modelCamera !== 'front') {
      const TA = window.WseTrackA;
      const selLayer = currentLayer();
      const layerV = selLayer && TA?.getLayerVerification ? TA.getLayerVerification(selLayer.id) : null;
      const brokenForLayer = selLayer && TA?.getBrokenHandoffs
        ? TA.getBrokenHandoffs().find(h => h.toLayerId === selLayer.id || h.fromLayerId === selLayer.id)
        : null;
      if (state.showHandoffCard && selLayer && (layerV || brokenForLayer)) {
        const stCode = TA.getLayerStatusCode(selLayer.id);
        const firstDev = TA.getFirstDeviationForLayer(selLayer.id);
        panel.hidden = false;
        panel.innerHTML = `
          <div class="panel-head">
            <h3>${esc(selLayer.id)} · 验收与交接</h3>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="td-dev-pill ${stCode === 'PASS' ? 'is-ok' : (stCode === 'EXEMPT' ? 'is-exempt' : 'is-error')}">${esc(stCode)}</span>
              <button type="button" id="btn-close-handoff" aria-label="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
            </div>
          </div>
          <div class="panel-body">
            <small class="report-origin">${esc(TA.getVerificationData().sourceFile)}</small>
            ${brokenForLayer ? `
              <div class="handoff-card-banner is-error">
                <strong>交接异常 · ${esc(brokenForLayer.fromLayerId)} → ${esc(brokenForLayer.toLayerId)}</strong>
                <p>${esc(brokenForLayer.reason)}</p>
                <div class="handoff-sha-grid">
                  <div><span>${esc(brokenForLayer.fromLayerId)} 当前 SHA</span><code class="is-good">${esc(brokenForLayer.producerSha)}</code></div>
                  <div><span>下游绑定 SHA</span><code class="is-bad">${esc(brokenForLayer.consumerExpectedSha)}</code></div>
                </div>
              </div>` : ''}
            ${layerV ? `
              <dl class="kv-list">
                <dt>execution_status</dt><dd style="color:${layerV.execution === 'PASS' ? 'var(--data-green)' : 'var(--danger)'}">${esc(layerV.execution)}</dd>
                <dt>protocol_status</dt><dd style="color:${layerV.protocol === 'PASS' ? 'var(--data-green)' : 'var(--danger)'}">${esc(layerV.protocol)}</dd>
                <dt>application_status</dt><dd style="color:${layerV.application === 'PASS' ? 'var(--data-green)' : (layerV.acceptedForHandoff ? 'var(--focus)' : 'var(--danger)')}">${esc(layerV.application)}${stCode==='EXEMPT' ? ' (豁免放行)' : ''}</dd>
                <dt>交接资格</dt><dd>${brokenForLayer?.toLayerId===selLayer.id?'上游交接异常':stCode==='EXEMPT'?'豁免放行':stCode==='PASS'?'通过':stCode==='FAIL'?'阻断':'未提供'}</dd>
                <dt>Run SHA</dt><dd>${esc(layerV.sha || '—')}</dd>
              </dl>
              <div style="font-size:12px;color:var(--muted);">${esc(layerV.summary || '')}</div>` : ''}
            ${[layerV?.firstDivergenceOp,...(Array.isArray(layerV?.cascadeOps)?layerV.cascadeOps:[])].filter(id=>selLayer.operators.some(o=>o.id===id)).map(id=>`<button class="item-btn ui-card" data-accuracy-op="${esc(id)}">${id===layerV.firstDivergenceOp?'首差':'下游'} · ${esc(selLayer.operators.find(o=>o.id===id).name)} →</button>`).join('')}
            <div style="display:flex;gap:8px;margin-top:4px;">
              <button type="button" class="primary-btn" id="btn-handoff-drill">进入 ${esc(selLayer.id)} 单层图 →</button>
              ${firstDev ? `<button type="button" class="secondary-btn" id="btn-handoff-dev">查看数值偏差 →</button>` : ''}
            </div>
            <button type="button" class="ai-inline-btn" id="btn-handoff-ai">AI 排查验收与交接问题</button>
          </div>`;
        panel.querySelectorAll('[data-accuracy-op]').forEach(b=>b.onclick=()=>{
          state.showHandoffCard=false;state.modelCamera='front';state.opInspectorOpen=true;
          state.operatorId=b.dataset.accuracyOp;state.openOps=new Set([state.operatorId]);
          state.stepIndex=null;state.portOverview=null;renderAll(true);
        });
        $('btn-close-handoff').onclick = () => { state.showHandoffCard = false; renderOpInspector(); };
        $('btn-handoff-drill').onclick = () => { state.showHandoffCard = false; setScopeLayer(selLayer.id, { openFront: true }); };
        if ($('btn-handoff-dev') && firstDev) {
          $('btn-handoff-dev').onclick = () => {
            state.showHandoffCard = false;
            state.focusCore=firstDev.worstCore||null;state.operatorId=firstDev.opId;enterTensorView(firstDev.tensorId, { tab: 'deviation', autoPlay: false });
          };
        }
        $('btn-handoff-ai').onclick = () => {
          getAgentApi?.()?.ask?.(`分析 ${selLayer.id} 的三态验收结果（${layerV?.summary || ''}）${brokenForLayer ? `及跨层交接断链 ${brokenForLayer.id}` : ''}，给出修复步骤。`);
        };
        return;
      }
      if (!state.showConfigSnippet) { panel.hidden = true; return; }
      const snip = currentConfigSnippet();
      if (!snip) { panel.hidden = true; return; }
      panel.hidden = false;
      panel.innerHTML = `
        <div class="panel-head">
          <h3>${esc(snip.title)}</h3>
          <button type="button" id="btn-close-snip" aria-label="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
        <div class="panel-body">${configSnippetSectionHtml()}</div>`;
      $('btn-close-snip').onclick = () => { state.showConfigSnippet = false; renderAll(false); };
      bindCopySnippet();
      return;
    }

    const layer = currentLayer();
    // Unified Orchestrator Task & Redundant Edge Diagnostics inside #op-inspector
    if (isTaskDagActive()) {
      if (!state.opInspectorOpen || !layer) { panel.hidden = true; return; }
      const info = window.WseTaskDag?.analyzeCapture?.(layer.id, layer.family) || null;
      if (!info) { panel.hidden = true; return; }
      panel.hidden = false;

      const phaseLabels = window.WseTaskDag?.PHASE_LABELS || {};
      const fmtDur = window.WseTaskDag?.fmtDur || (ns => `${Math.round(ns || 0)} ns`);
      const selTask = state.selectedTaskId != null ? info.taskById.get(state.selectedTaskId) : null;
      const selEdge = state.selectedTaskEdgeId ? info.edges.find(e => e.id === state.selectedTaskEdgeId) : null;

      if (selTask) {
        const inEdges = info.edges.filter(e => e.to === selTask.id);
        const outEdges = info.edges.filter(e => e.from === selTask.id);
        const corePhrase = E.corePhrase ? E.corePhrase(selTask.coreList) : `${selTask.coreCount} 核`;
        const deadInfo = (info.deadTasks || []).find(d => d.id === selTask.id) || null;
        panel.innerHTML = `
          <div class="tdag-side-head">
            <div class="tdag-side-title">
              <button type="button" class="tdag-side-back" data-op-task-clear="1" title="返回冗余边诊断列表" data-ui-action="back"><svg class="ui-icon" aria-hidden="true"><use href="#ui-back"/></svg></button>
              <h4>${esc(selTask.label)} · ${esc(selTask.name)}</h4>
            </div>
            <button type="button" class="tdag-side-close" id="btn-close-op-panel" title="收起诊断面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
          <div class="tdag-side-body">
          ${window.WseTaskDag.inspection(selTask,info,'op')}
            ${deadInfo ? `
              <div class="tdag-banner is-dead">
                <strong>D5-2 孤立 / 未消费 Task</strong>
                <p>${esc(deadInfo.reason)}</p>
              </div>` : ''}
            <dl class="kv-list">
              <dt>Kernel ID</dt><dd>K${selTask.kid}</dd>
              <dt>所属阶段</dt><dd>${esc(phaseLabels[selTask.phase] || selTask.phase)} (${esc(selTask.phase)})</dd>
              <dt>所属算子</dt><dd>${esc(selTask.opId || '—')}</dd>
              <dt>占用物理核</dt><dd>${esc(corePhrase)}</dd>
              <dt>执行跨度</dt><dd>${fmtDur(selTask.spanNs)}</dd>
              <dt>慢核拖尾</dt><dd>${selTask.skewNs > 0 ? `${fmtDur(selTask.skewNs)} (${esc(selTask.stragglerCore)})` : '均衡'}</dd>
              ${selTask.l3WaitPeakMs ? `<dt>L3 等前驱峰值</dt><dd>${selTask.l3WaitPeakMs.toFixed(3)} ms</dd>` : ''}
              ${selTask.l3GroupPeakMs ? `<dt>L3 等启动峰值</dt><dd>${selTask.l3GroupPeakMs.toFixed(3)} ms</dd>` : ''}
            </dl>
            ${selTask.l3Summary ? `<div class="tdag-muted">${esc(selTask.l3Summary)}${/^https?:\/\//.test(selTask.l3Source || '') ? ` <a href="${esc(selTask.l3Source)}" target="_blank" rel="noopener">Kernel 源码 ↗</a>` : ''}</div>` : ''}
            ${selTask.l3Inputs?.length ? `<div class="tdag-sec"><h5>源码数据交接 (${selTask.l3Inputs.length})</h5>${selTask.l3Inputs.map(inp => `<div class="tdag-edge-card is-ok" style="cursor:default;"><div class="tdag-ec-top"><span>T${esc(inp.task)} · ${esc(inp.tensor)}</span><span class="tdag-tag is-ok">${esc(inp.read_mode === 'local' ? '本核直读' : (inp.read_mode === 'pull' ? '跨核收集' : inp.read_mode || '交接'))}</span></div><div class="tdag-ec-desc">${esc(inp.read_detail || inp.producer_action || '')}</div></div>`).join('')}</div>` : ''}
            <div class="tdag-side-actions">
              <button type="button" class="secondary-btn" data-op-task-swim="1">看泳道执行 →</button>
            </div>
            <button type="button" class="ai-inline-btn" data-ai-ask="${esc(`分析采集层 ${info.layerId} 的 K${selTask.kid} · ${selTask.label} (${selTask.name}) 为什么耗时 ${fmtDur(selTask.spanNs)}，有无慢核拖尾或前驱冗余边优化空间？`)}">AI 归因与优化建议</button>
            <div class="tdag-sec">
              <h5>前驱依赖边 (${inEdges.length})</h5>
              <div class="tdag-edge-list">
                ${inEdges.length ? inEdges.map(e => `
                  <button type="button" class="tdag-edge-card ${e.redundant ? 'is-warn' : 'is-ok'}" data-op-pick-edge="${esc(e.id)}">
                    <div class="tdag-ec-top">
                      <span>T${e.from} (${esc(e.fromName)}) → ${esc(selTask.label)}</span>
                      <span class="tdag-tag ${e.redundant ? 'is-warn' : 'is-ok'}">${e.kind === 'core_tail' ? 'core_tail 冗余' : (e.redundant ? '冗余同步' : '真实依赖')}</span>
                    </div>
                    <div class="tdag-ec-desc">${esc(e.reason)}</div>
                  </button>`).join('') : '<div class="tdag-muted">无前驱（起始 Task）</div>'}
              </div>
            </div>
            <div class="tdag-sec">
              <h5>下游后继 (${outEdges.length})</h5>
              <div class="tdag-chips">${outEdges.length ? outEdges.map(e => `<button type="button" class="tdag-mini-chip ${e.redundant ? 'is-warn' : ''}" data-op-jump-task="${e.to}">T${e.to} ${esc(e.toName)}</button>`).join('') : '<span class="tdag-muted">无后继（层尾 Task）</span>'}</div>
            </div>
          </div>`;
      } else if (selEdge) {
        panel.innerHTML = `
          <div class="tdag-side-head">
            <div class="tdag-side-title">
              <button type="button" class="tdag-side-back" data-op-task-clear="1" title="返回冗余边诊断列表" data-ui-action="back"><svg class="ui-icon" aria-hidden="true"><use href="#ui-back"/></svg></button>
              <h4>依赖边诊断 · T${selEdge.from} → T${selEdge.to}</h4>
            </div>
            <button type="button" class="tdag-side-close" id="btn-close-op-panel" title="收起诊断面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
          <div class="tdag-side-body">
          ${window.WseTaskDag.buildCoveringSchematicSvg(selEdge)}
            <div class="tdag-banner ${selEdge.redundant ? 'is-warn' : 'is-ok'}">
              <strong>${selEdge.kind === 'core_tail' ? '可裁剪：core_tail 核复用冗余边' : (selEdge.redundant ? '可裁剪：冗余同步边' : '保留：真实数据/控制依赖')}</strong>
              <p>${esc(selEdge.reason)}</p>
            </div>
            <dl class="kv-list">
              <dt>前驱 Task</dt><dd>T${selEdge.from} · ${esc(selEdge.fromName)}</dd>
              <dt>后继 Task</dt><dd>T${selEdge.to} · ${esc(selEdge.toName)}</dd>
              <dt>共享物理核</dt><dd>${selEdge.overlapCount} 核</dd>
              ${selEdge.l3Origins ? `<dt>L3 真实来源</dt><dd>${esc(selEdge.l3Origins.join(' + '))}</dd>` : ''}
              ${Array.isArray(selEdge.l3MissCores) ? `<dt>读到未完成</dt><dd>${selEdge.l3MissCores.length} 核</dd>` : ''}
              ${selEdge.l3Handoffs?.length ? `<dt>源码数据交接</dt><dd>${esc(selEdge.l3Handoffs.map(x => `${x.tensor} (${x.read_mode})`).join('；'))}</dd>` : ''}
              ${selEdge.coveringPath ? `<dt>绿色覆盖路径</dt><dd>${selEdge.coveringPath.map(id => `T${id}`).join(' → ')}</dd>` : ''}
            </dl>
            <div class="tdag-side-actions">
              <button type="button" class="secondary-btn" data-op-jump-task="${selEdge.from}">查看 T${selEdge.from}</button>
              <button type="button" class="secondary-btn" data-op-jump-task="${selEdge.to}">查看 T${selEdge.to}</button>
            </div>
            <button type="button" class="ai-inline-btn" data-ai-ask="${esc(`分析 ${layer.id} 依赖边 T${selEdge.from} (${selEdge.fromName}) → T${selEdge.to} (${selEdge.toName}) 产生原因，裁剪它的收益与安全性如何？`)}">AI 归因与裁剪评估</button>
          </div>`;
      } else {
        const pct = info.edges.length ? ((info.redundantEdges.length / info.edges.length) * 100).toFixed(1) : '0.0';
        const curOp = currentOperator(layer);
        const curOpTasks = curOp ? info.tasks.filter(t => t.opId === curOp.id) : [];
        panel.innerHTML = `
          <div class="tdag-side-head">
            <h4>冗余依赖边诊断 (${info.redundantEdges.length}/${info.edges.length})</h4>
            <button type="button" class="tdag-side-close" id="btn-close-op-panel" title="收起诊断面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
          <div class="tdag-side-body">
            <div class="tdag-banner ${info.redundantEdges.length ? 'is-warn' : 'is-ok'}">
              <strong>识别到 ${info.redundantEdges.length} 条可裁剪冗余边（占总依赖 ${pct}%）</strong>
              <p>其中 <b>${info.coreTailEdges.length}</b> 条为 <code>core_tail</code> 追加的核复用依赖，已被已有传递路径覆盖。点击下方条目直接在计算图上高亮绿色覆盖路径。</p>
            </div>
            ${info.deadTasks?.length ? `
              <div class="tdag-sec">
                <h5>D5-2 孤立 / 未消费 Task (${info.deadTasks.length})</h5>
                <div class="tdag-edge-list">
                  ${info.deadTasks.map(dt => `
                    <button type="button" class="tdag-edge-card is-dead" data-op-jump-task="${dt.id}">
                      <div class="tdag-ec-top">
                        <span>${esc(dt.label)} · ${esc(dt.name)}</span>
                        <span class="tdag-tag is-dead">未消费</span>
                      </div>
                      <div class="tdag-ec-desc">${esc(dt.reason)} · 跨度 ${fmtDur(dt.spanNs)}</div>
                    </button>`).join('')}
                </div>
              </div>` : ''}
            ${info.redundantEdges.length ? `<button type="button" class="ai-inline-btn" data-ai-ask="${esc(`分析 ${layer.id} Orchestrator 编排中的 ${info.redundantEdges.length} 条传递冗余边（含 ${info.coreTailEdges.length} 条 core_tail 冗余边），请高亮最典型的一条并评估裁剪后的调度收益与安全性。`)}">AI 分析本层冗余边裁剪收益</button>` : ''}
            ${curOp && curOpTasks.length ? `
            <div class="tdag-sec">
              <h5>${esc(curOp.name)} 下发 Task (${curOpTasks.length})</h5>
              <div class="tdag-chips">${curOpTasks.map(t => `<button type="button" class="tdag-mini-chip" data-op-jump-task="${t.id}">${esc(t.label)} ${esc(t.name)}</button>`).join('')}</div>
            </div>` : ''}
            <div class="tdag-edge-list">
              ${info.redundantEdges.map(e => `
                <button type="button" class="tdag-edge-card is-warn" data-op-pick-edge="${esc(e.id)}">
                  <div class="tdag-ec-top">
                    <span>T${e.from} ${esc(e.fromName)} → T${e.to} ${esc(e.toName)}</span>
                    <span class="tdag-tag is-warn">${e.kind === 'core_tail' ? `core_tail · ${e.overlapCount}核` : '冗余同步'}</span>
                  </div>
                  <div class="tdag-ec-desc">覆盖路径：${(e.coveringPath || []).map(id => `T${id}`).join(' → ')}</div>
                </button>`).join('') || '<div class="tdag-muted">当前层未检测到传递冗余依赖边。</div>'}
            </div>
          </div>`;
      }

      $('btn-close-op-panel').onclick = () => { state.opInspectorOpen = false; renderAll(false); };
      panel.querySelectorAll('[data-op-task-clear]').forEach(btn => {
        btn.onclick = () => {
          state.selectedTaskId = null;
          state.selectedTaskEdgeId = null;
          state.activeTaskCores = null;
          renderAll(false);
        };
      });
      panel.querySelectorAll('[data-op-pick-edge]').forEach(btn => {
        btn.onclick = () => {
          const eid = btn.dataset.opPickEdge;
          const edgeObj = info.edges.find(e => e.id === eid);
          state.selectedTaskEdgeId = eid;
          state.selectedTaskId = null;
          state.activeTaskCores = null;
          // Auto-expand involved operator(s) in-place so the exact internal T# cards & green path show cleanly
          if (edgeObj) {
            const fromOp = info.taskById.get(edgeObj.from)?.opId;
            const toOp = info.taskById.get(edgeObj.to)?.opId;
            if (fromOp) state.openOps.add(fromOp);
            if (toOp) state.openOps.add(toOp);
          }
          renderAll(false);
        };
      });
      panel.querySelectorAll('[data-op-jump-task]').forEach(btn => {
        btn.onclick = () => {
          const tid = Number(btn.dataset.opJumpTask);
          const t = info.taskById.get(tid);
          state.selectedTaskId = tid;
          state.selectedTaskEdgeId = null;
          state.activeTaskCores = t ? t.coreList : null;
          if (t?.opId) {
            state.operatorId = t.opId;
            state.openOps.add(t.opId);
          }
          renderAll(false);
        };
      });
      const chipBtn = panel.querySelector('[data-op-task-chip]');
      if (chipBtn && selTask) {
        chipBtn.onclick = () => {
          state.activeTaskCores = selTask.coreList;
          state.operatorId = selTask.opId || null;
          state.hwLevel = 'chip';
          state.chipOverlay = 'deploy';state.hwOverlayMode='deploy';
          state.hwReticleFilter = null;
          setViews(['graph', 'chip'], { syncHardware: false });
        };
      }
      const swimBtn = panel.querySelector('[data-op-task-swim]');
      if (swimBtn && selTask) {
        swimBtn.onclick = () => {
          state.operatorId = selTask.opId || null;
          setViews(['graph', 'swimlane'], { syncHardware: false });
        };
      }
      panel.querySelectorAll('[data-ai-ask]').forEach(btn => {
        btn.onclick = () => getAgentApi?.()?.ask?.(btn.dataset.aiAsk);
      });
      return;
    }
    const op = currentOperator(layer) || layer?.operators[0];
    if (!op || !state.opInspectorOpen) { panel.hidden = true; return; }
    state.operatorId = op.id;
    panel.hidden = false;

    const cores = E.placementOf(state.deployDoc, layer.id, op.id);
    const links = E.sourceLinks(state.modelDoc, 'operator', layer.family, op.id);
    const isExpanded = state.openOps.has(op.id) && state.portOverview!==op.id;
    const activeStep = (state.stepIndex != null && op.steps[state.stepIndex]) ? op.steps[state.stepIndex] : null;

    const stepsHtml = op.steps.length
      ? op.steps.map((st, idx) => `
        <button type="button" class="item-btn ui-card" data-pick-step="${idx}" aria-pressed="${state.stepIndex === idx}">
          <span class="item-btn-top"><span>#${idx + 1} ${esc(st.name)}</span><span class="chip-tag ui-tag">${st.flops ? E.formatFlops(st.flops) : 'op'}</span></span>
          <span class="item-btn-sub"><span>输入 · ${esc(st.inputs.map(x => x.label || x.port).join('、') || '—')}</span><span>输出 · ${esc(st.outputs.map(x => x.label || x.port).join('、') || '—')}</span></span>
        </button>`).join('')
      : '<div style="font-size:12px;color:var(--muted);">无细分步骤</div>';

    const rfInfo=window.WseTrackA.getOpBottleneck(layer,op,window.WseTaskDag.analyzeCapture(layer.id,layer.family));
    const rfRows=[
      ['输入输出',rfInfo.ioBytes?E.formatBytes(rfInfo.ioBytes):'未提供'],
      ['计算强度',rfInfo.intensity==null?'—':rfInfo.intensity.toFixed(2)+' FLOP/B'],
      ['采集来源',rfInfo.capture?(rfInfo.exact?'当前层 ':'代表层 ')+rfInfo.capture:'缺少时间数据'],
      ['任务跨度',rfInfo.spanNs?window.WseTaskDag.fmtDur(rfInfo.spanNs):'—'],
      ['核间拖尾',rfInfo.spanNs?window.WseTaskDag.fmtDur(rfInfo.maxSkew):'—'],
      ['等效吞吐',rfInfo.spanNs&&op.flops?(op.flops/rfInfo.spanNs).toFixed(2)+' GFLOP/s':'—'],
      ['等效访存速率',rfInfo.spanNs&&rfInfo.ioBytes?(rfInfo.ioBytes/rfInfo.spanNs).toPrecision(3)+' GB/s':'—'],
      ['参考路径跨区流量',rfInfo.traffic?E.formatBytes(rfInfo.nonlocal):'—']
    ];
    const delta=state.showDiffOverlay && window.WseTrackA.getOpDelta(state,layer,op);
    const accuracy=window.WseTrackA.getOperatorAccuracyState(layer.id,op.id);
    const displayInputs = activeStep ? activeStep.inputs : op.inputs;
    const displayOutputs = activeStep ? activeStep.outputs : op.outputs;
    const portsHtml = [...displayInputs.map(t => ({ ...t, dir: 'IN' })), ...displayOutputs.map(t => ({ ...t, dir: 'OUT' }))]
      .map(t => `<dt>${t.id ? `<button type="button" class="port-open" data-open-port="${esc(t.id)}" aria-label="分析张量 ${esc(t.label)}"><small>${t.dir === 'IN' ? '输入' : '输出'}</small>${esc(t.label)} <span aria-hidden="true">→</span></button>` : esc(t.label)}</dt><dd>${esc(t.dtype || '')} · ${esc(E.shapeText(t))} (${E.formatBytes(E.byteCount(t))})</dd>`).join('');

    panel.innerHTML = `
      <div class="panel-head">
        <h3>${esc(activeStep ? `${op.name} › ${activeStep.name}` : op.name)}</h3>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="chip-tag ui-tag compute">${cores.length} 核</span>
          <button type="button" id="btn-close-op-panel" title="关闭算子详情面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
      </div>
      <div class="panel-body">
        <button type="button" id="ask-op" class="ask-object">问助手</button>
        <div class="rf-insp-box"><div class="rf-insp-head"><b>${esc(rfInfo.code)} · ${esc(rfInfo.label)}</b><span>Roofline 估算</span></div><div class="rf-insp-desc">${esc(rfInfo.evidence)}</div>
        <dl class="kv-list">${rfRows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
        ${delta?`<div class="rf-insp-box">Δ FLOPs ${delta.flopsPct.toFixed(1)}% · 估算耗时 ${delta.latPct.toFixed(1)}%</div>`:''}
        ${accuracy?`<div class="handoff-card-banner is-warn"><strong>${esc(accuracy.label)}</strong><p>${esc(accuracy.layerVerify.summary)}</p>${accuracy.deviation?`<button class="secondary-btn" id="op-dev">查看数值偏差 →</button>`:''}</div>`:''}
        <div style="font-size:12px;color:var(--muted);">${esc(op.summary || '层内算子模块')}</div>
        <dl class="kv-list">
          <dt>算子 ID</dt><dd>${esc(layer.id)}.${esc(op.id)}</dd>
          <dt>${activeStep ? '步骤计算量' : '算子计算量'}</dt><dd>${E.formatFlops(activeStep ? activeStep.flops : op.flops)}</dd>
          <dt>部署 Core</dt><dd>${esc(E.corePhrase(cores))}</dd>
        </dl>
        <div style="display:flex;gap:8px;">
          ${op.steps.length ? `<button type="button" class="secondary-btn ui-action" id="btn-toggle-this-op">${isExpanded ? '− 收起子图' : '+ 展开子图'}</button>` : ''}
          <button type="button" class="primary-btn ui-action" id="btn-inspect-op-chip">分屏看芯片 →</button>
        </div>
        <div class="panel-section"><h4>内部步骤 (${op.steps.length})</h4><div class="item-list">${stepsHtml}</div></div>
        <div class="panel-section"><h4>张量分析</h4><dl class="kv-list port-links">${portsHtml}</dl></div>
        ${configSnippetSectionHtml()}
        ${links.length ? `<div class="panel-section"><h4>Golden 源码</h4>${links.map(l => `<a class="source-link" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} (${esc(l.path)})</a>`).join('<br>')}</div>` : ''}
      </div>`;

    bindCopySnippet();
    panel.querySelectorAll('[data-open-port]').forEach(btn => {
      btn.onclick = () => enterTensorView(btn.dataset.openPort);
    });
    $('ask-op').onclick=()=>getAgentApi()?.ask(`分析 ${layer.id} · ${op.id} ${op.name} ${activeStep?.name||''}，计算量 ${E.formatFlops(activeStep?.flops??op.flops)}，部署 ${cores.length} 核，估算瓶颈 ${rfInfo.label}。${rfInfo.evidence} ${rfRows.map(r=>r.join(" ")).join("，")}。`);
    if($('op-dev'))$('op-dev').onclick=()=>{state.focusCore=accuracy.deviation.worstCore||null;enterTensorView(accuracy.deviation.tensorId,{tab:'deviation'})};
    $('btn-close-op-panel').onclick = () => { state.opInspectorOpen = false; renderViewLayersControl(); renderOpInspector(); renderGraphCanvas(true); };
    $('btn-inspect-op-chip').onclick = () => {
      state.hwLevel = 'chip';
      state.opInspectorOpen = false;
      setViews(['graph', 'chip'], { syncHardware: false });
    };
    if ($('btn-toggle-this-op')) {
      $('btn-toggle-this-op').onclick = () => {
        if (isExpanded) { state.openOps.delete(op.id); state.stepIndex=null; }
        else state.openOps.add(op.id);
        state.portOverview=null;
        renderAll(false);
      };
    }
    panel.querySelectorAll('[data-pick-step]').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.pickStep);
        state.portOverview=null;
        state.openOps.add(op.id);
        frontActions.onSelectStep(op.id, idx);
      };
    });
  }

  function computeGraphSafeInsets() {
    const rightOpen = !$('op-inspector').hidden;
    const dockOpen = !$('data-dock').hidden;
    if (state.modelCamera === 'front') {
      return {
        left: inlineTasks() ? (isSplit()?170:230) : $('atlas-svg').classList.contains('port-flow') ? architecture.railWidth() : 12,
        right: rightOpen ? 336 : 12,
        top: 140,
        bottom: $('atlas-svg').classList.contains('port-flow') ? 138 : 62,
        tight: true
      };
    }
    const wideStack = state.modelCamera === 'iso' && !isSplit() && !rightOpen &&
      $('atlas-svg').clientWidth >= 1200 && !/^L[0-5]$/.test(state.layerId || '');
    return {
      left: wideStack ? 158 : isSplit() ? 16 : 36,
      right: wideStack ? 12 : rightOpen ? 336 : (isSplit() ? 56 : 78),
      // The first PanGu slab now occupies the upper left, below the metrics.
      top: !wideStack && state.modelCamera === 'iso' && !$('metrics-hud').hidden
        ? Math.max(102, Math.min($('atlas-svg').clientHeight * .32,
            $('metrics-hud').getBoundingClientRect().bottom - $('atlas-svg').getBoundingClientRect().top - 12))
        : 102,
      bottom: dockOpen ? $('data-dock').offsetHeight + 84 : 64,
      tight: true
    };
  }

  function renderTaskDagPane() {
    const pane = $('task-dag-pane');
    if (!pane) return;
    const show = isTaskDagActive() && !inlineTasks();
    pane.hidden = !show;
    if (!show) return;
    const layer = currentLayer();
    window.WseTaskDag?.render?.(pane, {
      selection:state,
      layerId: layer?.id || 'L0',
      layerFamily: layer?.family || 'SWA'
    }, {
      onSelectTask: task => {
        if(task)state.dagClosed=false;
        state.hwOverlayMode='deploy';
        state.selectedTaskId=task?.id??null; state.selectedTaskEdgeId=null;
        state.activeTaskCores = task ? task.coreList : null;
        state.operatorId = task?.opId || null;
        if (hasView('chip')) renderChipPane(false);
        if (hasView('swimlane')) renderSwimlanePane();
      },
      onAskAi:prompt=>getAgentApi()?.ask(prompt),
      onSelectEdge: id => {
        if(id)state.dagClosed=false;
        state.selectedTaskId=state.activeTaskCores=state.operatorId=null;
        state.selectedTaskEdgeId=id;
        if(hasView('chip')) renderChipPane(false);
      },
      onOpenChipForTask: task => {
        state.activeTaskCores = task ? task.coreList : null;
        state.operatorId = task?.opId || null;
        state.hwLevel = 'chip';
        state.chipOverlay = 'deploy';state.hwOverlayMode='deploy';
        state.hwReticleFilter = null;
        setViews(['graph', 'chip'], { syncHardware: false });
      },
      onOpenSwimForTask: task => {
        state.operatorId = task?.opId || null;
        setViews(['graph', 'swimlane'], { syncHardware: false });
      }
    });
  }

  const frontActions = {
    onBlank() {
      if(state.modelCamera!=='front'||isTensorViewActive()||
        (!state.operatorId&&!state.tensorId&&state.selectedTaskId==null&&!state.selectedTaskEdgeId))return;
      state.operatorId=state.tensorId=state.stepIndex=state.focusCore=state.architectureGroup=null;
      state.opInspectorOpen=false;
      clearTask();
      state.clearingSelection=true;
      try {renderAll(false)} finally {state.clearingSelection=false}
    },
        onSelectTask: task => {
          state.hwOverlayMode='deploy';
          const same = state.selectedTaskId === task.id;
          state.selectedTaskId = same ? null : task.id;
          state.selectedTaskEdgeId = null;
          state.activeTaskCores = same ? null : task.coreList;
          state.operatorId = same ? null : (task.opId || null);
          if (!isSplit()) state.opInspectorOpen = true;
          renderAll(false);
        },
        onSelectTaskEdge: (edge, dagInfo) => {
          const same = state.selectedTaskEdgeId === edge.id;
          state.selectedTaskEdgeId = same ? null : edge.id;
          state.selectedTaskId = null;
          state.activeTaskCores = null;
          if (!same && dagInfo) {
            const fromOp = dagInfo.taskById.get(edge.from)?.opId;
            const toOp = dagInfo.taskById.get(edge.to)?.opId;
            if (fromOp) state.openOps.add(fromOp);
            if (toOp) state.openOps.add(toOp);
          }
          if (!isSplit()) state.opInspectorOpen = true;
          renderAll(false);
        },
        onExpandPort(id) { state.portOverview=null; renderAll(true); },

        onSelectOperator: opId => {
          if(inlineTasks())clearTask();
          state.operatorId = state.operatorId === opId ? null : opId;
          state.tensorId = null;
          state.focusCore = null;
          state.stepIndex = null;
          if (state.operatorId) {
            syncGraphToComm(state.operatorId, null);
            const ds = C?.getDataset();
            if (ds && state.layerId === (ds.layerId || 'L25')) {
              state.hwOverlayMode = 'task';
              state.chipOverlay = 'deploy';
            }
          }
          if (!isSplit() && !state.tensorViewOpen && state.operatorId) state.opInspectorOpen = true;
          renderAll(false);
        },
        onToggleOp: opId => {
          state.operatorId = opId;
          syncGraphToComm(opId, null);
          if (state.openOps.has(opId)) { state.openOps.delete(opId); state.stepIndex = null; }
          else state.openOps.add(opId);
          renderAll(runtime.camera ? Math.abs(runtime.camera.getZoom() - 1) < 0.05 : true);
        },
        onSelectStep: (opId, stepIdx) => {
          if (state.operatorId===opId && state.stepIndex===stepIdx) stepIdx=null;
          state.operatorId = opId;
          state.stepIndex = stepIdx;
          syncStepTensor(currentOperator(currentLayer()), stepIdx);
          syncGraphToComm(opId, stepIdx);
          const ds = C?.getDataset();
          if (ds && state.layerId === (ds.layerId || 'L25')) {
            state.hwOverlayMode = 'task';
              state.chipOverlay = 'deploy';
          }
          renderAll(false);
        },
        onSelectTensor: tensorId => {
          $('ui-tooltip').hidden = true;
          const now = performance.now();
          const isDouble = runtime.lastTensorClick.id === tensorId && (now - runtime.lastTensorClick.at) <= 420;
          runtime.lastTensorClick = { id: tensorId, at: now };
          if (isDouble) {
            runtime.lastTensorClick = { id: null, at: 0 };
            enterTensorView(tensorId);
            return;
          }
          // Single-click: select tensor, sync chip cores in 落核 mode, and show floating drill-down button beside tensor
          TO?.stopAnimation?.();
          const step=currentOperator(currentLayer())?.steps?.[state.stepIndex];
          if (step && ![...step.inputs,...step.outputs].some(t=>t.id===tensorId)) state.stepIndex=null;
          state.tensorId = state.tensorId === tensorId ? null : tensorId;
          if (state.tensorId) {
            alignOpForTensor(tensorId);
            state.hwOverlayMode = 'deploy';
          }
          state.tensorViewOpen = false;
          renderAll(false);
        },
        onDrillTensor: tensorId => {
          $('ui-tooltip').hidden = true;
          runtime.lastTensorClick = { id: null, at: 0 };
          enterTensorView(tensorId);
        },
        onCloseFront: () => {
          TO?.stopAnimation?.();
          TS?.stop?.();
          state.tensorViewOpen = false;
          state.modelCamera = 'iso';
          renderAll(true);
        }
  };
  bindCanvasDeselect($('atlas-svg'),frontActions.onBlank);
  const architecture = createArchitecture({
    state, actions:frontActions, close:frontActions.onCloseFront,
    openBranch(id, overview=false) {
      state.portOverview = null; state.openOps.clear();
      state.stepIndex = state.tensorId = state.focusCore = null;
      state.portOverview = overview ? id : null;
      frontActions.onToggleOp(id);
    },
    returnToStage(changed=false) {
      if (changed) {
        state.architectureGroup = state.operatorId = null;
        state.opInspectorOpen = false;
      }
      state.portOverview = null; state.openOps.clear();
      if (state.frontDataMode === 'all') state.frontDataMode = 'relevant';
      state.stepIndex = state.tensorId = state.focusCore = null;
      renderAll(true);
    },
    pick(lid, ids, step, tensorId) {
      if (lid !== state.layerId) setScopeLayer(lid);
      if(state.openOps.size===1 && !state.openOps.has(ids[0])){
        state.openOps.clear();
        state.portOverview=null;
      }
      state.architectureGroup = {lid,ids};
      if (tensorId) {
        state.operatorId = ids[0];
        state.stepIndex = null;
        if (!isSplit()) state.opInspectorOpen = true;
        frontActions.onSelectTensor(tensorId);
      } else if (step == null) frontActions.onSelectOperator(ids[0]);
      else {
        state.tensorId = state.focusCore = null;
        if (!isSplit()) state.opInspectorOpen = true;
        frontActions.onSelectStep(ids[0], step);
      }
    }
  });
  function renderGraphCanvas(forceFit = false) {
    const svg = $('atlas-svg');
    const available = hasView('graph') && state.graph && (!isTaskDagActive() || inlineTasks());
    const layer = currentLayer() || backboneLayers()[0];
    if (available && state.modelCamera === 'front' && layer) state.layerId = layer.id;
    const referenceFront = !!available && !inlineTasks() && state.modelCamera === 'front' && !isTensorViewActive()
      && /^L\d+$/.test(state.layerId) && state.modelDoc === state.referenceDoc;
    const detail = $('architecture-detail');
    const previousDepth = svg.dataset.depth;
    const flow = referenceFront && (state.openOps.size || state.frontDataMode === 'all');
    const inline = referenceFront && state.openOps.size===1 && state.frontDataMode!=='all';
    const useGuide = referenceFront && (!flow || inline);
    detail.hidden = !referenceFront;
    if (referenceFront) renderArchitectureDetail(detail, layer, state, frontActions, flow);
    svg.classList.toggle('port-flow', !!flow);
    svg.dataset.depth = flow ? (state.portOverview?'operator':'steps') : 'overview';
    if(flow && previousDepth!==svg.dataset.depth && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      svg.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
    }
    architecture.sync(useGuide, forceFit, svg.dataset.projection, !!flow && !inline);
    svg.dataset.projection = state.modelCamera;
    if (!available || useGuide || isTensorViewActive()) {
      runtime.lastGraphSceneKey = '';
      return;
    }
    if (!runtime.camera) runtime.camera = V.attachPanZoom(svg, z => {
      if (!architecture.active()) $('zoom-readout').textContent = Math.round(z * 100) + '%';
    });
    svg.replaceChildren();
    const world = V.svgEl('g', { 'data-atlas-world': 'model' });
    if (state.modelCamera === 'front') {
      if (!layer) return;
      if (flow) drawPortFlow(world, layer, state, frontActions);
      else V.buildLayerFrontScene(world, layer, state.deployDoc, state, frontActions);

    } else {
      V.buildModelStackScene(world, state.graph, state, {
        onSelectLayer: id => {
          state.showHandoffCard=!!window.WseTrackA.getLayerVerification(id);
          setScopeLayer(id, { openFront: false });
        },
        onOpenLayerFront: id => setScopeLayer(id, { openFront: true })
      });
    }

    svg.append(world);
    window.WseStack?.mount(world);
    if (flow) for (const op of world.querySelectorAll('[data-kind=op]')) PtoOpGlyph.layoutArchitectureOp(op);
    const taskLayout=inlineTasks()?'task:'+Array.from(state.openOps).join(',')+':'+state.opInspectorOpen:'';
    const sceneKey = taskLayout+(flow ? 'ports:'+state.portOverview+':'+state.frontDataMode+':'+[...state.openOps].join(',')+':'+$('op-inspector').hidden : '') + `model:${state.modelCamera}:${state.modelCamera === 'front' ? state.layerId : ''}`;
    if (forceFit || sceneKey !== runtime.lastGraphSceneKey) {
      runtime.lastGraphSceneKey = sceneKey;
      if(state.clearingSelection)return;
      requestAnimationFrame(() => {
        if (!world.isConnected || architecture.active()) return;
        runtime.camera?.fit(computeGraphSafeInsets());
        architecture.finishStack();
      });
    }
  }

  return { renderViewLayersControl, renderMetricsHud, renderIdentityAndDial, drawDial, renderLayerTypesDock, renderDataDock, renderLayerScrubber, renderOpInspector, computeGraphSafeInsets, renderTaskDagPane, architecture, renderGraphCanvas };
}};
