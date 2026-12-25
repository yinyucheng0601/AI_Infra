const $=s=>document.querySelector(s)
const graph=$('#graph'), wafer=$('#wafer'), divider=$('#divider'), tip=$('#tip')
let usingAtlas=false
let layer=0, op, atlas, inspection, comparison=false
const views=['2.5D','Front','Side']
const projections=[['query','Query 投影','Wq','X','Q'],['kvproj','KV 投影','Wkv','X','KV'],['output','输出投影','Wo','H','O']]
const sparse=[['qk','QK','K','Q','Score'],['pv','PV','Vᵀ','P','O'],...projections]
function choices(){return (architecture?.kinds||atlasStack.kinds)[layer]==='SWA'?projections:sparse}
function label(){return 'L'+layer+' · '+(architecture?.kinds||atlasStack.kinds)[layer]+' / '+op[1]}
let tipNode
const hide=()=>{tip.hidden=true;tipNode=null}
const tipSelector='[data-tip],[data-tooltip]'
function showTip(node,x,y){
 const str=node.dataset.tip||node.dataset.tooltip
 if(!str||node.closest('.moving'))return hide()
 const lines=str.split('\n')
 tipNode=node
 tip.replaceChildren(...lines.map((line,i)=>{
  const part=document.createElement(i?'div':'strong')
  part.textContent=line
  return part
 }))
 tip.classList.toggle('card',lines.length>1)
 const color=node.dataset.hue
 tip.classList.toggle('keyed',!!color)
 if(color)tip.style.setProperty('--tip-accent',color)
 const pane=node.closest('section')?.getBoundingClientRect()
 const left=pane?.left??0,right=pane?.right??innerWidth,top=pane?.top??0,bottom=pane?.bottom??innerHeight
 const plate=node.closest('[data-core]')?.getBoundingClientRect()
 const room=plate?Math.max(plate.left-left,right-plate.right)-30:0
 tip.style.maxWidth=Math.min(370,right-left-16,room>215?Math.floor(room):370)+'px'
 tip.hidden=false
 const w=tip.offsetWidth,h=tip.offsetHeight
 let tx=x+w+24>right?x-w-16:x+16
 let ty=y-h-18<top?y+18:y-h-14
 // Prefer the freed side margins. In split panes use the nearest clear
 // space around the block, then the individual hit target.
 const plane=node.closest('[data-plane]')
 if(plane&&lines.length>1){
  for(const anchor of [plane,node.closest('[data-core]'),node.closest('[data-block]'),node]){
   if(!anchor)continue
   const b=anchor.getBoundingClientRect()
   const before=b.left-w-16,after=b.right+16
   const leftRoom=before>=left+8,rightRoom=after+w<=right-8
   if(!leftRoom&&!rightRoom)continue
   tx=leftRoom&&(!rightRoom||x-(before+w)<after-x)?before:after
   ty=y-h/2
   if(ty<top+212&&tx+w>right-135)ty=top+212
   break
  }
 }
 tip.style.left=Math.max(left+8,Math.min(right-w-8,tx))+'px'
 tip.style.top=Math.max(top+8,Math.min(bottom-h-8,ty))+'px'
}
function controls(root){
 root.querySelectorAll('[title]').forEach(b=>{b.dataset.tip=b.title;if(!b.ariaLabel)b.ariaLabel=b.title;b.removeAttribute('title')})
}
document.addEventListener('pointerover',e=>{
 if(e.buttons||e.pointerType==='touch'||e.target.closest('[data-travel]'))return
 const n=e.target.closest(tipSelector)
 if(n&&n!==tipNode)showTip(n,e.clientX,e.clientY)
})
document.addEventListener('pointerout',e=>{
 if(e.pointerType==='touch')return
 if(!tipNode||e.relatedTarget?.closest?.(tipSelector)!==tipNode)hide()
})
document.addEventListener('pointerdown',hide)
document.addEventListener('focusin',e=>{
 const n=e.target,r=n.getBoundingClientRect()
 if(n.matches(':focus-visible')&&n.matches(tipSelector))showTip(n,r.left+r.width/2,r.top)
})
document.addEventListener('focusout',e=>{if(e.target===tipNode)hide()})
document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()})
window.addEventListener('resize',hide)
function camera(pane,view,draw,activate){
 const svg=pane.querySelector('svg'), world=svg.firstElementChild
 pane.insertAdjacentHTML('beforeend','<nav class="zoom" data-liquid-glass="control"><button title="缩小">−</button><button class="pct" title="复位视图">100%</button><button title="放大">+</button></nav>')
 const [minus,pct,plus]=pane.querySelectorAll('.zoom button')
 let x=0,y=0,z=1,base=1
 const paint=()=>{
  world.setAttribute('transform','translate('+x+' '+y+') scale('+base*z+')')
  if(pane===wafer&&device==='mtia'&&atlas)projectBoard()
  if(pane===wafer&&skin==='wire')materialGrid()
  pct.textContent=Math.round(z*100)+'%'
 }
 let travel=0
 function cancelTravel(){cancelAnimationFrame(travel);travel=0;delete world.dataset.travel}
 function focus(box=world.getBBox(),factor=1,source=null){
  cancelTravel()
  const w=pane.clientWidth,h=pane.clientHeight
  if(!w||!h||!box.width||!box.height)return
  const vertical=document.body.classList.contains('vertical')&&document.body.dataset.mode==='both'
  const panel=pane.getBoundingClientRect()
  const scene=$('#scene').getBoundingClientRect()
  const stacked=w<680
  let top=Math.max(54,$('#modes').getBoundingClientRect().bottom-panel.top+20)
  // The scene selector can share the outer gutter on wide screens.
  if(w<1300&&!vertical||inspection||device==='mtia'||w<830)top=Math.max(top,scene.bottom-panel.top+14)
  if(pane.classList.contains('portrait')||device==='mtia'||inspection&&inspection!=='rank'){
   top=Math.max(top,$('#atlas').getBoundingClientRect().top-panel.top+(innerWidth<=820?104:154))
  }
  if(usingAtlas&&!fabric.enabled()){
   const crumbs=$('#hardware-nav').getBoundingClientRect()
   top=Math.max(top,crumbs.bottom-panel.top+12)
  }
  const bottom=(stacked?132:94)+(device==='mtia'||inspection==='mesh'?28:0)
  const height=Math.max(60,h-top-bottom)
  const inset=pane.classList.contains('portrait')?18:48
  const full=world.getBBox()
  base=Math.min((w-inset)/full.width,height/full.height)
  z=Math.min(32,Math.min((w-inset)/box.width,height/box.height)*factor/base)
  x=w/2-(box.x+box.width/2)*base*z;y=top+height/2-(box.y+box.height/2)*base*z
  if(source&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   world.dataset.travel=''
   const end={x,y,z},cx=w/2,cy=top+height/2
   const from=source.back?1.35:Math.min(.65,Math.max(.12,source.width/(box.width*base*z)))
   const start=performance.now()
   function step(){
    const t=Math.min(1,(performance.now()-start)/420),r=(1-t)**3
    const scale=1+(from-1)*r
    x=cx+(source.x-panel.left-cx)*r+(end.x-cx)*scale
    y=cy+(source.y-panel.top-cy)*r+(end.y-cy)*scale
    z=end.z*scale
    paint()
    if(t<1)travel=requestAnimationFrame(step)
    else cancelTravel()
   }
   step()
  }else paint()
 }
 function zoom(n,cx=pane.clientWidth/2,cy=pane.clientHeight/2){
  cancelTravel()
  const k=Math.max(.08,Math.min(32,z*n))/z
  x=cx+(x-cx)*k;y=cy+(y-cy)*k;z*=k;paint();hide()
 }
 function change(v){
  view=v;pane.dataset.view=views[v]
  if(op){draw();if(usingAtlas)atlasStack.reset();focus()}
 }
 minus.onclick=()=>zoom(.5);plus.onclick=()=>zoom(2);pct.onclick=()=>{if(usingAtlas&&!fabric.enabled())atlasStack.home();focus()}
 svg.onwheel=e=>{
  e.preventDefault();const r=svg.getBoundingClientRect()
  zoom(Math.exp(-Math.max(-350,Math.min(350,e.deltaY))*.002),e.clientX-r.left,e.clientY-r.top)
 }
 svg.addEventListener('pointerdown',cancelTravel)
 const pointers=new Map()
 let start,moved,holdTimer,held
 function center(){
  const [a,b=a]=pointers.values(),r=svg.getBoundingClientRect()
  return {x:(a.clientX+b.clientX)/2-r.left,y:(a.clientY+b.clientY)/2-r.top,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
 }
 svg.onpointerdown=e=>{
  if(e.button!==0)return
  svg.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);start=center()
  moved=pointers.size>1;held=false
  clearTimeout(holdTimer)
  const target=e.target.closest(tipSelector)
  if(!moved&&target&&e.pointerType==='touch')holdTimer=setTimeout(()=>{
   if(!target.isConnected)return
   held=true;showTip(target,e.clientX,e.clientY)
  },450)
 }
 svg.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return
  pointers.set(e.pointerId,e)
  const c=center(),dx=c.x-start.x,dy=c.y-start.y
  if(!moved&&Math.hypot(dx,dy)<3)return
  if(!moved){clearTimeout(holdTimer);hide()}
  moved=true;svg.classList.add('moving')
  x+=dx;y+=dy
  if(c.d&&start.d)zoom(c.d/start.d,c.x,c.y)
  start=c;paint()
 }
 svg.onpointercancel=svg.onpointerup=e=>{
  clearTimeout(holdTimer)
  if(!pointers.delete(e.pointerId))return
  if(pointers.size){start=center();return}
  svg.classList.remove('moving')
  if(!held&&!moved&&e.type==='pointerup'){
   const node=document.elementFromPoint(e.clientX,e.clientY)
   if(svg.contains(node))activate(node)
  }
 }
 svg.onclick=e=>{if(!e.detail)activate(e.target)}
 svg.onkeydown=e=>{
  if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e.target,true);return}
  if(e.key==='Escape'&&usingAtlas&&atlasStack.up())return
  if(e.key==='0'||e.key==='Escape'&&usingAtlas){if(usingAtlas&&!fabric.enabled())atlasStack.home();focus()}
  if(['+','=','-'].includes(e.key))zoom(e.key==='-'?.5:2)
  if(pane===wafer&&device==='wse'&&inspection!=='mesh'){
   if(fabric.enabled())fabric.key(e)
   else if(!usingAtlas||!atlasStack.key(e))spatialKey(e)
  }
 }
 change(view)
 new ResizeObserver(()=>{
  if(pane===wafer){
   const narrow=pane.clientWidth<680
   placeFlyouts()
   const portrait=narrow&&pane.clientHeight>=640
   if(portrait!==pane.classList.contains('portrait')||usingAtlas&&!fabric.enabled()){
    pane.classList.toggle('portrait',portrait)
    if(op&&device==='wse')drawWSE()
   }
  }
  if(!op)return
  if(usingAtlas)atlasStack.reset()
  focus()
 }).observe(pane)
 return {world,focus,change,zoom,pan(dx,dy){x+=dx;y+=dy;paint()},get view(){return view}}
}

function drawMesh(){
 fabric.sync()
 window.LiquidGlassControls?.refresh()
 hide()
 if(device==='mtia')return drawMTIA()
 projection=null;mtiaFrame.hidden=true;$('#mt-controls').hidden=inspection!=='mesh';board?.pause()
 drawWSE()
}
function highlight(){
 if(op)architecture?.highlight(layer,op[0],device==='mtia'?binding?.partName:usingAtlas&&!fabric.enabled()?atlasStack.note():spatialNote()+(comparison&&binding?' · '+binding.partName:''),finish)
}
const right=camera(wafer,0,drawMesh,(n,key)=>{const hit=n.closest('[data-mt]')
 if(hit){stopSpatial();board.select(hit.dataset.mt);if(key)right.world.querySelector('[data-mt="'+hit.dataset.mt+'"]')?.focus({preventScroll:true});return}
 if(fabric.enabled())return fabric.activate(n,key)
 if(usingAtlas&&atlasStack.pick(n,key))return
 if(device==='wse')spatialClick(n,key)
})
function inspectPlane(name){
 stopSpatial()
 spatial.tensorSelected=false
 inspection=name

 $('#overview').hidden=!name
 wafer.dataset.inspect=name||''
 drawMesh()
 highlight()
 right.focus()
}
$('#overview').onclick=()=>inspectPlane(null)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!document.querySelector(':popover-open')&&inspection&&!$('dialog').open)inspectPlane(null)
})
function switchView(v){
 atlas.setProjection(v);right.change(v)
}
async function locate(){
 if(document.body.dataset.mode==='wafer')mode('both')
 await architectureReady
 architecture.locate(layer)
}
function setOp(id,focus=true){
 spatial.tensorSelected=false
 stopSpatial()
 const priorKernel=op&&kernels[op[0]][8]
 fabric.onOp(id,op?.[0])
 op=choices().find(a=>a[0]===id)||choices()[0]
 $('#ops').value=op[0]
 drawMesh();highlight()
 if(inspection==='tensor'&&priorKernel!==kernels[op[0]][8])right.focus()
 if(focus&&document.body.dataset.mode!=='wafer'&&!$('#architecture').contentDocument.querySelector('.model-stack'))locate()
}
function chooseLayer(i,focus=true){
 layer=i
 $('#layers').value=i
 const list=choices()
 $('#ops').replaceChildren(...list.map(([id,name])=>new Option(name,id)))
 setOp(op?.[0],focus)
}

let hardwareRequest=0,rankReady
async function hardware(id){
 const request=++hardwareRequest
 if(id!=='atlas')await Promise.all([rankReady,id==='compare'||id==='mtia'?loadMTIA():null])
 if(request!==hardwareRequest)return
 if(usingAtlas)atlasStack.reset()
 inspection=null;wafer.dataset.inspect='';$('#overview').hidden=true
 usingAtlas=id==='atlas'
 device=id==='compare'||usingAtlas?'wse':id
 comparison=id==='compare'
 $('#device-label').textContent=id==='mtia'?'MTIA 300 · 12 × 6 PE':'DEEPSEEK V4.1 FLASH'
 if(id!=='mtia')$('#device-label').textContent=(comparison?'MTIA 300':usingAtlas?'WSE ATLAS':'ASCEND')+' · DEEPSEEK V4.1 FLASH'
 wafer.querySelector('svg').ariaLabel=id==='mtia'?'MTIA 300 计算与存储映射':'Tensor、Rank、'+(comparison?'MTIA 300':'昇腾')+' 芯片及核内映射'
 for(const b of document.querySelectorAll('[data-device]'))b.ariaPressed=String(b.dataset.device===id)
 chooseLayer(layer,false)
 right.focus()
}
// Anchor menus to the visible pane even after changing the split ratio.
const flyouts=[['#position-trigger','#position-panel'],['#slice-trigger','#slice-panel']]
function placeFlyouts(){
 const pane=wafer.getBoundingClientRect()
 for(const [button,id] of flyouts){
  const menu=$(id),trigger=$(button).hidden?$('#position-trigger'):$(button)
  if(!menu.matches(':popover-open'))continue
  if(!trigger.offsetWidth){menu.hidePopover();continue}
  const box=trigger.getBoundingClientRect(),above=true
  const x=above?box.left+(box.width-menu.offsetWidth)/2:box.left
  menu.style.left=Math.max(pane.left+8,Math.min(x,pane.right-8-menu.offsetWidth))+'px'
  menu.style.maxHeight=Math.max(70,above?box.top-pane.top-20:pane.bottom-box.bottom-20)+'px'
  menu.style.top=(above?box.top-12-menu.offsetHeight:box.bottom+12)+'px'
 }
}
for(const [button,id] of flyouts){
 const menu=$(id)
 menu.addEventListener('toggle',e=>{
  $(button).ariaExpanded=String(e.newState==='open')
  if(e.newState==='open'){
   placeFlyouts()
   menu.querySelector('[aria-pressed=true],select')?.focus({preventScroll:true})
  }
 })
}
$('#params').onclick=()=>$('#position-panel').hidePopover()
$('#devices').ontoggle=e=>{
 const open=e.newState==='open'
 $('#device-trigger').ariaExpanded=String(open)
 if(open)$('#devices [aria-pressed=true]')?.focus({preventScroll:true})
}
$('#devices').onkeydown=e=>{
 const buttons=[...$('#devices').querySelectorAll('button:not([hidden])')]
 const i=buttons.indexOf(e.target)
 const next={ArrowDown:(i+1)%buttons.length,ArrowUp:(i+buttons.length-1)%buttons.length,Home:0,End:buttons.length-1}[e.key]
 if(next!==undefined){e.preventDefault();buttons[next].focus({preventScroll:true})}
}
let split=44
function arrange(){
 const vertical=document.body.classList.contains('vertical')
 document.body.style.setProperty('--split',split+'%')
 divider.ariaOrientation=vertical?'horizontal':'vertical';divider.ariaValueNow=split
 document.body.classList.toggle('split-compact',document.body.dataset.mode==='both'&&wafer.clientWidth<580)
 const toggle=$('#modes [data-mode=both]')
 toggle.ariaLabel=toggle.dataset.tip=document.body.dataset.mode==='both'?(vertical?'切换为左右分屏':'切换为上下分屏'):'同时查看两张画布'
}
function mode(name){
 if(name!=='wafer')loadGraph()
 const glass=$('#architecture').contentWindow.LiquidGlassControls
 if(name==='wafer'){architecture?.stop();glass?.disconnect()}

 if(name==='graph'){stopSpatial();board?.pause()}
 document.body.dataset.mode=name
 if(name!=='wafer')glass?.start()
 document.querySelectorAll('#modes [data-mode]').forEach(b=>b.ariaPressed=String(b.dataset.mode===name))
 arrange()
 window.LiquidGlassControls?.refresh()
}
document.querySelectorAll('#modes [data-mode]').forEach(b=>b.onclick=()=>{
 if(b.dataset.mode==='both'&&document.body.dataset.mode==='both')document.body.classList.toggle('vertical')
 mode(b.dataset.mode)
})
$('#info').onclick=()=>{$('#devices').hidePopover();$('dialog').showModal()}
$('#close').onclick=()=>$('dialog').close()
function resize(n){split=Math.min(75,Math.max(25,n));arrange()}
divider.onpointerdown=e=>divider.setPointerCapture(e.pointerId)
divider.onpointermove=e=>{if(divider.hasPointerCapture(e.pointerId))resize(100*(document.body.classList.contains('vertical')?e.clientY/innerHeight:e.clientX/innerWidth))}
divider.ondblclick=()=>resize(50)
divider.onkeydown=e=>{if(e.key.startsWith('Arrow'))resize(split+(['ArrowRight','ArrowDown'].includes(e.key)?2:-2))}
window.onresize=arrange
if(innerWidth<850)document.body.classList.add('vertical')
const frame=$('#atlas')
let stackReady
function loadStack(){
 return stackReady??=new Promise(resolve=>{
  frame.style.visibility='hidden'
  frame.onload=()=>{
   const script=frame.contentDocument.createElement('script')
   script.src=new URL('atlas-adapter.js?v=v41',location.href)
   script.onload=()=>{
    atlas=frame.contentWindow.wseAtlas
    atlas.mountDial(switchView)
    atlas.setProjection(right.view)
    frame.style.visibility=''
    resolve()
   }
   frame.contentDocument.body.append(script)
  }
  frame.src='../layer_stack/inference-layer-stack.html?atlasModel=v41&layer=20'
 })
}
function loadGraph(){
 const el=$('#architecture')
 if(el.hasAttribute('src'))return
 loadStack()
 graph.setAttribute('aria-busy','true')
 el.src='../ai-infra-research/patterns/model-architecture-v41/vendor/patterns/model-architecture-v41/step1.html?guide=architecture&embed=wse&context=flow12&step=1&phase=decode&theme=dark'
 Promise.all([architectureReady,stackReady]).then(()=>{
  graph.removeAttribute('aria-busy')
  highlight()
 })
}
layer=20
const initialMode=new URLSearchParams(location.search).get('mode')
mode(['graph','both'].includes(initialMode)?initialMode:'wafer');controls(document)
$('#readout').textContent='正在加载 DeepSeek V4.1 Flash…'
async function boot(){
  const materialReady=mountMaterial()
  rankReady=loadRankSpans()
  if(initialMode==='graph'||initialMode==='both')await Promise.all([architectureReady,stackReady])
  await materialReady
  $('#layers').replaceChildren(...atlasStack.kinds.map((s,i)=>new Option('L'+i+' · '+s,i)))
  $('#layers').onchange=e=>chooseLayer(+e.target.value)
  $('#locate').onclick=()=>{document.querySelector(':popover-open')?.hidePopover();locate()}
  $('#ops').onchange=e=>setOp(e.target.value)
  for(const b of document.querySelectorAll('[data-device]'))b.onclick=()=>{
   $('#devices').hidePopover()
   if(b.ariaPressed!=='true')hardware(b.dataset.device)
  }
  materialDefinitions()
  installSkins()
  fabric.install()
  const params=new URLSearchParams(location.search)
  const ascend=params.get('device')==='ascend'||params.get('mapping')==='fabric'
  await hardware(ascend?'wse':'atlas')
  const autoplay=params.get('autoplay')!=='0'&&document.body.dataset.mode!=='graph'
  if(params.get('mapping')==='fabric')fabric.switchTo(true,autoplay)
  else if(autoplay){
   spatial.slice=0
   $('#step-play').click()
  }
  document.body.dataset.ready='true'
  // The original projection dial lives in Layer Stack. Start it after
  // the first interactive frame, independently of graph and MTIA.
  requestAnimationFrame(()=>requestAnimationFrame(loadStack))
}
boot()
