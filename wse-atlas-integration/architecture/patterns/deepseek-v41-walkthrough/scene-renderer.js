// Graphviz supplies the geometry and formal glyphs; Training Graph patches the live SVG by ID.
(function (global) {
  'use strict';
  const svgNS='http://www.w3.org/2000/svg';
  const motion={duration:500,easing:'cubic-bezier(.2,.7,.2,1)'};
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keyOf=el=>el.dataset.nodeId || el.dataset.clusterId;
  let previous, live, camera;
  function position(item) {
    return item.members || item.nodes ? {x:item.x+item.width/2,y:item.y+item.height/2} : item;
  }
  function anchor(id, lookup) {
    for(let key=id;key;key=key.slice(0,Math.max(0,key.lastIndexOf('/')))) {
      if(lookup.has(key)) return position(lookup.get(key));
    }
    return null;
  }
  function applyGlyphs(scratch,svg,graph,view) {
    for(const node of graph.nodes.filter(n=>n.valueVariant || n.atlasMoe)) {
      const el=svg.querySelector('[data-node-id="'+CSS.escape(node.id)+'"]');
      if(node.atlasMoe) {
        const hit=el.querySelector(':scope > rect');
        hit.style.opacity='0';
        el.querySelectorAll(':scope > text,.v41-formal-glyph').forEach(child=>child.remove());
        el.insertAdjacentHTML('beforeend',DeepSeekAtlasMoe.render(view.expertPage || 0, node.expertConfig));
      } else {
        const glyph=el.querySelector('.v41-formal-glyph');
        if(!glyph) continue;
        glyph.replaceChildren();
        const template=global.frameElement?.id==='architecture-frame' && global.parent.WseTensorNode;
        if(template){
          template.append(glyph,{variant:node.valueVariant,id:node.id,width:node.width,
            label:node.tensorName,metadata:node.tensorDetail});
          continue;
        }
        PtoInferenceValueGlyph.append(glyph,{
          variant:node.valueVariant, id:node.id, width:node.width, height:node.height,
          label:[node.tensorName,node.tensorDetail].filter(Boolean).join(' · '),
        });
      }
    }
    for(const el of svg.querySelectorAll('[data-residual-variant]')) {
      const group=el.closest('[data-node-id]');
      if(!graph.nodes.some(n=>n.id===group?.dataset.nodeId && n.label?.includes('HC Post')))continue;
      const caption=document.createElementNS(svgNS,'text');
      caption.setAttribute('class','guide-hc-post');caption.setAttribute('x',30);caption.setAttribute('y',5);
      caption.textContent='HC Post'; group.append(caption);
    }
    PtoDv4ArchitecturePattern.decorateFrontGraph(scratch,graph);
    const bundles=graph.edges.filter(e=>e.bundlePath);
    const paths=svg.querySelectorAll('.pto-dv4-mhc-bundle-line');
    paths.forEach((path,i)=>{
      const edge=bundles[Math.floor(i/4)],lane=i%4;
      path.dataset.stream=lane;path.dataset.source=edge.source;path.dataset.target=edge.target;
      path.dataset.reportResidual=String(edge.semanticEdgeType==='residual');
      // The sidecar uses square ports; trim the merge ends to the actual circle.
      const from=graph.nodes.find(n=>n.id===edge.source),to=graph.nodes.find(n=>n.id===edge.target);
      const adjust=(n,port)=>{
        const r=n.height/2,delta=port-n.y;
        return n.x-Math.sqrt(Math.max(0,r*r-delta*delta));
      };
      if(to.residualVariant && edge.semanticEdgeType==='residual'){
        path.setAttribute('d',path.getAttribute('d').replace(/L ([^ ]+) ([^ ]+)$/,(_,x,y)=>'L '+adjust(to,Number(y))+' '+y));
      } else if(from.residualVariant && edge.sourcePoint.x===from.x){
        path.setAttribute('d',path.getAttribute('d').replace(/^M ([^ ]+) ([^ ]+)/,(_,x,y)=>{
          const dx=Number(x)-from.x,r=from.height/2;
          return 'M '+x+' '+(from.y+Math.sqrt(Math.max(0,r*r-dx*dx)));
        }));
      }
    });
    const marker=document.createElementNS(svgNS,'marker');
    marker.id='atlas-guide-arrow';
    for(const [k,v] of Object.entries({viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:5,markerHeight:5,orient:'auto'}))marker.setAttribute(k,v);
    marker.innerHTML='<path d="M0 0L10 5L0 10" fill="none" stroke="context-stroke" stroke-width="1.4"/>';
    svg.querySelector('defs').append(marker);
  }
  function draw(canvas,graph,view,state,data,inspect,transition,decorateScene) {
    const scratch=document.createElement('div');
    const svg=PtoModelGraphvizPattern.render(scratch,graph,{width:graph.width,height:graph.height,
      ariaLabel:graph.metadata.ariaLabel || 'DeepSeek V4.1-Flash 渐进架构图',reportOverlays:false,performanceHeatmap:{enabled:false},
      colormap:PtoModelGraphvizPattern.modelArchitectureColormap(graph,{theme:state.theme}),
      edgeRouting:'orthogonal',edgeCornerRadius:10,edgeMarkerSize:6});
    PtoV41Decorate(scratch,graph);
    PtoV41InformationLayers.decorate(scratch,graph,data,state.infoLayers);
    applyGlyphs(scratch,svg,graph,view);
    decorateScene?.(svg,graph);
    DeepSeekArchitectureGuide.decorate(scratch,graph,view);
    for(const el of svg.querySelectorAll('[data-node-id],[data-cluster-id]')) {
      const id=keyOf(el);
      el.dataset.node=id; el.setAttribute('tabindex','0');el.setAttribute('role','button');
      el.setAttribute('aria-label',graph.nodes.find(n=>n.id===id)?.label || graph.clusters.find(c=>c.id===id)?.label || id);
      if(id===state.selected) el.classList.add('is-model-selected');
    }
    for(const el of svg.querySelectorAll('path[data-source][data-target]')) {
      el.dataset.edge=el.dataset.source+'>'+el.dataset.target+(el.dataset.stream===undefined?'':'/stream/'+el.dataset.stream);
      if(el.previousElementSibling?.classList.contains('v4-flow-hit')) el.previousElementSibling.dataset.edge='hit:'+el.dataset.edge;
    }
    for(const e of graph.edges.filter(e=>e.residualLabel)) {
      const t=document.createElementNS(svgNS,'text'), p=e.residualLabel;
      t.dataset.edge='label:'+e.source+'>'+e.target;
      t.setAttribute('class','v4-report-residual-label');t.setAttribute('transform','translate('+p.x+' '+p.y+') rotate(-90)');
      t.setAttribute('text-anchor','middle');t.setAttribute('pointer-events','none');t.textContent=p.text;svg.append(t);
    }
    for(const e of graph.edges.filter(edge=>edge.mixOutput)) {
      const line=svg.querySelector('.pto-model-graphviz-edge[data-source="'+CSS.escape(e.source)+'"][data-target="'+CSS.escape(e.target)+'"]');
      if(line) line.classList.add('guide-mix-output');
      const t=document.createElementNS(svgNS,'text');
      t.dataset.edge='label:'+e.source+'>'+e.target;
      t.setAttribute('class','guide-mix-caption');
      t.setAttribute('x',e.mixCaption.x); t.setAttribute('y',e.mixCaption.y);
      t.textContent=e.mixCaption.text;svg.append(t);
    }
    const items=new Map([...graph.clusters,...graph.nodes].map(n=>[n.id,n]));
    const animate=transition && previous && live?.isConnected && !reduced();
    const exits=[];
    if(!live?.isConnected) {
      live=document.createElementNS(svgNS,'svg'); canvas.replaceChildren(live);
      const choose=event=>{
        const inner=event.target.closest('[data-inspect]');
        if(inner){
          event.preventDefault();inspect(inner.dataset.inspect);
          if(inner.dataset.expertId!==undefined) document.getElementById('inspector-title').textContent='E'+inner.dataset.expertId+' · L'+live.dataset.layer+' 路由专家';
          return;
        }
        const selected=event.target.closest('[data-node]');
        if(selected){event.preventDefault();inspect(selected.dataset.node);}
      };
      live.onclick=choose;
      live.onkeydown=e=>{if([' ','Enter'].includes(e.key)) choose(e);};
      live.onpointerover=e=>{
        const id=e.target.closest('[data-node]')?.dataset.node;
        const link=e.target.closest('[data-edge]');
        const endpoints=link?.dataset.edge?.replace(/^hit:/,'').split('>') || [];
        for(const el of live.querySelectorAll('[data-node],[data-source]')) {
          const related=el.dataset.node ? el.dataset.node===id || endpoints.includes(el.dataset.node)
            : id ? [el.dataset.source,el.dataset.target].includes(id) : el.dataset.edge===endpoints.join('>');
          el.classList.toggle('is-flow-hover',related);
        }
      };
      live.onpointerleave=()=>live.querySelectorAll('.is-flow-hover').forEach(el=>el.classList.remove('is-flow-hover'));
    }
    const oldPoints=new Map(),oldPaths=new Map();
    live.querySelectorAll('[data-animation-exit]').forEach(el=>el.remove());
    if(animate) {
      for(const el of live.querySelectorAll('[data-node]')) {
        const id=el.dataset.node, p=position(previous.get(id)), delta=getComputedStyle(el).translate.split(' ').map(parseFloat);
        oldPoints.set(id,{x:p.x+(delta[0]||0),y:p.y+(delta[1]||0)});
        if(!items.has(id)) exits.push(el.cloneNode(true));
      }
      for(const el of live.querySelectorAll('path[data-source]')) oldPaths.set(el.dataset.edge,el.getAttribute('d'));
    }
    live.getAnimations({subtree:true}).forEach(a=>a.cancel());
    patchGraphElement(live,svg,{unchanged:0,updated:0,reused:0,created:0,removed:0});
    if(animate) {
      for(const el of live.querySelectorAll('[data-node]')) {
        const id=el.dataset.node, item=items.get(id), p=position(item);
        const from=oldPoints.get(id) || anchor(id,previous) ||
          graph.edges.filter(e=>e.target===id).map(e=>oldPoints.get(e.source)).find(Boolean);
        const dx=from?from.x-p.x:0, dy=from?from.y-p.y:0;
        if(!oldPoints.has(id) || dx || dy) el.animate([
          {opacity:oldPoints.has(id)?1:0,translate:dx+'px '+dy+'px'}, {opacity:1,translate:'0px 0px'}],motion);
      }
      const exit=document.createElementNS(svgNS,'g');exit.dataset.animationExit='true';
      exit.setAttribute('aria-hidden','true');exit.setAttribute('pointer-events','none');
      live.append(exit);
      for(const el of exits) {
        const id=el.dataset.node, from=oldPoints.get(id), to=anchor(id,items) || from;
        el.removeAttribute('tabindex');el.removeAttribute('data-node');el.removeAttribute('data-node-id');el.removeAttribute('data-cluster-id');
        exit.append(el);
        el.animate([{opacity:1,translate:'0px 0px'},{opacity:0,translate:(to.x-from.x)+'px '+(to.y-from.y)+'px'}],motion);
      }
      exit.animate([{opacity:1},{opacity:0}],motion).finished.then(()=>exit.remove()).catch(()=>exit.remove());
      for(const el of live.querySelectorAll('path[data-source]')) {
        if(oldPaths.get(el.dataset.edge)===el.getAttribute('d')) continue;
        const len=el.getTotalLength();
        el.animate([{strokeDasharray:len+' '+len,strokeDashoffset:len,opacity:0},{strokeDasharray:len+' '+len,strokeDashoffset:0,opacity:1}],{...motion,duration:620});
      }
    }
    live.dataset.layer=graph.metadata.layer ?? 24;
    previous=items;
  }
  function moveCamera(canvas,from) {
    camera?.cancel();camera=null;
    if(!from || reduced() || from===getComputedStyle(canvas).transform) return;
    const before=new DOMMatrix(from), after=new DOMMatrix(getComputedStyle(canvas).transform);
    const {clientWidth:w,clientHeight:h}=canvas.parentElement;
    const p={x:(w/2-before.e)/before.a,y:(h/2-before.f)/before.a};
    const q={x:(w/2-after.e)/after.a,y:(h/2-after.f)/after.a};
    const distance=Math.abs(p.y-q.y);
    const frames=[{transform:from}];
    const longMove=distance*Math.min(before.a,after.a)>h;
    if(longMove) {
      // Show how the previous and next regions join before entering the new detail.
      const scale=Math.min(before.a,after.a,h/(distance+h/Math.min(before.a,after.a)));
      const x=w/2-scale*(p.x+q.x)/2, y=h/2-scale*(p.y+q.y)/2;
      frames.push({offset:.48,transform:'translate('+x+'px,'+y+'px) scale('+scale+')'});
    }
    frames.push({transform:canvas.style.transform});
    camera=canvas.animate(frames,{...motion,duration:longMove?900:motion.duration});
  }
  global.DeepSeekSceneRenderer={draw,moveCamera};
})(window);
