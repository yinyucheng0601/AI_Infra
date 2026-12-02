(async function(){
'use strict';
const $=id=>document.getElementById(id),root=$('graph'),viewport=$('viewport'),canvas=$('canvas');
const params = new URLSearchParams(location.search);
const modelKey = params.get('model');
const model = PtoArchitectureModels[Object.hasOwn(PtoArchitectureModels,modelKey)?modelKey:'v41'];
const projection = PtoArchitectureProjection;
const {graph:data,sources} = await loadModelAsset(model.id);
const selectionPrompt = $('selection').textContent;
const escape=s=>String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function loadModelAsset(id) {
  return new Promise((resolve, reject) => {
    const catalog = $('model-data-assets').content;
    const entry = [...catalog.querySelectorAll('[data-model]')].find(item => item.dataset.model === id);
    if (!entry) { reject(new Error('缺少模型资产 '+id)); return; }
    const script = document.createElement('script');
    script.src = entry.getAttribute('src');
    script.onload = () => {
      const asset = window[entry.dataset.bundle];
      if (asset?.graph && asset.sources) resolve(asset);
      else reject(new Error('模型资产无效 '+id));
    };
    script.onerror = () => reject(new Error('无法载入模型资产 '+id));
    document.head.append(script);
  });
}
const {map,parents}=projection.index(data);
const layers=data.metadata.layerIds.map(id => Number(String(id).split('/').at(-1)));
const requestedLayer = params.has('layer') ? Number(params.get('layer')) : data.metadata.defaultLayer;
const layer = layers.includes(requestedLayer) ? requestedLayer : data.metadata.defaultLayer;
const level = ['l0','l1','l2'].includes(params.get('level')) ? params.get('level') : 'l0';
const initialOpen = i => projection.defaults(data,i,state.level,model);
const selectedLayerId = () => model.layerId(state.layer);
const currentScopes = () => model.scopes.filter(scope => !scope.layers || scope.layers.includes(state.layer));
function setScopeOptions() {
  $('scope').replaceChildren(new Option('当前层','layer'),
    ...currentScopes().map(scope => new Option(scope.label,scope.id)));
}
const isOverview = level==='l0' && model.fitOnOpen==='overview' && params.get('view')!=='layer';
const state={layer,level,open:projection.defaults(data,layer,level,model),theme:params.get('theme')==='light'?'light':'dark',zoom:1,x:0,y:0,selected:null,infoLayers:PtoV41InformationLayers.normalize((params.get('infoLayers')??params.get('infoLayer')??'shape,precision,storage,control,count,sync').split(','))};
if (isOverview) state.open.delete(model.backbone);
let graph,drag=null,suppress=false;
const layerCapabilities=PtoV41InformationLayers.capabilities(data);
state.infoLayers=state.infoLayers.filter(key=>layerCapabilities[key]);
document.querySelectorAll('[data-info-layer]').forEach(button=>{
  const key=button.dataset.infoLayer;
  button.disabled=!layerCapabilities[key];
  button.dataset.controlTip=layerCapabilities[key]?PtoV41InformationLayers.names[key]:'当前模型资产未绑定'+PtoV41InformationLayers.names[key];
});
document.title=model.title+' · 模型架构';
document.querySelector('.v41-identity h1').textContent=model.title;
document.querySelector('.v41-identity .version').textContent=model.version;
viewport.setAttribute('aria-label',model.title+' 架构画布，可拖拽移动和滚轮缩放');
$('layer').replaceChildren(...layers.map(i=>new Option(model.layerOption(i,data),String(i))));
$('layer').value=String(layer);
setScopeOptions();
$('source-files').replaceChildren(...data.sources.map(item=>new Option(item.path,item.path)));
if (model.legend) {
  const legend=$('legend');
  [...legend.children].slice(5).forEach(child=>child.remove());
  legend.firstElementChild.textContent=model.title+' · 源码架构';
  if (model.residualLegend) legend.children[4].textContent=model.residualLegend;
  for (const line of model.legend) {
    const p=document.createElement('p');
    p.textContent=line;
    legend.append(p);
  }
  const link=document.createElement('a');
  link.href=model.validationHref;
  link.target='_blank';
  link.rel='noopener';
  link.textContent='解析与验证记录 ↗';
  legend.append(link);
}
function transform(){$('zoom-status').textContent=Math.round(state.zoom*100)+'%';canvas.style.transform=`translate(${state.x}px,${state.y}px) scale(${state.zoom})`;}
function box(id){const n=graph.nodes.find(n=>n.id===id);if(n)return {x:n.x-n.width/2,y:n.y-n.height/2,width:n.width,height:n.height};return graph.clusters.find(c=>c.id===id);}
function fit(id, contain = false) {
  if (model.fitLayerHeight && id === selectedLayerId() && state.level === 'l0') contain = true;
  let bounds = id ? box(id) : {x: 0, y: 0, width: graph.width, height: graph.height};
  if (!bounds) return;
  if (id === selectedLayerId()) {
    const context = graph.nodes.filter(node => node.id.startsWith('view/reference/'));
    const left = Math.min(bounds.x, ...context.map(node => node.x - node.width / 2));
    const right = Math.max(bounds.x + bounds.width, ...context.map(node => node.x + node.width / 2));
    bounds = {...bounds, x: left, width: right - left};
  }
  const {width, height} = viewport.getBoundingClientRect();
  const style = getComputedStyle(viewport);
  const top = parseFloat(style.getPropertyValue('--v41-safe-top'));
  const bottom = parseFloat(style.getPropertyValue('--v41-safe-bottom'));
  const gutter = 2 * parseFloat(style.getPropertyValue('--v41-inset'));
  const safeHeight = Math.max(1, height - top - bottom);
  state.zoom = Math.min(.85, Math.max(1, width - gutter) / bounds.width,
    id && !contain ? Infinity : safeHeight / bounds.height);
  state.x = (width - bounds.width * state.zoom) / 2 - bounds.x * state.zoom;
  state.y = top + (id && !contain ? 0 : (safeHeight - bounds.height * state.zoom) / 2) - bounds.y * state.zoom;
  transform();
}
function sync(){document.querySelectorAll('[data-info-layer]').forEach(b=>{const on=state.infoLayers.includes(b.dataset.infoLayer);b.checked=on;b.setAttribute('aria-checked',String(on));b.classList.toggle('is-on',on);});document.documentElement.dataset.theme=state.theme;const nextThemeLabel=state.theme==='dark'?'切换浅色模式':'切换深色模式';$('theme').dataset.controlTip=nextThemeLabel;$('theme').setAttribute('aria-label',nextThemeLabel);document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.level===state.level)));const p=new URLSearchParams({level:state.level,layer:String(state.layer),theme:state.theme,infoLayers:state.infoLayers.join(',')});if (model.id !== 'v41') p.set('model',model.id);if(model.fitOnOpen==='overview'&&state.level==='l0'&&state.open.has(model.backbone))p.set('view','layer');try { history.replaceState(null,'','?'+p); } catch (error) { if (location.protocol !== 'file:' || error.name !== 'SecurityError') throw error; }$('summary').textContent=model.summary(data,state.layer);}
function render(){
 graph=projection.project(data,state,model);canvas.style.width=graph.width+'px';canvas.style.height=graph.height+'px';
 if (state.selected && !box(state.selected)) {
   state.selected=null;
   $('inspector').hidden=true;
 }
 if (!state.selected) $('selection').textContent=selectionPrompt;
 PtoModelGraphvizPattern.render(canvas,graph,{width:graph.width,height:graph.height,ariaLabel:model.title+' 全模型架构',autoFit:false,initialTransform:{tx:0,ty:0,zoom:1},reportOverlays:false,metricOverlays:false,performanceHeatmap:{enabled:false},colormap:PtoModelGraphvizPattern.modelArchitectureColormap(graph,{theme:state.theme}),interaction:{panZoom:false,selectable:true,selectableClusters:true},selectable:true,selectableClusters:true,activeNodeId:state.selected,edgeRouting:'orthogonal',edgeCornerRadius:12,edgeMarkerSize:6,onToggle({nodeId}){const before=box(nodeId);if(state.open.has(nodeId))state.open.delete(nodeId);else state.open.add(nodeId);render();const after=box(nodeId);if(before&&after){state.x+=(before.x+before.width/2-after.x-after.width/2)*state.zoom;state.y+=(before.y-after.y)*state.zoom;transform();}},onSelect(s){if(!s.nodeId||!['graph','cluster','keyboard'].includes(s.source))return;state.selected=s.nodeId;inspect(s.nodeId);}});
 PtoV41Decorate(canvas,graph);
 PtoV41InformationLayers.decorate(canvas,graph,data,state.infoLayers);
 const svg=canvas.querySelector('svg');for(const e of graph.edges.filter(e=>e.residualLabel)){const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('class','v4-report-residual-label');t.setAttribute('transform',`translate(${e.residualLabel.x} ${e.residualLabel.y}) rotate(-90)`);t.setAttribute('text-anchor','middle');t.setAttribute('pointer-events','none');t.textContent=e.residualLabel.text;svg.append(t);}
 transform();sync();$('loading').hidden=true;
}
function showSource(path, from = 1, to = 1) {
  const code = $('source-code');
  $('source-files').value = path;
  $('source-location').textContent = `${path} · ${from}–${to}`;
  try {
    if (!Object.hasOwn(sources,path)) throw new Error(path);
    code.innerHTML = sources[path].split('\n').map((line, i) =>
      `<span class="${i + 1 >= from && i + 1 <= to ? 'source-active' : ''}" data-line="${i + 1}">${String(i + 1).padStart(4, ' ')}  ${escape(line)}</span>`
    ).join('');
    const first = code.querySelector(`[data-line="${from}"]`);
    if (first) code.scrollTop = first.offsetTop - code.offsetTop - 24;
  } catch (error) {
    code.textContent = `源码载入失败：${path}`;
    console.error(error);
  }
}
function inspect(id){const n=map.get(id)||graph.nodes.find(n=>n.id===id)||graph.clusters.find(n=>n.id===id);if(!n)return;$('selection').textContent=n.label+' · '+(n.sourceRefs?.[0]?.symbol||id);setLegend(false);$('inspector').hidden=false;$('inspector-title').textContent=n.displayLabel||n.label;const links=data.edges.filter(e=>e.source===id||e.target===id);$('details').innerHTML=`<p>${escape(n.kind)} · ${escape(n.id)}</p><dl>${Object.entries(n.attrs||{}).map(([k,v])=>`<dt>${escape(k)}</dt><dd>${escape(typeof v==='object'?JSON.stringify(v):v)}</dd>`).join('')}</dl>${n.sourceRefs.map((r,i)=>`<button class="btn btn-ghost btn-sm" data-ref="${i}">${escape(r.symbol)} · ${r.line_start}–${r.line_end} ↗</button>`).join('')}<details><summary>输入 / 输出张量（${links.length}）</summary>${links.map(e=>`<p>${e.source===id?'→':'←'} ${escape(e.tensor.name)} · ${escape(e.tensor.shape)}<br>${escape(e.semanticEdgeType)} · ${escape((map.get(e.source===id?e.target:e.source)||{}).label||'')}</p>`).join('')}</details>`;$('details').insertAdjacentHTML('afterbegin',PtoV41InformationLayers.details(n,data,state.infoLayers));$('details').querySelectorAll('[data-ref]').forEach(b=>b.onclick=()=>{const r=n.sourceRefs[Number(b.dataset.ref)];showSource(r.path.replace(/^sources\//,''),r.line_start,r.line_end);});$('details').querySelectorAll('[data-evidence-path]').forEach(b=>b.onclick=()=>showSource(b.dataset.evidencePath.replace(/^sources\//,''),Number(b.dataset.evidenceFrom),Number(b.dataset.evidenceTo)));const r=n.sourceRefs[0];if(r)showSource(r.path.replace(/^sources\//,''),r.line_start,r.line_end);}
const analysisLink=$('view-analysis');
if (!model.analysisHref) analysisLink.hidden=true;
else analysisLink.addEventListener('click',()=>{
  const target=new URL(model.analysisHref,location.href);
  target.searchParams.set('returnTo',location.href);
  analysisLink.href=target.href;
});
$('info-layers').addEventListener('change',event=>{const button=event.target.closest('[data-info-layer]');if(!button||button.disabled)return;state.infoLayers=PtoV41InformationLayers.normalize(button.checked?[...state.infoLayers,button.dataset.infoLayer]:state.infoLayers.filter(key=>key!==button.dataset.infoLayer));const inspectorOpen=!$('inspector').hidden;render();if(state.selected&&inspectorOpen)inspect(state.selected);});
$('source-files').onchange=e=>showSource(e.target.value);$('close-source').onclick=()=>$('inspector').hidden=true;$('source').onclick=()=>{
  $('source').closest('details').open=false;
  inspect(state.selected||selectedLayerId());
};
function setLegend(open) {
  $('legend').hidden = !open;
  $('info').setAttribute('aria-expanded', String(open));
}
$('info').onclick = () => {
  const open = $('legend').hidden;
  if (open) $('inspector').hidden = true;
  setLegend(open);
};
document.addEventListener('pointerdown', event => {
  for (const menu of document.querySelectorAll('.v41-toolbar-menu[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});

function zoomAtCenter(factor){const r=viewport.getBoundingClientRect(),x=r.width/2,y=r.height/2,z=Math.max(.035,Math.min(2,state.zoom*factor));state.x=x-(x-state.x)*z/state.zoom;state.y=y-(y-state.y)*z/state.zoom;state.zoom=z;transform();}
$('zoom-out').onclick=()=>zoomAtCenter(1/1.2);$('zoom-in').onclick=()=>zoomAtCenter(1.2);
$('theme').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';render();};$('fit').onclick=()=>fit();$('focus').onclick=()=>jump($('scope').value);
function jump(scope){
  const entry=currentScopes().find(item=>item.id===scope);
  if (entry?.layer) {
    state.layer=entry.layer(state.layer);
    $('layer').value=String(state.layer);
    state.level='l1';
    state.open=initialOpen(state.layer);
    setScopeOptions();
    $('scope').value=entry.id;
  }
  const id=entry?entry.node(state.layer):selectedLayerId();
  if (entry) for (const target of [id, ...(entry.open || [])]) {
    for (let part=target;part;part=parents.get(part)) state.open.add(part);
  }
  else if (!box(id)) {
    state.level='l1';
    state.open=initialOpen(state.layer);
  }
  const inspectorOpen = !$('inspector').hidden;
  if (entry?.tokenStep !== undefined) {
    const step = entry.tokenStep;
    const current = state.selected;
    const attrs = map.get(current)?.attrs;
    if (attrs?.state_key && attrs.token_step !== step) {
      // Traverse the canonical carry relation before matching the same phase in the destination token.
      const carry = data.edges.find(edge => edge.temporalCarry &&
        ((edge.source === current && map.get(edge.target)?.attrs?.token_step === step) ||
         (edge.target === current && map.get(edge.source)?.attrs?.token_step === step)));
      if (carry) {
        state.selected = carry.source === current ? carry.target : carry.source;
      } else {
        const pending = [...(map.get(id)?.children || [])];
        let peer;
        while (pending.length && !peer) {
          const node = pending.shift();
          if (node.attrs?.token_step === step && node.attrs.state_key === attrs.state_key &&
              node.attrs.state_phase === attrs.state_phase) peer = node;
          else pending.push(...node.children);
        }
        state.selected = peer?.id || id;
      }
    } else if (attrs?.token_step !== step) {
      state.selected = id;
    }
  }
  render();
  if (entry?.tokenStep !== undefined && state.selected) {
    if (inspectorOpen) inspect(state.selected);
    else $('selection').textContent = map.get(state.selected)?.label || selectionPrompt;
  }
  fit(id,entry?.fitHeight);
}
$('scope').onchange=()=>jump($('scope').value);
$('layer').onchange=()=>{
  state.layer=Number($('layer').value);
  state.open=initialOpen(state.layer);
  state.selected=null;
  $('inspector').hidden=true;
  setScopeOptions();
  render();
  fit(selectedLayerId());
};
document.querySelectorAll('[data-level]').forEach(button=>button.onclick=()=>{
  state.level=button.dataset.level;
  $('scope').value='layer';
  const others=state.level==='l0'?[]:[...state.open].filter(id=>!id.startsWith(selectedLayerId()));
  state.open=initialOpen(state.layer);
  others.forEach(id=>state.open.add(id));
  const overview=state.level==='l0'&&model.fitOnOpen==='overview';
  if (overview) state.open.delete(model.backbone);
  render();
  fit(overview?undefined:selectedLayerId());
});
viewport.addEventListener('pointerdown',e=>{suppress=false;if(e.button!==0||e.target.closest('.pto-model-graphviz-node,.pto-model-graphviz-toggle-control'))return;drag={x:e.clientX,y:e.clientY,px:state.x,py:state.y,id:e.pointerId};viewport.setPointerCapture(e.pointerId);});
viewport.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)suppress=true;if(suppress){state.x=drag.px+dx;state.y=drag.py+dy;viewport.classList.add('is-dragging');transform();}});
function end(){drag=null;viewport.classList.remove('is-dragging');}viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);viewport.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
viewport.addEventListener('wheel',e=>{e.preventDefault();const r=viewport.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;const z=Math.max(.035,Math.min(2,state.zoom*Math.exp(-e.deltaY*.0015)));state.x=x-(x-state.x)*z/state.zoom;state.y=y-(y-state.y)*z/state.zoom;state.zoom=z;transform();},{passive:false});viewport.addEventListener('dblclick',e=>{if(!e.target.closest('.pto-model-graphviz-node,.pto-model-graphviz-toggle-control'))fit();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('inspector').hidden=true;setLegend(false);}});
const tooltip = $('architecture-control-tooltip');
const controlSelector = 'button, select, summary, a[href], input[type="checkbox"], .pto-model-graphviz-toggle-control';
let tooltipTarget;
function hideControlTip() {
  if (tooltipTarget) tooltipTarget.removeAttribute('aria-describedby');
  tooltipTarget=undefined;
  tooltip.hidden=true;
}
function showControlTip(event) {
  const target=event.target.closest(controlSelector);
  if (!target || !target.closest('.v41-workspace') || target===tooltipTarget) return;
  const text=target.dataset.controlTip || target.getAttribute('aria-label') || target.textContent.trim();
  if (!text) return;
  hideControlTip();
  tooltipTarget=target;
  target.setAttribute('aria-describedby',tooltip.id);
  tooltip.textContent=text;
  tooltip.hidden=false;
  const {left,top,bottom}=target.getBoundingClientRect();
  const margin=6;
  tooltip.style.left=Math.max(margin,Math.min(left,innerWidth-tooltip.offsetWidth-margin))+'px';
  tooltip.style.top=(bottom+tooltip.offsetHeight+margin*2>innerHeight?top-tooltip.offsetHeight-margin:bottom+margin)+'px';
}
function leaveControlTip(event) {
  if (tooltipTarget?.contains(event.target) && !tooltipTarget.contains(event.relatedTarget)) hideControlTip();
}
document.addEventListener('pointerover',showControlTip);
document.addEventListener('focusin',showControlTip);
document.addEventListener('pointerout',leaveControlTip);
document.addEventListener('focusout',leaveControlTip);
document.addEventListener('pointerdown',hideControlTip);
document.addEventListener('keydown',event=>{if (event.key==='Escape') hideControlTip();});

render();
fit(isOverview?undefined:selectedLayerId());
window.ModelArchitecturePreview={modelId:model.id,getState:()=>({...state,open:[...state.open]}),getGraph:()=>graph,canonical:data};
if (model.id==='v41') window.V41Preview=window.ModelArchitecturePreview;
})().catch(error=>{document.getElementById('loading').textContent='架构载入失败：'+error.message;console.error(error);});
