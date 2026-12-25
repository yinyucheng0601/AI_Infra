// WSE Atlas placement and the nested hardware views share the host's SVG camera.
const atlasStack=(()=>{
 const E=WseAtlasEngine, {model,pkg,die,map,groups}=atlasSource
 const layers=new Map(E.compileModel(model).layers.map(l=>[l.id,l]))
 const levels=['tensor','supernode','server','chip','core','pe']
 const titles=['Tensor','Supernode','Server','Chip','Core','PE']
 const state={hwScale:128,hwServer:1,hwChip:1,hwCore:'c0',hwPe:0,hwUnit:'cube',hwHost:'1:1'}
 const names=()=>['Supernode ('+state.hwScale+')','S'+state.hwServer,'Chip #'+state.hwChip,state.hwCore,'PE'+state.hwPe]
 const note=()=>names().slice(1).join(' / ')
 let detail=true,active='core',focused='',operand=0
 let drill=false,current='supernode'
 const handlers=new WeakMap()
 const cache=new Map()
 function interactive(node,label,tip,fn){
  node.setAttribute('role','button')
  node.setAttribute('tabindex','0')
  node.setAttribute('aria-label',label)
  node.dataset.atlasHit=label
  node.dataset.tip=label+'\n'+tip.replace(/ · 单击定位，双击下钻 Core 3D 封装| · 点击下钻.*$/,'')
  handlers.set(node,fn)
 }
 function face(P,mode,x,y,z,plane){
  const [u,v]=P(x,y,z)
  if(mode==='top')return translate(u,v)
  const [a,b,c,d]=P.axes
  const axes=plane==='top'?[a,b,c,d]:plane==='right'?[-c,-d,0,1]:[a,b,0,1]
  return 'matrix('+[...axes,u,v].join(',')+')'
 }
 const V=atlasHardware(interactive,face)
 // Tensor roles belong to tensorPalette. Silver marks hardware, gold traces its connections.
 const silver={shadow:'#656972',mid:'#adb2ba',body:'#d3d7df',light:'#eef1f5',glint:'#ffffff',ink:'#17191d'}
 const gold={shadow:'#a47528',mid:'#c8993e',body:'#e2b54f',light:'#f4ca67',glint:'#ffe8a0'}
 const pal={...V.palette(),sharedMem:'#46474b',pe:'#333438',sram:'#55565a',
  compute:'#787a7d',bailu:'#55565a',bus:'#949598',focus:silver.body}
 const callbacks={
  onZoomHw(level,{serverIdx,chipIdx,pe}){
   if(serverIdx)state.hwServer=serverIdx
   if(chipIdx)state.hwChip=chipIdx
   if(pe!=null)state.hwPe=pe
   active=level
  },
  onSelectCore(id,ret,pe){
   state.hwCore=id;state.hwPe=pe;active='core'
   if(state.hwReticleFilter)state.hwReticleFilter=ret
  },
  onFocusReticle(ret){
   state.hwReticleFilter=ret;active='chip'
   const sites=die.parts.hardware.packages[0].reticles.find(r=>r.id===ret)?.sites
   if(sites&&!sites.some(s=>s.core===state.hwCore))state.hwCore=sites.find(s=>s.core).core
  },
  onSelectUnit(unit){state.hwUnit=unit;active='pe'}
 }
 function placement(){
  const l=layers.get('L'+layer)
  const candidates={query:['window'],kvproj:['window'],output:['wo'],qk:['sparse_build','sparse_reuse'],pv:['sparse_build','sparse_reuse']}
  const operator=l.operators.find(o=>candidates[op[0]].includes(o.id))
  // Mapping is operator-wide. No K index or local Block is a PE address.
  const run=new Set(groups[map[l.id+'.'+operator.id]])
  return {layer:l,op:operator,run,hold:new Set()}
 }
 // Keep all hit regions and text in SVG. Send the same projected back
 // corner and dimensions to the Rank Pattern's instanced box renderer.
 function volume(origin,w,d,h,body,shade){
  return group(body,`${shade===undefined?'':'data-solid="" '}data-volume="${[...origin,w,d,h].join(' ')}" data-shade="${shade||''}"`)
 }
 // The SVG overlays sit above the WebGL canvas. Use Rank's projected
 // silhouettes to hide mapping lines wherever they pass behind solid parts.
 function occlude(parent,targets,id,shapes){
  const mask=svg('mask',{id,maskUnits:'userSpaceOnUse',x:-3000,y:-3000,width:6000,height:6000})
  const defs=svg('defs')
  mask.innerHTML='<rect x="-3000" y="-3000" width="6000" height="6000" fill="white"/>'+shapes
  defs.append(mask)
  parent.prepend(defs)
  for(const node of targets)node.setAttribute('mask','url(#'+id+')')
 }
 // Composite soft contact shadows in the same local coordinates as the
 // solids. Cut the caster out so the receiving plane alone is darkened.
 function contact(g,id,paths,blur,dx,dy){
  if(!paths.length)return
  const key='atlas-contact-'+id
  const defs=svg('defs')
  defs.innerHTML='<path id="'+key+'" fill="black" d="'+paths.join('')+'"/>'+
   '<filter id="'+key+'-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="'+blur+'"/></filter>'
  const shadow=svg('g',{'pointer-events':'none',opacity:.36,'data-shadow':id})
  shadow.innerHTML='<use href="#'+key+'" transform="'+translate(dx,dy)+'" filter="url(#'+key+'-blur)"/>'
  g.prepend(defs,shadow)
  occlude(g,[shadow],key+'-mask','<use href="#'+key+'"/>')
 }
 function prepareVolumes(g,id){
  const parts=[],silhouettes=[],covers=[],cast=[],caps=[]
  for(const node of g.querySelectorAll('[data-volume]')){
   const [x,y,w,d,h]=node.dataset.volume.split(' ').map(Number)
   const panel=node.closest('[data-frame],[data-sram-layer]')
   const matrix=panel?.transform.baseVal.getItem(0).matrix
   const unit=node.closest('[data-hw-unit]'),pe=node.closest('[data-pe]')
   const site=node.closest('[data-core],[data-sram-core]')
   const sel=el=>el?.getAttribute('aria-pressed')==='true'
   let color=node.dataset.shade
   if(unit)color=sel(unit)?silver.body:sel(pe)?'#999ba0':'#606165'
   else if(pe)color=sel(pe)?silver.body:''
   else if(site)color=sel(site)?silver.body:site.hasAttribute('data-sram-core')?'#525357':''
   if(site?.hasAttribute('opacity')&&+site.getAttribute('opacity')<1)color='#252629'
   const faces=node.hasAttribute('data-solid')?
    node.querySelectorAll(':scope > g > rect:first-child,:scope > g:last-child > g > rect:first-child'):
    node.querySelectorAll(':scope > polygon')
   // SVG is also the non-WebGL fallback. Keep the same key light on +Y.
   const base=color||'#494a4d'
   faces.forEach((f,i)=>{
    const side=node.hasAttribute('data-solid')?i===0:i===1
    f.classList.add('atlas-face')
    if(color===silver.body||color===silver.light)f.classList.add('silver-face')
    f.setAttribute('fill',i===2?tint(base,.88):side?tint(base,.58):tint(base,1.12))
   })
   const anchor=[x+(matrix?.e||0),y+(matrix?.f||0)]
   parts.push({x:anchor[0],y:anchor[1],w,d,h,color})
   if(!projectMaterialBox)continue
   const box=projectMaterialBox({anchor,size:[w,d,h]},{axes:planeAxes[0],scale:1})
   silhouettes.push(box.path)
   if(pe||panel?.hasAttribute('data-frame')&&h<6)cast.push(box.path)
   if(unit)caps.push(box.path)
   if(panel?.hasAttribute('data-sram-layer'))covers.push(box.path)
  }
  if(silhouettes.length){
   const defs=svg('defs')
   defs.append(svg('path',{id:'atlas-hull-'+id,d:silhouettes.join(''),fill:'black'}))
   g.prepend(defs)
  }
  contact(g,id,cast,id==='core'?3.5:1.2,id==='core'?3:1,id==='core'?3:1)
  contact(g,id+'-unit',caps,1.3,1,1.5)
  if(covers.length)occlude(g,g.querySelectorAll('[data-sram-link]'),'atlas-cover-'+id,
   '<path fill="black" d="'+covers.join('')+'"/>')
  return parts
 }
 function appendVolumes(items,id,k,dx,dy){
  const parts=cache.get(id).parts
  for(const {x,y,w,d,h,color} of parts){
   const anchor=[x*k+dx,y*k+dy],s=k/160
   items.push({id:items.length,anchor,position:[anchor[0]/160,anchor[1]/160,0],
    size:[w*s,d*s,h*s],tint:color?1:0,color:color||undefined})
  }
 }
 function portraitStack(){return wafer.clientWidth<wafer.clientHeight*.92}
 function projector(){
  // Keep Atlas' side section. In 2.5D every stage uses the tensor basis,
  // independent of pane aspect ratio, zoom or which core is expanded.
  const axes=right.view===2?[.71,.38,-.88,.27]:planeAxes[right.view]
  const [a,b,c,d]=axes
  const P=(x,y,z=0)=>isFront()?[x,y]:[a*x+c*y,b*x+d*y-z]
  P.axes=axes
  if(right.view===0)P.volume=volume
  return P
 }
 // Each SRAM partition is projected from the matching deployed core site.
 // The vertical gap separates the planes visually, not a measured die height.
 function chipStack(g,P,mode,paint){
  const sites=[]
  V.buildDeployDieScene(g,P,mode,die.parts.hardware,pkg.parts.hardware,model,paint,state,pal,{
   ...callbacks,onSite:(id,ret,x,y,w,z)=>sites.push({id,ret,x,y,w,z})
  })
  const lo=k=>Math.min(...sites.map(s=>s[k]))-16
  const hi=k=>Math.max(...sites.map(s=>s[k]+s.w))+16
  const x0=lo('x'),y0=lo('y'),x1=hi('x'),y1=hi('y')
  const lift=P(x1,y1)[1]-P(x0,y0)[1]+(portraitStack()?68:43)
  const mem=svg('g',{'data-sram-layer':'chip',transform:translate(0,-lift)})

  const guides=svg('g',{'data-sram-link':'','pointer-events':'none'})
  for(const {id,ret,x,y,w,z} of sites){
   const sel=id===state.hwCore, dimmed=state.hwReticleFilter&&ret!==state.hwReticleFilter
   const tile=svg('g',{'data-sram-core':id,'aria-pressed':sel,opacity:dimmed?.24:1})
   const u=x+w/2,v=y+w/2
   tile.innerHTML=V.blockMarkup(P,mode,x,y,14,w,w,3,sel?silver.body:'#46474b')+
    '<text transform="'+face(P,mode,u,v,18,'top')+'" text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" fill="'+(sel?silver.ink:'#f2f2f3')+'">'+id.slice(1)+'</text>'
   interactive(tile,'L2 SRAM · '+id,'142 MB · 点击展开 '+id,()=>callbacks.onSelectCore(id,ret,state.hwPe))
   tile.setAttribute('tabindex',sel?0:-1)
   mem.append(tile)
   if(sel){
    const [sx,sy]=P(u,v,17)
    guides.append(svg('line',{x1:sx,y1:sy-lift,x2:sx,y2:P(u,v,z)[1],stroke:gold.light,'stroke-width':2.2,'stroke-dasharray':'4 6'}))
   }
  }
  g.append(guides,mem)
  if(portraitStack()){
   const selected=sites.find(s=>s.id===state.hwCore)
   const left=P(x0,y1)[0],rightEdge=P(x1,y0)[0]
   const x=P(selected.x+selected.w/2,selected.y)[0]
   const lx=x<left+285?rightEdge-255:left
   const ly=P(x0,y0)[1]
   const captions=svg('g',{'pointer-events':'none'})
   captions.innerHTML=tag(lx,ly-lift-32,'L2 SRAM · 142 MB / Core',21,'#cccdd1')+
    tag(lx,ly-55,'Logic Die · '+state.hwCore+' / PE'+state.hwPe,21,silver.light)
   g.append(captions)
  }
 }
 const privateIds=['local-mem','cube','vector','scalar']
 function privateUnits(P,pe,x,y,w,d){
  const specs=[
   [6,5,w-12,23,'L0 · Local'],
   [6,33,48,32,'Cube'],
   [58,33,w-64,32,'Vector'],
   [6,70,w-12,d-75,'Scalar']
  ]
  return specs.map(([dx,dy,a,b,label],i)=>{
   const id=privateIds[i],sel=pe===state.hwPe
   const fill=sel?(state.hwUnit===id?silver.body:'#aaabad'):'#505055'
   return '<g data-hw-unit="'+id+'">'+V.blockMarkup(P,'2.5d',x+dx,y+dy,34,a,b,7,fill)+
    '<text transform="'+face(P,'2.5d',x+dx+a/2+(i?0:[3,-6,6,18][pe]),y+dy+b/2,41,'top')+'" font-size="'+(i?11:10)+'" font-weight="650" text-anchor="middle" dominant-baseline="central" fill="'+(sel?'#101016':'#eeeeef')+'">'+label+'</text></g>'
  }).join('')
 }
 // Both ends of a pair share XY coordinates on the L1 and L0 planes.
 function readPins(pe){
  const x=[35,248,35,189][pe],y=pe<2?37:211
  return [[x,y],[x+7,y]]
 }
 // The Atlas data specifies one shared L1. These are operand views and
 // read taps, not a bank count or a physical partition per PE.
 function sharedDetail(shared,P,operands){
  const gray='#969ba2',selected=state.hwPe
  const entry=placement().run.has(state.hwCore)?gold.light:gray
  const surface=svg('g',{'data-l1-surface':'',transform:face(P,'2.5d',0,0,184,'top')})
  let art=path([[145,18],[145,33]],entry,2.5)+circle([145,18],3,entry,'data-l1-inlet=""')+
   mid(145,54,'TLOAD',15,silver.light)
  for(const [i,x] of [85,205].entries()){
   const side=i?'Right':'Left'
   const grid=group(tensorFace('atlas-l1-'+side,0,0,96,62,'activation',true,'#888e96'),`transform="translate(${x-48} 84)"`)
   art+=path([[145,62],[x,62],[x,84]],entry,2)+circle([x,84],2.4,entry)+
    group(grid+mid(x,168,side+' · '+operands[i].name,13,silver.light),
     'data-l1-operand="'+side+'" data-tip="SharedMatrix'+side+' · '+operands[i].name+'"')+
    path([[x,178],[x,198]],entry,2)
  }
  const joins=[29,261,38.5,192.5],to=joins[selected]
  art+=path([[29,198],[261,198]],gray,2)+path([[Math.min(85,to),198],[Math.max(205,to),198]],entry,2.5)
  for(const [i,joint] of joins.entries()){
   const col=i===selected?entry:gray,pins=readPins(i)
   const [x,y]=pins[0],rear=i<2
   const line=rear?[[joint,198],[joint,y],[i?x:x+7,y]]:[[joint,198],[joint,y],[x,y],[x+7,y]]
   art+=group(path(line,col,2)+pins.map(p=>circle(p,2.8,col)).join('')+
    mid([71,219,59,209][i],rear?43:243,'PE'+i,14,i===selected?silver.glint:'#c6c9cf'),
    'data-read-tap="'+i+'"')
  }
  art+=mid(145,271,'4 PE  ·  Shared',12,'#b2b5bb')
  surface.innerHTML=art
  shared.append(surface)
 }
 // Stop each drop at the visible lower edge of L1, not behind the entire
 // collection of PEs. A near-row link must remain in front of the far row.
 function connectLocal(link,line,project,shared,pe,index,color){
  const [x,y]=project(...readPins(pe)[index],41)
  const [base,side]=shared.querySelectorAll('polygon')
  const bottom=base.points,rightEdge=side.points
  const [l,r]=x<bottom[1].x?[bottom[0],bottom[1]]:[rightEdge[0],rightEdge[1]]
  const top=l.y+(r.y-l.y)*(x-l.x)/(r.x-l.x)
  for(const [k,v] of Object.entries({x1:x,x2:x,y1:top,y2:y,stroke:color,'stroke-width':1.45,'stroke-dasharray':'3 3'}))
   line.setAttribute(k,v)
  link.append(line,svg('circle',{cx:x,cy:y,r:2.3,fill:color}))
 }
 function coreStack(g,project,operands){
  if(isFront())V.buildCoreFrontScene(g,state,pal,callbacks)
  else{
   // Explode L1 vertically without rotating the PE or memory faces.
   const lift=project(290,310)[1]-121
   const P=(x,y,z=0)=>project(x,y,z+(z>=166?lift:0))
   P.axes=project.axes
   P.volume=project.volume
   V.buildCoreIsoScene(g,P,state,pal,{...callbacks,privateUnits})
   sharedDetail(g.querySelector('[data-shared-tile]'),P,operands)
   // Atlas positions the panel labels at the midline of each vertical face.
   for(const label of g.querySelectorAll(':scope > g > text, [data-shared-tile] > text'))
    label.setAttribute('dominant-baseline','central')
  }
  const shared=g.querySelector('[data-shared-tile]')
  shared.dataset.tip=E.COMPUTE_UNITS.find(u=>u.id==='shared-mem').desc
  // Front uses the compact shared band instead of the projected top.
  if(isFront()){
   const x=shared.x.baseVal.value+shared.width.baseVal.value/2
   g.append(svg('circle',{'data-l1-inlet':'',cx:x,cy:shared.y.baseVal.value,r:1,fill:'none'}))
   shared.nextElementSibling.textContent='L1 · Shared Tile    /    Left · '+operands[0].name+'    /    Right · '+operands[1].name+'    /    4 PE 共享'
  }
  for(const n of g.querySelectorAll('[data-atlas-hit]')){
   const pe=+n.dataset.atlasHit.slice(2),selected=pe===state.hwPe
   // Bus lines belong to the package, outside the PE hit/zoom bounds.
   const link=svg('g',{'data-pe-link':pe,'pointer-events':'none'})
   const color=selected?gold.light:'#989ca3'
   for(const [index,line] of n.querySelectorAll(':scope > line').entries()){
    if(isFront()){
     line.setAttribute('stroke',color)
     link.append(line)
    }else connectLocal(link,line,project,shared,pe,index,color)
   }
   n.after(link)
   n.dataset.pe=pe
   n.setAttribute('aria-pressed',selected)
   if(isFront()){
    const [base,...cells]=n.querySelectorAll('rect')
    base.setAttribute('fill',selected?silver.body:pal.pe)
    if(selected)n.querySelector(':scope > text:last-child')?.setAttribute('fill',silver.ink)
    cells.forEach((cell,i)=>{
     const unit=svg('g',{'data-hw-unit':privateIds[i]})
     cell.before(unit)
     unit.append(cell,cell.nextElementSibling)
     if(selected&&privateIds[i]===state.hwUnit){
      cell.setAttribute('fill',silver.body)
      cell.nextElementSibling.setAttribute('fill',silver.ink)
     }
    })
   }
   for(const child of n.querySelectorAll('[data-hw-unit]')){
    const unit=E.COMPUTE_UNITS.find(u=>u.id===child.dataset.hwUnit)
    child.setAttribute('aria-pressed',selected&&state.hwUnit===unit.id)
    interactive(child,'PE'+pe+' · '+unit.name,unit.desc,()=>{state.hwPe=pe;callbacks.onSelectUnit(unit.id)})
   }
  }
 }
 // Keep the Atlas picking nodes, deployment labels and callbacks. The host
 // lays out only their visible faces and the connections between their ports.
 function clusterLabel(x,y,label,size,fill='#e4e4e9',align='middle'){
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="600" text-anchor="${align}" fill="${fill}">${label}</text>`
 }
 // Use the tensor camera basis for X and Y. Z is screen vertical. The plan
 // view drops the walls and keeps the same footprints and port positions.
 function clusterGeometry(){
  const p=projectLayer(0,0,0,0),front=isFront(),side=right.view===2
  const at=(x,y,z=0)=>off(p.at(x,y),0,front?0:-z)
  const top=(z,art)=>transform(p.wrap(art),translate(0,front?0:-z))
  function solid(x,y,w,d,z,h,color,cap='',panel=''){
   let faces=''
   if(!front){
    const edge=side?x:x+w
    const end=transform(rect(0,0,d,h,tint(color,.44)),
     new DOMMatrix([p.m.c,p.m.d,0,1,...at(edge,y,z+h)]))
    const frontFace=transform(rect(0,0,w,h,tint(color,.73))+panel,
     new DOMMatrix([p.m.a,p.m.b,0,1,...at(x,y+d,z+h)]))
    faces=end+frontFace
   }
   const body=faces+top(z+h,rect(x,y,w,d,color)+cap)
   if(right.view!==0)return group(body,'data-solid=""')
   return volume(at(x,y,z),w,d,h,body,color==='#555965'||color==='#484b55'?'':color)
  }
  return {at,solid}
 }
 function supernodeStack(g,P,mode,paint){
  V.buildSupernodeScene(g,P,mode,model,paint,state,pal,callbacks)
  const [su,...servers]=g.querySelectorAll('[data-atlas-hit]')
  g.replaceChildren(su)
  const {at,solid}=clusterGeometry()
  for(const key of ['data-atlas-hit','role','tabindex','aria-label','class'])su.removeAttribute(key)
  su.dataset.tip='SU Plane · 800 GB/s / Chip\n'+paint.op.name+' · 片内计算'
  const defs=svg('defs')
  defs.innerHTML='<filter id="atlas-slot-shade" x="-10%" y="-150%" width="120%" height="400%"><feGaussianBlur stdDeviation="1.5"/></filter>'
  g.prepend(defs)
  // Rank Material's two columns of eight. Columns follow Atlas frames,
  // not a claim about the physical slot order of a particular machine.
  const pitch=150,rackW=116,w=pitch*(servers.length-1)+rackW
  const rowPitch=24,h=17,depth=34,rise=7*rowPitch+h,sy=100
  const bus=clusterLabel(w/2,18,'SU Plane  ·  800 GB/s / Chip',17,'#dadee6')
  su.innerHTML=solid(0,0,w,28,rise-3,24,'#484b55',isFront()?bus:'',bus)
  servers.forEach((n,i)=>{
   const id=i+1,sel=id===state.hwServer,x=i*pitch
   const port=sel?gold.light:'#858995'
   const a=at(x+rackW/2,28,rise),b=at(x+rackW/2,sy-16,rise)
   for(const col of [27,89]){
    const end=at(x+col,sy,rise)
    su.insertAdjacentHTML('beforeend',path([b,at(x+col,sy-16,rise),end],port,2))
   }
   su.insertAdjacentHTML('beforeend',path([a,b],port,3)+circle(a,3,port)+circle(b,3,port))
   n.dataset.server=id
   n.setAttribute('aria-pressed',sel)
   const [cx,cy]=at(x+rackW/2,sy+(isFront()?rise:depth),0)
   // Keep the gap between columns clickable as part of the server.
   let art=`<path d="M${cx-50} ${b[1]}h100V${cy+28}h-100Z" fill="transparent"/>`
   for(const frame of (right.view===2?[1,0]:[0,1])){
    const fx=x+frame*62
    let cards=''
    for(let row=7;row>=0;row--){
     const chip=frame*8+row+1,selected=sel&&chip===state.hwChip
     const z=(7-row)*rowPitch,y=sy+(isFront()?row*rowPitch:0)
     const color=selected?silver.light:sel?(frame===Math.floor((state.hwChip-1)/8)?silver.mid:'#828791'):'#555965'
     const text=clusterLabel(27,12,String(chip).padStart(2,'0'),11,selected||sel?silver.ink:'#e1e1e4')
     let card=solid(fx,y,54,isFront()?h:depth,z,h,color,
      isFront()?transform(text,translate(fx,y)):'',text)
     if(!isFront()&&row){
      // Only the exposed strip of each lid receives the card above it.
      const strip=[at(fx,y+depth-14,z+h),at(fx+54,y+depth-14,z+h),
       at(fx+54,y+depth-4,z+h),at(fx,y+depth-4,z+h)]
      card+=path(strip.slice(0,2).map((p,j)=>[(p[0]+strip[j+2][0])/2,(p[1]+strip[j+2][1])/2]),'#000',4,'opacity=".32" filter="url(#atlas-slot-shade)" pointer-events="none"')
     }
     cards+=group(card,'data-slot="'+chip+'" aria-pressed="'+selected+'" data-tip="S'+id+' · Frame '+(frame+1)+' · Chip #'+chip+'"')
    }
    art+=group(cards,'data-column="'+(frame+1)+'"')
   }
   // Only the rack gets an enclosure. Individual PE and L1 faces remain bare.
   if(!isFront()){
    const [a,b,c,d]=planeAxes[right.view],mirror=right.view===2
    const shell=projectMaterialBox?.({anchor:at(mirror?x+rackW+4:x-4,sy-4,-4),size:[rackW+8,depth+8,rise+8]},
     {scale:1,axes:mirror?[-a,-b,c,d]:[a,b,c,d]})
    if(shell)art+='<path data-rack-shell="" d="'+shell.path+'" fill="none" stroke="#bbbfc5" stroke-opacity=".54" stroke-width=".85" pointer-events="none"/>'
   }
   art+=clusterLabel(cx,cy+28,'S'+id,22,sel?silver.glint:'#b8bac0')
   n.innerHTML=art
   if(right.view===2)su.after(n)
   else g.append(n)
  })
 }
 function serverStack(g,paint){
  V.buildServerScene(g,model,paint,state,pal,callbacks)
  const chips=[...g.querySelectorAll('[data-atlas-hit]')]
  const host=E.HOSTS[state.hwHost]
  const {at,solid}=clusterGeometry()
  g.replaceChildren()
  g.innerHTML='<defs><marker id="atlas-port" markerUnits="userSpaceOnUse" markerWidth="4" markerHeight="4" refX="2" refY="2"><circle cx="2" cy="2" r="1.3" fill="#9698a3"/></marker></defs>'
  // Keep the glyph's package rim and CPU fasteners. The lifted die
  // and six pads occupy the centre and must shade the board below.
  if(right.view===0)g.querySelector('defs').insertAdjacentHTML('beforeend',
   '<clipPath id="atlas-cpu-rim" clipPathUnits="objectBoundingBox"><path clip-rule="evenodd" d="M0 0H1V1H0Z M.228 .066H.69L.73 .198V.807H.27L.228 .675Z"/></clipPath>'+
   '<clipPath id="atlas-npu-rim" clipPathUnits="objectBoundingBox"><path d="M0 .95H1V1H0Z M0 0H.03V.95H0Z"/></clipPath>')
  const pitch=80,chipY=130,depth=48,portY=chipY+depth,cpuH=7,chipH=9,portZ=chipH/2
  // The shared 48×36 symbols provide the package details. Extrude the
  // housing and the two different die footprints separately in world space.
  function device(kind,x,id,sel){
   const cpu=kind==='cpu',y=cpu?0:chipY,h=cpu?cpuH:chipH
   const clip=right.view===0?' clip-path="url(#atlas-'+kind+'-rim)"':''
   const cap=`<use${clip} href="#deployment-hw-${kind}" x="${x-32}" y="${y}" width="64" height="${depth}"/>`
   const body=solid(x-32,y,64,depth,0,h,sel?silver.body:'#555965',cap)
   const w=cpu?29:59,d=cpu?29:20
   const label=transform(clusterLabel(0,5,cpu?id:'#'+id,15,'#16151c'),
    translate(x,y+24)+(isFront()?'':' scale(1 1.28)'))
   const lid=solid(x-w/2,y+(depth-d)/2,w,d,h,cpu?3:2.6,sel?silver.light:'#c5c6cb',label)
   if(cpu||isFront())return body+lid
   // Six unlabelled pads from the 146×106 NPU symbol. Use its original
   // footprint, without assigning a WSE memory type or capacity to them.
   const scale=64/146
   const row=dy=>[6,52,98].map(dx=>solid(x+(dx-73)*scale,y+depth/2+(dy-53)*scale,
    42*scale,21*scale,h,1.6,sel?silver.mid:'#83848b')).join('')
   return body+row(6)+lid+row(79)
  }
  for(let base=0;base<chips.length;base+=8){
   const frame=base/8+1,selected=state.hwChip-base-1
   const current=selected>=0&&selected<8
   const panel=svg('g',{'data-frame':frame,'data-current':current,transform:translate(...at((frame-1)*(8*pitch+76),0))})
   g.append(panel)
   const links=svg('g',{'pointer-events':'none',fill:'none',stroke:'#828899','stroke-width':1.3,'marker-start':'url(#atlas-port)','marker-end':'url(#atlas-port)',
    transform:new DOMMatrix([...planeAxes[right.view],...at(0,0,portZ)])})
   // Every pair gets a separate lane and terminates on two real front pads.
   const pad=(i,j)=>pitch*i+7*((j<i?i-1-j:7-j+i)-3)
   for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
    const active=i===selected||j===selected
    const lane=portY+24+(j-i-1)*28+i*3.5
    const wire=svg('path',{'data-pair':(base+i+1)+'-'+(base+j+1),'data-incident':active,
     d:`M${pad(i,j)} ${portY}V${lane}H${pad(j,i)}V${portY}`})
    if(active)links.append(wire)
    else{wire.setAttribute('opacity',.45);links.prepend(wire)}
   }
   const hosts=[],cards=[],cables=svg('g',{'pointer-events':'none'})
   for(let i=0;i<8;i++){
    const chip=chips[base+i],id=base+i+1,sel=selected===i,x=i*pitch
    const experts=chip.querySelector('text:last-of-type').textContent
    const cpu=svg('g',{'data-cpu':id,'aria-pressed':sel})
    interactive(cpu,host.cpu+' CPU '+id,host.part+' · '+host.memory+' · H2D '+host.h2d+'\nS'+state.hwServer+' / Chip #'+id,handlers.get(chip))
    // Terminate at the visible rear rim without changing the cable slope.
    const [ax,ay,bx,by]=planeAxes[0]
    const rear=right.view===0?chipY-(chipH-cpuH/2)/(by-bx*ay/ax):chipY
    const start=at(x,depth,cpuH/2),end=at(x,rear,cpuH/2),port=sel?gold.light:'#999ca7'
    cpu.innerHTML=device('cpu',x,id,sel)
    chip.dataset.chip=id
    chip.setAttribute('aria-pressed',sel)
    chip.dataset.experts=experts
    chip.innerHTML=device('npu',x,id,sel)
    cables.insertAdjacentHTML('beforeend',path([start,end],port,sel?3:2)+circle(start,2,port))
    for(let j=0;j<8;j++)if(i!==j)
     chip.insertAdjacentHTML('beforeend',circle(at(pad(i,j),portY,portZ),1.8,sel||j===selected?gold.light:'#898c97',
      'data-peer="'+(base+j+1)+'"'))
    hosts.push(cpu);cards.push(chip)
    if(sel)panel.dataset.experts=experts
   }
   if(right.view===2){hosts.reverse();cards.reverse()}
   panel.append(...hosts,cables,...cards,links)
   const header=clusterLabel(-32,-43,'Frame '+frame+'  ·  8-Card Full Mesh',21,current?silver.light:'#e5e5ea','start')+
    clusterLabel(592,-43,'7 × UB X4  ·  784 GB/s',18,'#adafb9','end')+
    clusterLabel(-32,-14,host.cpu+' CPU  ·  H2D '+host.h2d,17,'#adafb9','start')+
    clusterLabel(592,-14,current?'WSE #'+state.hwChip+'  ·  '+panel.dataset.experts:'8 WSE Chips',18,current?silver.light:'#adafb9','end')
   if(current)panel.append(svg('circle',{'data-frame-inlet':'',cx:280,cy:at(280,0,24)[1]-72,r:1,fill:'none'}))
   panel.insertAdjacentHTML('beforeend',transform(header,new DOMMatrix([1,planeAxes[right.view][1],0,1,...at(0,0,24)])))
  }
 }
 // Keep the hardware geometry stable when the K player advances.
 function buildPlane(id,paint,operands){
  const key=[right.view,portraitStack(),paint.layer.id,paint.op.id,state.hwServer,state.hwChip,state.hwCore,state.hwPe,state.hwUnit,state.hwReticleFilter].join('/')
  if(cache.get(id)?.key===key)return cache.get(id).node
  const g=svg('g',{class:'atlas-native'})
  // The frame captions define the top of this stage. Keep their bounds
  // independent of pixel rounding when the stack is fitted or zoomed.
  if(id==='server')g.setAttribute('text-rendering','geometricPrecision')
  const P=projector(),mode=isFront()?'top':'2.5d'
  state.focusCore=state.hwCore
  if(id==='supernode'){
   supernodeStack(g,P,mode,paint)
  }else if(id==='server'){
   serverStack(g,paint)
  }else if(id==='chip'){
   chipStack(g,P,mode,paint)
   for(const n of g.querySelectorAll('[data-core]')){
    const sel=n.dataset.core===state.hwCore
    n.dataset.deployed=paint.run.has(n.dataset.core)
    n.setAttribute('aria-pressed',sel)
    n.dataset.tip=n.dataset.core+' · '+(paint.run.has(n.dataset.core)?paint.op.name:'未部署当前算子')
    for(const cell of n.querySelectorAll('[data-die-pe]')){
     const on=sel&&+cell.dataset.diePe===state.hwPe
     cell.setAttribute('aria-pressed',on)
     cell.setAttribute('fill',sel?(on?silver.glint:silver.mid):n.dataset.deployed==='true'?'#7a7c80':'#303134')
     cell.setAttribute('stroke','none')
     cell.dataset.tip=cell.dataset.atlasHit+'\n'+(paint.run.has(n.dataset.core)?paint.op.name+' · 部署核':'当前算子未部署到此核')+'\n点击查看核内结构'
     cell.setAttribute('tabindex',on?0:-1)
    }
   }
  }else if(id==='core'||id==='pe'){
   coreStack(g,P,operands)
   if(id==='pe')g.replaceChildren(g.querySelector('[data-pe][aria-pressed=true]'))
  }
  // Keep object labels and use the host's stage headers.
  for(const n of g.querySelectorAll('text[font-size="19"],text[font-size="21"]')){
   if(id==='core'||!n.textContent.match(/^(UBL|Server S|S[0-9]+ \/ Chip)/))continue
   if(n.parentNode.hasAttribute('transform'))n.parentNode.remove()
   else{n.nextElementSibling?.remove();n.remove()}
  }
  cache.set(id,{key,node:g,parts:right.view===0?prepareVolumes(g,id):[]})
  return g
 }
 function svg(name,attrs={}){
  const n=document.createElementNS('http://www.w3.org/2000/svg',name)
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v)
  return n
 }
 function anchor(n,fy=.5){
  const b=n.getBBox()
  let p=new DOMPoint(b.x+b.width/2,b.y+b.height*fy)
  for(let el=n;el!==right.world;el=el.parentNode){
   const transform=el.transform?.baseVal.consolidate()
   if(transform)p=p.matrixTransform(transform.matrix)
  }
  return p
 }
 function fit(id){
  const n=right.world.querySelector(id==='pe'?'[data-pe][aria-pressed=true]':'[data-atlas-stage="'+id+'"]')
  if(!n)return
  const box=n.getBBox(),p=anchor(n)
  const k=n.getCTM().a/right.world.getCTM().a
  const width=box.width*k,height=box.height*k
  right.focus({x:p.x-width/2,y:p.y-height/2,width,height},id==='pe'?.72:.91)
 }
 function enter(id,node){
  stopSpatial();hide()
  const back=levels.indexOf(id)<levels.indexOf(current)
  if(!node&&!back&&id!==current){
   const selected={supernode:'data-server',server:'data-chip',chip:'data-core',core:'data-pe'}
   node=right.world.querySelector('['+selected[current]+'][aria-pressed=true]')
  }
  const box=(node||right.world).getBoundingClientRect()
  const source={x:box.x+box.width/2,y:box.y+box.height/2,width:box.width,back}
  current=active=id
  spatialUpdate()
  right.focus(undefined,1,node||back?source:null)
 }
 function up(){
  if(!drill||current==='supernode')return false
  enter(levels[levels.indexOf(current)-1])
  return true
 }
 function switchLayout(next){
  if(next===drill)return
  stopSpatial();hide()
  drill=next;focused='';detail=true
  active=drill?current:'core'
  spatialUpdate()
  right.focus()
 }
 function zoom(id){
  if(drill)return enter(id)

  stopSpatial();hide()
  active=id
  const expand=id==='core'||id==='pe'||(detail&&id!=='chip')
  const changing=detail!==expand
  // First expand in context. Only a second request zooms the camera.
  focused=focused===id||changing&&id!=='pe'?'':id
  if(changing){
   detail=expand
   spatialUpdate()
  }
  updateCrumbs()
  if(focused)fit(focused)
  else right.focus()
 }
 function home(){
  focused=''
  active=drill?current:detail?'core':'chip'
  updateCrumbs()
 }
 function updateCrumbs(){
  right.world.querySelector('.atlas-wire')?.classList.toggle('quiet',!!focused)
  const nav=$('#hardware-path')
  if(!nav.childElementCount){
   levels.slice(1).forEach((id,i)=>{
    if(i)nav.insertAdjacentHTML('beforeend','<i aria-hidden="true">›</i>')
    const b=document.createElement('button')
    b.dataset.level=id;b.onclick=()=>zoom(id)
    nav.append(b)
   })
  }
  for(const b of document.querySelectorAll('#hardware-view button')){
   const next=b.dataset.layout==='drill'
   b.setAttribute('aria-pressed',next===drill)
   b.onclick=()=>switchLayout(next)
  }
  const path=names()
  nav.querySelectorAll('button').forEach((b,i)=>{
   b.textContent=path[i]
   b.setAttribute('aria-pressed',b.dataset.level===active)
   const action=drill?'查看 '+titles[i+1]:!detail&&b.dataset.level==='core'?'展开核内结构':
    detail&&b.dataset.level==='chip'?'收起核内结构':
    focused===b.dataset.level?'返回总览':'聚焦 '+titles[i+1]
   b.dataset.tip=action+' · '+path[i]
  })
 }
 function goldLinks(item){
   // Copper needs attached SVG paths for port styles and gradient bounds.
   if(!item.querySelector('[data-ep-copper-overlay]')){
    LingquHardware.applyCopper(item.querySelector('.atlas-native'),'[data-incident=true]')
    // Keep the shared port geometry and shade only the selected seven links.
    for(const gradient of item.querySelectorAll('[data-ep-copper-defs] linearGradient'))
     Array.from(gradient.children).forEach((stop,j)=>stop.setAttribute('stop-color',
      [gold.light,gold.body,gold.glint,gold.body,gold.mid][j]||gold.body))
    for(const link of item.querySelectorAll('[data-ep-copper-overlay]')){
     link.firstElementChild.style.setProperty('stroke',gold.shadow,'important')
     link.children[2].style.setProperty('stroke',gold.glint,'important')
    }
    item.querySelector('[data-ep-copper-defs] circle')?.setAttribute('fill',gold.light)
   }
 }
 function draw(data,tensors){
  const items=[]
  const paint=placement(),world=right.world
 
  const route=names(),deployed=paint.run.has(state.hwCore)
  const details=[label()+' · K '+(spatial.slice+1)+' / '+data.steps,'8 Servers · 2 × 8 / Server',route[1]+' · 16 Chips',route[2]+' · '+paint.run.size+' / 120 Cores',route[3]+(deployed?' · 4 PE 共享 L1':' · 未部署此算子')]
  spatialReadout(data)
  $('#queue-index').textContent=data.link
  const status=$('#readout .progress')
  status.querySelector('span').textContent=op[1]+' · L'+layer
  status.dataset.tip=[label(),...data.tensors.map(t=>t.slice),note(),'选择模型层、算子与张量分块'].join('\n')
  wafer.querySelector('svg').ariaLabel='WSE Atlas · Tensor → Supernode → Server → Chip → Core → PE'
  updateCrumbs()
  world.replaceChildren()
  world.style.setProperty('--atlas-silver',silver.body)
  world.style.setProperty('--atlas-silver-dark',silver.shadow)

  if(drill){
   const item=svg('g',{'data-plane':current,'data-atlas-stage':current})
   item.append(buildPlane(current,paint,data.tensors))
   world.append(item)
   if(current==='server')goldLinks(item)
   if(right.view===0)appendVolumes(items,current,1,0,0)
   showMaterial(items)
   return
  }
  // One vertical stack at every aspect ratio. Wide panes use the empty
  // side margins for labels rather than wrapping into a second column.
  const portrait=portraitStack()
  const planes=[],hulls=[]
  const limits=[[820,174],[820,274],[824,322],[860,840],[800,portrait?760:655]]
  const selected=['K '+(spatial.slice+1)+' / '+data.steps,'128 Chips',route[1],route[2],state.hwCore+' / '+route[4]]
  let bottom=0
  for(const id of levels.slice(0,detail?5:4)){
   const i=planes.length
   const box=svg('g',{'data-plane':id})
   const item=svg('g',{'data-atlas-stage':id})
   if(i===0)item.innerHTML=tensors.body.replace('data-plane="tensor"','data-atlas-tensor=""')
   else item.append(buildPlane(id,paint,data.tensors))
   box.append(item);world.append(box)
   if(id==='server')goldLinks(item)
   const b=item.getBBox(),[w,h]=limits[i]
   // Hidden panes report an empty SVG box until the next resize.
   const fit=b.width&&b.height?Math.min(w/b.width,h/b.height):1
   const k=id==='core'?fit*.85:fit
   const height=k*b.height
   const y=bottom+height/2+(i?(portrait?68:30):0)
   item.setAttribute('transform','scale('+k+') '+translate(-b.x-b.width/2,-b.y-b.height/2))
   box.setAttribute('transform',translate(0,y))
   if(i&&right.view===0){
    const dx=-k*(b.x+b.width/2),dy=y-k*(b.y+b.height/2)
    appendVolumes(items,id,k,dx,dy)
    if(projectMaterialBox)hulls.push('<use href="#atlas-hull-'+id+'" transform="'+translate(dx,dy)+' scale('+k+')"/>')
   }
   if(i>=3)box.dataset.assembly=id
   const heading=svg('g',{'aria-label':'聚焦 '+titles[i],class:'atlas-label',role:'button',tabindex:0,'data-zoom':id,'data-tip':'聚焦 '+titles[i]+'\n'+details[i]})
   if(portrait){
    const dy=-height/2-18
    heading.innerHTML=rect(-424,dy-26,848,39,'transparent')+tag(-424,dy,titles[i]+' ↗',29,ink)+
     txt(423,dy,details[i],22,dim,'end','name')
   }else{
    const dy=i===3?-height*.25:i===4?-height*.36:0
    heading.innerHTML=rect(-835,dy-53,320,98,'transparent')+tag(-835,dy-4,titles[i]+' ↗',43,ink)+tag(-835,dy+39,selected[i],32,silver.light)
    const info=svg('g',{'pointer-events':'none',class:'atlas-summary'})
    const row=(y,name,value)=>tag(494,y-3,name,34,'#dedee5')+tag(494,y+35,value,28,dim)
    if(i===3)info.innerHTML=row(dy,'L2 SRAM','142 MB / Core')+row(-dy,'Logic Die',paint.run.size+' / 120 Cores')
    else if(i===4)info.innerHTML=row(-height*.29,'L1 · Shared','4 PE 共享')+row(height*.24,'PE · Local','L0 / Cube / Vector / Scalar')
    else info.innerHTML=tag(494,10,[label(),'8 Servers · '+route[1],'16 Chips · '+route[2]][i],30,'#b5b5bc')
    box.append(info)
   }
   box.append(heading)
   planes.push({item,y,height})
   bottom=y+height/2
  }
  showMaterial(items)
  const wires=svg('g',{class:focused?'atlas-wire quiet':'atlas-wire'})
  world.prepend(wires)
  if(hulls.length)occlude(world,[wires],'atlas-wire-mask',hulls.join(''))
  const selectors=['[data-operand="'+operand+'"][aria-pressed=true]','[data-slot][aria-pressed=true]','[data-chip][aria-pressed=true]','[data-sram-core][aria-pressed=true]','[data-l1-inlet]']
  const targets=planes.map(({item},i)=>anchor(item.querySelector(selectors[i])))
  const core=anchor(world.querySelector('[data-die-pe][aria-pressed=true]'))
  for(let i=0;i<planes.length-1;i++){
   const a=i===3?core:targets[i],pa=planes[i],pb=planes[i+1]
   const b=i===1?anchor(pb.item.querySelector('[data-frame-inlet]')):targets[i+1]
   const color=i>=2&&!deployed?'#82828a':gold.light
   const y=pa.y+pa.height/2+(portrait?12:15)
   let pts=[[a.x,a.y],[a.x,y],[b.x,y],[b.x,b.y]]
   // The centre gutter stays clear between the title and the count.
   if(portrait&&i!==3){
    const v=pb.y-pb.height/2-4
    const lane=Math.min(64,Math.max(-156,b.x))
    pts=[[a.x,a.y],[a.x,y],[lane,y],[lane,v],[b.x,v],[b.x,b.y]]
   }
   const line=svg('polyline',{points:pts.map(pt).join(' '),stroke:color,fill:'none','stroke-width':2.7,'stroke-linecap':'round','stroke-linejoin':'round','stroke-dasharray':'3 7','data-mapping':levels[i]})
   wires.append(line)
   wires.insertAdjacentHTML('beforeend',circle(pts[0],4,color)+circle(pts.at(-1),4,color))
  }
 }
 function coreInView(){
  const box=right.world.querySelector('[data-assembly=core]')?.getBoundingClientRect()
  const pane=wafer.getBoundingClientRect()
  return box&&box.top>=pane.top&&box.bottom<=pane.bottom&&box.left>=pane.left&&box.right<=pane.right
 }
 function pick(n,key){
  const head=n.closest('[data-zoom]')
  if(head){zoom(head.dataset.zoom);return true}
  const core=n.closest('[data-core]')
  const hit=n.closest('[data-atlas-hit]')||core?.querySelector('[data-die-pe="'+state.hwPe+'"]')
  if(!hit)return false
  stopSpatial()
  handlers.get(hit)()
  const slot=n.closest('[data-slot]')
  if(slot)state.hwChip=Number(slot.dataset.slot)
  if(drill){
   if(key!=='cursor'&&active!==current){
    enter(active,n.closest('[data-pe],[data-core]')||hit)
    if(key)right.world.querySelector('[data-atlas-hit][tabindex="0"]')?.focus({preventScroll:true})
    return true
   }
   active=current
  }
  const id=hit.dataset.atlasHit
  const openCore=!drill&&active==='core'&&key!=='cursor'
  const refit=openCore&&(!detail||!!focused||!coreInView())
  if(openCore){detail=true;focused=''}
  spatialUpdate()
  if(refit)right.focus()
  else if(focused==='pe')fit(focused)
  if(key&&openCore)right.world.querySelector('[data-pe][aria-pressed=true]').focus({preventScroll:true})
  else if(key)[...right.world.querySelectorAll('[data-atlas-hit]')].find(e=>e.dataset.atlasHit===id)?.focus({preventScroll:true})
  return true
 }
 function key(e){
  const hit=e.target.closest('[data-die-core],[data-sram-core]')
  if(!hit||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return false
  e.preventDefault()
  const idx=+(hit.dataset.dieCore||hit.dataset.sramCore).slice(1)
  const delta={ArrowUp:-6,ArrowDown:6,ArrowLeft:-1,ArrowRight:1}[e.key]
  const next=right.world.querySelector(hit.dataset.sramCore?'[data-sram-core="c'+((idx+120+delta)%120)+'"]':'[data-die-core="c'+((idx+120+delta)%120)+'"][data-die-pe="'+state.hwPe+'"]')
  if(next)pick(next,'cursor')
  return true
 }
 function pulse(){
  for(const [i,path] of [...right.world.querySelectorAll('[data-mapping]')].entries())
   path.animate([{strokeDashoffset:24},{strokeDashoffset:0}],{delay:i*100,duration:320})
 }
 // Use the same compiled layer families while the graph is still unloaded.
 const kinds=Array.from({length:40},(_,i)=>{
  const {family}=layers.get('L'+i)
  if(family.startsWith('SWA'))return 'SWA'
  if(family.startsWith('C2S')||family==='C1KS')return 'Full'
  return family==='C1S'?'Reindex':'Reuse'
 })
 return {kinds,draw,home,up,pick,note,pulse,key,operand:i=>{operand=i},reset(){focused='';updateCrumbs()}}
})()
