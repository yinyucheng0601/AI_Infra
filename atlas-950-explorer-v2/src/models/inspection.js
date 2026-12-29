const detailClones=new Map()
const inspectionGroups={
  npu:'npu',cpu:'processor',ram:'memory','airflow-shroud':'shroud',
  coldplate:'coldplate',blindmate:'blindmate',disks:'disks',fans:'fans',
  'power-connector':'power-connector','network-connectors':'network-connectors'
}
function kindFor(id){
  if(['cpu','ram','disks','fans','airflow-shroud'].includes(id))return 'CPU'
  if(['npu','coldplate','npu-package'].includes(id))return 'NPU'
}
const muted=new WeakMap()
function dimMaterial(m){
  if(!muted.has(m)){
    const low=m.clone();low.color.multiplyScalar(.40)
    if(m.userData.vent)low.onBeforeCompile=m.onBeforeCompile
    muted.set(m,low)
  }
  return muted.get(m)
}
const boardViews=['inner','npu','cpu','ram','switch-inner']
function inspect(item,id){
  const expose=boardViews.includes(id)&&$('show-board').checked
  if(!detailClones.has(item))detailClones.set(item,item.unit.clone())
  const g=detailClones.get(item)
  const selected=inspectionGroups[id]
  for(const part of g.children){
    const hideDuct=['shroud','cpu-loop'].includes(part.name)&&id!=='airflow-shroud'
    const cover=['coldplate','board-covers','fans','disks'].includes(part.name)
    part.visible=!(hideDuct||(expose&&cover)||(part.name==='coldplate'&&id==='npu'))
    part.traverse(mesh=>{
      if(!mesh.isMesh)return
      mesh.normalMaterial??=mesh.material
      const low=selected&&!(expose&&part.name==='tray')&&part.name!==selected&&!(selected==='shroud'&&part.name==='cpu-loop')
      const m=mesh.normalMaterial
      mesh.material=low?(Array.isArray(m)?m.map(dimMaterial):dimMaterial(m)):m
    })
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
  shell.visible=$('show-shell').checked&&!['cooling','network','power'].includes(id)
  networkGroup.visible=id!=='cooling'
  powerGroup.visible=id!=='cooling'
  coolingGroup.visible=!shell.visible
  rack.getObjectByName('frame').visible=id!=='cooling'
  rack.getObjectByName('patch').visible=id!=='cooling'
  requestRender()
}
function animateTravel(immediate=false){
  let moving=false
  for(const p of popItems){
    const active=selectedView===p.id&&(p.id==='compute'?p===activeBlade:p.id==='network'?p===activeSwitch:true)
    const goal=p.base+(active?geometry.travel[p.id]:0)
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
  if(kindFor(id)&&kindFor(id)!==activeBlade.kind){
    const number=activeBlade.code.slice(1)
    activeBlade=blades.find(b=>b.kind===kindFor(id)&&b.code.slice(1)===number)
  }
  window.__atlas.blade=activeBlade.code
  window.__atlas.lane=activeSwitch.code
  updateAssembly(id)
  animateTravel(immediate||reducedMotion||!rack.visible)
  grid.position.y=-.012
  orbitItem=id==='compute'?activeBlade:id==='network'?activeSwitch:popItems.find(p=>p.id===id)
  function aim(direction,target,distance){
    const factor=Math.max(1,1/Math.max(camera.aspect,.3)*(rack.visible?.69:1.12))
    const at=orbitCenter.fromArray(target)
    const dest=new THREE.Vector3(...direction).normalize().multiplyScalar(distance*factor).add(at)
    moveCamera(dest.toArray(),target,immediate)
  }
  if(id==='rack')return aim([.47,.39,1],[0,1.135,0],5.69)
  if(rack.visible){
    const center=visibleBounds(orbitItem?.unit||rack).getCenter(new THREE.Vector3()).toArray()
    if(id==='compute')return aim([.85,.83,1],center,2.91)
    if(id==='network')return aim([1,.61,-1.4],center,3.21)
    if(id==='cooling')return aim([.85,.36,-1],center,5.41)
    if(id==='power')return aim([1.23,.57,.73],center,3.52)
    if(id==='patch')return aim([.8,.5,-1.35],center,2.15)
  }
  const object=id==='optical'?opticalAssembly():id==='npu-package'?npuAssembly:id==='orthogonal'?singleOrthogonal:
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
  if(id==='orthogonal')return aim([1,.44,.7],target,2.21)
  if(id==='switch-inner')return aim([1,.44,-.81],target,1.91)
  if(id==='npu-package')return aim([1,1,1],target,.273)
  if(['blindmate','network-connectors','power-connector'].includes(id))return aim([.56,.39,-1],target,.99)
  if(id==='fans')return aim([1,1,1.13],target,1.02)
  const distances={disks:.76,ram:1.02,cpu:.89,'airflow-shroud':1.05,npu:1.25,coldplate:1.44}
  aim([.73,1.48,1],target,distances[id]||1.91)
}
function bladeNav(id){
  const fabric=['network','switch-inner'].includes(id)
  if(!fabric&&id!=='compute'&&!innerViews.includes(id))return
  const active=fabric?activeSwitch:activeBlade
  const list=(fabric?switches:blades).filter(b=>!kindFor(id)||b.kind===kindFor(id))
  const picker=document.createElement('select')
  picker.id='slot-picker';picker.setAttribute('aria-label',fabric?'互联刀片':'计算刀片')
  for(const b of list)picker.add(new Option(fabric?b.code:b.code+' · '+b.kind,b.code,false,b===active))
  picker.onchange=()=>{
    const choice=list.find(b=>b.code===picker.value)
    if(fabric)activeSwitch=choice;else activeBlade=choice
    selectView(id);$('slot-picker').focus({preventScroll:true})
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
