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

const geometry={"height":2.25,"width":0.6,"depth":1.4,"slotPitch":0.048,"slots":[{"id":"C01","kind":"CPU","index":1,"ou":31,"y":1.543},{"id":"C02","kind":"CPU","index":2,"ou":30,"y":1.495},{"id":"C03","kind":"CPU","index":3,"ou":29,"y":1.447},{"id":"C04","kind":"CPU","index":4,"ou":28,"y":1.399},{"id":"N01","kind":"NPU","index":5,"ou":26,"y":1.303},{"id":"N02","kind":"NPU","index":6,"ou":25,"y":1.255},{"id":"N03","kind":"NPU","index":7,"ou":24,"y":1.207},{"id":"N04","kind":"NPU","index":8,"ou":23,"y":1.159},{"id":"N05","kind":"NPU","index":9,"ou":21,"y":1.063},{"id":"N06","kind":"NPU","index":10,"ou":20,"y":1.015},{"id":"N07","kind":"NPU","index":11,"ou":19,"y":0.967},{"id":"N08","kind":"NPU","index":12,"ou":18,"y":0.919},{"id":"C05","kind":"CPU","index":13,"ou":17,"y":0.871},{"id":"C06","kind":"CPU","index":14,"ou":16,"y":0.823},{"id":"C07","kind":"CPU","index":15,"ou":15,"y":0.775},{"id":"C08","kind":"CPU","index":16,"ou":14,"y":0.727}],"lanes":[{"id":"L1.01","x":-0.15000000000000002},{"id":"L1.02","x":-0.05},{"id":"L1.03","x":0.05},{"id":"L1.04","x":0.15000000000000002}],"ioSlots":[{"id":"IO01","kind":"IO","ou":27,"y":1.351},{"id":"IO02","kind":"IO","ou":13,"y":0.679}],"front":[{"id":"C01","kind":"CPU","index":1,"ou":31,"y":1.543},{"id":"C02","kind":"CPU","index":2,"ou":30,"y":1.495},{"id":"C03","kind":"CPU","index":3,"ou":29,"y":1.447},{"id":"C04","kind":"CPU","index":4,"ou":28,"y":1.399},{"id":"IO01","kind":"IO","ou":27,"y":1.351},{"id":"N01","kind":"NPU","index":5,"ou":26,"y":1.303},{"id":"N02","kind":"NPU","index":6,"ou":25,"y":1.255},{"id":"N03","kind":"NPU","index":7,"ou":24,"y":1.207},{"id":"N04","kind":"NPU","index":8,"ou":23,"y":1.159},{"id":"N05","kind":"NPU","index":9,"ou":21,"y":1.063},{"id":"N06","kind":"NPU","index":10,"ou":20,"y":1.015},{"id":"N07","kind":"NPU","index":11,"ou":19,"y":0.967},{"id":"N08","kind":"NPU","index":12,"ou":18,"y":0.919},{"id":"C05","kind":"CPU","index":13,"ou":17,"y":0.871},{"id":"C06","kind":"CPU","index":14,"ou":16,"y":0.823},{"id":"C07","kind":"CPU","index":15,"ou":15,"y":0.775},{"id":"C08","kind":"CPU","index":16,"ou":14,"y":0.727},{"id":"IO02","kind":"IO","ou":13,"y":0.679}],"joinZ":-0.13,"bladeWidth":0.53,"bladeHeight":0.0465,"bladeScale":0.5166666666666667,"shelves":[2.143,2.047,1.951],"l1":{"height":1.018,"width":0.0793,"depth":0.37},"ouCenters":[0.103,0.151,0.199,0.247,0.295,0.343,0.391,0.439,0.487,0.535,0.583,0.631,0.679,0.727,0.775,0.823,0.871,0.919,0.967,1.015,1.063,1.111,1.159,1.207,1.255,1.303,1.351,1.399,1.447,1.495,1.543,1.591,1.639,1.687,1.735,1.783,1.831,1.879,1.927,1.975,2.023,2.071,2.119,2.167],"switchY":1.111,"npuCount":8,"cpuCount":2,"dimms":24,"ports":32,"travel":{"compute":0.69,"network":-0.38,"power":0.3,"patch":0.47},"boards":{"tray":{"width":0.445,"depth":0.733,"z":0.25,"top":-0.031},"links":[{"id":"L1.01","x":-0.15000000000000002,"z":-0.10500000000000001},{"id":"L1.02","x":-0.05,"z":-0.10500000000000001},{"id":"L1.03","x":0.05,"z":-0.10500000000000001},{"id":"L1.04","x":0.15000000000000002,"z":-0.10500000000000001}],"npu":{"rows":[0.07767757009345788,0.36132242990654206],"npus":[{"id":1,"row":1,"col":1,"x":-0.15000000000000005,"z":0.07767757009345788},{"id":2,"row":1,"col":2,"x":-0.05000000000000001,"z":0.07767757009345788},{"id":3,"row":1,"col":3,"x":0.05000000000000001,"z":0.07767757009345788},{"id":4,"row":1,"col":4,"x":0.15000000000000005,"z":0.07767757009345788},{"id":5,"row":2,"col":1,"x":-0.15000000000000005,"z":0.36132242990654206},{"id":6,"row":2,"col":2,"x":-0.05000000000000001,"z":0.36132242990654206},{"id":7,"row":2,"col":3,"x":0.05000000000000001,"z":0.36132242990654206},{"id":8,"row":2,"col":4,"x":0.15000000000000005,"z":0.36132242990654206}],"edgeCaps":[{"id":1,"x":-0.211,"z":-0.042},{"id":2,"x":-0.211,"z":0.01},{"id":3,"x":-0.211,"z":0.061},{"id":4,"x":-0.211,"z":0.112},{"id":5,"x":-0.211,"z":0.163},{"id":6,"x":-0.211,"z":0.27},{"id":7,"x":-0.211,"z":0.321},{"id":8,"x":-0.211,"z":0.372},{"id":9,"x":-0.211,"z":0.423},{"id":10,"x":-0.211,"z":0.474},{"id":11,"x":-0.211,"z":0.526},{"id":12,"x":0.211,"z":-0.042},{"id":13,"x":0.211,"z":0.01},{"id":14,"x":0.211,"z":0.061},{"id":15,"x":0.211,"z":0.112},{"id":16,"x":0.211,"z":0.163},{"id":17,"x":0.211,"z":0.27},{"id":18,"x":0.211,"z":0.321},{"id":19,"x":0.211,"z":0.372},{"id":20,"x":0.211,"z":0.423},{"id":21,"x":0.211,"z":0.474},{"id":22,"x":0.211,"z":0.526}],"resistors":[{"ref":"R124","chipId":1,"side":-1,"index":-4,"x":-0.18840000000000004,"z":0.01897757009345788},{"ref":"R125","chipId":1,"side":-1,"index":-3,"x":-0.17880000000000004,"z":0.01897757009345788},{"ref":"R126","chipId":1,"side":-1,"index":-2,"x":-0.16920000000000004,"z":0.01897757009345788},{"ref":"R127","chipId":1,"side":-1,"index":-1,"x":-0.15960000000000005,"z":0.01897757009345788},{"ref":"R128","chipId":1,"side":-1,"index":0,"x":-0.15000000000000005,"z":0.01897757009345788},{"ref":"R129","chipId":1,"side":-1,"index":1,"x":-0.14040000000000005,"z":0.01897757009345788},{"ref":"R130","chipId":1,"side":-1,"index":2,"x":-0.13080000000000006,"z":0.01897757009345788},{"ref":"R131","chipId":1,"side":-1,"index":3,"x":-0.12120000000000006,"z":0.01897757009345788},{"ref":"R132","chipId":1,"side":-1,"index":4,"x":-0.11160000000000006,"z":0.01897757009345788},{"ref":"R133","chipId":1,"side":1,"index":-4,"x":-0.18840000000000004,"z":0.13637757009345788},{"ref":"R134","chipId":1,"side":1,"index":-3,"x":-0.17880000000000004,"z":0.13637757009345788},{"ref":"R135","chipId":1,"side":1,"index":-2,"x":-0.16920000000000004,"z":0.13637757009345788},{"ref":"R136","chipId":1,"side":1,"index":-1,"x":-0.15960000000000005,"z":0.13637757009345788},{"ref":"R137","chipId":1,"side":1,"index":0,"x":-0.15000000000000005,"z":0.13637757009345788},{"ref":"R138","chipId":1,"side":1,"index":1,"x":-0.14040000000000005,"z":0.13637757009345788},{"ref":"R139","chipId":1,"side":1,"index":2,"x":-0.13080000000000006,"z":0.13637757009345788},{"ref":"R140","chipId":1,"side":1,"index":3,"x":-0.12120000000000006,"z":0.13637757009345788},{"ref":"R141","chipId":1,"side":1,"index":4,"x":-0.11160000000000006,"z":0.13637757009345788},{"ref":"R142","chipId":2,"side":-1,"index":-4,"x":-0.0884,"z":0.01897757009345788},{"ref":"R143","chipId":2,"side":-1,"index":-3,"x":-0.07880000000000001,"z":0.01897757009345788},{"ref":"R144","chipId":2,"side":-1,"index":-2,"x":-0.06920000000000001,"z":0.01897757009345788},{"ref":"R145","chipId":2,"side":-1,"index":-1,"x":-0.05960000000000001,"z":0.01897757009345788},{"ref":"R146","chipId":2,"side":-1,"index":0,"x":-0.05000000000000001,"z":0.01897757009345788},{"ref":"R147","chipId":2,"side":-1,"index":1,"x":-0.04040000000000001,"z":0.01897757009345788},{"ref":"R148","chipId":2,"side":-1,"index":2,"x":-0.03080000000000001,"z":0.01897757009345788},{"ref":"R149","chipId":2,"side":-1,"index":3,"x":-0.02120000000000001,"z":0.01897757009345788},{"ref":"R150","chipId":2,"side":-1,"index":4,"x":-0.011600000000000013,"z":0.01897757009345788},{"ref":"R151","chipId":2,"side":1,"index":-4,"x":-0.0884,"z":0.13637757009345788},{"ref":"R152","chipId":2,"side":1,"index":-3,"x":-0.07880000000000001,"z":0.13637757009345788},{"ref":"R153","chipId":2,"side":1,"index":-2,"x":-0.06920000000000001,"z":0.13637757009345788},{"ref":"R154","chipId":2,"side":1,"index":-1,"x":-0.05960000000000001,"z":0.13637757009345788},{"ref":"R155","chipId":2,"side":1,"index":0,"x":-0.05000000000000001,"z":0.13637757009345788},{"ref":"R156","chipId":2,"side":1,"index":1,"x":-0.04040000000000001,"z":0.13637757009345788},{"ref":"R157","chipId":2,"side":1,"index":2,"x":-0.03080000000000001,"z":0.13637757009345788},{"ref":"R158","chipId":2,"side":1,"index":3,"x":-0.02120000000000001,"z":0.13637757009345788},{"ref":"R159","chipId":2,"side":1,"index":4,"x":-0.011600000000000013,"z":0.13637757009345788},{"ref":"R160","chipId":3,"side":-1,"index":-4,"x":0.011600000000000013,"z":0.01897757009345788},{"ref":"R161","chipId":3,"side":-1,"index":-3,"x":0.02120000000000001,"z":0.01897757009345788},{"ref":"R162","chipId":3,"side":-1,"index":-2,"x":0.03080000000000001,"z":0.01897757009345788},{"ref":"R163","chipId":3,"side":-1,"index":-1,"x":0.04040000000000001,"z":0.01897757009345788},{"ref":"R164","chipId":3,"side":-1,"index":0,"x":0.05000000000000001,"z":0.01897757009345788},{"ref":"R165","chipId":3,"side":-1,"index":1,"x":0.05960000000000001,"z":0.01897757009345788},{"ref":"R166","chipId":3,"side":-1,"index":2,"x":0.06920000000000001,"z":0.01897757009345788},{"ref":"R167","chipId":3,"side":-1,"index":3,"x":0.07880000000000001,"z":0.01897757009345788},{"ref":"R168","chipId":3,"side":-1,"index":4,"x":0.0884,"z":0.01897757009345788},{"ref":"R169","chipId":3,"side":1,"index":-4,"x":0.011600000000000013,"z":0.13637757009345788},{"ref":"R170","chipId":3,"side":1,"index":-3,"x":0.02120000000000001,"z":0.13637757009345788},{"ref":"R171","chipId":3,"side":1,"index":-2,"x":0.03080000000000001,"z":0.13637757009345788},{"ref":"R172","chipId":3,"side":1,"index":-1,"x":0.04040000000000001,"z":0.13637757009345788},{"ref":"R173","chipId":3,"side":1,"index":0,"x":0.05000000000000001,"z":0.13637757009345788},{"ref":"R174","chipId":3,"side":1,"index":1,"x":0.05960000000000001,"z":0.13637757009345788},{"ref":"R175","chipId":3,"side":1,"index":2,"x":0.06920000000000001,"z":0.13637757009345788},{"ref":"R176","chipId":3,"side":1,"index":3,"x":0.07880000000000001,"z":0.13637757009345788},{"ref":"R177","chipId":3,"side":1,"index":4,"x":0.0884,"z":0.13637757009345788},{"ref":"R178","chipId":4,"side":-1,"index":-4,"x":0.11160000000000006,"z":0.01897757009345788},{"ref":"R179","chipId":4,"side":-1,"index":-3,"x":0.12120000000000006,"z":0.01897757009345788},{"ref":"R180","chipId":4,"side":-1,"index":-2,"x":0.13080000000000006,"z":0.01897757009345788},{"ref":"R181","chipId":4,"side":-1,"index":-1,"x":0.14040000000000005,"z":0.01897757009345788},{"ref":"R182","chipId":4,"side":-1,"index":0,"x":0.15000000000000005,"z":0.01897757009345788},{"ref":"R183","chipId":4,"side":-1,"index":1,"x":0.15960000000000005,"z":0.01897757009345788},{"ref":"R184","chipId":4,"side":-1,"index":2,"x":0.16920000000000004,"z":0.01897757009345788},{"ref":"R185","chipId":4,"side":-1,"index":3,"x":0.17880000000000004,"z":0.01897757009345788},{"ref":"R186","chipId":4,"side":-1,"index":4,"x":0.18840000000000004,"z":0.01897757009345788},{"ref":"R187","chipId":4,"side":1,"index":-4,"x":0.11160000000000006,"z":0.13637757009345788},{"ref":"R188","chipId":4,"side":1,"index":-3,"x":0.12120000000000006,"z":0.13637757009345788},{"ref":"R189","chipId":4,"side":1,"index":-2,"x":0.13080000000000006,"z":0.13637757009345788},{"ref":"R190","chipId":4,"side":1,"index":-1,"x":0.14040000000000005,"z":0.13637757009345788},{"ref":"R191","chipId":4,"side":1,"index":0,"x":0.15000000000000005,"z":0.13637757009345788},{"ref":"R192","chipId":4,"side":1,"index":1,"x":0.15960000000000005,"z":0.13637757009345788},{"ref":"R193","chipId":4,"side":1,"index":2,"x":0.16920000000000004,"z":0.13637757009345788},{"ref":"R194","chipId":4,"side":1,"index":3,"x":0.17880000000000004,"z":0.13637757009345788},{"ref":"R195","chipId":4,"side":1,"index":4,"x":0.18840000000000004,"z":0.13637757009345788},{"ref":"R196","chipId":5,"side":-1,"index":-4,"x":-0.18840000000000004,"z":0.3026224299065421},{"ref":"R197","chipId":5,"side":-1,"index":-3,"x":-0.17880000000000004,"z":0.3026224299065421},{"ref":"R198","chipId":5,"side":-1,"index":-2,"x":-0.16920000000000004,"z":0.3026224299065421},{"ref":"R199","chipId":5,"side":-1,"index":-1,"x":-0.15960000000000005,"z":0.3026224299065421},{"ref":"R200","chipId":5,"side":-1,"index":0,"x":-0.15000000000000005,"z":0.3026224299065421},{"ref":"R201","chipId":5,"side":-1,"index":1,"x":-0.14040000000000005,"z":0.3026224299065421},{"ref":"R202","chipId":5,"side":-1,"index":2,"x":-0.13080000000000006,"z":0.3026224299065421},{"ref":"R203","chipId":5,"side":-1,"index":3,"x":-0.12120000000000006,"z":0.3026224299065421},{"ref":"R204","chipId":5,"side":-1,"index":4,"x":-0.11160000000000006,"z":0.3026224299065421},{"ref":"R205","chipId":5,"side":1,"index":-4,"x":-0.18840000000000004,"z":0.42002242990654204},{"ref":"R206","chipId":5,"side":1,"index":-3,"x":-0.17880000000000004,"z":0.42002242990654204},{"ref":"R207","chipId":5,"side":1,"index":-2,"x":-0.16920000000000004,"z":0.42002242990654204},{"ref":"R208","chipId":5,"side":1,"index":-1,"x":-0.15960000000000005,"z":0.42002242990654204},{"ref":"R209","chipId":5,"side":1,"index":0,"x":-0.15000000000000005,"z":0.42002242990654204},{"ref":"R210","chipId":5,"side":1,"index":1,"x":-0.14040000000000005,"z":0.42002242990654204},{"ref":"R211","chipId":5,"side":1,"index":2,"x":-0.13080000000000006,"z":0.42002242990654204},{"ref":"R212","chipId":5,"side":1,"index":3,"x":-0.12120000000000006,"z":0.42002242990654204},{"ref":"R213","chipId":5,"side":1,"index":4,"x":-0.11160000000000006,"z":0.42002242990654204},{"ref":"R214","chipId":6,"side":-1,"index":-4,"x":-0.0884,"z":0.3026224299065421},{"ref":"R215","chipId":6,"side":-1,"index":-3,"x":-0.07880000000000001,"z":0.3026224299065421},{"ref":"R216","chipId":6,"side":-1,"index":-2,"x":-0.06920000000000001,"z":0.3026224299065421},{"ref":"R217","chipId":6,"side":-1,"index":-1,"x":-0.05960000000000001,"z":0.3026224299065421},{"ref":"R218","chipId":6,"side":-1,"index":0,"x":-0.05000000000000001,"z":0.3026224299065421},{"ref":"R219","chipId":6,"side":-1,"index":1,"x":-0.04040000000000001,"z":0.3026224299065421},{"ref":"R220","chipId":6,"side":-1,"index":2,"x":-0.03080000000000001,"z":0.3026224299065421},{"ref":"R221","chipId":6,"side":-1,"index":3,"x":-0.02120000000000001,"z":0.3026224299065421},{"ref":"R222","chipId":6,"side":-1,"index":4,"x":-0.011600000000000013,"z":0.3026224299065421},{"ref":"R223","chipId":6,"side":1,"index":-4,"x":-0.0884,"z":0.42002242990654204},{"ref":"R224","chipId":6,"side":1,"index":-3,"x":-0.07880000000000001,"z":0.42002242990654204},{"ref":"R225","chipId":6,"side":1,"index":-2,"x":-0.06920000000000001,"z":0.42002242990654204},{"ref":"R226","chipId":6,"side":1,"index":-1,"x":-0.05960000000000001,"z":0.42002242990654204},{"ref":"R227","chipId":6,"side":1,"index":0,"x":-0.05000000000000001,"z":0.42002242990654204},{"ref":"R228","chipId":6,"side":1,"index":1,"x":-0.04040000000000001,"z":0.42002242990654204},{"ref":"R229","chipId":6,"side":1,"index":2,"x":-0.03080000000000001,"z":0.42002242990654204},{"ref":"R230","chipId":6,"side":1,"index":3,"x":-0.02120000000000001,"z":0.42002242990654204},{"ref":"R231","chipId":6,"side":1,"index":4,"x":-0.011600000000000013,"z":0.42002242990654204},{"ref":"R232","chipId":7,"side":-1,"index":-4,"x":0.011600000000000013,"z":0.3026224299065421},{"ref":"R233","chipId":7,"side":-1,"index":-3,"x":0.02120000000000001,"z":0.3026224299065421},{"ref":"R234","chipId":7,"side":-1,"index":-2,"x":0.03080000000000001,"z":0.3026224299065421},{"ref":"R235","chipId":7,"side":-1,"index":-1,"x":0.04040000000000001,"z":0.3026224299065421},{"ref":"R236","chipId":7,"side":-1,"index":0,"x":0.05000000000000001,"z":0.3026224299065421},{"ref":"R237","chipId":7,"side":-1,"index":1,"x":0.05960000000000001,"z":0.3026224299065421},{"ref":"R238","chipId":7,"side":-1,"index":2,"x":0.06920000000000001,"z":0.3026224299065421},{"ref":"R239","chipId":7,"side":-1,"index":3,"x":0.07880000000000001,"z":0.3026224299065421},{"ref":"R240","chipId":7,"side":-1,"index":4,"x":0.0884,"z":0.3026224299065421},{"ref":"R241","chipId":7,"side":1,"index":-4,"x":0.011600000000000013,"z":0.42002242990654204},{"ref":"R242","chipId":7,"side":1,"index":-3,"x":0.02120000000000001,"z":0.42002242990654204},{"ref":"R243","chipId":7,"side":1,"index":-2,"x":0.03080000000000001,"z":0.42002242990654204},{"ref":"R244","chipId":7,"side":1,"index":-1,"x":0.04040000000000001,"z":0.42002242990654204},{"ref":"R245","chipId":7,"side":1,"index":0,"x":0.05000000000000001,"z":0.42002242990654204},{"ref":"R246","chipId":7,"side":1,"index":1,"x":0.05960000000000001,"z":0.42002242990654204},{"ref":"R247","chipId":7,"side":1,"index":2,"x":0.06920000000000001,"z":0.42002242990654204},{"ref":"R248","chipId":7,"side":1,"index":3,"x":0.07880000000000001,"z":0.42002242990654204},{"ref":"R249","chipId":7,"side":1,"index":4,"x":0.0884,"z":0.42002242990654204},{"ref":"R250","chipId":8,"side":-1,"index":-4,"x":0.11160000000000006,"z":0.3026224299065421},{"ref":"R251","chipId":8,"side":-1,"index":-3,"x":0.12120000000000006,"z":0.3026224299065421},{"ref":"R252","chipId":8,"side":-1,"index":-2,"x":0.13080000000000006,"z":0.3026224299065421},{"ref":"R253","chipId":8,"side":-1,"index":-1,"x":0.14040000000000005,"z":0.3026224299065421},{"ref":"R254","chipId":8,"side":-1,"index":0,"x":0.15000000000000005,"z":0.3026224299065421},{"ref":"R255","chipId":8,"side":-1,"index":1,"x":0.15960000000000005,"z":0.3026224299065421},{"ref":"R256","chipId":8,"side":-1,"index":2,"x":0.16920000000000004,"z":0.3026224299065421},{"ref":"R257","chipId":8,"side":-1,"index":3,"x":0.17880000000000004,"z":0.3026224299065421},{"ref":"R258","chipId":8,"side":-1,"index":4,"x":0.18840000000000004,"z":0.3026224299065421},{"ref":"R259","chipId":8,"side":1,"index":-4,"x":0.11160000000000006,"z":0.42002242990654204},{"ref":"R260","chipId":8,"side":1,"index":-3,"x":0.12120000000000006,"z":0.42002242990654204},{"ref":"R261","chipId":8,"side":1,"index":-2,"x":0.13080000000000006,"z":0.42002242990654204},{"ref":"R262","chipId":8,"side":1,"index":-1,"x":0.14040000000000005,"z":0.42002242990654204},{"ref":"R263","chipId":8,"side":1,"index":0,"x":0.15000000000000005,"z":0.42002242990654204},{"ref":"R264","chipId":8,"side":1,"index":1,"x":0.15960000000000005,"z":0.42002242990654204},{"ref":"R265","chipId":8,"side":1,"index":2,"x":0.16920000000000004,"z":0.42002242990654204},{"ref":"R266","chipId":8,"side":1,"index":3,"x":0.17880000000000004,"z":0.42002242990654204},{"ref":"R267","chipId":8,"side":1,"index":4,"x":0.18840000000000004,"z":0.42002242990654204}],"braces":[0.197,0.242],"headerOffset":0.094,"sinks":[{"x":-0.15000000000000005,"z":0.566},{"x":-0.05000000000000001,"z":0.566},{"x":0.05000000000000001,"z":0.566},{"x":0.15000000000000005,"z":0.566}]},"cpu":{"cpus":[{"id":1,"x":-0.1035,"z":0.18},{"id":2,"x":0.1035,"z":0.18}],"memory":[{"id":1,"cpu":1,"side":-1,"x":-0.1605,"z":0.181},{"id":2,"cpu":1,"side":-1,"x":-0.16849999999999998,"z":0.181},{"id":3,"cpu":1,"side":-1,"x":-0.1765,"z":0.181},{"id":4,"cpu":1,"side":-1,"x":-0.1845,"z":0.181},{"id":5,"cpu":1,"side":-1,"x":-0.1925,"z":0.181},{"id":6,"cpu":1,"side":-1,"x":-0.2005,"z":0.181},{"id":7,"cpu":1,"side":1,"x":-0.04649999999999999,"z":0.181},{"id":8,"cpu":1,"side":1,"x":-0.03849999999999999,"z":0.181},{"id":9,"cpu":1,"side":1,"x":-0.030499999999999985,"z":0.181},{"id":10,"cpu":1,"side":1,"x":-0.022499999999999992,"z":0.181},{"id":11,"cpu":1,"side":1,"x":-0.014499999999999999,"z":0.181},{"id":12,"cpu":1,"side":1,"x":-0.006499999999999992,"z":0.181},{"id":13,"cpu":2,"side":-1,"x":0.04649999999999999,"z":0.181},{"id":14,"cpu":2,"side":-1,"x":0.03849999999999999,"z":0.181},{"id":15,"cpu":2,"side":-1,"x":0.030499999999999985,"z":0.181},{"id":16,"cpu":2,"side":-1,"x":0.022499999999999992,"z":0.181},{"id":17,"cpu":2,"side":-1,"x":0.014499999999999999,"z":0.181},{"id":18,"cpu":2,"side":-1,"x":0.006499999999999992,"z":0.181},{"id":19,"cpu":2,"side":1,"x":0.1605,"z":0.181},{"id":20,"cpu":2,"side":1,"x":0.16849999999999998,"z":0.181},{"id":21,"cpu":2,"side":1,"x":0.1765,"z":0.181},{"id":22,"cpu":2,"side":1,"x":0.1845,"z":0.181},{"id":23,"cpu":2,"side":1,"x":0.1925,"z":0.181},{"id":24,"cpu":2,"side":1,"x":0.2005,"z":0.181}],"fans":[{"id":1,"x":-0.17250000000000001,"z":0.363},{"id":2,"x":-0.10350000000000001,"z":0.363},{"id":3,"x":-0.0345,"z":0.363},{"id":4,"x":0.0345,"z":0.363},{"id":5,"x":0.10350000000000001,"z":0.363},{"id":6,"x":0.17250000000000001,"z":0.363}],"drives":[{"id":1,"x":-0.078,"z":0.547},{"id":2,"x":-0.017,"z":0.547},{"id":3,"x":0.044,"z":0.547},{"id":4,"x":0.105,"z":0.547}]},"fabric":{"modules":[{"id":"N01","y":0.19199999999999995,"z":-0.316},{"id":"N02","y":0.1439999999999999,"z":-0.316},{"id":"N03","y":0.09600000000000009,"z":-0.316},{"id":"N04","y":0.04800000000000004,"z":-0.316},{"id":"N05","y":-0.04800000000000004,"z":-0.316},{"id":"N06","y":-0.09600000000000009,"z":-0.316},{"id":"N07","y":-0.14400000000000002,"z":-0.316},{"id":"N08","y":-0.19199999999999995,"z":-0.316}],"contacts":[{"id":"C01","y":0.43199999999999994},{"id":"C02","y":0.3840000000000001},{"id":"C03","y":0.3360000000000001},{"id":"C04","y":0.28800000000000003},{"id":"IO01","y":0.24},{"id":"N01","y":0.19199999999999995},{"id":"N02","y":0.1439999999999999},{"id":"N03","y":0.09600000000000009},{"id":"N04","y":0.04800000000000004},{"id":"N05","y":-0.04800000000000004},{"id":"N06","y":-0.09600000000000009},{"id":"N07","y":-0.14400000000000002},{"id":"N08","y":-0.19199999999999995},{"id":"C05","y":-0.24},{"id":"C06","y":-0.28800000000000003},{"id":"C07","y":-0.33599999999999997},{"id":"C08","y":-0.384},{"id":"IO02","y":-0.43199999999999994}],"width":0.302,"depth":1,"z":-0.32,"top":-0.023}}}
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
function servicePorts(g,x){
  const mg=piece(g,'service')
  slab(mg,'edge',x,0,.655,.022,.029,.01)
  slab(mg,'black',x,0,.661,.018,.022,.003)
  for(let i=-3;i<=3;i++)slab(mg,brass,x+i*.002,-.008,.663,.0008,.006,.001)
  for(const s of bilateral){
    pin(mg,'pale',x+.019,s*.011,.656,.005,.011,'z')
    pin(mg,'black',x+.019,s*.011,.662,.003,.003,'z')
  }
}
function fascia(g,slot){
  g.userData.part='face'
  const n=slot.kind==='NPU'
  slab(g,'dark',0,0,.638,geometry.bladeWidth,.09,.022)
  slab(g,'iron',0,0,.65,.47,.083,.004)
  for(const s of bilateral){
    slab(g,'black',s*.221,0,.654,.032,.079,.005)
    grip(g,s*.221,0,.655,1,n?'red':'edge')
    slab(g,n?'red':'steel',s*.221,-.029,.663,.024,.012,.017)
    slab(g,'steel',s*.251,0,.65,.022,.074,.006)
    bolt(g,s*.251,0,.654)
  }
  servicePorts(g,.158)
  if(n){
    grille(g,.005,0,.6523,.264,.063,'front',.005)
    for(let i=0;i<5;i++)slab(g,'steel',-.083+i*.044,0,.654,.002,.063,.003)
    slab(g,'red',-.167,-.03,.653,.059,.003,.002)
  }else{
    for(const {id,x} of boards.cpu.drives){
      const bay=piece(g,'bay',serial(id))
      slab(bay,'black',x,0,.654,.058,.068,.005)
      grille(bay,x,.008,.657,.049,.033,'front',.005)
      slab(bay,'edge',x,-.017,.658,.05,.009,.005)
      slab(bay,'rail',x-.022,.002,.659,.005,.053,.005)
      slab(g,'led',x+.016,-.017,.661,.009,.004,.001)
    }
    for(const s of bilateral)for(const v of bilateral){
      const riser=piece(g,'riser',(s<0?'A':'B')+(v>0?'1':'2'))
      slab(riser,'steel',s*.127+.013,v*.018,.654,.009,.028,.004)
      slab(riser,'black',s*.127+.013,v*.018,.657,.006,.021,.003)
    }
  }
  stamp(g,slot.id+' '+slot.kind,-.166,.005,.6534,.064,.026)
  for(let k=0;k<3;k++)pin(g,'led',.194,.019-.019*k,.654,.0032,.004,'z')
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
  if(kind==='IO')slab(piece(tray,'board','I/O'),'trayBoard',0,-.034,.25,.445,.006,.733)
  else mountBoard(tray,kind)
  for(const x of [-.211,.211])for(const z of [-.07,.22,.58])bolt(tray,x,-.03,z,'y')
}
// Internal parts share one 90-unit vertical design space, converted to the
// 46.5 mm envelope once, including connector centres and picking matrices.
function blade(slot){
  const g=group(null,slot.id)
  g.scale.y=geometry.bladeScale
  if(slot.kind==='IO')ioBlade(g,slot)
  else fascia(group(g,'face'),slot)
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
  else if(slot.kind==='CPU')cpuTray(g)
  flushParts()
  return g
}

// 950DT layout in reference scene units. The scale is for the inspection
// camera, not a conversion from measured package dimensions.
function packageMap(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  return map
}

// Print directly into the surface albedo. The marks share the part's
// reflections, hover mask and motion, with no extra pickable planes.
function packageMark(ctx,text,x,y,size,ink,vertical=false){
  ctx.save()
  ctx.translate(x,y)
  if(vertical)ctx.rotate(-Math.PI/2)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 '+size+'px system-ui, sans-serif'
  ctx.fillStyle=ink
  ctx.fillText(text,0,0)
  ctx.restore()
}
function dieMap(io,id){
  const cols=io?6:12,rows=io?14:20
  return packageMap(cols*64,rows*64,ctx=>{
    ctx.fillStyle='#777777'
    ctx.fillRect(0,0,cols*64,rows*64)
    // Reticle pattern, unrelated to the number of active compute cores.
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=i*64,y=j*64
      ctx.fillStyle='#acacac'
      ctx.fillRect(x+3,y+3,58,58)
      ctx.fillStyle='rgba(40,40,40,.19)'
      ctx.fillRect(x+7,y+6,13,52)
      for(let k=0;k<9;k++)ctx.fillRect(x+23,y+7+k*6,34,2)
      ctx.fillStyle='rgba(255,255,255,.42)'
      for(let k=0;k<4;k++)ctx.fillRect(x+8,y+8+k*13,10,9)
      ctx.fillRect(x+4,y+58,56,2)
      ctx.fillRect(x+60,y+4,2,54)
    }
    // Dark lettering on the unbroken reticle. Keep the gaps lighter than the type.
    packageMark(ctx,(io?'I/O DIE ':'AI DIE ')+id,cols*32,rows*32,io?84:105,'#151515',io)
  })
}

function packageOutline(inset){
  const r=5-inset
  return new THREE.Shape([[-r,r],[r,r],[r,-r],[-r+.38,-r],[-r,-r+.38]].map(([x,y])=>new THREE.Vector2(x,y)))
}
function makeNPUPackage(){
  const g=new THREE.Group()
  g.name='950dt-package'
  g.scale.setScalar(.011)
  g.userData.assembly='950DT 封装'
  const [frameLayer,dice,ioDice,memories,interposer,board,balls]=packageLayers.map(layer=>{
    layer.node=group(g,layer.name)
    return layer.node
  })
  const carrier=piece(board,'substrate'),bridge=piece(interposer,'interposer')
  const frame=packageOutline(.052)
  const opening=[[2.37,4.68],[-2.37,4.68],[-4.344,2.695],[-4.344,-2.695],
    [-2.37,-4.68],[2.37,-4.68],[4.344,-2.695],[4.344,2.695]]
  frame.holes.push(new THREE.Path(opening.map(([x,y])=>new THREE.Vector2(x,y))))
  const rimShape=new THREE.ExtrudeGeometry(frame,{depth:.616,bevelThickness:.052,bevelSize:.052,bevelSegments:3})
  rimShape.rotateX(-Math.PI/2)
  const {position,normal,uv}=rimShape.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(Math.abs(normal.getY(i))>.5)uv.setXY(i,.5+x/10,.5-z/10)
    else uv.setXY(i,.5+(x*normal.getZ(i)-z*normal.getX(i))/15,y/10)
  }
  const rim=new THREE.Mesh(rimShape,brushedMetal(0x5a5a5a,.41,.43))
  rim.position.y=.132
  rim.userData.part='frame950'
  frameLayer.add(rim)
  const base=new THREE.ExtrudeGeometry(packageOutline(.021),{depth:1,bevelEnabled:false})
  base.rotateX(-Math.PI/2)
  solid(carrier,base,0x282828,0,-.52,0,1,.36,1)
  solid(carrier,base,0x343434,0,-.16,0,1,.055,1)
  const shoulder=packageOutline(.021)
  shoulder.holes.push(new THREE.Path([[-4.68,-4.81],[4.68,-4.81],[4.68,4.81],[-4.68,4.81]].map(([x,y])=>new THREE.Vector2(x,y))))
  const seat=new THREE.ExtrudeGeometry(shoulder,{depth:.185,bevelEnabled:false})
  seat.rotateX(-Math.PI/2)
  solid(carrier,seat,0x2b2b2b,0,-.105,0,1,1,1)
  slab(bridge,0x202020,0,-.013,0,9.36,.184,9.62)
  const tracks=packageMap(1024,1024,(ctx,w,h)=>{
    ctx.fillStyle='#202020';ctx.fillRect(0,0,w,h)
    ctx.strokeStyle='#443733';ctx.lineWidth=.9
    for(const u of bilateral)for(const v of bilateral){
      ctx.save();ctx.translate(512,512);ctx.scale(u,v)
      for(let i=0;i<86;i++){
        const z=6+i*5.65,x=230+i*1.2
        ctx.beginPath();ctx.moveTo(506,z);ctx.lineTo(x+67,z)
        ctx.lineTo(x,z*.76);ctx.lineTo(24,z*.76);ctx.stroke()
      }
      ctx.restore()
    }
  })
  const traces=new THREE.Mesh(new THREE.PlaneGeometry(9.35,9.61),
    new THREE.MeshStandardMaterial({map:tracks,metalness:.26,roughness:.62,envMap:scene.environment,envMapIntensity:.09}))
  traces.rotation.x=-Math.PI/2;traces.position.y=.08;traces.userData.part='interposer';interposer.add(traces)
  for(const s of bilateral)for(const v of bilateral)for(let i=0;i<8;i++){
    const x=s*4.102,z=v*(.27+i*.201+Math.floor(i/4)*.161)
    const cap=piece(interposer,'cap','@'+[s,v,i])
    slab(cap,0x363636,x,.108,z,.083,.056,.147)
    for(const end of bilateral)slab(cap,0x7c7c7c,x,.118,z+end*.054,.091,.076,.037)
  }
  // Repeated passive banks stay inside the chamfered frame opening.
  for(const u of bilateral)for(const v of bilateral){
    for(let k=0;k<6;k++){
      const pad=piece(interposer,'cap','@bank'+[u,v,k])
      const x=u*(2.54+.195*(k%3)),z=v*(2.58+.23*Math.floor(k/3))
      slab(pad,'rail',x,.102,z,.117,.045,.16)
      for(const end of bilateral)slab(pad,'pale',x,.11,z+.067*end,.119,.068,.033)
    }
    for(let k=0;k<8;k++){
      const pad=piece(interposer,'pad','@via'+[u,v,k])
      pin(pad,brass,u*(2.47+k*.16),.085,v*1.97,.026,.01)
    }
  }
  const plane=new THREE.PlaneGeometry().rotateX(-Math.PI/2)
  // Top-side contacts share the same centres and extents as their devices.
  function pads(x,z,w,d){
    const nx=Math.floor((w-.064)/.227),nz=Math.floor((d-.064)/.227)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)
      solid(bridge,plane,brass,x+(i-(nx-1)/2)*.227,.083,z+(j-(nz-1)/2)*.227,.094,1,.094)
  }
  const dieEdge=brushedMetal(0xbcbcbc,.29,.65)
  for(const [kind,w,d,offset] of [['die',2.288,3.44,1.189],['ioDie',1.08,2.36,3.119]]){
    const edge=beveledPlate(w-.06,.048,d-.06,.022)
    for(const sign of bilateral){
      const id=kind==='die'?(sign<0?'0':'1'):(sign<0?'01':'02')
      const part=piece(kind==='die'?dice:ioDice,kind,id),x=sign*offset
      // Polished neutral silicon. The stiffener retains its directional grain.
      const surface=new THREE.MeshStandardMaterial({
        color:0xffffff,map:dieMap(kind==='ioDie',id),roughness:.275,metalness:.8,
        envMap:scene.environment,envMapIntensity:.355
      })
      pads(x,0,w,d)
      slab(part,brass,x,.135,0,w,.11,d)
      slab(part,0x232323,x,.35,0,w-.045,.32,d-.045)
      solid(part,edge,dieEdge,x,.534,0,1,1,1)
      solid(part,plane,surface,x,.56,0,w-.108,1,d-.108)
      const count=Math.floor((d-.1)/.147)
      for(const side of bilateral)for(let k=0;k<count;k++)
        slab(part,brass,x+side*(w/2-.022),.237,(k-(count-1)/2)*.147,.015,.06,.055)
    }
  }
  let id=0
  const rows=bilateral.map(v=>group(memories,'memory-'+v))
  for(const v of bilateral)for(const u of bilateral){
    const memoryRow=rows[v<0?0:1]
    const number=serial(++id)
    const memory=piece(memoryRow,'mem',number),x=u*1.135,z=v*3.166
    const map=packageMap(384,432,(ctx,w,h)=>{
      ctx.fillStyle='#292929';ctx.fillRect(0,0,w,h)
      packageMark(ctx,'HiZQ 2.0',w/2,h*.47,44,'#d0d0d0')
      packageMark(ctx,'MEMORY '+number,w/2,h*.57,22,'#a8a8a8')
    })
    const memoryTop=new THREE.MeshStandardMaterial({map,roughness:.34,metalness:.54,envMap:scene.environment,envMapIntensity:.17})
    pads(x,z,2.07,2.345)
    slab(memory,0x272727,x,.12,z,2.07,.08,2.345)
    // Edge bands communicate stacking and do not encode a physical die count.
    for(let layer=0;layer<5;layer++){
      const y=.16+layer*.072
      slab(memory,0x686868,x,y+.007,z,2.029,.014,2.306)
      slab(memory,0x202020,x,y+.043,z,2.04,.058,2.319)
    }
    slab(memory,0x484848,x,.539,z,2.038,.038,2.319)
    solid(memory,plane,memoryTop,x,.56,z,2.003,1,2.279)
  }
  const solder=new THREE.MeshStandardMaterial({color:0xd2d2d2,metalness:.78,roughness:.25})
  const ball=new THREE.SphereGeometry(.105,8,6)
  for(let i=0;i<30;i++)for(let j=0;j<26;j++){
    const a=Math.min(i,29-i),b=Math.min(j,25-j)
    if(a+b<2||(a>=11&&b>=9)||(a===6&&b>3)||(b===6&&a>3))continue
    solid(carrier,plane,brass,(i-14.5)*.322,-.102,(j-12.5)*.37,.139,1,.139)
    solid(piece(balls,'ball','@'+[i,j]),ball,solder,(i-14.5)*.322,-.61,(j-12.5)*.37,1,1,1)
  }
  flushParts()
  return g
}

// Logical floorplan, 36-Cube configuration. Positions follow Ascend Lab 3D
// (9fe3342, appendix 5.1), not mask data. Die and core indices are zero-based.
const siliconViews=['ai-die','ai-core']
const siliconCache=new Map()
let coreIndex=29,unitFocus=null
const dieIndex=()=>Math.floor(coreIndex/18)
function coreLayout(){
  const rows=[
    ['busIF','','BUS INTERFACE','',0,-2.92,9.78,.47,.28],
    ['l1Store','','L1','512 KB',0,-1.49,3.15,.94,.49],
    ['l0aStore','','L0A','64 KB',-.816,-.506,1.52,.84,.49],
    ['l0bStore','','L0B','64 KB',.816,-.506,1.52,.84,.49],
    ['cubeUnit','','CUBE','16 × 16 × 16   FP16',0,1.148,3.15,2.25,.72],
    ['l0cStore','','L0C','256 KB',0,2.767,3.15,.76,.53]
  ]
  for(const [i,x] of [0,3.315,-3.315].entries())
    rows.push(['scalarUnit',i,'SCALAR '+i,'',x,-2.32,3.15,.51,.4])
  for(const [i,sign] of [1,-1].entries())rows.push(
    ['vectorUnit',i,'VECTOR '+i,'SIMD  /  SIMT',3.735*sign,.157,2.31,4.235,.66],
    ['ubStore',i,'UB'+i,'256 KB',2.105*sign,.593,.735,5.11,.51],
    ['registers',i,'REG '+i,'',3.735*sign,2.767,2.31,.76,.48])
  return rows
}
function dieLayout(die){
  const rows=[],side=die?-1:1
  let next=18*die
  for(let row=0;row<5;row++)for(let col=0;col<4;col++){
    const site=row*4+(die?3-col:col)
    const processor=site===3||site===16
    const id=processor?'@'+site:serial(next++)
    rows.push([processor?'linx':'coreSite',id,processor?'CPU':id,'',(col-1.5)*2.12,(row-2)*1.24,2.01,1.13,.51])
  }
  for(const s of bilateral)rows.push(
    ['l2Store','@'+s,'L2 CACHE','',0,3.445*s,8.365,.59,.39],
    ['memIF','@'+s,'MEMORY I/F','',0,4.045*s,8.365,.425,.29],
    ['dvpp','@'+s,'DVPP','',-4.68*side,3.03*s,.78,2.455,.345],
    ['d2d','@'+s,'D2D','',4.68*side,3.03*s,.78,2.455,.345])
  rows.push(['d2d','@0','D2D','',-4.68*side,0,.78,3.37,.345],
    ['stars','','STARS','',4.68*side,0,.78,3.37,.345])
  return rows
}

// Plate and bank tones. Only contacts use brass. The die overview repeats
// the relative lightness of the matrix and vector units at the next level.
const graphite={
  l1Store:['#454545','#9c9c9c'],
  l0aStore:['#373737','#828282'],
  l0bStore:['#373737','#828282'],
  l0cStore:['#373737','#828282'],
  ubStore:['#2b2b2b','#6c6c6c'],
  scalarUnit:['#323232','#757575'],
  registers:['#323232','#757575'],
  coreSite:['#383838','#c1c1c1'],
  cubeUnit:['#d1d1d1','#e7e7e7'],
  vectorUnit:['#585858','#afafaf']
}
const peripheralTone=['#2e2e2e','#676767']

// One mipmapped surface for each assembly. Adjacent blocks share the same
// texel density, but remain separate solids for picking, lighting and zoom.
function siliconSurface(rows,w,d){
  const px=192
  return packageMap(Math.round(w*px),Math.round(d*px),(c,width,height)=>{
    c.translate(width/2,height/2);c.scale(width/w,height/d)
    c.fillStyle='#2a2a2a';c.fillRect(-w/2,-d/2,w,d)
    for(const [kind,,title,sub,x,z,b,l] of rows){
      c.save();c.translate(x,z)
      const rotate=l>b*2&&kind!=='vectorUnit'
      if(rotate)c.rotate(-Math.PI/2)
      const a=rotate?l:b,h=rotate?b:l
      const vec=kind==='vectorUnit',cube=kind==='cubeUnit',site=kind==='coreSite'
      const [plate,ink]=graphite[kind]??peripheralTone
      c.fillStyle=plate
      c.fillRect(-a/2-.008,-h/2-.008,a+.016,h+.016)
      // Register banks, memory banks and execution lanes have distinct pitches.
      function banks(x,y,b,l,n,m,color){
        const dx=b/n,dy=l/m
        for(let i=0;i<n;i++)for(let j=0;j<m;j++){
          const ox=x+i*dx,oy=y+j*dy
          c.fillStyle=color;c.globalAlpha=cube?.93:.78
          c.fillRect(ox+.012,oy+.011,dx-.024,dy-.022)
          c.fillStyle='#171717';c.globalAlpha=cube?.34:vec?.28:.35
          const count=vec?6:8
          for(let k=1;k<count;k++)c.fillRect(ox+dx*k/count,oy+.018,.009,dy-.036)
          if(!vec)for(let k=1;k<6;k++)c.fillRect(ox+.015,oy+dy*k/6,dx-.03,.008)
          c.fillStyle='#ffffff';c.globalAlpha=cube?.32:.18
          c.fillRect(ox+.017,oy+.014,dx-.034,.01)
          // Vary the internal routing and break up the flat grid at high zoom.
          for(let k=0;k<count;k++){
            const tx=ox+.016+k*(dx-.032)/count
            const ty=oy+.023+((k*3+i+j)%5)*(dy-.046)/5
            c.fillRect(tx,ty,(dx-.032)/count*.68,.008)
            if(!vec)c.fillRect(tx,ty,.006,(dy-.03)*.14)
          }
          c.globalAlpha=1
        }
      }
      if(vec||cube){
        const bankH=(h-(vec?.74:.8))/2
        for(const y of [-h/2+.04,h/2-.04-bankH]){
          if(cube){
            c.fillStyle='#7b7b7b'
            c.fillRect(-a/2+.04,y,a-.08,bankH)
          }
          banks(-a/2+.04,y,a-.08,bankH,vec?2:8,vec?16:2,ink)
        }
      }else if(site){
        banks(-a/2+.035,-h/2+.04,.685,h-.08,3,5,ink)
        banks(a/2-.72,-h/2+.04,.685,h-.08,2,10,'#868686')
      }else{
        const bankW=Math.max(.13,(a-Math.max(.94,title.length*.195+.2))/2-.05)
        for(const u of [-a/2+.035,a/2-.035-bankW])
          banks(u,-h/2+.035,bankW,h-.07,Math.max(1,Math.round(bankW/.28)),Math.max(1,Math.round(h/.26)),ink)
      }
      c.textAlign='center';c.textBaseline='middle'
      c.fillStyle=cube?'#202020':'#f6f6f6'
      const size=cube?.335:vec?.274:site?.309:Math.min(h*.43,.273)
      c.font='500 '+size+'px system-ui, sans-serif'
      c.fillText(title,0,sub?-.078:0,a-.1)
      if(sub){
        c.fillStyle=cube?'#1e1e1e':'#dedede'
        c.font='500 .15px system-ui, sans-serif'
        c.fillText(sub,0,.167)
      }
      c.restore()
    }
  })
}
function siliconAssembly(id){
  const core=id==='ai-core',die=dieIndex()
  const name=core?'AI Core':'AI Die '+die
  if(siliconCache.has(name))return siliconCache.get(name)
  const root=group(null,name)
  root.scale.setScalar(.011)
  root.userData.assembly=name
  const w=10.36,d=core?6.9:8.92,rows=core?coreLayout():dieLayout(die)
  const board=piece(root,'siliconBase')
  slab(board,0x222222,0,-.33,0,w-.04,.14,d-.04)
  slab(board,0x6e6e6e,0,-.247,0,w-.02,.026,d-.02)
  slab(board,0x323232,0,-.117,0,w,.234,d)
  for(const s of bilateral){
    for(let i=0;i<144;i++)slab(board,brass,(i-71.5)*.071,.012,s*(d/2-.135),.021,.024,.12)
    for(let i=0;i<88;i++)slab(board,brass,s*(w/2-.135),.012,(i-43.5)*(d-.5)/88,.12,.024,.023)
  }
  const map=siliconSurface(rows,w,d)
  const face=new THREE.MeshStandardMaterial({map,color:0xbcbcbc,metalness:.35,roughness:.55,envMapIntensity:.1})
  const metals=core?{
    cubeUnit:brushedMetal(0xcdcdcd,.47,.79),
    vectorUnit:brushedMetal(0xb5b5b5,.5,.74)
  }:{}
  for(const mat of Object.values(metals))mat.map=map
  const top=new THREE.PlaneGeometry().rotateX(-Math.PI/2)
  const patches=[]
  for(const [kind,id,,,x,z,b,l,y] of rows){
    const part=piece(root,kind,String(id))
    slab(part,0x363636,x,.032,z,b+.027,.064,l+.027)
    slab(part,0x292929,x,(y+.064)/2-.03,z,b,y-.124,l)
    slab(part,0x6e6e6e,x,y-.05,z,b,.02,l)
    slab(part,0x3a3a3a,x,y-.022,z,b,.036,l)
    for(const side of bilateral)for(let i=.08;i<b-.05;i+=.143)
      slab(part,brass,x-b/2+i,.105,z+side*l/2,.045,.08,.018)
    const u=.5+(x-b/2)/w,v=.5-(z+l/2)/d
    if(metals[kind]){
      // Keep the shared metal lighting and hover shaders intact. Only these
      // three top faces need individual UVs for the brushed finish.
      const plane=top.clone(),uv=plane.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,u+uv.getX(i)*b/w,v+uv.getY(i)*l/d)
      solid(part,plane,metals[kind],x,y,z,b,1,l)
    }else{
      solid(part,top,face,x,y,z,b,1,l)
      patches.push(u,v,b/w,l/d)
    }
  }
  top.setAttribute('patchUV',new THREE.InstancedBufferAttribute(new Float32Array(patches),4))
  face.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 patchUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = patchUV.xy + uv * patchUV.zw;')
  }
  flushParts()
  siliconCache.set(name,root)
  return root
}

function siliconNav(id){
  const core=id==='ai-core'
  const bar=$('silicon-nav')
  bar.hidden=!siliconViews.includes(id)
  unitFocus=null
  $('unit-back').hidden=true
  if(bar.hidden)return
  const die=$('die-picker'),picker=$('core-picker')
  die.value=String(dieIndex())
  picker.hidden=!core
  if(core){
    picker.replaceChildren()
    for(let i=dieIndex()*18;i<(dieIndex()+1)*18;i++)
      picker.add(new Option('AI Core '+serial(i),i,false,i===coreIndex))
  }
  die.onchange=()=>{
    coreIndex=Number(die.value)*18+coreIndex%18
    selectView(id,true)
    die.focus({preventScroll:true})
  }
  picker.onchange=()=>{
    clearHover()
    coreIndex=Number(picker.value)
  }
}
// A single long-lens three-quarter view, close to the package orientation.
// Fit in camera space so the same angle also works for the narrow UB banks.
const siliconDirection=new THREE.Vector3(.94,1.15,1).normalize()
function siliconAim(immediate){
  const root=detailRoot.children[0]
  const box=unitFocus?unitFocus.box.clone().applyMatrix4(root.matrixWorld):visibleBounds(root)
  box.getCenter(orbitCenter)
  const width=stage.clientWidth,height=stage.clientHeight
  const usableW=width-(width>=1150?544:40)
  const usableH=Math.max(height*.42,height-(width<=850?352:276))
  const right=new THREE.Vector3().crossVectors(camera.up,siliconDirection).normalize()
  const up=new THREE.Vector3().crossVectors(siliconDirection,right)
  const half=box.getSize(new THREE.Vector3()).multiplyScalar(.5)
  const focalPixels=height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))
  // Every corner must fit, including the ones nearer the lens.
  let radius=0
  for(const x of bilateral)for(const y of bilateral)for(const z of bilateral){
    const v=new THREE.Vector3(x,y,z).multiply(half)
    const extent=Math.max(Math.abs(v.dot(right))/usableW,Math.abs(v.dot(up))/usableH)
    radius=Math.max(radius,v.dot(siliconDirection)+2*focalPixels*extent)
  }
  if(unitFocus)radius*=1.14
  const eye=orbitCenter.clone().addScaledVector(siliconDirection,radius/cameraDistanceScale)
  moveCamera(eye.toArray(),orbitCenter.toArray(),immediate)
}
function focusUnit(kind,id){
  clearHover()
  panPixels.set(0,0);applyPan()
  const row=coreLayout().find(([k,i])=>kind===k&&String(i)===id)
  if(!row||unitFocus?.key===kind+id){
    unitFocus=null
  }else{
    const [,,,,x,z,w,d,y]=row
    const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x,y/2,z),new THREE.Vector3(w,y,d))
    unitFocus={key:kind+id,box}
  }
  $('unit-back').hidden=!unitFocus
  siliconAim(false)
}
$('unit-back').onclick=()=>focusUnit()

// The four views use independent model scales. Match the child's footprint to
// the actual picked instance while both cameras are still in motion.
const zoomPath=['npu','npu-package','ai-die','ai-core']
let selectedNpu=1
const parentViews=new Map()
const zoomCamera=new THREE.PerspectiveCamera(camera.fov)
let spareShadow,blendPass

function zoomPose(){
  return {eye:new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
    target:controls.target.clone(),pan:panPixels.clone()}
}
function restorePose(pose){
  orbitCenter.copy(pose.target)
  controls.target.copy(pose.target)
  camera.position.setFromSpherical(pose.eye).add(pose.target)
  panPixels.copy(pose.pan);applyPan()
  controls.update()
}
function zoomAnchor(parent){
  const tag={coldplate:'plate:'+serial(selectedNpu),npu:'npu:'+serial(selectedNpu),'npu-package':'die:'+dieIndex(),'ai-die':'coreSite:'+serial(coreIndex)}[parent.id]
  const face={coldplate:'plate-faces',npu:'chip-lids'}[parent.id]
  let anchor
  parent.root.traverseVisible(m=>{
    if(anchor||!m.isInstancedMesh)return
    if(face?m.name!==face:m.geometry.type!=='PlaneGeometry')return
    const i=m.userData.parts?.indexOf(tag)
    if(!(i>=0))return
    const matrix=new THREE.Matrix4()
    m.getMatrixAt(i,matrix)
    matrix.premultiply(m.matrixWorld)
    const box=new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position).applyMatrix4(matrix)
    anchor={center:box.getCenter(new THREE.Vector3()),size:box.getSize(new THREE.Vector3())}
  })
  return anchor
}
function zoomEndpoint(id){
  return {id,root:detailRoot.children[0],gridY:grid.position.y,shadowSize:shadowFloor.scale.x,
    shadow:key.shadow,pose:zoomPose()}
}
function leaveZoomPath(){
  parentViews.clear()
  spareShadow?.dispose()
  spareShadow=null
  if(blendPass){
    const frame=blendPass.material.uniforms.frame
    frame.value?.dispose()
    frame.value=null
  }
}
function beginZoom(id,immediate){
  // The cold plate covers the same chip site as the exposed module.
  const a=selectedView==='coldplate'&&id==='npu-package'?0:zoomPath.indexOf(selectedView),b=zoomPath.indexOf(id)
  if(a>=0&&b<0)leaveZoomPath()
  if(immediate||reducedMotion||exploded||unfold||a<0||b<0||a===b)return
  const previous=transition?.zoom
  // A second click in the same direction changes the destination without
  // dropping the zoom already on screen. Going back reverses it immediately.
  if(previous&&previous.forward===(b>a)){
    previous.nextView=id
    return {queued:true}
  }
  const source=zoomEndpoint(selectedView)
  source.needsShadow=renderer.shadowMap.needsUpdate
  // Keep both static shadow maps during the handoff, without rendering the
  // shadow pass on each animation frame.
  key.shadow=spareShadow??source.shadow.clone()
  spareShadow=source.shadow
  return {source,forward:b>a,previous,step:zoomPath[a+Math.sign(b-a)]}
}
function startZoom({source,forward,previous},id,nextView){
  const destination=zoomEndpoint(id)
  const parent=forward?source:destination,child=forward?destination:source
  const anchor=zoomAnchor(parent)
  if(!anchor)return
  if(forward)parentViews.set(parent.id,{root:parent.root,pose:parent.pose})
  else{
    const saved=parentViews.get(parent.id)
    if(saved?.root===parent.root){
      parent.pose=saved.pose
      restorePose(parent.pose)
    }
  }
  const size=visibleBounds(child.root).getSize(new THREE.Vector3())
  const ratio=Math.sqrt(size.x*size.z/(anchor.size.x*anchor.size.z))
  const duration=nextView?535:900
  const zoom={parent,child,anchor:anchor.center,ratio,forward,duration,nextView}
  // Reverse a partially completed step at its current position.
  if(previous&&previous.parent.root===parent.root&&previous.child.root===child.root){
    parent.pose=previous.parent.pose;child.pose=previous.child.pose
    restorePose(destination.pose)
    zoom.offset=previous.progress??(previous.forward?0:1)
  }
  transition={zoom}
  requestRender()
}

// Only the overlap needs a second pass. Copy the freshly rendered pixels on
// the GPU, preserving the renderer's antialiasing and output colour space.
function captureZoomFrame(){
  const {width,height}=renderer.domElement
  if(!blendPass){
    const material=new THREE.ShaderMaterial({
      uniforms:{frame:{value:null},gain:{value:1}},transparent:true,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'uniform sampler2D frame;uniform float gain;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(frame,v).rgb,gain);}'
    })
    blendPass=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
    blendPass.frustumCulled=false
  }
  const frame=blendPass.material.uniforms.frame
  if(frame.value?.image.width!==width||frame.value?.image.height!==height){
    frame.value?.dispose()
    frame.value=new THREE.FramebufferTexture(width,height)
  }
  renderer.copyFramebufferToTexture(frame.value)
}
function renderZoomSide(side,eye,target,pan){
  const lens=zoomCamera,w=stage.clientWidth,h=stage.clientHeight
  lens.position.setFromSpherical(eye).add(target)
  lens.lookAt(target)
  lens.near=Math.max(.02,eye.radius-(side.id==='npu'||side.id==='coldplate'?1:.2))
  lens.far=eye.radius+65
  lens.setViewOffset(w,h,pan.x,pan.y,w,h)
  const current=detailRoot.children[0]
  if(current===side.root)return renderer.render(scene,lens)
  // Borrow the old assembly for this draw only. Picking and orbit controls
  // always belong to the destination, even if a gesture interrupts the zoom.
  const oldY=grid.position.y,oldSize=shadowFloor.scale.x
  const shadow=key.shadow,pending=renderer.shadowMap.needsUpdate
  current.visible=false;detailRoot.add(side.root)
  grid.position.y=side.gridY;shadowFloor.position.y=side.gridY-.001
  shadowFloor.scale.setScalar(side.shadowSize)
  setViewFill(side.id)
  key.shadow=side.shadow
  renderer.shadowMap.needsUpdate=side.needsShadow||!key.shadow.map
  side.needsShadow=false
  renderer.render(scene,lens)
  setViewFill(selectedView)
  detailRoot.remove(side.root);current.visible=true
  grid.position.y=oldY;shadowFloor.position.y=oldY-.001
  shadowFloor.scale.setScalar(oldSize)
  key.shadow=shadow
  renderer.shadowMap.needsUpdate=pending
}
function animateZoom(now,zoom){
  const {parent,child,anchor,ratio,forward,duration,nextView}=zoom
  zoom.start??=now
  const dt=(now-zoom.start)/duration
  const t=zoom.progress=THREE.MathUtils.clamp((zoom.offset??(forward?0:1))+(forward?dt:-dt),0,1)
  if(t===(forward?1:0)){
    transition=null
    if(nextView)selectView(nextView)
    requestRender()
    return
  }
  const p=parent.pose,c=child.pose
  const v=t*t*(3-2*t),center=THREE.MathUtils.smoothstep(t,0,.62)
  const mix=THREE.MathUtils.smoothstep(t,.48,.79)
  const angle=c.eye.theta-p.eye.theta
  const eye=new THREE.Spherical(
    p.eye.radius*Math.pow(c.eye.radius/(ratio*p.eye.radius),v),
    THREE.MathUtils.lerp(p.eye.phi,c.eye.phi,v),
    p.eye.theta+Math.atan2(Math.sin(angle),Math.cos(angle))*v)
  if(mix<1){
    renderZoomSide(parent,eye,p.target.clone().lerp(anchor,center),p.pan.clone().multiplyScalar(1-center))
    if(mix>0)captureZoomFrame()
  }
  if(mix>0){
    eye.radius*=ratio
    const settle=THREE.MathUtils.smoothstep(t,.66,1)
    renderZoomSide(child,eye,detailRoot.position.clone().lerp(c.target,settle),c.pan.clone().multiplyScalar(settle))
    if(mix<1){
      blendPass.material.uniforms.gain.value=1-mix
      renderer.autoClear=false
      renderer.render(blendPass,zoomCamera)
      renderer.autoClear=true
    }
  }
  requestRender()
}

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
      corners(x,v,63,40)
      c.save();c.translate(x,v);c.rotate(-Math.PI/2)
      for(const side of bilateral)for(let i=-3;i<=3;i++){
        const u=i*5.1,end=side<0?-geometry.joinZ*1000+45:450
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
  const bases=group(chips,'npu-bases'),tops=group(chips,'npu-tops'),blocks=group(plates,'cold-blocks')
  const lids=silverInserts(tops,'chip-lids'),faces=silverInserts(blocks,'plate-faces')
  const {npus,rows,braces,headerOffset,sinks}=boards.npu
  const covers=group(g,'board-covers')
  for(const {x,z,id} of npus){
    const i=id-1
    // Batch all eight packages per tray while retaining per-instance hover IDs.
    const pkg=piece(bases,'npu',serial(id)),lid=piece(tops,'npu',serial(id)),top=boards.tray.top
    slab(pkg,'black',x,top+.003,z,.092,.006,.102)
    slab(pkg,brass,x,top+.006,z,.086,.002,.096)
    slab(pkg,'iron',x,top+.009,z,.083,.005,.093)
    slab(pkg,'bevel',x,top+.013,z,.076,.004,.082)
    lids.setMatrixAt(i,new THREE.Matrix4().makeScale(.068,.002,.074).setPosition(x,-.016,z))
    stamp(lid,'950DT',x,top+.0162,z,.054,.015,'top','#20252b')
    stamp(lid,serial(id),x,top+.0162,z+.022,.025,.012,'top','#283038')
    // One continuous dual-site cold plate per adjacent pair; the two
    // inspection windows keep their individual NPU IDs for drilling down.
    const cap=piece(blocks,'plate',serial(id)),left=id%2===1
    if(left){
      const pair=piece(blocks,'dualPlate',serial((id+1)/2))
      slab(pair,brass,x+.05,-.0125,z,.19,.005,.115)
      slab(pair,'plate',x+.05,-.004,z,.189,.013,.112)
      slab(pair,'bevel',x+.05,.002,z,.18,.003,.102)
      for(const u of bilateral)for(const v of bilateral)bolt(pair,x+.05+u*.085,.005,z+v*.045,'y')
      for(const v of bilateral)bolt(pair,x+.05,.005,z+v*.045,'y')
    }
    faces.setMatrixAt(i,new THREE.Matrix4().makeScale(.073,.002,.09).setPosition(x,.005,z))
    stamp(cap,'NPU '+serial(id),x,.0062,z,.049,.018,'top','#20252b')
    const side=left?-1:1,dz=z+side*.034
    const fitting=piece(blocks,left?'inlet':'outlet',serial(id))
    pin(fitting,'iron',x,.014,dz,.010,.016)
    pin(fitting,'edge',x,.023,dz,.008,.006)
    coolant(plumbing,[[x,.024,dz],[x,.033,dz+side*.012],[x,.034,z+side*.071],
      [x,.028,z+side*.088],[x,.015,z+side*headerOffset]],.0055,side)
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
      const end=npus[s<0?2:1].x
      straightPipe(plumbing,s,(side+end)/2,.015,row,.006,Math.abs(side-end),'x')
      for(const {x} of npus.slice(0,4).filter(p=>p.col%2===(s<0?1:0)))pin(piece(plumbing,'joint','@'+[x,row]),'steel',x,.015,row,.008,.013,'y')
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
  const processors=group(chips,'cpu-caps'),mounts=group(chips,'cpu-mounts')
  const duct=group(g,'shroud'),shroud=group(g,'cpu-loop'),disks=group(g,'disks')
  duct.userData.part='duct'
  shroud.userData.part='joint'
  for(const {id,x,z} of boards.cpu.cpus){
    const socket=group(mounts,'CPU '+serial(id),x,boards.tray.top,z)
    socket.userData.part='cpu:'+serial(id)
    slab(socket,'iron',0,.005,0,.098,.01,.113)
    slab(socket,'edge',0,.011,0,.092,.002,.109)
    const cpu=cpuModel.clone(true)
    const bounds=new THREE.Box3().setFromObject(cpu),scale=.083/Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
    cpu.position.sub(bounds.getCenter(new THREE.Vector3())).multiplyScalar(scale)
    cpu.scale.setScalar(scale);cpu.position.y+=.023
    const processor=group(processors,'CPU package '+serial(id),x,boards.tray.top,z)
    processor.userData.part=socket.userData.part
    processor.add(cpu)
    for(const u of bilateral)for(const v of bilateral)bolt(socket,u*.042,.014,v*.05,'y')
    const sink=piece(shroud,'cpuSink',serial(id))
    slab(sink,'plate',x,.013,z,.094,.018,.128)
    slab(sink,'steel',x,.024,z,.085,.005,.12)
    for(const u of bilateral)for(const v of bilateral)bolt(sink,x+u*.039,.028,z+v*.048,'y')
    stamp(sink,'CPU '+serial(id),x,.027,z,.044,.012,'top')
    for(const side of bilateral){
      const rail=piece(shroud,'dimmLoop',serial(id)+(side<0?' A':' B'))
      const dx=x+side*.077
      slab(rail,'steel',dx,.024,z,.044,.007,.195)
      for(let k=-2;k<=2;k++)slab(rail,'edge',dx+k*.008,.028,z,.003,.002,.19)
      coolant(shroud,[[x+side*.037,.021,z-.043],[dx,.032,z-.071],[dx,.032,z+.071],[x+side*.037,.021,z+.043]],.003,side)
    }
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
  const rotors=group(fanBank,'rotors')
  rotors.scale.y=1/geometry.bladeScale
  for(const {id,x,z} of boards.cpu.fans){
    const fans=piece(fanBank,'fan',serial(id))
    slab(fans,'dark',x,.003,z,.065,.064,.061)
    // A circular rotor in a thin chassis uses the physical height of the bay.
    for(const side of bilateral){
      const rotor=piece(rotors,'fan',serial(id)),cx=x+side*.016,cy=.003*geometry.bladeScale,cz=z+.032
      pin(rotor,'steel',cx,cy,cz,.015,.002,'z')
      pin(rotor,'black',cx,cy,cz+.0015,.014,.002,'z')
      for(let j=0;j<5;j++)slab(rotor,'iron',cx,cy,cz+.003,.026,.002,.001,0,0,j*Math.PI/5)
      pin(rotor,'steel',cx,cy,cz+.004,.004,.002,'z')
    }
  }
  for(const {id,x,z} of boards.cpu.drives){
    const drives=piece(disks,'ssd',serial(id))
    slab(drives,'iron',x,-.009,z,.058,.042,.154)
    slab(drives,'steel',x,.012,z,.055,.003,.149)
    stamp(drives,'SSD '+serial(id),x,.014,z,.039,.012,'top')
  }
  for(const side of bilateral){
    const riser=piece(disks,'riser',side<0?'A':'B')
    slab(riser,'rail',side*.167,-.006,.54,.073,.05,.15)
    slab(riser,'steel',side*.167,.02,.54,.074,.004,.147)
    for(let i=-3;i<=3;i++)slab(riser,'dark',side*.167+i*.008,.023,.515,.004,.002,.07)
    stamp(riser,'RISER',side*.167,.023,.585,.043,.012,'top')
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
const moduleBase=beveledPlate(.01,.039,.059,.00085)
function switchBlade(lane){
  const unit=group(null,lane.id)
  const frame=group(unit,'switch-frame'),g=piece(frame,'switch')
  const contacts=group(unit,'sockets'),modules=group(unit,'modules'),ports=group(unit,'ports')
  const {height,width,depth}=geometry.l1
  const mid=geometry.joinZ-depth/2,rear=geometry.joinZ-depth
  slab(g,'steel',-.033,0,mid,.005,height-.012,depth-.012)
  mountBoard(group(unit,'fabric-board'),'L1')
  const covers=group(unit,'board-covers')
  for(const contact of boards.fabric.contacts){
    const y=contact.y-.005*geometry.bladeScale
    const port=piece(contacts,'socket',contact.id)
    slab(port,'black',0,y,geometry.joinZ-.026,.052,.041,.04)
    slab(port,brass,0,y,geometry.joinZ-.003,.054,.038,.006)
    for(const side of bilateral){
      solid(port,socketSide,brass,side*.026,y,-.154,1,1,1)
      bolt(port,side*.028,y,-.152,'x')
    }
  }
  for(const {y,id,z:moduleZ} of boards.fabric.modules){
    for(const z of [-.231,-.401]){
      const fins=piece(covers,'fins','@'+[y,z])
      slab(fins,'dark',-.015,y,z,.02,.041,.082)
      for(let k=0;k<9;k++)slab(fins,'fins',.005,y+(k-4)*.0045,z,.026,.0017,.079)
    }
    const module=piece(modules,'switchModule',id)
    solid(module,moduleBase,brass,-.018,y,moduleZ,1,1,1)
    slab(module,'steel',-.005,y,moduleZ,.02,.034,.051)
  }
  for(const s of bilateral){
    slab(g,'steel',0,s*(height/2-.003),mid,width,.006,depth-.002)
    grip(g,0,s*.403,rear,-1,'edge',.074)
    for(const row of [.293,.335,.47]){
      const vent=piece(frame,'vent','@'+row*s)
      slab(vent,'dark',0,row*s,rear-.001,.065,.032,.003)
      grille(vent,0,row*s,rear-.003,.062,.029,'back',.004)
    }
    const heat=piece(covers,'fins','@'+s)
    slab(heat,'rail',-.015,s*.35,mid,.016,.206,.24)
    for(let j=0;j<24;j++)slab(heat,'fins',.003,s*.35+(j-11.5)*.008,mid,.02,.002,.224)
    for(const x of [-.026,.026])bolt(frame,x,s*.495,rear)
  }
  slab(g,'iron',0,0,rear+.009,width,height-.012,.018)
  for(const y of [-.248,.248])slab(g,brass,0,y,rear-.001,.069,.002,.002)
  stamp(g,lane.id,0,.263,rear-.001,.065,.018,'back')
  for(let j=0;j<geometry.ports;j++){
    const g=piece(ports,'port',serial(j+1))
    const {x,y}=l1Socket(j+1)
    slab(g,'edge',x,y,rear-.002,.033,.022,.013)
    slab(g,'black',x,y,rear-.009,.029,.017,.007)
    slab(g,brass,x,y-.005,rear-.013,.024,.002,.002)
  }
  flushParts();return unit
}
function horizontalBlades(){
  return geometry.front.map(({id,kind,y})=>{
    const unit=rack.getObjectByName(id)
    return {code:id,unit,kind,y,title:unit.userData.assembly}
  })
}
// Same assembly transforms as the full cabinet. Only the joining ends are exposed.
function interfaceView(){
  const g=group(null,'orthogonal')
  for(const b of horizontalBlades()){
    const tray=group(g,b.code,0,b.y-geometry.switchY,0)
    tray.scale.y=geometry.bladeScale
    tray.userData.assembly=b.title
    tray.userData.part='board'
    if(b.kind==='IO')slab(tray,'trayBoard',0,-.034,-.006,.445,.006,.222)
    else mountBoard(tray,b.kind,true)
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
  const rows=horizontalBlades()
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
      slab(upright,'iron',s*.282,1.158,t*.664,.032,2.101,.055)
      slab(upright,'steel',s*.282,1.158,t*.692,.028,2.086,.002)
      slab(upright,'dark',s*.282,1.158,t*.694,.024,2.088,.003)
      for(let j=0;j<44;j++)slab(upright,'black',s*.282,geometry.ouCenters[j],t*.696,.012,.019,.002)
    }
    for(const slot of geometry.front){
      const guide=piece(post,'guide',slot.id)
      slab(guide,'steel',s*.245,slot.y-.017,.256,.016,.008,.779)
      slab(guide,'iron',s*.246,slot.y-.023,.258,.021,.001,.78)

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
    slab(nameplate,'dark',0,.133,sign*.665,.524,.069,.053)
    stamp(nameplate,'ATLAS 950',0,.135,sign*.692,.167,.026,side)
    slab(nameplate,'red',0,.103,sign*.692,.502,.002,.003)
    slab(piece(post,'beam','@base'+sign),'iron',0,.115,sign*.665,.495,.019,.044)
  }
  // Unassigned intervals are removable fillers, not additional compute trays.
  const yOU=n=>geometry.ouCenters[n-1]
  for(const [start,end] of [[2,5],[6,9],[10,12],[22,22],[32,33],[35,36],[37,38]]){
    const y=(yOU(start)+yOU(end))/2,height=(end-start+1)*geometry.slotPitch-.003
    const blank=piece(post,'blank',start+'–'+end+' OU')
    slab(blank,'iron',0,y,.636,.528,height,.029)
    grille(blank,0,y,.651,.456,height-.014,'front',.005)
    for(const side of bilateral){
      slab(blank,'steel',side*.244,y,.652,.014,height-.006,.004)
      bolt(blank,side*.244,y,.655)
      for(const sign of bilateral)slab(blank,'rail',side*.235,y+sign*(height/2-.006),.653,.011,.004,.003)
    }
  }
  const manager=piece(post,'management')
  slab(manager,'dark',0,yOU(34),.628,.53,.046,.044)
  stamp(manager,'MGMT',-.177,yOU(34),.651,.06,.016)
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.029
    slab(manager,'edge',x,yOU(34),.651,.025,.019,.009)
    slab(manager,'black',x,yOU(34),.656,.021,.015,.002)
  }
  grille(manager,.17,yOU(34),.651,.106,.031,'front',.004)
  for(const slot of geometry.front)
    slab(piece(post,'divider',slot.id),'black',0,slot.y-geometry.slotPitch/2,.579,.47,.001,.096)
  for(const [y,height,rows] of [[.39,.405,4],[1.734,.194,2]]){
    const rear=piece(post,'rear','@'+y)
    slab(rear,'dark',0,y,-.54,.526,height,.162)
    for(let i=0;i<rows;i++){
      const cy=y+(i-(rows-1)/2)*.093
      grille(rear,0,cy,-.622,.439,.078,'back',.006)
      for(const side of bilateral)grip(rear,side*.239,cy,-.624,-1,'edge',.046)
    }
  }
  // Fixed slide dividers sit in the clearance between removable L1 trays.
  for(const x of [-.1,0,.1]){
    slab(piece(post,'rear','@rail'+x),'dark',x,geometry.switchY,-.458,.020,geometry.l1.height,.048)
  }
  for(const s of bilateral){
    const brace=piece(post,'rear','@side'+s)
    slab(brace,'iron',s*.233,geometry.switchY,-.465,.073,1.038,.043)
    for(let j=-5;j<=5;j++){
      slab(brace,'dark',s*.227,geometry.switchY+j*.09,-.501,.052,.029,.03)
      bolt(brace,s*.24,geometry.switchY+j*.09,-.517)
    }
  }
}
function ioBlade(g,slot){
  const face=group(g,'face'),panel=piece(face,'patch',slot.id)
  slab(panel,'steel',0,0,.637,.53,.09,.025)
  slab(panel,'iron',0,0,.65,.468,.083,.004)
  for(const s of bilateral){
    grip(panel,s*.221,0,.653,1,'edge')
    bolt(panel,s*.249,0,.652)
  }
  stamp(panel,slot.id,-.169,0,.653,.053,.028)
  servicePorts(panel,.155)
  const internals=group(g,'io-cards')
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.034,port=piece(face,'io',serial(i+1))
    slab(port,'pale',x,0,.655,.031,.044,.013)
    slab(port,'black',x,0,.662,.026,.035,.004)
    slab(port,brass,x,-.009,.664,.023,.004,.002)
    const card=piece(internals,'ubCard',serial(i+1))
    slab(card,'rail',x,-.006,.445,.031,.046,.349)
    slab(card,'steel',x,.021,.445,.027,.007,.346)
    slab(card,'dark',x,.026,.41,.021,.004,.17)
  }
  for(const lane of geometry.lanes){
    const hub=piece(internals,'ioSwitch',lane.id)
    slab(hub,'iron',lane.x,-.009,.104,.088,.04,.251)
    slab(hub,'edge',lane.x,.013,.104,.083,.006,.22)
    for(let i=-4;i<=4;i++)slab(hub,'fins',lane.x+i*.009,.024,.105,.004,.015,.20)
  }
}
function powerShelves(){
  const ps=group(powerGroup,'power')
  ps.userData.part='power'
  for(const [row,y] of geometry.shelves.entries()){
    const frame=piece(ps,'power',serial(row+1))
    slab(frame,'iron',0,y,.286,.528,.093,.7)
    for(const s of bilateral){
      slab(frame,'steel',0,y+s*.044,.639,.524,.003,.011)
      bolt(frame,s*.254,y,.638)
    }
    const ctrl=piece(ps,'rackControl',row?'RME10':'RM310')
    slab(ctrl,'dark',.219,y,.641,.057,.08,.019)
    stamp(ctrl,row?'RME10':'RM310',.219,y+.022,.651,.048,.012)
    for(const u of bilateral){
      slab(ctrl,'edge',.219+u*.012,y,.651,.018,.016,.006)
      slab(ctrl,'black',.219+u*.012,y,.655,.015,.013,.003)
    }
    for(let i=0;i<6;i++){
      const x=(i-2.5)*.073-.03,unit=piece(ps,'psu',serial(row*6+i+1))
      slab(unit,'rail',x,y,.645,.07,.081,.018)
      grille(unit,x,y+.012,.655,.061,.049,'front',.0042)
      slab(unit,'dark',x,y-.023,.656,.058,.014,.013)
      slab(unit,'pale',x,y-.021,.664,.043,.004,.005)
      pin(unit,'led',x-.028,y-.033,.655,.002,.004,'z')
      slab(unit,'steel',x,y+.047,.29,.07,.001,.659)
      slab(unit,brass,x,y,-.074,.05,.02,.02)
    }
    slab(powerGroup,brass,0,y,-.097,.51,.027,.026)
    for(const sign of bilateral)slab(powerGroup,brass,sign*.253,y,-.167,.023,.023,.141)
    slab(piece(powerGroup,'power'),'iron',0,y,-.452,.525,.094,.418)
    grille(powerGroup,0,y,-.662,.477,.07,'back',.005)
  }
  return ps
}
// Representative detachable jumpers. Keep the sockets free for selection
// in the pulled-out and orthogonal views, without inventing remote endpoints.
function harness(){
  const loom=group(rack,'harness')
  loom.userData.assembly='L1 上联'
  const cords=[],jacket=new THREE.MeshStandardMaterial({color:0x797b79,roughness:.55})
  for(const lane of geometry.lanes){
    const s=Math.sign(lane.x)
    for(const [i,p] of [1,5,9,13,17,21,25,29].entries()){
      const port=l1Socket(p),x=lane.x+port.x,y=geometry.switchY+port.y
      const plug=piece(loom,'transceiver',lane.id+' / P'+serial(p))
      slab(plug,'edge',x,y,-.524,.024,.014,.043)
      slab(plug,'dark',x,y,-.552,.016,.011,.016)
      slab(plug,'pale',x,y,-.565,.009,.008,.013)
      const tx=s*(.2+.004*i+(Math.abs(lane.x)>.1?.034:0)),tz=-.62-(i>3?.014:0)
      const path=[[x,y,-.571],[x,y-.004,tz+.024],[x+s*.037,y-.026,tz],
        [tx-s*.019,y-.064,tz],[tx,y-.122,tz],[tx,.62,tz],[tx,.535,-.675],[tx,.509,-.667],[tx,.509,-.638]]
      cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(v=>new THREE.Vector3(...v))),24,.0019,6,false))
    }
    const outlet=piece(loom,'passThrough',lane.id)
    const center=s*(Math.abs(lane.x)>.1?.248:.214)
    slab(outlet,'rail',center,.499,-.64,.034,.056,.039)
    slab(outlet,'black',center,.508,-.66,.031,.029,.003)
    slab(outlet,'steel',center,.477,-.661,.033,.005,.005)
    for(const y of [.603,.782,1.01]){
      const x=s*(Math.abs(lane.x)>.1?.248:.214),clip=piece(loom,'clip','@'+[x,y])
      slab(clip,'rail',x,y,-.64,.035,.009,.006)
      for(const sign of bilateral)slab(clip,'dark',x+sign*.017,y,-.569,.005,.01,.144)
    }
  }
  const fibers=new THREE.Mesh(mergeGeometries(cords),jacket)
  fibers.userData.part='loom'
  loom.add(fibers)
  return loom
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
    coolant(coolingGroup,[[x,2.121,-.167],[x,2.17,-.167],[x,2.194,-.215],[s*.195,2.194,-.52],[s*.187,2.194,-.609]],.014,s)
    slab(powerGroup,'black',s*.254,1.103,-.258,.041,1.994,.03)
    slab(powerGroup,brass,s*.255,1.103,-.237,.025,1.99,.015)
    for(const {y,id} of geometry.front){
      straightPipe(coolingGroup,s,s*.2335,y+.005*geometry.bladeScale,-.167,.007,.049,'x')
      const joint=piece(coolingGroup,'joint',id+(s<0?' 供液':' 回液'))
      pin(joint,'edge',s*.209,y+.005*geometry.bladeScale,-.151,.009,.042,'z')
      pin(joint,'steel',s*.209,y+.005*geometry.bladeScale,-.136,.013,.012,'z')
      slab(powerGroup,brass,s*.228,y-.024*geometry.bladeScale,-.237,.057,.009,.017)
      slab(powerGroup,brass,s*.202,y-.024*geometry.bladeScale,-.183,.022,.009,.106)
    }
  }
  const ps=powerShelves()
  const panel=group(rack,'patch')
  for(const slot of geometry.ioSlots){
    const tray=blade(slot)
    tray.position.y=slot.y
    tray.userData.assembly=slot.id+' · 灵衢 I/O 转换刀片 · '+slot.ou+' OU'
    panel.add(tray)
  }
  harness()
  flushParts()
  attach(ps,'power','集中供电');attach(panel,'patch','灵衢 I/O 转换刀片')
  mark(coolingGroup,'cooling')
  rack.getObjectByName('harness').traverse(o=>{if(o.isMesh)clickTargets.push(o)})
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
    const item=attach(unit,'compute',slot.id+' · '+slot.kind+' 刀片 · '+slot.ou+' OU')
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
  if(siliconViews.includes(part)){
    const n=Number(params.get('core')??29)
    if(Number.isInteger(n)&&n>=0&&n<36)coreIndex=n
    if(params.has('die')&&/^[01]$/.test(params.get('die')))coreIndex=18*Number(params.get('die'))+coreIndex%18
  }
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
  shell.visible=$('show-shell').checked&&!['cooling','network','power'].includes(id)
  networkGroup.visible=id!=='cooling'
  powerGroup.visible=id!=='cooling'
  coolingGroup.visible=!shell.visible
  rack.getObjectByName('frame').visible=id!=='cooling'
  rack.getObjectByName('harness').visible=id==='rack'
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
  window.__atlas.blade=activeBlade.code
  window.__atlas.lane=activeSwitch.code
  updateAssembly(id)
  animateTravel(immediate||reducedMotion||!rack.visible)
  grid.position.y=-.012
  orbitItem=id==='compute'?activeBlade:id==='network'?activeSwitch:popItems.find(p=>p.id===id)
  const aim=(direction,target,distance)=>aimAt(direction,target,distance,immediate)
  if(id==='rack')return aim([.47,.39,1],[0,1.135,0],5.69)
  if(rack.visible){
    const center=visibleBounds(orbitItem?.unit||rack).getCenter(new THREE.Vector3()).toArray()
    if(id==='compute')return aim([.85,.83,1],center,2.91)
    if(id==='network')return aim([1,.61,-1.4],center,3.21)
    if(id==='cooling')return aim([.85,.36,-1],center,5.41)
    if(id==='power')return aim([1.23,.57,.73],center,3.52)
    if(id==='patch')return aim([.62,.48,1.35],center,2.55)
  }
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
  plate:['NPU # · 液冷冷板','与相邻芯片共用一块双芯冷板。'],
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
  patch:['灵衢 I/O 转换刀片','在 UB 网卡和柜内互联之间转换数据，前插槽位为 13 和 27 OU。'],
  service:['管理接口','提供管理网口和近端串口，供维护人员接入。'],
  management:['灵衢管理刀片','汇集柜内设备的管理与监测信息。'],
  rackControl:['机柜管理模块','监测电源框与机柜运行状态。'],
  ubCard:['UB 网卡 #','通过 I/O 转换刀片接入灵衢网络。'],
  ioSwitch:['交换板','在 UB 网卡和灵衢互联刀片间转发数据。'],
  riser:['PCIe 转接模组','为 CPU 刀片提供扩展卡的安装与连接位置。'],
  dualPlate:['双芯冷板 #','一块冷板覆盖相邻两颗 950DT，进液和回液共用一条通路。'],
  dimmLoop:['内存冷却条','沿内存组导出热量，接入液冷回路。'],
  transceiver:['800G 光模块','将互联刀片的电信号转换为光信号，接入上联光纤。'],
  passThrough:['穿线口','引导光纤穿过柜体，保护线缆弯折处。'],
  clip:['理线夹','约束光纤束，留出连接器的操作空间。'],
  loom:['上联光纤束','展示部分端口的出纤路径。逐口连接关系见光口配对。'],
  io:['I/O 接口','从 I/O 转换刀片前端接入外部网络。'],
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
  frame950:['金属外框','围绕裸片和堆叠内存，为封装提供机械支撑。'],
  interposer:['中介层','连接两颗计算裸片、两颗 I/O 裸片与四个内存模块。'],
  die:['AI Die # · 计算裸片','点击查看这片裸片上的 18 个 AI Core 和共享单元。'],
  siliconBase:['互连层','连接上方的功能单元，传递数据与控制信号。'],
  coreSite:['AI Core #','点击查看一个 Cube、两个 Vector 和核内存储的布局。'],
  linx:['Linx816 · CPU','执行通用处理任务，与 AI Core 共享片上内存。'],
  d2d:['D2D · 片间互连','传输不同裸片之间的数据。'],
  stars:['STARS · 任务调度','将任务分发给计算单元。'],
  dvpp:['DVPP · 媒体处理','处理图片和视频的编解码及预处理任务。'],
  memIF:['内存接口','向片上内存发送读写请求。'],
  l2Store:['L2 Cache · 共享缓存','缓存多个计算核可复用的数据，减少对片上内存的重复访问。'],
  busIF:['总线接口','连接核内搬运通道和核外共享存储。'],
  scalarUnit:['Scalar # · 标量单元','执行标量运算，计算地址并控制指令流程。'],
  cubeUnit:['Cube · 矩阵乘加','读取 L0A、L0B 的矩阵分块，在 L0C 累加结果。图中的 FP16 分块包含 4,096 次乘加。'],
  vectorUnit:['Vector # · 向量单元','通过寄存器读写对应的 UB，执行逐元素运算和归约。'],
  registers:['Reg # · 寄存器组','保存相应 Vector 正在使用的操作数和运算结果。'],
  ubStore:['UB# · 256 KB','Unified Buffer 暂存向量输入、输出与中间值。两个 UB 合计 512 KB。'],
  l1Store:['L1 · 512 KB','缓存矩阵分块，供 L0A 和 L0B 分次读取。'],
  l0aStore:['L0A · 64 KB','保存 Cube 执行矩阵乘法时的左矩阵分块。'],
  l0bStore:['L0B · 64 KB','保存 Cube 执行矩阵乘法时的右矩阵分块。'],
  l0cStore:['L0C · 256 KB','保存 Cube 多次矩阵乘加得到的部分和。'],
  ioDie:['I/O Die # · 接口裸片','负责计算裸片和封装外设备之间的数据传输。'],
  mem:['堆叠内存 #','HiZQ 2.0 高速片上内存，供计算裸片读写权重和中间结果。'],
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
    const info=selectedView==='ai-core'?['AI Die '+dieIndex()+' · AI Core '+serial(coreIndex)]:
      selectedView==='npu-package'?[activeBlade.code+' · NPU '+serial(selectedNpu)+' · 950DT 封装']:opticalTip(part)
    context.textContent=(info?.[0]??part.context)+(clickable?' ↗':'')
    title.textContent=info?.[1]??part.title
    description.textContent=packageShortcut(part)?part.description+' 双击查看 950DT 封装。':info?.[2]??part.description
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
  return {x:(1.5-col)*.036,y:(row-8.5)*.029}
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
  if(kind==='transceiver'){
    const [,lane,port]=id.match(/^L1\.(\d+) \/ P(\d+)$/)
    return fabricMap.pair(route.mode,route.rack,Number(lane),Number(port))
  }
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
function setViewFill(id){
  // Same luminance, neutral light across the package, dies and individual cores.
  fill.color.setHex(id==='npu-package'||siliconViews.includes(id)?0xe1e1e1:rackFill)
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
  if(selectedView==='optical'&&id!=='optical')syncRouteUrl(null)
  resetExplosion(id)
  selectedView=id;window.__atlas.view=id
  grid.material.opacity=id==='optical'?.12:.65
  optical.hidden=id!=='optical'
  panPixels.set(0,0);applyPan()
  const inner=innerViews.includes(id);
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
  const current=bladeDestination(scene,activeBlade.kind)??(id==='switch-inner'?'network':id)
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
  for(const key of current==='rack'?path:['rack',...path]){
    if(key!=='rack'){
      const sep=document.createElement('span')
      sep.className='path-separator';sep.textContent='/';nav.append(sep)
    }
    const button=document.createElement('button')
    button.textContent=menu.get(key).title
    button.onclick=()=>openMenu(key)
    if(key===current)button.setAttribute('aria-current','location')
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
  const direction={iso:siliconViews.includes(selectedView)?siliconDirection.toArray():[.47,.39,1],front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0]}[angle];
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
  const clickable=exploded||(rack.visible&&!!hit.object.userData.view)||!!edgeForPart(target)||!!partDestination(target)||packageShortcut(target)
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
    if(exploded){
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
  camera.near=Math.max(.02,focusDistance-((selectedView==='npu-package'||siliconViews.includes(selectedView))?.2:5));
  camera.far=focusDistance+65;
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  if(exploded)projectLayerLabels()
  // Rotation can move a part out from under a stationary pointer.
  if(hoveredPart&&damping&&!hoverFrame)hoverFrame=requestAnimationFrame(hover)
  if(unfold||moving||transition||damping||controls.autoRotate)requestRender()
}
camera.position.set(2.4,2.6,4.65);controls.target.set(0,1.16,0);requestRender();
build().catch(error=>{console.error(error);$('loading').querySelector('strong').textContent='模型加载失败';$('load-progress').textContent='请刷新重试：'+error.message;});
