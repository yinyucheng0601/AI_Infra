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
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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
const fill = new THREE.DirectionalLight(0xd4e4eb, 2.1); fill.position.set(-3, 2, -2); scene.add(fill);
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
const metal = new THREE.MeshStandardMaterial({color:0x8c9792, metalness:.7, roughness:.32})

function box(w,h,d, material, x=0,y=0,z=0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material); mesh.position.set(x,y,z); return mesh;
}
function mark(group, view){group.userData.view=view;group.traverse(o=>{if(o.isMesh){o.userData.view=view;clickTargets.push(o);}});}
function block(parent,size,position,mat,name){const m=box(...size,mat,...position);if(name)m.name=name;parent.add(m);return m;}
// Authored package geometry. Component counts, die pattern and dimensions are illustrative.
function packageSurface(kind){
 const c=document.createElement('canvas');c.width=c.height=1024;const ctx=c.getContext('2d');
 ctx.fillStyle=kind==='die'?'#536674':'#292f2d';ctx.fillRect(0,0,1024,1024);
 if(kind==='die'){
  const gradient=ctx.createLinearGradient(0,0,1024,1024);
  gradient.addColorStop(0,'#617b88');gradient.addColorStop(.5,'#7d778d');gradient.addColorStop(1,'#8a8065');ctx.fillStyle=gradient;ctx.fillRect(0,0,1024,1024);
  // Regular non-functional pattern: never presented as an actual die photograph.
  for(let row=0;row<8;row++)for(let col=0;col<6;col++){
   const x=12+col*167,y=12+row*125;ctx.strokeStyle='#c8c4ba';ctx.lineWidth=2;ctx.strokeRect(x,y,153,110);
   ctx.fillStyle=(row+col)%2?'#525f6c':'#747384';ctx.fillRect(x+6,y+6,48,94);
   for(let k=0;k<14;k++){ctx.strokeStyle=k%3?'#b3b4b3':'#d1c6a8';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x+61,y+8+k*7);ctx.lineTo(x+144,y+8+k*7);ctx.stroke();}
   for(let k=0;k<8;k++){ctx.strokeStyle='#979c9d';ctx.strokeRect(x+8+k*5,y+10,2,85);}
  }
 }else{
  ctx.strokeStyle='#535c50';ctx.lineWidth=1;
  for(let i=0;i<90;i++){const x=20+i*11;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,70+(i%9)*12);ctx.lineTo(512+(i-45)*4,300);ctx.stroke();ctx.beginPath();ctx.moveTo(x,1024);ctx.lineTo(x,940-(i%9)*12);ctx.lineTo(512+(i-45)*4,740);ctx.stroke();}
  ctx.fillStyle='#bca675';for(let y=12;y<1024;y+=22)for(let x=12;x<1024;x+=22){if(x<90||x>934){ctx.beginPath();ctx.arc(x,y,1.5,0,Math.PI*2);ctx.fill();}}
 }
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;
}
let packageMaps;
function makeNPUPackage(){
 if(!packageMaps)packageMaps={die:packageSurface('die'),substrate:packageSurface('substrate')};
 const g=new THREE.Group();g.name='950dt-package-concept';
 g.userData.assembly='950DT 封装';g.userData.part='substrate';
 const substrate=new THREE.MeshStandardMaterial({color:0x343a36,roughness:.72,metalness:.18});
 const black=new THREE.MeshStandardMaterial({color:0x25282b,roughness:.61,metalness:.15});
 // Spread the ceiling reflection so the die stays legible from above, even at 110% hover brightness.
 const silicon=new THREE.MeshPhysicalMaterial({
   color:0x8f969f,roughness:.53,metalness:.36,clearcoat:.12,clearcoatRoughness:.52,
   envMap:scene.environment,envMapIntensity:.31
 });
 // Stacked substrate edges and a dedicated planar UV surface, not the unrelated PCB atlas.
 block(g,[.112,.003,.106],[0,.001,0],substrate);
 block(g,[.111,.0005,.105],[0,.0028,0],brass);
 block(g,[.110,.002,.104],[0,.004,0],substrate);
 const surface=new THREE.Mesh(new THREE.PlaneGeometry(.109,.103),new THREE.MeshStandardMaterial({map:packageMaps.substrate,roughness:.74,metalness:.12}));surface.rotation.x=-Math.PI/2;surface.position.y=.0051;g.add(surface);
 const core=group(g,'core');core.userData.part='die'
 block(core,[.060,.001,.066],[0,.006,0],brass);
 block(core,[.058,.001,.064],[0,.007,0],black);
 block(core,[.054,.002,.058],[0,.0085,0],silicon);
 const dieSurface=silicon.clone()
 dieSurface.color.setHex(0xffffff)
 dieSurface.map=packageMaps.die
 const die=new THREE.Mesh(new THREE.PlaneGeometry(.053,.057),dieSurface)
 die.rotation.x=-Math.PI/2;die.position.y=.0096;core.add(die);
 // Four visual memory areas, NOT a claim about the number of HiZQ stacks.
 for(const x of [-.042,.042])for(const z of [-.020,.020]){
  const mem=group(g,'MEM');mem.userData.part='mem:@'+[x,z]
  block(mem,[.021,.0007,.036],[x,.0058,z],brass);
  block(mem,[.019,.003,.034],[x,.0075,z],black);
  for(let layer=0;layer<3;layer++)block(mem,[.0192,.00025,.0342],[x,.0065+layer*.0008,z],substrate);
  stamp(mem,'MEM',x,.0091,z,.013,.0046,'top');
 }
 const capGeo=new THREE.BoxGeometry(.0018,.0016,.0032),capMat=black.clone();
 const caps=new THREE.InstancedMesh(capGeo,capMat,64);let index=0;const matrix=new THREE.Matrix4();
 for(const z of [-.039,.039])for(let i=0;i<32;i++){
  const x=-.0465+i*.003;matrix.makeTranslation(x,.0066,z);caps.setMatrixAt(index++,matrix);
  for(const dz of [-.00125,.00125])block(g,[.0019,.0017,.0006],[x,.0066,z+dz],metal).userData.part='cap:@'+(index-1);
 }g.add(caps);
 caps.userData.parts=Array.from({length:caps.count},(_,i)=>'cap:@'+i)
 const balls=new THREE.InstancedMesh(new THREE.SphereGeometry(.00085,6,4),brass,28*26);index=0;
 for(let row=0;row<26;row++)for(let col=0;col<28;col++){matrix.makeTranslation((col-13.5)*.0037,-.0014,(row-12.5)*.0037);balls.setMatrixAt(index++,matrix);}balls.userData.parts=Array.from({length:balls.count},(_,i)=>'ball:@'+i);g.add(balls);
 for(const x of [-.051,.051])for(const z of [-.047,.047]){
  const dot=new THREE.Mesh(new THREE.CylinderGeometry(.0012,.0012,.0003,12),brass);dot.position.set(x,.0055,z);dot.userData.part='pad:@'+[x,z];g.add(dot);
 }
 stamp(g,'950DT / CONCEPT',0,.0055,.047,.065,.006,'top');
 g.userData.disclosure='Concept package; die, memory-area and contact counts are illustrative.';
 return g;
}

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
function setDetailLighting(detail){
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
    ['950dt-package', { anatomy: 4, explorer: 'npu-package' }]
  ]);

  return Object.freeze({
    targetFor(search, surface) {
      const part = parts.get(new URLSearchParams(search).get('part'));
      return part && Object.hasOwn(part, surface) ? part[surface] : null;
    }
  });
})();
/* END ATLAS 950 PART BINDING */
const views=Object.fromEntries([
 ['rack','计算机柜'],['compute','计算刀片'],['inner','Inner'],['npu','NPU 模组'],['npu-package','950DT 封装示意'],['coldplate','液冷冷板'],['blindmate','浮动盲插接口'],['disks','Disks'],['cpu','CPU（示意）'],['ram','DRAM'],['power-connector','Power Connector'],['network-connectors','Network Connectors'],['fans','Fans'],['airflow-shroud','Airflow Shroud'],['network','灵衢互联'],['switch-inner','Inner'],['optical','光口配对'],['orthogonal','正交对接示意'],['cooling','液冷系统'],['power','供电系统'],['patch','配线面板']
].map(([id,title])=>[id,{title}]));
const networkDetails=['switch-inner','orthogonal','optical']
const innerViews=['inner','npu','npu-package','coldplate','blindmate','disks','cpu','ram','power-connector','network-connectors','fans','airflow-shroud'];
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
  if(selectedView==='optical'&&previousSpan){
    const factor=span/previousSpan
    if(transition)transition.to.radius*=factor
    else camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
  }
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
  const targetVector=new THREE.Vector3(...target);position=new THREE.Vector3(...position).sub(targetVector).multiplyScalar(11.64).add(targetVector).toArray();
  controls.autoRotate=false;$('auto-rotate').checked=false;
  stopInertia()
  if(immediate||reducedMotion){camera.position.fromArray(position);controls.target.fromArray(target);controls.update();transition=null;return;}
  const from=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
  const to=new THREE.Spherical().setFromVector3(new THREE.Vector3(...position).sub(targetVector))
  to.theta=from.theta+Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta))
  transition={start:performance.now(),from,to,targetFrom:rack.visible?controls.target.clone():targetVector.clone(),targetTo:targetVector};
}
function clearDetail(){while(detailRoot.children.length)detailRoot.remove(detailRoot.children[0]);}
function selectView(id,immediate=false){
  if(!loaded)return;
  clearHover()
  if(selectedView==='optical'&&id!=='optical')syncRouteUrl(null)
  selectedView=id;window.__atlas.view=id
  grid.material.opacity=id==='optical'?.12:.65
  optical.hidden=id!=='optical'
  panPixels.set(0,0);applyPan()
  const inner=innerViews.includes(id);
  setDetailLighting(inner||networkDetails.includes(id));

  document.querySelectorAll('[data-parent]').forEach(b=>{b.hidden=b.dataset.parent==='compute'?!(['compute',...innerViews].includes(id)):b.dataset.parent==='inner'?!inner:!['network',...networkDetails].includes(id);});
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===id);b.setAttribute('aria-current',String(b.dataset.view===id));});
  $('crumb').textContent=inner?'计算节点 / Inner'+(id==='inner'?'':' / '+views[id].title):networkDetails.includes(id)?'灵衢互联 / Inner':views[id].title;
  syncNavigation(id);
  clearDetail();detailRoot.visible=false;rack.visible=!inner&&!networkDetails.includes(id);
  setScene(id,immediate)
  fitShadows(id)
  $('board-option').hidden=!boardViews.includes(id)
  refreshDetailTargets()
  bladeNav(id)
}
function refreshDetailTargets(){
  // Include occluders so a pipe behind a solid part cannot be highlighted.
  detailTargets.length=0
  detailRoot.traverseVisible(o=>{if(o.isMesh)detailTargets.push(o)})
  if(detailRoot.visible)indexParts(detailRoot.children[0])
}

function syncNavigation(id){
  const inner=innerViews.includes(id);
  const parent=inner?'compute':networkDetails.includes(id)?'network':id;

  const path=id==='rack'?['rack']:inner?['rack','compute','inner',...(id==='inner'?[]:[id])]:networkDetails.includes(id)?['rack','network',id]:['rack',id];
  $('path-nav').replaceChildren();
  path.forEach((key,i)=>{if(i){const sep=document.createElement('span');sep.className='path-separator';sep.textContent='/';$('path-nav').append(sep);}const b=document.createElement('button');b.textContent=views[key].title;b.onclick=()=>selectView(key);if(i===path.length-1)b.setAttribute('aria-current','location');$('path-nav').append(b);});
  // Keep the legacy breadcrumb target available for the next scene change.
  const crumb=document.createElement('span');crumb.id='crumb';crumb.hidden=true;$('path-nav').append(crumb);

  document.querySelectorAll('#navigation [data-view]:not([data-parent])').forEach(b=>{b.classList.toggle('active',b.dataset.view===parent);b.setAttribute('aria-current',b.dataset.view===parent?'true':'false');});
  document.querySelectorAll('#navigation [data-view=inner],#navigation [data-view=switch-inner]').forEach(b=>b.querySelector('span').textContent=(inner||networkDetails.includes(id))?'内部结构 · Inner':'查看内部 · Inner');
  setDirection('iso');
}
function setDirection(direction){
  document.querySelectorAll('[data-angle]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.angle===direction)));
  $('direction-label').textContent={iso:'轴测',front:'前视图',back:'后视图',left:'左视图',right:'右视图',free:'自由视角'}[direction];
}
document.querySelectorAll('[data-angle]').forEach(b=>b.onclick=()=>{
  if(!loaded)return;
  const angle=b.dataset.angle;
  const direction={iso:[.47,.39,1],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0]}[angle];
  const target=selectedView==='rack'?controls.target:orbitCenter,distance=camera.position.distanceTo(controls.target);
  const destination=new THREE.Vector3(...direction).normalize().multiplyScalar(distance/11.64).add(target);
  moveCamera(destination.toArray(),target.toArray());setDirection(angle);
});
controls.addEventListener('start',()=>setDirection('free'));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{tourStep=-1;$('tour').innerHTML='<span>⌘</span> 导览模式 <span>→</span>';selectView(b.dataset.view);}));
$('brand').onclick=()=>selectView('rack');
$('reset').onclick=()=>selectView(selectedView);
$('tour').onclick=()=>{
  const order=Object.keys(views);tourStep=(tourStep+1)%order.length;selectView(order[tourStep]);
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
  const chip=['npu','npu-package'].includes(selectedView);
  showSpecs(network?'spec-network':chip?'spec-chip':'spec-rack');
  $('about').showModal();
  $('about').scrollTop=0;
};
$('about').addEventListener('click',e=>{if(e.target===$('about')){const b=$('about').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('about').close();}});
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('expand').title='当前浏览器不支持全屏';}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('options').hidden=true;$('options-toggle').setAttribute('aria-expanded','false');}if(e.key==='Home'&&!$('about').open)selectView('rack');});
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
const hitBounds=new WeakMap(),worldBounds=new THREE.Box3(),hits=[],detailTargets=[]
function hitAt(e){
  const rect=renderer.domElement.getBoundingClientRect()
  pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1)
  raycaster.setFromCamera(pointer,camera)
  hits.length=0
  for(const mesh of rack.visible?clickTargets:detailTargets){
    let node=mesh
    while(node&&node.visible)node=node.parent
    if(node)continue
    if(!hitBounds.has(mesh)){
      const source=mesh.isInstancedMesh?mesh:mesh.geometry
      if(!source.boundingBox)source.computeBoundingBox()
      hitBounds.set(mesh,source.boundingBox)
    }
    worldBounds.copy(hitBounds.get(mesh)).applyMatrix4(mesh.matrixWorld)
    if(raycaster.ray.intersectsBox(worldBounds))mesh.raycast(raycaster,hits)
  }
  let first
  for(const hit of hits)if(!first||hit.distance<first.distance)first=hit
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
  if(transition)return clearHover()
  const hit=hitAt(hoverEvent)
  if(!hit)return clearHover()
  const target=partsByMesh.get(hit.object)?.[hit.instanceId??0]
  const clickable=(rack.visible&&!!hit.object.userData.view)||!!edgeForPart(target)
  if(!target)return clearHover()
  showPart(target,clickable)
  renderer.domElement.style.cursor=clickable?'pointer':'grab'
  placeHint(hoverEvent)
}
renderer.domElement.addEventListener('pointerdown',e=>{clearHover();pointerStart=[e.clientX,e.clientY]})
renderer.domElement.addEventListener('pointerup',e=>{
  if(pointerStart&&Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])<5&&!transition){
    const h=hitAt(e)
    const edge=h&&edgeForPart(partsByMesh.get(h.object)?.[h.instanceId??0])
    if(edge)openOptical(edge)
    else if(rack.visible&&h?.object.userData.view)chooseHit(h)
  }
  pointerStart=null
})
renderer.domElement.addEventListener('pointermove',e=>{
  if(!loaded||(!rack.visible&&!detailTargets.length)||e.buttons||transition||e.pointerType==='touch')return
  hoverEvent=e
  if(!hoverFrame)hoverFrame=requestAnimationFrame(hover)
})
renderer.domElement.addEventListener('pointerleave',clearHover)
renderer.domElement.addEventListener('pointercancel',clearHover)
window.addEventListener('blur',clearHover)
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
  const z=orbitItem?.unit.position.z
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
  camera.near=Math.max(.02,focusDistance-5);
  camera.far=focusDistance+65;
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  // Rotation can move a part out from under a stationary pointer.
  if(hoveredPart&&damping&&!hoverFrame)hoverFrame=requestAnimationFrame(hover)
  if(moving||transition||damping||controls.autoRotate)requestRender()
}
camera.position.set(2.4,2.6,4.65);controls.target.set(0,1.16,0);requestRender();
build().catch(error=>{console.error(error);$('loading').querySelector('strong').textContent='模型加载失败';$('load-progress').textContent='请刷新重试：'+error.message;});
