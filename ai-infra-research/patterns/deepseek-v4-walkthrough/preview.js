(function () {
  'use strict';
  const $=id=>document.getElementById(id);
  const workspace=document.querySelector('main'), viewport=$('viewport'), canvas=$('canvas'), inspector=$('inspector');
  const params=new URLSearchParams(location.search);
  const state={theme:params.get('theme')==='light'?'light':'dark',selected:null,infoLayers:[],scale:1,x:0,y:0};
  const parts=$('compressor-views');
  const choices=new Map();
  if(params.has('part'))choices.set(Number(params.get('step') || 1)-1,params.get('part'));
  let part='all';
  let graph, view, drag, focusReturn, lastLayer=4;
  let sequenceTimer, sequenceFrame=0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  function paintSequence(){
    V4CompressorState.paintFrame(canvas.querySelector('[data-node-id] [data-sequence]'),sequenceFrame);
  }
  function stopSequence(){
    clearTimeout(sequenceTimer);
    sequenceFrame=3;
  }
  function startSequence(){
    stopSequence();
    if(!reducedMotion.matches){
      sequenceFrame=0;
      const delays=[1550,1100,1200];
      function advance(){
        sequenceFrame++;
        paintSequence();
        if(sequenceFrame<3)sequenceTimer=setTimeout(advance,delays[sequenceFrame]);
      }
      sequenceTimer=setTimeout(advance,delays[0]);
    }
    paintSequence();
  }
  reducedMotion.addEventListener('change',()=>{
    if(reducedMotion.matches && view?.step===3){stopSequence();paintSequence();}
  });
  function transform(){canvas.style.transform='translate('+state.x+'px,'+state.y+'px) scale('+state.scale+')';}
  function fit(){
    const style=getComputedStyle(viewport), inset=name=>parseFloat(style.getPropertyValue(name))||0;
    const left=inset('--guide-aside');
    const copy=workspace.querySelector('.deepseek-guide-copy');
    const transport=workspace.querySelector('.deepseek-guide-transport');
    const top=left ? 16 : copy.getBoundingClientRect().bottom+10;
    const trackTop=transport.shadowRoot.querySelector('.evolution-bottom').getBoundingClientRect().top;
    const bottom=viewport.clientHeight-Math.min(trackTop,workspace.querySelector('.v41-zoom-dock').getBoundingClientRect().top)+8;
    const boxes=graph.metadata.focus.map(id=>{
      const n=graph.nodes.find(n=>n.id===id);
      return n?{x:n.x-n.width/2,y:n.y-n.height/2,width:n.width,height:n.height}:graph.clusters.find(c=>c.id===id);
    });
    const x=Math.min(...boxes.map(b=>b.x))-30,y=Math.min(...boxes.map(b=>b.y))-18;
    const w=Math.max(...boxes.map(b=>b.x+b.width))+30-x,h=Math.max(...boxes.map(b=>b.y+b.height))+18-y;
    const availW=Math.max(1,viewport.clientWidth-left-24),availH=Math.max(1,viewport.clientHeight-top-bottom);
    state.scale=Math.min(part==='all'?3:1.55,availW/w,availH/h);state.x=left+12+(availW-w*state.scale)/2-x*state.scale;
    state.y=top+(availH-h*state.scale)/2-y*state.scale;transform();
  }
  function zoom(factor,x=(viewport.clientWidth+parseFloat(getComputedStyle(viewport).getPropertyValue('--guide-aside')))/2,y=viewport.clientHeight/2){
    canvas.getAnimations().forEach(a=>a.cancel());
    const scale=Math.max(.08,Math.min(3,state.scale*factor)), ratio=scale/state.scale;
    state.x=x-(x-state.x)*ratio;state.y=y-(y-state.y)*ratio;state.scale=scale;transform();
  }
  function close(restore=false){
    inspector.hidden=true;state.selected=null;
    canvas.querySelector('.is-model-selected')?.classList.remove('is-model-selected');
    if(restore && focusReturn?.isConnected)focusReturn.focus({preventScroll:true});
  }
  function inspect(id){
    const item=graph.metadata.stateDetails[id] || [...graph.nodes,...graph.clusters].find(n=>n.id===id);
    const inner={
      'gate/top':['Router', 'gate',lastLayer<3?'按 Token ID 查 tid2eid 得到 6 个编号。':'对 sqrt(softplus) 分数加偏置，按 Top‑6 选出专家编号。'],
      'gate/score':['Router Weight','gate','权重形状 [384,7168]。对每个 token 计算 384 个门控分数。'],
      reduce:['加权汇总','join','当前 Rank 计算本地专家的加权和，多 Rank 时 AllReduce，再加上共享专家。'],
    };
    const detail=item?[item.label,item.source,item.detail]:inner[id.split('/moe/')[1]];
    if(!detail)return;
    close();state.selected=id;
    const el=canvas.querySelector('[data-node="'+CSS.escape(id)+'"]');
    el?.classList.add('is-model-selected');focusReturn=document.activeElement;
    $('inspector-title').textContent=detail[0];
    const p=document.createElement('p');p.textContent=detail[2];
    const link=document.createElement('a');const line=V4ProGraph.lines[detail[1]];
    link.href=V4ProGraph.model+'inference/model.py#L'+line;link.target='_blank';link.rel='noopener';
    link.textContent='model.py · L'+line+' ↗';link.dataset.controlTip='打开官方推理实现';
    $('details').replaceChildren(p,link);
    const figure=item?.operationDetail || (item?.atlasMoe?{kind:'expert',options:{routed:true}}:null);
    if(figure)p.insertAdjacentHTML('afterend',V4OperationDetails.inspector(figure.kind,figure.options));
    inspector.hidden=false;
  }
  function syncURL(){
    const p=new URLSearchParams({step:guide.state.step+1,choice:guide.state.choice,attnLayer:lastLayer,phase:guide.state.mode,theme:state.theme});
    if(part!=='all' || view.step===3)p.set('part',part);
    try{history.replaceState(null,'','?'+p);}catch(error){if(location.protocol!=='file:'||error.name!=='SecurityError')throw error;}
  }
  function apply(next){
    const from=graph?getComputedStyle(canvas).transform:null;
    const entering=next.step===3 && view?.step!==3;
    const variantChanged=view && (view.mode!==next.mode || view.layer!==next.layer);
    if(entering && view)choices.delete(3);
    close();part=choices.get(next.step)||(next.step===3?'state':'all');
    view={...next,compressorView:part};lastLayer=view.attentionLayer;
    graph=V4ProGraph.build(view);
    const lenses=graph.metadata.lenses;
    parts.hidden=!lenses.length;
    workspace.classList.toggle('is-compressor-detail',view.step===3 && !view.overview);
    const buttons=[['all',view.step===3?'压缩全貌':'全貌'],...lenses];
    if(!buttons.some(([key])=>key===part))part='all';
    parts.replaceChildren(...buttons.map(([key,label])=>{
      const button=document.createElement('button');
      button.type='button';button.className='deepseek-guide-pill';
      button.dataset.part=key;button.dataset.controlTip='适配'+label+'视图';
      button.setAttribute('aria-pressed',String(key===part));
      button.textContent=label;return button;
    }));
    canvas.style.width=graph.width+'px';canvas.style.height=graph.height+'px';
    DeepSeekSceneRenderer.draw(canvas,graph,view,state,{},inspect,!!from,V4OperationDetails.decorate);
    for(const e of graph.edges.filter(e=>e.semanticEdgeType==='control')){
      canvas.querySelector('.pto-model-graphviz-edge[data-source="'+CSS.escape(e.source)+'"][data-target="'+CSS.escape(e.target)+'"]')?.classList.add('guide-mix-output');
    }
    fit();DeepSeekSceneRenderer.moveCamera(canvas,from);syncURL();
    if(next.step!==3 || next.overview){stopSequence();return;}
    if(entering || variantChanged){startSequence();return;}
    paintSequence();
  }
  function theme(){
    document.documentElement.dataset.theme=state.theme;
    const label=state.theme==='dark'?'切换浅色模式':'切换深色模式';
    $('theme').setAttribute('aria-label',label);$('theme').dataset.controlTip=label;
  }
  theme();
  const guide=DeepSeekArchitectureGuide.mount(workspace,params,{apply,inspect});
  workspace.querySelector('.deepseek-guide-copy').append(parts);
  parts.onclick=e=>{
    const button=e.target.closest('[data-part]');
    if(!button)return;
    guide.stop();choices.set(view.step,button.dataset.part);apply(guide.getCurrent());
    parts.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  };
  guide.update();
  $('theme').onclick=()=>{state.theme=state.theme==='dark'?'light':'dark';theme();guide.update();};
  $('fit').onclick=fit;$('zoom-in').onclick=()=>zoom(1.25);$('zoom-out').onclick=()=>zoom(.8);
  $('close-source').onclick=()=>close(true);
  viewport.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY);};
  viewport.ondblclick=e=>{if(!e.target.closest('[data-node]'))fit();};
  viewport.onpointerdown=e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,ox:state.x,oy:state.y,moved:false};};
  viewport.onpointermove=e=>{
    if(!drag)return;
    if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    if(!drag.moved){viewport.setPointerCapture(e.pointerId);canvas.getAnimations().forEach(a=>a.cancel());drag.moved=true;}
    state.x=drag.ox+e.clientX-drag.x;state.y=drag.oy+e.clientY-drag.y;transform();
  };
  window.addEventListener('pointerup',()=>{drag=null;});viewport.onpointercancel=()=>{drag=null;};
  window.addEventListener('resize',fit);
  const tip=$('tip');
  function showTip(e){
    const control=e.composedPath().find(el=>el.dataset?.controlTip);
    if(!control){tip.hidden=true;return;}
    const b=control.getBoundingClientRect();tip.textContent=control.dataset.controlTip;tip.hidden=false;
    tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,b.left))+'px';
    tip.style.top=(b.bottom+tip.offsetHeight+12<innerHeight?b.bottom+5:b.top-tip.offsetHeight-5)+'px';
  }
  for(const event of ['pointerover','focusin'])document.addEventListener(event,showTip);
  for(const event of ['pointerout','focusout','click'])document.addEventListener(event,()=>{tip.hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){close(true);tip.hidden=true;}});
})();
