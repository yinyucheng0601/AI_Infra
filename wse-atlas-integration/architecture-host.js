// Shared geometry for guide operators, residual captions and compiled steps.
window.WseOpLayout=(()=>{
  const width=288,height=48;
  const measure=document.createElement('canvas').getContext('2d');
  function lines(title,stats,left,right,hasTag=false,tagWidth=hasTag?54:0){
    for(const [text,size,weight,y] of [[title,14,500,16],[stats,11.5,400,34]]){
      const span=right-left-(text===title?tagWidth:0);
      text.style.font=weight+' '+size+'px system-ui,sans-serif';
      text.setAttribute('x',left);
      text.setAttribute('y',y);
      text.setAttribute('text-anchor','start');
      text.setAttribute('dominant-baseline','middle');
      text.removeAttribute('textLength');
      measure.font=text.style.font;
      if(measure.measureText(text.textContent).width>span){
        text.setAttribute('textLength',span);
        text.setAttribute('lengthAdjust','spacingAndGlyphs');
      }
    }
    stats.setAttribute('opacity','.84');
  }
  return Object.freeze({width,height,lines});
})();
function operatorPath(id) {
  if (['router','shared','routed','exit'].includes(id)) return {stage:4,label:'MoE'};
  if (['engram','residual'].includes(id)) return {stage:1,label:'Block'};
  return {stage:2,label:'Attention'};
}
// The guide owns the camera and animation. Atlas owns the layer, operator and tensor identities.
// Only a short primary click that begins and ends on empty canvas clears focus.
function bindCanvasDeselect(viewport, clear) {
  const interactive = 'button,a,select,input,[role="button"],[data-node]:not([data-cluster-id]),[data-expand],[data-flow-node],[data-task-id],[data-edge],[data-flow-link],[data-hotspot],.wse-iso-hit';
  let press;
  viewport.addEventListener('pointerdown',e=>{
    press=e.isPrimary && e.button===0 && !e.target.closest(interactive)
      ? {id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  },true);
  const moved=e=>!press || press.id!==e.pointerId || Math.hypot(e.clientX-press.x,e.clientY-press.y)>4;
  viewport.addEventListener('pointermove',e=>{if(moved(e))press=null},true);
  viewport.addEventListener('pointercancel',()=>{press=null},true);
  viewport.addEventListener('pointerup',e=>{
    const click=!moved(e);
    press=null;
    const hit=click && viewport.ownerDocument.elementFromPoint(e.clientX,e.clientY);
    if(hit && viewport.contains(hit) && !hit.closest(interactive))clear();
  },true);
}

function createArchitecture({state, actions, pick, close, openBranch, returnToStage}) {
  const frame = document.getElementById('architecture-frame');
  const pane = document.getElementById('pane-graph');
  const readout = document.getElementById('zoom-readout');
  let api, layer, match, docModel, scale=1;
  const stack=document.getElementById('atlas-svg');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let pending, running, returnPose, pendingOperator;
  function revealOperator(id){
    if(!active())return;
    // The first hardware link can mount the guide iframe asynchronously.
    if(!api){pendingOperator=id;return}
    api.go(operatorPath(id).stage, {keepSelection:true});
  }
  function endTurn(){
    pending=null;
    if(!running)return;
    const {animations,face}=running;
    running=null;
    for(const animation of animations)animation.cancel();
    face.remove();
    frame.style.removeProperty('transform-origin');
    pane.classList.remove('turning-layer');
    frame.hidden=!pane.classList.contains('architecture-open');
  }
  function planeAt(n){
    const plane=stack.querySelector('.plane[data-layer="'+n+'"]');
    if(!plane)return;
    const rect=plane.querySelector('.outline');
    const m=rect.getScreenCTM(), box=stack.getBoundingClientRect();
    if(!m||!box.width||m.a<=0||!m.b)return;
    const w=rect.width.baseVal.value,h=rect.height.baseVal.value;
    const center=new DOMPoint(w/2,h/2).matrixTransform(m);
    return {plane,w,h,x:center.x-box.left,y:center.y-box.top,unit:m.d,px:m.a/m.d,py:m.b/m.d};
  }
  function turn(origin,opening){
    if(!origin||!api||reduced.matches)return;
    const {plane,w,h,x,y,unit}=origin;
    const r=api.surface.getBoundingClientRect();
    if(!r.width||!r.height){frame.hidden=!opening;return}
    pane.classList.add('turning-layer');
    // The two stacks lean in opposite directions.
    const yaw=Math.acos(origin.px),pitch=Math.atan(origin.py/Math.sin(yaw));
    const cx=r.left+r.width/2,cy=r.top+r.height/2;
    const start='translate('+(x-cx)+'px,'+(y-cy)+'px) scaleY('+(1/Math.cos(pitch))+') rotateX('+pitch+'rad) rotateY('+yaw+'rad) scale('+w*unit/r.width+','+h*unit/r.height+')';
    const finish='translate(0px,0px) scaleY('+(1/Math.cos(pitch))+') rotateX('+pitch+'rad) rotateY(0deg) scale(1,1)';
    const face=document.createElementNS(stack.namespaceURI,'svg');
    face.classList.add('turn-face');
    face.setAttribute('viewBox','0 0 '+w+' '+h);
    face.setAttribute('preserveAspectRatio','none');
    face.setAttribute('aria-hidden','true');
    face.style.cssText='position:absolute;pointer-events:none;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px';
    const clone=plane.cloneNode(true);
    clone.removeAttribute('transform');
    clone.removeAttribute('tabindex');
    const backing=clone.querySelector('.outline').cloneNode();
    backing.removeAttribute('class');
    backing.setAttribute('stroke','none');
    face.append(backing,clone);
    frame.after(face);
    const clip='inset('+r.top+'px '+(frame.clientWidth-r.right)+'px '+(frame.clientHeight-r.bottom)+'px '+r.left+'px round 22px)';
    const options={duration:520,easing:'cubic-bezier(.42,0,.2,1)',direction:opening?'normal':'reverse',fill:'both'};
    const live=frame.animate([
      {transform:start,opacity:0,clipPath:clip},
      {opacity:1,offset:.2},
      {clipPath:clip,offset:.76},
      {transform:finish,opacity:1,clipPath:'inset(0px 0px 0px 0px round 0px)'}
    ],options);
    frame.style.transformOrigin=cx+'px '+cy+'px';
    const ink=clone.animate([{opacity:1},{offset:.1,opacity:1},{offset:.34,opacity:0},{opacity:0}],options);
    const card=face.animate([{transform:start,opacity:1},{offset:.31,opacity:1},{offset:.56,opacity:0},{transform:finish,opacity:0}],options);
    const backdrop=stack.animate([{opacity:1},{offset:.62,opacity:0},{opacity:0}],options);
    const slabs=document.getElementById('stack-slabs');
    const light=slabs.animate([{opacity:1},{offset:.62,opacity:0},{opacity:0}],options);
    running={animations:[live,ink,card,backdrop,light],face};
    live.onfinish=()=>{if(running?.face===face)endTurn()};
  }
  function finishStack(){
    if(pending==null)return;
    const n=pending;
    pending=null;
    const origin=planeAt(n);
    if(!origin||reduced.matches){frame.hidden=true;return}
    turn(origin,false);
  }
  const active=()=>pane.classList.contains('architecture-open');
  function sync(show, force, previous, flow=false){
    endTurn();
    if(!show || state.operatorId!==pendingOperator)pendingOperator=null;
    const entering=show && !active();
    const fromStack=entering && previous==='iso';
    const origin=fromStack && planeAt(Number(state.layerId.slice(1)));
    if(fromStack)returnPose={id:state.layerId,width:stack.clientWidth,height:stack.clientHeight};
    else if(entering)returnPose=null;
    const returning=active()&&!show&&state.modelCamera==='iso';
    if(returning&&api&&!reduced.matches)pending=layer;
    frame.classList.toggle('rail-only',flow);
    frame.hidden=!show && !flow && pending==null;
    pane.classList.toggle('architecture-open',show);
    if(!show && !flow){
      if(returning){
        const restore=returnPose?.id===state.layerId&&stack.clientWidth===returnPose.width&&stack.clientHeight===returnPose.height;
        returnPose=null;
        return restore;
      }
      return;
    }
    const n=Number(state.layerId.slice(1));
    const changed=n!==layer;
    layer=n;
    if(docModel!==state.modelDoc){
      docModel=state.modelDoc;
      match=wseMatcher(docModel);
    }
    if(!frame.hasAttribute('src')){
      frame.src='architecture/patterns/model-architecture-v41/vendor/patterns/model-architecture-v41/step1.html?guide=architecture&embed=wse&step=1&choice=0&phase=decode&theme='+document.documentElement.dataset.theme;
    }
    api?.sync(changed, entering||force);
    if(show)readout.textContent=Math.round(scale*100)+'%';
    if(origin)turn(origin,true);
  }
  window.mountArchitecture=options=>{
    const {canvas,viewport,guide,stages,refit,zoom,stop}=options;
    const doc=canvas.ownerDocument;
    const sheet=doc.createElement('link');
    sheet.rel='stylesheet';
    sheet.href=new URL('architecture/architecture-frame.css',location.href);
    sheet.onload=()=>{if(active()){refit()}};
    doc.head.append(sheet);
    const css=doc.createElement('style');
    css.textContent=`
      .v41-workspace .v41-zoom-dock{display:none!important}
      .v41-workspace.has-deepseek-guide{--v41-safe-top:139px!important;--v41-safe-bottom:124px!important}
      .layer-frame,.layer-surface{top:102px;bottom:92px;color:var(--atlas-ink);max-width:none;box-sizing:border-box;margin-inline:auto}
      .layer-frame span{color:var(--atlas-muted)}
      .layer-frame strong{font-size:36px}
      .layer-frame .stack-return{margin-right:var(--dial-space,132px);color:inherit;background:color-mix(in srgb,currentColor 9%,transparent)}
      .layer-frame .stack-return svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;pointer-events:none}
      .layer-frame .stack-return:hover{background:color-mix(in srgb,currentColor 15%,transparent)}
      #canvas .case-marker{pointer-events:none}
      #canvas .case-marker rect{fill:#fd5644;fill-opacity:.16;stroke:#fd5644;stroke-width:1.6;vector-effect:non-scaling-stroke}
      #canvas .case-marker circle{fill:#e73928;stroke:none}
      #canvas .case-marker path{fill:none;stroke:white;stroke-width:3;stroke-linecap:round}
      [data-wse-ops],#canvas :is([data-expand],[data-open-op]){cursor:pointer}
      #canvas [data-add-op] .guide-hc-post{display:none}
      #canvas [data-add-op] .residual-circle{pointer-events:all;cursor:pointer}
      #canvas [data-flow-node]:focus:not(:focus-visible){outline:none}
      #canvas :is([data-expand],[data-open-op]){pointer-events:all;color:var(--atlas-ink)}
      #canvas [data-wse-selected] :is([data-expand],[data-open-op]){color:var(--wse-bg)}
      #canvas :is([data-expand],[data-open-op]) circle{fill:currentColor;opacity:.14;stroke:none}
      #canvas :is([data-expand],[data-open-op]):is(:hover,:focus-visible) circle{opacity:.34}
      #canvas :is([data-expand],[data-open-op]) path{stroke:currentColor;stroke-width:2;stroke-linecap:round;fill:none;pointer-events:none}
      #graph [data-wse-selected] .v41-formal-glyph{
        --op-glyph-fill:var(--atlas-ink)!important;--op-glyph-ink:var(--wse-bg)!important;
        --residual-fill:var(--atlas-ink)!important;--residual-ink:var(--wse-bg)!important
      }
      #graph .pto-model-graphviz-edge.is-flow-hover:not([data-edge^="hit:"]),
      #graph .pto-dv4-mhc-bundle-line.is-flow-hover{stroke:var(--atlas-ink)!important}
      [data-wse-selected]>rect:first-of-type{fill:var(--atlas-ink)}
      [data-wse-selected]:has(>rect)>text{fill:var(--wse-bg)}
      :root[data-theme=light] .layer-surface{background:#e6e8ec}
      :root[data-theme=light] #graph .v4-report-residual-label{fill:#255c78!important}
      :root[data-theme=light] #graph .pto-dv4-mhc-bundle-line:not(.guide-related-edge){stroke:#74899e}
      :root[data-theme=light] #graph .pto-model-graphviz-edge:not(.guide-related-edge,[data-edge^="hit:"],.is-flow-hover){stroke:#838995}
      :root[data-theme=light] .has-deepseek-guide #graph.v41-guide-graph .pto-model-graphviz-cluster>rect:first-child{filter:none!important;fill-opacity:.77!important}
      .no-deps [data-edge]{visibility:hidden}
      @media(max-width:760px){.layer-frame,.layer-surface{bottom:126px}.layer-frame strong{font-size:27px}.layer-frame span{font-size:12px}}
    `;
    doc.head.append(css);
    const railEl=doc.querySelector('.deepseek-guide-transport');
    const railTheme=doc.createElement('style');
    railTheme.textContent=`
      :host([data-light]) #stage-labels button:not(.active){color:#646467!important}
      :host([data-light]) #stage-labels button.active{color:#141417!important}
      :host([data-light]) #stage-labels::before{background:#c5c5c8}
    `;
    railEl.shadowRoot.append(railTheme);
    const title=doc.createElement('section');
    title.className='layer-frame';
    title.innerHTML='<strong></strong><span></span><button class="stack-return" title="返回整网" aria-label="返回整网"></button>';
    // A <use> in this iframe cannot resolve the host's symbol fragment.
    const returnButton=title.querySelector('button');
    const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    icon.append(doc.importNode(document.querySelector('#ui-close path'),true));
    returnButton.append(icon);
    returnButton.onclick=close;
    const surface=doc.createElement('div');
    surface.className='layer-surface';
    // Keep the plate behind the graph and the heading above it. Both planes
    // have viewport coordinates so the same camera matrix works for either.
    function plane(child){
      const el=doc.createElement('div');
      el.style.cssText='position:absolute;inset:0;transform-origin:0 0;pointer-events:none';
      el.append(child);
      return el;
    }
    const back=plane(surface),front=plane(title);
    front.style.zIndex='9';
    viewport.prepend(back);
    railEl.after(front);
    let current, selectedNode, scope;
    const opened=new Set();
    const labels={attn:'Attention',moe:'MoE',engram:'Engram'};
    function localOpen(step){
      const next=layer+'/'+step;
      if(next!==scope){opened.clear();selectedNode=null;scope=next}
      return opened;
    }
    function toggleBranch(key){
      hide();stop();
      if(opened.has(key))opened.delete(key);else opened.add(key);
      guide.update();
      settleCamera();refit();
    }
    function drawToggles(){
      if(current?.step>1)return;
      for(const [key,name] of Object.entries(labels)){
        const id='v41/layer/'+layer+'/'+key;
        const expanded=opened.has(key);
        const selector=expanded?'data-cluster-id':'data-node';
        const target=canvas.querySelector('['+selector+'="'+id+'"]:not([data-animation-exit] *)');
        if(!target||target.querySelector('[data-expand]'))continue;
        const button=doc.createElementNS('http://www.w3.org/2000/svg','g');
        const rect=expanded?target.querySelector('rect').getBBox():null;
        const x=expanded?rect.x+rect.width-20:122;
        const y=expanded?rect.y+17:0;
        button.setAttribute('transform','translate('+x+' '+y+')');
        button.setAttribute('role','button');
        button.setAttribute('tabindex','0');
        button.setAttribute('aria-label',(expanded?'收起 ':'展开 ')+name);
        button.setAttribute('aria-expanded',String(expanded));
        button.dataset.expand=key;
        button.innerHTML='<circle r="14"/><path d="M-6 0H6'+(expanded?'':' M0 -6V6')+'"/>';
        target.append(button);
      }
    }
    const tip=doc.createElement('div');
    tip.style.cssText='position:fixed;z-index:90;pointer-events:none;color:white;background:#000d;backdrop-filter:blur(12px);border-radius:8px;font:12px/18px system-ui;padding:6px 10px;max-width:280px';
    tip.hidden=true;
    doc.body.append(tip);
    let timer;
    function hide(){clearTimeout(timer);tip.hidden=true}
    function hint(e){
      hide();
      const el=e.target.closest('[data-open-op],[data-expand],[data-wse-ops],[data-flow-node]');
      if(!el)return;
      timer=setTimeout(()=>{
        const row=el.dataset.addOp || el.dataset.openOp || el.dataset.expand || el.dataset.flowNode ? null:resolve(el),r=el.getBoundingClientRect();
        tip.textContent=!row?(el.dataset.tooltip || el.getAttribute('aria-label')):row.lid+' · '+row.ops.join(' / ')+(row.parts?.length===1?' · '+row.parts[0].name:'')+(row.note?' · '+row.note:'');
        if(el.dataset.hotspot)tip.textContent=row.lid+' · '+el.dataset.hotspot+' · '+el.getAttribute('aria-description');
        tip.hidden=false;
        tip.style.left=Math.max(8,Math.min(r.left+r.width/2-tip.offsetWidth/2,doc.documentElement.clientWidth-tip.offsetWidth-8))+'px';
        tip.style.top=Math.max(8,r.top-tip.offsetHeight-7)+'px';
      },380);
    }
    for(const name of ['pointerover','focusin'])canvas.addEventListener(name,hint);
    for(const name of ['pointerout','pointerdown','focusout','wheel'])canvas.addEventListener(name,hide);
    const rail=installRail({...options,doc,view:()=>current,onSettle:()=>paint()});
    const native=railEl.shadowRoot.querySelector('#stage-labels');
    native.style.setProperty('display','none','important');
    const labelsRoot=doc.createElement('nav');
    labelsRoot.className='depth-nav';
    labelsRoot.setAttribute('aria-label','计算层级与观察视角');
    native.after(labelsRoot);
    const inlineId=()=>active() && state.openOps.size===1 && state.frontDataMode!=='all' ? [...state.openOps][0] : null;
    const inFlow=()=>frame.classList.contains('rail-only') || !!inlineId();
    function go(stage, {keepSelection=false}={}){
      stop();
      if(!keepSelection)returnToStage(true);
      selectedNode=null;
      // Both module shortcuts expand the current Block. The standalone
      // guide's stage 4 starts at Y and would discard the attention path.
      const branch=stage===2?'attn':stage===4?'moe':null;
      const base=branch?1:stage;
      options.settle(base);
      localOpen(base);
      opened.clear();
      if(branch)opened.add(branch);
      guide.update();
      settleCamera();
      refit();
      paint();
    }
    const names=['单层架构','Block','Attention','KV 缓存','MoE','层输入','层输出'];
    // Keep chapter targets mounted, including during guide scrubbing.
    function heading(text){
      const h=doc.createElement('div');
      h.textContent=text;
      labelsRoot.append(h);
      return h;
    }
    function item(key,label,action){
      const b=doc.createElement('button');
      b.type='button';
      b.textContent=label;
      b.dataset.level=key;
      b.onclick=action;
      labelsRoot.append(b);
      return b;
    }
    heading('计算层级');
    for(const i of [0,1,2,4])item(i,names[i],()=>go(i));
    const marker=doc.createElement('i');
    marker.setAttribute('aria-hidden','true');
    labelsRoot.append(marker);
    function alignMarker(){
      const active=labelsRoot.querySelector('[aria-current]');
      marker.hidden=!active;
      if(active)marker.style.transform='translateY('+(active.offsetTop+active.offsetHeight/2-8)+'px)';
    }
    function updateBranch(){
      const module=opened.has('attn')!==opened.has('moe')?(opened.has('attn')?2:4):null;
      const selected=String(module??({3:2,5:0,6:0})[guide.state.step]??guide.state.step);
      for(const b of labelsRoot.querySelectorAll('button')){
        if(b.dataset.level===selected)b.setAttribute('aria-current','location');
        else b.removeAttribute('aria-current');
      }
      clipRail();
    }
    let drag;
    labelsRoot.onpointerdown=e=>{
      const b=e.target.closest('button');
      if(!b||e.button!==0)return;
      drag={y:e.clientY,id:e.pointerId};
      b.setPointerCapture(e.pointerId);
    };
    labelsRoot.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId||(!drag.moved&&Math.abs(e.clientY-drag.y)<4))return;
      drag.moved=true;
      const buttons=[...labelsRoot.querySelectorAll('button:not([hidden])')];
      const distance=b=>Math.abs(b.getBoundingClientRect().top+b.offsetHeight/2-e.clientY);
      if(!inFlow() && !state.operatorId){
        const start=buttons[0].getBoundingClientRect(), pitch=buttons[1].getBoundingClientRect().top-start.top;
        const pos=(e.clientY-start.top-start.height/2)/pitch;
        if(pos<=2 && guide.state.step<=2){
          const segment=pos<1?0:1;
          const begin=drag.segment!==segment;
          drag.scrubbing=true;
          drag.segment=segment;
          options.scrub(segment,Math.min(1,Math.max(0,pos-segment)),begin);
        }
      }
      drag.target=buttons.reduce((a,b)=>distance(a)<distance(b)?a:b);
      buttons.forEach(b=>b.toggleAttribute('data-preview',b===drag.target));
    };
    labelsRoot.onpointercancel=()=>{
      drag?.target?.removeAttribute('data-preview');
      if(drag?.scrubbing)options.settle(guide.state.step);
      drag=null;
    };
    labelsRoot.onpointerup=()=>{
      const target=drag?.target;
      labelsRoot.onpointercancel();
      if(target){
        labelsRoot.addEventListener('click',e=>{if(e.detail)e.stopImmediatePropagation()},{capture:true,once:true});
        setTimeout(()=>target.click(),0);
      }
    };
    labelsRoot.onkeydown=e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key)||!e.target.matches('button'))return;
      e.preventDefault();
      const buttons=[...labelsRoot.querySelectorAll('button:not([hidden])')];
      const next=buttons[buttons.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)];
      if(next){next.click();labelsRoot.querySelector('[aria-current]')?.focus()}
    };
    function clipRail(){
      alignMarker();
      const box=labelsRoot.getBoundingClientRect();
      frame.style.setProperty('--rail-clip','inset('+box.top+'px '+Math.max(0,frame.clientWidth-box.right)+'px '+Math.max(0,frame.clientHeight-box.bottom)+'px '+box.left+'px)');
    }
    const observer=new ResizeObserver(clipRail);
    observer.observe(labelsRoot);
    observer.observe(railEl);
    // Some guide glyphs describe a whole computation, with no independent WSE step.
    function resolve(el){
      const row=match(el,false);
      const key=row.id.split('/attn/')[1];
      const available=docModel.families[row.family]?.operators||[];
      const index=available.find(id=>['li','qw2','reindex'].includes(id));
      const cache=available.find(id=>['c1','c2'].includes(id));
      const entry={
        window:['window'],rotate:[cache], 'index/key':[index,3], 'index/cache':[index,3],
        'index/weight':[index], 'index/mask':[index], 'index/candidate':['li',4],
        'index/candidate_mask':[index], 'index/filter':[index]
      }[key];
      if(row.ops.length||!entry||!available.includes(entry[0]))return row;
      const [op,step]=entry;
      return {...row,ops:[op],parts:step==null?[]:[docModel.operators[op].steps[step]],
        note:step==null?'此节点归入 '+op+'，WSE 未单列同名步骤。':''};
    }
    // Resolve the case independently of hover, selection and the swimlane's current operator.
    function branchFor(op){
      const key = ['router','shared','routed'].includes(op) ? 'moe' : op==='engram' ? 'engram'
        : ['window','swa','c2','c1','qw2','li','reindex','reuse2','reuse1','sparse_build','sparse_reuse','wo'].includes(op) ? 'attn' : null;
      if(!key)return null;
      return {key,expanded:opened.has(key),toggle(){
        if(current.step>1)options.settle(0);
        toggleBranch(key);
      }};
    }
    function toggleAll(){
      if(current.step>1)options.settle(0);
      if(opened.size)opened.clear();
      else for(const button of canvas.querySelectorAll('[data-expand]'))opened.add(button.dataset.expand);
      hide();stop();guide.update();settleCamera();refit();
    }
    function hotBranch(){
      const c=state.anomalyCase;
      if(!c || c.layerId!=='L'+layer)return null;
      return branchFor(c.operatorId);
    }
    function paintHotspot(){
      const branch=hotBranch(),c=state.anomalyCase;
      let target;
      if(branch){
        const base='v41/layer/'+layer+'/'+branch.key;
        const child=branch.key==='moe'?'/experts':'/sparse';
        for(const id of [base+child,base]){
          const node=canvas.querySelector('[data-node="'+id+'"]:not([data-cluster-id],[data-animation-exit] *)');
          if(node?.dataset.wseOps?.split(' ').includes(c.operatorId)){target=node;break}
        }
      }
      for(const old of canvas.querySelectorAll('[data-hotspot]')){
        if(old===target)continue;
        old.removeAttribute('data-hotspot');
        old.removeAttribute('aria-description');
        old.querySelector('.case-marker')?.remove();
      }
      if(!target || target.querySelector('.case-marker'))return;
      const box=target.querySelector(':scope > rect').getBBox();
      const module=target.classList.contains('is-module');
      const marker=doc.createElementNS('http://www.w3.org/2000/svg','g');
      marker.setAttribute('class','case-marker');
      marker.setAttribute('aria-hidden','true');
      const x=module?box.x+52:box.x+box.width-58;
      const y=module?box.y+52:0;
      marker.innerHTML=`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="${module?20:box.height/2}"/>
        <g transform="translate(${x} ${y}) scale(${module?2.6:1})"><circle r="13"/><path d="M0 -6V1 M0 6v.1"/></g>`;
      target.dataset.hotspot=c.operatorId;
      target.setAttribute('aria-description','异常热点 · '+c.title+' · '+c.hotspotCore);
      target.append(marker);
    }
    // Bind only exact ports. Grouped explanatory nodes retain operator navigation.
    function overviewTensor(row) {
      const key = row.id.replace(/^v41\/layer\/\d+\//,'');
      const port = {
        input:row.ops[0]==='engram'?'streams':'residual', middle:'res2', output:'out',
        'attn/shared_kv':'kv', 'attn/shared_indices':'ids', 'attn/cache':'kv',
        'attn/index/positions':'ids', 'attn/index/shared_k':'history',
        'attn/window/cache':'win', 'attn/window/values':'win'
      }[key];
      if (!port) return;
      const layer = state.graph.layers.find(l=>l.id===row.lid);
      const op = layer?.operators.find(o=>o.id===row.ops[0]);
      return op && [...op.inputs,...op.outputs].find(t=>t.port===port);
    }
    let lastSvg,lastBranch='',restoreFlow=()=>{};
    function expandInPlace(best){
      const svg=canvas.querySelector('svg.pto-model-graphviz-svg');
      if(!svg)return;
      const id=inlineId();
      const key=id?[layer,id,selectedNode?.id,state.portOverview,state.frontDataMode].join('/'):'';
      const changed=key!==lastBranch || (id && svg!==lastSvg);
      lastSvg=svg;
      lastBranch=key;
      if(!id){if(changed)refit();return}
      const model=state.graph.layers.find(l=>l.id===state.layerId);
      const op=model?.operators.find(o=>o.id===id);
      if(!op)return;
      const nodes=[...svg.querySelectorAll(':scope > [data-node][transform]')];
      const owners=el=>(el.dataset.wseOps||'').split(' ');
      const anchors=nodes.filter(n=>owners(n).includes(id)&&!n.classList.contains('is-tensor'));
      const anchor=anchors.find(n=>n.dataset.node===selectedNode?.id && selectedNode.op===id && !n.hasAttribute('data-cluster-id') && !n.querySelector('[data-expand]') && !n.dataset.node.endsWith('/norm')) ||
        anchors.find(n=>n.dataset.node.endsWith('/attention/pre')) ||
        (selectedNode?.id?.includes('/ffn/') && anchors.find(n=>n.dataset.node.endsWith('/ffn/pre'))) ||
        anchors.find(n=>n.dataset.node===selectedNode?.id)||anchors[0]||best;
      if(!anchor)return;
      const el=WseAtlasViews.svgEl, matrix=n=>n.transform.baseVal.consolidate()?.matrix;
      const pos=matrix(anchor);
      if(!pos)return;
      const cut=pos.f+(anchor.querySelector('.residual-circle') ? anchor.querySelector(':scope > rect').getBBox() : anchor.getBBox()).height/2;
      const clusters=[...svg.querySelectorAll(':scope > [data-cluster-id] > rect:first-child')];
      const container=clusters.map(r=>r.getBBox()).filter(r=>r.y<cut&&r.y+r.height>cut&&r.x<pos.e&&r.x+r.width>pos.e).sort((a,b)=>b.width-a.width)[0];
      const centre=container ? container.x+container.width/2 : pos.e;
      const x=Math.abs(centre-pos.e)<32 ? pos.e : centre;
      const branch=el('g',{'data-expanded-op':id});
      const graph=el('g');
      branch.append(graph);
      svg.append(branch);
      const {steps,values,hidden}=drawPortFlow(graph,model,state,actions);
      const bounds=graph.getBBox();
      const y=cut+86-bounds.y, bottom=y+bounds.y+bounds.height;
      graph.setAttribute('transform','translate('+x+' '+y+')');
      // A coarse guide may show a normalization step already present in the compiled expansion.
      const norm=state.portOverview!==id && anchor.dataset.node.endsWith('/pre') &&
        anchors.find(n=>n.dataset.node===anchor.dataset.node.slice(0,-3)+'norm');
      const exit=norm||anchor;
      const end=norm?matrix(norm).f+norm.getBBox().height/2:cut;
      const delta=bottom-end;
      const edits=[];
      function set(n,key,value){
        const prev=n.getAttribute(key);
        edits.push(()=>prev===null?n.removeAttribute(key):n.setAttribute(key,prev));
        n.setAttribute(key,value);
      }
      restoreFlow=()=>{branch.remove();for(const undo of edits.reverse())undo();restoreFlow=()=>{}};
      const shift=v=>v>cut+.1?v+delta:v;
      const left=x+bounds.x-20, right=x+(bounds.x+bounds.width)+20;
      const low=hidden?steps:[...values.values()].filter(v=>v.writer);
      const bottomNodes=low.filter(n=>Math.abs(y+(n.y+n.h/2)-bottom)<1);
      const outlet=bottomNodes.find(n=>n.t?.port==='query')||bottomNodes[0];
      const outletX=outlet?x+outlet.x:x;
      // Preserve the native guide and its hit paths. Insert a vertical band at the
      // selected node, stretching only the enclosing groups and passing wires.
      for(const node of nodes){
        const m=matrix(node);
        if(node===norm){set(node,'display','none');continue}
        if(m && m.f>cut)set(node,'transform','translate(0 '+delta+') '+node.getAttribute('transform'));
      }
      for(const rect of svg.querySelectorAll(':scope > [data-cluster-id] > rect')){
        const top=+rect.getAttribute('y'), h=+rect.getAttribute('height');
        if(top>cut)set(rect,'y',top+delta);
        else if(top+h>cut){
          set(rect,'height',h+delta);
          const box=rect.getBBox();
          if(box.x<=pos.e && box.x+box.width>=pos.e){
            set(rect,'x',Math.min(left,box.x));
            set(rect,'width',Math.max(right,box.x+box.width)-Math.min(left,box.x));
          }
        }
      }
      for(const text of svg.querySelectorAll(':scope > text[transform],:scope > [data-cluster-id] text')){
        if(text.hasAttribute('transform')){
          const m=matrix(text);
          if(m?.f>cut)set(text,'transform','translate(0 '+delta+') '+text.getAttribute('transform'));
        }else if(+text.getAttribute('y')>cut)set(text,'y',shift(+text.getAttribute('y')));
      }
      for(const path of svg.querySelectorAll(':scope > path[d],:scope > .pto-dv4-mhc-bundles path[d]')){
        const src=path.dataset.source, dst=path.dataset.target;
        const edge=path.dataset.edge||'';
        if(norm && (src===anchor.dataset.node&&dst===norm.dataset.node||edge.endsWith(anchor.dataset.node+'>'+norm.dataset.node))){
          set(path,'display','none');continue;
        }
        const leaving=src===exit.dataset.node||edge.includes(exit.dataset.node+'>');
        const d=path.getAttribute('d');
        let i=0;
        let changedD=d.replace(/-?\d+(?:\.\d+)?/g,s=>{
          if(i++%2===0)return s;
          if(leaving && Math.abs(+s-end)<.15)return bottom;
          return shift(+s);
        });
        // Carry unrelated vertical edges around the inserted rows, never through a tensor.
        const start=path.getPointAtLength(0), point=path.getPointAtLength(path.getTotalLength());
        // Residual lanes enter HC Post horizontally. Move only the outer rail,
        // preserving each lane's offset and the original circle intersection.
        if(path.dataset.reportResidual==='true' && path.hasAttribute('data-stream') && start.y<=cut && point.y>cut){
          const rail=path.getBBox().x;
          const offset=start.y-matrix(nodes.find(n=>n.dataset.node===src)).f;
          const outer=Math.min(rail,left-14+offset);
          const targetY=shift(point.y);
          changedD='M '+start.x+' '+start.y+' L '+outer+' '+start.y+' L '+outer+' '+targetY+' L '+point.x+' '+targetY;
        }else if(!leaving && start.y<=cut && point.y>cut && path.getBBox().x<right && path.getBBox().x+path.getBBox().width>left){
          const outer=start.x<x?left-14:right+14;
          const by=Math.min(cut+9,start.y+12);
          const ey=shift(point.y)-12;
          changedD=portPath([[start.x,start.y],[start.x,by],[outer,by],[outer,ey],[point.x,ey],[point.x,shift(point.y)]]);
        }
        if(leaving && point.y<=cut && Math.abs(point.y-pos.f)<1){
          const outer=point.x<pos.e?left-12:right+12;
          changedD=portPath([[outletX,bottom],[outletX,bottom+12],[outer,bottom+12],[outer,cut+8],[point.x,cut+8],[point.x,point.y]]);
        }
        if(leaving && Math.abs(start.y-end)<.15 && Math.abs(outletX-start.x)>.2){
          const targetY=shift(point.y);
          set(path,'d',portPath([[outletX,bottom],[outletX,bottom+12],[point.x,bottom+12],[point.x,targetY]]));
        }else if(d!==changedD)set(path,'d',changedD);
      }
      const wire=(points,tid)=>branch.prepend(el('path',{d:portPath(points),fill:'none',stroke:'var(--v4-report-wire,#777c84)',
        'stroke-width':1.4,'marker-end':'url(#port-tip)','data-flow-link':tid,'pointer-events':'none'}));
      const topOf=n=>y+(n.y-n.h/2), bottomOf=n=>y+(n.y+n.h/2);
      const ins=hidden?steps.filter(s=>s.rank===1):[...values.values()].filter(v=>!v.writer && v.rank===0);
      for(const entry of ins){
        const to=x+entry.x;
        wire([[pos.e,cut],[pos.e,cut+12],[x,cut+12],[x,cut+66],[to,cut+66],[to,topOf(entry)]],entry.t?.id||id);
      }
      const info=el('g',{role:'button',tabindex:0,'aria-label':'收起子图','data-collapse-flow':id});
      info.style.cursor='pointer';
      info.append(el('rect',{x:x-214,y:cut+20,width:428,height:30,rx:15,fill:'var(--wse-bg)'}));
      const label=el('text',{x,y:cut+40,'text-anchor':'middle',fill:'var(--atlas-ink)','font-size':14,'font-weight':550});
      label.textContent='−  '+op.name+' · '+operatorStats(model,[op]);
      info.append(label);
      info.onclick=()=>returnToStage(false);
      info.onkeydown=e=>{if(['Enter',' '].includes(e.key))info.onclick()};
      branch.append(info);
      // Extra outputs can bypass the next block. Resolve the actual consumer by
      // compiled input ID, then follow the outer rail to its native glyph.
      const box=svg.getBBox();
      const outlets=[...values.values()].filter(v=>v.writer&&!v.readers.length);
      for(const v of hidden?[]:outlets){
        if(v===outlet)continue;
        const consumer=model.operators.find(o=>o.id!==id&&o.inputs.some(t=>t.id===v.t.id));
        const dest=consumer&&nodes.find(n=>owners(n).includes(consumer.id)&&!n.classList.contains('is-tensor')&&matrix(n)?.f>bottom);
        if(!dest)continue;
        const m=matrix(dest);
        const destRight=m.e+dest.getBBox().x+dest.getBBox().width;
        const portX=dest.querySelector('.residual-circle')?m.e+dest.querySelector(':scope > rect').getBBox().width/2:destRight;
        if(dest.querySelector('.guide-hc-post'))set(dest,'data-side-input','');
        const sx=x+v.x,sy=bottomOf(v),lane=box.x+box.width+20;
        wire([[sx,sy],[sx,sy+10],[lane,sy+10],[lane,m.f],[portX,m.f]],v.t.id);
      }
      if(changed)refit();
    }
    function paint(){
      restoreFlow();
      updateBranch();
      title.querySelector('strong').textContent=String(layer).padStart(2,'0');
      title.querySelector('span').textContent=(layer<20?'Causal Encoder':'Decoder')+' · '+docModel.layers.find(l=>l.id==='L'+layer).family;
      // Reindex reads supplied history. Only the candidate pool and compressed KV are bound to L20.
      for(const edge of canvas.querySelectorAll('[data-edge*="/index/cache>"][data-edge$="/index/shared_k"]'))edge.style.display='none';
      let best=null,score=0;
      for(const el of canvas.querySelectorAll('[data-node]:not([data-cluster-id],[data-animation-exit] *)')){
        const row=resolve(el);
        if(row.id.startsWith('view/reference/')&&row.id.endsWith('/index/cache')){
          el.style.display='none';
          continue;
        }
        if(!row.ops.length)continue;
        el.dataset.wseOps=row.ops.join(' ');
        el.dataset.wseLayer=row.lid;
        const tensor=el.classList.contains('is-tensor') && overviewTensor(row);
        if (tensor) el.dataset.wseTensor=tensor.id;
        else delete el.dataset.wseTensor;
        el.removeAttribute('data-wse-selected');
        el.setAttribute('aria-pressed','false');
        if(row.lid===state.layerId && row.ops.includes(state.operatorId)){
          const step=docModel.operators[state.operatorId].steps[state.stepIndex];
          const exact=selectedNode?.id===row.id && selectedNode.op===state.operatorId && selectedNode.step===state.stepIndex;
          const rank=tensor && tensor.id===state.tensorId?12:exact?10:step && row.parts?.includes(step)?8:
            el.classList.contains('is-tensor')?0:row.ops.length>1?1:row.parts?.length?2:3;
          if(rank>score){best=el;score=rank}
        }
        el.setAttribute('role','button');
        el.setAttribute('tabindex','0');
      }
      best?.setAttribute('data-wse-selected','');
      best?.setAttribute('aria-pressed','true');
      drawToggles();
      paintHotspot();
      expandInPlace(best);
      drawOperatorInfo();
    }
    // Same non-task classification as ff22d32 track-a-data.js (no capture span).
    function bottleneck(op){
      if (window.WseTrackA?.getOpBottleneck) {
        const r=window.WseTrackA.getOpBottleneck(null,op,null);
        return [r.code+'·'+r.label,r.color,r.lightColor];
      }
      if(['wo','reuse1','reuse2','sparse_reuse'].includes(op.id))return ['T·搬运','#fbbf24','#d97706'];
      if(['router','exit'].includes(op.id))return ['S·同步','#c084fc','#9333ea'];
      if(!op.flops || ['pre','residual','swa','reindex','engram'].includes(op.id))return ['M·访存','#4ade80','#16a34a'];
      return ['C·算力','#38bdf8','#0284c7'];
    }
    function operatorStats(model,ops){
      const cores=new Set(ops.flatMap(op=>WseAtlasEngine.placementOf(state.deployDoc,model.id,op.id)));
      const count=ops.reduce((sum,o)=>sum+o.steps.length,0);
      const flops=ops.reduce((sum,o)=>sum+(o.flops||0),0);
      const delta=state.showDiffOverlay && ops.length===1 && window.WseTrackA.getOpDelta(state,model,ops[0]);
      if(delta?.changed)return 'Δ 估算耗时 '+(delta.latPct>0?'+':'')+delta.latPct.toFixed(1)+'% · '+count+' steps';
      return count+' steps · '+(cores.size?cores.size+' cores':'logical')+
        (flops?' · '+WseAtlasEngine.formatFlops(flops):'')+(cores.has(state.focusCore)?' · 含 '+state.focusCore:'');
    }
    function drawBottleneck(parent,op,x,y,selected=false){
      const svg=WseAtlasViews.svgEl;
      const [label,dark,light]=bottleneck(op);
      const lightSurface=(doc.documentElement.dataset.theme==='light')!==selected;
      const tag=svg('g',{'data-bottleneck':op.id,fill:lightSurface?light:dark,transform:'translate('+x+' '+y+')'});
      tag.append(svg('rect',{x:0,y:-9,width:46,height:18,rx:6,opacity:.17}));
      const caption=svg('text',{x:23,y:4,'text-anchor':'middle','font-size':11,'font-weight':650});
      caption.textContent=label;
      tag.append(caption);parent.append(tag);
    }
    function drawOperatorInfo(){
      const svg=WseAtlasViews.svgEl;
      canvas.querySelectorAll('[data-op-info],[data-open-op]').forEach(n=>n.remove());
      for(const n of canvas.querySelectorAll('.is-op[data-wse-ops]:not([data-animation-exit] *)')){
        const model=state.graph.layers.find(l=>l.id===n.dataset.wseLayer);
        const ids=n.dataset.wseOps.split(' ');
        const ops=model?.operators.filter(o=>ids.includes(o.id));
        const title=n.querySelector('.v41-formal-glyph text, .guide-hc-post');
        if(!ops?.length || !title)continue;
        const post=title.classList.contains('guide-hc-post');
        const projection=!!n.querySelector('[data-op-surface="projection"]');
        const left=projection?-83:-96;
        const right=projection?83:96;
        const ink=n.hasAttribute('data-wse-selected')?'var(--wse-bg)':'var(--atlas-ink)';
        const info=svg('g',{'data-op-info':'','pointer-events':'none',fill:ink});
        if(post){
          const op=ops[0],open=inlineId()===op.id;
          n.dataset.addOp=op.id;
          n.setAttribute('aria-expanded',String(open));
          n.setAttribute('aria-label',(open?'收起 ':'展开 ')+'HC Post · '+op.name);
          n.dataset.tooltip=n.getAttribute('aria-label')+' · '+operatorStats(model,ops);
          drawBottleneck(info,op,28,n.hasAttribute('data-side-input')?-14:0);
          n.append(info);
          continue;
        }
        const stats=svg('text',{x:left,y:14,'font-size':11.5,'font-family':'system-ui,sans-serif','font-variant-numeric':'tabular-nums',opacity:.84,'data-op-stats':''});
        stats.textContent=operatorStats(model,ops);
        info.append(stats);
        n.append(info);
        if(!n.dataset.hotspot)n.setAttribute('aria-description',stats.textContent);
        // Some projection names arrive as two independently positioned lines.
        const lines=title.querySelectorAll('tspan');
        if(lines.length)title.textContent=Array.from(lines,t=>t.textContent.trim()).join(' ');
        const origin=WseOpLayout.width/2;
        WseOpLayout.lines(title,stats,left+origin,right+origin,ops.length===1);
        stats.setAttribute('transform','translate('+(-origin)+' -24)');
        if(ops.length===1)drawBottleneck(info,ops[0],right-46,-8,n.hasAttribute('data-wse-selected'));
        if(n.querySelector('[data-expand]') || ops.length!==1 || !ops[0].steps.length)continue;
        const op=ops[0],open=inlineId()===op.id;
        const plus=svg('g',{'data-open-op':op.id,role:'button',tabindex:0,'aria-expanded':String(open),
          'aria-label':(open?'收起 ':'展开 ')+op.name,transform:'translate('+(right+21)+' 0)'},
          '<circle r="14"/><path d="M-6 0H6'+(open?'':' M0 -6V6')+'"/>');
        plus.dataset.tooltip=plus.getAttribute('aria-label')+' · '+op.steps.length+' 个步骤';
        n.append(plus);
      }
    }
    function choose(e){
      if(e.defaultPrevented||e.type==='keydown'&&!['Enter',' '].includes(e.key))return;
      const el=e.target.closest('[data-expand],[data-wse-ops]');
      if(!el||el.closest('[data-animation-exit]'))return;
      e.preventDefault();e.stopPropagation();
      stop();
      const toggle=e.target.closest('[data-open-op],[data-add-op]');
      if(toggle){
        const id=toggle.dataset.openOp || toggle.dataset.addOp;
        if(inlineId()===id){returnToStage(false);return}
        selectedNode={id:el.dataset.node,op:id,step:null};
        state.architectureGroup={lid:el.dataset.wseLayer,ids:[id]};
        openBranch(id);return;
      }
      if(e.target.closest('[data-fold-op]')){returnToStage(false);return}
      if(el.dataset.expand){toggleBranch(el.dataset.expand);return}
      const row=resolve(el);
      if(el.dataset.hotspot)row.ops=[el.dataset.hotspot,...row.ops.filter(op=>op!==el.dataset.hotspot)];
      const step=row.parts?.length===1?docModel.operators[row.ops[0]].steps.indexOf(row.parts[0]):null;
      selectedNode={id:row.id,op:row.ops[0],step};
      pick(row.lid,row.ops,step,el.dataset.wseTensor);
    }
    bindCanvasDeselect(viewport,actions.onBlank);
    canvas.addEventListener('click',choose,true);
    canvas.addEventListener('keydown',choose,true);
    doc.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.defaultPrevented)return;
      if(state.opInspectorOpen)document.getElementById('btn-close-op-panel')?.click();
      else close();
    });
    function style(){
      const root=doc.documentElement;
      if(root.dataset.theme!==document.documentElement.dataset.theme)doc.getElementById('theme').click();
      railEl.toggleAttribute('data-light',root.dataset.theme==='light');
      root.classList.toggle('no-deps',!state.showDeps);
      const vars=getComputedStyle(pane);
      for(const [key,name] of [['--wse-bg','--bg'],['--atlas-ink','--ink'],['--atlas-muted','--muted'],['--wse-ep','--wse-ep']])
        root.style.setProperty(key,vars.getPropertyValue(name));
    }
    // Fit the rendered geometry, excluding the empty margins of its SVG viewBox.
    // The title and plate share a tight fit rectangle; only the viewport clips.
    const inspector=document.getElementById('op-inspector');
    const detail=document.getElementById('architecture-detail');
    const insets=()=>[inspector.offsetWidth,inlineId()?52:detail.offsetHeight].join('/');
    let lastInsets;
    function fitScene(width,height,aside){
      lastInsets=insets();
      if(inspector.offsetWidth)width-=inspector.offsetWidth+28;
      if(inlineId())height-=52;else if(detail.offsetHeight)height-=detail.offsetHeight+12;
      aside=Math.min(aside,Math.max(0,width-220));
      const svg=canvas.querySelector('svg.pto-model-graphviz-svg');
      if(!svg||!width||!height)return;
      // Measure final node positions, excluding the outgoing branch.
      let box;
      if(svg.querySelector('[data-animation-exit]')){
        const target=svg.cloneNode(true);
        target.querySelectorAll('[data-animation-exit]').forEach(el=>el.remove());
        target.style.cssText+=';visibility:hidden;position:absolute;pointer-events:none';
        svg.after(target);
        try{box=target.getBBox()}finally{target.remove()}
      }else box=svg.getBBox();
      if(!box.width||!box.height)return;
      const compact=width<=760;
      const gap=compact?10:16;
      const pad=compact?14:24;
      const head=compact?54:70;
      const top=height<600?80:102;
      const bottom=compact?126:92;
      const maxW=Math.max(1,Math.min(inlineId()?Infinity:860,width-aside-gap*2));
      const maxH=Math.max(1,height-top-bottom);
      const zoom=Math.max(.035,Math.min((maxW-2*pad)/box.width,(maxH-head-pad)/box.height,1.25));
      const w=Math.min(maxW,Math.max(300,box.width*zoom+pad*2));
      const h=box.height*zoom+head+pad;
      const left=(width+aside-w)/2, y=top+(maxH-h)/2;
      for(const node of [surface,title]){
        Object.assign(node.style,{inset:'auto',left:left+'px',top:y+'px',width:w+'px',height:h+'px',margin:'0'});
      }
      const dial=width<460?0:y<(compact?204:235)?Math.max(0,(compact?112:144)-(width-left-w)):0;
      title.style.setProperty('--dial-space',dial+'px');
      return {zoom,x:left+w/2-(box.x+box.width/2)*zoom,y:y+head-box.y*zoom};
    }
    // Manual navigation and a new layer supersede any pending guide camera tween.
    function settleCamera(){
      for(const animation of canvas.getAnimations())animation.cancel();
    }
    viewport.addEventListener('wheel',settleCamera,{capture:true,passive:true});
    viewport.addEventListener('pointerdown',settleCamera,true);
    let shownCase;
    api={go,surface,branchFor,toggleAll,expandedCount:()=>opened.size,sync(changed,fit){
      style();
      doc.documentElement.classList.toggle('show-rail-only',frame.classList.contains('rail-only'));
      if(shownCase!==state.anomalyCase){
        hide();
        shownCase=state.anomalyCase;
        if(shownCase && current?.step>1)options.settle(0);
      }
      if(changed){rail.finish();stop();guide.update();stop();settleCamera()}
      if(state.clearingSelection)lastInsets=insets();
      else if(fit||changed||lastInsets!==insets())refit();
      paint();
      if(frame.classList.contains('rail-only'))clipRail();
    },zoom(k){settleCamera();zoom(k)},refit(){settleCamera();refit()}};
    new ResizeObserver(()=>{if(viewport.clientWidth&&active()){refit()}}).observe(viewport);
    style();
    return {
      fitScene,localOpen,
      selectedLayer:()=>layer,
      ready(){
        api.sync(false,true);
        if(pendingOperator)revealOperator(pendingOperator);
        pendingOperator=null;
      },
      scale(k,x,y){
        scale=k;
        back.style.transform=front.style.transform=`matrix(${k},0,0,${k},${x},${y})`;
        if(active())readout.textContent=Math.round(k*100)+'%';
      },
      draw(view){hide();current=view;rail.placeThumb(view.step);paint()}
    };
  };
  return {revealOperator,go:i=>api?.go(i),operator:id=>openBranch(id,true),sync,finishStack,active,railWidth:()=>frame.clientWidth<=510?64:158,branchFor:op=>api?.branchFor(op),toggleAll:()=>api?.toggleAll(),expandedCount:()=>api?.expandedCount()||0,zoom:k=>api?.zoom(k),fit:()=>api?.refit()};
}
