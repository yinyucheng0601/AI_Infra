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
function block(parent,size,position,mat,name){const m=box(...size,mat.clone(),...position);if(name)m.name=name;parent.add(m);return m;}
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
 const gold=new THREE.MeshStandardMaterial({color:0xb19a65,roughness:.38,metalness:.8});
 const black=new THREE.MeshStandardMaterial({color:0x25282b,roughness:.61,metalness:.15});
 // Spread the ceiling reflection so the die stays legible from above, even at 110% hover brightness.
 const silicon=new THREE.MeshPhysicalMaterial({
   color:0x8f969f,roughness:.53,metalness:.36,clearcoat:.12,clearcoatRoughness:.52,
   envMap:scene.environment,envMapIntensity:.31
 });
 // Stacked substrate edges and a dedicated planar UV surface, not the unrelated PCB atlas.
 block(g,[.112,.003,.106],[0,.001,0],substrate);
 block(g,[.111,.0005,.105],[0,.0028,0],gold);
 block(g,[.110,.002,.104],[0,.004,0],substrate);
 const surface=new THREE.Mesh(new THREE.PlaneGeometry(.109,.103),new THREE.MeshStandardMaterial({map:packageMaps.substrate,roughness:.74,metalness:.12}));surface.rotation.x=-Math.PI/2;surface.position.y=.0051;g.add(surface);
 const core=group(g,'core');core.userData.part='die'
 block(core,[.060,.001,.066],[0,.006,0],gold);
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
  block(mem,[.021,.0007,.036],[x,.0058,z],gold);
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
 const balls=new THREE.InstancedMesh(new THREE.SphereGeometry(.00085,6,4),gold.clone(),28*26);index=0;
 for(let row=0;row<26;row++)for(let col=0;col<28;col++){matrix.makeTranslation((col-13.5)*.0037,-.0014,(row-12.5)*.0037);balls.setMatrixAt(index++,matrix);}balls.userData.parts=Array.from({length:balls.count},(_,i)=>'ball:@'+i);g.add(balls);
 for(const x of [-.051,.051])for(const z of [-.047,.047]){
  const dot=new THREE.Mesh(new THREE.CylinderGeometry(.0012,.0012,.0003,12),gold.clone());dot.position.set(x,.0055,z);dot.userData.part='pad:@'+[x,z];g.add(dot);
 }
 stamp(g,'950DT / CONCEPT',0,.0055,.047,.065,.006,'top');
 g.userData.disclosure='Concept package; die, memory-area and contact counts are illustrative.';
 return g;
}

const geometry={"height":2.25,"width":0.6,"depth":1.4,"slotPitch":0.1,"slots":[{"id":"C01","kind":"CPU","index":1,"y":1.88},{"id":"C02","kind":"CPU","index":2,"y":1.78},{"id":"C03","kind":"CPU","index":3,"y":1.68},{"id":"C04","kind":"CPU","index":4,"y":1.58},{"id":"N01","kind":"NPU","index":5,"y":1.48},{"id":"N02","kind":"NPU","index":6,"y":1.38},{"id":"N03","kind":"NPU","index":7,"y":1.28},{"id":"N04","kind":"NPU","index":8,"y":1.18},{"id":"N05","kind":"NPU","index":9,"y":1.08},{"id":"N06","kind":"NPU","index":10,"y":0.98},{"id":"N07","kind":"NPU","index":11,"y":0.88},{"id":"N08","kind":"NPU","index":12,"y":0.78},{"id":"C05","kind":"CPU","index":13,"y":0.68},{"id":"C06","kind":"CPU","index":14,"y":0.58},{"id":"C07","kind":"CPU","index":15,"y":0.48},{"id":"C08","kind":"CPU","index":16,"y":0.38}],"lanes":[{"id":"L1.01","x":-0.15000000000000002},{"id":"L1.02","x":-0.05},{"id":"L1.03","x":0.05},{"id":"L1.04","x":0.15000000000000002}],"joinZ":-0.13,"bladeWidth":0.468,"bladeHeight":0.09,"switchY":1.13,"npuCount":8,"cpuCount":2,"dimms":24,"ports":32,"travel":{"compute":0.69,"network":-0.38,"power":0.3,"patch":-0.24}}
// Repeated metalwork is batched per movable part. One instance matrix per solid.
const unitBox=new THREE.BoxGeometry(1,1,1)
const unitRound=new THREE.CylinderGeometry(1,1,1,16)
const swatches={
  iron:0x202329, black:0x090b0e, dark:0x13161a, steel:0x393e44, edge:0x51585e,
  pale:0x666e75, red:0xb8262c, pcb:0x1c2026, trayBoard:0x171a1f, fins:0x24282f, gold:0x855632,
  brass:0x764226, led:0x444444, plate:0x30353c, bevel:0x444c55
}
const finish=new THREE.MeshStandardMaterial({roughness:.61,metalness:.40,envMapIntensity:.21})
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
  const byGeo=batches.get(g)
  if(!byGeo.has(geo))byGeo.set(geo,[])
  const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz))
  m.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z)
  byGeo.get(geo).push([m,new THREE.Color(swatches[mat]??mat),key])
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
  for(const [g,parts] of batches)for(const [geo,items] of parts){
    const mesh=new THREE.InstancedMesh(geo,finish,items.length)
    mesh.userData.parts=items.map(item=>item[2])
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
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
  pin(g,'steel',x,y,z,.004,.003,axis)
  pin(g,'dark',x,y,z,.0018,.0035,axis)
}
const bilateral=[-1,1]
const serial=n=>String(n).padStart(2,'0')
const tubeBatches=new Map()
// A circuit remains a single pickable mesh, including its straight headers.
const pipeGray=new THREE.MeshStandardMaterial({color:0x444444,metalness:.53,roughness:.60})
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
    for(let i=0;i<4;i++){
      const x=-.078+i*.061
      const bay=piece(g,'bay',serial(i+1))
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
function trayBody(tray){
  for(const s of bilateral){
    const g=piece(tray,'rail','@'+s)
    for(let j=0;j<6;j++){
      const z=.548-.112*j
      slab(g,'dark',s*.234,-.018,z,.002,.01,.059)
      bolt(g,s*.234,-.018,z+.041,'x')
    }
    slab(g,'steel',s*.229,-.015,.25,.01,.053,.752)
    slab(g,'dark',s*.229,.011,.25,.012,.005,.753)
    bolt(g,s*.228,.014,.596,'y');bolt(g,s*.228,.014,-.092,'y')
  }
  slab(piece(tray,'tray'),'steel',0,-.041,.252,.462,.006,.746)
  slab(piece(tray,'board'),'trayBoard',0,-.034,.25,.445,.006,.733)
  for(const x of [-.211,.211])for(const z of [-.07,.22,.58])bolt(tray,x,-.03,z,'y')
}
function blade(slot){
  const g=group(null,slot.id)
  fascia(group(g,'face'),slot)
  trayBody(group(g,'tray'))
  const joints=group(g,'blindmate'),powerPins=group(g,'power-connector'),links=group(g,'network-connectors')
  for(const s of bilateral){
    const power=piece(powerPins,'powerPlug','@'+s)
    for(const [z,r,l,mat] of [[-.105,.014,.027,'steel'],[-.121,.011,.016,'edge'],[-.128,.009,.004,'dark']])
      pin(piece(joints,'coupler',s<0?'供液':'回液'),mat,s*.209,.005,z,r,l,'z')
    slab(power,'black',s*.202,-.024,-.116,.036,.014,.028)
    for(let j=0;j<4;j++)slab(power,'gold',s*.202+(j-1.5)*.008,-.024,-.127,.005,.01,.006)
  }
  for(const {x,id} of geometry.lanes){
    const bus=piece(links,'link',id)
    slab(bus,'dark',x,-.005,geometry.joinZ+.025,.052,.043,.05)
    for(let i=0;i<10;i++)slab(bus,'gold',x+(i-4.5)*.004,-.005,-.128,.002,.025,.004)
    slab(bus,'steel',x,.015,-.107,.05,.004,.043)
  }
  if(slot.kind==='NPU')npuTray(g)
  else cpuTray(g)
  flushParts()
  return g
}

// The eight inserts on each surface share one PBR material and one draw call.
// Grain follows the lid's local X axis so it stays fixed as the camera orbits.
function makeBrushedSilver(){
  const size=512, data=new Uint8Array(size*size*4)
  let seed=950
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296-.5
  }
  for(let y=0;y<size;y++){
    const fine=noise()
    let streak=noise()
    for(let x=0;x<size;x++){
      streak=.94*streak+.32*noise()
      const u=x/size,v=y/size
      const sheen=58*Math.sin(7*u+2*v)+32*Math.sin(15*u+4*v)
      const grain=68*fine+78*streak+14*noise()
      const tone=Math.max(0,Math.min(255,179+sheen+grain))
      const offset=4*(y*size+x)
      data[offset]=data[offset+1]=data[offset+2]=tone
      data[offset+3]=255
    }
  }
  const grain=new THREE.DataTexture(data,size,size)
  grain.generateMipmaps=true
  grain.magFilter=THREE.LinearFilter
  grain.minFilter=THREE.LinearMipmapLinearFilter
  grain.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8)
  grain.needsUpdate=true
  return new THREE.MeshPhysicalMaterial({
    color:0xf3f7ff,map:grain,metalness:.88,roughness:.37,
    anisotropy:.68,anisotropyRotation:Math.PI/2,envMap:scene.environment,envMapIntensity:1.3
  })
}
const silver=makeBrushedSilver()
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
  for(let i=0;i<geometry.npuCount;i++){
    const x=geometry.lanes[i%4].x,z=i<4?.047:.394
    const pkg=group(chips,'NPU '+serial(i+1),x,-.031,z)
    pkg.userData.part='npu:'+serial(i+1)
    slab(pkg,'black',0,.003,0,.092,.006,.102)
    slab(pkg,'gold',0,.006,0,.086,.002,.096)
    slab(pkg,'iron',0,.009,0,.083,.005,.093)
    slab(pkg,'bevel',0,.013,0,.076,.004,.082)
    lids.setMatrixAt(i,new THREE.Matrix4().makeScale(.068,.002,.074).setPosition(x,-.016,z))
    stamp(pkg,'950DT',0,.0162,0,.054,.015,'top','#20252b')
    stamp(pkg,serial(i+1),0,.0162,.022,.025,.012,'top','#283038')
    const cap=group(plates,'plate-'+serial(i+1),x,-.015,z)
    cap.userData.part='plate:'+serial(i+1)
    slab(cap,'brass',0,.0025,0,.089,.005,.115)
    slab(cap,'plate',0,.011,0,.088,.013,.112)
    slab(cap,'bevel',0,.018,0,.076,.003,.1)
    faces.setMatrixAt(i,new THREE.Matrix4().makeScale(.059,.002,.093).setPosition(x,.005,z))
    for(const u of bilateral)for(const v of bilateral)bolt(cap,u*.037,.019,v*.045,'y')
    for(const s of bilateral){
      const fitting=piece(cap,s<0?'inlet':'outlet',serial(i+1))
      pin(fitting,'iron',0,.024,s*.035,.010,.008)
      pin(fitting,'edge',0,.029,s*.035,.008,.006)
      const dz=z+s*.035
      coolant(plumbing,[[x,.017,dz],[x,.026,dz+s*.005],[x,.029,dz+s*.02],[x,.029,z+s*.086],[x,.021,z+s*.094]],.005,s)
    }
    stamp(cap,'NPU '+serial(i+1),0,.0212,0,.047,.011,'top','#20252b')
    for(const s of bilateral){
      const sink=piece(g.getObjectByName('tray'),'fins','@'+[i,s])
      slab(sink,'black',x,-.02,z+s*.079,.087,.022,.025)
      for(let k=0;k<14;k++)slab(sink,'fins',x+(k-6.5)*.006,-.005,z+s*.079,.002,.011,.024)
    }
  }
  for(const s of bilateral){
    const side=s*.209
    coolant(plumbing,[[side,.005,-.092],[side,.012,-.07],[side,.014,-.04],[side,.014,.49]],.0065,s)
    for(const z of [.047,.394]){
      const row=z+s*.094
      straightPipe(plumbing,s,s*.0295,.015,row,.006,.359,'x')
      for(const {x} of geometry.lanes)pin(piece(plumbing,'joint','@'+[x,row]),'steel',x,.015,row,.008,.013,'y')
    }
    for(const z of [-.064,.225,.427])pin(piece(plumbing,'joint','@'+[side,z]),'steel',side,.014,z,.0085,.018,'z')
  }
  for(const z of [.197,.242]){
    const crossbar=piece(g.getObjectByName('tray'),'brace','@'+z)
    slab(crossbar,'iron',0,-.02,z,.404,.018,.026)
    slab(crossbar,'steel',0,-.008,z,.409,.007,.024)
    for(const x of [-.192,-.1,0,.1,.192])bolt(crossbar,x,-.004,z,'y')
  }
  for(const {x} of geometry.lanes){
    const tray=piece(g.getObjectByName('tray'),'fins','@front'+x)
    slab(tray,'iron',x,-.008,.566,.09,.045,.095)
    for(let i=0;i<12;i++)slab(tray,'fins',x+(i-5.5)*.007,.018,.566,.002,.017,.089)
  }
}
function cpuTray(g){
  const chips=group(g,'processor'),dimms=group(g,'memory'),fanBank=group(g,'fans')
  const duct=group(g,'shroud'),shroud=group(g,'cpu-loop'),disks=group(g,'disks')
  duct.userData.part='duct'
  shroud.userData.part='joint'
  for(let i=0;i<geometry.cpuCount;i++){
    const x=(i-.5)*.207
    const socket=group(chips,'CPU '+serial(i+1),x,-.031,.18)
    socket.userData.part='cpu:'+serial(i+1)
    slab(socket,'iron',0,.005,0,.098,.01,.113)
    slab(socket,'edge',0,.011,0,.092,.002,.109)
    const cpu=cpuModel.clone(true)
    const bounds=new THREE.Box3().setFromObject(cpu),scale=.083/Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
    cpu.position.sub(bounds.getCenter(new THREE.Vector3())).multiplyScalar(scale)
    cpu.scale.setScalar(scale);cpu.position.y+=.023;socket.add(cpu)
    for(const u of bilateral)for(const v of bilateral)bolt(socket,u*.042,.014,v*.05,'y')
    for(const s of bilateral){
      const dimmsPerBank=geometry.dimms/geometry.cpuCount/2
      for(let j=0;j<dimmsPerBank;j++){
        const dx=x+s*(.057+j*.008)
        const memory=piece(dimms,'dimm',serial((i*2+(s>0?1:0))*dimmsPerBank+j+1))
        slab(memory,'dark',dx,-.026,.181,.007,.01,.206)
        slab(memory,'fins',dx,-.002,.181,.003,.042,.194)
        slab(memory,'steel',dx,.019,.181,.003,.001,.193)
        for(const dz of [-.098,.098])slab(memory,'pale',dx,-.009,.181+dz,.005,.03,.006)
      }
    }
    const sink=piece(shroud,'cpuSink',serial(i+1))
    slab(sink,'steel',x,.02,.18,.098,.024,.128)
    for(let k=0;k<12;k++)slab(sink,'fins',x+(k-5.5)*.008,.035,.18,.002,.007,.119)
  }
  for(const s of bilateral){
    coolant(shroud,[[s*.209,.005,-.093],[s*.209,.02,-.04],[s*.209,.022,.034],[s*.14,.021,.04],[s*.105,.027,.114]],.006,s)
    pin(shroud,'edge',s*.105,.029,.116,.009,.016,'y')
  }
  coolant(shroud,[[-.105,.029,.242],[-.084,.032,.299],[.084,.032,.299],[.105,.029,.242]],.005,1)
  for(let i=0;i<6;i++){
    const fans=piece(fanBank,'fan',serial(i+1))
    const x=(i-2.5)*.069
    slab(fans,'dark',x,.003,.363,.065,.064,.061)
    pin(fans,'steel',x,.003,.395,.029,.004,'z')
    pin(fans,'black',x,.003,.398,.027,.004,'z')
    for(let j=0;j<5;j++)slab(fans,'iron',x,.003,.401,.05,.005,.002,0,0,j*Math.PI/5)
    pin(fans,'steel',x,.003,.404,.009,.004,'z')
  }
  for(let j=0;j<4;j++){
    const drives=piece(disks,'ssd',serial(j+1))
    const x=-.078+j*.061
    slab(drives,'iron',x,-.009,.547,.058,.042,.154)
    slab(drives,'steel',x,.012,.547,.055,.003,.149)
    stamp(drives,'SSD '+serial(j+1),x,.014,.547,.039,.012,'top')
  }
  slab(duct,'iron',0,.039,.358,.422,.005,.108)
  for(const s of bilateral)slab(duct,'iron',s*.21,.005,.358,.004,.067,.11)
}
function switchBlade(lane){
  const unit=group(null,lane.id)
  const g=piece(unit,'switch')
  slab(g,'steel',-.033,0,-.396,.005,.777,.504)
  slab(g,'pcb',-.026,0,-.394,.006,.755,.495)
  for(const slot of geometry.slots.filter(s=>s.kind==='NPU')){
    const y=slot.y-geometry.switchY
    const contact=piece(unit,'socket',slot.id)
    slab(contact,'black',0,y-.005,geometry.joinZ-.023,.052,.044,.046)
    slab(contact,'gold',0,y-.005,geometry.joinZ-.003,.054,.038,.006)
    for(const side of bilateral){
      slab(contact,'brass',side*.026,y-.005,-.154,.004,.026,.04)
      bolt(g,side*.028,y-.005,-.152,'x')
    }
    for(const z of [-.234,-.49]){
      const g=piece(unit,'fins','@'+[y,z])
      slab(g,'dark',-.015,y,z,.02,.075,.095)
      for(let k=0;k<12;k++)slab(g,'fins',.005,y+(k-5.5)*.006,z,.026,.002,.092)
    }
    const module=piece(unit,'switchModule',slot.id)
    slab(module,'brass',-.018,y,-.36,.01,.065,.059)
    slab(module,'steel',-.005,y,-.36,.02,.057,.051)
  }
  for(const s of bilateral){
    slab(g,'steel',0,s*.39,-.396,.081,.006,.49)
    grip(g,0,s*.322,-.651,-1,'red',.066)
  }
  slab(g,'iron',0,0,-.641,.096,.783,.018)
  for(const y of [-.304,.304]){
    const g=piece(unit,'fins','@'+y)
    slab(g,'steel',0,y,-.578,.071,.065,.099)
    for(let i=0;i<5;i++)slab(g,'dark',.036,y+(i-2)*.011,-.578,.003,.005,.074)
  }
  for(const y of [-.248,.248])slab(g,'brass',0,y,-.651,.074,.003,.002)
  stamp(g,lane.id,0,.257,-.651,.083,.025,'back')
  for(let j=0;j<geometry.ports;j++){
    const g=piece(unit,'port',serial(j+1))
    const x=(j%2-.5)*.039,y=(Math.floor(j/2)-7.5)*.029
    slab(g,'edge',x,y,-.652,.035,.022,.013)
    slab(g,'black',x,y,-.659,.029,.017,.007)
    slab(g,'gold',x,y-.005,-.663,.024,.002,.002)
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
    slab(tray,'trayBoard',0,-.034,-.006,.445,.006,.222)
    tray.add(b.unit.getObjectByName('network-connectors').clone())
    tray.add(b.unit.getObjectByName('blindmate').clone())
    for(const {x,id} of geometry.lanes){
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
      const plugs=faces(board.getObjectByName(b.code).getObjectByName('network-connectors'),.052,.043,-1)
      for(const sw of switches){
        const sockets=faces(board.getObjectByName(sw.code),.054,.038,1)
        const pairs=plugs.filter(plug=>sockets.some(socket=>closeEnough(socket,plug)))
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
    slab(powerGroup,'brass',s*.255,1.103,-.237,.025,1.99,.015)
    for(const {y,id} of geometry.slots){
      straightPipe(coolingGroup,s,s*.2335,y+.005,-.167,.007,.049,'x')
      const joint=piece(coolingGroup,'joint',id+(s<0?' 供液':' 回液'))
      pin(joint,'edge',s*.209,y+.005,-.151,.009,.042,'z')
      pin(joint,'steel',s*.209,y+.005,-.136,.013,.012,'z')
      slab(powerGroup,'brass',s*.228,y-.024,-.237,.057,.009,.017)
      slab(powerGroup,'brass',s*.202,y-.024,-.183,.022,.009,.106)
    }
    slab(powerGroup,'brass',s*.253,.225,-.16,.022,.034,.183)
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
    slab(supplyUnit,'gold',x,0,-.063,.053,.051,.015)
  }
  slab(piece(powerGroup,'power'),'iron',0,.224,-.413,.48,.151,.509)
  grille(powerGroup,0,.224,-.668,.45,.13,'back')
  slab(powerGroup,'brass',0,.224,-.106,.504,.036,.07)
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
  indexParts(rack)
  loaded=true;$('loading').classList.add('done')
  window.__atlas={ready:true,view:'rack',layout:[n.length,n[0].unit.getObjectByName('chip-lids').count],
    contacts,geometry:geometry.slots.map(s=>s.id),network:switches.map(b=>b.code),
    get pulled(){return popItems.filter(p=>Math.abs(p.unit.position.z-p.base)>.001).map(p=>p.code||p.id)}}
  selectView(Atlas950PartBinding.targetFor(location.search,'explorer')??'rack',true)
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
    const low=m.clone();low.color.multiplyScalar(.24)
    if(m.userData.vent)low.onBeforeCompile=m.onBeforeCompile
    muted.set(m,low)
  }
  return muted.get(m)
}
function inspect(item,id){
  if(!detailClones.has(item))detailClones.set(item,item.unit.clone())
  const g=detailClones.get(item)
  const selected=inspectionGroups[id]
  for(const part of g.children){
    part.visible=!(['shroud','cpu-loop'].includes(part.name)&&id!=='airflow-shroud')&&!(part.name==='coldplate'&&id==='npu')
    part.traverse(mesh=>{
      if(!mesh.isMesh)return
      mesh.normalMaterial??=mesh.material
      const low=selected&&part.name!==selected&&!(selected==='shroud'&&part.name==='cpu-loop')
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
  const object=id==='npu-package'?npuAssembly:id==='orthogonal'?singleOrthogonal:
    id==='switch-inner'?inspect(activeSwitch,id):inspect(activeBlade,id)
  detailRoot.visible=true
  const {bounds}=placeDetail(object)
  grid.position.y=.8-bounds.getSize(new THREE.Vector3()).y/2-.035
  const part=object.children.find(p=>p.name===inspectionGroups[id])
  const target=part?visibleBounds(part).getCenter(new THREE.Vector3()).toArray():detailRoot.position.toArray()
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
  face:['刀片前面板','标明刀片的类型和槽位编号，方便从机柜正面定位。'],
  grip:['抽拉把手','握住两侧把手，沿导轨抽出或推入模块。'],
  led:['状态指示灯','用于显示设备状态。这里没有接入实时信号。'],
  vent:['通风格栅','让空气通过面板，帮助内部器件散热。'],
  bay:['硬盘托架','固定硬盘，便于从前面板抽取和更换。'],
  bolt:['固定螺钉','将部件锁紧在安装面上，防止松动。'],
  rail:['刀片侧轨','沿机柜导轨滑动，帮助刀片对准后部接口。'],
  tray:['刀片托盘','承托主板和散热组件，方便整片抽出维护。'],
  board:['主板','承载板上器件，连接供电和数据信号。'],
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
          scope.parts.set(tag,{context:scope.name,title,description,members:[]})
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
    context.textContent=part.context+(clickable?' ↗':'')
    title.textContent=part.title
    description.textContent=part.description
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
 ['rack','计算机柜'],['compute','计算刀片'],['inner','Inner'],['npu','NPU 模组'],['npu-package','950DT 封装示意'],['coldplate','液冷冷板'],['blindmate','浮动盲插接口'],['disks','Disks'],['cpu','CPU（示意）'],['ram','DRAM'],['power-connector','Power Connector'],['network-connectors','Network Connectors'],['fans','Fans'],['airflow-shroud','Airflow Shroud'],['network','灵衢互联'],['switch-inner','Inner'],['orthogonal','正交对接示意'],['cooling','液冷系统'],['power','供电系统'],['patch','配线面板']
].map(([id,title])=>[id,{title}]));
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
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;applyPan();requestRender();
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
  selectedView=id;window.__atlas.view=id
  panPixels.set(0,0);applyPan()
  const inner=innerViews.includes(id);
  setDetailLighting(inner||['switch-inner','orthogonal'].includes(id));

  document.querySelectorAll('[data-parent]').forEach(b=>{b.hidden=b.dataset.parent==='compute'?!(['compute',...innerViews].includes(id)):b.dataset.parent==='inner'?!inner:!['network','switch-inner','orthogonal'].includes(id);});
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===id);b.setAttribute('aria-current',String(b.dataset.view===id));});
  $('crumb').textContent=inner?'计算节点 / Inner'+(id==='inner'?'':' / '+views[id].title):['switch-inner','orthogonal'].includes(id)?'灵衢互联 / Inner':views[id].title;
  syncNavigation(id);
  clearDetail();detailRoot.visible=false;rack.visible=!inner&&!['switch-inner','orthogonal'].includes(id);
  setScene(id,immediate)
  // Include occluders so a pipe behind a solid part cannot be highlighted.
  detailTargets.length=0
  detailRoot.traverseVisible(o=>{if(o.isMesh)detailTargets.push(o)})
  if(detailRoot.visible)indexParts(detailRoot.children[0])
  bladeNav(id)
}

function syncNavigation(id){
  const inner=innerViews.includes(id);
  const parent=inner?'compute':['switch-inner','orthogonal'].includes(id)?'network':id;

  const path=id==='rack'?['rack']:inner?['rack','compute','inner',...(id==='inner'?[]:[id])]:['switch-inner','orthogonal'].includes(id)?['rack','network',id]:['rack',id];
  $('path-nav').replaceChildren();
  path.forEach((key,i)=>{if(i){const sep=document.createElement('span');sep.className='path-separator';sep.textContent='/';$('path-nav').append(sep);}const b=document.createElement('button');b.textContent=views[key].title;b.onclick=()=>selectView(key);if(i===path.length-1)b.setAttribute('aria-current','location');$('path-nav').append(b);});
  // Keep the legacy breadcrumb target available for the next scene change.
  const crumb=document.createElement('span');crumb.id='crumb';crumb.hidden=true;$('path-nav').append(crumb);

  document.querySelectorAll('#navigation [data-view]:not([data-parent])').forEach(b=>{b.classList.toggle('active',b.dataset.view===parent);b.setAttribute('aria-current',b.dataset.view===parent?'true':'false');});
  document.querySelectorAll('#navigation [data-view=inner],#navigation [data-view=switch-inner]').forEach(b=>b.querySelector('span').textContent=(inner||['switch-inner','orthogonal'].includes(id))?'内部结构 · Inner':'查看内部 · Inner');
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
$('options-reset').onclick=()=>{$('show-grid').checked=true;$('show-shell').checked=true;grid.visible=true;selectView('rack');};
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
  const network=['network','switch-inner','orthogonal'].includes(selectedView);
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
  const clickable=rack.visible&&!!hit.object.userData.view
  const target=partsByMesh.get(hit.object)?.[hit.instanceId??0]
  if(!target)return clearHover()
  showPart(target,clickable)
  renderer.domElement.style.cursor=clickable?'pointer':'grab'
  placeHint(hoverEvent)
}
renderer.domElement.addEventListener('pointerdown',e=>{clearHover();pointerStart=[e.clientX,e.clientY]})
renderer.domElement.addEventListener('pointerup',e=>{
  if(pointerStart&&Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])<5&&rack.visible){
    const h=hitAt(e);if(h?.object.userData.view)chooseHit(h)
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
renderer.domElement.addEventListener('webglcontextrestored',requestRender)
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
