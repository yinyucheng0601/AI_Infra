// Keep the model overview intact. The expanded view uses only compiled WSE ports.
function renderArchitectureDetail(el, layer, state, actions, flow) {
  const op = layer.operators.find(o => o.id === state.operatorId);
  const id = state.tensorId;
  const valid = flow && id && op && state.frontDataMode !== 'off' &&
    [op, ...op.steps].some(s => [...s.inputs,...s.outputs].some(t => t.id === id));
  el.hidden = !valid;
  el.replaceChildren();
  if (!valid) return;
  const controls = document.createElement('div');
  controls.className = 'detail-action';
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.tensorDrill = id;
  button.textContent = '分析张量 →';
  button.onclick = () => actions.onDrillTensor(id);
  controls.append(button);
  el.append(controls);
}

// A single vertex per compiled tensor ID, including values shared across steps.
function architecturePorts(layer, state) {
  const full = state.frontDataMode === 'all' || state.openOps.size > 1;
  const values = new Map(), steps = [], links = [];
  const value = t => {
    if (!values.has(t.id)) values.set(t.id,{t,rank:Infinity,readers:[]});
    return values.get(t.id);
  };
  for (const op of layer.operators) {
    const expanded = state.openOps.has(op.id) && state.portOverview!==op.id && op.steps.length;
    if (!full && !expanded && state.portOverview!==op.id) continue;
    (expanded ? op.steps : [op]).forEach((step,i)=>{
      const inputs = step.inputs.map(value);
      const rank = Math.max(1,...inputs.map(v=>v.writer ? v.writer.rank+2 : 1));
      const node = {op,step,index:expanded?i:null,rank};
      steps.push(node);
      inputs.forEach(v=>{
        if (!v.writer) v.rank = Math.min(v.rank, rank-1);
        v.readers.push(node);
        links.push([v,node]);
      });
      step.outputs.forEach(t=>{
        const v = value(t);
        v.writer = node;
        v.rank = rank+1;
        links.push([node,v]);
      });
    });
  }
  return {steps,values,links};
}

// Same rounded orthogonal segments and centre ports as the parent architecture.
function portPath(points) {
  const pts=points.filter(([x,y],i)=>!i||x!==points[i-1][0]||y!==points[i-1][1]);
  let d='M'+pts[0].join(' ');
  for(let i=1;i<pts.length-1;i++){
    const [x,y]=pts[i], [ax,ay]=pts[i-1], [bx,by]=pts[i+1];
    const r=Math.min(10,Math.hypot(x-ax,y-ay)/2,Math.hypot(bx-x,by-y)/2);
    d+=' L'+(x+Math.sign(ax-x)*r)+' '+(y+Math.sign(ay-y)*r)+
       ' Q'+x+' '+y+' '+(x+Math.sign(bx-x)*r)+' '+(y+Math.sign(by-y)*r);
  }
  return d+' L'+pts.at(-1).join(' ');
}

function drawPortFlow(world, layer, state, actions) {
  const svg = WseAtlasViews.svgEl;
  const {steps,values,links} = architecturePorts(layer,state);
  const hidden = state.frontDataMode === 'off';
  const current = steps.find(n=>n.index!=null && n.op.id===state.operatorId && n.index===state.stepIndex);
  const direction = v => !current ? '' : v.writer===current ? 'output' : v.readers.includes(current) ? 'input' : '';
  const multiple = new Set(steps.map(n=>n.op.id)).size>1;
  const ref = n => (multiple ? n.op.id+' ' : '')+'#'+(n.index+1);
  for (const v of values.values()) {
    const from = v.writer?.index!=null ? ref(v.writer) : '';
    const to = [...new Set(v.readers.filter(r=>r.index!=null).map(ref))].join(', ');
    v.route = from && to ? from+' → '+to : from ? from+' 输出' : to ? to+' 输入' : '';
  }
  const rows = new Map();
  for (const n of [...steps,...values.values()]) {
    if (hidden && n.t) continue;
    if (!rows.has(n.rank)) rows.set(n.rank,[]);
    n.h = n.t ? WseTensorNode.height : WseOpLayout.height;
    rows.get(n.rank).push(n);
  }
  let right = 0;
  for (const [rank,row] of rows) {
    // Keep a consumed value next to its next step, with terminal outputs outside.
    if (rank%2===0 && row.length>2) {
      const through = row.filter(n=>n.writer && n.readers.length);
      const others = row.filter(n=>!through.includes(n)).sort((a,b)=>Number(!!a.writer)-Number(!!b.writer));
      others.splice(Math.floor(others.length/2),0,...through);
      row.splice(0,row.length,...others);
    }
    row.forEach((n,i)=>{
      n.w = n.t ? WseTensorNode.width(row.length) : WseOpLayout.width;
      n.y = rank*(hidden?48:128);
      n.x = i ? row[i-1].x+row[i-1].w+WseTensorNode.gap : 0;
    });
    const half = (row.at(-1).x+row.at(-1).w)/2;
    row.forEach(n=>n.x+=n.w/2-half);
    right = Math.max(right,half);
  }
  const chosen = state.tensorId;
  const selectedValue = hidden ? null : values.get(chosen);
  const focused = new Set();
  if (current) {
    focused.add(current);
    for (const v of values.values()) if (direction(v)) focused.add(v);
  }
  if (selectedValue) {
    focused.add(selectedValue);
    if (selectedValue.writer) focused.add(selectedValue.writer);
    selectedValue.readers.forEach(reader=>focused.add(reader));
  }
  const edges = hidden ? [...values.values()].flatMap(v=>v.writer?v.readers.map(r=>[v.writer,r]):[]) : links;
  let lane = right;
  const defs = svg('defs');
  defs.innerHTML = '<marker id="port-tip" viewBox="0 0 10 10" refX="8.6" refY="5" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="context-stroke"/></marker>';
  world.append(defs);
  for (const [a,b] of edges) {
    const x=a.x, xx=b.x, y=a.y+a.h/2, yy=b.y-b.h/2;
    const skip = b.rank-a.rank > (hidden?2:1);
    const value = a.t ? a : b.t ? b : null;
    const hot = !!current && (a===current || b===current) || value===selectedValue && !!value;
    const wire = value?.t.kind==='parameter' ? '#ac82ed' : '#54b5f5';
    const mid=(y+yy)/2;
    if(skip) lane+=18;
    const path=portPath(skip?[[x,y],[x,y+18],[lane,y+18],[lane,yy-18],[xx,yy-18],[xx,yy]]:
      [[x,y],[x,mid],[xx,mid],[xx,yy]]);
    world.append(svg('path',{d:path,fill:'none','stroke-linecap':'round',
      stroke:hot?wire:'var(--v4-report-wire,#777c84)','stroke-width':hot?2:1.4,
      opacity:hot?1:focused.size ? .2 : 1,'marker-end':'url(#port-tip)','data-port-edge':value?.t.id}));
  }
  for (const row of rows.values()) for (const n of row) {
    const g = svg('g',{transform:'translate('+(n.x-n.w/2)+' '+(n.y-n.h/2)+')',role:'button',tabindex:0});
    const t=n.t;
    const select=()=>t ? actions.onSelectTensor(t.id) : n.index===null ? (state.portOverview===n.op.id ? actions.onExpandPort(n.op.id) : actions.onToggleOp(n.op.id)) : actions.onSelectStep(n.op.id,n.index);
    if (focused.size && !focused.has(n)) {
      g.style.filter='grayscale(1)';
      g.setAttribute('opacity','.28');
    }
    g.onclick=select;
    g.dataset.flowNode=t?t.id:n.op.id+'#'+n.index;
    g.onkeydown=e=>{
      if (!['Enter',' '].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (t && e.key==='Enter') actions.onDrillTensor(t.id);
      else select();
    };
    if (t) {
      const relation = direction(n);
      const active = chosen===t.id || !!relation;
      if (relation) g.dataset.stepRole=relation;

      const size=WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(t));
      g.dataset.inlineTensor=t.id;
      g.dataset.tooltip=t.label+' · '+t.id+' · '+(n.route?n.route+' · ':'')+WseAtlasEngine.shapeText(t)+' · '+t.dtype+' · '+size+' · 单击定位，双击分析';
      g.setAttribute('aria-label',t.label+' '+t.id+' '+n.route);
      g.setAttribute('aria-pressed',String(chosen===t.id));
      WseTensorNode.append(g,{...WseTensorNode.port(t),width:n.w,active});
    } else {
      const engine=WseAtlasEngine;
      const cores=engine.placementOf(state.deployDoc,layer.id,n.op.id);
      const cost=n.step.flops?engine.formatFlops(n.step.flops):'逐元素 / 访存';
      const outputs=n.step.outputs.map(t=>t.label||t.port||t.id);
      const summary=(outputs[0]||'—')+(outputs.length>1?' 等 '+outputs.length+' 项':'');
      const name=n.index==null?n.step.name:ref(n)+'  '+n.step.name;
      if (n.index!=null) {
        g.dataset.tooltip=name+' · '+cost+' · '+engine.corePhrase(cores)+' · 输出 '+(outputs.join('、')||'—');
        g.setAttribute('aria-description',g.dataset.tooltip);
      }
      if (n===current) {
        g.style.setProperty('--op-glyph-fill','var(--atlas-ink,var(--ink))');
        g.style.setProperty('--op-glyph-ink','var(--wse-bg,var(--bg))');
      }
      const category=/norm/i.test(name)?'norm':/mix/i.test(name)?'mix':/cache/i.test(name)?'cache':/attention/i.test(name)?'attention':/gate/i.test(name)?'gate':'linear';
      g.dataset.opId=n.op.id;
      if (n.index!==null) g.dataset.stepIdx=n.index;
      g.setAttribute('aria-label',name);
      g.setAttribute('aria-pressed',String(state.operatorId===n.op.id && state.stepIndex===n.index));
      g.innerHTML=PtoOpGlyph.render({id:'port-'+n.op.id+'-'+n.index,category,label:name,width:n.w,height:n.h,theme:document.documentElement.dataset.theme});
      const glyph=g.querySelector('[data-kind=op]'), title=glyph.querySelector('text');
      const info=svg('text',{fill:'var(--op-glyph-ink,var(--atlas-ink,var(--ink)))','data-step-meta':''});
      info.textContent=cost+' · 输出 '+summary;
      glyph.append(info);
      const projection=/project/i.test(name);
      if(projection){
        const body=glyph.querySelector('[data-op-surface="capsule"]');
        const fill=body.getAttribute('fill');
        body.replaceWith(svg('polygon',{'data-op-surface':'projection',fill,stroke:fill,'stroke-width':8,'stroke-linejoin':'round',
          points:'29,4 '+(n.w-29)+',4 '+(n.w-7)+','+(n.h-4)+' 7,'+(n.h-4)}));
        for(const part of glyph.querySelectorAll('[data-op-surface="badge"],path'))part.setAttribute('transform','translate(16 0) '+(part.getAttribute('transform')||''));
      }
      WseOpLayout.lines(title,info,projection?61:48,n.w-(projection?30:16));
    }
    if(g.dataset.tooltip && !world.closest('[data-expanded-op]')) {
      const title=svg('title');
      title.textContent=g.dataset.tooltip;
      g.prepend(title);
    }
    world.append(g);
  }
  // Label each wire at its tensor end, before branches share a trunk.
  if (!hidden) for (const v of values.values()) {
    if (!v.route) continue;
    const y=v.y+(v.writer?-1:1)*(v.h/2+17);
    const width=Math.min(v.w,18+Array.from(v.route).reduce((w,c)=>w+(/[^ -~]/.test(c)?14:8),0));
    const tag=svg('g',{'data-route-tensor':v.t.id,transform:'translate('+v.x+' '+y+')',
      'pointer-events':'none','aria-hidden':'true',opacity:focused.size && !focused.has(v) ? .28 : 1});
    tag.append(svg('rect',{x:-width/2,y:-11,width,height:22,rx:11,fill:'var(--wse-bg)'}));
    const caption=svg('text',{y:5,'text-anchor':'middle','font-size':14,'font-weight':550,
      fill:'var(--atlas-ink)','data-step-route':''});
    caption.textContent=v.route;
    if(width===v.w){caption.setAttribute('textLength',width-12);caption.setAttribute('lengthAdjust','spacingAndGlyphs');}
    tag.append(caption);
    world.append(tag);
  }
  return {steps,values,hidden};
}
