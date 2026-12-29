// Positions are in package-local units. The camera and picking use the same
// animated groups; no duplicate meshes or screen-space copies of the model.
const packageLayers=[
  ['金属外框',8.15,1,[4.72,.8,1.2]],
  ['计算裸片',1.45,-1,[-1.65,.56,1.18]],
  ['I/O 裸片',1.45,1,[3.12,.56,0]],
  ['片上内存',.55,1,[1.68,.56,2.54]],
  ['中介层',-1.9,-1,[-3.7,.08,.1]],
  ['封装载板',-4.4,1,[4.7,-.1,2.5]],
  ['焊球阵列',-6.9,-1,[-1.45,-.61,4.62]]
].map(([name,dy,side,xyz])=>({name,dy,side,anchor:new THREE.Vector3(...xyz)}))
const labels=$('package-labels'),explode=$('explode')
let exploded=false,spread=0,unfold=null,solo=null
const markerRadius=4
const svgNS='http://www.w3.org/2000/svg'
let layers=[],assembly,home,bladeMode=false
const rearParts='blindmate power-connector network-connectors'

// Each layer owns existing, rigid groups. Coordinates here are local metres,
// so no instance matrices, PCB artwork or picking IDs are rebuilt on toggle.
function bladeLayers(root,id){
  const network=id==='switch-inner'
  const npu=activeBlade.kind==='NPU'
  const {x,z}=boards.npu.npus[4]
  const row=i=>boards.fabric.modules[i].y
  const port=l1Socket(12)
  const plans=network?[
    ['正交对接座','sockets',[.39,0,.09],-1,[.024,row(1),-.15]],
    ['散热鳍片','board-covers',[.29,0,0],-1,[.015,row(3),-.231]],
    ['互联模块','modules',[.035,0,0],-1,[.005,row(6),-.316]],
    ['互联主板','fabric-board',[-.137,0,0],1,[-.023,.2,-.45]],
    ['刀片框架','switch-frame',[-.3,0,0],1,[0,-.32,-.5]],
    ['上行光口','ports',[-.3,0,-.135],1,[port.x,port.y,-.51]]
  ]:npu?[
    ['液冷管路','tubes',[0,.436,0],1,[.209,.014,.2]],
    ['液冷冷板','cold-blocks',[0,.256,0],-1,[x,.006,z]],
    ['NPU 顶盖','npu-tops',[0,.092,0],1,[-x,-.015,z]],
    ['模组基座','npu-bases',[0,-.056,0],-1,[x,-.016,z]],
    ['散热与支撑','board-covers',[0,-.2,0],1,[-x,.018,.566]],
    ['主板与托盘','tray face '+rearParts,[0,-.392,0],-1,[-.21,-.031,.48]]
  ]:[
    ['导风罩','shroud',[0,.398,0],-1,[-.15,.04,.358]],
    ['液冷散热','cpu-loop',[0,.23,0],1,[.104,.034,.18]],
    ['CPU','cpu-caps',[0,.12,0],-1,[-.103,0,.18]],
    ['处理器插座','cpu-mounts',[0,.024,0],1,[.103,-.019,.18]],
    ['内存条','memory',[0,-.112,-.05],-1,[-.185,.018,.18]],
    ['风扇组','fans',[0,-.123,.21],1,[.172,.003,.4]],
    ['硬盘与转接卡','disks',[0,-.242,.158],1,[.105,.012,.547]],
    ['主板与托盘','tray face '+rearParts,[0,-.392,0],-1,[-.21,-.031,.48]]
  ]
  return plans.map(([name,keys,delta,side,point])=>{
    const nodes=keys.split(' ').map(key=>root.getObjectByName(key))
    return {name,nodes,node:nodes[0],side,anchor:new THREE.Vector3(...point),delta:new THREE.Vector3(...delta)}
  })
}
function addLabel(layer,i){
  const tag=document.createElement('button')
  tag.innerHTML='<small>'+serial(i+1)+'</small>'+layer.name
  tag.title='单独查看'+layer.name
  tag.setAttribute('aria-pressed','false')
  tag.onclick=()=>isolateLayer(layer)
  labels.append(tag)
  const line=document.createElementNS(svgNS,'path'),dot=document.createElementNS(svgNS,'circle')
  dot.setAttribute('r',markerRadius)
  labels.querySelector('svg').append(line,dot)
  Object.assign(layer,{tag,line,dot})
}

function prepareLayers(){
  assembly=detailRoot.children[0]
  bladeMode=selectedView!=='npu-package'
  layers=bladeMode?bladeLayers(assembly,selectedView):packageLayers
  labels.querySelector('svg').replaceChildren()
  labels.querySelectorAll('button').forEach(b=>b.remove())
  layers.forEach(addLabel)
  home={target:orbitCenter.clone(),grid:grid.position.y,half:key.shadow.camera.right}
  if(bladeMode){
    // Reveal hidden covers temporarily, including the ones removed in PCB mode.
    for(const child of assembly.children)child.visible=true
    $('board-option').hidden=true
  }
}
function setSpread(t){
  spread=t
  const spacing=THREE.MathUtils.clamp(.74/camera.aspect,1,bladeMode?1.25:1.65)
  const travel=solo?0:t*spacing
  for(const layer of layers){
    const visible=!solo||solo===layer
    if(bladeMode){
      for(const node of layer.nodes){
        node.visible=visible
        node.position.copy(layer.delta).multiplyScalar(travel)
        node.position.y/=assembly.scale.y
      }
    }else{
      layer.node.visible=visible
      layer.node.position.y=layer.dy*travel
    }
    layer.tag.hidden=!visible
    layer.tag.setAttribute('aria-pressed',String(solo===layer))
    layer.tag.title=solo===layer?'返回全部分层':'单独查看'+layer.name
  }
  if(!bladeMode){
    const memory=packageLayers[3].node
    for(const [i,row] of memory.children.entries())row.position.z=(i?1:-1)*2.9*(solo?0:t)
  }
  const drop=bladeMode?(selectedView==='switch-inner'?0:.392):.011*6.9
  grid.position.y=home.grid-drop*travel
  shadowFloor.position.y=grid.position.y-.001
  const half=home.half+(bladeMode?.37:.055)*travel,cam=key.shadow.camera
  Object.assign(cam,{left:-half,right:half,top:half,bottom:-half})
  cam.updateProjectionMatrix()
  renderer.shadowMap.needsUpdate=true
}
function explosionCamera(immediate){
  const network=selectedView==='switch-inner'
  const clearance=stage.clientWidth>=1150?stage.clientWidth-780:stage.clientWidth-(stage.clientWidth<=600?182:236)
  const factor=Math.max(1,(bladeMode?.74:.61)*stage.clientHeight/Math.max(clearance,120))
  let offset=bladeMode?(network?[1,.46,-1.22]:[.58,.392,1]):[.58,.65,1]
  let distance=bladeMode?(network?3.18:2.7):.488
  orbitCenter.copy(detailRoot.position)
  if(solo){
    const bounds=visibleBounds(assembly)
    bounds.getCenter(orbitCenter)
    distance=bounds.getSize(new THREE.Vector3()).length()*1.95
    offset=network?[1,.44,-.81]:[.95,1.53,1]
  }
  panPixels.set(0,0);applyPan()
  moveCamera(new THREE.Vector3(...offset).normalize().multiplyScalar(distance*factor).add(orbitCenter).toArray(),orbitCenter.toArray(),immediate)
}
function isolateLayer(layer){
  if(!exploded||unfold)return
  clearHover()
  solo=solo===layer?null:layer
  setSpread(1)
  refreshDetailTargets()
  explosionCamera(false)
}
function pickedLayer(object){
  for(let node=object;node&&node!==assembly;node=node.parent){
    const layer=layers.find(l=>bladeMode?l.nodes.includes(node):l.node===node)
    if(layer)return layer
  }
}
function restoreAssembly(){
  solo=null
  setSpread(0)
  if(bladeMode)inspect(selectedView==='switch-inner'?activeSwitch:activeBlade,selectedView)
  $('board-option').hidden=!boardViews.includes(selectedView)
  refreshDetailTargets()
  layers=[]
}
function resetExplosion(id){
  explode.hidden=siliconViews.includes(id)||(!innerViews.includes(id)&&id!=='switch-inner')
  if(!layers.length)return
  exploded=false;unfold=null
  labels.hidden=true
  explode.setAttribute('aria-pressed','false')
  restoreAssembly()
}
explode.onclick=()=>{
  clearHover()
  if(!layers.length)prepareLayers()
  if(solo){solo=null;setSpread(0)}
  exploded=!exploded
  explode.setAttribute('aria-pressed',String(exploded))
  labels.hidden=!exploded
  const target=Number(exploded)
  if(reducedMotion||target===spread){unfold=null;setSpread(target)}
  else unfold={start:performance.now(),from:spread,target}
  if(exploded){
    refreshDetailTargets()
    explosionCamera(false)
  }else{
    panPixels.set(0,0);applyPan()
    orbitCenter.copy(home.target)
    aimDetail(selectedView,home.target.toArray(),false)
    if(!unfold)restoreAssembly()
  }
}
function animateExplosion(now){
  if(!unfold)return
  const {start,from,target}=unfold
  const t=THREE.MathUtils.clamp((now-start)/740,0,1)
  setSpread(THREE.MathUtils.lerp(from,target,t*t*(3-2*t)))
  if(t===1){
    unfold=null
    if(!exploded)restoreAssembly()
  }
}
const labelPoint=new THREE.Vector3()
function projectLayerLabels(){
  const w=stage.clientWidth,h=stage.clientHeight
  const compact=w<1150
  const top=w<=850?138:86,bottom=h-102
  const margin=compact?10:Math.max(265,w*.5-h*.52)
  // Leave room for the direction dial horizontally, keeping labels level.
  const rightMargin=compact?margin:Math.max(326,margin)
  labels.style.opacity=solo?1:THREE.MathUtils.smoothstep(spread,.42,.94)
  for(const layer of layers){
    const {anchor,node,tag,line,dot}=layer
    labelPoint.copy(anchor)
    if(layer===packageLayers[3])labelPoint.z+=node.children[1].position.z
    labelPoint.applyMatrix4(node.matrixWorld).project(camera)
    layer.x=(1+labelPoint.x)*w/2
    layer.y=(1-labelPoint.y)*h/2
    line.style.display=dot.style.display=node.visible&&Math.abs(labelPoint.x)<=1&&Math.abs(labelPoint.y)<=1&&Math.abs(labelPoint.z)<=1?'':'none'
  }
  for(const side of bilateral){
    const items=layers.filter(l=>l.side===side&&l.node.visible).sort((a,b)=>a.y-b.y)
    const start=top,gap=Math.min(42,(bottom-start)/Math.max(1,items.length-1))
    let next=start
    for(const [i,{x,y,tag,line,dot}] of items.entries()){
      const cy=THREE.MathUtils.clamp(y,next,bottom-gap*(items.length-1-i))
      next=cy+gap
      const left=side<0?margin:w-rightMargin-tag.offsetWidth
      const end=side<0?left+tag.offsetWidth:left
      tag.style.transform='translate('+Math.round(left)+'px,'+Math.round(cy-tag.offsetHeight/2)+'px)'
      // The leader stops at the rim so the model shows through the centre.
      const dx=end-x,dy=cy-y,length=Math.hypot(dx,dy)
      const t=markerRadius/length
      line.setAttribute('d',length>markerRadius?'M'+(x+dx*t)+' '+(y+dy*t)+' L'+end+' '+cy:'')
      dot.setAttribute('cx',x);dot.setAttribute('cy',y)
    }
  }
}
