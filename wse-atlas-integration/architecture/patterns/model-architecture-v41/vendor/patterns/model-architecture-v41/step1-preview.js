(async function(){
'use strict';
const $=id=>document.getElementById(id),root=$('graph'),viewport=$('viewport'),canvas=$('canvas');
const params = new URLSearchParams(location.search);
const modelKey = params.get('model');
const model = PtoArchitectureModels[Object.hasOwn(PtoArchitectureModels,modelKey)?modelKey:'v41'];
const guideEnabled = model.id === 'v41' && (params.get('guide') === 'architecture' || !location.search);
const embedded = guideEnabled && params.get('embed')==='wse' && window.parent!==window && window.frameElement;
let host, fitZoom=1, fitX=0, fitY=0;
const flashGuide = model.id === 'v4flash';
if (guideEnabled || flashGuide) {
  if (guideEnabled) root.classList.add('v41-guide-graph');
  const assets = flashGuide ? [
    'training-graph/expert-glyph.js?v=flash-experts',
    '../reports/llm-compute/diagram-legend-library/inference-value-glyph.css',
    '../reports/llm-compute/diagram-legend-library/inference-value-glyph.js',
    'deepseek-v41-walkthrough/op-styles.js',
    'model-architecture-v41/vendor/patterns/model-architecture-v41/flash-sources.js',
    'training-graph/playback-track.js', 'training-graph/model-switcher.css?v=model-links', 'training-graph/model-switcher.js?v=model-links-2',
    'deepseek-v41-walkthrough/guide.css', 'deepseek-v41-walkthrough/guide.js?v=visual-input'
  ] : ['../reports/llm-compute/diagram-legend-library/inference-value-glyph.css', '../reports/llm-compute/diagram-legend-library/inference-value-glyph.js', 'training-graph/playback-track.js', 'training-graph/model-switcher.css?v=model-links', 'training-graph/model-switcher.js?v=model-links-2', 'deepseek-v41-walkthrough/guide.css',
    'training-graph/graph-layout.js', 'training-graph/graph-renderer.js', 'training-graph/expert-glyph.js',
    'npu-memory-atlas/variants/index_comm/approved-glyphs.js',
    'npu-memory-atlas/variants/index_training/expert-layout.js',
    'model-architecture-v4/vendor/patterns/model-architecture-training-sidecar/pattern.dv4.js',
    'deepseek-v41-walkthrough/atlas-moe-source.js', 'deepseek-v41-walkthrough/atlas-moe.js',
    'deepseek-v41-walkthrough/cache-scenes.css','deepseek-v41-walkthrough/cache-scenes.js','model-architecture-v41/vendor/patterns/model-architecture-v41/step-cache-controls.js',
    'deepseek-v41-walkthrough/architecture-details.js', 'deepseek-v41-walkthrough/op-styles.js', 'deepseek-v41-walkthrough/progression.js?v=flow12', 'deepseek-v41-walkthrough/scene-renderer.js', 'deepseek-v41-walkthrough/stages.js?v=visual-input', 'deepseek-v41-walkthrough/guide.js?v=advance-on-play'];
  for (const path of assets) await new Promise((resolve,reject) => {
    const css = path.split('?')[0].endsWith('.css');
    const tag = document.createElement(css ? 'link' : 'script');
    if (css) { tag.rel='stylesheet'; tag.href='../../../../'+path; }
    else tag.src='../../../../'+path;
    tag.onload=resolve;
    tag.onerror=()=>reject(new Error('缺少讲解资源 '+path));
    document.head.append(tag);
  });
}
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
const state={layer,level,open:projection.defaults(data,layer,level,model),theme:params.get('theme')==='light'?'light':'dark',zoom:1,x:0,y:0,selected:null,infoLayers:PtoV41InformationLayers.normalize((params.get('infoLayers')??params.get('infoLayer')??(guideEnabled?'':'shape,precision,storage,control,count,sync')).split(','))};
if (isOverview) state.open.delete(model.backbone);
let atlasLayer=Number(params.get('atlasLayer') ?? 24);
if (!layers.includes(atlasLayer)) atlasLayer=24;
let draftTour;
let flashFocus;
let residualSide=params.get('sub')==='ffn'?'ffn':'attention';
let graph,drag=null,suppress=false,guide,guideView,cacheControls;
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
function zoomLimit(){
  return embedded ? fitZoom*32 : graph.inset?Math.max(5,(graph.inset.limit||0)*3):2;
}
function transform(){const k=state.zoom/fitZoom;host?.scale(k,state.x-k*fitX,state.y-k*fitY);$('zoom-status').textContent=Math.round(state.zoom*100)+'%';canvas.style.transform=`translate(${state.x}px,${state.y}px) scale(${state.zoom})`;}
function box(id){const n=graph.nodes.find(n=>n.id===id);if(n)return {x:n.x-n.width/2,y:n.y-n.height/2,width:n.width,height:n.height};return graph.clusters.find(c=>c.id===id);}
function fit(id, contain = false, region) {
  if (model.fitLayerHeight && id === selectedLayerId() && state.level === 'l0') contain = true;
  let bounds = region || (Array.isArray(id) ? boundsFor(id) : id ? box(id) : {x: 0, y: 0, width: graph.width, height: graph.height});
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
  const aside = guideView || flashGuide ? parseFloat(style.getPropertyValue('--guide-aside')) || 0 : 0;
  const safeHeight = Math.max(1, height - top - bottom);
  state.zoom = Math.min(region ? (graph.inset?.limit || 2.25) : .85, Math.max(1, width - gutter - aside) / bounds.width,
    id && !contain ? Infinity : safeHeight / bounds.height);
  fitZoom=state.zoom;
  state.x = (width + aside - bounds.width * state.zoom) / 2 - bounds.x * state.zoom;
  state.y = top + (id && !contain ? 0 : (safeHeight - bounds.height * state.zoom) / 2) - bounds.y * state.zoom;
  const layout=host?.fitScene(width,height,aside);
  if(layout){
    fitZoom=state.zoom=layout.zoom;
    state.x=layout.x;
    state.y=layout.y;
  }
  fitX=state.x; fitY=state.y;
  transform();
}
function boundsFor(ids) {
  const boxes = ids.map(box).filter(Boolean);
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map(b => b.x));
  const top = Math.min(...boxes.map(b => b.y));
  const right = Math.max(...boxes.map(b => b.x + b.width));
  const bottom = Math.max(...boxes.map(b => b.y + b.height));
  return {x:left-48, y:top-36, width:right-left+96, height:bottom-top+72};
}
function sync(){document.querySelectorAll('[data-info-layer]').forEach(b=>{const on=state.infoLayers.includes(b.dataset.infoLayer);b.checked=on;b.setAttribute('aria-checked',String(on));b.classList.toggle('is-on',on);});document.documentElement.dataset.theme=state.theme;const nextThemeLabel=state.theme==='dark'?'切换浅色模式':'切换深色模式';$('theme').dataset.controlTip=nextThemeLabel;$('theme').setAttribute('aria-label',nextThemeLabel);document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.level===state.level)));const p=new URLSearchParams({level:state.level,layer:String(state.layer),theme:state.theme,infoLayers:state.infoLayers.join(',')});if (model.id !== 'v41') p.set('model',model.id);if(model.fitOnOpen==='overview'&&state.level==='l0'&&state.open.has(model.backbone))p.set('view','layer');if(embedded)p.set('embed','wse');try { history.replaceState(null,'','?'+p); } catch (error) { if (location.protocol !== 'file:' || error.name !== 'SecurityError') throw error; }$('summary').textContent=model.summary(data,state.layer);}
function render(transition = false){
 const block=guideView?.step===1 && !guideView.overview;
 const branch=guideView?.step>=2 && !guideView.overview;
 if (block || branch) root.dataset.blockView=branch?'branch':guideView.blockMode;
 else delete root.dataset.blockView;
 graph=!guideView ? projection.project(data,state,model)
   : embedded ? DeepSeekProgression.build(data,{map,parents,singleLayer:true},{...guideView,localOpen:host?.localOpen(guideView.step)})
   : guideView.figure3 ? figureGraph(map)
   : block ? expandLayer(map,blockGraph(data,{map,parents},guideView),guideView)
   : branch ? Continuation.build(data,{map,parents,embedded},guideView)
   : DeepSeekProgression.build(data,{map,parents},guideView);
 canvas.style.width=graph.width+'px';canvas.style.height=graph.height+'px';
 if (state.selected && !box(state.selected)) {
   state.selected=null;
   $('inspector').hidden=true;
 }
 if (!state.selected) $('selection').textContent=selectionPrompt;
 if (guideView) {
   DeepSeekSceneRenderer.draw(canvas,graph,guideView,state,data,id=>{
     const lens=graph.inset?.actions?.get(id);
     if(lens){guide.stop();return cacheControls.openLens(lens);}
     const target=graph.destinations?.get(id);
     if(target) {
       if(target[2]) residualSide=target[2];
       return guide.openChoice(target[0],target[1]);
     }
     state.selected=id; render(); inspect(id);
   },transition,(svg,scene)=>{
     FlashCacheScenes.decorate(svg,scene);
     FlashArchitectureDetails.decorate(svg,scene,atlasLayer);
     FlashOpStyles.apply(svg);
     if (block && !embedded) {
       for(const frame of scene.inset.frames){
         const title=svg.querySelector('[data-cluster-id="'+frame.id+'"] .pto-model-graphviz-cluster-label');
         if(!title)continue;
         const right=guideView.blockMode==='weights';
         title.setAttribute('x',right?frame.x+frame.width-20:frame.x+48);
         title.setAttribute('text-anchor',right?'end':'start');
       }
     }
     if (guideView.figure3 || block || branch) {
       svg.querySelectorAll('.pto-model-graphviz-cluster > rect:first-child')
         .forEach(surface=>surface.style.filter='none');
     }
   });
   if (graph.inset) placeLayer(canvas.querySelector('svg'),graph);
   cacheControls.afterDraw(guideView);
   host?.draw(guideView,atlasLayer);
 } else {
 PtoModelGraphvizPattern.render(canvas,graph,{width:graph.width,height:graph.height,ariaLabel:model.title+' 全模型架构',autoFit:false,initialTransform:{tx:0,ty:0,zoom:1},reportOverlays:false,metricOverlays:false,performanceHeatmap:{enabled:false},colormap:PtoModelGraphvizPattern.modelArchitectureColormap(graph,{theme:state.theme}),interaction:{panZoom:false,selectable:true,selectableClusters:true},selectable:true,selectableClusters:true,activeNodeId:state.selected,edgeRouting:'orthogonal',edgeCornerRadius:12,edgeMarkerSize:6,onToggle({nodeId}){const before=box(nodeId);if(state.open.has(nodeId))state.open.delete(nodeId);else state.open.add(nodeId);render();const after=box(nodeId);if(before&&after){state.x+=(before.x+before.width/2-after.x-after.width/2)*state.zoom;state.y+=(before.y-after.y)*state.zoom;transform();}},onSelect(s){if(!s.nodeId||!['graph','cluster','keyboard'].includes(s.source))return;state.selected=s.nodeId;inspect(s.nodeId);}});
 PtoV41Decorate(canvas,graph);
 if (flashGuide) FlashOpStyles.apply(canvas);
 PtoV41InformationLayers.decorate(canvas,graph,data,state.infoLayers);
 const svg=canvas.querySelector('svg');for(const e of graph.edges.filter(e=>e.residualLabel)){const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('class','v4-report-residual-label');t.setAttribute('transform',`translate(${e.residualLabel.x} ${e.residualLabel.y}) rotate(-90)`);t.setAttribute('text-anchor','middle');t.setAttribute('pointer-events','none');t.textContent=e.residualLabel.text;svg.append(t);}
 }
 transform();sync();$('loading').hidden=true;
 if (guide) {
   const locationParams = new URLSearchParams(location.search);
   locationParams.set('guide','architecture');
   locationParams.set('step',String(guide.state.step+1));
   locationParams.set('choice',String(guide.state.choice));
   locationParams.set('phase',guide.state.mode);
   if(guideView?.step===1 && guideView.blockMode==='detail')locationParams.set('sub',residualSide);
   if(guideView?.overview)locationParams.set('atlasLayer',atlasLayer);
   if(guideView?.lens && FlashCacheScenes.available(guideView).length){
     locationParams.set('part',guideView.lens);
     if(guideView.lensOption)locationParams.set('variant',guideView.lensOption);
   }
   for(const [key,value] of [['attnLayer',guideView?.attentionLayer],['kvLayer',guideView?.cacheLayer]]) {
     if(value !== undefined && value !== 24) locationParams.set(key,String(value));
   }
   try { history.replaceState(null,'','?'+locationParams); }
   catch (error) { if (location.protocol !== 'file:' || error.name !== 'SecurityError') throw error; }
 }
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
function showInspector(id){const n=map.get(id)||graph.nodes.find(n=>n.id===id)||graph.clusters.find(n=>n.id===id);if(!n)return;$('selection').textContent=n.label+' · '+(n.sourceRefs?.[0]?.symbol||id);setLegend(false);$('inspector').hidden=false;$('inspector-title').textContent=n.displayLabel||n.label;const links=data.edges.filter(e=>e.source===id||e.target===id);$('details').innerHTML=`<p>${escape(n.kind)} · ${escape(n.id)}</p><dl>${Object.entries(n.attrs||{}).map(([k,v])=>`<dt>${escape(k)}</dt><dd>${escape(typeof v==='object'?JSON.stringify(v):v)}</dd>`).join('')}</dl>${n.sourceRefs.map((r,i)=>`<button class="btn btn-ghost btn-sm" data-ref="${i}">${escape(r.symbol)} · ${r.line_start}–${r.line_end} ↗</button>`).join('')}<details><summary>输入 / 输出张量（${links.length}）</summary>${links.map(e=>`<p>${e.source===id?'→':'←'} ${escape(e.tensor.name)} · ${escape(e.tensor.shape)}<br>${escape(e.semanticEdgeType)} · ${escape((map.get(e.source===id?e.target:e.source)||{}).label||'')}</p>`).join('')}</details>`;$('details').insertAdjacentHTML('afterbegin',PtoV41InformationLayers.details(n,data,state.infoLayers));$('details').querySelectorAll('[data-ref]').forEach(b=>b.onclick=()=>{const r=n.sourceRefs[Number(b.dataset.ref)];showSource(r.path.replace(/^sources\//,''),r.line_start,r.line_end);});$('details').querySelectorAll('[data-evidence-path]').forEach(b=>b.onclick=()=>showSource(b.dataset.evidencePath.replace(/^sources\//,''),Number(b.dataset.evidenceFrom),Number(b.dataset.evidenceTo)));const r=n.sourceRefs[0];if(r)showSource(r.path.replace(/^sources\//,''),r.line_start,r.line_end);}
function inspect(id) {
  guide?.stop();
  showInspector(id);
  if(guideView?.step===3 && !guideView.overview && /\/attn\/(shared_kv|cache)$/.test(id)){
    const open=document.createElement('button');
    open.className='deepseek-guide-pill';open.textContent='前缀复用';open.dataset.controlTip='跟随此缓存查看存储与跨请求复用';
    open.onclick=()=>cacheControls.openPrefix();$('details').prepend(open);
  }
  if(guideView && id.endsWith('/mixes') && graph.nodes.some(n=>n.id===id)) {
    const attention=id.endsWith('/attention/mixes');
    const next=attention?'L24 FFN':'L25 Attention';
    $('inspector-title').textContent='HC Mixes / Sinkhorn';
    const info=document.createElement('p');
    info.textContent='当前子层的 HC Post 用 post（4 个权重）分配子层输出，用 comb（4×4 矩阵）混合原有四路残差。Sinkhorn 对 comb 做行、列归一化。另有 4 个 pre 权重传给 '+next+' 的 HC Pre，将四路读成一路。';
    $('details').prepend(info);
  }
  if (!guideView?.trace) return;
      const reference = graph.edges.find(edge=>edge.target===id && edge.crossLayer && edge.semanticEdgeType==='state');
      if (reference) {
        const source = document.createElement('button');
        source.className='btn btn-ghost btn-sm';
        source.type='button';
        const prior = graph.nodes.find(node=>node.id===reference.source);
        source.textContent=(prior.displayLabel || '来自 L'+prior.canonical.split('/')[2]+' · '+prior.label)+' ↗';
        source.onclick=()=>{ state.selected=prior.id; render(); inspect(prior.id); };
        $('details').prepend(source);
      }
}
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

function zoomAtCenter(factor){const r=viewport.getBoundingClientRect(),x=r.width/2,y=r.height/2,z=Math.max(.035,Math.min(zoomLimit(),state.zoom*factor));state.x=x-(x-state.x)*z/state.zoom;state.y=y-(y-state.y)*z/state.zoom;state.zoom=z;transform();}
$('zoom-out').onclick=()=>zoomAtCenter(1/1.2);$('zoom-in').onclick=()=>zoomAtCenter(1.2);
$('theme').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';render();};$('fit').onclick=()=>fitGuideView();$('focus').onclick=()=>jump($('scope').value);
function fitGuideView() {
  if(embedded && canvas.querySelector('.model-stack'))return fit(null,true,{x:0,y:0,width:graph.width,height:graph.height});
  if(graph.inset)return fit(null,true,graph.inset.camera);
  if (flashGuide) { fit(flashFocus, true); return; }
  if (guideView && graph.metadata.focus) { fit(graph.metadata.focus,true); return; }
  if (!guideView?.focus) { fit(); return; }
  const related = new Set(guideView.highlight);
  const refs = guideView.trace ? graph.edges.filter(edge => edge.source.startsWith('view/reference/') && related.has(edge.target)).map(edge => edge.source) : [];
  fit([...guideView.focus, ...refs], true);
}
function leaveGuideOverview() {
  if (!guide) return;
  guide.stop();
  state.guideOverview = false;
  guideView = undefined;
}
function jump(scope){
  if (state.guideOverview) {
    leaveGuideOverview();
    state.open=initialOpen(state.layer);
  }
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
  if (flashGuide) {
    state.layer = Number($('layer').value);
    guide.stop();
    guide.update();
    return;
  }
  leaveGuideOverview();
  state.layer=Number($('layer').value);
  state.open=initialOpen(state.layer);
  state.selected=null;
  $('inspector').hidden=true;
  setScopeOptions();
  render();
  fit(selectedLayerId());
};
document.querySelectorAll('[data-level]').forEach(button=>button.onclick=()=>{
  leaveGuideOverview();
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
viewport.addEventListener('pointerdown',e=>{suppress=false;if(e.button!==0||(!embedded&&e.target.closest('.pto-model-graphviz-node,.pto-model-graphviz-toggle-control')))return;drag={x:e.clientX,y:e.clientY,px:state.x,py:state.y,id:e.pointerId};if(!embedded)viewport.setPointerCapture(e.pointerId);});
viewport.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)suppress=true;if(suppress){if(embedded&&!viewport.hasPointerCapture(e.pointerId))viewport.setPointerCapture(e.pointerId);state.x=drag.px+dx;state.y=drag.py+dy;viewport.classList.add('is-dragging');transform();}});
function end(){drag=null;viewport.classList.remove('is-dragging');}viewport.addEventListener('pointerup',end);viewport.addEventListener('pointercancel',end);viewport.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
viewport.addEventListener('wheel',e=>{e.preventDefault();const r=viewport.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;const z=Math.max(.035,Math.min(zoomLimit(),state.zoom*Math.exp(-e.deltaY*.0015)));state.x=x-(x-state.x)*z/state.zoom;state.y=y-(y-state.y)*z/state.zoom;state.zoom=z;transform();},{passive:false});viewport.addEventListener('dblclick',e=>{if(!e.target.closest('.pto-model-graphviz-node,.pto-model-graphviz-toggle-control'))fit();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('inspector').hidden=true;setLegend(false);}});
const tooltip = $('architecture-control-tooltip');
const controlSelector = '[data-control-tip],button, select, summary, a[href], input[type="checkbox"], .pto-model-graphviz-toggle-control';
let tooltipTarget;
function hideControlTip() {
  if (tooltipTarget) tooltipTarget.removeAttribute('aria-describedby');
  tooltipTarget=undefined;
  tooltip.hidden=true;
}
function showControlTip(event) {
  const target=event.composedPath().find(el=>el.matches?.(controlSelector));
  if (!target || !event.composedPath().some(el=>el.classList?.contains('v41-workspace')) || target===tooltipTarget) return;
  if(guideView && target.closest('.deepseek-guide-choices,.paper-trigger,[data-layer-back],.guide-picker summary'))return hideControlTip();
  if(embedded && target.hasAttribute('data-stage'))return hideControlTip();
  const text=target.dataset.controlTip || target.dataset.tip || target.getAttribute('aria-label') || target.textContent.trim();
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
  if (tooltipTarget && event.composedPath().includes(tooltipTarget) && !tooltipTarget.contains(event.relatedTarget)) hideControlTip();
}
document.addEventListener('pointerover',showControlTip);
document.addEventListener('focusin',showControlTip);
document.addEventListener('pointerout',leaveControlTip);
document.addEventListener('focusout',leaveControlTip);
document.addEventListener('pointerdown',hideControlTip);
document.addEventListener('keydown',event=>{if (event.key==='Escape') hideControlTip();});

if (flashGuide) {
  const workspace = document.querySelector('.v41-workspace');
  workspace.classList.add('flash-native-guide');
  ArchitectureModelSwitcher.mount(workspace.querySelector('h1'), 'v4flash');
  const choice = (label, focus, note) => ({label, view: mode => ({
    layer:state.layer, focus, note:typeof note === 'function' ? note(mode) : note
  })});
  const overview = choice('整网', 'model', 'Token Embedding 展开为四路残差。43 层主干之后，HC Head 合流，再经归一化与词表投影得到 logits。');
  const stages = [
    {title:'模型主干', choices:[choice('当前层', 'layer', '每层依次执行 Attention 和 MoE。前后层按范围折叠。'), overview]},
    {title:'多流残差', choices:[choice('Attention','attention','HC Pre 将四路残差混成一路。HC Post 使用 post 和 comb 将子层输出与旁路合回四路。'),choice('FFN','ffn','V4 Flash 的 FFN 自己计算 pre、post 和 comb。pre 用于本次 FFN 读入，post 和 comb 用于本次写回。')]},
    {title:'注意力', phase:true, choices:[choice('Attention','attention/attn',mode => {
      const kind = data.metadata.layerKinds[state.layer];
      const branch = {SWA:'使用最近 128 个位置。', CSA:'按 4 个位置压缩 KV，Indexer 选择压缩块。', HCA:'按 128 个位置压缩 KV，按位置生成压缩块索引。'}[kind];
      return 'L' + state.layer + ' · ' + kind + '。' + branch + (mode==='decode'?' 单 token 写入环形窗口，再读取缓存。':' 首块 Prefill 使用当前块 KV，同时写入窗口。');
    })]},
    {title:'专家计算', choices:[choice('MoE','ffn/moe','每个 token 选中 256 位路由专家中的 6 位，再加上共享专家的输出。前三层按 token ID 路由。')]}
  ];
  guide = DeepSeekArchitectureGuide.mount(workspace,params,{
    apply(view) {
      if(embedded && host){
        const layer=host.selectedLayer();
        view={...view,layer,attentionLayer:layer,cacheLayer:layer,figure3:false,overview:false,open:[],highlight:[]};
      }
      state.phase = view.mode;
      const id = model.layerId(state.layer);
      state.open = initialOpen(state.layer);
      state.selected = null;
      $('inspector').hidden = true;
      flashFocus = view.focus === 'layer' ? id : id + '/' + view.focus;
      if (view.focus === 'model') {
        state.open.delete(model.backbone);
        flashFocus = undefined;
      } else state.open.add(flashFocus);
      render();
      fitGuideView();
    }
  }, stages);
  guide.update();
} else if (guideEnabled) {
  ArchitectureModelSwitcher.mount(document.querySelector('.v41-identity h1'), 'flash');
  document.querySelector('.v41-identity .version').textContent = model.version.replace(/^Flash · /, '');
  let tourStart, scrubbing=false;
  const journey=createLayerJourney(canvas,viewport,()=>scrubbing,embedded);
  const [first,block] = DeepSeekArchitectureStages;
  const [sublayers,network,inputs]=first.choices;
  const [weights]=block.choices;
  first.initialChoice=0;
  first.choices=[
    {label:'架构总览',view:()=>({figure3:true,layer:24,
      note:'左侧编码，右侧解码，各 20 层。点击 L24 进入 Block，查看 Attention 和 MoE 如何更新残差流。'})},
    {...network,label:'层间共享'},
    {...inputs,label:'多模态输入'}
  ];
  block.choices=[
    {label:'子层结构',view:()=>({...sublayers.view(),blockMode:'summary',
      note:'L24 先经过 Attention，再经过 FFN（MoE）。每个子层都接收并更新四路残差。点击子层或 HC Post 展开旁路。'})},
    {label:'残差展开',view:()=>({layer:24,blockMode:'detail',side:residualSide,
      note:residualSide==='attention'
        ?'HC Pre 将 X 的四路读成一路，送入 Attention。蓝色旁路保留四路，HC Post 混合残差并写入 Attention 输出，得到 Y。'
        :'HC Pre 将 Y 的四路读成一路，送入 MoE。HC Post 用 4 × 4 权重混合旁路，再把 MoE 输出按四个权重写回，得到 Z。'})},
    {label:'权重传递',view:()=>({...weights.view(),blockMode:'weights'})}
  ];
  const paper=$('paper-view');
  const sheet=paper.querySelector('.paper-scroll');
  const trigger=document.createElement('button');
  trigger.className='deepseek-guide-pill paper-trigger';
  trigger.innerHTML='论文原图 <small>Fig. 3 ↗</small>';
  trigger.setAttribute('aria-haspopup','dialog');
  trigger.onclick=()=>{
    guide.stop();
    sheet.classList.remove('zoomed');
    $('paper-zoom').setAttribute('aria-pressed','false');
    $('paper-zoom').textContent='放大';
    paper.showModal();
    sheet.scrollTo(0,0);
  };
  $('paper-close').onclick=()=>paper.close();
  paper.onclick=e=>{if(e.target===paper)paper.close();};
  $('paper-zoom').onclick=e=>{
    const large=sheet.classList.toggle('zoomed');
    e.currentTarget.setAttribute('aria-pressed',String(large));
    e.currentTarget.textContent=large?'适应':'放大';
    sheet.scrollTo(0,0);
  };
  function updateControls(view) {
    const controls=document.querySelector('.deepseek-guide-options');
    document.querySelector('[data-layer-back]')?.remove();
    if(view.step===0)controls.append(trigger);
    if(view.step>1 && !view.overview) {
      const [label,step,choice]=Continuation.parent(view);
      const back=document.createElement('button');
      back.className='deepseek-guide-pill';
      back.textContent=guideView.lens && guideView.lens!=='all'?'← 返回全貌':'← '+label;
      back.dataset.layerBack='true';
      back.onclick=()=>{
        guide.stop();
        if(guideView.lens && guideView.lens!=='all')cacheControls.openLens('all');
        else guide.openChoice(step,choice);
      };
      controls.after(back);
    }
    if(view.step!==1)return;
    if(!view.overview){
      const back=document.createElement('button');
      back.className='deepseek-guide-pill';

      back.textContent=view.blockMode==='summary'?'← 架构总览':'← 子层结构';
      back.onclick=()=>guide.openChoice(view.blockMode==='summary'?0:1,0);
      controls.after(back);
      back.dataset.layerBack='true';
    }
    const row=controls.querySelector('[data-group="layer"]');
    // The guide adds the group caption after apply() returns.
    queueMicrotask(()=>{
      if(!row.isConnected)return;
      row.setAttribute('aria-label','L24 · Block');
      row.previousElementSibling.textContent='L24 · Block';
    });
    if(view.blockMode!=='detail'||view.overview)return;
    const caption=document.createElement('span');
    caption.className='kv-field-title';caption.textContent='子层';
    const choices=document.createElement('div');
    choices.className='deepseek-guide-choices';
    choices.setAttribute('role','group');choices.setAttribute('aria-label','子层');
    for(const [side,label] of [['attention','Attention'],['ffn','FFN · MoE']]){
      const button=document.createElement('button');
      button.className='deepseek-guide-pill';button.textContent=label;
      button.setAttribute('aria-pressed',String(side===residualSide));
      button.onclick=()=>{
        residualSide=side;guide.openChoice(1,1);
        controls.querySelector('[aria-label="子层"] [aria-pressed="true"]')?.focus();
      };
      choices.append(button);
    }
    controls.append(caption,choices);
  }
  guide=DeepSeekArchitectureGuide.mount(document.querySelector('.v41-workspace'),params,{
    advanceOnPlay: true,
    node: id => map.get(id),
    apply(view) {
      if(embedded && host){
        const layer=host.selectedLayer();
        view={...view,layer,attentionLayer:layer,cacheLayer:layer,figure3:false,overview:false,open:[],highlight:[]};
      }
      const from=guideView ? getComputedStyle(canvas).transform : null;
      if(view.step!==guideView?.step)document.querySelector('.deepseek-guide-copy').scrollTop=0;
      const before=journey.capture(guideView,view,from,graph);
      guideView=cacheControls.apply(view);
      updateControls(view);
      state.guideOverview=Boolean(view.overview);
      state.layer=view.layer;
      state.level='l0';
      state.open=initialOpen(state.layer);
      if (view.overview) { state.open.add(model.backbone); state.open.delete('v41/vision'); }
      for (const target of view.open || []) {
        for (let part=target;part;part=parents.get(part)) state.open.add(part);
      }
      state.selected=null;
      $('layer').value=String(state.layer);
      $('inspector').hidden=true;
      setLegend(false);
      setScopeOptions();
      render(Boolean(from) && !before);
      fitGuideView();
      if(before)journey.play(before,graph);
      else DeepSeekSceneRenderer.moveCamera(canvas,from);
      clearTimeout(tourStart);
      const draft=!scrubbing && !view.overview && view.step===6 && view.open?.includes('v41/dspark');
      if(draft && before)tourStart=setTimeout(()=>draftTour.enter(true),before.duration||0);
      else draftTour.enter(Boolean(draft));
      if(view.overview) refreshAtlasLink(); else atlasLink.hidden=true;
    },
    inspect(id) {
      state.selected=id;
      render();
      inspect(id);

    },
  });
  const browse=document.createElement('a');
  browse.textContent='自由浏览架构 ↗';
  browse.className='btn btn-ghost btn-sm';
  browse.href='?level=l0&layer=24';
  document.querySelector('.v41-more').append(browse);
  const deployment=document.createElement('section');
  deployment.innerHTML='<strong>DeepInfer · Prefix Cache</strong><p>分页主 KV 和 Indexer K 写入 3FS；SWA 快照保留在产出节点内存。前缀按 128 个 token 对齐匹配。如果分页块命中但窗口快照已失效，可以复用分页块，通过有界重放重建窗口。</p><a href="https://mp.weixin.qq.com/s/MTXrCCTyCUckAN7krYPF9g" target="_blank" rel="noopener">文章 · DS V4.1-Flash 模型的 KV Cache ↗</a>';
  $('legend').append(deployment);
  const opKey=document.createElement('section');
  opKey.innerHTML='<strong>算子图标底托</strong><p class="v41-op-key"><span data-badge-role="transform">投影与矩阵运算</span><span data-badge-role="normalize">归一化</span><span data-badge-role="position">位置编码</span><span data-badge-role="aggregate">汇聚与混合</span><span data-badge-role="choice">选择与路由</span><span data-badge-role="state">状态读写</span><span data-badge-role="neutral">其他操作</span></p>';
  $('legend').prepend(opKey);
  for (const event of ['pointerdown','wheel']) viewport.addEventListener(event,()=>DeepSeekSceneRenderer.moveCamera(canvas,null),{capture:true,passive:true});
  const atlasLink=document.createElement('button');
  atlasLink.className='deepseek-guide-pill';
  function refreshAtlasLink(){
    const attrs=map.get(model.layerId(atlasLayer)).attrs;
    const choice=attrs.kv_source_layer===20 && [20,24].includes(attrs.index_source_layer) ? 1
      : attrs.kv_source_layer===2 && attrs.index_source_layer===2 ? 0 : null;
    atlasLink.hidden=choice===null;
    if(choice===null)return;
    const example=choice?'L20 → L24':'L2 → L3';
    atlasLink.textContent='KV 共享 · '+example+' ↗';
    atlasLink.dataset.controlTip='进入第四步，展开 '+example+' 的计算';
    atlasLink.onclick=()=>{guide.openChoice(3,choice);};
    // The guide rebuilds its choice buttons after applying the view.
    document.querySelector('.deepseek-guide-copy').append(atlasLink);
  }
  function chooseLayer(event){
    const tile=event.target.closest('[data-layer-slot]');
    if(!tile || (event.type==='keydown' && !['Enter',' '].includes(event.key)))return;
    event.preventDefault();event.stopPropagation();
    atlasLayer=Number(tile.dataset.layerSlot);guide.stop();render();refreshAtlasLink();
    if(event.type==='keydown')canvas.querySelector('[data-layer-slot="'+atlasLayer+'"]')?.focus({preventScroll:true});
  }
  canvas.addEventListener('click',chooseLayer,true);
  canvas.addEventListener('keydown',chooseLayer,true);
  draftTour=FlashArchitectureDetails.tour(canvas, ids=>{
    const from=getComputedStyle(canvas).transform;
    if(graph.inset?.branch==='output')fit(null,true,Continuation.area(graph,ids));
    else fit(ids,true);
    DeepSeekSceneRenderer.moveCamera(canvas,from);
  });
  for(const event of ['pointerdown','wheel','keydown']) viewport.addEventListener(event,()=>{clearTimeout(tourStart);draftTour.stop();},{capture:true,passive:true});
  $('fit').addEventListener('click',()=>draftTour.stop());
  cacheControls=FlashCacheControls.mount(document.querySelector('.v41-workspace'),canvas,params,()=>{guide.stop();guide.update();});
  if(embedded){
    const initialChoice=i=>DeepSeekArchitectureStages[i].initialChoice??0;
    host=window.parent.mountArchitecture({
      canvas,viewport,guide,stages:DeepSeekArchitectureStages,
      layers:layers.map(i=>map.get(model.layerId(i)).attrs),
      refit:fitGuideView,zoom:zoomAtCenter,
      stop(){guide.stop();clearTimeout(tourStart);draftTour.stop();journey.stop();},
      all(){cacheControls.openLens('all');},
      scrub(segment,progress,begin){
        scrubbing=true;
        if(begin){
          clearTimeout(tourStart);
          draftTour.enter(false);
          journey.stop();
          if(guide.state.step!==segment || guideView.overview || guide.state.choice!==initialChoice(segment) || (guideView.lens && guideView.lens!=='all')){
            guide.openChoice(segment,initialChoice(segment));
            journey.stop();
          }
          guide.openChoice(segment+1,initialChoice(segment+1));
        }
        journey.seek(progress);
      },
      settle(step){
        journey.stop();
        if(guide.state.step!==step){
          guide.openChoice(step,initialChoice(step));
          journey.stop();
        }
        scrubbing=false;
        if(step===6)draftTour.enter(true);
      }
    });
  }
  guide.update();
  host?.ready();
} else {
  render();
  fit(isOverview?undefined:selectedLayerId());
}
window.ModelArchitecturePreview={modelId:model.id,getState:()=>({...state,open:[...state.open]}),getGraph:()=>graph,canonical:data};
if (model.id==='v41') window.V41Preview=window.ModelArchitecturePreview;
})().catch(error=>{document.getElementById('loading').textContent='架构载入失败：'+error.message;console.error(error);});

// Figure 3, §2.1. Keep the walkthrough's direction, model IDs and scene renderer.
// Each repeated pair uses its first layer as the representative for drill-down.
function figureGraph(map) {
  const nodes=[],clusters=[],edges=[],destinations=new Map();
  const encoder=490,decoder=1040;
  function node(id,x,y,label,category,target,width=288) {
    const source=map.get(id);
    const tensor=source.kind==='state';
    const item={...source,id,canonical:id,x,y,width,height:tensor?35:48,label,
      operationName:source.label,kind:tensor?'tensor':'op',colorKey:tensor?'io:state':'sem:linear',
      presentation:{...source.presentation,opCategory:category},hideTypeLabel:true,selectable:true,
      collapsed:false,valueVariant:tensor?'tensor':undefined,tensorName:label,tensorDetail:''};
    nodes.push(item);
    if(target)destinations.set(id,target);
    return item;
  }
  function band(id,label,x,y,width,height,members,target,parent=null) {
    clusters.push({id,label,x:x-width/2,y,width,height,parent,children:[],
      nodes:members.map(m=>m.id),collapsible:false,selectable:true,sourceRefs:[]});
    destinations.set(id,target);
  }
  function connect(a,b,from,to,via=[]) {
    const point=([x,y])=>({x,y});
    edges.push({id:a.id+'>'+b.id,source:a.id,target:b.id,semanticEdgeType:'activation',
      sourcePoint:point(from),targetPoint:point(to),waypoints:via.map(point)});
  }
  function down(...chain) {
    chain.slice(1).forEach((b,i)=>{
      const a=chain[i];
      connect(a,b,[a.x,a.y+a.height/2],[b.x,b.y-b.height/2]);
    });
  }
  function pair(n,y,role,target) {
    const x=n<20?encoder:decoder, base='v41/layer/'+n;
    const ratio=map.get(base).attrs.compress_ratio;
    const name=ratio?'CSA2 ('+ratio+', '+role+')':'SWA';
    return [node(base+'/attn',x,y,name,'attention',target),
      node(base+'/moe',x,y+66,'MoE','router',[4,0])];
  }
  const text=node('v41/embed',264,98,'Token Embedding','embedding',[0,2]);
  const vision=node('v41/vision',584,32,'Vision Encoder','attention',[5,0]);
  const align=node('v41/vision/align',584,98,'Aligner','linear',[0,2]);
  const merge=node('v41/merge',encoder,176,'Merge Image Embeddings','concat',[0,2]);
  const expand=node('v41/expand',encoder,242,'Expand HC Streams · mHC','expand',[0,2]);
  const memory=node('v41/layer/1/engram',136,242,'Engram','embedding',[5,1],240);
  down(vision,align);
  for(const input of [text,align]) {
    const port=encoder+(input===text?-36:36);
    connect(input,merge,[input.x,122],[port,152],[[input.x,137],[port,137]]);
  }
  const swa=pair(0,350,'SWA',[2,1]),full=pair(2,518,'Full',[2,2]),reuse=pair(3,682,'Reuse',[3,0]);
  const hidden=node('v41/layer/19/output',encoder,830,'Encoder Hidden States · CED',null,[0,1]);
  down(merge,expand,...swa,...full,...reuse,hidden);
  for(const a of [swa[0],full[0]])connect(memory,a,[136,266],[a.x-144,a.y],[[136,a.y]]);
  const enc='view/layers/0-19', dec='view/layers/20-39';
  band(enc,'Causal Encoder · L0–19',encoder,282,490,510,[...swa,...full,...reuse],[0,1]);
  band('fig/swa','×2',encoder,308,408,144,swa,[2,1],enc);
  band('fig/full','×3',encoder,466,408,316,[...full,...reuse],[2,2],enc);
  band('fig/reuse','×5',encoder,630,360,144,reuse,[3,0],'fig/full');
  const first=pair(20,92,'Full',[3,1]),initial=pair(21,254,'Reuse',[3,1]);
  const reindex=pair(24,486,'Reindex',[1,0]),later=pair(25,682,'Reuse',[3,1]);
  const spark=node('v41/dspark',decoder,830,'DSpark','sample',[6,1]);
  down(...first,...initial,...reindex,...later,spark);
  connect(hidden,first[0],[encoder+144,830],[decoder-144,92],[[765,830],[765,92]]);
  band(dec,'Decoder · L20–39',decoder,12,470,780,[...first,...initial,...reindex,...later],[0,1]);
  band('fig/early','×3',decoder,200,408,162,initial,[3,1],dec);
  band('fig/reindex','×4',decoder,378,420,404,[...reindex,...later],[1,0],dec);
  band('v41/layer/24','L24 · Block',decoder,420,370,176,reindex,[1,0],'fig/reindex');
  band('fig/later','×3',decoder,630,360,144,later,[3,1],'fig/reindex');
  const index=node('v41/layer/20/attn/index',1430,92,'Hierarchical Sparse Indexer','topk',[3,1],298);
  const pool=node('v41/layer/20/attn/index/candidate_mask',1430,486,'Candidate Pool',null,[3,1],240);
  connect(first[0],index,[1184,92],[1281,92]);
  down(index,pool);
  connect(pool,reindex[0],[1310,486],[1184,486]);
  return {nodes,clusters,edges,destinations,width:1594,height:870,
    metadata:{layer:24,ariaLabel:'DeepSeek V4.1-Flash · 模型架构',bundleOffsets:[-4.2,-1.4,1.4,4.2]}};
}

// Use the source graph's HC edges and layer IDs for all three levels of detail.
function blockGraph(data,index,view) {
  const compact=view.blockMode==='summary';
  const scene=DeepSeekProgression.build(data,index,compact?{...view,step:0}:view);
  for(const frame of scene.clusters)frame.label=frame.label.replace(/^L24 · /,'');
  if(view.blockMode==='weights'){
    for(const frame of scene.clusters)frame.width+=48;
    return scene;
  }
  const base='v41/layer/24/';
  const groups=[
    {side:'attention',from:'input',to:'middle'},
    {side:'ffn',from:'middle',to:'output'}
  ];
  const visible=new Set();
  scene.destinations=new Map();
  for(const {side,from,to} of groups) {

    const cluster=scene.clusters.find(c=>c.id===base+side);
    for(const id of [base+from,...cluster.nodes,base+to])visible.add(id);
    if(compact || side!==view.side) {
      for(const id of [cluster.id,...cluster.nodes])scene.destinations.set(id,[1,1,side]);
    }
  }
  scene.clusters=scene.clusters.filter(c=>groups.some(g=>c.id===base+g.side));
  scene.nodes=scene.nodes.filter(n=>visible.has(n.id));
  scene.edges=scene.edges.filter(e=>visible.has(e.source)&&visible.has(e.target));
  scene.metadata.focus=[...visible,...scene.clusters.map(c=>c.id)];
  scene.metadata.bundleOffsets=compact?[-6,-2,2,6]:[-12,-4,4,12];
  for(const e of scene.edges) {
    if(e.residualLabel){
      e.residualLabel.x-=compact?6:14;
      e.residualLabel.text=compact?'4 × 5120':'四路残差 · 4 × 5120';
    }
    if(e.mixCaption)e.mixCaption.text='post · comb';
  }
  if(compact)return scene;
  const active=groups.find(g=>g.side===view.side);
  scene.metadata.focus=[base+active.from,base+active.side,base+active.to];
  scene.edges=scene.edges.filter(e=>e.mixOutput!=='pre_mix');
  for(const {side,from} of groups) {
    const pre=scene.nodes.find(n=>n.id===base+side+'/pre');
    pre.label='HC Pre · 4 → 1';
    const mix=scene.nodes.find(n=>n.id===base+side+'/mixes');
    // Separate the bypass, sublayer computation, and write-back weights.
    const start=scene.nodes.find(n=>n.id===base+from);
    const post=scene.nodes.find(n=>n.id===base+side+'/post');
    mix.x=pre.x+350;
    mix.y=pre.y;
    const frame=scene.clusters.find(c=>c.id===base+side);
    frame.width=mix.x+mix.width/2+36-frame.x;
    const vertical=(n,sign)=>({x:n.x,y:n.y+sign*n.height/2});
    for(const e of scene.edges) {
      if(e.target===pre.id || e.target===mix.id){
        const toMix=e.target===mix.id;
        e.sourcePoint=toMix?{x:start.x+start.width/2,y:start.y}:vertical(start,1);
        e.targetPoint=vertical(toMix?mix:pre,-1);
        e.waypoints=toMix?[{x:mix.x,y:start.y}]:[];
        e.bundlePath=[e.sourcePoint,...e.waypoints,e.targetPoint];
      }
      if(e.source===mix.id && e.target===post.id){
        e.sourcePoint=vertical(mix,1);
        e.waypoints=[{x:mix.x,y:post.y-40},{x:post.x+12,y:post.y-40}];
        e.mixCaption={x:mix.x+12,y:mix.y+92,text:'post · comb'};
      }
    }
  }
  return scene;
}

// The outer graph stays in Figure 3 coordinates. Open L24 in its existing slot,
// pushing only the following decoder group down to make room for its children.
function expandLayer(map,local,view) {
  const world=figureGraph(map), id='v41/layer/24', prefix=id+'/';
  const slot=world.clusters.find(c=>c.id===id);
  const inside=new Set([...local.nodes,...local.clusters].map(n=>n.id));
  const input=local.nodes.find(n=>n.id===prefix+'input');
  const output=local.nodes.find(n=>n.id===prefix+'output');
  const attention=local.nodes.find(n=>n.id===prefix+'attn')||local.clusters.find(c=>c.id===prefix+'attn');
  const scale=local.placement?.scale||.4;
  const x=1040-scale*(local.placement?.cx||input.x)-(view.blockMode==='detail'?52:0);
  const y=slot.y+38-scale*input.y;
  const last=Math.max(...local.nodes.map(n=>n.y+n.height/2));
  const extra=y+last*scale+19-slot.y-slot.height;
  const below=n=>n.startsWith('v41/layer/25/')||n==='v41/dspark';
  const pool='v41/layer/20/attn/index/candidate_mask';
  const poolY=y+scale*(attention.y+(attention.nodes?attention.height/2:0));
  for(const frame of world.clusters){
    if([id,'fig/reindex','view/layers/20-39'].includes(frame.id))frame.height+=extra;
    if(frame.id==='fig/later')frame.y+=extra;
  }
  slot.nodes=local.nodes.map(n=>n.id);
  world.nodes=world.nodes.filter(n=>!inside.has(n.id));
  for(const n of world.nodes){
    if(below(n.id))n.y+=extra;
    if(n.id===pool)n.y=poolY;
  }
  world.edges=world.edges.filter(e=>!(inside.has(e.source)&&inside.has(e.target)));
  for(const e of world.edges){
    if(below(e.source))e.sourcePoint.y+=extra;
    if(below(e.target))e.targetPoint.y+=extra;
    if(e.target===pool)e.targetPoint.y=poolY-17.5;
    if(e.source===pool){
      e.sourcePoint.y=poolY;
      e.targetPoint={x:x+scale*(attention.x+attention.width/(attention.nodes?1:2)),y:poolY};
    } else if(e.target===attention.id){
      e.target=input.id;
      e.targetPoint={x:x+input.x*scale,y:y+(input.y-input.height/2)*scale};
      e.sourcePoint.x=e.targetPoint.x;
    } else if(e.source===prefix+'moe'){
      e.source=output.id;
      e.sourcePoint={x:x+output.x*scale,y:y+(output.y+output.height/2)*scale};
      e.targetPoint.x=e.sourcePoint.x;
    }
  }
  world.height+=extra;
  world.nodes.push(...local.nodes);
  world.clusters.push(...local.clusters);
  world.edges.push(...local.edges);
  for(const key of inside)world.destinations.delete(key);
  for(const [key,value] of local.destinations||[])world.destinations.set(key,value);
  world.destinations.set(id,[0,0]);
  if(view.blockMode==='detail'||view.blockMode==='weights'){
    world.destinations.set(prefix+'attn',[2,0]);
    world.destinations.set(prefix+'moe',[4,0]);
  }
  world.metadata=local.metadata;
  const camera={x:slot.x-8,y:slot.y-10,width:slot.width+16,height:slot.height+20};
  if(view.blockMode==='detail'){
    const [start,,end]=local.metadata.focus;
    const from=local.nodes.find(n=>n.id===start),to=local.nodes.find(n=>n.id===end);
    camera.y=y+scale*from.y-24;
    camera.height=scale*(to.y-from.y)+48;
  }
  const muted=new Set();
  if(view.blockMode==='detail'){
    const inactive=local.clusters.find(c=>c.id!==prefix+view.side);
    for(const key of [inactive.id,...inactive.nodes,prefix+(view.side==='ffn'?'input':'output')])muted.add(key);
  }
  world.inset={x,y,scale,inside,camera,frames:local.clusters,muted};
  return world;
}

// Apply a single local-to-world projection to glyphs, hit areas, annotations and lines.
function placeLayer(svg,world) {
  const {x,y,scale,inside,muted}=world.inset;
  const transform='translate('+x+' '+y+') scale('+scale+') ';
  for(const el of svg.children){
    if(el.localName==='defs')continue;
    const key=el.dataset.node,edge=el.dataset.edge?.replace(/^hit:/,'');
    const local=inside.has(key)||el.classList.contains('pto-dv4-mhc-bundles')||
      edge?.startsWith('label:')||edge?.split('>').every(id=>inside.has(id));
    if(local)el.setAttribute('transform',transform+(el.getAttribute('transform')||''));
    else if(key!=='v41/layer/24'||world.inset.branch)el.style.opacity='.16';
    if(muted.has(key)||edge?.replace(/^label:/,'').split('>').some(id=>muted.has(id)))el.style.opacity='.14';
    if(el.classList.contains('pto-dv4-mhc-bundles')){
      for(const line of el.children)if(muted.has(line.dataset.source)||muted.has(line.dataset.target))line.style.opacity='.14';
    }
  }
}

// Reconcile native SVG elements by their canonical IDs. Camera movement starts
// before expansion; on return, the same children fold back before zooming out.
function createLayerJourney(canvas,viewport,manual,embedded) {
  const base='v41/layer/24/',layer=base.slice(0,-1);
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const level=v=>!v||v.overview?null:embedded?'branch':v.figure3?'figure':v.step===1?v.blockMode:v.step>1?'branch':null;
  const key=el=>el.dataset.node||el.dataset.edge;
  const elements=()=>canvas.querySelectorAll('svg.pto-model-graphviz-svg > [data-node],svg.pto-model-graphviz-svg > [data-edge],.pto-dv4-mhc-bundle-line[data-edge]');
  let running=[],ghost;
  function stop(){
    running.forEach(a=>a.cancel());running=[];
    ghost?.remove();ghost=null;
  }
  for(const type of ['pointerdown','wheel'])viewport.addEventListener(type,stop,{capture:true,passive:true});
  function capture(previous,next,from,world){
    const a=level(previous),b=level(next);
    if(!from||!a||!b||(!manual()&&reduced())){stop();return null;}
    if(a==='branch'||b==='branch'){
      stop();
      return Continuation.capture(canvas,world,from);
    }
    const items=new Map();
    for(const el of elements()){
      const style=getComputedStyle(el);
      items.set(key(el),{matrix:style.transform,opacity:style.opacity,
        height:el.firstElementChild?.getAttribute('height'),copy:el.cloneNode(true)});
    }
    stop();
    return {from,items,a,b,slotY:420+Number(items.get(layer)?.height||176)/2};
  }
  function play(before,graph){
    DeepSeekSceneRenderer.moveCamera(canvas,null);
    if(before.continuation){
      const result=Continuation.animate(canvas,viewport,before,graph);
      running=result.animations;ghost=result.ghost;
      return;
    }
    const {from,items,a,b}=before,opening=a==='figure',closing=b==='figure';
    const duration=opening||closing?1480:940;
    const delay=opening?540:0,span=closing?630:duration-delay;
    const easing='cubic-bezier(.36,0,.17,1)';
    const animate=(el,frames,ms,wait=0)=>{
      const animation=el.animate(frames,{duration:ms,easing,delay:wait,fill:'backwards'});
      running.push(animation);return animation;
    };
    const start=new DOMMatrix(from),end=new DOMMatrix(getComputedStyle(canvas).transform);
    const frame=graph.clusters.find(c=>c.id===layer);
    const camera=[{transform:from}];
    if(opening||closing){
      const expanded=opening?end:start;
      const k=expanded.a*.9;
      const cx=expanded.e+expanded.a*1040;
      const cy=expanded.f+expanded.a*(opening?frame.y+frame.height/2:before.slotY);
      const mid=new DOMMatrix([k,0,0,k,cx-1040*k,cy-508*k]);
      camera.push({offset:opening ? .39 : .53,transform:mid.toString()});
    }
    camera.push({transform:end.toString()});
    running.push(canvas.animate(camera,{duration,easing:'cubic-bezier(.34,0,.4,1)'}));
    const oldAnchor=id=>items.get(base+(/ffn|moe|output/.test(id)?'moe':'attn'));
    const remaining=new Map(items);
    for(const el of elements()){
      const id=key(el),prior=items.get(id),style=getComputedStyle(el);
      remaining.delete(id);
      if(prior){
        const first={transform:prior.matrix,opacity:prior.opacity};
        const last={transform:style.transform,opacity:style.opacity};
        if(el.matches('[data-cluster-id]')&&prior.height){
          const rect=el.firstElementChild;
          if(rect.getAttribute('height')!==prior.height)
            animate(rect,[{height:prior.height+'px'},{height:rect.getAttribute('height')+'px'}],span,delay);
        }
        if(el.localName==='path' && prior.copy.getAttribute('d')!==el.getAttribute('d')){
          first.d='path("'+prior.copy.getAttribute('d')+'")';
          last.d='path("'+el.getAttribute('d')+'")';
        }
        if(opening && last.opacity==='0.16') {
          animate(el,[{opacity:first.opacity},{opacity:last.opacity}],540);
          delete first.opacity;delete last.opacity;
        }
        if(first.transform!==last.transform||first.opacity!==last.opacity||first.d)animate(el,[first,last],span,delay);
      } else if(el.dataset.nodeId && oldAnchor(id)){
        const origin=new DOMMatrix(oldAnchor(id).matrix);
        animate(el,[{transform:new DOMMatrix([.18,0,0,.18,origin.e,origin.f]).toString(),opacity:0},
          {transform:style.transform,opacity:style.opacity}],span*.84,delay+span*.16);
      } else {
        animate(el,[{opacity:0},{opacity:style.opacity}],span*.45,delay+span*.55);
      }
    }
    ghost=document.createElementNS('http://www.w3.org/2000/svg','g');
    ghost.setAttribute('pointer-events','none');ghost.setAttribute('aria-hidden','true');
    canvas.querySelector('svg').append(ghost);
    for(const [id,{copy}] of remaining){
      if(!copy.hasAttribute('data-node')){
        if(opening && copy.matches('.pto-model-graphviz-edge')){
          copy.removeAttribute('marker-end');copy.removeAttribute('data-source');copy.removeAttribute('data-target');copy.removeAttribute('data-edge');
          ghost.append(copy);
        }
        continue;
      }
      copy.removeAttribute('data-node');copy.removeAttribute('data-node-id');copy.removeAttribute('data-cluster-id');
      copy.removeAttribute('tabindex');ghost.append(copy);
      if(closing&&id.startsWith(base)&&!copy.classList.contains('pto-model-graphviz-cluster')){
        const anchor=graph.nodes.find(n=>n.id===base+(/ffn|moe|output/.test(id)?'moe':'attn'));
        animate(copy,[{transform:getComputedStyle(copy).transform},{transform:'translate('+anchor.x+'px,'+anchor.y+'px) scale(.16)'}],span*.8);
      }
    }
    const exit=ghost;
    animate(exit,[{opacity:1},{opacity:0}],opening?180:span*.68,delay).onfinish=()=>exit.remove();
  }
  // A drag controls one common timeline, including staggered glyphs and
  // outgoing copies. Keep the copies alive when scrubbing backwards.
  function seek(progress){
    const camera=running.find(a=>a.effect.target===canvas);
    if(!camera)return;
    const time=camera.effect.getComputedTiming().endTime*progress;
    for(const a of running){
      if(a.playState!=='paused'){
        a.onfinish=null;
        a.pause();
        a.effect.updateTiming(a===camera?{fill:'both',easing:'linear'}:{fill:'both'});
      }
      a.currentTime=time;
    }
  }
  return {capture,play,stop,seek};
}
