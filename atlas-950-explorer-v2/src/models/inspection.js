const detailClones=new Map()
const inspectionGroups={
  npu:'npu',cpu:'processor',ram:'memory','airflow-shroud':'shroud',
  coldplate:'coldplate',blindmate:'blindmate',disks:'disks',fans:'fans',
  'power-connector':'power-connector','network-connectors':'network-connectors'
}
// Component focus changes framing and visibility only. Preserve the tray's
// material contrast across full, focused and exploded views.
const boardViews=['inner','npu','cpu','ram','switch-inner']
function inspect(item,id){
  const expose=boardViews.includes(id)&&$('show-board').checked
  if(!detailClones.has(item))detailClones.set(item,item.unit.clone())
  const g=detailClones.get(item)
  for(const part of g.children){
    const hideDuct=(part.name==='shroud'&&id!=='airflow-shroud')||(part.name==='cpu-loop'&&(expose||!['inner','airflow-shroud'].includes(id)))
    const cover=['coldplate','board-covers','fans','disks'].includes(part.name)
    part.visible=!(hideDuct||(expose&&cover)||(part.name==='coldplate'&&id==='npu'))
  }
  return g
}
// Leave the complete assembly available for inspection and animation. With the
// side panels fitted, a seated blade only needs to submit its face to WebGL.
function showBladeParts(b,mode){
  if(b.mode===mode)return
  b.mode=mode
  for(const part of b.unit.children){
    part.visible=mode==='full'||(mode==='closed'?part.name==='face':
      ['coldplate','blindmate','cpu-loop'].includes(part.name))
  }
}
function updateAssembly(id){
  renderer.shadowMap.needsUpdate=true
  shell.visible=$('show-shell').checked&&!rackSpread&&!['cooling','network','power'].includes(id)
  networkGroup.visible=id!=='cooling'
  powerGroup.visible=id!=='cooling'
  coolingGroup.visible=!shell.visible
  rack.getObjectByName('frame').visible=id!=='cooling'
  rack.getObjectByName('harness').visible=id==='rack'&&!rackSpread
  rack.getObjectByName('patch').visible=id!=='cooling'
  requestRender()
}
let rackSpread=0
function scrubRack(percent){
  const wasOpen=rackSpread>0
  rackSpread=percent/100
  if(wasOpen!==(rackSpread>0))updateAssembly('rack')
  coolingGroup.position.x=-1.49*rackSpread
  powerGroup.position.x=1.31*rackSpread
  $('rack-spread').value=percent
  $('rack-percent').textContent=percent+'%'
  const slide=THREE.MathUtils.smoothstep(rackSpread,.52,1)
  networkGroup.position.y=slide*.52
  for(const item of popItems){
    const side=item.id==='compute'?(item.kind==='CPU'?-1:1):item.id==='network'?Math.sign(item.homeX):0
    item.unit.position.x=item.homeX+side*slide*(item.id==='network'?.50:.71)
  }
  animateTravel(true)
  renderer.shadowMap.needsUpdate=true
  requestRender()
}
$('rack-spread').oninput=e=>{
  if(!loaded||selectedView!=='rack')return
  const percent=Number(e.target.value)
  if(rackMode){
    unfold=null
    if(!percent)return selectView('rack')
    if(exploded)return setSpread(percent/100)
    restoreAssembly()
  }
  scrubRack(percent)
}
function animateTravel(immediate=false){
  let moving=false
  for(const p of popItems){
    const active=selectedView===p.id&&(p.id==='compute'?p===activeBlade:p.id==='network'?p===activeSwitch:true)
    const progress=rackSpread&&selectedView==='rack'?THREE.MathUtils.smoothstep(rackSpread,0,.52):0
    const travel=p.id==='compute'?.96:p.id==='network'?-.65:0
    const goal=p.base+(active?geometry.travel[p.id]:progress*travel)
    if(rack.visible&&goal!==p.unit.position.z)renderer.shadowMap.needsUpdate=true
    if(immediate||Math.abs(goal-p.unit.position.z)<.0001)p.unit.position.z=goal
    else {p.unit.position.z+=(goal-p.unit.position.z)*.15;moving=true}
    if(p.id==='compute'){
      const closed=shell.visible&&!active&&p.unit.position.z===p.base
      showBladeParts(p,selectedView==='cooling'?'cooling':closed?'closed':'full')
    }
  }
  return moving
}
function setScene(id,immediate){
  window.__atlas.blade=activeBlade.code
  window.__atlas.lane=activeSwitch.code
  updateAssembly(id)
  animateTravel(immediate||reducedMotion||!rack.visible)
  grid.position.y=-.012
  orbitItem=id==='compute'?activeBlade:id==='network'?activeSwitch:popItems.find(p=>p.id===id)
  const aim=(direction,target,distance)=>aimAt(direction,target,distance,immediate)
  if(id==='rack')return aimRack(immediate)
  if(rack.visible){
    const center=visibleBounds(orbitItem?.unit||rack).getCenter(new THREE.Vector3()).toArray()
    if(id==='compute')return aim([.85,.83,1],center,2.91)
    if(id==='network')return aim([1,.61,-1.4],center,3.21)
    if(id==='cooling')return aim([.85,.36,-1],center,5.41)
    if(id==='power')return aim([1.23,.57,.73],center,3.52)
    if(id==='patch')return aim([.62,.48,1.35],center,2.55)
  }
  if(id==='trace')return showTrace(immediate)
  if(id==='cluster')return showFleet(immediate)
  if(id==='operators')return showOperator(immediate)
  if(id==='communication')return showCommunication(immediate)
  const object=siliconViews.includes(id)?siliconAssembly(id):id==='optical'?opticalAssembly():id==='npu-package'?npuAssembly:id==='orthogonal'?singleOrthogonal:
    id==='switch-inner'?inspect(activeSwitch,id):inspect(activeBlade,id)
  detailRoot.visible=true
  prepareShadows(object)
  const {bounds}=placeDetail(object)
  grid.position.y=.8-bounds.getSize(new THREE.Vector3()).y/2-.035
  const part=object.children.find(p=>p.name===inspectionGroups[id])
  const target=part?visibleBounds(part).getCenter(new THREE.Vector3()).toArray():detailRoot.position.toArray()
  if(id==='optical'){
    const w=stage.clientWidth,h=stage.clientHeight
    const span=opticalSpan(w,h)
    const factor=Math.max(1,1.12/Math.max(camera.aspect,.3))
    return aim([.129,.064,1],target,span/(.6096*factor))
  }
  if(id==='orthogonal')return aim([1,.44,.7],target,2.53)
  aimDetail(id,target,immediate)
}
function aimRack(immediate){
  aimAt([.47,.39,1],[0,1.135,0],5.69,immediate)
}
function aimAt(direction,target,distance,immediate){
  const factor=Math.max(1,1/Math.max(camera.aspect,.3)*(rack.visible?.69:1.12))
  const at=orbitCenter.fromArray(target)
  const dest=new THREE.Vector3(...direction).normalize().multiplyScalar(distance*factor).add(at)
  moveCamera(dest.toArray(),target,immediate)
}
function aimDetail(id,target,immediate){
  const aim=(direction,target,distance)=>aimAt(direction,target,distance,immediate)
  if(id==='switch-inner')return aim([1,.44,-.81],target,2.43)
  if(siliconViews.includes(id))return siliconAim(immediate)
  if(id==='npu-package')return aim([.95,1.53,1],target,.31)
  if(['blindmate','network-connectors','power-connector'].includes(id))return aim([.56,.39,-1],target,.99)
  if(id==='fans')return aim([1,1,1.13],target,1.02)
  const distances={disks:.76,ram:1.02,cpu:.89,'airflow-shroud':1.05,npu:1.25,coldplate:1.44}
  aim([.73,1.48,1],target,distances[id]||1.91)
}
function bladeNav(id){
  const fabric=['network','switch-inner'].includes(id)
  if(!fabric&&id!=='compute'&&!innerViews.includes(id))return
  const active=fabric?activeSwitch:activeBlade
  const list=fabric?switches:blades
  const picker=document.createElement('select')
  picker.id='slot-picker';picker.setAttribute('aria-label',fabric?'互联刀片':'计算刀片')
  for(const b of list)picker.add(new Option(fabric?b.code:b.code+' · '+b.kind,b.code,false,b===active))
  picker.onchange=()=>{
    const choice=list.find(b=>b.code===picker.value)
    if(fabric)activeSwitch=choice;else activeBlade=choice
    const compatible=!innerViews.includes(id)||bladeDestination(id,choice.kind)||
      choice.unit.children.some(group=>group.name===inspectionGroups[id])
    selectView(compatible?id:'inner')
    $('slot-picker').focus({preventScroll:true})
  }
  $('path-nav').append(picker)
}
function chooseHit(hit){
  const {item,view}=hit.object.userData
  const p=popItems[item]
  if(view==='compute'){
    if(selectedView==='compute'&&activeBlade===p)return selectView('inner')
    activeBlade=p
  }
  if(view==='network'){
    if(selectedView==='network'&&activeSwitch===p)return selectView('switch-inner')
    activeSwitch=p
  }
  selectView(view)
}

// Accessories retain direct camera focus without a menu row or tour stop.
const partViews={cpuSink:'cpu',dimmLoop:'ram',dualPlate:'coldplate',npu:'npu',plate:'coldplate',cpu:'cpu',dimm:'ram',ssd:'disks',fan:'fans',
  duct:'airflow-shroud',coupler:'blindmate',powerPlug:'power-connector',link:'network-connectors'}
function packageShortcut(part){
  return !exploded&&!rack.visible&&activeBlade.kind==='NPU'&&
    (part?.kind==='plate'||(part?.kind==='npu'&&selectedView!=='npu'))
}
function partDestination(part){
  if(!part||rack.visible||exploded||!innerViews.includes(selectedView))return
  if(part.kind==='npu'&&selectedView==='npu')return 'npu-package'
  if(selectedView==='npu-package'&&part.kind==='die')return 'ai-die'
  if(selectedView==='ai-die'&&part.kind==='coreSite')return 'ai-core'
  if(selectedView==='ai-core'&&part.kind!=='siliconBase')return 'focus-unit'
  const key=partViews[part.kind]
  if(!key||key===selectedView)return
  return key
}
