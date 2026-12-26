window.WseTensorController = {mount(host) {
  'use strict';
  const { ask, $, V, TO, TS, state, runtime, hasView, isTensorViewActive, esc, currentLayer, currentOperator, alignOpForTensor, syncChipToSwimlane, setViews, exitTensorView, drawDial, renderChipPane, renderAll } = host;
  // ==================== Unified 4th-Level Tensor Detail View (Inside Graph Pane) ====================

  function viewSwitch(attr, label, active, choices, tabs = false) {
    const buttons = choices.map(([id, title]) =>
      `<button type="button" data-${attr}="${id}" aria-pressed="${active === id}"${tabs ? ` role="tab" aria-selected="${active === id}"` : ''}>${esc(title)}</button>`
    ).join('');
    return `<div class="view-switch ui-switch ${tabs ? 'ts-tabs td-tabs-compact' : 'seg'}" role="${tabs ? 'tablist' : 'group'}" aria-label="${esc(label)}">${buttons}</div>`;
  }

  // The chip dial stays mounted through drill-downs and split-pane changes.
  function makeDial(id, parent) {
    const dial = $('view-dial').cloneNode(true);
    dial.id = id;
    dial.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    parent.append(dial);
    return dial;
  }
  const chipDial = makeDial('projection-dial', $('chip-canvas-wrap'));
  const projectionDial = makeDial('tensor-projection-dial', $('tensor-drill-pane'));
  const project = chipDial.querySelector('button');
  const tensorButton = projectionDial.querySelector('button');
  const presets = ['2.5d','ortho','side'];
  let drag, frame, suppressClick=false;
  function changeProjection(mode, angle) {
    const flatChanged = (mode==='ortho') !== (state.hwProjection==='ortho');
    state.hwProjection = mode;
    state.hwAngle = angle;
    if (flatChanged && isTensorViewActive() && state.tensorViewTab === 'sharding') {
      TO?.stopAnimation?.();
      renderTensorDrillPane();
    }
    if (hasView('chip')) renderChipPane(!drag || runtime.hwCamera?.getZoom()===1);
  }
  function cycle(step) {
    const next=presets[(presets.indexOf(state.hwProjection)+step+3)%3];
    changeProjection(next,next==='side'?90:next==='ortho'?0:-35);
  }
  tensorButton.onclick=()=>changeProjection(state.hwProjection==='ortho'?'2.5d':'ortho',state.hwProjection==='ortho'?-35:0);
  project.onclick=e=>{if(!suppressClick || e.detail===0)cycle(1);suppressClick=false};
  project.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Home')changeProjection('2.5d',-35);
    else cycle(e.key==='ArrowLeft'?-1:1);
  };
  project.onpointerdown=e=>{
    if(e.button!==0)return;
    suppressClick=false;
    drag={x:e.clientX,angle:state.hwAngle,id:e.pointerId};
    project.setPointerCapture(e.pointerId);
  };
  project.onpointermove=e=>{
    if(!drag || e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x;
    if(!suppressClick && Math.abs(dx)<4)return;
    suppressClick=true;
    const angle=Math.max(-90,Math.min(90,Math.round(drag.angle+dx)));
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>changeProjection(angle===90?'side':'2.5d',angle));
  };
  project.onlostpointercapture=()=>{drag=null};
  function syncProjectionDial() {
    const tensor=isTensorViewActive() && state.tensorViewTab==='sharding';
    chipDial.hidden=!hasView('chip');
    projectionDial.hidden=!tensor;
    const flat=state.hwProjection==='ortho';
    if(tensor){
      drawDial(projectionDial,flat?'front':'iso','平面');
      tensorButton.title=flat?'切换到 2.5D':'切换到平面';
      tensorButton.setAttribute('aria-label',tensorButton.title);
    }
    if(chipDial.hidden)return;
    const side=state.hwProjection==='side';
    drawDial(chipDial,flat?'front':side?'side':'iso');
    chipDial.querySelector('g:has(.dial-marker)').setAttribute('transform',`rotate(${state.hwAngle} 74 74)`);
    if(!flat&&!side&&state.hwAngle!==-35)chipDial.querySelector('.dial-caption').textContent=state.hwAngle+'°';
    project.title='芯片视角 · 点击切换 2.5D / Front / Side，左右拖动调节角度，Home 复位';
    project.setAttribute('aria-label',chipDial.querySelector('.dial-caption').textContent+' · '+project.title);
  }

  runtime.tensorCamera = null;
  function mountTensorCamera(body, key) {
    const stage = body.querySelector('[data-ts-stage]');
    let svg = body.querySelector('.to-svg');
    const make = tag => document.createElementNS('http://www.w3.org/2000/svg',tag);
    if (stage) {
      // Keep playback and the inspector in screen space. The HTML tiles and
      // their SVG dependency paths share a single world coordinate system.
      stage.before(stage.querySelector('.ts-choreography'));
      svg = make('svg');
      stage.before(svg);
      const world = make('foreignObject');
      world.dataset.atlasWorld = '';
      svg.append(world);
      world.append(stage);
      const cols = body.clientWidth < 780 ? 2 : 4;
      const width = Math.max(...Array.from(stage.querySelectorAll('.ts-operands'), row => {
        const sizes = Array.from(row.children, item => item.offsetWidth + 18);
        return sizes.sort((a,b) => b-a).slice(0,cols).reduce((w,v) => w+v,40);
      }));
      world.setAttribute('width', Math.max(480,width));
      world.setAttribute('height',stage.offsetHeight);
    } else if (svg) {
      const world = make('g');
      world.dataset.atlasWorld = '';
      world.append(...Array.from(svg.children).filter(el => el.localName !== 'defs'));
      svg.append(world);
    } else return;
    svg.classList.add('td-camera');
    const size = [svg.clientWidth,svg.clientHeight].join('x');
    const previous = runtime.tensorCamera;
    const initial = previous?.key === key && previous.size === size ? previous.snapshot() : null;
    const cam = V.attachPanZoom(svg, z => {
      $('zoom-readout').textContent = Math.round(z*100)+'%';
      if ($('shard-anim-overlay')?.childElementCount) TO.stopAnimation();
    }, initial);
    function fit() {
      const top = body.querySelector('.ts-choreography,.to-spec-strip');
      const bottom = body.querySelector('.td-core-strip,.ts-readout,.to-anim-bar');
      const rect = svg.getBoundingClientRect();
      cam.fit({tight:true,left:20,right:20,
        top:top ? top.getBoundingClientRect().bottom-rect.top+8 : 60,
        bottom:bottom?.offsetHeight ? rect.bottom-bottom.getBoundingClientRect().top+8 : rect.bottom-body.getBoundingClientRect().bottom+18});
    }
    runtime.tensorCamera = {...cam,fit,key,size};
    if (!initial) fit();
    if (!stage) projectionDial.style.setProperty('--dial-top', (body.querySelector('.to-spec-strip').getBoundingClientRect().bottom - body.closest('#tensor-drill-pane').getBoundingClientRect().top + 6)+'px');
  }

  function mountElements(host, shard) {
    if (!host || !shard) return;
    const tiles=new Map(), failures=[], bins=[0,0,0,0];
    let count=0;
    for(const item of Array.isArray(shard.elements)?shard.elements:[]) {
      if (!item) continue;
      const {row,col,golden,actual}=item;
      if (![row,col].every(x=>Number.isSafeInteger(x)&&x>=0) || ![actual,golden].every(Number.isFinite)) continue;
      const key=Math.floor(row/16)+','+Math.floor(col/16);
      const tile=tiles.get(key)||new Map(), index=(row%16)*16+col%16;
      if(tile.has(index)) continue;
      const diff=Math.abs(actual-golden), tol=item.tolerance??shard.tolerance;
      const over=Number.isFinite(tol)&&tol>=0 ? diff>tol : null;
      const ratio=over===null?null:tol===0?(diff?Infinity:0):diff/tol;
      const point={row,col,golden,actual,diff,rel:golden===0?null:diff/Math.abs(golden),ratio,over,key,index};
      tile.set(index,point);tiles.set(key,tile);count++;
      if(over)failures.push(point);
      if(ratio!==null)bins[ratio<=.5?0:ratio<=1?1:ratio<=2?2:3]++;
    }
    if(!count) return;
    host.hidden=false;
    const groups=[...tiles.keys()];
    let selected=failures[0]||tiles.get(groups[0]).values().next().value, metric='ratio';
    const format=x=>x==null?'—':x===Infinity?'∞':Number(x.toPrecision(5));
    function draw(){
      const tile=tiles.get(selected.key), i=failures.indexOf(selected);
      const max=Math.max(1e-12,...[...tile.values()].map(c=>Number.isFinite(c[metric])?Math.abs(c[metric]):0));
      host.innerHTML=`<div class="td-dev-card-head"><h4>${esc(shard.core)} · 逐元素偏差</h4><span>${count} 个元素 · ${bins.reduce((a,b)=>a+b,0)===count?failures.length+' 超差':'容差不完整'}</span></div>
        <div class="element-layout"><div class="element-grid">${Array.from({length:256},(_,j)=>{
          const c=tile.get(j);
          if(!c)return '<i></i>';
          const v=c[metric], level=v===Infinity?1:Math.abs(v)/max;
          const hue=c.over?'#ff596b':'var(--tensor-matrix-active)';
          const color=c===selected?(c.over?'#ff364d':'var(--tensor-matrix-active)'):v==null?'var(--tool-fill)':`color-mix(in srgb, ${hue} ${12+88*level}%,${c.over?'#ffb4ad':'var(--tensor-matrix)'})`;
          return `<button data-cell="${j}" style="background:${color}" title="[${c.row}, ${c.col}] · ${format(v)}">${c===selected?'•':''}</button>`;
        }).join('')}</div><div>
        <select aria-label="分块" data-tile>${groups.map(k=>`<option ${k===selected.key?'selected':''} value="${k}">分块 [${k}]</option>`).join('')}</select>
        <select aria-label="指标" data-metric>${Object.entries({ratio:'容差倍数',diff:'绝对偏差',rel:'相对偏差',golden:'Golden',actual:'Device'}).map(([k,v])=>`<option value="${k}" ${metric===k?'selected':''}>${v}</option>`).join('')}</select>
        <h4>[${selected.row}, ${selected.col}] · ${selected.over===null?'无容差':selected.over?'超差':'正常'}</h4>
        <dl class="kv-list">${Object.entries({Golden:selected.golden,Device:selected.actual,绝对偏差:selected.diff,相对偏差:selected.rel,容差倍数:selected.ratio}).map(([k,v])=>`<dt>${k}</dt><dd>${format(v)}</dd>`).join('')}</dl>
        <h4>容差分布</h4>${bins.map((n,j)=>`<div class="element-bin"><span>${['≤ 0.5×','0.5–1×','1–2×','> 2×'][j]}</span><i style="width:${n/count*100}%;background:${j>1?'#ff6864':'var(--tensor-matrix)'}"></i><b>${n}</b></div>`).join('')}
        ${failures.length?`<button data-step="-1">上个超差</button> <button data-step="1">下个超差</button>`:''}</div></div>`;
      host.querySelector('[data-tile]').onchange=e=>{selected=tiles.get(e.target.value).values().next().value;draw()};
      host.querySelector('[data-metric]').onchange=e=>{metric=e.target.value;draw()};
      host.onclick=e=>{
        const {step,cell}=e.target.dataset;
        if(step)selected=failures[((i<0&&step==='-1'?0:i)+Number(step)+failures.length)%failures.length];
        else if(cell!=null)selected=tile.get(+cell);
        else return;
        draw();
      };
    }
    draw();
  }

  function renderDeviationTab(body,layer,tensorId){
    const ta=window.WseTrackA, d=ta.getTensorDeviation(layer.id,tensorId);
    const fmt=(x,n)=>Number.isFinite(x)?(n==null?String(x):x.toFixed(n)):'未提供';
    const source=esc(ta.getVerificationData().sourceFile);
    if(!d){
      body.innerHTML=`<div class="td-dev-wrap"><div class="td-dev-empty"><h4>${esc(tensorId)} 暂无偏差记录</h4><p>${source}</p></div></div>`;
      return;
    }
    const rows=Array.isArray(d.shards)?d.shards:[];
    const points=Array.isArray(d.worstPoints)?d.worstPoints.filter(Boolean):[];
    const scale=Math.max(1e-12,...[d.nrmsLimit,d.nrms,...rows.map(r=>r.nrms)].filter(Number.isFinite))*1.24;
    const pct=x=>Number.isFinite(x)?Math.max(0,100*x/scale):0;
    const ratio=d.totalElements>0 && Number.isFinite(d.overCount)?' · '+fmt(100*d.overCount/d.totalElements,2)+'%':'';
    const fail=d.status==='FAIL'||d.nrms>d.nrmsLimit;
    const metric=(label,value)=>`<div class="td-dev-kpi"><span>${label}</span><strong>${value}</strong></div>`;
    body.innerHTML=`<div class="td-dev-wrap">
      <div class="td-dev-banner ${fail?'is-error':''}"><div>
        <strong>${esc(tensorId)} · ${esc(ta.getOperatorAccuracyState(layer.id,d.opId)?.label||d.status||'数值偏差')}</strong>
        <p>${esc(d.rootHint)} · ${source}</p></div><b>${esc(d.status)}</b>
      </div>
      <div class="td-dev-kpis">
        ${metric('NRMS · 阈值 '+fmt(d.nrmsLimit),fmt(d.nrms,4))}
        ${metric('超差元素 · 预算 '+fmt(d.overBudget),fmt(d.overCount)+' / '+fmt(d.totalElements)+ratio)}
        ${metric('最大绝对偏差 · 峰值核',fmt(d.maxAbsDiff,6)+' · '+esc(d.worstCore??'未提供'))}
      </div>
      ${rows.length && !rows.some(r=>Number.isFinite(r.nrms))?`<div class="td-dev-card"><h4>核分片 · 未提供 NRMS</h4><div class="seg">${rows.map(r=>`<button data-dev-core="${esc(r.core)}" aria-pressed="${state.focusCore===r.core}">${esc(r.core)}</button>`).join('')}</div></div>`:`
      <div class="td-dev-card"><div class="td-dev-card-head"><h4>分片 NRMS 分布</h4><span class="td-dev-muted">点击柱体定位物理核</span></div>
        ${rows.length?`<div class="dev-scroll"><div class="td-dev-bars" style="min-width:${rows.length*55}px">
          ${Number.isFinite(d.nrmsLimit)?`<div class="td-dev-thresh" style="bottom:${pct(d.nrmsLimit)}%"><span>阈值 ${fmt(d.nrmsLimit)}</span></div>`:''}
          ${rows.map(r=>`<button type="button" class="td-dev-bar-col ${r.nrms>d.nrmsLimit?'is-over':''} ${state.focusCore===r.core?'is-focused':''}" data-dev-core="${esc(r.core)}" title="${esc(r.core)} · 超差 ${fmt(r.over)}">
            <span class="td-dev-bar-val">${fmt(r.nrms,4)}</span><span class="td-dev-bar-fill" style="height:${pct(r.nrms)}%"></span>
            <span class="td-dev-bar-lbl">${esc(r.label||r.core)}</span></button>`).join('')}
        </div></div>`:'未提供分片数据'}
      </div>`}
      <section class="td-dev-card" data-elements hidden></section>
      ${points.length?`<div class="td-dev-card"><h4>偏差最大的元素</h4><table class="td-dev-table"><thead><tr><th>坐标</th><th>Golden</th><th>Device</th><th>绝对偏差</th><th>判定</th></tr></thead>
        <tbody>${points.map(r=>`<tr><td>${esc(r.coord)}</td><td>${fmt(r.golden,6)}</td><td>${fmt(r.actual,6)}</td><td>${fmt(r.diff,6)}</td><td>${esc(r.status)}</td></tr>`).join('')}</tbody></table></div>`:''}
    </div>`;
    mountElements(body.querySelector('[data-elements]'),rows.find(r=>r.core===(state.focusCore||d.worstCore)));
    body.querySelectorAll('[data-dev-core]').forEach(b=>b.onclick=()=>{
      state.focusCore=b.dataset.devCore;
      state.hwLevel='chip';state.hwReticleFilter=null;state.chipOverlay='deploy';state.hwOverlayMode='deploy';
      state.hwReticle='R'+Math.floor(Number(state.focusCore.slice(1))/30);
      if(hasView('chip'))renderAll(false);else setViews(['graph','chip'],{syncHardware:false});
    });
  }

  function renderTensorDrillPane() {
    const pane = $('tensor-drill-pane');
    const head = $('tensor-drill-head');
    const body = $('tensor-drill-body');
    if (!pane || !head || !body) return;

    const show = isTensorViewActive();
    document.body.classList.toggle('is-tensor-drill', show);
    pane.hidden = !show;
    syncProjectionDial();
    if (!show && runtime.tensorCamera) {
      runtime.tensorCamera = null;
      $('zoom-readout').textContent = Math.round((runtime.camera?.getZoom() || 1)*100)+'%';
    }
    if (!show) {
      TO?.stopAnimation?.();
      TS?.stop?.();
      return;
    }

    const layer = currentLayer();
    const op = currentOperator(layer);
    const tDesc = TO?.describeTensor?.(state.modelDoc, state.deployDoc, state.graph, layer, state.tensorId);
    const chipOn = hasView('chip');
    const activeTab = state.tensorViewTab || 'sharding';

    const layerTensors = TS?.collectLayerTensors
      ? TS.collectLayerTensors(layer, op)
      : (() => {
          const list = [], seen = new Set();
          const pushT = (t, grp) => { if (!t?.id || seen.has(t.id)) return; seen.add(t.id); list.push({ ...t, _group: grp }); };
          if (op) { op.inputs.forEach(t => pushT(t, op.name)); op.outputs.forEach(t => pushT(t, op.name)); }
          if (layer) layer.operators.forEach(o => { o.inputs.forEach(t => pushT(t, o.name)); o.outputs.forEach(t => pushT(t, o.name)); });
          return list;
        })();

    const optsHtml = layerTensors.map(t =>
      `<option value="${esc(t.id)}" ${t.id === state.tensorId ? 'selected' : ''}>${esc(t.label || t.port)}</option>`
    ).join('');

    const shortShape = tDesc?.logicalShape
      ? (tDesc.logicalShape.includes('=') ? tDesc.logicalShape.split('=').pop().trim() : tDesc.logicalShape)
      : '';
    const specParts = tDesc
      ? [shortShape, tDesc.dtype, tDesc.totalBytes].filter(Boolean)
      : [];
    $('tensor-spec').textContent = specParts.join(' · ');

    head.innerHTML = `
      <div class="td-head-row">
        <div class="to-crumb">
          <button type="button" class="to-back" id="btn-drill-back" title="返回层内计算图 (Esc)" aria-label="返回算子" data-ui-action="back"><svg class="ui-icon" aria-hidden="true"><use href="#ui-back"/></svg></button>
          <select id="sel-drill-tensor" class="to-select td-select" aria-label="切换本层张量">${optsHtml}</select>
        </div>
        ${viewSwitch('td-tab', '张量分析维度', activeTab, [['sharding','切分与落核'],['compute','计算过程'],['deviation','数值偏差']], true)}
        <div class="td-action"><button type="button" class="ask-object" id="ask-tensor">问助手</button>
          ${!chipOn ? `<button type="button" id="btn-drill-open-chip" title="在右侧打开芯片，保留当前视图">分屏看芯片 →</button>` : ''}
        </div>
      </div>`;

    $('ask-tensor').onclick=()=>{
      const dev=window.WseTrackA.getTensorDeviation(layer.id,state.tensorId);
      const metrics=dev?`NRMS ${dev.nrms??'未提供'}，阈值 ${dev.nrmsLimit??'未提供'}，超差 ${dev.overCount??'—'}/${dev.totalElements??'—'}，峰值核 ${dev.worstCore??'未提供'}，来源 ${window.WseTrackA.getVerificationData().sourceFile}`:'';
      ask(`分析 ${layer.id} 的张量 ${state.tensorId}（${specParts.join(' · ')}）的${{sharding:'切分与落核',compute:'计算过程',deviation:'数值偏差'}[activeTab]}。当前核 ${state.focusCore||'未选中'}。${metrics}`);
    };
    $('btn-drill-back').onclick = () => exitTensorView({ clearTensor: false });
    $('sel-drill-tensor').onchange = ev => {
      TO?.stopAnimation?.();
      TS?.stop?.();
      state.tensorId = ev.target.value;
      state.tensorViewStepIdx = null;
      state.tensorViewRole = 'auto';
      alignOpForTensor(state.tensorId);
      state.tensorAutoPlay = false;
      renderAll(false);
    };
    head.querySelectorAll('[data-td-tab]').forEach(btn => {
      btn.onclick = () => {
        const nextTab = btn.dataset.tdTab;
        if (nextTab === state.tensorViewTab) return;
        TO?.stopAnimation?.();
        TS?.stop?.();
        state.tensorViewTab = nextTab;
        state.tensorAutoPlay = false;
        if (nextTab === 'sharding' && hasView('chip') && state.hwLevel !== 'chip') {
          state.hwLevel = 'chip';
          state.hwReticleFilter = null;
          renderChipPane(true);
        }
        renderTensorDrillPane();
      };
    });
    const commonCallbacks = {
      onClose: () => exitTensorView({ clearTensor: false }),
      onPickTensor: tid => {
        TO?.stopAnimation?.();
        TS?.stop?.();
        state.tensorId = tid;
        state.tensorViewStepIdx = null;
        state.tensorViewRole = 'auto';
        alignOpForTensor(tid);
        state.tensorAutoPlay = false;
        renderAll(false);
      },
      onPickStep: idx => {
        state.tensorViewStepIdx = idx;
        state.stepIndex = idx;
        renderAll(false);
      },
      onRoleChange: role => {
        state.tensorViewRole = role;
        state.tensorViewStepIdx = null;
        renderTensorDrillPane();
      },
      onPickCore: cid => {
        state.focusCore = cid;
        const m = /^c(\d+)$/.exec(cid || '');
        if (m) state.hwReticle = 'R' + Math.min(3, Math.floor(Number(m[1]) / 30));
        if (hasView('swimlane')) syncChipToSwimlane();
        renderTensorDrillPane();
        if (hasView('chip')) renderChipPane(false);
      },
      onPickPe: pe => {
        state.hwPe = pe;
        renderTensorDrillPane();
        if (hasView('chip')) renderChipPane(false);
      },
      onRequestChipSplit: (playback = false) => {
        TO?.stopAnimation?.();
        state.tensorAutoPlay = playback;
        if (playback) {
          state.chipOverlay = 'deploy';
          state.hwOverlayMode = 'deploy';
        }
        state.hwLevel = 'chip';
        state.hwReticleFilter = null;
        if (!state.focusCore) state.focusCore = 'c0';
        setViews(['graph', 'chip'], { syncHardware: false });
      }
    };

    const splitAction = $('btn-drill-open-chip');
    if (splitAction) splitAction.onclick = () => commonCallbacks.onRequestChipSplit();

    if(activeTab==='deviation'){
      runtime.tensorCamera=null;
      return renderDeviationTab(body,layer,state.tensorId);
    }
    if (activeTab === 'compute') {
      TO?.stopAnimation?.();
      body.innerHTML = `<div class="td-compute-slot" id="td-compute-slot"></div>`;
      const slot = $('td-compute-slot');
      TS?.render(slot, {
        modelDoc: state.modelDoc,
        deployDoc: state.deployDoc,
        graph: state.graph,
        layer,
        op,
        tensorId: state.tensorId,
        activeTab: 'compute',
        stepIndex: state.tensorViewStepIdx,
        roleMode: state.tensorViewRole,
        focusCore: state.focusCore || 'c0',
        focusPe: state.hwPe ?? 0,
        hideHeader: true,
        hideDieLink: true
      }, commonCallbacks);
      mountTensorCamera(body, JSON.stringify([layer.id,state.tensorId,activeTab,state.tensorViewStepIdx,state.tensorViewRole]));
      return;
    }

    TS?.stop?.();
    // Unified "切分与落核" tab: pure 3D/Flat Spatial Tensor Sharding & Flying Animation
    body.innerHTML = `<div id="td-spatial-slot" class="td-spatial-slot td-sharding-wrap"></div>`;

    const shouldAuto = state.tensorAutoPlay;
    state.tensorAutoPlay = false;

    TO?.renderTensorDrill($('td-spatial-slot'), {
      modelDoc: state.modelDoc,
      deployDoc: state.deployDoc,
      graph: state.graph,
      layer,
      op,
      tensorId: state.tensorId,
      focusCore: state.focusCore || 'c0',
      focusPe: state.hwPe ?? 0,
      tensorProjection: state.hwProjection==='ortho'?'ortho':'2.5d',
      autoPlay: shouldAuto,
      embedded: true,
      chipVisible: chipOn && state.hwLevel === 'chip' && state.chipOverlay !== 'sram' && state.hwOverlayMode !== 'task'
    }, {
      onBack: commonCallbacks.onClose,
      onPickTensor: commonCallbacks.onPickTensor,
      onPickCore: commonCallbacks.onPickCore,
      onPickPe: commonCallbacks.onPickPe,
      onRequestChipSplit: commonCallbacks.onRequestChipSplit
    });
    mountTensorCamera(body, JSON.stringify([layer.id,state.tensorId,activeTab,state.hwProjection]));
  }

  return { syncProjectionDial, renderTensorDrillPane };
}};
