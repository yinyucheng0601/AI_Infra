import * as THREE from 'three';
import { OrbitControls } from 'atlas/OrbitControls.js';
import { GLTFLoader } from 'atlas/GLTFLoader.js';
import { DRACOLoader } from 'atlas/DRACOLoader.js';
import { RoomEnvironment } from 'atlas/RoomEnvironment.js';
import { mergeGeometries } from 'atlas/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const stage = $('stage');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#171b1c');
scene.fog = new THREE.Fog('#171b1c', 240, 560);
const camera = new THREE.PerspectiveCamera(3, 1, .1, 600);
const cameraDistanceScale=11.64
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
// Draw nearby opaque parts first so the depth buffer rejects covered fragments
// before evaluating the metal, environment and PCF shadow shaders.
renderer.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder || a.renderOrder-b.renderOrder ||
  a.z-b.z || a.material.id-b.material.id || a.id-b.id)
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const environmentGenerator = new THREE.PMREMGenerator(renderer);
const roomEnvironment = new RoomEnvironment();
scene.environment = environmentGenerator.fromScene(roomEnvironment, .04).texture;
scene.environmentIntensity = .65;
roomEnvironment.dispose(); environmentGenerator.dispose();
renderer.domElement.setAttribute('aria-label', 'Atlas 950 三维概念模型。可使用硬件选择器切换部件，右上圆盘切换观察方向。');
stage.prepend(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = .065;
controls.minDistance = .15;
controls.maxDistance = 200;
controls.maxPolarAngle = Math.PI * .88;
controls.autoRotateSpeed = .65;
scene.add(new THREE.HemisphereLight(0xf0f0f0, 0x353535, 2.4));
const key = new THREE.DirectionalLight(0xffffff, 3.2); key.position.set(3, 5, 4); scene.add(key);
const rackFill=0xd4e4eb
const fill = new THREE.DirectionalLight(rackFill, 2.1); fill.position.set(-3, 2, -2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xe0e0e0, .8); rim.position.set(1, 2, -4); scene.add(rim);
const grid = new THREE.GridHelper(80, 200, 0x585858, 0x414141);
grid.material.transparent = true; grid.material.opacity = .65; grid.position.y = -.012; scene.add(grid);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({color:0x1c2122}));
floor.rotation.x = -Math.PI / 2; floor.position.y = -.018; scene.add(floor);
// Keep the original unlit floor colour and layer only the cast shadow over it.
const shadowFloor=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShadowMaterial({opacity:.46,depthWrite:false}))
shadowFloor.rotation.x=-Math.PI/2
shadowFloor.receiveShadow=true
// The floor receives a much larger penumbra than fine hardware. Filter the
// same depth map with a disk kernel, fixed in light space while orbiting.
shadowFloor.material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmask_pars_fragment>',`
    float getShadowMask(){
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 coord=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
        if(any(lessThan(coord,vec3(0.)))||any(greaterThan(coord,vec3(1.))))return 1.;
        float visible=0.;
        vec2 dir=vec2(1.,0.);
        for(int i=0;i<32;i++){
          float r=(float(i)+.5)/32.;
          visible+=texture2DCompare(directionalShadowMap[0],coord.xy+dir*r*.026,coord.z-.0002);
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return mix(1.,visible/32.,directionalLightShadows[0].shadowIntensity);
      #else
        return 1.;
      #endif
    }
  `)
}
scene.add(shadowFloor)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=THREE.PCFShadowMap
renderer.shadowMap.autoUpdate=false
key.castShadow=true
scene.add(key.target)
key.shadow.mapSize.setScalar(Math.min(2048,renderer.capabilities.maxTextureSize))
key.shadow.radius=3
key.shadow.intensity=.84
const lightOffset=key.position.clone()
function prepareShadows(root){
  root.traverse(mesh=>{
    // Ignore printed markings, grilles and text so labels cast no rectangles.
    if(!mesh.isMesh||mesh.material.isMeshBasicMaterial)return
    mesh.castShadow=mesh.receiveShadow=true
    if(mesh.material.normalMap===brush)mesh.material.onBeforeCompile=shadeBrushedMetal
  })
}
function fitShadows(id){
  const detail=detailRoot.visible
  const span=detail?visibleBounds(detailRoot).getSize(new THREE.Vector3()).length():3.6
  const half=span*.55,cam=key.shadow.camera
  key.target.position.set(0,detail ? .8 : 1.12,0)
  key.position.copy(key.target.position).add(lightOffset)
  const distance=lightOffset.length()
  Object.assign(cam,{left:-half,right:half,top:half,bottom:-half,near:distance-span,far:distance+span})
  cam.updateProjectionMatrix()
  key.shadow.bias=-.00012
  key.shadow.normalBias=span*.00042
  shadowFloor.visible=id!=='optical'
  shadowFloor.position.y=detail?grid.position.y-.001:-.0005
  shadowFloor.scale.setScalar(span*3)
  renderer.shadowMap.needsUpdate=true
}
const rack = new THREE.Group(); scene.add(rack);
const detailRoot = new THREE.Group(); detailRoot.visible = false; scene.add(detailRoot);
const shell = new THREE.Group(); rack.add(shell);
const computeGroup = new THREE.Group(); rack.add(computeGroup);
const networkGroup = new THREE.Group(); rack.add(networkGroup);
const powerGroup = new THREE.Group(); rack.add(powerGroup);
const coolingGroup = new THREE.Group(); rack.add(coolingGroup);
let selectedView='rack', tourStep=-1, loaded=false, transition=null, npuAssembly, singleOrthogonal
const popItems=[],clickTargets=[]
const manager = new THREE.LoadingManager();
manager.setURLModifier(url => window.ATLAS_LOCAL_ASSETS?.[url.replace(/^\.\//, "")] || url);
manager.onProgress = (url, done, total) => $('load-progress').textContent = `${done} / ${total} 资源就绪`;
const loader = new GLTFLoader(manager);
const draco = new DRACOLoader(manager).setDecoderPath('./draco/');
loader.setDRACOLoader(draco);
const textures = new THREE.TextureLoader(manager);
function mark(group, view){group.userData.view=view;group.traverse(o=>{if(o.isMesh){o.userData.view=view;clickTargets.push(o);}});}

/* MECHANICAL ASSEMBLY */
function visibleBounds(object){
  object.updateWorldMatrix(true,true)
  const bounds=new THREE.Box3(),box=new THREE.Box3()
  object.traverseVisible(mesh=>{
    if(mesh.isMesh)bounds.union(box.setFromObject(mesh))
  })
  return bounds
}
function placeDetail(object){
  // Compute bounds at the model origin, never in the previous view's world frame.
  object.removeFromParent();object.position.set(0,0,0);
  const bounds=visibleBounds(object),center=bounds.getCenter(new THREE.Vector3());
  object.position.copy(center).negate();detailRoot.position.set(0,.8,0);detailRoot.add(object);detailRoot.updateWorldMatrix(true,true);
  return {bounds,center};
}
function setViewFill(id){
  // Same luminance, neutral light across the package, dies and individual cores.
  fill.color.setHex(id==='npu-package'||id==='operators'||siliconViews.includes(id)?0xe1e1e1:rackFill)
}
function setDetailLighting(detail){
  setViewFill(selectedView)
  renderer.toneMappingExposure=detail?1.0:1.15;
  scene.children.filter(o=>o.isLight).forEach(light=>{
    if(light.userData.originalIntensity===undefined)light.userData.originalIntensity=light.intensity;
    light.intensity=light.userData.originalIntensity*(detail?.7:1);
  });
}

/* START ATLAS 950 PART BINDING */
const Atlas950PartBinding = (() => {
  const parts = new Map([
    ['compute-cabinet', { anatomy: 1, explorer: 'rack' }],
    ['compute-drawer', { anatomy: 2, explorer: 'compute' }],
    ['950dt-package', { anatomy: 4, explorer: 'npu-package' }],
    ['ai-die', { explorer: 'ai-die' }],
    ['ai-core', { explorer: 'ai-core' }]
  ]);

  return Object.freeze({
    targetFor(search, surface) {
      const part = parts.get(new URLSearchParams(search).get('part'));
      return part && Object.hasOwn(part, surface) ? part[surface] : null;
    }
  });
})();
/* END ATLAS 950 PART BINDING */
const networkDetails=['switch-inner','orthogonal','optical']
const innerViews=['inner','npu','npu-package',...siliconViews,'coldplate','blindmate','disks','cpu','ram','power-connector','network-connectors','fans','airflow-shroud'];
let framePending=false
// Keep pan in screen space so orbiting a detail always turns about the same point.
const orbitCenter=new THREE.Vector3(),panPixels=new THREE.Vector2()
let orbitItem=null
function applyPan(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(panPixels.lengthSq())camera.setViewOffset(w,h,panPixels.x,panPixels.y,w,h)
  else camera.clearViewOffset()
}
function preserveOrbitCenter(){
  if(transition||selectedView==='rack'||controls.target.distanceToSquared(orbitCenter)<1e-20)return
  const delta=controls.target.clone().sub(orbitCenter)
  const scale=stage.clientHeight/(2*camera.position.distanceTo(controls.target)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))
  camera.position.sub(delta)
  controls.target.copy(orbitCenter)
  delta.applyQuaternion(camera.quaternion.clone().invert())
  panPixels.x+=delta.x*scale
  panPixels.y-=delta.y*scale
  applyPan()
}
let previousSpan
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h)return
  const span=opticalSpan(w,h)
  if(previousSpan)parentViews.clear()
  if(exploded&&previousSpan&&camera.aspect!==w/h){
    camera.aspect=w/h;setSpread(spread);explosionCamera(true)
  }
  if(siliconViews.includes(selectedView)&&previousSpan){
    camera.aspect=w/h;siliconAim(true)
  }
  if(selectedView==='optical'&&previousSpan){
    const factor=span/previousSpan
    if(transition)transition.to.radius*=factor
    else camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
  }
  if(previousSpan&&loaded&&selectedView==='trace'){camera.aspect=w/h;traceAim(true)}
  if(previousSpan&&loaded&&selectedView==='cluster'){camera.aspect=w/h;fleetAim(true)}
  if(selectedView==='operators'&&previousSpan&&loaded){camera.aspect=w/h;aimOperator(true)}
  if(selectedView==='communication'&&previousSpan&&loaded){camera.aspect=w/h;aimCommunication(true)}
  previousSpan=span
  renderer.setSize(w,h);camera.aspect=w/h;applyPan();requestRender();
}
new ResizeObserver(resize).observe(stage);resize();
// Flush OrbitControls' pending pan/rotation without applying it to the next gesture.
function stopInertia(){
  const eye=camera.position.clone(),previous=controls.target.clone()
  controls.enableDamping=false;controls.update();controls.enableDamping=true
  camera.position.copy(eye);controls.target.copy(previous);camera.lookAt(previous)
}
function moveCamera(position,target,immediate=false){
  requestRender()
  const targetVector=new THREE.Vector3(...target);position=new THREE.Vector3(...position).sub(targetVector).multiplyScalar(cameraDistanceScale).add(targetVector).toArray();
  controls.autoRotate=false;$('auto-rotate').checked=false;
  stopInertia()
  if(immediate||reducedMotion){camera.position.fromArray(position);controls.target.fromArray(target);controls.update();transition=null;return;}
  const from=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
  const to=new THREE.Spherical().setFromVector3(new THREE.Vector3(...position).sub(targetVector))
  to.theta=from.theta+Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta))
  transition={start:performance.now(),from,to,targetFrom:rack.visible||selectedView==='ai-core'?controls.target.clone():targetVector.clone(),targetTo:targetVector};
}
function clearDetail(){while(detailRoot.children.length)detailRoot.remove(detailRoot.children[0]);}
function selectView(id,immediate=false,kind=null){
  if(!loaded)return;
  clearHover()
  const zoom=beginZoom(id,immediate)
  if(zoom?.queued)return
  const goal=id
  if(zoom)id=zoom.step
  if(selectedView==='trace'&&id!=='trace'){traceStop();$('comm-paths').style.visibility='';labURL({})}
  if(selectedView==='cluster'&&id!=='cluster'){releaseFleet();labURL({})}
  if(selectedView==='operators'&&id!=='operators')leaveOperator()
  if(selectedView==='communication'&&id!=='communication')leaveCommunication()
  if(selectedView==='optical'&&id!=='optical')syncRouteUrl(null)
  $('rack-motion').hidden=id!=='rack'
  if(rackSpread)scrubRack(0)
  resetExplosion(id)
  selectedView=id;window.__atlas.view=id
  grid.material.opacity=id==='optical'?.12:.65
  optical.hidden=id!=='optical'
  operatorPanel.hidden=id!=='operators'
  tracePanel.hidden=id!=='trace'
  fleetPanel.hidden=id!=='cluster'
  comm.classList.toggle('on-trace',id==='trace')
  comm.hidden=id!=='communication'&&id!=='trace'
  panPixels.set(0,0);applyPan()
  const inner=innerViews.includes(id)||['communication','operators','trace','cluster'].includes(id);
  setDetailLighting(inner||networkDetails.includes(id));

  if(kind&&activeBlade.kind!==kind){
    const number=activeBlade.code.slice(1)
    activeBlade=blades.find(b=>b.kind===kind&&b.code.slice(1)===number)
  }
  syncNavigation(id)
  clearDetail();detailRoot.visible=false;rack.visible=!inner&&!networkDetails.includes(id);
  siliconNav(id)
  setScene(id,immediate||!!zoom)
  fitShadows(id)
  $('board-option').hidden=!boardViews.includes(id)
  refreshDetailTargets()
  bladeNav(id)
  if(zoom)startZoom(zoom,id,goal===id?null:goal)
  $('path-nav').scrollLeft=$('path-nav').scrollWidth
}
function refreshDetailTargets(){
  // Include occluders so a pipe behind a solid part cannot be highlighted.
  detailTargets.length=0
  detailRoot.traverseVisible(o=>{if(o.isMesh)detailTargets.push(o)})
  if(detailRoot.visible)indexParts(detailRoot.children[0])
}

// Branch disclosure only changes the tree. Scene selection, slot selection and
// board visibility remain independent of which branches the reader has open.
const menu=new Map(),branches=new Map()
for(const button of $('navigation').querySelectorAll('[data-view]')){
  const {view,scene,parent}=button.dataset
  const path=[...(menu.get(parent)?.path??[]),view]
  const kind=path.includes('npu-blade')?'NPU':path.includes('cpu-blade')?'CPU':null
  menu.set(view,{view,button,path,kind,scene,title:button.textContent})
  button.onclick=()=>openMenu(view)
}
function disclose(key,open){
  const toggle=branches.get(key)
  if(!toggle)return
  $(toggle.getAttribute('aria-controls')).hidden=!open
  toggle.setAttribute('aria-expanded',String(open))
  toggle.setAttribute('aria-label',(open?'收起':'展开')+menu.get(key).title)
}
for(const toggle of $('navigation').querySelectorAll('[data-branch]')){
  const key=toggle.dataset.branch
  branches.set(key,toggle)
  toggle.onclick=()=>disclose(key,toggle.getAttribute('aria-expanded')!=='true')
}
// The two blade types already cover their shared parent in the tour.
const tourViews=[...menu.keys()].filter(key=>key!=='compute')
function openMenu(key,touring=false){
  if(!touring){
    tourStep=-1
    $('tour').innerHTML='<span>⌘</span> 导览模式 <span>→</span>'
  }
  disclose(key,true)
  const {scene,kind}=menu.get(key)
  selectView(scene,false,kind)
}
function bladeDestination(scene,kind){
  for(const node of menu.values())if(node.scene===scene&&node.kind===kind)return node.view
}
function syncNavigation(id){
  // Inspecting an accessory on the model keeps the blade selected in the tree.
  const scene=innerViews.includes(id)&&!menu.has(id)?'inner':id
  const accessory={cooling:'液冷系统',power:'供电系统'}[id]
  const current=accessory?'rack':bladeDestination(scene,activeBlade.kind)??(id==='switch-inner'?'network':id)
  const {path}=menu.get(current)
  for(const ancestor of path.slice(0,-1))disclose(ancestor,true)
  for(const [key,{button}] of menu){
    const selected=key===current
    button.parentElement.classList.toggle('active',selected)
    button.parentElement.classList.toggle('ancestor',!selected&&path.includes(key))
    if(selected)button.setAttribute('aria-current','location')
    else button.removeAttribute('aria-current')
  }
  menu.get(current).button.scrollIntoView({block:'nearest'})
  const nav=$('path-nav')
  nav.replaceChildren()
  for(const key of accessory?[...path,id]:path){
    if(key!==path[0]){
      const sep=document.createElement('span')
      sep.className='path-separator';sep.textContent='/';nav.append(sep)
    }
    const button=document.createElement('button')
    button.textContent=menu.get(key)?.title??accessory
    button.onclick=()=>key===id&&accessory?selectView(id):openMenu(key)
    if(key===(accessory?id:current))button.setAttribute('aria-current','location')
    nav.append(button)
  }
  setDirection('iso')
}
function setDirection(direction){
  document.querySelectorAll('[data-angle]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.angle===direction)));
  $('direction-label').textContent={iso:'轴测',front:'前视图',back:'后视图',left:'左视图',right:'右视图',free:'自由视角'}[direction];
}
document.querySelectorAll('[data-angle]').forEach(b=>b.onclick=()=>{
  if(!loaded)return;
  const angle=b.dataset.angle;
  const direction={iso:selectedView==='communication'?commDirection:siliconViews.includes(selectedView)?siliconDirection.toArray():[.47,.39,1],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0]}[angle];
  const target=selectedView==='rack'?controls.target:orbitCenter,distance=camera.position.distanceTo(controls.target);
  const destination=new THREE.Vector3(...direction).normalize().multiplyScalar(distance/cameraDistanceScale).add(target);
  moveCamera(destination.toArray(),target.toArray());setDirection(angle);
});
controls.addEventListener('start',()=>setDirection('free'));
$('brand').onclick=()=>selectView('rack');
$('reset').onclick=()=>selectView(selectedView);
$('tour').onclick=()=>{
  const order=tourViews;tourStep=(tourStep+1)%order.length;openMenu(order[tourStep],true);
  $('tour').innerHTML=`<span>⌘</span> ${tourStep+1} / ${order.length} · ${tourStep===order.length-1?'重新导览':'下一站'} <span>→</span>`;
};
$('options-toggle').onclick=()=>{const open=$('options').hidden;$('options').hidden=!open;$('options-toggle').setAttribute('aria-expanded',String(open));};
$('auto-rotate').onchange=e=>{controls.autoRotate=e.target.checked;requestRender()};
$('show-grid').onchange=e=>{grid.visible=e.target.checked;requestRender()};
$('show-shell').onchange=()=>updateAssembly(selectedView);
$('show-board').onchange=()=>{
  if(!boardViews.includes(selectedView))return
  clearHover()
  inspect(selectedView==='switch-inner'?activeSwitch:activeBlade,selectedView)
  renderer.shadowMap.needsUpdate=true
  refreshDetailTargets()
  requestRender()
}
$('options-reset').onclick=()=>{$('show-board').checked=false;$('show-grid').checked=true;$('show-shell').checked=true;grid.visible=true;selectView('rack');};
const categories = [...$('about').querySelectorAll('.sections button')];
function showSpecs(id){
  for(const button of categories){
    const panel = $(button.getAttribute('aria-controls'));
    panel.hidden = panel.id !== id;
    button.setAttribute('aria-pressed', String(!panel.hidden));
  }
}
for(const button of categories)button.onclick=()=>showSpecs(button.getAttribute('aria-controls'));
$('about-open').onclick=()=>{
  const network=['network',...networkDetails].includes(selectedView);
  const chip=['npu','npu-package',...siliconViews].includes(selectedView);
  showSpecs(selectedView==='trace'?'spec-sources':selectedView==='cluster'?'spec-fleet':network?'spec-network':chip?'spec-chip':'spec-rack');
  $('about').showModal();
  $('about').scrollTop=0;
};
$('about').addEventListener('click',e=>{if(e.target===$('about')){const b=$('about').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('about').close();}});
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('expand').title='当前浏览器不支持全屏';}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('options').hidden=true;$('options-toggle').setAttribute('aria-expanded','false');}if(e.key==='Home'&&!$('about').open&&!e.target.matches('input,select,textarea'))selectView('rack');});
controls.addEventListener('start',()=>{
  if(selectedView!=='rack')stopInertia()
  if(!transition)return
  transition=null
  if(selectedView!=='rack'){
    camera.position.sub(controls.target).add(orbitCenter)
    controls.target.copy(orbitCenter)
    requestRender()
  }
});
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let pointerStart=null;
// Reject hidden and off-ray batches before testing individual instances.
const hitBounds=new WeakMap(),entryPoint=new THREE.Vector3(),candidates=[],hits=[],detailTargets=[]
function byEntry(a,b){return a.distance-b.distance}
function hitAt(e){
  const rect=renderer.domElement.getBoundingClientRect()
  pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1)
  raycaster.setFromCamera(pointer,camera)
  const ray=raycaster.ray
  candidates.length=0
  const targets=rack.visible?clickTargets:detailTargets
  for(let order=0;order<targets.length;order++){
    const mesh=targets[order]
    let node=mesh
    while(node&&node.visible)node=node.parent
    if(node)continue
    // Solids are rigid. Only moving a tray or reparenting a detail changes
    // its world bounds. Camera motion and hover masks leave them intact.
    let item=hitBounds.get(mesh)
    if(!item){
      const source=mesh.isInstancedMesh?mesh:mesh.geometry
      if(!source.boundingBox)source.computeBoundingBox()
      item={mesh,local:source.boundingBox,world:new THREE.Box3(),matrix:new THREE.Matrix4()}
      hitBounds.set(mesh,item)
    }
    if(item.world.isEmpty()||!item.matrix.equals(mesh.matrixWorld)){
      item.matrix.copy(mesh.matrixWorld)
      item.world.copy(item.local).applyMatrix4(item.matrix)
    }
    if(!ray.intersectBox(item.world,entryPoint))continue
    item.distance=item.world.containsPoint(ray.origin)?0:entryPoint.distanceTo(ray.origin)
    item.order=order
    candidates.push(item)
  }
  // Stop only after the nearest real surface, never at a hollow bounding box.
  candidates.sort(byEntry)
  let first,firstOrder,jacketHit
  for(const item of candidates){
    if(first&&item.distance>first.distance+1e-6)break
    hits.length=0
    item.mesh.raycast(raycaster,hits)
    for(const hit of hits){
      // A fiber exits at the exact centre of its plug. Give the visible
      // connector priority there, retaining ordinary picking on the cable run.
      if(hit.object.userData.part==='loom'){
        if(!jacketHit||hit.distance<jacketHit.distance)jacketHit=hit
        continue
      }
      if(!first||hit.distance<first.distance||(hit.distance===first.distance&&item.order<firstOrder)){
        first=hit
        firstOrder=item.order
      }
    }
  }
  if(jacketHit&&(!first||jacketHit.distance<first.distance)){
    const behind=first&&partsByMesh.get(first.object)?.[first.instanceId??0]
    if(behind?.kind!=='transceiver')return jacketHit
  }
  return first
}
let hoverFrame=0,hoverEvent
function clearHover(){
  cancelAnimationFrame(hoverFrame);hoverFrame=0
  showPart(null)
  renderer.domElement.style.cursor='grab'
}
function hover(){
  hoverFrame=0
  if(transition||unfold)return clearHover()
  const hit=hitAt(hoverEvent)
  if(!hit)return clearHover()
  const target=partsByMesh.get(hit.object)?.[hit.instanceId??0]
  const clickable=selectedView==='cluster'?['podRack','podSwitch','podCable','podPort','podChip','podCool'].includes(target?.kind):selectedView==='trace'?false:selectedView==='operators'?operatorStepFor(target?.kind)>=0:exploded||(selectedView==='communication'&&target?.kind==='npu')||(rack.visible&&!!hit.object.userData.view)||!!edgeForPart(target)||!!partDestination(target)||packageShortcut(target)
  if(!target)return clearHover()
  showPart(target,clickable)
  renderer.domElement.style.cursor=clickable?'pointer':'grab'
  placeHint(hoverEvent)
}
// The first click can move the tray. Keep its physical site for the browser's
// second click rather than raycasting whatever has moved under the pointer.
let firstPick=null
renderer.domElement.addEventListener('pointerdown',e=>{
  clearHover()
  pointerStart=e.isPrimary&&e.button===0&&!transition?.zoom?[e.clientX,e.clientY]:null
  // OrbitControls cancels camera motion on press. A repeated press on a site
  // that already started its zoom must let that same zoom finish.
  if(transition?.zoom&&e.button===0&&firstPick?.view===selectedView&&
     Math.hypot(e.clientX-firstPick.x,e.clientY-firstPick.y)<5)e.stopImmediatePropagation()
},true)
renderer.domElement.addEventListener('click',e=>{
  const start=pointerStart
  pointerStart=null
  if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<5&&!transition){
    if(selectedView==='trace')return
    if(selectedView==='cluster'){
      const hit=hitAt(e)
      if(hit)fleetHit(partsByMesh.get(hit.object)?.[hit.instanceId??0])
      return
    }
    if(selectedView==='operators'){
      const hit=hitAt(e)
      const step=hit?operatorStepFor(partsByMesh.get(hit.object)?.[hit.instanceId??0]?.kind):-1
      if(step>=0)goOperatorStep(step)
      return
    }
    if(selectedView==='communication'){
      const hit=hitAt(e)
      const part=hit&&partsByMesh.get(hit.object)?.[hit.instanceId??0]
      if(part?.kind==='npu')pickCommSite(hit.object,Number(part.id),e.detail===2)
      return
    }
    if(e.detail===2&&firstPick){
      const pick=firstPick
      firstPick=null
      if(pick.blade===activeBlade&&pick.view===selectedView&&!exploded){
        if(pick.site){
          selectedNpu=pick.site
          openMenu('npu-package')
        }
        return
      }
    }
    firstPick=null
    const h=hitAt(e)
    const part=h&&partsByMesh.get(h.object)?.[h.instanceId??0]
    const edge=part&&edgeForPart(part)
    const destination=partDestination(part)
    const site=packageShortcut(part)?Number(part.id):null
    if(exploded&&rackMode){
      if(!unfold&&h?.object.userData.view)chooseHit(h)
    }else if(exploded){
      const layer=pickedLayer(h?.object)
      if(layer||solo)isolateLayer(layer||solo)
    }
    else if(edge)openOptical(edge)
    else if(rack.visible&&h?.object.userData.view)chooseHit(h)
    else if(destination==='focus-unit')focusUnit(part.kind,part.id)
    else if(selectedView==='ai-core'&&unitFocus&&!destination)focusUnit()
    else if(destination){
      if(part.kind==='npu')selectedNpu=Number(part.id)
      if(destination==='ai-die')coreIndex=Number(part.id)*18+coreIndex%18
      if(destination==='ai-core')coreIndex=Number(part.id)
      if(menu.has(destination))openMenu(destination)
      else selectView(destination)
    }
    if(site||destination)firstPick={site,blade:activeBlade,view:selectedView,x:e.clientX,y:e.clientY}
  }
})
renderer.domElement.addEventListener('pointermove',e=>{
  if(pointerStart&&Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])>=5)pointerStart=null
  if(!loaded||(!rack.visible&&!detailTargets.length)||e.buttons||transition||e.pointerType==='touch')return
  hoverEvent=e
  if(!hoverFrame)hoverFrame=requestAnimationFrame(hover)
})
renderer.domElement.addEventListener('pointerleave',clearHover)
function cancelPick(){pointerStart=firstPick=null;clearHover()}
renderer.domElement.addEventListener('pointercancel',cancelPick)
window.addEventListener('blur',cancelPick)
controls.addEventListener('start',clearHover)
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();$('loading').classList.remove('done');$('loading').querySelector('strong').textContent='3D 画面已暂停';$('load-progress').textContent='请刷新页面重新加载';});
function requestRender(){
  if(!framePending){framePending=true;requestAnimationFrame(animate)}
}
controls.addEventListener('change',requestRender)
renderer.domElement.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true;requestRender()})
window.addEventListener('pageshow',requestRender)
function animate(now){
  framePending=false
  if(transition?.zoom)return animateZoom(now,transition.zoom)
  const z=orbitItem?.unit.position.z
  animateExplosion(now)
  const moving=animateTravel(reducedMotion)
  if(orbitItem){
    const travel=orbitItem.unit.position.z-z
    orbitCenter.z+=travel
    if(transition)transition.targetTo.z=orbitCenter.z
    else {controls.target.z+=travel;camera.position.z+=travel}
  }
  if(transition){const t=Math.min(1,(now-transition.start)/850),v=1-Math.pow(1-t,3);const {from,to}=transition
    controls.target.lerpVectors(transition.targetFrom,transition.targetTo,v)
    const lerp=k=>THREE.MathUtils.lerp(from[k],to[k],v)
    camera.position.setFromSphericalCoords(lerp('radius'),lerp('phi'),lerp('theta')).add(controls.target)
    if(t===1)transition=null;}
  const damping=controls.update();
  preserveOrbitCenter()
  const focusDistance=camera.position.distanceTo(controls.target);
  // The die markings sit microns above the stack at this inspection scale.
  // Keep the near plane just outside the whole package to resolve that gap.
  camera.near=Math.max(.02,focusDistance-((selectedView==='npu-package'||selectedView==='operators'||siliconViews.includes(selectedView))?.2:5));
  camera.far=focusDistance+65;
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  if(exploded)projectLayerLabels()
  if(selectedView==='trace')projectCommunication(traceEvents,0)
  if(selectedView==='communication')projectCommunication()
  // Rotation can move a part out from under a stationary pointer.
  if(hoveredPart&&damping&&!hoverFrame)hoverFrame=requestAnimationFrame(hover)
  if(unfold||moving||transition||damping||controls.autoRotate)requestRender()
}
camera.position.set(2.4,2.6,4.65);controls.target.set(0,1.16,0);requestRender();
build().catch(error=>{console.error(error);$('loading').querySelector('strong').textContent='模型加载失败';$('load-progress').textContent='请刷新重试：'+error.message;});
