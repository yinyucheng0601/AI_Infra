/* Orchestrator Real-Dispatched Task DAG & Redundant Dependency Diagnostics for WSE Atlas
 * Grounded 100% in real WSEsim PR #3778 6-layer capture data (taskInfo + events + kernels).
 * Classifies every Orchestrator dependency edge into:
 *   - 'data': Essential dependency in the transitive reduction (true data/control flow)
 *   - 'core_tail': Transitively implied edge with shared physical cores (core_tail 核复用冗余边)
 *   - 'sync_redundant': Transitively implied edge with disjoint cores (冗余同步/屏障边)
 */
(function (global) {
  'use strict';

  const esc = v => String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  const FAMILY_TO_CAPTURE = {
    'SWA': 0,
    'SWA-Engram': 0,
    'C2S-Full': 2,
    'C2S-Full-Engram': 2,
    'C2F': 3,
    'C1KS': 20,
    'C1S': 24,
    'C1F': 25
  };

  const PHASE_LABELS = {
    front: 'Attn Prep',
    compressor: 'Compress',
    index_project: 'Index Proj',
    retrieve: 'Retrieve',
    reindex: 'Reindex',
    swa: 'SWA',
    indexed_attention: 'Sparse Attn',
    wo_input: 'WO Input',
    wo_projection: 'WO Proj',
    hc_ffn: 'mHC-FFN',
    gate: 'Router',
    ffn: 'MoE FFN'
  };

  function phaseToOpId(phaseId, captureLayerNum, kid) {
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

  function taskTint(t) {
    const name=t.name;
    if (/Norm/i.test(name)) return '#ffc5ad';
    if (/Cache|Window KV/i.test(name)) return '#f2c45f';
    if (/Gate/i.test(name)) return '#bca0f3';
    if (/Retriev/i.test(name)) return '#bca0f3';
    if (/Gather|Replicas/i.test(name)) return '#79d4f2';
    if (/Compress/i.test(name)) return '#79d4f2';
    if (/SWA|Attention/i.test(name)) return '#d5f537';
    if (/HC|Hidden/i.test(name) && !/Projection/i.test(name)) return '#d5f537';
    if (/FFN/i.test(name)) return '#d5f537';
    return '#79d4f2';
  }

  // Both layouts use the same geometry, text hierarchy and task identity.
  const taskSize = {width:320, height:52};
  function paintTask(node,t,{selected,cover,endpoint,dead,dim,red}) {
    const {width:w,height:h}=taskSize;
    const tag=dead?'孤立':red?red+' 冗':'';
    const meta=[PHASE_LABELS[t.phase] || t.phase,t.coreCount+' 核',fmtDur(t.spanNs)].join(' · ');
    const ctx=(paintTask.measure ??= document.createElement('canvas').getContext('2d'));
    ctx.font='600 14px system-ui';
    const limit=w-72-(tag?52:0);
    let name=t.name;
    while(name.length && ctx.measureText(name+'…').width>limit) name=name.slice(0,-1);
    if(name!==t.name)name+='…';
    node.classList.add('task-card');
    for(const [key,on] of Object.entries({selected,cover,endpoint,'dead-task':dead,dim}))
      node.classList.toggle('is-'+key,!!on);
    node.dataset.operator=t.opId||'';
    node.setAttribute('aria-label',t.label+' '+t.name+' · '+meta);
    node.innerHTML=`
      <rect class="task-surface" width="${w}" height="${h}" rx="${h/2}"/>
      <circle cx="27" cy="26" r="18" fill="${taskTint(t)}"/>
      <text x="27" y="30" text-anchor="middle" fill="#151515" font-weight="700" font-size="12">${esc(t.label)}</text>
      <text x="55" y="22" font-size="14" font-weight="600">${esc(name)}</text>
      <text x="55" y="39" font-size="12" opacity=".82">${esc(meta)}</text>
      ${tag?`<rect x="${w-62}" y="15" width="48" height="22" rx="11" fill="${dead?'#cdabff':'#ffda89'}"/>
      <text x="${w-38}" y="30" text-anchor="middle" font-size="11" font-weight="600" fill="#201708">${esc(tag)}</text>`:''}`;
  }

  function fmtDur(ns) {
    if (!Number.isFinite(ns) || ns <= 0) return '0 ns';
    if (ns >= 1e9) return (ns / 1e9).toFixed(3) + ' s';
    if (ns >= 1e6) return (ns / 1e6).toFixed(2) + ' ms';
    if (ns >= 1e3) return (ns / 1e3).toFixed(1) + ' µs';
    return Math.round(ns) + ' ns';
  }

  function getCaptureBundle() {
    const multi = global.DSV41_PR3778_CAPTURE;
    const fallback = global.DSV41_L0_CAPTURE;
    if (multi && Array.isArray(multi.data) && multi.data.length) {
      return { layers: multi.data, kernels: multi.kernels || {} };
    }
    if (fallback && fallback.layer) {
      return { layers: [fallback.layer], kernels: fallback.kernels || {} };
    }
    return { layers: [], kernels: {} };
  }

  function resolveCaptureLayer(layerId, layerFamily) {
    const { layers, kernels } = getCaptureBundle();
    if (!layers.length) return { layerData: null, kernels, exact: false, allLayers: [] };
    const num = layerId && /^L(\d+)$/.test(layerId) ? Number(layerId.slice(1)) : null;
    if (num != null) {
      const exact = layers.find(d => d.layer === num);
      if (exact) return { layerData: exact, kernels, exact: true, allLayers: layers };
    }
    const repNum = layerFamily != null ? (FAMILY_TO_CAPTURE[layerFamily] ?? 0) : layers[0].layer;
    const rep = layers.find(d => d.layer === repNum) || layers[0];
    return { layerData: rep, kernels, exact: false, allLayers: layers };
  }

  const analysisCache = new WeakMap();

  function analyzeLayerData(layerData, kernels) {
    if (!layerData) return null;
    if (analysisCache.has(layerData)) return analysisCache.get(layerData);

    const kName = kid => kid === 134 ? 'SWA' : (kernels[String(kid)] || `K${kid}`);
    const stageMap = new Map(); // localTask -> aggregated stage across 4 devices

    for (const val of Object.values(layerData.taskInfo || {})) {
      const [dev, localTask, kid, devCores, preds] = val;
      let st = stageMap.get(localTask);
      if (!st) {
        st = {
          id: localTask,
          label: `T${localTask}`,
          kid,
          name: kName(kid),
          phase: null,
          opId: null,
          devs: new Set(),
          declaredCores: 0,
          cores: new Set(),
          coreEnds: new Map(),
          preds: new Set(),
          succs: new Set(),
          startNs: Infinity,
          endNs: 0
        };
        stageMap.set(localTask, st);
      }
      st.devs.add(dev);
      st.declaredCores += (devCores || 0);
      for (const p of (Array.isArray(preds) ? preds : [])) {
        if (p !== localTask) st.preds.add(p);
      }
    }

    // Hydrate exact physical cores, phase, and timing from events
    for (const e of (layerData.events || [])) {
      const [t, len, lane, , localTask, , , group] = e;
      const st = stageMap.get(localTask);
      if (!st) continue;
      if (!st.phase && layerData.names?.[group]) st.phase = layerData.names[group];
      if (t < st.startNs) st.startNs = t;
      if (t + len > st.endNs) st.endNs = t + len;
      const coreIdx = Math.floor(lane / 4);
      if (coreIdx >= 0 && coreIdx < 120) {
        const cid = `c${coreIdx}`;
        st.cores.add(cid);
        const prevEnd = st.coreEnds.get(cid) || 0;
        if (t + len > prevEnd) st.coreEnds.set(cid, t + len);
      }
    }

    const l3Report = global.DSV41_LEVEL3_REPORTS?.[layerData.layer] || null;
    const l3Rank0 = l3Report?.ranks?.[0] || null;
    const l3TaskMap = new Map((l3Rank0?.tasks || []).map(t => [Number(t.id), t]));
    const l3EdgeMap = new Map((l3Rank0?.edges || []).map(e => [`${e.a}->${e.b}`, e]));

    const tasks = [...stageMap.values()].sort((a, b) => a.id - b.id);
    for (const st of tasks) {
      st.phase = st.phase || 'front';
      st.opId = phaseToOpId(st.phase, layerData.layer, st.kid);
      const l3t = l3TaskMap.get(st.id);
      if (l3t) {
        st.l3Name = l3t.info?.name || null;
        st.l3Summary = l3t.info?.summary || null;
        st.l3Source = l3t.info?.source || null;
        st.l3Inputs = l3t.info?.inputs || [];
        st.l3WaitPeakMs = l3t.wait_peak ? (l3t.wait_peak.ns / 1e6) : 0;
        st.l3GroupPeakMs = l3t.group_peak ? (l3t.group_peak.ns / 1e6) : 0;
      }
      st.coreList = [...st.cores].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      st.coreCount = st.coreList.length || st.declaredCores;
      st.spanNs = st.endNs > st.startNs ? st.endNs - st.startNs : 0;
      let sumEnd = 0, cnt = 0, straggler = null;
      for (const [cid, endT] of st.coreEnds.entries()) {
        sumEnd += endT;
        cnt++;
        if (!straggler || endT > straggler.end) straggler = { core: cid, end: endT };
      }
      st.skewNs = (straggler && cnt > 1) ? Math.max(0, straggler.end - sumEnd / cnt) : 0;
      st.stragglerCore = straggler?.core || null;
      for (const p of st.preds) {
        const pObj = stageMap.get(p);
        if (pObj) pObj.succs.add(st.id);
      }
    }

    // Find shortest covering path from u to v without using direct edge (u -> v)
    function findAlternativePath(uId, vId) {
      const queue = [[uId]];
      const visited = new Set([uId]);
      while (queue.length) {
        const path = queue.shift();
        const cur = path[path.length - 1];
        const curObj = stageMap.get(cur);
        if (!curObj) continue;
        for (const nxt of curObj.succs) {
          if (cur === uId && nxt === vId) continue; // skip direct edge
          if (nxt === vId) return [...path, nxt];
          if (!visited.has(nxt) && nxt < vId + 100) {
            visited.add(nxt);
            queue.push([...path, nxt]);
          }
        }
      }
      return null;
    }

    const edges = [];
    for (const v of tasks) {
      const sortedPreds = [...v.preds].sort((a, b) => a - b);
      for (const uId of sortedPreds) {
        const u = stageMap.get(uId);
        if (!u) continue;
        const altPath = findAlternativePath(uId, v.id);
        let overlapCount = 0;
        for (const c of u.cores) {
          if (v.cores.has(c)) overlapCount++;
        }
        let kind = 'data';
        let reason = '关键前驱 · 真实数据/控制依赖';
        if (altPath) {
          if (overlapCount > 0) {
            kind = 'core_tail';
            const pathStr = altPath.map(id => `T${id}`).join(' → ');
            reason = `core_tail 核复用冗余边：与 ${u.label} 共享 ${overlapCount} 核，已被路径 ${pathStr} 传递覆盖`;
          } else {
            kind = 'sync_redundant';
            const pathStr = altPath.map(id => `T${id}`).join(' → ');
            reason = `冗余同步边：无重叠核，已被路径 ${pathStr} 传递覆盖`;
          }
        }
        const l3e = l3EdgeMap.get(`${uId}->${v.id}`) || null;
        const l3Handoffs = (v.l3Inputs || []).filter(inp => Number(inp.task) === uId);
        const l3OriginLabels = {
          call: '编排', core: '核复用', creator: 'Creator', tensormap: 'TensorMap',
          explicit_unresolved: '显式待归因', unknown: '其他来源'
        };
        if (l3e) {
          const origStr = (l3e.origins || []).map(k => l3OriginLabels[k] || k).join(' + ');
          const missStr = Array.isArray(l3e.miss_cores) ? ` · 未就绪 ${l3e.miss_cores.length} 核` : '';
          const tenStr = l3Handoffs.length ? ` · 交接 ${l3Handoffs.map(x => x.tensor).join('、')}` : '';
          reason = `${origStr || reason}${missStr}${tenStr}` + (altPath ? `（可由 ${altPath.map(id => `T${id}`).join(' → ')} 覆盖）` : '');
        }
        edges.push({
          id: `${uId}->${v.id}`,
          from: uId,
          to: v.id,
          fromName: u.name,
          toName: v.name,
          kind,
          redundant: Boolean(altPath),
          overlapCount,
          coveringPath: altPath,
          reason,
          l3Origins: l3e?.origins || null,
          l3ReuseCores: l3e?.cores || null,
          l3MissCores: l3e?.miss_cores || null,
          l3Handoffs
        });
      }
    }

    // Topological depth using essential ('data') edges so the DAG reads cleanly left-to-right
    const depth = new Map();
    for (const t of tasks) depth.set(t.id, 0);
    for (const t of tasks) {
      let d = 0;
      for (const e of edges) {
        if (e.to === t.id && !e.redundant) {
          d = Math.max(d, (depth.get(e.from) || 0) + 1);
        }
      }
      // Fallback if all incoming were somehow marked redundant
      if (d === 0 && t.preds.size > 0) {
        for (const p of t.preds) d = Math.max(d, (depth.get(p) || 0) + 1);
      }
      depth.set(t.id, d);
    }

    const columns = new Map();
    for (const t of tasks) {
      const col = depth.get(t.id) || 0;
      t.col = col;
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(t);
    }

    const redundantEdges = edges.filter(e => e.redundant);
    const coreTailEdges = edges.filter(e => e.kind === 'core_tail');
    const syncRedundantEdges = edges.filter(e => e.kind === 'sync_redundant');
    const dataEdges = edges.filter(e => !e.redundant);

    const result = {
      layer: layerData.layer,
      layerId: `L${layerData.layer}`,
      label: layerData.label || `L${layerData.layer}`,
      totalNs: layerData.ns || Math.max(1, ...tasks.map(t => t.endNs)),
      tasks,
      taskById: stageMap,
      edges,
      dataEdges,
      redundantEdges,
      coreTailEdges,
      syncRedundantEdges,
      columns,
      maxCol: Math.max(0, ...columns.keys())
    };
    result.deadTasks=global.WseTrackA.detectDeadTasks(result);
    result.deadTaskIds=new Set(result.deadTasks.map(t=>t.id));
    analysisCache.set(layerData, result);
    return result;
  }

  function analyzeCapture(layerId, layerFamily) {
    const resolved = resolveCaptureLayer(layerId, layerFamily);
    if (!resolved.layerData) return null;
    const model = analyzeLayerData(resolved.layerData, resolved.kernels);
    return { ...model, exact: resolved.exact, allLayers: resolved.allLayers };
  }

  // Persistent UI state inside the Task DAG pane
  const uiState = {
    edgeFilter: 'all', // 'all' | 'redundant' | 'clean'
    selectedTaskId: null,
    selectedEdgeId: null,
    camera: null,
    lastLayerKey: ''
  };

  function render(container, opts, callbacks = {}) {
    if (!container) return;
    const { layerId, layerFamily } = opts || {};
    const info = analyzeCapture(layerId, layerFamily);
    if (!info) {
      container.innerHTML = `<div class="tdag-empty">当前工作区未载入 PR #3778 仿真采集数据，请点击右上角「上传产物」导入执行记录。</div>`;
      return;
    }

    const layerKey = `L${info.layer}`;
    if (uiState.lastLayerKey !== layerKey) {
      uiState.lastLayerKey = layerKey;
      uiState.selectedTaskId = null;
      uiState.selectedEdgeId = null;
    }

    if (opts.selection) {
      uiState.edgeFilter=opts.selection.taskEdgeFilter;
      uiState.selectedTaskId = opts.selection.selectedTaskId;
      uiState.selectedEdgeId = opts.selection.selectedTaskEdgeId;
    }
    const selTask = uiState.selectedTaskId != null ? info.taskById.get(uiState.selectedTaskId) : null;
    const selEdge = uiState.selectedEdgeId ? info.edges.find(e => e.id === uiState.selectedEdgeId) : null;

    container.innerHTML = `
      <div class="tdag-root">
        <div class="tdag-toolbar">
          <div class="tdag-tb-right">
            <div class="tdag-kpis">
              <span class="tdag-kpi"><b>${info.tasks.length}</b> 任务</span>
              <span class="tdag-kpi is-data"><b>${info.dataEdges.length}</b> 必要依赖</span>
              <span class="tdag-kpi is-warn" title="core_tail 核复用冗余边"><b>${info.coreTailEdges.length}</b> 核复用冗余</span>
              ${info.syncRedundantEdges.length ? `<span class="tdag-kpi is-sync"><b>${info.syncRedundantEdges.length}</b> 冗余同步</span>` : ''}
            </div>
            <div class="seg tdag-filter" role="group" aria-label="依赖边筛选">
              <button type="button" data-tdag-filter="all" aria-pressed="${uiState.edgeFilter === 'all'}">全部边</button>
              <button type="button" data-tdag-filter="redundant" aria-pressed="${uiState.edgeFilter === 'redundant'}">仅冗余</button>
              <button type="button" data-tdag-filter="dead" aria-pressed="${uiState.edgeFilter==='dead'}">仅孤立 (${info.deadTasks.length})</button>
              <button type="button" data-tdag-filter="clean" aria-pressed="${uiState.edgeFilter === 'clean'}">裁剪预览</button>
            </div>
          </div>
        </div>
        <div class="tdag-body">
          <div class="tdag-canvas-wrap">
            <svg class="tdag-svg" data-tdag="svg" role="group" aria-label="Orchestrator Task 依赖 DAG"></svg>
            <div class="tdag-legend">
              <span><i class="lg-line is-data"></i>真实数据/控制依赖</span>
              <span><i class="lg-line is-coretail"></i>core_tail 核复用冗余边</span>
              <span><i class="lg-line is-cover"></i>已覆盖的传递路径</span>
            </div>
          </div>
          <aside class="tdag-side fit-panel" data-tdag="side"></aside>
        </div>

      </div>`;

    // Layout SVG DAG
    const svg = container.querySelector('[data-tdag="svg"]');
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs = {}, text = null) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v != null) n.setAttribute(k, String(v));
      }
      if (text != null) n.textContent = text;
      return n;
    };

    const nodeW = taskSize.width, nodeH = taskSize.height, colGap = 40;
    const rowGap = 114;
    const padX = 36;
    const padY = 44;

    const pos = new Map();
    let maxRows = 1;
    for (const arr of info.columns.values()) maxRows = Math.max(maxRows, arr.length);
    const totalH = maxRows * nodeH + (maxRows - 1) * rowGap + padY * 2;

    for (let col = 0; col <= info.maxCol; col++) {
      const arr = info.columns.get(col) || [];
      const colH = arr.length * nodeH + Math.max(0, arr.length - 1) * rowGap;
      const startY = (totalH - colH) / 2;
      arr.forEach((t, idx) => {
        const x = padX + col * (nodeW + colGap);
        const y = startY + idx * (nodeH + rowGap);
        pos.set(t.id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 });
      });
    }

    // Covering path edge set when a redundant edge is selected
    const coverEdgeSet = new Set();
    const coverNodeSet = new Set();
    if (selEdge && selEdge.coveringPath) {
      for (let i = 0; i < selEdge.coveringPath.length; i++) {
        coverNodeSet.add(selEdge.coveringPath[i]);
        if (i + 1 < selEdge.coveringPath.length) {
          coverEdgeSet.add(`${selEdge.coveringPath[i]}->${selEdge.coveringPath[i + 1]}`);
        }
      }
    }

    const defs = el('defs');
    const mkMarker = (id, color) => {
      const m = el('marker', { id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' });
      m.append(el('path', { d: 'M 0 1.5 L 9 5 L 0 8.5 z', fill: color }));
      return m;
    };
    defs.append(
      mkMarker('tdag-arr-data', '#6cb0ff'),
      mkMarker('tdag-arr-muted', '#64748b'),
      mkMarker('tdag-arr-tail', '#f59e0b'),
      mkMarker('tdag-arr-sel', '#ef4444'),
      mkMarker('tdag-arr-cover', '#22c55e')
    );
    svg.append(defs);

    const world = el('g', { 'data-atlas-world': 'task-dag' });
    const edgeLayer = el('g', { class: 'tdag-edges' });
    const nodeLayer = el('g', { class: 'tdag-nodes' });

    // Draw edges
    for (const e of info.edges) {
      if(uiState.edgeFilter==='dead'&&!info.deadTaskIds.has(e.to)&&!info.deadTaskIds.has(e.from))continue;
      if (uiState.edgeFilter === 'clean' && e.redundant) continue;
      const p1 = pos.get(e.from);
      const p2 = pos.get(e.to);
      if (!p1 || !p2) continue;

      const isSelected = selEdge?.id === e.id;
      const isCover = coverEdgeSet.has(e.id);
      const touchesSelTask = selTask && (e.from === selTask.id || e.to === selTask.id);
      const dim = (selEdge && !isSelected && !isCover)
        || (selTask && !touchesSelTask)
        || (uiState.edgeFilter === 'redundant' && !e.redundant && !isCover);

      const x1=p1.x+nodeW, x2=p2.x, y1=p1.cy, y2=p2.cy;
      const span=info.taskById.get(e.to).col-info.taskById.get(e.from).col;
      let d;
      if (span > 1) {
        // Lift long dependencies clear of all intermediate tasks and captions.
        const direction = y1 === y2 ? ((e.from+e.to)%2 ? 1 : -1)
          : Math.sign(y1-totalH/2 || y2-totalH/2);
        const outer = direction<0 ? Math.min(y1,y2)-nodeH/2 : Math.max(y1,y2)+nodeH/2;
        const rail = outer+direction*((direction>0?58:24)+span*14+(e.from%3)*5);
        const r=colGap*.5, bend=14, sign=Math.sign(rail-y1);
        d=`M${x1} ${y1} Q${x1+r} ${y1} ${x1+r} ${y1+sign*r} V${rail-sign*bend} Q${x1+r} ${rail} ${x1+r+bend} ${rail} H${x2-r-bend} Q${x2-r} ${rail} ${x2-r} ${rail-sign*bend} V${y2+sign*r} Q${x2-r} ${y2} ${x2} ${y2}`;
      } else {
        const dx=(x2-x1)*.5;
        d=`M${x1} ${y1} C${x1+dx} ${y1} ${x2-dx} ${y2} ${x2} ${y2}`;
      }

      let stroke = e.redundant ? '#f59e0b' : '#6cb0ff';
      let marker = e.redundant ? 'url(#tdag-arr-tail)' : 'url(#tdag-arr-data)';
      let sw = e.redundant ? 1.8 : 1.5;
      if (isSelected) { stroke = '#ef4444'; marker = 'url(#tdag-arr-sel)'; sw = 2.8; }
      else if (isCover) { stroke = '#22c55e'; marker = 'url(#tdag-arr-cover)'; sw = 2.6; }
      else if (dim) { stroke = e.redundant ? '#f59e0b' : '#64748b'; marker = 'url(#tdag-arr-muted)'; sw = 1.1; }

      const gEdge = el('g', {
        class: `tdag-edge ${e.redundant ? 'is-redundant' : 'is-data'} ${isSelected ? 'is-selected' : ''}`,
        opacity: dim ? '0.2' : (e.redundant && !isSelected && !isCover && uiState.edgeFilter === 'all' ? '0.42' : '0.95'),
        'data-tooltip': `T${e.from} (${e.fromName}) → T${e.to} (${e.toName}) · ${e.reason}`
      });

      // Invisible fat hit target for easy clicking
      gEdge.append(el('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 12 }));
      gEdge.append(el('path', {
        d,
        fill: 'none',
        stroke,
        'stroke-width': sw,
        'stroke-dasharray': e.redundant ? '6 4' : null,
        'marker-end': marker
      }));

      gEdge.addEventListener('click', ev => {
        ev.stopPropagation();
        uiState.selectedEdgeId = uiState.selectedEdgeId === e.id ? null : e.id;
        uiState.selectedTaskId = null;
        callbacks.onSelectEdge?.(uiState.selectedEdgeId);
        render(container, opts, callbacks);
      });
      if (isSelected || isCover) edgeLayer.append(gEdge); else edgeLayer.prepend(gEdge);
    }

    // Draw task nodes
    for (const t of info.tasks) {
      const p = pos.get(t.id);
      if (!p) continue;

      const isSel = selTask?.id === t.id;
      const isInCover = coverNodeSet.has(t.id);
      const isRedundantEnd = selEdge && (selEdge.from === t.id || selEdge.to === t.id);
      const redInCount = info.edges.filter(e => e.to === t.id && e.redundant).length;
      const dim = (uiState.edgeFilter==='dead'&&!info.deadTaskIds.has(t.id)) ||
        (uiState.edgeFilter==='redundant'&&!info.redundantEdges.some(e=>e.from===t.id||e.to===t.id)&&!isInCover) || (selEdge && !isInCover && !isRedundantEnd)
        || (selTask && !isSel && !selTask.preds.has(t.id) && !selTask.succs.has(t.id));

      const gNode = el('g', {
        class: `tdag-node ${isSel ? 'is-selected' : ''} ${isInCover ? 'is-cover' : ''}`,
        transform: `translate(${p.x}, ${p.y})`,
        opacity: dim ? '0.32' : '1',
        'data-tooltip': `${t.label} ${t.name} · 阶段 ${PHASE_LABELS[t.phase] || t.phase} · ${t.coreCount} 核 · 跨度 ${fmtDur(t.spanNs)}${redInCount ? ` · 含 ${redInCount} 条冗余入边` : ''} · 点击联动芯片落核`
      });

      gNode.dataset.taskId=t.id;
      paintTask(gNode,t,{selected:isSel,cover:isInCover,endpoint:isRedundantEnd,
        dead:info.deadTaskIds.has(t.id),dim,red:redInCount});
      gNode.setAttribute('tabindex','0');
      gNode.setAttribute('role','button');
      gNode.addEventListener('keydown',ev=>{
        if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();gNode.dispatchEvent(new MouseEvent('click'));}
      });
      gNode.addEventListener('click', ev => {
        ev.stopPropagation();
        uiState.selectedTaskId = uiState.selectedTaskId === t.id ? null : t.id;
        uiState.selectedEdgeId = null;
        if (callbacks.onSelectTask) {
          callbacks.onSelectTask(uiState.selectedTaskId != null ? t : null, info);
        }
        render(container, opts, callbacks);
      });
      nodeLayer.append(gNode);
    }

    world.append(edgeLayer, nodeLayer);
    svg.append(world);
    // Attach pan/zoom using WseAtlasViews.attachPanZoom if available
    if (global.WseAtlasViews?.attachPanZoom) {
      const cam = global.WseAtlasViews.attachPanZoom(svg);
      uiState.camera = cam;
      requestAnimationFrame(() => {
        if(!svg.isConnected || !svg.clientWidth)return;
        cam.fit({left:12,right:12,top:28,bottom:48,tight:true});
        // Open at readable OP size while retaining the fitted camera's zoom range.
        const start=pos.get(selTask?.id ?? selEdge?.from);
        const end=selEdge && pos.get(selEdge.to);
        const full=svg.viewBox.baseVal.width;
        const span=end && start ? end.x-start.x+nodeW+64 : 0;
        const visibleRanks=Math.max(1,Math.round(svg.clientWidth/(0.87*(nodeW+colGap))));
        const target=Math.min(full,Math.max(span,visibleRanks*(nodeW+colGap)+32));
        while(svg.viewBox.baseVal.width>target*1.1 && cam.getZoom()<8)cam.zoomIn();
        const box=svg.viewBox.baseVal;
        const h=target*svg.clientHeight/svg.clientWidth;
        const center=end && start ? (start.cx+end.cx)/2 : start?.cx;
        const left=Math.max(0,Math.min((center ?? 0)-target/2,full-target));
        svg.setAttribute('viewBox',[left,box.y+(box.height-h)/2,target,h].join(' '));
      });
    }

    svg.addEventListener('click', e => {
      if (e.target === svg && (uiState.selectedTaskId != null || uiState.selectedEdgeId != null)) {
        uiState.selectedTaskId = null;
        uiState.selectedEdgeId = null;
        callbacks.onSelectTask?.(null, info);
        render(container, opts, callbacks);
      }
    });

    // Render Right Diagnostic Sidebar
    const side = container.querySelector('[data-tdag="side"]');
    if (selTask) {
      const inEdges = info.edges.filter(e => e.to === selTask.id);
      const outEdges = info.edges.filter(e => e.from === selTask.id);
      const corePhrase = global.WseAtlasEngine?.corePhrase ? global.WseAtlasEngine.corePhrase(selTask.coreList) : `${selTask.coreCount} 核`;
      side.innerHTML = `
        <div class="tdag-side-head">
          <h4>${esc(selTask.label)} · ${esc(selTask.name)}</h4>
          <button type="button" class="tdag-side-close" data-tdag-clear="1" title="返回冗余边诊断列表">←</button>
        </div>
        <div class="tdag-side-body">
          <dl class="kv-list">
            <dt>Kernel ID</dt><dd>K${selTask.kid}</dd>
            <dt>所属阶段</dt><dd>${esc(PHASE_LABELS[selTask.phase] || selTask.phase)} (${esc(selTask.phase)})</dd>
            <dt>映射算子</dt><dd>${esc(selTask.opId || '—')}</dd>
            <dt>占用物理核</dt><dd>${esc(corePhrase)}</dd>
            <dt>执行跨度</dt><dd>${fmtDur(selTask.spanNs)}</dd>
            <dt>慢核拖尾</dt><dd>${selTask.skewNs > 0 ? `${fmtDur(selTask.skewNs)} (${esc(selTask.stragglerCore)})` : '均衡'}</dd>
            ${selTask.l3WaitPeakMs ? `<dt>L3 等前驱峰值</dt><dd>${selTask.l3WaitPeakMs.toFixed(3)} ms</dd>` : ''}
            ${selTask.l3GroupPeakMs ? `<dt>L3 等启动峰值</dt><dd>${selTask.l3GroupPeakMs.toFixed(3)} ms</dd>` : ''}
          </dl>
          ${selTask.l3Summary ? `<div class="tdag-muted" style="margin:4px 0 8px;">${esc(selTask.l3Summary)}${/^https?:\/\//.test(selTask.l3Source || '') ? ` <a href="${esc(selTask.l3Source)}" target="_blank" rel="noopener">Kernel 源码 ↗</a>` : ''}</div>` : ''}
          ${selTask.l3Inputs?.length ? `<div class="tdag-sec"><h5>源码数据交接 (${selTask.l3Inputs.length})</h5>${selTask.l3Inputs.map(inp => `<div class="tdag-edge-card ui-card is-ok"><div class="tdag-ec-top"><span>T${esc(inp.task)} · ${esc(inp.tensor)}</span><span class="tdag-tag ui-tag is-ok">${esc(inp.read_mode === 'local' ? '本核直读' : (inp.read_mode === 'pull' ? '跨核收集' : inp.read_mode || '交接'))}</span></div><div class="tdag-ec-desc">${esc(inp.read_detail || inp.producer_action || '')}</div></div>`).join('')}</div>` : ''}
          <button type="button" class="ask-object" data-task-ask>问助手</button>
          <div class="tdag-side-actions">
            <button type="button" class="primary-btn ui-action" data-tdag-open-chip="1">分屏看落核分布 →</button>
            <button type="button" class="secondary-btn ui-action" data-tdag-open-swim="1">看泳道执行 →</button>
          </div>
          <div class="tdag-sec">
            <h5>前驱依赖边诊断 (${inEdges.length})</h5>
            ${inEdges.length ? inEdges.map(e => `
              <button type="button" class="tdag-edge-card ui-card ${e.redundant ? 'is-warn' : 'is-ok'}" data-tdag-pick-edge="${esc(e.id)}">
                <div class="tdag-ec-top">
                  <span>T${e.from} (${esc(e.fromName)}) → ${esc(selTask.label)}</span>
                  <span class="tdag-tag ui-tag ${e.redundant ? 'is-warn' : 'is-ok'}">${e.kind === 'core_tail' ? 'core_tail 冗余' : (e.redundant ? '冗余同步' : '真实依赖')}</span>
                </div>
                <div class="tdag-ec-desc">${esc(e.reason)}</div>
              </button>`).join('') : '<div class="tdag-muted">无前驱（起始 Task）</div>'}
          </div>
          <div class="tdag-sec">
            <h5>下游后继 (${outEdges.length})</h5>
            <div class="tdag-chips">${outEdges.length ? outEdges.map(e => `<button type="button" class="tdag-mini-chip ui-action ${e.redundant ? 'is-warn' : ''}" data-tdag-jump-task="${e.to}">T${e.to} ${esc(e.toName)}</button>`).join('') : '<span class="tdag-muted">无后继（层尾 Task）</span>'}</div>
          </div>
        </div>`;
    } else if (selEdge) {
      side.innerHTML = `
        <div class="tdag-side-head">
          <h4>依赖边诊断 · T${selEdge.from} → T${selEdge.to}</h4>
          <button type="button" class="tdag-side-close" data-tdag-clear="1" title="返回列表">←</button>
        </div>
        <div class="tdag-side-body">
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
            <button type="button" class="secondary-btn ui-action" data-tdag-jump-task="${selEdge.from}">查看 T${selEdge.from}</button>
            <button type="button" class="secondary-btn ui-action" data-tdag-jump-task="${selEdge.to}">查看 T${selEdge.to}</button>
          </div>
        </div>`;
    } else {
      if(uiState.edgeFilter==='dead'){
        side.innerHTML=`<div class="tdag-side-head"><h4>孤立任务 (${info.deadTasks.length})</h4></div><div class="tdag-side-body">${info.deadTasks.map(t=>`<button data-tdag-jump-task="${Number(t.id)}" class="item-btn ui-card">${esc(t.label)} · ${esc(t.name)}<br>${esc(t.reason)}</button>`).join('')||'当前层没有检出孤立任务'}</div>`;
      }else{
      const pct = info.edges.length ? ((info.redundantEdges.length / info.edges.length) * 100).toFixed(1) : '0.0';
      side.innerHTML = `
        <div class="tdag-side-head">
          <h4>冗余依赖边诊断 (${info.redundantEdges.length}/${info.edges.length})</h4>
        </div>
        <div class="tdag-side-body">
          <div class="tdag-banner ${info.redundantEdges.length ? 'is-warn' : 'is-ok'}">
            <strong>识别到 ${info.redundantEdges.length} 条可裁剪冗余边（占总依赖 ${pct}%）</strong>
            <p>其中 <b>${info.coreTailEdges.length}</b> 条为 <code>core_tail</code> 追加的核复用依赖，已被已有传递路径覆盖。点击下方条目高亮绿色覆盖路径。</p>
          </div>
          <div class="tdag-edge-list">
            ${info.redundantEdges.map(e => `
              <button type="button" class="tdag-edge-card ui-card is-warn" data-tdag-pick-edge="${esc(e.id)}">
                <div class="tdag-ec-top">
                  <span>T${e.from} ${esc(e.fromName)} → T${e.to} ${esc(e.toName)}</span>
                  <span class="tdag-tag ui-tag is-warn">${e.kind === 'core_tail' ? `core_tail · ${e.overlapCount}核` : '冗余同步'}</span>
                </div>
                <div class="tdag-ec-desc">覆盖路径：${(e.coveringPath || []).map(id => `T${id}`).join(' → ')}</div>
              </button>`).join('') || '<div class="tdag-muted">当前层未检测到传递冗余依赖边。</div>'}
          </div>
        </div>`;
    }

    }
    const head=side.querySelector('.tdag-side-head');
    const back=head.querySelector('[data-tdag-clear]');
    if(back)head.prepend(back);
    head.insertAdjacentHTML('beforeend','<button type="button" class="tdag-side-close" data-close-dag aria-label="关闭任务详情">✕</button>');
    side.id='dag-inspector';
    const reopen=document.createElement('button');
    reopen.type='button';
    reopen.className='tdag-reopen';
    reopen.textContent=uiState.edgeFilter==='dead'?'孤立任务列表':'诊断列表';
    container.querySelector('.tdag-tb-right').append(reopen);
    function displaySide(open){
      if(opts.selection)opts.selection.dagClosed=!open;
      side.hidden=!open;
      reopen.hidden=open||!!selEdge||!!selTask;
    }
    reopen.onclick=()=>displaySide(true);
    displaySide(!opts.selection?.dagClosed);
    head.querySelector('[data-close-dag]').onclick=()=>{
      displaySide(false);
    };
    // Keep the full label and route accessible even in a narrow split.
    side.querySelectorAll('.tdag-edge-card').forEach(card => {
      const top=card.querySelector('.tdag-ec-top');
      const title=top.firstElementChild;
      const desc=card.querySelector('.tdag-ec-desc');
      const tag=top.querySelector('.tdag-tag');
      top.replaceWith(title);
      card.append(tag);
      title.className='tdag-ec-title';
      card.onpointerenter=()=>{
        if(title.scrollWidth>title.clientWidth || desc.scrollWidth>desc.clientWidth){
          card.dataset.tooltip=[title.textContent,desc.textContent,tag.textContent].join(' · ');
        }else delete card.dataset.tooltip;
      };
    });

    // Bind interactive buttons
    container.querySelectorAll('[data-tdag-filter]').forEach(btn => {
      btn.onclick = () => {
        uiState.edgeFilter = btn.dataset.tdagFilter;
        if(opts.selection)opts.selection.taskEdgeFilter=uiState.edgeFilter;
        uiState.selectedEdgeId=uiState.selectedTaskId=null;
        callbacks.onSelectTask?.(null,info);
        render(container, opts, callbacks);
      };
    });
    container.querySelectorAll('[data-tdag-pick-edge]').forEach(btn => {
      btn.onclick = () => {
        const tip=document.getElementById('ui-tooltip');
        if(tip)tip.hidden=true;
        uiState.selectedEdgeId = btn.dataset.tdagPickEdge;
        uiState.selectedTaskId = null;
        callbacks.onSelectEdge?.(uiState.selectedEdgeId);
        render(container, opts, callbacks);
      };
    });
    container.querySelectorAll('[data-tdag-jump-task]').forEach(btn => {
      btn.onclick = () => {
        const tid = Number(btn.dataset.tdagJumpTask);
        uiState.selectedTaskId = tid;
        uiState.selectedEdgeId = null;
        const t = info.taskById.get(tid);
        if (t) callbacks.onSelectTask?.(t, info);
        render(container, opts, callbacks);
      };
    });
    const clearBtn = container.querySelector('[data-tdag-clear]');
    if (clearBtn) {
      clearBtn.onclick = () => {
        uiState.selectedTaskId = null;
        uiState.selectedEdgeId = null;
        callbacks.onSelectTask?.(null, info);
        render(container, opts, callbacks);
      };
    }
    const ask=container.querySelector('[data-task-ask]');
    if(ask && selTask)ask.onclick=()=>callbacks.onAskAi?.(`分析采集层 ${info.layerId} 的 ${selTask.label} ${selTask.name} · K${selTask.kid}，跨度 ${fmtDur(selTask.spanNs)}，慢核拖尾 ${fmtDur(selTask.skewNs)}，前驱 ${[...selTask.preds].join(',')}。`);
    const openChipBtn = container.querySelector('[data-tdag-open-chip]');
    if (openChipBtn && selTask) {
      openChipBtn.onclick = () => callbacks.onOpenChipForTask?.(selTask, info);
    }
    const openSwimBtn = container.querySelector('[data-tdag-open-swim]');
    if (openSwimBtn && selTask) {
      openSwimBtn.onclick = () => callbacks.onOpenSwimForTask?.(selTask, info);
    }
  }

  function getSelectedTask(layerId, layerFamily) {
    if (uiState.selectedTaskId == null) return null;
    const info = analyzeCapture(layerId, layerFamily);
    return info?.taskById?.get(uiState.selectedTaskId) || null;
  }

  function clearSelection() {
    uiState.selectedTaskId = null;
    uiState.selectedEdgeId = null;
  }

  global.WseTaskDag = {
    PHASE_LABELS, fmtDur, analyzeCapture, taskSize, paintTask,
    render,
    getSelectedTask,
    clearSelection
  };
})(window);
