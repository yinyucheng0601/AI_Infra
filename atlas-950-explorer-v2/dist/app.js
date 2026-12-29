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

const geometry={"height":2.25,"width":0.6,"depth":1.4,"slotPitch":0.1,"slots":[{"id":"C01","kind":"CPU","index":1,"y":1.88},{"id":"C02","kind":"CPU","index":2,"y":1.78},{"id":"C03","kind":"CPU","index":3,"y":1.68},{"id":"C04","kind":"CPU","index":4,"y":1.58},{"id":"N01","kind":"NPU","index":5,"y":1.48},{"id":"N02","kind":"NPU","index":6,"y":1.38},{"id":"N03","kind":"NPU","index":7,"y":1.28},{"id":"N04","kind":"NPU","index":8,"y":1.18},{"id":"N05","kind":"NPU","index":9,"y":1.08},{"id":"N06","kind":"NPU","index":10,"y":0.98},{"id":"N07","kind":"NPU","index":11,"y":0.88},{"id":"N08","kind":"NPU","index":12,"y":0.78},{"id":"C05","kind":"CPU","index":13,"y":0.68},{"id":"C06","kind":"CPU","index":14,"y":0.58},{"id":"C07","kind":"CPU","index":15,"y":0.48},{"id":"C08","kind":"CPU","index":16,"y":0.38}],"lanes":[{"id":"L1.01","x":-0.15000000000000002},{"id":"L1.02","x":-0.05},{"id":"L1.03","x":0.05},{"id":"L1.04","x":0.15000000000000002}],"joinZ":-0.13,"bladeWidth":0.468,"bladeHeight":0.09,"switchY":1.13,"npuCount":8,"cpuCount":2,"dimms":24,"ports":32,"travel":{"compute":0.69,"network":-0.38,"power":0.3,"patch":-0.24},"boards":{"tray":{"width":0.445,"depth":0.733,"z":0.25,"top":-0.031},"links":[{"id":"L1.01","x":-0.15000000000000002,"z":-0.10500000000000001},{"id":"L1.02","x":-0.05,"z":-0.10500000000000001},{"id":"L1.03","x":0.05,"z":-0.10500000000000001},{"id":"L1.04","x":0.15000000000000002,"z":-0.10500000000000001}],"npu":{"rows":[0.07767757009345788,0.36132242990654206],"npus":[{"id":1,"row":1,"col":1,"x":-0.15000000000000005,"z":0.07767757009345788},{"id":2,"row":1,"col":2,"x":-0.05000000000000001,"z":0.07767757009345788},{"id":3,"row":1,"col":3,"x":0.05000000000000001,"z":0.07767757009345788},{"id":4,"row":1,"col":4,"x":0.15000000000000005,"z":0.07767757009345788},{"id":5,"row":2,"col":1,"x":-0.15000000000000005,"z":0.36132242990654206},{"id":6,"row":2,"col":2,"x":-0.05000000000000001,"z":0.36132242990654206},{"id":7,"row":2,"col":3,"x":0.05000000000000001,"z":0.36132242990654206},{"id":8,"row":2,"col":4,"x":0.15000000000000005,"z":0.36132242990654206}],"edgeCaps":[{"id":1,"x":-0.211,"z":-0.042},{"id":2,"x":-0.211,"z":0.01},{"id":3,"x":-0.211,"z":0.061},{"id":4,"x":-0.211,"z":0.112},{"id":5,"x":-0.211,"z":0.163},{"id":6,"x":-0.211,"z":0.27},{"id":7,"x":-0.211,"z":0.321},{"id":8,"x":-0.211,"z":0.372},{"id":9,"x":-0.211,"z":0.423},{"id":10,"x":-0.211,"z":0.474},{"id":11,"x":-0.211,"z":0.526},{"id":12,"x":0.211,"z":-0.042},{"id":13,"x":0.211,"z":0.01},{"id":14,"x":0.211,"z":0.061},{"id":15,"x":0.211,"z":0.112},{"id":16,"x":0.211,"z":0.163},{"id":17,"x":0.211,"z":0.27},{"id":18,"x":0.211,"z":0.321},{"id":19,"x":0.211,"z":0.372},{"id":20,"x":0.211,"z":0.423},{"id":21,"x":0.211,"z":0.474},{"id":22,"x":0.211,"z":0.526}],"resistors":[{"ref":"R124","chipId":1,"side":-1,"index":-4,"x":-0.18840000000000004,"z":0.01897757009345788},{"ref":"R125","chipId":1,"side":-1,"index":-3,"x":-0.17880000000000004,"z":0.01897757009345788},{"ref":"R126","chipId":1,"side":-1,"index":-2,"x":-0.16920000000000004,"z":0.01897757009345788},{"ref":"R127","chipId":1,"side":-1,"index":-1,"x":-0.15960000000000005,"z":0.01897757009345788},{"ref":"R128","chipId":1,"side":-1,"index":0,"x":-0.15000000000000005,"z":0.01897757009345788},{"ref":"R129","chipId":1,"side":-1,"index":1,"x":-0.14040000000000005,"z":0.01897757009345788},{"ref":"R130","chipId":1,"side":-1,"index":2,"x":-0.13080000000000006,"z":0.01897757009345788},{"ref":"R131","chipId":1,"side":-1,"index":3,"x":-0.12120000000000006,"z":0.01897757009345788},{"ref":"R132","chipId":1,"side":-1,"index":4,"x":-0.11160000000000006,"z":0.01897757009345788},{"ref":"R133","chipId":1,"side":1,"index":-4,"x":-0.18840000000000004,"z":0.13637757009345788},{"ref":"R134","chipId":1,"side":1,"index":-3,"x":-0.17880000000000004,"z":0.13637757009345788},{"ref":"R135","chipId":1,"side":1,"index":-2,"x":-0.16920000000000004,"z":0.13637757009345788},{"ref":"R136","chipId":1,"side":1,"index":-1,"x":-0.15960000000000005,"z":0.13637757009345788},{"ref":"R137","chipId":1,"side":1,"index":0,"x":-0.15000000000000005,"z":0.13637757009345788},{"ref":"R138","chipId":1,"side":1,"index":1,"x":-0.14040000000000005,"z":0.13637757009345788},{"ref":"R139","chipId":1,"side":1,"index":2,"x":-0.13080000000000006,"z":0.13637757009345788},{"ref":"R140","chipId":1,"side":1,"index":3,"x":-0.12120000000000006,"z":0.13637757009345788},{"ref":"R141","chipId":1,"side":1,"index":4,"x":-0.11160000000000006,"z":0.13637757009345788},{"ref":"R142","chipId":2,"side":-1,"index":-4,"x":-0.0884,"z":0.01897757009345788},{"ref":"R143","chipId":2,"side":-1,"index":-3,"x":-0.07880000000000001,"z":0.01897757009345788},{"ref":"R144","chipId":2,"side":-1,"index":-2,"x":-0.06920000000000001,"z":0.01897757009345788},{"ref":"R145","chipId":2,"side":-1,"index":-1,"x":-0.05960000000000001,"z":0.01897757009345788},{"ref":"R146","chipId":2,"side":-1,"index":0,"x":-0.05000000000000001,"z":0.01897757009345788},{"ref":"R147","chipId":2,"side":-1,"index":1,"x":-0.04040000000000001,"z":0.01897757009345788},{"ref":"R148","chipId":2,"side":-1,"index":2,"x":-0.03080000000000001,"z":0.01897757009345788},{"ref":"R149","chipId":2,"side":-1,"index":3,"x":-0.02120000000000001,"z":0.01897757009345788},{"ref":"R150","chipId":2,"side":-1,"index":4,"x":-0.011600000000000013,"z":0.01897757009345788},{"ref":"R151","chipId":2,"side":1,"index":-4,"x":-0.0884,"z":0.13637757009345788},{"ref":"R152","chipId":2,"side":1,"index":-3,"x":-0.07880000000000001,"z":0.13637757009345788},{"ref":"R153","chipId":2,"side":1,"index":-2,"x":-0.06920000000000001,"z":0.13637757009345788},{"ref":"R154","chipId":2,"side":1,"index":-1,"x":-0.05960000000000001,"z":0.13637757009345788},{"ref":"R155","chipId":2,"side":1,"index":0,"x":-0.05000000000000001,"z":0.13637757009345788},{"ref":"R156","chipId":2,"side":1,"index":1,"x":-0.04040000000000001,"z":0.13637757009345788},{"ref":"R157","chipId":2,"side":1,"index":2,"x":-0.03080000000000001,"z":0.13637757009345788},{"ref":"R158","chipId":2,"side":1,"index":3,"x":-0.02120000000000001,"z":0.13637757009345788},{"ref":"R159","chipId":2,"side":1,"index":4,"x":-0.011600000000000013,"z":0.13637757009345788},{"ref":"R160","chipId":3,"side":-1,"index":-4,"x":0.011600000000000013,"z":0.01897757009345788},{"ref":"R161","chipId":3,"side":-1,"index":-3,"x":0.02120000000000001,"z":0.01897757009345788},{"ref":"R162","chipId":3,"side":-1,"index":-2,"x":0.03080000000000001,"z":0.01897757009345788},{"ref":"R163","chipId":3,"side":-1,"index":-1,"x":0.04040000000000001,"z":0.01897757009345788},{"ref":"R164","chipId":3,"side":-1,"index":0,"x":0.05000000000000001,"z":0.01897757009345788},{"ref":"R165","chipId":3,"side":-1,"index":1,"x":0.05960000000000001,"z":0.01897757009345788},{"ref":"R166","chipId":3,"side":-1,"index":2,"x":0.06920000000000001,"z":0.01897757009345788},{"ref":"R167","chipId":3,"side":-1,"index":3,"x":0.07880000000000001,"z":0.01897757009345788},{"ref":"R168","chipId":3,"side":-1,"index":4,"x":0.0884,"z":0.01897757009345788},{"ref":"R169","chipId":3,"side":1,"index":-4,"x":0.011600000000000013,"z":0.13637757009345788},{"ref":"R170","chipId":3,"side":1,"index":-3,"x":0.02120000000000001,"z":0.13637757009345788},{"ref":"R171","chipId":3,"side":1,"index":-2,"x":0.03080000000000001,"z":0.13637757009345788},{"ref":"R172","chipId":3,"side":1,"index":-1,"x":0.04040000000000001,"z":0.13637757009345788},{"ref":"R173","chipId":3,"side":1,"index":0,"x":0.05000000000000001,"z":0.13637757009345788},{"ref":"R174","chipId":3,"side":1,"index":1,"x":0.05960000000000001,"z":0.13637757009345788},{"ref":"R175","chipId":3,"side":1,"index":2,"x":0.06920000000000001,"z":0.13637757009345788},{"ref":"R176","chipId":3,"side":1,"index":3,"x":0.07880000000000001,"z":0.13637757009345788},{"ref":"R177","chipId":3,"side":1,"index":4,"x":0.0884,"z":0.13637757009345788},{"ref":"R178","chipId":4,"side":-1,"index":-4,"x":0.11160000000000006,"z":0.01897757009345788},{"ref":"R179","chipId":4,"side":-1,"index":-3,"x":0.12120000000000006,"z":0.01897757009345788},{"ref":"R180","chipId":4,"side":-1,"index":-2,"x":0.13080000000000006,"z":0.01897757009345788},{"ref":"R181","chipId":4,"side":-1,"index":-1,"x":0.14040000000000005,"z":0.01897757009345788},{"ref":"R182","chipId":4,"side":-1,"index":0,"x":0.15000000000000005,"z":0.01897757009345788},{"ref":"R183","chipId":4,"side":-1,"index":1,"x":0.15960000000000005,"z":0.01897757009345788},{"ref":"R184","chipId":4,"side":-1,"index":2,"x":0.16920000000000004,"z":0.01897757009345788},{"ref":"R185","chipId":4,"side":-1,"index":3,"x":0.17880000000000004,"z":0.01897757009345788},{"ref":"R186","chipId":4,"side":-1,"index":4,"x":0.18840000000000004,"z":0.01897757009345788},{"ref":"R187","chipId":4,"side":1,"index":-4,"x":0.11160000000000006,"z":0.13637757009345788},{"ref":"R188","chipId":4,"side":1,"index":-3,"x":0.12120000000000006,"z":0.13637757009345788},{"ref":"R189","chipId":4,"side":1,"index":-2,"x":0.13080000000000006,"z":0.13637757009345788},{"ref":"R190","chipId":4,"side":1,"index":-1,"x":0.14040000000000005,"z":0.13637757009345788},{"ref":"R191","chipId":4,"side":1,"index":0,"x":0.15000000000000005,"z":0.13637757009345788},{"ref":"R192","chipId":4,"side":1,"index":1,"x":0.15960000000000005,"z":0.13637757009345788},{"ref":"R193","chipId":4,"side":1,"index":2,"x":0.16920000000000004,"z":0.13637757009345788},{"ref":"R194","chipId":4,"side":1,"index":3,"x":0.17880000000000004,"z":0.13637757009345788},{"ref":"R195","chipId":4,"side":1,"index":4,"x":0.18840000000000004,"z":0.13637757009345788},{"ref":"R196","chipId":5,"side":-1,"index":-4,"x":-0.18840000000000004,"z":0.3026224299065421},{"ref":"R197","chipId":5,"side":-1,"index":-3,"x":-0.17880000000000004,"z":0.3026224299065421},{"ref":"R198","chipId":5,"side":-1,"index":-2,"x":-0.16920000000000004,"z":0.3026224299065421},{"ref":"R199","chipId":5,"side":-1,"index":-1,"x":-0.15960000000000005,"z":0.3026224299065421},{"ref":"R200","chipId":5,"side":-1,"index":0,"x":-0.15000000000000005,"z":0.3026224299065421},{"ref":"R201","chipId":5,"side":-1,"index":1,"x":-0.14040000000000005,"z":0.3026224299065421},{"ref":"R202","chipId":5,"side":-1,"index":2,"x":-0.13080000000000006,"z":0.3026224299065421},{"ref":"R203","chipId":5,"side":-1,"index":3,"x":-0.12120000000000006,"z":0.3026224299065421},{"ref":"R204","chipId":5,"side":-1,"index":4,"x":-0.11160000000000006,"z":0.3026224299065421},{"ref":"R205","chipId":5,"side":1,"index":-4,"x":-0.18840000000000004,"z":0.42002242990654204},{"ref":"R206","chipId":5,"side":1,"index":-3,"x":-0.17880000000000004,"z":0.42002242990654204},{"ref":"R207","chipId":5,"side":1,"index":-2,"x":-0.16920000000000004,"z":0.42002242990654204},{"ref":"R208","chipId":5,"side":1,"index":-1,"x":-0.15960000000000005,"z":0.42002242990654204},{"ref":"R209","chipId":5,"side":1,"index":0,"x":-0.15000000000000005,"z":0.42002242990654204},{"ref":"R210","chipId":5,"side":1,"index":1,"x":-0.14040000000000005,"z":0.42002242990654204},{"ref":"R211","chipId":5,"side":1,"index":2,"x":-0.13080000000000006,"z":0.42002242990654204},{"ref":"R212","chipId":5,"side":1,"index":3,"x":-0.12120000000000006,"z":0.42002242990654204},{"ref":"R213","chipId":5,"side":1,"index":4,"x":-0.11160000000000006,"z":0.42002242990654204},{"ref":"R214","chipId":6,"side":-1,"index":-4,"x":-0.0884,"z":0.3026224299065421},{"ref":"R215","chipId":6,"side":-1,"index":-3,"x":-0.07880000000000001,"z":0.3026224299065421},{"ref":"R216","chipId":6,"side":-1,"index":-2,"x":-0.06920000000000001,"z":0.3026224299065421},{"ref":"R217","chipId":6,"side":-1,"index":-1,"x":-0.05960000000000001,"z":0.3026224299065421},{"ref":"R218","chipId":6,"side":-1,"index":0,"x":-0.05000000000000001,"z":0.3026224299065421},{"ref":"R219","chipId":6,"side":-1,"index":1,"x":-0.04040000000000001,"z":0.3026224299065421},{"ref":"R220","chipId":6,"side":-1,"index":2,"x":-0.03080000000000001,"z":0.3026224299065421},{"ref":"R221","chipId":6,"side":-1,"index":3,"x":-0.02120000000000001,"z":0.3026224299065421},{"ref":"R222","chipId":6,"side":-1,"index":4,"x":-0.011600000000000013,"z":0.3026224299065421},{"ref":"R223","chipId":6,"side":1,"index":-4,"x":-0.0884,"z":0.42002242990654204},{"ref":"R224","chipId":6,"side":1,"index":-3,"x":-0.07880000000000001,"z":0.42002242990654204},{"ref":"R225","chipId":6,"side":1,"index":-2,"x":-0.06920000000000001,"z":0.42002242990654204},{"ref":"R226","chipId":6,"side":1,"index":-1,"x":-0.05960000000000001,"z":0.42002242990654204},{"ref":"R227","chipId":6,"side":1,"index":0,"x":-0.05000000000000001,"z":0.42002242990654204},{"ref":"R228","chipId":6,"side":1,"index":1,"x":-0.04040000000000001,"z":0.42002242990654204},{"ref":"R229","chipId":6,"side":1,"index":2,"x":-0.03080000000000001,"z":0.42002242990654204},{"ref":"R230","chipId":6,"side":1,"index":3,"x":-0.02120000000000001,"z":0.42002242990654204},{"ref":"R231","chipId":6,"side":1,"index":4,"x":-0.011600000000000013,"z":0.42002242990654204},{"ref":"R232","chipId":7,"side":-1,"index":-4,"x":0.011600000000000013,"z":0.3026224299065421},{"ref":"R233","chipId":7,"side":-1,"index":-3,"x":0.02120000000000001,"z":0.3026224299065421},{"ref":"R234","chipId":7,"side":-1,"index":-2,"x":0.03080000000000001,"z":0.3026224299065421},{"ref":"R235","chipId":7,"side":-1,"index":-1,"x":0.04040000000000001,"z":0.3026224299065421},{"ref":"R236","chipId":7,"side":-1,"index":0,"x":0.05000000000000001,"z":0.3026224299065421},{"ref":"R237","chipId":7,"side":-1,"index":1,"x":0.05960000000000001,"z":0.3026224299065421},{"ref":"R238","chipId":7,"side":-1,"index":2,"x":0.06920000000000001,"z":0.3026224299065421},{"ref":"R239","chipId":7,"side":-1,"index":3,"x":0.07880000000000001,"z":0.3026224299065421},{"ref":"R240","chipId":7,"side":-1,"index":4,"x":0.0884,"z":0.3026224299065421},{"ref":"R241","chipId":7,"side":1,"index":-4,"x":0.011600000000000013,"z":0.42002242990654204},{"ref":"R242","chipId":7,"side":1,"index":-3,"x":0.02120000000000001,"z":0.42002242990654204},{"ref":"R243","chipId":7,"side":1,"index":-2,"x":0.03080000000000001,"z":0.42002242990654204},{"ref":"R244","chipId":7,"side":1,"index":-1,"x":0.04040000000000001,"z":0.42002242990654204},{"ref":"R245","chipId":7,"side":1,"index":0,"x":0.05000000000000001,"z":0.42002242990654204},{"ref":"R246","chipId":7,"side":1,"index":1,"x":0.05960000000000001,"z":0.42002242990654204},{"ref":"R247","chipId":7,"side":1,"index":2,"x":0.06920000000000001,"z":0.42002242990654204},{"ref":"R248","chipId":7,"side":1,"index":3,"x":0.07880000000000001,"z":0.42002242990654204},{"ref":"R249","chipId":7,"side":1,"index":4,"x":0.0884,"z":0.42002242990654204},{"ref":"R250","chipId":8,"side":-1,"index":-4,"x":0.11160000000000006,"z":0.3026224299065421},{"ref":"R251","chipId":8,"side":-1,"index":-3,"x":0.12120000000000006,"z":0.3026224299065421},{"ref":"R252","chipId":8,"side":-1,"index":-2,"x":0.13080000000000006,"z":0.3026224299065421},{"ref":"R253","chipId":8,"side":-1,"index":-1,"x":0.14040000000000005,"z":0.3026224299065421},{"ref":"R254","chipId":8,"side":-1,"index":0,"x":0.15000000000000005,"z":0.3026224299065421},{"ref":"R255","chipId":8,"side":-1,"index":1,"x":0.15960000000000005,"z":0.3026224299065421},{"ref":"R256","chipId":8,"side":-1,"index":2,"x":0.16920000000000004,"z":0.3026224299065421},{"ref":"R257","chipId":8,"side":-1,"index":3,"x":0.17880000000000004,"z":0.3026224299065421},{"ref":"R258","chipId":8,"side":-1,"index":4,"x":0.18840000000000004,"z":0.3026224299065421},{"ref":"R259","chipId":8,"side":1,"index":-4,"x":0.11160000000000006,"z":0.42002242990654204},{"ref":"R260","chipId":8,"side":1,"index":-3,"x":0.12120000000000006,"z":0.42002242990654204},{"ref":"R261","chipId":8,"side":1,"index":-2,"x":0.13080000000000006,"z":0.42002242990654204},{"ref":"R262","chipId":8,"side":1,"index":-1,"x":0.14040000000000005,"z":0.42002242990654204},{"ref":"R263","chipId":8,"side":1,"index":0,"x":0.15000000000000005,"z":0.42002242990654204},{"ref":"R264","chipId":8,"side":1,"index":1,"x":0.15960000000000005,"z":0.42002242990654204},{"ref":"R265","chipId":8,"side":1,"index":2,"x":0.16920000000000004,"z":0.42002242990654204},{"ref":"R266","chipId":8,"side":1,"index":3,"x":0.17880000000000004,"z":0.42002242990654204},{"ref":"R267","chipId":8,"side":1,"index":4,"x":0.18840000000000004,"z":0.42002242990654204}],"braces":[0.197,0.242],"headerOffset":0.094,"sinks":[{"x":-0.15000000000000005,"z":0.566},{"x":-0.05000000000000001,"z":0.566},{"x":0.05000000000000001,"z":0.566},{"x":0.15000000000000005,"z":0.566}]},"cpu":{"cpus":[{"id":1,"x":-0.1035,"z":0.18},{"id":2,"x":0.1035,"z":0.18}],"memory":[{"id":1,"cpu":1,"side":-1,"x":-0.1605,"z":0.181},{"id":2,"cpu":1,"side":-1,"x":-0.16849999999999998,"z":0.181},{"id":3,"cpu":1,"side":-1,"x":-0.1765,"z":0.181},{"id":4,"cpu":1,"side":-1,"x":-0.1845,"z":0.181},{"id":5,"cpu":1,"side":-1,"x":-0.1925,"z":0.181},{"id":6,"cpu":1,"side":-1,"x":-0.2005,"z":0.181},{"id":7,"cpu":1,"side":1,"x":-0.04649999999999999,"z":0.181},{"id":8,"cpu":1,"side":1,"x":-0.03849999999999999,"z":0.181},{"id":9,"cpu":1,"side":1,"x":-0.030499999999999985,"z":0.181},{"id":10,"cpu":1,"side":1,"x":-0.022499999999999992,"z":0.181},{"id":11,"cpu":1,"side":1,"x":-0.014499999999999999,"z":0.181},{"id":12,"cpu":1,"side":1,"x":-0.006499999999999992,"z":0.181},{"id":13,"cpu":2,"side":-1,"x":0.04649999999999999,"z":0.181},{"id":14,"cpu":2,"side":-1,"x":0.03849999999999999,"z":0.181},{"id":15,"cpu":2,"side":-1,"x":0.030499999999999985,"z":0.181},{"id":16,"cpu":2,"side":-1,"x":0.022499999999999992,"z":0.181},{"id":17,"cpu":2,"side":-1,"x":0.014499999999999999,"z":0.181},{"id":18,"cpu":2,"side":-1,"x":0.006499999999999992,"z":0.181},{"id":19,"cpu":2,"side":1,"x":0.1605,"z":0.181},{"id":20,"cpu":2,"side":1,"x":0.16849999999999998,"z":0.181},{"id":21,"cpu":2,"side":1,"x":0.1765,"z":0.181},{"id":22,"cpu":2,"side":1,"x":0.1845,"z":0.181},{"id":23,"cpu":2,"side":1,"x":0.1925,"z":0.181},{"id":24,"cpu":2,"side":1,"x":0.2005,"z":0.181}],"fans":[{"id":1,"x":-0.17250000000000001,"z":0.363},{"id":2,"x":-0.10350000000000001,"z":0.363},{"id":3,"x":-0.0345,"z":0.363},{"id":4,"x":0.0345,"z":0.363},{"id":5,"x":0.10350000000000001,"z":0.363},{"id":6,"x":0.17250000000000001,"z":0.363}],"drives":[{"id":1,"x":-0.078,"z":0.547},{"id":2,"x":-0.017,"z":0.547},{"id":3,"x":0.044,"z":0.547},{"id":4,"x":0.105,"z":0.547}]},"fabric":{"modules":[{"id":"N01","y":0.3500000000000001,"z":-0.36},{"id":"N02","y":0.25,"z":-0.36},{"id":"N03","y":0.15000000000000013,"z":-0.36},{"id":"N04","y":0.050000000000000044,"z":-0.36},{"id":"N05","y":-0.04999999999999982,"z":-0.36},{"id":"N06","y":-0.1499999999999999,"z":-0.36},{"id":"N07","y":-0.2499999999999999,"z":-0.36},{"id":"N08","y":-0.34999999999999987,"z":-0.36}],"width":0.495,"depth":0.771,"z":-0.394,"top":-0.023}}}
const fabricMap=(function createFabric(configurations){
  const byId=id=>configurations.find(c=>c.id===id)
  const modes={
    reference:{...byId('reference'),name:'256 卡 · 4+1 参考推演'},
    cloud:{...byId('cloud'),name:'1024 卡 · 16+2 同柜'},
    split:{...byId('cloud'),name:'1024 卡 · 16+2 跨柜'},
    product:{...byId('product'),name:'1024 卡 · 16+4 参考推演'}
  }
  function l1(port){
    const i=port-1
    return {row:i%16+1,col:Math.floor(i/16)+1,pic:Math.floor(i/4)+1,sub:i%4+1}
  }
  function l2(port){
    return {row:(port-1)%8+1,col:Math.floor((port-1)/8)+1}
  }
  function pair(mode,rack,lane,port){
    const config=modes[mode]
    if(!Object.hasOwn(modes,mode)||![rack,lane,port].every(Number.isInteger)||rack<1||rack>config.compute||lane<1||lane>4||port<1||port>32)throw RangeError('无效的上联光口')
    const {pic,sub,col}=l1(port)
    const plane=2*(lane-1)+col
    const half=sub<=2?0:1
    // Two successive L2 rows per plane-local PIC. In the 4+1 case four
    // compute racks occupy four columns, leaving room for three more planes.
    const row=2*((pic-1)%4)+1+(port-1)%2
    const column=mode==='reference'?rack+4*(lane-1):rack
    const peer=(column-1)*8+row
    const split=mode==='split'
    const planesPerCabinet=8/config.fabric
    const cabinet=split?half+1:1+Math.floor((plane-1)/planesPerCabinet)
    const pairsPerCabinet=config.compute/config.fabric/2
    const device=split?plane:1+half+2*((plane-1)%pairsPerCabinet)
    const number=config.npu+(rack-1)*128+(lane-1)*32+port
    return {mode,rack,lane,port,pic,sub,plane,half,cabinet,device,peer,row,column,number}
  }
  // Reverse lookup from a numbered L2 socket. Keep it derived from the
  // forward map so both ends always describe the same physical pair.
  const indices=new Map()
  function source(mode,cabinet,device,peer){
    if(!indices.has(mode)){
      const index=new Map()
      for(let r=1;r<=modes[mode].compute;r++)for(let l=1;l<=4;l++)for(let p=1;p<=32;p++){
        const edge=pair(mode,r,l,p)
        const key=[edge.cabinet,edge.device,edge.peer].join('/')
        if(index.has(key))throw Error('重复的 L2 接收口 '+key)
        index.set(key,edge)
      }
      indices.set(mode,index)
    }
    return indices.get(mode).get([cabinet,device,peer].join('/'))
  }
  return {modes,l1,l2,pair,source}
})([{"id":"single","label":"单柜","source":"cloud","compute":1,"fabric":0,"perRack":64,"uplinks":0,"npu":64},{"id":"reference","label":"参考推演","source":"reference","compute":4,"fabric":1,"perRack":64,"uplinks":512,"npu":256},{"id":"product","label":"产品规格","source":"product","compute":16,"fabric":4,"perRack":64,"uplinks":null,"npu":1024},{"id":"cloud","label":"华为云 A5","source":"cloud","compute":16,"fabric":2,"perRack":64,"uplinks":2048,"npu":1024}])
// Repeated metalwork is batched per movable part. One instance matrix per solid.
const unitBox=new THREE.BoxGeometry(1,1,1)
const unitRound=new THREE.CylinderGeometry(1,1,1,16)
const swatches={
  iron:0x333639, black:0x101112, dark:0x202224, steel:0x505458, edge:0x696e72,
  pale:0x777c80, red:0xb8262c, pcb:0x1c2026, trayBoard:0x171a1f, fins:0x505355,
  led:0x444444, plate:0x414448, bevel:0x606569, rail:0x46494c
}
const finish=new THREE.MeshStandardMaterial({roughness:.61,metalness:.40,envMapIntensity:.21})
// Brush marks vary the microsurface only. All highlights come from the lights
// and the prefiltered room, never a painted gradient in the base colour.
function brushTexture(){
  const size=512,data=new Uint8Array(size*size*4)
  let seed=950
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296-.5
  }
  for(let y=0;y<size;y++){
    const row=noise()
    let streak=0
    for(let x=0;x<size;x++){
      streak=.93*streak+.34*noise()
      const i=4*(y*size+x)
      data[i]=128+6*noise()
      data[i+1]=THREE.MathUtils.clamp(128+68*row+54*streak,40,216)
      data[i+2]=255
      data[i+3]=255
    }
  }
  const map=new THREE.DataTexture(data,size,size)
  map.generateMipmaps=true
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8)
  map.needsUpdate=true
  return map
}
const brush=brushTexture()
function brushedMetal(color,roughness,envMapIntensity){
  return new THREE.MeshPhysicalMaterial({
    color,metalness:.94,roughness,normalMap:brush,normalScale:new THREE.Vector2(.08,.34),
    anisotropy:.55,anisotropyRotation:Math.PI/2,envMap:scene.environment,envMapIntensity
  })
}
// Approximate local occlusion of the room on reflective metal. Reuse the
// key light visibility already computed by Three, with no second shadow pass.
function shadeBrushedMetal(shader){
  const lighting=THREE.ShaderChunk.lights_fragment_begin.replace(
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap',
    'directLight.color *= keyVisibility = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap')
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_fragment_begin>','float keyVisibility=1.;\n'+lighting)
    .replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.indirectSpecular *= mix(1.,keyVisibility,.58);
    `)
}
const silver=brushedMetal(0xe3e7ec,.38,1.16)
// Shared visual finish for solid contacts, mounting plates and busbars.
// PCB tracks and solder mask are separate artwork.
const brass=brushedMetal(0xdc955c,.37,.68)
const batches=new Map()
// Keep a physical part's identity across batched solids, decals and detail clones.
function piece(parent,kind,id=''){
  return {owner:parent.owner??parent,part:kind+':'+id}
}
function group(parent,name,x=0,y=0,z=0){
  const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent?.add(g);return g
}
function solid(g,geo,mat,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  const key=mat==='led'?'led:@'+[x,y,z]:g.part
  g=g.owner??g
  if(!batches.has(g))batches.set(g,new Map())
  const material=mat.isMaterial?mat:finish
  const groups=batches.get(g),batch=geo.id+':'+material.id
  if(!groups.has(batch))groups.set(batch,{geo,material,items:[]})
  const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz))
  m.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z)
  groups.get(batch).items.push([m,material===finish?new THREE.Color(swatches[mat]??mat):null,key])
}
function slab(g,mat,x,y,z,w,h,d,rx,ry,rz){solid(g,unitBox,mat,x,y,z,w,h,d,rx,ry,rz)}
function pin(g,mat,x,y,z,r,h,axis='y'){
  solid(g,unitRound,mat,x,y,z,r,h,r,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0)
}
function flushParts(){
  for(const [g,lines] of tubeBatches){
    for(const [side,parts] of lines){
      const pipe=new THREE.Mesh(parts.length===1?parts[0]:mergeGeometries(parts),pipeGray)
      pipe.userData.coolantSide=side
      pipe.userData.part=side<0?'supply':'return'
      g.add(pipe)
    }
  }
  tubeBatches.clear()
  for(const [g,parts] of batches)for(const {geo,material,items} of parts.values()){
    const mesh=new THREE.InstancedMesh(geo,material,items.length)
    mesh.userData.parts=items.map(item=>item[2])
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);if(c)mesh.setColorAt(i,c)})
    g.add(mesh)
  }
  batches.clear()
}
const decals=new Map()
function placard(g,key,w,h,x,y,z,side,draw,opaque=false){
  if(!decals.has(key)){
    const c=document.createElement('canvas')
    c.width=opaque?1024:512;c.height=Math.round(c.width*h/w)
    draw(c.getContext('2d'),c.width,c.height)
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
    map.minFilter=THREE.LinearMipmapLinearFilter
    // Depth bias protects the print at oblique angles. Vents are solid surfaces.
    const material=new THREE.MeshBasicMaterial({map,transparent:!opaque,depthWrite:opaque,
      toneMapped:false,polygonOffset:true,polygonOffsetFactor:-.25,polygonOffsetUnits:-2})
    decals.set(key,material)
  }
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,h),decals.get(key))
  plane.position.set(x,y,z);plane.rotation.y=side==='back'?Math.PI:side==='left'?-Math.PI/2:side==='right'?Math.PI/2:0
  if(side==='top')plane.rotation.x=-Math.PI/2
  if(g.part)plane.userData.part=g.part
  const parent=g.owner??g
  parent.add(plane);return plane
}
function stamp(g,str,x,y,z,w,h,side='front',color='#dce1e3'){
  placard(g,str+color+w+'/'+h,w,h,x,y,z,side,(ctx,W,H)=>{
    ctx.fillStyle=color;ctx.font='bold '+Math.floor(H*.88)+'px monospace'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(str,W/2,H*.54,W*.98)
  })
}
function grille(g,x,y,z,w,h,side='front',pitch=.008,rim=0){
  if(!g.part)g=piece(g,'vent','@'+[x,y,z])
  // One surface including the bezel. Keep the holes inside the stamped opening.
  const cols=Math.max(1,Math.round((w-2*rim)/pitch))
  const rows=Math.max(1,Math.round((h-2*rim)/pitch))
  const face=placard(g,'mesh'+[w,h,pitch,rim].join('/'),w,h,x,y,z,side,(ctx,W,H)=>{
    const border=rim*W/w,dx=(W-2*border)/(cols+.5),dy=(H-2*border)/rows
    const r=.37*Math.min(dx,dy)
    ctx.fillStyle='#171a1d';ctx.fillRect(0,0,W,H)
    ctx.fillStyle='#1f2226';ctx.fillRect(border,border,W-2*border,H-2*border)
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const a=border+(i+.5+(j%2)*.5)*dx,b=border+(j+.5)*dy
      for(const [offset,col] of [[.065,'#50535a'],[0,'#060709']]){
        ctx.beginPath();ctx.arc(a,b+offset*dy,r,0,Math.PI*2);ctx.fillStyle=col;ctx.fill()
      }
    }
  },true)
  // Gradually filter subpixel perforations to their area average, including at grazing angles.
  const material=face.material
  if(!material.userData.vent){
    material.userData.vent=true
    material.onBeforeCompile=shader=>{
      shader.uniforms.holeCount={value:new THREE.Vector2(w/pitch,h/pitch)}
      shader.fragmentShader='uniform vec2 holeCount;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 rate = fwidth(vMapUv) * holeCount;
        float fade = smoothstep(.18, .48, max(rate.x,rate.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vec3(.0086,.0102,.0128),fade);
      `)
    }
  }
}
function grip(g,x,y,z,sign,paint='steel',height=.056){
  g=piece(g,'grip','@'+[x,y,z])
  for(const d of [-1,1])slab(g,'dark',x,y+d*height/2,z+sign*.014,.014,.012,.031)
  pin(g,paint,x,y,z+sign*.027,.0065,height+.008)
}
function bolt(g,x,y,z,axis='z'){
  g=piece(g,'bolt','@'+[g.owner?.name??g.name,x,y,z])
  pin(g,'pale',x,y,z,.004,.003,axis)
  pin(g,'dark',x,y,z,.0018,.0035,axis)
}
const bilateral=[-1,1]
const serial=n=>String(n).padStart(2,'0')
const tubeBatches=new Map()
// A circuit remains a single pickable mesh, including its straight headers.
const pipeGray=new THREE.MeshStandardMaterial({color:0x858789,metalness:.53,roughness:.60})
function pipeSegment(g,side,shape){
  if(!tubeBatches.has(g))tubeBatches.set(g,new Map())
  const lines=tubeBatches.get(g)
  if(!lines.has(side))lines.set(side,[])
  lines.get(side).push(shape)
}
function straightPipe(g,side,x,y,z,r,length,axis='y'){
  const shape=unitRound.clone().scale(r,length,r)
  if(axis==='x')shape.rotateZ(Math.PI/2)
  pipeSegment(g,side,shape.translate(x,y,z))
}
function coolant(g,path,r,side){
  const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)))
  pipeSegment(g,side,new THREE.TubeGeometry(curve,32,r,8,false))
}
function fascia(g,slot){
  g.userData.part='face'
  const n=slot.kind==='NPU'
  slab(g,'dark',0,0,.638,geometry.bladeWidth,geometry.bladeHeight,.022)
  slab(g,'iron',0,0,.65,.456,.083,.004)
  for(const s of bilateral){
    slab(g,'black',s*.21,0,.654,.032,.079,.005)
    grip(g,s*.21,0,.655,1,n?'red':'edge')
    slab(g,n?'red':'steel',s*.21,-.029,.663,.024,.012,.017)
    bolt(g,s*.18,.031,.653);bolt(g,s*.18,-.031,.653)
  }
  if(n){
    grille(g,.017,0,.6523,.249,.062)
    for(let i=0;i<3;i++){
      slab(g,'iron',-.05+i*.066,0,.654,.006,.066,.004)
      slab(g,'steel',-.05+i*.066,0,.656,.001,.062,.001)
    }
    slab(g,'red',-.147,-.031,.653,.059,.003,.002)
  }else{
    for(const {id,x} of boards.cpu.drives){
      const bay=piece(g,'bay',serial(id))
      slab(bay,'black',x,0,.654,.057,.056,.005)
      grille(bay,x,.006,.657,.048,.032,'front',.005)
      slab(bay,'steel',x,-.016,.658,.047,.006,.005)
      slab(g,'led',x+.016,-.016,.661,.009,.003,.001)
    }
  }
  placard(g,slot.id,.064,.052,-.148,.003,.6534,'front',(ctx,W,H)=>{
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.font='bold 202px monospace';ctx.fillStyle='#e6eaec'
    ctx.fillText(slot.id,W/2,H*.31)
    ctx.font='bold 116px monospace';ctx.fillStyle=n?'#ff7977':'#c6cdd2'
    ctx.fillText(slot.kind,W/2,H*.78)
  })
  for(let k=0;k<3;k++)pin(g,'led',.158,.019-.019*k,.654,.0032,.003,'z')
}
function trayBody(tray,kind){
  for(const s of bilateral){
    const g=piece(tray,'rail','@'+s)
    for(let j=0;j<6;j++){
      const z=.548-.112*j
      slab(g,'dark',s*.234,-.018,z,.002,.01,.059)
      bolt(g,s*.234,-.018,z+.041,'x')
    }
    slab(g,'steel',s*.229,-.015,.25,.01,.053,.752)
    slab(g,'rail',s*.229,.011,.25,.012,.005,.753)
    bolt(g,s*.228,.014,.596,'y');bolt(g,s*.228,.014,-.092,'y')
  }
  slab(piece(tray,'tray'),'steel',0,-.041,.252,.462,.006,.746)
  mountBoard(tray,kind)
  for(const x of [-.211,.211])for(const z of [-.07,.22,.58])bolt(tray,x,-.03,z,'y')
}
function blade(slot){
  const g=group(null,slot.id)
  fascia(group(g,'face'),slot)
  trayBody(group(g,'tray'),slot.kind)
  const joints=group(g,'blindmate'),powerPins=group(g,'power-connector'),links=group(g,'network-connectors')
  for(const s of bilateral){
    const power=piece(powerPins,'powerPlug','@'+s)
    for(const [z,r,l,mat] of [[-.105,.014,.027,'steel'],[-.121,.011,.016,'edge'],[-.128,.009,.004,'dark']])
      pin(piece(joints,'coupler',s<0?'供液':'回液'),mat,s*.209,.005,z,r,l,'z')
    slab(power,'black',s*.202,-.024,-.11575,.036,.014,.0275)
    for(let j=0;j<4;j++)slab(power,brass,s*.202+(j-1.5)*.008,-.024,-.127,.005,.01,.006)
  }
  for(const {x,id,z} of boards.links){
    const bus=piece(links,'link',id)
    slab(bus,'dark',x,-.005,z+.00025,.052,.043,.0495)
    for(let i=0;i<10;i++)slab(bus,brass,x+(i-4.5)*.004,-.005,z-.023,.002,.025,.004)
    slab(bus,'steel',x,.015,z-.002,.05,.004,.043)
  }
  if(slot.kind==='NPU')npuTray(g)
  else cpuTray(g)
  flushParts()
  return g
}

// A single opaque board per tray. Local print axes are (x,z) or (-z,-y) on L1.
// Copper artwork is deterministic and independent of the interconnect model.
const boards=geometry.boards
// One reference designator and one origin for the body, lands, print and fan-out.
const {resistors}=boards.npu
const boardMaterials=new Map(),boardShapes=new Map()
function boardPrint(kind){
  const vertical=kind==='L1'
  const spec=vertical?boards.fabric:boards.tray
  const w=spec.width*1000,h=spec.depth*1000
  const canvas=document.createElement('canvas')
  // Draw in board-local millimetres, with enough samples for oblique close-ups.
  const density=Math.min(3.5,renderer.capabilities.maxTextureSize/Math.max(w,h))
  canvas.width=Math.floor(w*density);canvas.height=Math.floor(h*density)
  const c=canvas.getContext('2d',{alpha:false})
  c.scale(canvas.width/w,canvas.height/h)
  c.translate(w/2+(vertical?spec.z*1000:0),h/2-(vertical?0:spec.z*1000))
  const base='#242628',silk='#929799',pad='#a07a52',mask='#505457'
  const left=vertical?-spec.z*1000-w/2:-w/2,top=vertical?-h/2:spec.z*1000-h/2
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x-w/2,y-h/2,w,h)}
  const line=(points,color,weight)=>{
    c.beginPath();c.moveTo(...points[0])
    for(let i=1;i<points.length;i++)c.lineTo(...points[i])
    c.strokeStyle=color;c.lineWidth=weight;c.stroke()
  }
  function via(x,y,r=.88){
    for(const [radius,color] of [[r,pad],[r*.52,'#0d1115']]){
      c.fillStyle=color;c.beginPath();c.arc(x,y,radius,0,2*Math.PI);c.fill()
    }
  }
  function text(str,x,z,size=3.8){
    c.font='bold '+size+'px monospace';c.textBaseline='middle'
    c.textAlign='center'
    rect(x,z,c.measureText(str).width+1.6,size*1.15,base)
    c.fillStyle=silk;c.fillText(str,x,z)
  }
  function corners(x,z,w,h){
    for(const a of bilateral)for(const b of bilateral){
      const u=x+a*w/2,v=z+b*h/2
      line([[u-a*6,v],[u,v],[u,v-b*6]],silk,.58)
    }
  }
  // Parallel 45° jogs, with staggered knees to preserve line spacing in bends.
  function bundle(x,z,tx,tz,count,pitch,ink,weight=.59){
    const s=Math.sign(tz-z),d=Math.sign(tx-x)
    for(let i=0;i<count;i++){
      const k=(i-(count-1)/2)*pitch
      const knee=(z+tz-s*Math.abs(tx-x))/2-s*d*k*.4142
      c.globalAlpha=count>1&&i%2===1?.64:1
      line([[x+k,z],[x+k,knee],[tx+k,knee+s*Math.abs(tx-x)],[tx+k,tz]],ink,weight)
    }
    c.globalAlpha=1
  }
  c.fillStyle=base;c.fillRect(left,top,w,h)
  c.lineJoin='round'
  for(const d of [3,5]){
    c.strokeStyle=d===3?'#644d36':mask;c.lineWidth=.55
    c.strokeRect(left+d,top+d,w-2*d,h-2*d)
  }
  for(const s of bilateral){
    const x=left+w/2+s*(w/2-8)
    for(let i=0;i<Math.floor((h-18)/6);i++)via(x,top+10+i*6,.65)
  }
  const inks=['#956745','#725440','#656767','#805b40','#605247']
  if(kind==='NPU'){
    // 8 sites × two edges × nine five-trace banks, R124–R267.
    for(const chip of boards.npu.npus){
      const x=chip.x*1000,z=chip.z*1000
      for(const s of bilateral){
        const rear=chip.row===1&&s<0,front=chip.row===2&&s>0
        const link=boards.links[chip.col-1]
        const end=rear?1000*link.z+25:front?1000*boards.npu.sinks[chip.col-1].z-47.5:1000*boards.npu.braces[chip.row-1]-s*13
        const spread=rear?5.45:front?7.7:7.25
        for(const part of resistors){
          if(part.chipId!==chip.id||part.side!==s)continue
          const i=part.index
          const u=x+i*spread,v=end-s*(5+(4-Math.abs(i))*1.65)
          const from=part.x*1000
          bundle(from,z+s*50,u,v,5,1.06,inks[(i+4+chip.col)%5],.54)
          for(let k=-2;k<=2;k++)via(u+k*1.06,v-(k%2===0?0:1.5)*s,.49)
          if(rear||front)bundle(u,v,u,end,5,1.06,mask,.48)
          const rz=part.z*1000
          text(part.ref,from,rz-s*3.8,2.7)
          for(const d of bilateral)rect(from+d*2.25,rz,1.65,3.6,pad)
        }
        for(const a of bilateral){
          for(let i=0;i<6;i++)via(x+a*43,z+s*(94+i*3))
        }
      }
      if(chip.row===2){
        const front=boards.npu.sinks[chip.col-1].z*1000
        corners(x,front,90,95)
        for(let j=-4;j<=4;j++){
          const u=x+j*7.7
          rect(u,front-44,5,7,'#705338')
          for(let r=0;r<3;r++){
            for(const d of bilateral)rect(u+d*1.8,front-30+r*11,2.5,5.5,'#65503c')
          }
          for(let k=0;k<4;k++)via(u,front+9+k*5,.82)
        }
        text('P'+serial(chip.col),x,front+36,5)
      }
      // Central via fields terminate in the free space under the two crossbars.
      const sign=chip.row===1?1:-1
      const center=1000*(boards.npu.braces[0]+boards.npu.braces[1])/2
      for(let i=-4;i<=4;i++){
        const pin=x+i*7.25,end=center-sign*(5+Math.abs(i)*2.4)
        bundle(pin,z+sign*(Math.abs(boards.npu.braces[chip.row-1]*1000-z)-18-(4-Math.abs(i))*1.65),
          x+i*9.2,end,5,1.06,i%2?mask:inks[3],.53)
        for(let j=-2;j<=2;j++)via(x+i*9.2+j*1.06,end+sign*(j%2===0?0:1.42),.5)
      }
      corners(x,z,94,105)
      for(const a of bilateral)for(let j=-12;j<=12;j++){
        const u=x+47.5*a
        rect(u,z+j*3.75,2.7,1.52,'#76563c')
        via(u,z+j*3.75,.61)
      }
      text('U'+serial(chip.id),x,z-100,4.6)
    }
    for(const {x,z,id} of boards.npu.edgeCaps){
      const u=x*1000,v=z*1000
      c.strokeStyle=silk;c.lineWidth=.53;c.beginPath();c.arc(u,v,7.45,0,Math.PI*2);c.stroke()
      text('C'+serial(id),u,v+11,3.9)
      for(let i=0;i<3;i++)bundle(u+i*1.7,v-6,u-Math.sign(u)*10+i*1.7,v-24,1,1,mask)
    }
  }else if(kind==='CPU'){
    const {cpus,memory,fans,drives}=boards.cpu
    for(const cpu of cpus){
      const x=cpu.x*1000,z=cpu.z*1000
      corners(x,z,102,117)
      for(const s of bilateral){
        const link=boards.links[2*(cpu.id-1)+(s>0?1:0)]
        for(let j=-3;j<=3;j++){
          const tx=link.x*1000+j*6.7,rx=x+s*24+j*6.2
          bundle(tx,1000*link.z+25,rx,z-56,5,1.1,inks[(j+3)%5])
          for(let k=-1;k<=1;k++)via(tx+k*1.8,-61+Math.abs(j)*3,.74)
          bundle(rx,z+56,rx,332,4,1.15,inks[(j+3)%5])
        }
        text('CPU '+serial(cpu.id),x,z+s*65,5)
      }
    }
    for(const slot of memory){
      const x=slot.x*1000,z=slot.z*1000
      for(const s of bilateral){
        const u=x+slot.side*3,v=z+s*(136+(slot.id%3)*3)
        bundle(x,z+s*102,u,v,4,1.25,inks[slot.id%5])
        for(let j=0;j<4;j++)via(u+(j-1.5)*1.25,v+s*(j%2)*1.4,.62)
      }
      c.save();c.translate(x,z-122);c.rotate(-Math.PI/2)
      text('D'+serial(slot.id),0,0,3.6);c.restore()
    }
    for(const {x,z,id} of fans){
      corners(x*1000,z*1000,67,65)
      for(const d of bilateral){
        for(let j=-8;j<=8;j++)rect(x*1000+j*3,z*1000+d*28,1.65,4,'#795e41')
        for(const s of bilateral)via(x*1000+d*24,z*1000+s*19,1.85)
      }
      text('FAN '+serial(id),x*1000,z*1000,5)
      for(let k=-2;k<=2;k++){
        const u=x*1000+k*9
        bundle(u,z*1000+31,u+9,455,5,1.35,inks[k+2])
        for(let i=-1;i<=1;i++)via(u+9+i*2,455,.75)
      }

    }
    for(const {x,z,id} of drives){
      const u=x*1000,v=z*1000-77
      for(let k=-9;k<=9;k++)rect(u+k*2.65,v-3,1.5,6,pad)
      text('J'+serial(id),u,v-10,4)
      corners(u,v+71,56,139)
      for(const d of bilateral){
        via(u+d*21,v+9,1.75);via(u+d*21,v+130,1.75)
      }
      text('SSD '+serial(id),u,v+69,5)
    }
  }else{
    for(const {id,y,z} of boards.fabric.modules){
      const x=-z*1000,v=-y*1000
      corners(x,v,63,69)
      c.save();c.translate(x,v);c.rotate(-Math.PI/2)
      for(const side of bilateral)for(let i=-3;i<=3;i++){
        const u=i*8.6,end=side<0?-geometry.joinZ*1000+45:622
        bundle(u,side*29,u*.68-(side<0?5:0),end-x,5,1.18,inks[(i+3)%5],.68)
        for(const d of bilateral){
          via(u+d*1.5,side*40,.86)
          if(side>0)rect(u*.68+d*1.3,end-x+2,1.9,5,pad)
        }
      }
      c.restore()
      text(id,x+46,v,5)
    }
  }
  if(!vertical){
    for(const {x,id,z} of boards.links){
      corners(x*1000,z*1000,56,54)
      text(kind==='CPU'?'J'+id.slice(-2):id,x*1000,z*1000+33,4.4)
    }
    for(const x of [-211,211])for(const z of [-70,220,580])via(x,z,5.7)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  return new THREE.MeshStandardMaterial({map,metalness:.31,roughness:.74,envMapIntensity:.16})
}

function mountBoard(parent,kind,cut=false){
  const vertical=kind==='L1',spec=vertical?boards.fabric:boards.tray
  const depth=cut?.222:spec.depth,key=vertical?'L1':cut?'cut':'tray'
  if(!boardMaterials.has(kind))boardMaterials.set(kind,boardPrint(kind))
  if(!boardShapes.has(key)){
    // Map the print onto the solid itself, including a cropped rear section in
    // the orthogonal view. Edges and underside sample unprinted laminate.
    const geo=new THREE.BoxGeometry(spec.width,.006,depth)
    const {uv,normal}=geo.attributes
    for(let i=0;i<uv.count;i++){
      if(normal.getY(i)<.99)uv.setXY(i,0,0)
      else if(cut)uv.setY(i,1-(1-uv.getY(i))*depth/spec.depth)
    }
    boardShapes.set(key,geo)
  }
  const board=new THREE.Mesh(boardShapes.get(key),boardMaterials.get(kind))
  board.name='pcb-'+kind
  board.userData.part='board:'+kind
  if(vertical){
    board.rotation.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0,0,-1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,-1,0)))
    board.position.set(spec.top-.003,0,spec.z)
  }else board.position.set(0,spec.top-.003,spec.z-(spec.depth-depth)/2)
  parent.add(board)
  if(kind!=='NPU'||cut)return
  // Batch surface-mount packages and their two terminals with the tray solids.
  for(const {x:u,z:v,ref} of resistors){
    const part=piece(parent,'resistor',ref)
    slab(part,'iron',u,spec.top+.0013,v,.0036,.0026,.0032)
    for(const a of bilateral)slab(part,'pale',u+a*.00222,spec.top+.0012,v,.001,.0024,.0032)
  }
  for(const {id,x,z} of boards.npu.edgeCaps){
    const part=piece(parent,'capacitor','C'+serial(id))
    slab(part,'dark',x,spec.top+.0015,z,.013,.003,.013)
    pin(part,'steel',x,spec.top+.009,z,.00585,.014)
    pin(part,'pale',x,spec.top+.01625,z,.0056,.0005)
    slab(part,'steel',x,spec.top+.01675,z,.0075,.0005,.0008)
  }
}

function silverInserts(parent,name){
  const mesh=new THREE.InstancedMesh(unitBox,silver,geometry.npuCount)
  mesh.name=name
  const kind=name==='chip-lids'?'npu':'plate'
  mesh.userData.parts=Array.from({length:mesh.count},(_,i)=>kind+':'+serial(i+1))
  parent.add(mesh)
  return mesh
}

function npuTray(g){
  const chips=group(g,'npu'),plates=group(g,'coldplate'),plumbing=group(plates,'tubes')
  const lids=silverInserts(chips,'chip-lids'),faces=silverInserts(plates,'plate-faces')
  const {npus,rows,braces,headerOffset,sinks}=boards.npu
  const covers=group(g,'board-covers')
  for(const {x,z,id} of npus){
    const i=id-1
    const pkg=group(chips,'NPU '+serial(id),x,boards.tray.top,z)
    pkg.userData.part='npu:'+serial(id)
    slab(pkg,'black',0,.003,0,.092,.006,.102)
    slab(pkg,brass,0,.006,0,.086,.002,.096)
    slab(pkg,'iron',0,.009,0,.083,.005,.093)
    slab(pkg,'bevel',0,.013,0,.076,.004,.082)
    lids.setMatrixAt(i,new THREE.Matrix4().makeScale(.068,.002,.074).setPosition(x,-.016,z))
    stamp(pkg,'950DT',0,.0162,0,.054,.015,'top','#20252b')
    stamp(pkg,serial(id),0,.0162,.022,.025,.012,'top','#283038')
    const cap=group(plates,'plate-'+serial(id),x,-.015,z)
    cap.userData.part='plate:'+serial(id)
    slab(cap,brass,0,.0025,0,.089,.005,.115)
    slab(cap,'plate',0,.011,0,.088,.013,.112)
    slab(cap,'bevel',0,.018,0,.076,.003,.1)
    faces.setMatrixAt(i,new THREE.Matrix4().makeScale(.059,.002,.093).setPosition(x,.005,z))
    for(const u of bilateral)for(const v of bilateral)bolt(cap,u*.037,.019,v*.045,'y')
    for(const s of bilateral){
      const fitting=piece(cap,s<0?'inlet':'outlet',serial(id))
      pin(fitting,'iron',0,.024,s*.035,.010,.008)
      pin(fitting,'edge',0,.029,s*.035,.008,.006)
      const dz=z+s*.035
      coolant(plumbing,[[x,.017,dz],[x,.026,dz+s*.005],[x,.029,dz+s*.02],[x,.029,z+s*.086],[x,.021,z+s*headerOffset]],.005,s)
    }
    stamp(cap,'NPU '+serial(id),0,.0212,0,.047,.011,'top','#20252b')
    for(const s of bilateral){
      const sink=piece(covers,'fins','@'+[i,s])
      slab(sink,'black',x,-.02,z+s*.079,.087,.022,.025)
      for(let k=0;k<14;k++)slab(sink,'fins',x+(k-6.5)*.006,-.005,z+s*.079,.002,.011,.024)
    }
  }
  for(const s of bilateral){
    const side=s*.209,last=rows.at(-1)+s*headerOffset
    coolant(plumbing,[[side,.005,-.092],[side,.012,-.07],[side,.014,-.04],[side,.014,last]],.0065,s)
    for(const z of rows){
      const row=z+s*headerOffset
      const end=npus[s<0?3:0].x
      straightPipe(plumbing,s,(side+end)/2,.015,row,.006,Math.abs(side-end),'x')
      for(const {x} of npus.slice(0,4))pin(piece(plumbing,'joint','@'+[x,row]),'steel',x,.015,row,.008,.013,'y')
    }
    for(const z of [-.064,...rows.map(z=>z+s*headerOffset)])pin(piece(plumbing,'joint','@'+[side,z]),'steel',side,.014,z,.0085,.018,'z')
  }
  for(const z of braces){
    const crossbar=piece(covers,'brace','@'+z)
    slab(crossbar,'iron',0,-.02,z,.404,.018,.026)
    slab(crossbar,'steel',0,-.008,z,.409,.007,.024)
    for(const x of [-.192,-.1,0,.1,.192])bolt(crossbar,x,-.004,z,'y')
  }
  for(const {x,z} of sinks){
    const bank=piece(covers,'fins','@front'+x)
    slab(bank,'iron',x,-.008,z,.09,.045,.095)
    for(let i=0;i<12;i++)slab(bank,'fins',x+(i-5.5)*.007,.018,z,.002,.017,.089)
  }
}
function cpuTray(g){
  const chips=group(g,'processor'),dimms=group(g,'memory'),fanBank=group(g,'fans')
  const duct=group(g,'shroud'),shroud=group(g,'cpu-loop'),disks=group(g,'disks')
  duct.userData.part='duct'
  shroud.userData.part='joint'
  for(const {id,x,z} of boards.cpu.cpus){
    const socket=group(chips,'CPU '+serial(id),x,boards.tray.top,z)
    socket.userData.part='cpu:'+serial(id)
    slab(socket,'iron',0,.005,0,.098,.01,.113)
    slab(socket,'edge',0,.011,0,.092,.002,.109)
    const cpu=cpuModel.clone(true)
    const bounds=new THREE.Box3().setFromObject(cpu),scale=.083/Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
    cpu.position.sub(bounds.getCenter(new THREE.Vector3())).multiplyScalar(scale)
    cpu.scale.setScalar(scale);cpu.position.y+=.023;socket.add(cpu)
    for(const u of bilateral)for(const v of bilateral)bolt(socket,u*.042,.014,v*.05,'y')
    const sink=piece(shroud,'cpuSink',serial(id))
    slab(sink,'iron',x,.02,z,.098,.024,.128)
    for(let k=0;k<12;k++)slab(sink,'fins',x+(k-5.5)*.008,.035,z,.002,.007,.119)
  }
  for(const {id,x,z} of boards.cpu.memory){
    const memory=piece(dimms,'dimm',serial(id))
    slab(memory,'dark',x,-.026,z,.007,.01,.206)
    slab(memory,'fins',x,-.002,z,.003,.042,.194)
    slab(memory,'edge',x,.019,z,.003,.001,.193)
    for(const dz of [-.098,.098])slab(memory,'pale',x,-.009,z+dz,.005,.03,.006)
  }
  const bridge=[]
  for(const {x,z} of boards.cpu.cpus){
    const s=Math.sign(x)
    coolant(shroud,[[s*.209,.005,-.093],[s*.209,.02,-.04],[s*.209,.022,.034],[s*.14,.021,.04],[x,.027,z-.064]],.006,s)
    pin(shroud,'edge',x,.029,z-.064,.009,.016,'y')
    const end=[x,.029,z+.062],bend=[s*.084,.032,z+.119]
    bridge.push(...(s<0?[end,bend]:[bend,end]))
  }
  coolant(shroud,bridge,.005,1)
  for(const {id,x,z} of boards.cpu.fans){
    const fans=piece(fanBank,'fan',serial(id))
    slab(fans,'dark',x,.003,z,.065,.064,.061)
    pin(fans,'steel',x,.003,z+.032,.029,.004,'z')
    pin(fans,'black',x,.003,z+.035,.027,.004,'z')
    for(let j=0;j<5;j++)slab(fans,'iron',x,.003,z+.038,.05,.005,.002,0,0,j*Math.PI/5)
    pin(fans,'steel',x,.003,z+.041,.009,.004,'z')
  }
  for(const {id,x,z} of boards.cpu.drives){
    const drives=piece(disks,'ssd',serial(id))
    slab(drives,'iron',x,-.009,z,.058,.042,.154)
    slab(drives,'steel',x,.012,z,.055,.003,.149)
    stamp(drives,'SSD '+serial(id),x,.014,z,.039,.012,'top')
  }
  slab(duct,'iron',0,.039,.358,.422,.005,.108)
  for(const s of bilateral)slab(duct,'iron',s*.21,.005,.358,.004,.067,.11)
}
// Rounded metal edges catch the environment as the camera moves.
function beveledPlate(w,h,d,radius){
  const size=new THREE.Vector3(w,h,d)
  const geo=new THREE.BoxGeometry(...size.toArray(),3,3,3)
  const {position,normal,uv}=geo.attributes
  const inset=size.clone().multiplyScalar(.5).addScalar(-radius)
  const p=new THREE.Vector3(),n=new THREE.Vector3()
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).divide(size)
    // The outer grid vertices wrap around the inset core. Keep the grain
    // continuous across the broad face instead of stretching its middle third.
    n.copy(p).multiplyScalar(2).round().normalize()
    const u=uv.getX(i),v=uv.getY(i)
    const edge=(f,span)=>f<.1||f>.9?f:f<.5?radius/span:1-radius/span
    uv.setXY(i,edge(u,normal.getX(i)?size.z:size.x),edge(v,normal.getY(i)?size.z:size.y))
    p.set(Math.sign(p.x),Math.sign(p.y),Math.sign(p.z)).multiply(inset).addScaledVector(n,radius)
    position.setXYZ(i,p.x,p.y,p.z)
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  return geo
}
const socketSide=beveledPlate(.004,.026,.04,.00055)
const moduleBase=beveledPlate(.01,.065,.059,.00085)
function switchBlade(lane){
  const unit=group(null,lane.id)
  const g=piece(unit,'switch')
  slab(g,'steel',-.033,0,-.396,.005,.777,.504)
  mountBoard(unit,'L1')
  const covers=group(unit,'board-covers')
  for(const {y,id,z:moduleZ} of boards.fabric.modules){
    const contact=piece(unit,'socket',id)
    // The socket body ends behind the 6 mm face, leaving the mating plane at joinZ.
    slab(contact,'black',0,y-.005,geometry.joinZ-.026,.052,.044,.04)
    slab(contact,brass,0,y-.005,geometry.joinZ-.003,.054,.038,.006)
    for(const side of bilateral){
      solid(contact,socketSide,brass,side*.026,y-.005,-.154,1,1,1)
      bolt(g,side*.028,y-.005,-.152,'x')
    }
    for(const z of [-.234,-.49]){
      const g=piece(covers,'fins','@'+[y,z])
      slab(g,'dark',-.015,y,z,.02,.075,.095)
      for(let k=0;k<12;k++)slab(g,'fins',.005,y+(k-5.5)*.006,z,.026,.002,.092)
    }
    const module=piece(unit,'switchModule',id)
    solid(module,moduleBase,brass,-.018,y,moduleZ,1,1,1)
    slab(module,'steel',-.005,y,moduleZ,.02,.057,.051)
  }
  for(const s of bilateral){
    slab(g,'steel',0,s*.39,-.396,.081,.006,.49)
    grip(g,0,s*.322,-.651,-1,'red',.066)
  }
  slab(g,'iron',0,0,-.641,.096,.783,.018)
  for(const y of [-.304,.304]){
    const g=piece(covers,'fins','@'+y)
    slab(g,'steel',0,y,-.578,.071,.065,.099)
    for(let i=0;i<5;i++)slab(g,'dark',.036,y+(i-2)*.011,-.578,.003,.005,.074)
  }
  for(const y of [-.248,.248])slab(g,brass,0,y,-.651,.074,.003,.002)
  stamp(g,lane.id,0,.257,-.651,.083,.025,'back')
  for(let j=0;j<geometry.ports;j++){
    const g=piece(unit,'port',serial(j+1))
    const {x,y}=l1Socket(j+1)
    slab(g,'edge',x,y,-.652,.035,.022,.013)
    slab(g,'black',x,y,-.659,.029,.017,.007)
    slab(g,brass,x,y-.005,-.663,.024,.002,.002)
  }
  flushParts();return unit
}
// Same assembly transforms as the full cabinet. Only the joining ends are exposed.
function interfaceView(){
  const g=group(null,'orthogonal')
  for(const b of blades.filter(b=>b.kind==='NPU')){
    const tray=group(g,b.code,0,b.y-geometry.switchY,0)
    tray.userData.assembly=b.title
    tray.userData.part='board'
    mountBoard(tray,'NPU',true)
    tray.add(b.unit.getObjectByName('network-connectors').clone())
    tray.add(b.unit.getObjectByName('blindmate').clone())
    for(const {x,id} of boards.links){
      const end=piece(tray,'link',id)
      slab(end,'iron',x,-.022,.043,.086,.018,.09)
      slab(end,'edge',x,-.011,.043,.075,.004,.08)
    }
    stamp(tray,b.code,0,-.014,.107,.054,.023)
    slab(tray,'dark',0,-.019,.102,.445,.034,.008)
  }
  for(const lane of switches){
    const vertical=lane.unit.clone()
    vertical.position.y-=geometry.switchY
    g.add(vertical)
  }
  flushParts();return g
}

// Inspect the actual instanced connector faces in local assembly coordinates.
function checkContacts(assembly){
  function faces(part,width,height,sign){
    const result=[]
    part.traverse(mesh=>{
      if(!mesh.isInstancedMesh||mesh.geometry!==unitBox)return
      const m=new THREE.Matrix4()
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m)
        if(Math.abs(m.elements[0]-width)>1e-6||Math.abs(m.elements[5]-height)>1e-6)continue
        result.push(new THREE.Vector3(0,0,sign*.5).applyMatrix4(m).applyMatrix4(mesh.matrixWorld))
      }
    })
    return result
  }
  const closeEnough=(a,b)=>a.distanceTo(b)<1e-6
  const rows=blades.filter(b=>b.kind==='NPU')
  assembly.updateMatrixWorld(true);rack.updateMatrixWorld(true)
  let count=0
  for(const board of [rack,assembly]){
    for(const b of rows){
      // The insulating body sits behind the ten exposed contact faces.
      const pins=faces(board.getObjectByName(b.code).getObjectByName('network-connectors'),.002,.025,-1)
      for(const sw of switches){
        const sockets=faces(board.getObjectByName(sw.code),.054,.038,1)
        const pairs=sockets.filter(socket=>{
          for(let i=0;i<10;i++){
            const target=socket.clone()
            target.x+=(i-4.5)*.004
            if(!pins.some(pin=>closeEnough(pin,target)))return false
          }
          return true
        })
        if(pairs.length!==1)throw Error('未对齐的接口 '+b.code+' / '+sw.code)
        if(board===assembly)count++
      }
    }
  }
  return count
}

function enclosure(logo){
  const {width:w,height:h,depth:d}=geometry
  const post=group(rack,'frame')
  post.userData.part='frame'
  shell.userData.part='shell'
  // Top, plinth and uprights define the external envelope.
  slab(piece(post,'roof'),'iron',0,h-.0213,0,w,.0414,d)
  slab(piece(post,'plinth'),'dark',0,.071,0,w,.074,d)
  for(const s of bilateral){
    for(const t of bilateral){
      const foot=piece(post,'foot','@'+[s,t]),upright=piece(post,'post','@'+[s,t])
      pin(foot,'steel',s*.257,.025,t*.626,.021,.05)
      pin(foot,'black',s*.257,.008,t*.626,.036,.016)
      slab(upright,'iron',s*.275,1.158,t*.664,.046,2.101,.055)
      slab(upright,'steel',s*.276,1.158,t*.692,.028,2.086,.002)
      slab(upright,'dark',s*.276,1.158,t*.694,.024,2.088,.003)
      for(let j=0;j<44;j++)slab(upright,'black',s*.276,.163+j*.046,t*.696,.012,.019,.002)
    }
    for(const slot of geometry.slots){
      const guide=piece(post,'guide',slot.id)
      slab(guide,'steel',s*.245,slot.y-.038,.256,.016,.013,.779)
      slab(guide,'iron',s*.246,slot.y-.048,.258,.031,.005,.78)
      bolt(post,s*.247,slot.y-.038,.647)
    }
    const panel=piece(shell,'shell','@'+s)
    for(const z of [-.464,.464]){
      slab(panel,'dark',s*.292,1.158,z,.014,2.093,.316)
      for(const y of [.26,2.054])grille(shell,s*.2994,y,z,.244,.15,s>0?'right':'left',.011)
    }
    slab(panel,0x212429,s*.292,1.158,0,.014,2.093,.605)
    for(const z of [-.306,.306])slab(panel,'black',s*.291,1.158,z,.012,2.1,.008)
    for(const z of [-.591,.591])for(const y of [.148,.59,1.73,2.163])bolt(shell,s*.298,y,z,'x')
    const mark=new THREE.Mesh(new THREE.PlaneGeometry(.183,.226),new THREE.MeshBasicMaterial({map:logo,transparent:true,depthWrite:false,side:THREE.FrontSide}))
    mark.position.set(s*.2994,1.238,0);mark.rotation.y=s*Math.PI/2;shell.add(mark)
    mark.userData.part=panel.part
    stamp(panel,'ATLAS 950',s*.2994,1.032,0,.306,.046,s>0?'right':'left','#bec3c7')
    for(const z of [-.483,.483]){
      grille(post,s*.13,h,z,.176,.168,'top',.011,.007)
    }
  }
  for(const sign of bilateral){
    const side=sign>0?'front':'back'
    const nameplate=piece(post,'nameplate','@'+sign)
    slab(nameplate,'dark',0,2.156,sign*.665,.503,.104,.053)
    stamp(nameplate,'ATLAS 950',0,2.16,sign*.692,.283,.046,side)
    slab(nameplate,'red',0,2.111,sign*.692,.494,.004,.003)
    slab(piece(post,'beam','@base'+sign),'iron',0,.128,sign*.665,.495,.04,.044)
  }
  // Opaque bay dividers prevent a direct sightline to the opposite face.
  for(const slot of geometry.slots){
    slab(piece(post,'divider',slot.id),'black',0,slot.y-geometry.slotPitch/2,.579,.47,.011,.096)
  }
  for(const y of [.33,.73,1.53,1.93]){
    // Keep frame cross-members outside the tray sweep.
    slab(piece(post,'beam','@'+y),'steel',0,y,.65,.498,.006,.042)
  }
  // Rear service cages flank the L1 stack, separated from the horizontal rails.
  for(const y of [.526,1.73]){
    for(const s of bilateral){
      slab(post,'iron',s*.222,y,-.46,.012,.372,.301)
      for(let k=0;k<4;k++){
        const cy=y+(k-1.5)*.092
        slab(post,'steel',s*.228,cy,-.466,.004,.069,.258)
        grille(post,s*.2303,cy,-.466,.238,.056,s>0?'right':'left')
      }
    }
    for(const dy of [-.187,.187])slab(post,'dark',0,y+dy,-.459,.451,.006,.299)
    for(let j=0;j<4;j++){
      const cy=y+(j-1.5)*.092
      slab(post,'dark',0,cy,-.283,.358,.069,.031)
      for(const lane of geometry.lanes){
        slab(post,'iron',lane.x,cy,-.204,.05,.035,.125)
      }
    }
    slab(piece(post,'rear','@'+y),'dark',0,y,-.625,.494,.376,.042)
    for(let i=0;i<4;i++){
      const cy=y+(i-1.5)*.092
      grille(post,0,cy,-.647,.396,.074,'back')
      for(const s of bilateral)grip(post,s*.222,cy,-.647,-1)
    }
  }
  for(const y of [.734,1.526]){
      slab(post,'steel',0,y,-.427,.411,.005,.477)
      for(const {x} of geometry.lanes)slab(post,'iron',x,y,-.42,.069,.005,.463)
  }
  for(const y of [1.978,2.063]){
    slab(piece(post,'blank','@'+y),'iron',0,y,.617,.488,.077,.062)
    grille(post,0,y,.649,.45,.053)
  }
  for(const s of bilateral){
    slab(post,'black',s*.226,1.13,-.636,.044,.785,.031)
    for(let j=0;j<8;j++)bolt(post,s*.226,.78+j*.1,-.652)
  }
}
function utilities(){
  coolingGroup.userData.assembly='机柜液冷系统'
  coolingGroup.userData.part='joint'
  powerGroup.userData.assembly='供电系统'
  powerGroup.userData.part='busbar'
  for(const s of bilateral){
    const x=s*.258
    straightPipe(coolingGroup,s,x,1.133,-.167,.014,2.012)
    for(const y of [.157,2.083]){
      const joint=piece(coolingGroup,'joint','@'+[x,y])
      pin(joint,'steel',x,y,-.167,.022,.048)
      pin(joint,'edge',x,y+.031,-.167,.017,.016)
    }
    coolant(coolingGroup,[[x,2.121,-.167],[x,2.15,-.183],[x,2.155,-.282],[s*.195,2.155,-.52],[s*.187,2.155,-.609]],.014,s)
    slab(powerGroup,'black',s*.254,1.103,-.258,.041,1.994,.03)
    slab(powerGroup,brass,s*.255,1.103,-.237,.025,1.99,.015)
    for(const {y,id} of geometry.slots){
      straightPipe(coolingGroup,s,s*.2335,y+.005,-.167,.007,.049,'x')
      const joint=piece(coolingGroup,'joint',id+(s<0?' 供液':' 回液'))
      pin(joint,'edge',s*.209,y+.005,-.151,.009,.042,'z')
      pin(joint,'steel',s*.209,y+.005,-.136,.013,.012,'z')
      slab(powerGroup,brass,s*.228,y-.024,-.237,.057,.009,.017)
      slab(powerGroup,brass,s*.202,y-.024,-.183,.022,.009,.106)
    }
    slab(powerGroup,brass,s*.253,.225,-.16,.022,.034,.183)
  }
  const ps=group(powerGroup,'power',0,.237,0)
  ps.userData.part='power'
  slab(ps,'dark',0,0,.276,.493,.165,.684)
  for(const s of bilateral)grille(ps,s*.247,0,.379,.418,.12,s>0?'right':'left')
  for(let i=0;i<6;i++){
    const x=(i-2.5)*.08
    const supplyUnit=piece(ps,'psu',serial(i+1))
    slab(supplyUnit,'iron',x,.083,.342,.076,.001,.532)
    grille(supplyUnit,x,.084,.474,.065,.186,'top',.008)
    stamp(supplyUnit,'PSU '+serial(i+1),x,.084,.582,.056,.013,'top')
    slab(supplyUnit,'steel',x,0,.625,.076,.151,.017)
    grille(supplyUnit,x,.021,.634,.066,.091)
    grip(supplyUnit,x,-.041,.635,1,'iron',.036)
    pin(supplyUnit,'led',x-.019,-.042,.636,.003,.004,'z')
    slab(supplyUnit,brass,x,0,-.063,.053,.051,.015)
  }
  slab(piece(powerGroup,'power'),'iron',0,.224,-.413,.48,.151,.509)
  grille(powerGroup,0,.224,-.668,.45,.13,'back')
  slab(powerGroup,brass,0,.224,-.106,.504,.036,.07)
  const panel=group(rack,'patch',0,2.017,0)
  for(const s of bilateral){
    const patch=piece(panel,'patch',s<0?'02':'01')
    slab(patch,'iron',s*.121,0,-.494,.237,.154,.312)
    stamp(patch,'I/O 0'+(s<0?2:1),s*.121,.046,-.651,.114,.026,'back')
    for(let k=0;k<8;k++){
      const x=s*.121+(k%4-1.5)*.048,y=-.021+Math.floor(k/4)*.036
      const port=piece(panel,'io',(s<0?'02':'01')+' / '+serial(k+1))
      slab(port,'steel',x,y,-.654,.041,.028,.015)
      slab(port,'black',x,y,-.661,.032,.02,.007)
      slab(patch,'led',x,y-.011,-.666,.009,.002,.001)
    }
  }
  flushParts()
  attach(ps,'power','集中供电');attach(panel,'patch','I/O 配线')
  mark(coolingGroup,'cooling')
  powerGroup.traverse(o=>{if(o.isMesh&&!o.userData.view){o.userData.view='power';clickTargets.push(o)}})
  for(const cover of [shell,rack.getObjectByName('frame')]){
    cover.traverse(o=>{if(o.isMesh)clickTargets.push(o)})
  }
}
function attach(unit,id,title){
  unit.userData.assembly=title
  const item={unit,id,title,base:unit.position.z}
  popItems.push(item);mark(unit,id)
  unit.traverse(o=>{if(o.isMesh)o.userData.item=popItems.length-1})
  return item
}
const blades=[],switches=[]
let activeBlade,activeSwitch,cpuModel
async function build(){
  const [logo,processor]=await Promise.all([textures.loadAsync('./ascend-mark.svg'),loader.loadAsync('./models/cpu/processor.glb')])
  logo.colorSpace=THREE.SRGBColorSpace;cpuModel=processor.scene
  // Keep the CPU geometry but remove the source asset's green substrate print.
  const processorBase=new THREE.MeshStandardMaterial({color:0x202329,roughness:.7,metalness:.25})
  // Use the NPU grain and finish, with a quieter reflection on the CPU.
  const processorLid=silver.clone()
  processorLid.envMapIntensity=.72
  processorLid.color.setHex(0xc4cbd2)
  cpuModel.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(mesh.material.name!=='Material_Untitled'){mesh.material=processorBase;return}
    mesh.material=processorLid
    // The imported cap lies in local XY. Replace its atlas UVs so the grain
    // spans the entire top in one direction, including the rounded corners.
    const geo=mesh.geometry,pos=geo.attributes.position
    geo.computeBoundingBox()
    const {min,max}=geo.boundingBox
    const uv=new THREE.BufferAttribute(new Float32Array(pos.count*2),2)
    for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)-min.x)/(max.x-min.x),(pos.getY(i)-min.y)/(max.y-min.y))
    geo.setAttribute('uv',uv)
    geo.deleteAttribute('tangent')
  })
  enclosure(logo);utilities()
  for(const slot of geometry.slots){
    const unit=blade(slot);unit.position.y=slot.y;computeGroup.add(unit)
    const item=attach(unit,'compute',slot.id+' · '+slot.kind+' 刀片')
    Object.assign(item,slot,{id:'compute',code:slot.id})
    blades.push(item)
  }
  for(const lane of geometry.lanes){
    const unit=switchBlade(lane);unit.position.set(lane.x,geometry.switchY,0);networkGroup.add(unit)
    const item=attach(unit,'network',lane.id+' · 灵衢互联刀片')
    item.code=lane.id;switches.push(item)
  }
  activeBlade=blades.find(b=>b.code==='N04');activeSwitch=switches[1]
  singleOrthogonal=interfaceView()
  const contacts=checkContacts(singleOrthogonal)
  npuAssembly=makeNPUPackage()
  const n=blades.filter(b=>b.kind==='NPU')
  rack.userData.assembly='计算机柜'
  prepareShadows(rack)
  indexParts(rack)
  loaded=true;$('loading').classList.add('done')
  window.__atlas={get optical(){return selectedView==='optical'?{...route}:null},ready:true,view:'rack',layout:[n.length,n[0].unit.getObjectByName('chip-lids').count],
    contacts,geometry:geometry.slots.map(s=>s.id),network:switches.map(b=>b.code),
    get pulled(){return popItems.filter(p=>Math.abs(p.unit.position.z-p.base)>.001).map(p=>p.code||p.id)}}
  const params=new URLSearchParams(location.search)
  if(opticalLink(params))return selectView('optical',true)
  const part=Atlas950PartBinding.targetFor(location.search,'explorer')
  const board=!part&&params.get('board')
  const selected=board&&[...blades,...switches].find(item=>item.code===board)
  if(selected){
    $('show-board').checked=true
    if(selected.kind)activeBlade=selected
    else activeSwitch=selected
  }
  selectView(part??(selected?(selected.kind?'inner':'switch-inner'):'rack'),true)
}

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

// One entry per physical component type. Numerical suffixes identify model positions.
const partTips={
  optFrame:['光口面板','选择任意光口查看连接两端。'],
  opticSource:['L1 光口','从计算柜接入灵衢互联设备。'],
  opticA:['L2 端口','接收 PIC 子口 1 和 2 的上联。'],
  opticB:['L2 端口','接收 PIC 子口 3 和 4 的上联。'],
  fiber:['上联光纤','连接当前 PIC 与对端互联设备。'],
  face:['刀片前面板','标明刀片的类型和槽位编号，方便从机柜正面定位。'],
  grip:['抽拉把手','握住两侧把手，沿导轨抽出或推入模块。'],
  led:['状态指示灯','用于显示设备状态。这里没有接入实时信号。'],
  vent:['通风格栅','让空气通过面板，帮助内部器件散热。'],
  bay:['硬盘托架','固定硬盘，便于从前面板抽取和更换。'],
  bolt:['固定螺钉','将部件锁紧在安装面上，防止松动。'],
  rail:['刀片侧轨','沿机柜导轨滑动，帮助刀片对准后部接口。'],
  tray:['刀片托盘','承托主板和散热组件，方便整片抽出维护。'],
  board:['主板','板面铜线用于传输信号和分配电源，过孔连接不同层的铜箔。'],
  resistor:['贴片电阻','两端焊在板面焊盘上，用于限流或调节信号。'],
  capacitor:['板边电容','在供电负载变化时储放电荷，帮助稳定电压。'],
  brace:['加强横梁','支撑刀片中部，减少托盘弯曲。'],
  fins:['散热鳍片','用密集的金属薄片增加散热面积，让气流带走热量。'],
  plate:['NPU # · 液冷冷板','贴合下方的 950DT，把芯片产生的热量传给冷却液。'],
  npu:['NPU # · 昇腾 950DT','执行神经网络中的矩阵运算和向量运算。'],
  inlet:['NPU # · 进液接头','将供液管中的冷却液引入这颗 NPU 的冷板。'],
  outlet:['NPU # · 出液接头','将吸热后的冷却液送入回液管。'],
  joint:['液冷管接头','连接管段，保持冷却液通路密封。'],
  supply:['供液管','将低温冷却液分送到各个冷板，吸收器件产生的热量。'],
  return:['回液管','汇集流出冷板的冷却液，把热量带出设备。'],
  coupler:['浮动盲插接口','刀片推入时与机柜液冷接头对接，允许少量位置偏差。'],
  powerPlug:['刀片电源连接器','刀片推入机柜后，通过这里接入供电系统。'],
  link:['板间互联连接器','在刀片后端提供板间数据通路。'],
  cpu:['CPU # · 鲲鹏 950','运行通用计算任务，调度数据并协调加速器工作。'],
  dimm:['DIMM # · 内存条','为 CPU 暂存正在使用的指令和数据。'],
  cpuSink:['CPU # · 散热组件','将处理器产生的热量传给冷却液和周围空气。'],
  fan:['风扇','推动空气流过板上器件和散热鳍片。'],
  ssd:['SSD # · 固态硬盘','保存系统和本地数据，断电后仍可保留内容。'],
  duct:['导风罩','约束风扇送出的气流，使空气流经需要散热的器件。'],
  switch:['L1 互联板','连接计算刀片和上行端口，转发刀片之间的数据。'],
  socket:['正交对接座','与对应的水平计算刀片对接，将数据引入竖直互联板。'],
  switchModule:['互联板模块','位于刀片对接端和后部端口之间，参与板上数据传输。'],
  port:['上行光口','连接上一级互联设备，传输跨机柜数据。'],
  patch:['I/O 配线面板','将一组外部接口集中在机柜后方，方便布线。'],
  io:['I/O 接口','在配线面板上接入外部线缆。'],
  busbar:['供电母排','从集中电源向机柜内各个刀片分配电力。'],
  psu:['PSU # · 电源模块','将输入电源转换为机柜内部设备所需的电力。'],
  power:['集中供电单元','容纳多组电源模块，通过母排向刀片供电。'],
  shell:['机柜侧板','保护机柜内部的管路和电气部件。可在视图选项中隐藏。'],
  frame:['机柜框架','固定各层设备，保持计算刀片和互联板的安装位置。'],
  nameplate:['机柜铭牌','标识设备型号，便于在机房内识别机柜。'],
  divider:['槽位隔板','分隔上下相邻的刀片，为插拔预留空间。'],
  rear:['后部安装框','支撑机柜后侧模块，留出通风和维护空间。'],
  blank:['通风面板','覆盖机柜前部开口，让空气经格栅流通。'],
  roof:['机柜顶板','覆盖机柜上方，保护顶部设备。'],
  plinth:['机柜底座','承托整个机柜，将载荷传递给支脚。'],
  foot:['支脚','支撑机柜，保持底座稳定。'],
  post:['机柜立柱','支撑柜体，为导轨和横梁提供安装位置。'],
  guide:['槽位导轨','承托对应槽位的刀片，限定插拔方向。'],
  beam:['机柜横梁','连接左右立柱，增强框架的稳定性。'],
  substrate:['封装基板','承载芯片和存储器件，将电源与信号引到封装底部。'],
  die:['芯片核心区','执行计算任务，通过封装内互联访问周围的存储区。'],
  mem:['封装内存储区','靠近计算核心，缩短读取权重和中间结果的数据路径。'],
  cap:['去耦电容','在电流快速变化时稳定芯片附近的供电电压。'],
  ball:['封装焊球','通过焊点将封装连接到电路板，传递电源和信号。'],
  pad:['金属焊盘','为封装表面提供金属接触点。']
}

const partsByMesh=new WeakMap(),indexedRoots=new WeakSet()
function indexParts(root){
  if(indexedRoots.has(root))return
  indexedRoots.add(root)
  function visit(node,scope,inherited){
    const data=node.userData
    if(data.assembly)scope={name:data.assembly,parts:new Map()}
    const key=data.part||inherited
    if(node.isMesh){
      const records=[]
      for(let i=0;i<(node.isInstancedMesh?node.count:1);i++){
        const tag=data.parts?.[i]||key
        const [kind,id='']=tag.split(':')
        if(!scope.parts.has(tag)){
          const [name,description]=partTips[kind]
          const title=name.includes('#')?name.replace('#',id):name+(id&&!id.startsWith('@')?' · '+id:'')
          let context=scope.name
          if(['npu','plate','inlet','outlet'].includes(kind)){
            const {row,col}=boards.npu.npus[Number(id)-1]
            context+=' · 第'+row+'行第'+col+'列'
          }
          if(kind==='resistor'){
            const chipId=resistors[Number(id.slice(1))-124].chipId
            context+=' · NPU '+serial(chipId)
          }
          if(kind==='dimm')context+=' · CPU '+serial(boards.cpu.memory[Number(id)-1].cpu)
          scope.parts.set(tag,{kind,id,context,title,description,members:[]})
        }
        const part=scope.parts.get(tag)
        // A component can span many instances in one draw call (e.g. fan blades).
        let member=part.members.at(-1)
        if(member?.mesh!==node){
          member={mesh:node,indices:[]}
          part.members.push(member)
        }
        member.indices.push(i)
        records.push(part)
      }
      partsByMesh.set(node,records)
    }
    for(const child of node.children)visit(child,scope,key)
  }
  visit(root)
}

const hint=$('hover-label'),hoverPaint=new WeakMap()
let hoveredPart=null
// Only coolant lines change hue. Fittings and all other parts keep their finish.
const supplyHover=pipeGray.clone(),returnHover=pipeGray.clone()
supplyHover.color.setHex(0x1978ac)
returnHover.color.setHex(0xcf5422)
// Match CSS brightness(110%) in output sRGB, after lighting, tone mapping and fog.
// The mask belongs to this batch, never to the unit geometry shared by other blades.
const hoverGeometry=new WeakMap()
function maskedGeometry(mesh,indices){
  if(!hoverGeometry.has(mesh)){
    const source=mesh.geometry,geometry=new THREE.BufferGeometry()
    geometry.index=source.index
    geometry.attributes={...source.attributes}
    geometry.groups=source.groups
    geometry.setAttribute('partHover',new THREE.InstancedBufferAttribute(new Float32Array(mesh.count),1))
    hoverGeometry.set(mesh,geometry)
  }
  const geometry=hoverGeometry.get(mesh),mask=geometry.attributes.partHover
  mask.array.fill(0)
  for(const i of indices)mask.setX(i,1)
  mask.needsUpdate=true
  return geometry
}
function brightened(material){
  if(!hoverPaint.has(material)){
    const paint=material.clone()
    paint.customProgramCacheKey=()=>material.customProgramCacheKey()+'-part-hover'
    paint.onBeforeCompile=(shader,renderer)=>{
      material.onBeforeCompile(shader,renderer)
      shader.vertexShader=`varying float hoverGain;
        #ifdef USE_INSTANCING
          attribute float partHover;
        #endif
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          hoverGain = 1.0 + 0.10 * partHover;
        #else
          hoverGain = 1.10;
        #endif
      `)
      shader.fragmentShader='varying float hoverGain;\n'+shader.fragmentShader.replace(
        '#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb *= hoverGain;')
    }
    hoverPaint.set(material,paint)
  }
  return hoverPaint.get(material)
}
function paintPart(part,on){
  for(const member of part.members){
    const {mesh,indices}=member
    if(on){
      member.original=mesh.material
      member.geometry=mesh.geometry
      if(mesh.isInstancedMesh)mesh.geometry=maskedGeometry(mesh,indices)
      const side=mesh.userData.coolantSide
      mesh.material=side?(side<0?supplyHover:returnHover):brightened(mesh.material)
    }else{
      mesh.material=member.original
      mesh.geometry=member.geometry
    }
  }
}
function showPart(part,clickable=false){
  if(hoveredPart===part)return
  if(hoveredPart)paintPart(hoveredPart,false)
  hoveredPart=part
  hint.hidden=!part
  if(part){
    paintPart(part,true)
    const [context,title,description]=hint.children
    const info=opticalTip(part)
    context.textContent=(info?.[0]??part.context)+(clickable?' ↗':'')
    title.textContent=info?.[1]??part.title
    description.textContent=info?.[2]??part.description
  }
  requestRender()
}
function placeHint(event){
  const rect=stage.getBoundingClientRect()
  const x=event.clientX-rect.left,y=event.clientY-rect.top
  const w=hint.offsetWidth,h=hint.offsetHeight
  const left=x+w+26>rect.width?x-w-16:x+16
  const top=y+h+26>rect.height?y-h-16:y+16
  hint.style.left=Math.max(10,Math.min(left,rect.width-w-10))+'px'
  hint.style.top=Math.max(10,Math.min(top,rect.height-h-10))+'px'
}

// Viewed from the back (-Z), +X is screen left. Number each column from the bottom.
function l1Socket(p){
  const {col,row}=fabricMap.l1(p)
  return {x:(1.5-col)*.039,y:(row-8.5)*.029}
}
const portName=p=>'P'+serial(p)
const sourceName=e=>'R'+serial(e.rack)+' · L1.'+serial(e.lane)
const receiverName=e=>'U'+serial(e.cabinet)+' · S'+serial(e.device)
const linkName=e=>'L'+String(e.number).padStart(3,'0')
const panelRoles=['opticSource','opticA','opticB']
const optical=$('optical')
let route=fabricMap.pair('reference',1,1,1),pairScene,numbering
const panels=[],jumpers=[]
const vector=(x,y,z)=>new THREE.Vector3(x,y,z)
function socketPoint(panel,p){
  if(panel===0){
    const {x,y}=l1Socket(p)
    return vector(-.526-1.4*x,1.4*y,.008)
  }
  const {row,col}=fabricMap.l2(p)
  const x=.209+(col-8.5)*.043+(Math.floor((col-1)/4)-1.5)*.011
  return vector(x,(panel===1?.203:-.203)-.018+(4.5-row)*.034,.008)
}
// One number atlas for the 288 faces and all three states. No per-port text meshes.
function portMaterial(){
  if(numbering)return numbering
  const c=document.createElement('canvas'),w=96,h=64
  c.width=w*16;c.height=h*8*3
  const ctx=c.getContext('2d')
  for(let style=0;style<3;style++)for(let i=0;i<128;i++){
    ctx.save();ctx.translate(i%16*w,(style*8+Math.floor(i/16))*h)
    ctx.fillStyle=['#202020','#555555','#91e6fa'][style];ctx.fillRect(0,0,w,h)
    ctx.fillStyle=['#777777','#aaa','#225166'][style]
    for(let j=0;j<8;j++)ctx.fillRect(18+j*8,57,4,5)
    ctx.fillStyle=['#bcbcbc','#f7f7f7','#0b2832'][style]
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 32px monospace'
    ctx.fillText(serial(i+1),w/2,30,w-7)
    ctx.restore()
  }
  const map=new THREE.CanvasTexture(c)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  numbering=new THREE.MeshBasicMaterial({map,toneMapped:false})
  numbering.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float cell;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec2 cellUV=vec2(mod(cell,16.),23.-floor(cell/16.));
      vMapUv=(cellUV+uv*.94+.03)/vec2(16.,24.);
    `)
  }
  return numbering
}
function makePanel(root,panel){
  const source=panel===0, count=source?32:128
  const x=source?-.526:.209,y=source?0:panel===1?.203:-.203
  const w=source?.162:.803,h=source?.792:.363
  const g=group(root,'panel-'+panel)
  g.userData.part='optFrame:'+(panel?'L2 · '+(panel===1?'子口 1、2':'子口 3、4'):'L1')
  slab(g,0x232323,x,y,-.083,w,h,.135)
  slab(g,0x404040,x,y,-.013,w-.004,h-.004,.006)
  slab(g,0x161616,x,y,-.009,w-.012,h-.012,.004)
  for(const side of bilateral){
    const u=x+side*(w/2-.014)
    slab(g,0x232323,u,y,-.004,.012,h-.022,.006)
    for(const end of bilateral)bolt(g,u,y+end*(h/2-.021),.001)
    if(source){
      for(let i=0;i<17;i++)slab(g,0x404040,u,(i-8)*.0406,.0005,.009,.0016,.003)
    }else{
      for(let i=0;i<13;i++)slab(g,0x0b0b0b,u,y+(i-6)*.018,.0005,.008,.013,.004)
    }
  }
  const label=placard(g,'opt-header-'+panel,source?.116:.73,source?.027:.029,
    x,y+h/2-.031,.002,'front',()=>{},true)
  if(source)stamp(g,'01–16    17–32',x,-.353,.002,.113,.014,'front','#bcbcbc')
  const faceW=source?.046:.037,faceH=source?.033:.028
  const geo=new THREE.PlaneGeometry(faceW,faceH)
  const cells=new THREE.InstancedBufferAttribute(new Float32Array(count),1)
  geo.setAttribute('cell',cells)
  const faces=new THREE.InstancedMesh(geo,portMaterial(),count)
  faces.userData.parts=[]
  for(let p=1;p<=count;p++){
    const point=socketPoint(panel,p),key=panelRoles[panel]
    const port=piece(g,key,p)
    slab(port,0x404040,point.x,point.y,-.001,faceW+.004,faceH+.004,.015)
    faces.setMatrixAt(p-1,new THREE.Matrix4().makeTranslation(...point.toArray()))
    faces.userData.parts.push(key+':'+p)
  }
  g.add(faces)
  panels.push({label,cells})
}
function printHeader(panel,edge){
  const map=panels[panel].label.material.map
  const c=map.image,ctx=c.getContext('2d')
  ctx.fillStyle='#191919';ctx.fillRect(0,0,c.width,c.height)
  ctx.textBaseline='middle';ctx.fillStyle='#e9e9e9';ctx.textAlign=panel?'left':'center'
  ctx.font='bold '+Math.floor(c.height*(panel?.8:.58))+'px monospace'
  ctx.fillText(panel?receiverName(edge):sourceName(edge),panel?8:c.width/2,c.height*.54,c.width*.95)
  if(panel){
    ctx.fillStyle='#aaa';ctx.textAlign='right'
    ctx.fillText('L2    /    PIC '+edge.pic+'   ·   '+(panel===1?'1–2':'3–4'),c.width-10,c.height*.54)
  }
  map.needsUpdate=true
}
function opticalSpan(w,h){
  const fitWidth=Math.max(180,w>1030?w-532:w-40)
  const fitHeight=Math.max(175,h-(w<1031?375:322))
  return Math.max(1.255*h/fitWidth,.855*h/fitHeight)
}
function opticalAssembly(){
  if(!pairScene){
    pairScene=group(null,'optical-pair')
    pairScene.userData.assembly='光口配对'
    for(let panel=0;panel<3;panel++)makePanel(pairScene,panel)
    flushParts()
    const active=new THREE.MeshStandardMaterial({color:0x228dad,roughness:.53,emissive:0x0c3b55})
    const idle=new THREE.MeshStandardMaterial({color:0x454545,roughness:.61})
    for(let i=0;i<4;i++){
      const mesh=new THREE.Mesh(new THREE.BufferGeometry(),idle)
      mesh.userData.part='fiber:'+i
      const plugs=[0,1].map(()=>{
        const plug=new THREE.Mesh(unitRound,idle)
        plug.rotation.x=Math.PI/2
        plug.userData.part=mesh.userData.part
        pairScene.add(plug)
        return plug
      })
      pairScene.add(mesh)
      jumpers.push({mesh,active,idle,plugs})
    }
  }
  updateOptical(fabricMap.pair(route.mode,route.rack,switches.indexOf(activeSwitch)+1,route.port))
  return pairScene
}
function updateOptical(edge){
  clearHover()
  route=edge
  activeSwitch=switches[edge.lane-1]
  window.__atlas.lane=activeSwitch.code
  const groupStart=edge.port-edge.sub+1
  const group=jumpers.map((_,i)=>fabricMap.pair(edge.mode,edge.rack,edge.lane,groupStart+i))
  panels.forEach(({cells},panel)=>{
    printHeader(panel,group[panel===2?2:0])
    for(let i=0;i<cells.count;i++)cells.setX(i,i)
    for(const e of group){
      if(panel&&panel!==1+e.half)continue
      const index=(panel?e.peer:e.port)-1
      cells.setX(index,index+128*(e.port===edge.port?2:1))
    }
    cells.needsUpdate=true
  })
  for(const [i,{mesh,active,idle}] of jumpers.entries()){
    const e=group[i],selected=e.port===edge.port
    const a=socketPoint(0,e.port),b=socketPoint(1+e.half,e.peer)
    // Plugs leave the face along +Z. Keep bends in front of both panels.
    a.y-=.014;b.y-=.012
    const rise=(selected?.155:.078)+i*.014
    const start=vector(-.438,a.y+.004,.061)
    const end=vector(-.179,b.y+.004,.061)
    const path=new THREE.CurvePath()
    path.add(new THREE.CubicBezierCurve3(a,vector(a.x,a.y,.064),vector(-.459,start.y,.061),start))
    path.add(new THREE.CubicBezierCurve3(start,vector(-.282+i*.021,start.y,rise),
      vector(-.349+i*.021,end.y,rise),end))
    path.add(new THREE.CubicBezierCurve3(end,vector(-.126,end.y,.061),vector(b.x,b.y+.006,.07),b))
    for(const [j,point] of [a,b].entries()){
      const plug=jumpers[i].plugs[j]
      plug.position.copy(point);plug.position.z+=.009
      const radius=selected?.0064:.004
      plug.scale.set(radius,.018,radius)
      plug.material=selected?active:idle
    }
    mesh.geometry.dispose()
    mesh.geometry=new THREE.TubeGeometry(path,72,selected?.0042:.0023,8,false)
    mesh.material=selected?active:idle
    hitBounds.delete(mesh)
  }
  renderer.shadowMap.needsUpdate=true
  syncOpticalControls(edge,group)
  requestRender()
}
function edgeForPart(part){
  if(!part)return
  const {kind,id}=part
  const panel=panelRoles.indexOf(kind)
  if(kind==='port'){
    const lane=Number(part.context.match(/L1\.(\d+)/)?.[1])
    if(lane)return fabricMap.pair(route.mode,route.rack,lane,Number(id))
  }
  if(panel===0)return fabricMap.pair(route.mode,route.rack,route.lane,Number(id))
  if(panel>0){
    const device=fabricMap.pair(route.mode,route.rack,route.lane,route.port-route.sub+(panel===1?1:3))
    return fabricMap.source(route.mode,device.cabinet,device.device,Number(id))
  }
  if(kind==='fiber')return fabricMap.pair(route.mode,route.rack,route.lane,route.port-route.sub+1+Number(id))
}
function opticalTip(part){
  const e=edgeForPart(part)
  if(!e)return
  return [linkName(e)+' · 平面 '+e.plane+' · 800G',
    sourceName(e)+' / '+portName(e.port),
    'PIC '+e.pic+' · 子口 '+e.sub+' → '+receiverName(e)+' / '+portName(e.peer)+'（第 '+e.row+' 行，第 '+e.column+' 列）']
}
function openOptical(e){
  if(selectedView==='optical')return updateOptical(e)
  route=e;activeSwitch=switches[e.lane-1];selectView('optical')
}
function opticalLink(params){
  const match=/^R(\d{2})-L1\.0([1-4])-P(\d{2})$/.exec(params.get('link'))
  const mode=params.get('mode')||'reference'
  if(!match||!Object.hasOwn(fabricMap.modes,mode))return false
  const [,r,l,p]=match.map(Number)
  if(r<1||r>fabricMap.modes[mode].compute||p<1||p>32)return false
  route=fabricMap.pair(mode,r,l,p);activeSwitch=switches[l-1]
  return true
}
const picks=['mode','rack','lane','port'].map(k=>$('opt-'+k))
for(const [id,conf] of Object.entries(fabricMap.modes))picks[0].add(new Option(conf.name,id))
for(let i=1;i<=4;i++)picks[2].add(new Option('L1.'+serial(i),i))
for(let i=1;i<=32;i++)picks[3].add(new Option(portName(i),i))
for(const pick of picks)pick.onchange=()=>{
  const [mode,r,l,p]=picks.map(el=>el.value)
  updateOptical(fabricMap.pair(mode,Math.min(+r,fabricMap.modes[mode].compute),+l,+p))
}
$('opt-back').onclick=()=>selectView('switch-inner')
const subports=Array.from({length:4},()=>{
  const button=document.createElement('button')
  optical.querySelector('.opt-pic').append(button)
  return button
})
function syncRouteUrl(e){
  if(!/^https?:$/.test(location.protocol))return
  const url=new URL(location.href)
  if(e){
    url.searchParams.set('link','R'+serial(e.rack)+'-L1.'+serial(e.lane)+'-'+portName(e.port))
    url.searchParams.set('mode',e.mode)
  }else{
    url.searchParams.delete('link')
    url.searchParams.delete('mode')
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url)
}
function syncOpticalControls(e,group){
  syncRouteUrl(e)
  const racks=fabricMap.modes[e.mode].compute
  if(picks[1].length!==racks){
    picks[1].replaceChildren()
    for(let i=1;i<=racks;i++)picks[1].add(new Option('R'+serial(i),i))
  }
  ;[e.mode,e.rack,e.lane,e.port].forEach((v,i)=>picks[i].value=v)
  $('opt-readout').innerHTML='<strong>'+sourceName(e)+' / '+portName(e.port)+'<b> → </b>'+receiverName(e)+' / '+portName(e.peer)+'</strong>'+
    '<small>'+linkName(e)+'　800G　平面 '+e.plane+'　PIC '+e.pic+' · 子口 '+e.sub+'　对端 '+e.row+' 行 '+e.column+' 列</small>'
  group.forEach((item,i)=>{
    const b=subports[i]
    b.textContent=portName(item.port)
    b.setAttribute('aria-pressed',String(item.port===e.port))
    b.title='子口 '+item.sub+' → '+receiverName(item)+' / '+portName(item.peer)
    b.onclick=()=>updateOptical(item)
  })
}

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
