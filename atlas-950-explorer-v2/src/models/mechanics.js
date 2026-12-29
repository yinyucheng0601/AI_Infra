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
