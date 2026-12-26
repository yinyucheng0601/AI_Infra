// Local walkthrough: project the original progression graph inside Figure 3.
// All layout below is in model coordinates until the final camera projection.
const Continuation=(()=>{
  'use strict';
  const layer=i=>'v41/layer/'+i;
  const block=layer(24);
  function parent(v){
    if(v.step===3)return ['Attention',2,v.layer===3?2:0];
    if(v.step===4 || (v.step===2 && v.layer===24))return ['L24 · Block',1,0];
    return ['架构总览',0,0];
  }
  function bounds(graph,ids){
    const keys=new Set(ids);
    const boxes=graph.nodes.filter(n=>keys.has(n.id)).map(n=>({
      x:n.x-n.width/2,y:n.y-n.height/2,width:n.width,height:n.height
    })).concat(graph.clusters.filter(c=>keys.has(c.id)));
    const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
    const width=Math.max(...boxes.map(b=>b.x+b.width))-x;
    const height=Math.max(...boxes.map(b=>b.y+b.height))-y;
    return {x,y,width,height,cx:x+width/2,cy:y+height/2};
  }
  function area(world,ids,pad=38){
    const b=bounds(world,ids), {scale,x,y}=world.inset;
    return {x:x+(b.x-pad)*scale,y:y+(b.y-pad)*scale,width:(b.width+2*pad)*scale,height:(b.height+2*pad)*scale};
  }
  function subset(scene,accept){
    const nodes=scene.nodes.filter(n=>accept(n.id)),keys=new Set(nodes.map(n=>n.id));
    const clusters=scene.clusters.filter(c=>accept(c.id)&&c.nodes.some(id=>keys.has(id)));
    const edges=scene.edges.filter(e=>keys.has(e.source)&&keys.has(e.target));
    // Each cluster owns only the native descendants present at this zoom level.
    for(const c of clusters)c.nodes=c.nodes.filter(id=>keys.has(id));
    return {nodes,clusters,edges,metadata:{...scene.metadata},destinations:new Map()};
  }
  const allIds=g=>[...g.clusters,...g.nodes].map(n=>n.id);
  function setFocus(world,local,view,branch,anchor,context){
    const inset=world.inset;
    inset.branch=branch;inset.anchor=anchor;
    inset.context=area(world,context,35);
    const lens=local.nodes.find(n=>n.cacheScene);
    // Inside KV sharing, frame the producer reads and their consumer together.
    const kv=local.nodes.filter(n=>n.id.startsWith('view/reference/') ||
      /\/attn\/(shared_kv|shared_indices|index\/.*|sparse)$/.test(n.id)).map(n=>n.id);
    const wanted=lens?[lens.id]:view.step===3?kv:context;
    inset.camera=area(world,wanted,lens?46:36);
    inset.limit=1.03/inset.scale;
    inset.lens=lens?.id;
    inset.actions=new Map();
    if(!lens)for(const name of FlashCacheScenes.available(view)){
      const target=FlashCacheScenes.scenes[name].anchor;
      const key=target.startsWith('v41/')?target:layer(view.layer)+'/attn/'+target;
      if(!inset.actions.has(key))inset.actions.set(key,name);
    }
    inset.layer=view.layer;
    if(branch==='output'&&view.open?.includes('v41/dspark')){
      inset.camera=area(world,['v41/main_hidden','v41/dspark/project','v41/dspark'],44);
    }
    const kept=new Set(wanted);
    if(branch==='output' && !lens && view.open?.includes('v41/dspark')){
      for(const i of [37,38,39])kept.add(layer(i));
    }
    for(const c of local.clusters)if(kept.has(c.id))for(const id of c.nodes)kept.add(id);
    for(const n of [...local.nodes,...local.clusters])if(!kept.has(n.id))inset.muted.add(n.id);
    return world;
  }
  function decoder(map,scene,v){
    const local=subset(scene,id=>id.startsWith(block+'/')||id.startsWith('view/reference/'));
    const moe=v.step===4;
    const anchor=block+(moe?'/moe':'/attn');

    const context=[anchor];
    if(!moe)for(const n of local.nodes)if(n.id.startsWith('view/reference/'))context.push(n.id);
    // The sparse attention window and the KV producer stay in the same layer.
    const region=bounds(local,allIds(local));
    local.placement={cx:region.cx,scale:Math.min(.32,326/region.width)};
    for(const c of local.clusters){
      if(c.id.endsWith('/attention')||c.id.endsWith('/ffn'))c.label=c.id.endsWith('/ffn')?'FFN Sublayer':'Attention Sublayer';
    }
    const world=expandLayer(map,local,v);
    const pool=world.edges.find(e=>e.source.endsWith('/index/candidate_mask'));
    if(pool){
      // Connect to the edge of the opened attention group rather than a missing capsule.
      const port=local.nodes.find(n=>n.id===block+'/attn/index/top')||local.nodes.find(n=>n.id===block+'/attn/sparse');
      pool.target=port.id;
      const attn=local.clusters.find(c=>c.id===block+'/attn');
      pool.targetPoint.x=world.inset.x+world.inset.scale*(attn.x+attn.width);
    }
    if(!moe)world.destinations.set(block+'/moe',[4,0]);
    if(v.step===2)world.destinations.set(anchor,[3,1]);
    if(moe)world.destinations.set(block+'/attn',[2,0]);
    return setFocus(world,local,v,moe?'moe':'attention',anchor,context);
  }
  function insert(world,local,remove,projection){
    const inside=new Set(allIds(local));
    world.nodes=world.nodes.filter(n=>!remove.has(n.id)&&!inside.has(n.id));
    world.edges=world.edges.filter(e=>!remove.has(e.source)&&!remove.has(e.target));
    world.nodes.push(...local.nodes);
    world.clusters.push(...local.clusters);
    world.edges.push(...local.edges);
    world.metadata=local.metadata;
    for(const id of inside)world.destinations.delete(id);
    world.inset={...projection,inside,muted:new Set(),frames:local.clusters};
  }
  function encoder(map,scene,v){
    const world=figureGraph(map),anchor=layer(v.layer)+'/attn';
    const local=subset(scene,id=>id===anchor||id.startsWith(anchor+'/')||id.startsWith('view/reference/v41/layer/2/'));
    const box=bounds(local,allIds(local));
    const n=world.nodes.find(n=>n.id===anchor);
    const scale=Math.min(280/box.width,250/box.height);
    const x=n.x-scale*box.cx,y=n.y-n.height/2-scale*box.y;
    const growth=box.height*scale-n.height;
    const cut=n.y+n.height/2;
    const below=new Set(world.nodes.filter(a=>a.x===490&&a.y>cut).map(a=>a.id));
    for(const a of world.nodes)if(below.has(a.id))a.y+=growth;
    for(const c of world.clusters.filter(c=>c.x<740)){
      if(c.y>cut)c.y+=growth;
      else if(c.y+c.height>cut)c.height+=growth;
    }
    for(const e of world.edges){
      if(below.has(e.source)||e.source===anchor)e.sourcePoint.y+=growth;
      if(below.has(e.target))e.targetPoint.y+=growth;
      if(e.target===anchor){
        if(e.source.endsWith('/engram')){
          e.target=anchor+'/sparse';
          e.targetPoint.x=x+scale*box.x;
        }else e.target=anchor+'/query';
      }
      if(e.source===anchor)e.source=anchor+'/output';
      if(e.waypoints.length&&below.has(e.source))e.waypoints[0].y+=growth;
      if(e.waypoints.length&&below.has(e.target))e.waypoints.at(-1).y+=growth;
    }
    world.height+=growth;
    insert(world,local,new Set([anchor]),{x,y,scale});
    if(v.layer===2)world.destinations.set(layer(3)+'/attn',[3,0]);
    return setFocus(world,local,v,'encoder',anchor,allIds(local));
  }
  function endpoint(map,scene,v){
    const world=figureGraph(map),vision=v.open?.includes('v41/vision');
    const output=v.step===6;
    const branch=output?'output':vision?'vision':'engram';
    const anchor=output?'v41/dspark':vision?'v41/vision':layer(1)+'/engram';
    const slot=world.nodes.find(n=>n.id===anchor);
    const input=['v41/tokens','v41/images','v41/embed','v41/merge','v41/expand'];
    const exit=['v41/collapse','v41/norm','v41/head','v41/logits','v41/sample','v41/output','v41/main_hidden'];
    const memory=layer(v.layer)+'/engram';
    const local=subset(scene,id=>output?(exit.includes(id)||id.startsWith('v41/dspark')||/^v41\/layer\/3[789]$/.test(id))
      :vision?(input.includes(id)||id.startsWith('v41/vision')):(id.startsWith(memory)||id===layer(v.layer)+'/input'));
    const box=bounds(local,allIds(local));
    const scale=output?Math.min(.44,490/box.width):(vision ? .54 : .47);
    const x=(output?1040:vision?490:slot.x-76)-box.cx*scale;
    if(branch==='engram'){
      for(const item of local.nodes){
        if(item.id.endsWith('/lookup'))item.label='N-gram Lookup';
        if(item.id.endsWith('/gate'))item.label='Signed-sqrt Gate';
      }
    }
    const y=output?slot.y-24-box.y*scale:slot.y+(vision?236:60)-(box.y+box.height)*scale;
    const remove=new Set(vision?[...input,anchor,'v41/vision/align']:[anchor]);
    const links=world.edges.filter(e=>remove.has(e.source)!==remove.has(e.target));
    insert(world,local,remove,{x,y,scale});
    for(const e of links){
      const incoming=remove.has(e.target);
      const id=output?layer(37):vision?'v41/expand':layer(v.layer)+'/input';
      const n=local.nodes.find(n=>n.id===id);
      const port={x:x+n.x*scale,y:y+(n.y+(incoming?-1:1)*n.height/2)*scale};
      if(incoming){e.target=id;e.targetPoint=port;}
      else {e.source=id;e.sourcePoint=port;}
      if(e.waypoints.length)e.waypoints[0].x=port.x;
      else if(e.sourcePoint.x!==e.targetPoint.x){
        const mid=(e.sourcePoint.y+e.targetPoint.y)/2;
        e.waypoints=[{x:e.sourcePoint.x,y:mid},{x:e.targetPoint.x,y:mid}];
      }
      world.edges.push(e);
    }
    if(output)world.height+=box.height*scale;
    const context=output?(v.open?.includes('v41/dspark')?['v41/main_hidden','v41/dspark/project','v41/dspark','v41/dspark/result']:exit.slice(0,-1)):allIds(local);
    return setFocus(world,local,v,branch,anchor,context);
  }
  // The host can select a member of any repeated Figure 3 group. Keep the
  // group at its overview position and render only that member's real nodes.
  function selectedAttention(map,scene,v){
    const world=figureGraph(map), id=layer(v.layer)+'/attn';
    const attrs=map.get(layer(v.layer)).attrs;
    const slot=v.layer<2?0:v.layer<20?(attrs.kv_source_layer===v.layer?2:3)
      :v.layer===20?20:v.layer<24?21:attrs.index_source_layer===v.layer?24:25;
    const key=layer(slot)+'/attn';
    const n=world.nodes.find(n=>n.id===key);
    const local=subset(scene,k=>k===id||k.startsWith(id+'/'));
    if(!attrs.compress_ratio)local.nodes.find(n=>n.id===id+'/sparse').label='Window Attention';
    const box=bounds(local,allIds(local));
    const scale=Math.min(280/box.width,54/box.height);
    const x=n.x-scale*box.cx,y=n.y-scale*box.cy;
    const links=world.edges.filter(e=>e.target===key||e.source===key);
    insert(world,local,new Set([key]),{x,y,scale});
    for(const e of links){
      if(e.target===key)e.target=id+'/query';
      if(e.source===key)e.source=id+'/output';
      world.edges.push(e);
    }
    return setFocus(world,local,v,'encoder',id,allIds(local));
  }
  function build(data,index,view){
    const scene=DeepSeekProgression.build(data,index,{...view,attentionLayer:view.step===2?view.layer:24,cacheLayer:view.step===3?view.layer:24});
    // Spatial Mapping follows a concrete layer, not a representative Figure 3 slot.
    if(index.embedded && view.step===2){
      const prefix=layer(view.layer)+'/';
      const local=subset(scene,id=>id.startsWith(prefix));
      if(!index.map.get(layer(view.layer)).attrs.compress_ratio){
        local.nodes.find(n=>n.id===prefix+'attn/sparse').label='Window Attention';
      }
      const box=bounds(local,allIds(local));
      const world={width:box.width+80,height:box.height+80,nodes:[],clusters:[],edges:[],destinations:new Map()};
      insert(world,local,new Set(),{x:40-box.x,y:40-box.y,scale:1});
      return setFocus(world,local,view,'encoder',prefix+'attn',allIds(local));
    }
    if(view.mappingLayer)return selectedAttention(index.map,scene,view);
    if(view.step>=5)return endpoint(index.map,scene,view);
    if(view.layer!==24)return encoder(index.map,scene,view);
    return decoder(index.map,scene,view);
  }
  const svgNS='http://www.w3.org/2000/svg';
  function family(world){
    const i=world.inset;
    if(!i)return 'figure';
    if(!i.branch)return 'block';
    return i.branch==='encoder'?'encoder'+i.layer:i.branch;
  }
  const layerFamily=name=>['block','attention','moe'].includes(name);
  function liveParts(canvas){
    return [...canvas.querySelector('svg').children].filter(el=>el.localName!=='defs' && !el.hasAttribute('data-animation-exit'));
  }
  function capture(canvas,world,from){
    const items=new Map(),lines=[];
    for(const el of liveParts(canvas)){
      const style=getComputedStyle(el);
      const item={matrix:style.transform,opacity:style.opacity,copy:el.cloneNode(true),node:!!el.dataset.nodeId};
      if(el.dataset.node)items.set(el.dataset.node,item);
      else if(!el.classList.contains('v4-flow-hit'))lines.push(item);
    }
    return {continuation:true,world,from,items,lines};
  }
  function animate(canvas,viewport,prior,world){
    const animations=[];
    const live=canvas.querySelector('svg');
    const ghost=document.createElementNS(svgNS,'g');
    ghost.setAttribute('aria-hidden','true');ghost.setAttribute('pointer-events','none');ghost.dataset.animationExit='true';
    live.insertBefore(ghost,live.querySelector('[data-node-id]'));
    const run=(el,frames,duration,delay=0,easing='cubic-bezier(.32,0,.2,1)')=>{
      const a=el.animate(frames,{duration,delay,easing,fill:'backwards'});
      animations.push(a);return a;
    };
    const a=family(prior.world),b=family(world);
    const start=new DOMMatrix(prior.from),end=new DOMMatrix(canvas.style.transform);
    const old=prior.world.inset,next=world.inset;
    const same=a===b,near=layerFamily(a)&&layerFamily(b);
    const changeLens=old?.lens!==next?.lens;
    const fixed=same&&!changeLens&&Math.abs(start.a-end.a)<.0001&&Math.hypot(start.e-end.e,start.f-end.f)<.1;
    if(fixed){ghost.remove();prior.duration=0;return {animations,ghost};}
    const duration=prior.duration=same?980:near?1540:1950;
    const delay=duration*(same ? .05 : near ? .24 : .35);
    const span=duration*(same ? .72 : near ? .53 : .36);
    const style=getComputedStyle(viewport);
    const aside=parseFloat(style.getPropertyValue('--guide-aside'))||0;
    const top=parseFloat(style.getPropertyValue('--v41-safe-top'))||0;
    const bottom=parseFloat(style.getPropertyValue('--v41-safe-bottom'))||0;
    const width=viewport.clientWidth-aside,height=viewport.clientHeight-top-bottom;
    const center=(cx,cy,k)=>new DOMMatrix([k,0,0,k,aside+width/2-cx*k,top+height/2-cy*k]).toString();
    const frame=(r,limit=5)=>center(r.x+r.width/2,r.y+r.height/2,Math.min(limit,width/(r.width+32),height/(r.height+32)));
    const camera=[{transform:prior.from}];
    const slot=world.clusters.find(c=>c.id===block);
    if(!same){
      if(near){
        // Switch attention and experts through their common L24 parent.
        const previous=prior.world.clusters.find(c=>c.id===block);
        if(a==='block'){
          const n=prior.world.nodes.find(n=>n.id===next.anchor);
          if(n){
            const k=Math.max(start.a,Math.min(end.a*.86,start.a*1.44));
            camera.push({offset:.33,transform:center(old.x+n.x*old.scale,old.y+n.y*old.scale,k)});
          }
        }else if(b!=='block'){
          camera.push({offset:.31,transform:frame(previous)});
          camera.push({offset:.5,transform:frame(slot)});
        }
      }else{
        // Zoom out far enough to see where the new branch is attached.
        const h=Math.max(prior.world.height,world.height);
        camera.push({offset:.36,transform:frame({x:0,y:0,width:world.width,height:h})});
        if(next?.context)camera.push({offset:.69,transform:frame(next.context,end.a*.76)});
      }
    }else if(!changeLens && old?.lens && start.a!==end.a){
      camera.push({offset:.43,transform:frame(next.context)});
    }
    camera.push({transform:end.toString()});
    run(canvas,camera,duration,0,'cubic-bezier(.27,0,.45,1)');
    const oldItems=prior.items;
    const anchor=oldItems.get(next?.lens)||oldItems.get(next?.anchor);
    const sparse=oldItems.get(layer(next?.layer)+'/attn/sparse');
    const origin=anchor?.node?new DOMMatrix(anchor.matrix):null;
    const oldParts=new Map(oldItems);
    for(const el of liveParts(canvas)){
      if(el===ghost||el.classList.contains('v4-flow-hit'))continue;
      const key=el.dataset.node,prev=oldItems.get(key);
      const actual=getComputedStyle(el);
      const dest={opacity:actual.opacity,transform:actual.transform};
      if(key&&prev&&prev.node===!!el.dataset.nodeId){
        oldParts.delete(key);
        const src={opacity:prev.opacity,transform:prev.matrix};
        if(!prev.node){
          const rect=el.querySelector(':scope > rect'),was=prev.copy.querySelector(':scope > rect');
          if(rect&&was){
            const box=element=>Object.fromEntries(['x','y','width','height'].map(k=>[k,element.getAttribute(k)+'px']));
            run(rect,[box(was),box(rect)],span,delay);
            const title=el.querySelector('.pto-model-graphviz-cluster-label');
            const oldTitle=prev.copy.querySelector('.pto-model-graphviz-cluster-label');
            if(title&&oldTitle){
              const dx=Number(oldTitle.getAttribute('x'))-Number(title.getAttribute('x'));
              const dy=Number(oldTitle.getAttribute('y'))-Number(title.getAttribute('y'));
              run(title,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],span,delay);
            }
          }
        }
        if(src.opacity!==dest.opacity||src.transform!==dest.transform)run(el,[src,dest],span,delay);
      }else if(key&&el.dataset.nodeId&&(origin||sparse)&&next?.inside.has(key)){
        const point=origin||new DOMMatrix(sparse.matrix);
        const initial=new DOMMatrix([.035,0,0,.035,point.e,point.f]);
        run(el,[{opacity:0,transform:initial.toString()},dest],span,delay);
      }else{
        run(el,[{opacity:0},{opacity:actual.opacity}],span*.62,delay+span*.34);
      }
    }
    for(const item of [...prior.lines,...oldParts.values()]){
      const copy=item.copy;
      // Old visuals must never re-enter layer selection or expert hit testing.
      copy.removeAttribute('tabindex');
      for(const key of ['data-node-id','data-node','data-cluster-id','data-edge','id'])copy.removeAttribute(key);
      copy.querySelectorAll('[id],[tabindex]').forEach(n=>{n.removeAttribute('id');n.removeAttribute('tabindex');});
      ghost.append(copy);
    }
    run(ghost,[{opacity:1},{opacity:0}],span*.55,delay).onfinish=()=>ghost.remove();
    return {animations,ghost};
  }
  return {build,area,parent,capture,animate};
})();
