import {cabinet,fleetMark} from './lod-symbols.mjs'
import {lift,bladePart,bladePalette,packageSurface,diePalette} from './lod-palette.mjs'

// LOD 0 is the native reference. Resolve colours for new paths only,
// never install styles on the source SVG or its shared <use> definitions.
function bladeSurface(node,p){
 if(node.closest('#cpu-root')){
  if(node.closest('.alloy'))return p.chip
  if(node.closest('.graphite'))return p.sink
  if(node.closest('.iron'))return p.recess
  if(node.closest('.steel'))return p.rail
 }
 if(node.closest('#fins,#front-fins'))return node.closest('.iron')?p.rib:p.sink
 if(node.closest('[data-link] .steel'))return p.link
 if(node.closest('.pcb'))return p.board
 if(node.closest('#nose .iron'))return p.recess
 if(node.closest('[data-plate] .alloy,[data-lid] .alloy'))return p.chip
 if(node.closest('#node-root .graphite,#node-root .iron,[data-plate] .steel'))return p.frame
 if(node.closest('#node-root .steel'))return p.rail
}
// Compile the currently visible native Anatomy artwork, including <use> targets.
// Resolve paint in its own document, then remove the dependency on scene CSS,
// animation groups, pattern fills and hidden sibling assemblies.
const ns='http://www.w3.org/2000/svg'
const round=n=>Math.round(n*1e4)/1e4
const num=(node,key)=>Number(node.getAttribute(key)||0)
function outline(node){
 switch(node.localName){
  case 'rect':{
   const w=num(node,'width'),h=num(node,'height')
   return 'M'+num(node,'x')+' '+num(node,'y')+'h'+w+'v'+h+'h-'+w+'Z'
  }
  case 'circle':{
   const r=num(node,'r')
   return 'M'+(num(node,'cx')-r)+' '+num(node,'cy')+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0'
  }
  case 'path':return node.getAttribute('d')
 }
}
// Retain the direction and grouping of each C05 surface at thumbnail scale.
// Each set shares its source plane, so the same marks work in both cameras.
const slots={
 memory:'M-12 -88h7v176h-7ZM5 -88h7v176h-7Z',
 fan:'M-21 -16h42v7h-42ZM-21 -4h42v7h-42ZM-21 8h42v7h-42Z',
 drive:'M-18 -55h36v9h-36Z',
 riser:'M-24 -60h10v70h-10ZM-5 -60h10v70h-10ZM14 -60h10v70h-10Z'
}
function artwork(svg,dark,blade,die){
 const pkg=packageSurface(dark)
 const rows=[],win=svg.ownerDocument.defaultView
 const styles=new WeakMap(),bounds=new WeakMap()
 function visit(node,parent,opacity=1){
  if(node.localName==='defs'||node.localName==='text'||node.hasAttribute('data-badge')||node.classList.contains('blade-shadow'))return
  if(!styles.has(node))styles.set(node,win.getComputedStyle(node))
  const style=styles.get(node)
  opacity*=Number(style.opacity)
  if(style.display==='none'||style.visibility==='hidden'||opacity<.03)return
  let m=parent
  const transforms=node.transform?.baseVal
  if(transforms)for(let i=0;i<transforms.numberOfItems;i++)m=m.multiply(transforms.getItem(i).matrix)
  if(node.localName==='use'){
   const ref=node.ownerDocument.getElementById(node.href.baseVal.slice(1))
   if(ref)visit(ref,m.translate(num(node,'x'),num(node,'y')),opacity)
   return
  }
  // At the closed-rack stop only the fascia is visible through the slot.
  if(node.id==='drawer'&&node.hasAttribute('clip-path')){
    const nose=node.querySelector('#nose')
    if(nose){
     const local=node.getScreenCTM().inverse().multiply(nose.parentNode.getScreenCTM())
     visit(nose,m.multiply(local),opacity)
    }
    return
  }
  if(node.localName==='g'){
   for(const child of node.children)visit(child,m,opacity)
   return
  }
  const d=outline(node)
  if(!d)return
  let fill=style.fill,stroke=style.stroke
  const cable=node.matches('.fiber,.sleeve,.locator')
  const silver=fill.includes('silver-contact')
  if(fill.startsWith('url(')){
    if(/reticle|mesh|lands|boardTracks|lane|matrix|store/.test(fill))return
    fill=fill.includes('graphite')?'#565656':silver?'#c9c9c9':fill.includes('silver')?'#ababab':dark?'#606060':'#d7d7dc'
  }
  if(fill==='none'&&!cable)return
  if(!bounds.has(node))bounds.set(node,node.getBBox())
  const box=bounds.get(node)
  const area=Math.abs(m.a*m.d-m.b*m.c)*box.width*box.height
  const top=node.matches('.iso-top,.rim-top')
  const shade=node.matches('.iso-shade')
  let paint=blade&&top&&bladeSurface(node,blade)
  const ambient=blade&&!dark&&top&&node.matches('.steel,.steel > .iso-top')&&node.closest('#cpu-root,#node-root')&&!node.closest('[data-plate],[data-link],[data-drive],[data-riser]')
  const pattern=node.parentElement.dataset.slots
  const cpu=blade&&top&&node.closest('#cpu-root')
  let reduced
  if(pattern){
   reduced=node===node.parentElement.firstElementChild?slots[pattern]:''
   paint=pattern==='drive'?blade.rib:blade.edge
  }else if(cpu&&node.matches('.plan-slab')){
   // Keep the actual centred top faces, dropping only the hidden underlay.
   if(node.closest('[data-drive],[data-riser]')&&!node.matches('.steel'))reduced=''
   if(node.closest('[data-plate]')&&!node.matches('.alloy'))reduced=''
  }
  if(top&&!blade){
   if(node.matches('.rim-top'))paint=pkg.rim
   else if(node.closest('#package-parts .pcb'))paint=pkg.board
   else if(node.closest('[data-memory] .alloy'))paint=pkg.memory
   else if(node.closest('[data-die] .alloy,[data-die] .subject'))paint=pkg.chip
   else if(!dark&&node.closest('.pcb,.graphite,.seat,#core-substrate'))paint=pkg.board
   else if(!dark&&node.closest('.iron,.steel,.stack'))paint=pkg.memory
   else if(!dark&&node.closest('.silicon-face')&&!node.closest('[data-core-site]'))paint=pkg.rim
  }
  // Preserve both CPU caps and the peripheral banks, even when their
  // projected footprint is below the area threshold in the oblique view.
  const dieCap=die&&top&&node.closest('.silicon-face')
  if(die&&node.matches('.iso-fill')&&node.closest('[data-tip]'))paint=die.front
  if(die&&top){
   if(dieCap)paint=node.closest('[data-core-site]')?die.core:die.bank
   else if(!node.closest('[data-tip]'))paint=die.board
  }
  if(blade&&shade&&node.closest('#node-root,#cpu-root'))fill=blade.sink
  const bank=node.closest('#fins,#front-fins')
  const fineFin=bank?.id==='fins'
  // Keep every third top face, with the same spacing as the 3D ribs.
  const rib=bank&&top&&node.closest('.iron')
  const slab=rib&&(rib===node?node.parentElement:rib)
  const stripe=slab&&Array.prototype.indexOf.call(bank.children,slab)%3===2
  const mark=node.closest('[data-unit],[data-core-site],[data-plate],[data-die],[data-memory],[data-lid]')
  const module=!!node.closest('[data-module],[data-socket]')
  const jack=node.closest('[data-jack],[data-port]')
  const port=jack&&node.localName==='rect'&&num(node,'width')>10&&num(node,'height')>5
  // The first fascia rectangle in each slot is its outer shell.
  const slot=node.closest('[data-slot]:not(#drawer)')&&node.localName==='rect'&&num(node,'width')>500
  const priority=top&&(!!mark||!!node.closest('[data-link],[data-fan]'))
  const base=node.matches('.iso-fill')
  const owner=node.closest('[data-memory],[data-die],[data-unit],[data-link],[data-core-site],[data-plate],[data-lid],[data-fan],[data-drive],[data-riser],[data-layer],[data-ride]')
  const floor=top&&!!node.closest('.seat')&&!!node.closest('[data-core-site],[data-unit],[data-memory],[data-die]')
  const fan=top&&!!node.closest('[data-fan] .iron')
  const intermediate=top&&node.closest('.iso-solid')?.nextElementSibling?.classList.contains('iso-solid')&&!!node.closest('[data-unit],[data-core-site],[data-die],[data-layer="3"]')
  if(!area&&!cable)return
  rows.push({ambient:!!ambient,dieCap:!!dieCap,pattern,reduced,area,base,floor,fan,owner,silver,span:Math.sqrt(box.width*box.height),paint,fineFin,stripe,top,module,slot,port,intermediate,shade,cable,priority,circle:node.localName==='circle',d,fill,stroke,opacity,
   matrix:[m.a,m.b,m.c,m.d,m.e,m.f].map(v=>Number(v.toPrecision(8))).join(' ')})
 }
 visit(svg.querySelector('#geometry'),new win.DOMMatrix())
 return rows
}
function compile(rows,level,dark,contact){
 const large=level===1,max=rows.reduce((n,r)=>Math.max(n,r.area),0)
 const threshold=max*(large?.00075:.014)
 const svg=document.createElementNS(ns,'svg')
 const budget=large?550:110
 const required=r=>r.dieCap||r.pattern||r.fan||large&&r.stripe||r.cable||r.slot||r.module&&r.base||r.port
 const singleSink=rows.every(r=>r.fineFin)
 const chosen=rows.filter(r=>{
  if(!large&&r.reduced!==undefined)return !!r.reduced
  if(r.floor)return false
  if(!large&&r.fineFin&&!singleSink)return false
  if(required(r))return true
  return r.area>=threshold*(r.priority?.2:1)&&(large||!r.intermediate&&(!r.shade||r.area>max*.15))
 })
 // Keep the panel body even when the required port rows exceed the budget.
 const score=r=>required(r)||r.area>=max*.15?Infinity:r.area*(r.top?1.6:1)*(r.priority?1.7:1)
 const sorted=chosen.sort((a,b)=>score(b)-score(a))
 const keep=new Set(sorted.slice(0,budget))
 if(chosen.length>budget){
  const cutoff=score(sorted[budget-1])
  for(const r of sorted.slice(budget))if(score(r)>=cutoff*.999)keep.add(r)
 }
 // Cast once per major surface. This avoids a halo around every stacked
 // memory layer, screw or fin, and caps filter cost on large assemblies.
 const faces=new Map()
 for(const r of rows)if(keep.has(r)&&r.top&&!r.stripe&&r.area>=max*.009&&(r.area<max*.8||r.d.includes('ZM')))
  faces.set(r.owner||r,r)
 const raised=new Set([...faces.values()].sort((a,b)=>b.area-a.area).slice(0,16))
 let last='',path,skip=0
 for(const r of rows){
  if(!keep.has(r))continue
  if(r.circle&&chosen.length>budget&&++skip%(large?2:5)!==0)continue
  // Retain the native computed paint. The only stroked marks are actual
  // cable centre lines. Faces never receive an artificial perimeter.
  const stroke=r.cable?r.stroke:'none'
  let fill=r.paint||r.fill
  if(large&&dark&&contact&&r.silver){
   if(!svg.firstElementChild?.matches('defs')){
    const defs=document.createElementNS(ns,'defs')
    const gradient=contact.cloneNode(true)
    gradient.id='lod-silver-contact'
    defs.append(gradient);svg.prepend(defs)
   }
   fill='url(#lod-silver-contact)'
  }
  const shadow=r.ambient&&r.area>=max*.9?lift(r.span*1.5,false):raised.has(r)?lift(Math.min(r.span*3,r.span*Math.sqrt(max/r.area)),dark):''
  const key=[r.matrix,fill,stroke,r.opacity,shadow].join('/')
  if(key!==last||r.d.includes('ZM')){
   path=document.createElementNS(ns,'path')
   path.setAttribute('transform','matrix('+r.matrix+')')
   path.setAttribute('fill',fill)
   if(shadow)path.style.filter=shadow
   if(r.d.includes('ZM')&&!r.shade)path.setAttribute('fill-rule','evenodd')
   if(stroke!=='none'){
    path.setAttribute('stroke',stroke)
    path.setAttribute('stroke-width',large?1.6:2.4)
    path.setAttribute('vector-effect','non-scaling-stroke')
   }
   if(r.opacity<1)path.setAttribute('opacity',round(r.opacity))
   svg.append(path);last=key
  }
  path.setAttribute('d',(path.getAttribute('d')||'')+(large?r.d:r.reduced??r.d).replace(/-?\d+\.\d+/g,n=>String(round(Number(n)))))
 }
 if(!svg.children.length)throw Error('SVG 没有可见路径')
 if(!raised.size&&max)svg.lastElementChild.style.filter=lift(sorted[0].span,dark)
 return svg
}
// Place the reduced assembly in the native camera's coordinate system. Its
// nested SVG keeps the same physical front/side proportions through zoom.
function assemblyView(svg,target,{rack,fleet},dark,level){
 const image=document.createElementNS(ns,'svg')
 const top=svg.querySelector('#geometry').classList.contains('top-view')
 image.innerHTML=rack?cabinet(rack,false,dark,top,true):fleetMark(fleet,dark,top,level)
 const bounds=target.getBoundingClientRect(),inverse=svg.getScreenCTM().inverse()
 const a=new DOMPoint(bounds.left,bounds.top).matrixTransform(inverse)
 const b=new DOMPoint(bounds.right,bounds.bottom).matrixTransform(inverse)
 for(const [k,v] of Object.entries({x:a.x,y:a.y,width:b.x-a.x,height:b.y-a.y}))image.firstElementChild.setAttribute(k,v)
 return image
}
export function svgViews({svg,target},dark,hosts,entry){
 const blade=bladePart(entry?.id)&&bladePalette(dark)
 const rows=entry.lod.fleet?null:artwork(svg,dark,blade,entry.lod.die&&diePalette(dark))
 const contact=svg.querySelector('#silver-contact')
 const views=hosts.map((host,i)=>{
  const image=entry.lod.fleet||i===1&&entry.id==='compute-cabinet'
   ?assemblyView(svg,target,entry.lod,dark,i+1)
   :compile(rows,i+1,dark,contact)
  host.replaceChildren(image)
  return {image,nodes:image.querySelectorAll('*').length+1}
 })
 function update(){for(const {image} of views)image.setAttribute('viewBox',svg.getAttribute('viewBox'))}
 update()
 return {views,update,dispose(){}}
}
