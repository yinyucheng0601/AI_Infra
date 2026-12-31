import {symbol} from './lod-symbols.mjs'
import {glViews} from './lod-gl.js'
import {svgViews} from './lod-svg.js'

const num=n=>n.toLocaleString('en-US')
import {counts} from './lod-symbols.mjs'
const labels=['精细','结构','简化','符号']
const summary=['原生细节','保留主要部件','突出轮廓和布局','同类共用标记']
const $=s=>document.querySelector(s)
function svgURL(svg){
 const xml=typeof svg==='string'?svg:new XMLSerializer().serializeToString(svg)
 return URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}))
}
async function raster(svg,w,h){
 // Give the SVG decoder a definite viewport. An SVG with just a viewBox
 // otherwise gets stretched to the destination dimensions by drawImage.
 const copy=svg.cloneNode(true)
 copy.setAttribute('width',w);copy.setAttribute('height',h)
 copy.setAttribute('preserveAspectRatio','xMidYMid meet')
 const img=new Image(),url=svgURL(copy)
 try{img.src=url;await img.decode();return img}
 finally{URL.revokeObjectURL(url)}
}
function originalSVG(svg){
 const copy=svg.cloneNode(true)
 copy.querySelectorAll('.away:not(defs *)').forEach(e=>e.remove())
 const css=document.createElementNS(svg.namespaceURI,'style')
 css.textContent=Array.from(svg.ownerDocument.querySelectorAll('style'),s=>s.textContent).join('\n')
   .replaceAll('body.iso','svg.iso').replaceAll(/fixed/g,'static')
 copy.classList.add('iso')
 copy.dataset.theme=svg.ownerDocument.body.dataset.theme
 copy.prepend(css)
 copy.setAttribute('width',svg.clientWidth);copy.setAttribute('height',svg.clientHeight)
 return copy
}
// The comparison controls a single native camera. Gestures on the reduced
// panes are forwarded in local coordinates to preserve orbit limits and zoom.
function link(source,hosts,update,settled,signal){
 const el=source.svg||source.renderer.domElement,win=el.ownerDocument.defaultView
 let frame=0,until=0
 const tick=()=>{
  if(signal.aborted)return
  update()
  frame=performance.now()<until?requestAnimationFrame(tick):0
  if(!frame)settled()
 }
 function changed(){
  until=performance.now()+800
  if(!frame)frame=requestAnimationFrame(tick)
 }
 for(const event of ['pointerdown','pointermove','pointerup','pointercancel','wheel','dblclick']){
  el.addEventListener(event,e=>{if(event!=='pointermove'||e.buttons)changed()},{signal,passive:true})
  for(const host of hosts)host.addEventListener(event,e=>{
    if(event==='pointermove'&&!e.buttons)return
    if(event==='pointerdown')host.setPointerCapture(e.pointerId)
    if(event==='wheel')e.preventDefault()
    const rect=host.getBoundingClientRect()
    const C=event==='wheel'?win.WheelEvent:event==='dblclick'?win.MouseEvent:win.PointerEvent
    const init={bubbles:true,cancelable:true,clientX:e.clientX-rect.left,clientY:e.clientY-rect.top,
      buttons:e.buttons,button:e.button,pointerId:e.pointerId,pointerType:e.pointerType,
      deltaX:e.deltaX,deltaY:e.deltaY,deltaMode:e.deltaMode,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey}
    // Capture belongs to the visible parent pane for forwarded events.
    const capture=el.setPointerCapture,release=el.releasePointerCapture
    el.setPointerCapture=el.releasePointerCapture=()=>{}
    try{el.dispatchEvent(new C(event,init))}
    finally{el.setPointerCapture=capture;el.releasePointerCapture=release}
  },{signal,passive:false})
 }
}
// The dense pass submits one shared camera-facing quad with per-instance
// translations. Rasterisation happens once per level, never per occurrence.
function board(canvas,T){
 if(!T){
  const ctx=canvas.getContext('2d')
  return {draw(image,w,h,n,cols,rows,size){
    canvas.width=w;canvas.height=h
    const x=(w-size*cols)/2,y=(h-size*rows)/2
    for(let i=0;i<n;i++)ctx.drawImage(image,x+(i%cols+.06)*size,y+(Math.floor(i/cols)+.06)*size,.88*size,.88*size)
    return 'Canvas · 共享位图'
  },dispose(){}}
 }
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,10)
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true}),4096)
 mesh.frustumCulled=false;scene.add(mesh)
 return {draw(image,w,h,n,cols,rows,size){
    renderer.setSize(w,h,false)
    const mat=new T.Matrix4()
    mesh.count=n
    mesh.material.map?.dispose()
    mesh.material.map=new T.CanvasTexture(image)
    mesh.material.map.colorSpace=T.SRGBColorSpace
    mesh.material.needsUpdate=true
    for(let i=0;i<n;i++){
     const x=(i%cols+.5-cols/2)*2*size/w,y=(rows/2-.5-Math.floor(i/cols))*2*size/h
     mat.makeScale(1.76*size/w,1.76*size/h,1).setPosition(x,y,-1)
     mesh.setMatrixAt(i,mat)
    }
    mesh.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
    return 'WebGL · '+renderer.info.render.calls+' 次调用 · '+num(renderer.info.render.triangles)+' 三角面'
  },dispose(){
    mesh.material.map?.dispose();mesh.material.dispose();mesh.geometry.dispose();mesh.dispose()
    renderer.dispose();renderer.forceContextLoss()
  }}
}
export function mountLOD({host,entry,type,top,theme,density,segment,persist,ui}){
 const dark=theme==='dark',gl=type==='gl'
 const abort=new AbortController(),{signal}=abort
 const extra=[]
 let proxy,grid,observer,lib,source,epoch=0
 const mark=symbol(entry.id,dark,entry.lod,top)
 for(let level=1;level<=3;level++){
   const node=document.createElement('figure')
   node.innerHTML='<div class="paneHead"><strong>LOD '+level+'</strong><span class="tag">'+labels[level]+'</span></div><div class="viewport"></div><div class="readings"></div>'
   host.append(node);extra.push(node)
 }
 const cards=[...host.children]
 const hosts=extra.slice(0,2).map(e=>e.querySelector('.viewport'))
 cards.forEach((card,i)=>{
   card.dataset.level=i
   const text=document.createElement('div')
   text.className='lod-meta'
   text.innerHTML='<span>'+(i===0?(gl?'Explorer · 3D':entry.lod.assembly?'C05 整板 · 补绘 SVG':'Anatomy · SVG'):summary[i])+'</span><span>× '+num(counts[i])+'</span>'
   card.querySelector('.paneHead').after(text)
 })
 const icon=extra[2].querySelector('.viewport')
 icon.innerHTML=mark
 if(entry.lod.plan||entry.lod.rack||entry.lod.fleet||entry.lod.die||entry.lod.core)icon.classList.add('plan-mark')
 const zone=$('#density')
 zone.innerHTML='<div class="densityHead"><h2>同屏预览</h2><div id="copies"></div><div id="strategy"></div></div><div class="field"><canvas aria-label="同屏图元排列"></canvas></div><div class="notes"><span id="densityInfo" aria-live="polite"></span><span>单体缓存复用 · 数量用于观察辨识度</span></div>'
 segment('#copies','同屏数量',counts.map(n=>[String(n),num(n)]),String(density.count),v=>{density.count=Number(v);refresh()})
 segment('#strategy','预览档位',[['auto','自动'],...labels.map((s,i)=>[String(i),'L'+i])],density.level,v=>{density.level=v;refresh()})
 const field=zone.querySelector('.field')
 const cache=new Map()
 async function sample(i){
  if(cache.has(i))return cache.get(i)
  const canvas=document.createElement('canvas')
  const size=i===3?320:512
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  // Uniformly fit the entire projected footprint into the shared tile.
  // The transparent padding is identical for WebGL and Canvas instances.
  const svg=icon.firstElementChild
  const {width,height}=i===3?svg.viewBox.baseVal:hosts[0].getBoundingClientRect()
  const k=size/Math.max(width,height)
  const w=k*width,h=k*height
  let image
  if(i===3)image=await raster(svg,w,h)
  else if(gl){
   if(i===0){lib.measure();image=source.renderer.domElement}
   else image=proxy.views[i-1].canvas
  }else image=await raster(i===0?originalSVG(source.svg):proxy.views[i-1].image,w,h)
  ctx.drawImage(image,(size-w)/2,(size-h)/2,w,h)
  if(!signal.aborted)cache.set(i,canvas)
  return canvas
 }
 async function refresh(){
  if(signal.aborted)return
  const n=density.count,i=density.level==='auto'?counts.indexOf(n):Number(density.level)
  persist()
  cards.forEach((e,k)=>e.dataset.current=k===i?'true':'false')
  if(!grid)return
  const seq=++epoch
  const dpr=Math.min(devicePixelRatio,2),w=Math.round(field.firstChild.clientWidth*dpr),h=Math.round(field.firstChild.clientHeight*dpr)
  if(!w||!h)return
  let cols=1
  for(let k=2;k<=n;k++)if(Math.min(w/k,h/Math.ceil(n/k))>Math.min(w/cols,h/Math.ceil(n/cols)))cols=k
  const rows=Math.ceil(n/cols)
  const size=Math.min(w/cols,h/rows)
  const image=await sample(i)
  if(seq!==epoch||signal.aborted)return
  const info=grid.draw(image,w,h,n,cols,rows,size)
  $('#densityInfo').textContent='LOD '+i+'  ×  '+num(n)+'　每格 '+Math.round(size/dpr)+' px　'+info
  field.dataset.count=n;field.dataset.level=i
 }
 const readings=(i,m)=>extra[i].querySelector('.readings').innerHTML=ui.renderMetrics(m,{inline:true})
 function rebuild(){
  if(signal.aborted)return
  source=lib.lodSource()
  proxy?.dispose()
  proxy=gl?glViews(source,entry,hosts,dark):svgViews(source,dark,hosts,entry)
  for(const [i,v] of proxy.views.entries())readings(i,gl?[['三角面',num(v.triangles)],['调用',1]]:[['独立节点',num(v.nodes)]])
  readings(2,gl?[['三角面',2],['面片',1]]:[['符号节点',icon.querySelectorAll('svg *').length+1]])
  cache.clear()
 }
 return {
  async draw(api){
   lib=api
   rebuild()
   grid=board(field.firstChild,source.THREE)
   link(source,hosts,()=>proxy.update(),()=>{cache.clear();refresh()},signal)
   await refresh()
   if(signal.aborted)return
   let width=hosts[0].clientWidth,height=hosts[0].clientHeight,raf
   observer=new ResizeObserver(()=>{
    cancelAnimationFrame(raf)
    raf=requestAnimationFrame(()=>{
     if(signal.aborted)return
     if(width!==hosts[0].clientWidth||height!==hosts[0].clientHeight){
       width=hosts[0].clientWidth;height=hosts[0].clientHeight
       rebuild()
     }
     refresh()
    })
   })
   observer.observe(hosts[0]);observer.observe(field)
   for(const card of cards)card.dataset.ready=entry.id
  },
  dispose(){
   abort.abort();observer?.disconnect();proxy?.dispose();grid?.dispose()
   for(const node of extra)node.remove()
   const first=cards[0]
   first.querySelector('.lod-meta')?.remove()
   delete first.dataset.current;delete first.dataset.level
   zone.replaceChildren()
  }
 }
}
