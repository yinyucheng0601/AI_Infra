import {gray,bladePart,bladePaint,packageSurface} from './lod-palette.mjs'
// Build a reusable, single-material mesh in the native model coordinate system.
// Preserve the source instances' transforms. Never modify native buffers.
function solids({THREE:T,root,partsByMesh},entry,dark){
 const rows=[]
 const pkg=packageSurface(dark)
 const surfaces={die:pkg.chip,ioDie:pkg.chip,mem:pkg.memory,interposer:pkg.board,substrate:pkg.board,frame950:pkg.rim}
 root.updateWorldMatrix(true,true)
 root.traverseVisible(m=>{
  if(!m.isMesh)return
  const g=m.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  for(let i=0;i<(m.isInstancedMesh?m.count:1);i++){
   const matrix=new T.Matrix4()
   if(m.isInstancedMesh)m.getMatrixAt(i,matrix)
   matrix.premultiply(m.matrixWorld)
   const size=g.boundingBox.getSize(new T.Vector3()).multiply(new T.Vector3().setFromMatrixScale(matrix))
   const [a,b]=size.toArray().map(Math.abs).sort((x,y)=>y-x)
   if(!b)continue
   const kind=entry.kind||partsByMesh.get(m)?.[i]?.kind||m.userData.part?.split(':')[0]
   const c=m.material.color?.clone()||new T.Color(0x85888c)
   if(m.instanceColor)m.getColorAt(i,c)
   if(kind==='board')c.set(gray.board)
   if(kind==='roof')c.setHex(0x737982)
   if(kind==='shell')c.setHex(0x454a50)
   const plane=g.type==='PlaneGeometry'
   if(plane&&m.material.map){
    if(m.material.transparent)return // text decals
    const ink={cubeUnit:0xdedede,vectorUnit:0xaaaaaa,die:0xd6d6d6,ioDie:0xbbbbbb,coreSite:0xaaaaaa,plate:0xdadcdc,mem:0x707070,vent:0x27292b,interposer:0x242529,linx:0x53565a,board:0x45484c}
    c.setHex(ink[kind]??0x52565a)
   }
   const paint=bladePart(entry.id)&&bladePaint(kind,c,dark)
   if(paint)c.set(paint)
   else if(surfaces[kind])c.set(surfaces[kind])
   rows.push({g,matrix,c,kind,part:partsByMesh.get(m)?.[i],a,b,area:a*b})
  }
 })
 return rows.sort((a,b)=>b.area-a.area)
}
// Reduce curved surfaces by welding nearby vertices on a local grid. Normalise
// axes independently so the two sides of a thin shell never collapse together.
// A long, narrow tube would collapse on a regular grid. Decimate rings
// along its centreline instead. Merged headers keep their original end caps.
function pipe(g,kind,level){
 const p=g.attributes.position,points=[],indices=[]
 const loom=kind==='loom',radial=loom?6:8,n=g.type==='TubeGeometry'?72:loom?24:32
 const span=(n+1)*(radial+1)
 const count=g.type==='TubeGeometry'?1:loom?p.count/span:(p.count-200)/span
 if(!Number.isInteger(count)||count<1)return null
 const read=i=>[p.getX(i),p.getY(i),p.getZ(i)]
 const stride=level===1?4:8
 for(let i=0;i<count;i++){
   const offset=i*span
   for(let ring=0;ring<=n;ring+=stride){
    const base=points.length
    for(let j=0;j<4;j++){
     points.push(read(offset+ring*(radial+1)+Math.round(j*radial/4)))
     if(!ring)continue
     const a=base+j,b=base+(j+1)%4
     indices.push(a-4,b-4,a,b-4,b,a)
    }
   }
 }
 const start=count*span
 if(p.count>start){
   for(let j=start;j<p.count;j++)points.push(read(j))
   const delta=points.length-p.count
   for(const i of g.index.array)if(i>=start)indices.push(i+delta)
 }
 return {points,indices}
}
function simplify(g,level,kind){
 if(['supply','return','loom','fiber'].includes(kind)&&g.attributes.position.count>250){
  const result=pipe(g,kind,level)
  if(result)return result
 }
 const p=g.attributes.position,index=g.index?.array,n=index?.length??p.count
 const grid=n<=108?0:g.type==='CylinderGeometry'?(level===1?3:2):level===1?14:5
 const points=[],indices=[],bins=new Map(),lookup=[]
 const {min,max}=g.boundingBox
 const cell=(v,a,b)=>Math.round((v-a)*grid/(b-a||1))
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const key=grid?[cell(x,min.x,max.x),cell(y,min.y,max.y),cell(z,min.z,max.z)].join():i
  if(!bins.has(key)){bins.set(key,points.length);points.push([0,0,0,0])}
  const k=lookup[i]=bins.get(key),s=points[k]
  s[0]+=x;s[1]+=y;s[2]+=z;s[3]++
 }
 const seen=new Set()
 for(let i=0;i<n;i+=3){
  const a=lookup[index?index[i]:i],b=lookup[index?index[i+1]:i+1],c=lookup[index?index[i+2]:i+2]
  if(a===b||b===c||a===c)continue
  const key=[a,b,c].sort((x,y)=>x-y).join()
  if(seen.has(key))continue
  seen.add(key);indices.push(a,b,c)
 }
 return {points:points.map(([x,y,z,k])=>[x/k,y/k,z/k]),indices}
}
const stack=new Set('die ioDie mem coreSite linx stars memIF l2Store d2d dvpp vectorUnit cubeUnit scalarUnit registers ubStore busIF l1Store l0aStore l0bStore l0cStore siliconBase module-base dualPlate cpuSink'.split(' '))
// Merge parallel layers of a chip into a single cuboid with its top colour.
// Use native pick records to keep physically distinct sites separate.
function combineLayers(T,rows){
 const groups=new Map(),output=[],box=new T.BoxGeometry(1,1,1)
 box.computeBoundingBox()
 for(const row of rows){
  if(!stack.has(row.kind)){output.push(row);continue}
  const key=row.part??row.kind
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(row)
 }
 for(const group of groups.values()){
   const bounds=new T.Box3()
   for(const r of group)bounds.union(r.g.boundingBox.clone().applyMatrix4(r.matrix))
   const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
   if(group[0].part){size.x*=.966;size.z*=.966}
   const first=group[0],face=group.find(r=>r.g.type==='PlaneGeometry')
   const c=face?.c||group.at(-1).c
   output.push({...first,g:box,c,matrix:new T.Matrix4().makeScale(...size.toArray()).setPosition(center)})
 }
 return output
}
function reduce(T,rows,entry,level){
 const max=rows[0].area,near=level===1
 const id=entry.id
 if(id==='ball')return rows.filter((_,i)=>i%(near?3:11)===0)
 if(id==='compute-cabinet'){
  // Preserve all front slots. Sorting by area alone would keep interior
  // shelves in preference to the visible faceplates.
  return rows.filter(({kind,area,g})=>{
   const r=area/max
   if(['roof','shell','plinth','post','rear','nameplate','power','patch','management','face','blank','switch'].includes(kind))return r>(near?.001:.017)
   if(kind==='grip')return near&&g.type==='CylinderGeometry'
   return near&&['psu','vent','bay','rackControl'].includes(kind)&&r>.001
  })
 }
 if(id==='cluster'||id==='fabric'){
   return rows.filter(({area,kind,g})=>{
     if(kind==='podCable')return id==='fabric'||near
     return area/max>(near?.012:.25)&&g.type!=='PlaneGeometry'
   })
 }
 if(id==='optical'||id==='l2-panel'){
  // The instanced numbered faces have a native cell attribute. Keep one
  // plane per port instead of instantiating the tiny socket housings.
  return rows.filter(({kind,g,area})=>g.attributes.cell||kind==='fiber'||area/max>(near?.01:.04))
 }
 if(id==='lingqu'){
  const chosen=new Set()
  return rows.filter(({kind,part,area})=>{
   if(['socket','switchModule','port'].includes(kind)){
    if(chosen.has(part))return false
    chosen.add(part)
    return true
   }
   return area/max>(near?.0012:.017)
  })
 }
 const threshold=near?.0012:.017
 // Fin footings and blades share the same pick key. In the middle view
 // keep a sparse set of raised ribs on every footing. Drop this entire
 // small assembly at distance rather than leaving a row of dark slots.
 const fins=new Map()
 const kept=rows.filter(({area,kind,g,part})=>{
   if(id==='compute-drawer'&&kind==='fins'){
    const front=part.id.startsWith('@front')
    if(!near)return front&&area>max*.017
    if(area>max*.002)return true
    const index=fins.get(part)||0
    fins.set(part,index+1)
    return index%3===1
   }
   if(kind==='fiber')return true
   if(kind==='link'&&['compute-drawer','cpu-drawer'].includes(id))return area>max*.006
   if(['podNode','podRack','podSwitch'].includes(id))return area>=max*(near?.003:.012)
   if(stack.has(kind)&&area<max*.02&&g.type==='BoxGeometry'&&entry.kind)return false
   return area>=max*threshold
 })
 const candidates=near?kept:combineLayers(T,kept)
 if(!near&&entry.kind&&['fins','podSlot','dimmLoop','link','busbar','ioSwitch','podDrive'].includes(id)){
  return candidates.filter((_,i)=>i===0||i%3===1)
 }
 if(id==='compute-drawer'&&near)return candidates
 return candidates.slice(0,near?350:96)
}
export function makeMeshes(source,entry,dark=true){
 const {THREE:T}=source,rows=solids(source,entry,dark)
 if(!rows.length)throw Error('空几何 '+entry.id)
 return [1,2].map(level=>{
  const positions=[],colors=[],indices=[],cache=new Map(),v=new T.Vector3()
  const selected=reduce(T,rows,entry,level)
  for(const {g,matrix,c,kind} of selected){
   if(!cache.has(g))cache.set(g,simplify(g,level,kind))
   const geom=cache.get(g),offset=positions.length/3
   const color=c.clone()
   if(g.attributes.cell)color.setHex(0x888e95)
   if(kind==='socket'&&entry.id==='lingqu')color.setHex(0xa2a9b1)
   if(kind==='face'&&entry.id==='compute-cabinet')color.setHex(0x747b81)
   if(kind==='podSwitch')color.set(gray.rail)
   for(let i=0;i<geom.points.length;i++){
    v.fromArray(geom.points[i]).applyMatrix4(matrix)
    positions.push(v.x,v.y,v.z);colors.push(color.r,color.g,color.b)
   }
   for(const i of geom.indices)indices.push(offset+i)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  const material=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide,toneMapped:false})
  return new T.Mesh(geo,material)
 })
}
export function glViews(source,entry,hosts,dark){
 const {THREE:T,camera}=source
 const meshes=makeMeshes(source,entry,dark)
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 const scene=new T.Scene()
 scene.add(new T.AmbientLight(0xffffff,1.32))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const views=hosts.map((host,i)=>{
  const canvas=document.createElement('canvas')
  host.replaceChildren(canvas)
  const mesh=meshes[i]
  // Geometry is fixed in world space. Keep a small static shadow map
  // per detail level, reused for orbit/zoom and density snapshots.
  mesh.geometry.computeBoundingSphere()
  const {center,radius:r}=mesh.geometry.boundingSphere
  const key=new T.DirectionalLight(0xffffff,2.24)
  key.position.set(4,9,5).setLength(3*r).add(center)
  key.target.position.copy(center)
  key.castShadow=mesh.castShadow=mesh.receiveShadow=true
  key.shadow.mapSize.set(256,256)
  Object.assign(key.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:r,far:5*r})
  key.shadow.camera.updateProjectionMatrix()
  Object.assign(key.shadow,{intensity:.58,radius:3,bias:-.001,normalBias:r*.002,autoUpdate:false,needsUpdate:true})
  return {canvas,mesh,key,triangles:mesh.geometry.index.count/3}
 })
 function update(){
  const dpr=Math.min(devicePixelRatio,2)
  const w=Math.round(hosts[0].clientWidth*dpr),h=Math.round(hosts[0].clientHeight*dpr)
  if(!w||!h)return
  if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false)
  for(const {canvas,mesh,key} of views){
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   scene.add(mesh,key,key.target);renderer.render(scene,camera);scene.remove(mesh,key,key.target)
   const ctx=canvas.getContext('2d')
   ctx.shadowColor=dark?'rgba(0,0,0,.29)':'rgba(0,0,0,.17)'
   ctx.shadowBlur=Math.min(w,h)*.018;ctx.shadowOffsetY=ctx.shadowBlur*.45
   ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0)
  }
 }
 function dispose(){
  for(const {key} of views)key.shadow.dispose()
  for(const m of meshes){m.geometry.dispose();m.material.dispose()}
  renderer.dispose();renderer.forceContextLoss()
 }
 update()
 return {views,update,dispose}
}
