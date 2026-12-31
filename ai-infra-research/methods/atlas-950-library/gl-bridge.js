// Installed inside Explorer's ES module in the isolated library preview.
{
 const isolated=new THREE.Group()
 scene.add(isolated)
 let obj,opts,shown,originalDirection
 function clearSample(){
   for(const m of isolated.children){
     if(m.isInstancedMesh)m.dispose()
     if(m.userData.ownsGeometry)m.geometry.dispose()
   }
   isolated.clear()
 }
 // Reuse the source pick index to recover a complete part across material batches.
 function within(m,name){while(m){if(m.name===name)return true;m=m.parent}return false}
 function isolate(kind,root){
   const matches=new Set()
   for(const r of [root,rack]){
     r.updateWorldMatrix(true,true)
     r.traverse(m=>{
       for(const part of partsByMesh.get(m)||[])if(part.kind===kind||['frame','panel-1'].includes(kind)&&within(m,kind))matches.add(part)
     })
     if(matches.size)break
   }
   const preferred={dualPlate:3,npu:5,plate:5,coreSite:29,die:1,podRack:1,podSwitch:1}
   const set=[...matches]
   let picked=set.find(p=>Number(p.id)===preferred[kind])||set[0]
   if(!picked)throw Error('未找到独立网格 · '+kind)
   const parts=['ball','frame','panel-1'].includes(kind)?set:[picked]
   const source=new Map()
   for(const p of parts)for(const {mesh,indices} of p.members){
     if(obj.subset&&!within(mesh,obj.subset))continue
     if(!source.has(mesh))source.set(mesh,[])
     source.get(mesh).push(...indices)
   }
   for(const [m,indices] of source){
     const copy=m.isInstancedMesh?new THREE.InstancedMesh(m.geometry,m.material,indices.length):new THREE.Mesh(m.geometry,m.material)
     // Compact per-instance UVs and port indices along with the transforms.
     for(const [key,attr] of Object.entries(m.geometry.attributes))if(attr.isInstancedBufferAttribute){
       if(copy.geometry===m.geometry){copy.geometry=m.geometry.clone();copy.userData.ownsGeometry=true}
       const a=new attr.array.constructor(attr.itemSize*indices.length)
       indices.forEach((index,i)=>a.set(attr.array.subarray(index*attr.itemSize,(index+1)*attr.itemSize),i*attr.itemSize))
       copy.geometry.setAttribute(key,new THREE.InstancedBufferAttribute(a,attr.itemSize,attr.normalized))
     }
     if(m.isInstancedMesh)indices.forEach((index,i)=>{
       const mat=new THREE.Matrix4();m.getMatrixAt(index,mat);copy.setMatrixAt(i,mat)
       if(m.instanceColor){const c=new THREE.Color();m.getColorAt(index,c);copy.setColorAt(i,c)}
     })
     copy.matrixAutoUpdate=false;copy.matrix.copy(m.matrixWorld)
     copy.castShadow=m.castShadow;copy.receiveShadow=m.receiveShadow
     copy.renderOrder=m.renderOrder
     isolated.add(copy)
   }
   rack.visible=detailRoot.visible=false
   return isolated
 }
 function fit(direction){
   const box=visibleBounds(shown)
   if(box.isEmpty())throw Error('空模型 · '+obj.id)
   const center=box.getCenter(new THREE.Vector3())
   const d=direction.clone().normalize()
   camera.position.copy(center).add(d);camera.lookAt(center)
   const inv=camera.quaternion.clone().invert()
   let radius=.05
   const tan=Math.tan(camera.fov*Math.PI/360)
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
     const v=new THREE.Vector3(x,y,z).sub(center).applyQuaternion(inv)
     radius=Math.max(radius,v.z+Math.max(Math.abs(v.y),Math.abs(v.x)/camera.aspect)*1.15/tan)
   }
   panPixels.set(0,0);applyPan()
   orbitCenter.copy(center);controls.target.copy(center)
   controls.minDistance=Math.max(.025,radius*.1);controls.maxDistance=Math.max(200,radius*6)
   camera.position.copy(center).addScaledVector(d,radius);camera.lookAt(center)
   camera.near=Math.max(.02,radius-((selectedView==='npu-package'||siliconViews.includes(selectedView))?.2:5))
   camera.far=radius+65
   camera.updateProjectionMatrix();controls.update();requestRender()
 }
 const theme=bg=>{scene.background.set(bg);requestRender()}
 // NPU headers include loose joints. On CPU the pipes share a parent with
 // the labelled heat sinks and DIMM rails, so hide only the coolant meshes.
 const hiddenPipes=[]
 function hideBladePipes(){
   detailRoot.traverse(node=>{
     if((node.name==='tubes'||node.userData.coolantSide)&&node.visible){
       hiddenPipes.push(node)
       node.visible=false
     }
   })
   refreshDetailTargets()
 }
 function draw(item,state){
   clearHover();stopInertia();clearSample()
   for(const node of hiddenPipes.splice(0))node.visible=true
   obj=item;opts=state
   coreIndex=29
   activeBlade=blades.find(b=>b.code===(obj.cpu?'C05':'N05'))
   activeSwitch=switches[0]
   if(obj.view==='cluster')Object.assign(fleetState,{id:obj.alt||'950-1024',detail:!!obj.detail,access:!!obj.access,rack:obj.alt?1:16,node:5,chip:5,lane:1,port:1})
   selectView(obj.view,true)
   transition=null
   if(obj.explode&&state.explode){prepareLayers();setSpread(1)}
   if(obj.id==='compute-drawer'||obj.id==='cpu-drawer')hideBladePipes()
   grid.visible=floor.visible=shadowFloor.visible=false
   const root=rack.visible?rack:detailRoot
   shown=obj.kind?isolate(obj.kind,root):root
   originalDirection=camera.position.clone().sub(controls.target)
   if(obj.kind)originalDirection.set(.65,1.2,1)
   if(['psu','power','management','face','opticSource','opticA','opticB','optFrame','grip','io','patch','vent','bay','podDrive','led'].includes(obj.id))originalDirection.set(.33,.38,1)
   if(['port','switch','socket','podFan','podPower','rear','loom','transceiver'].includes(obj.id))originalDirection.set(.64,.45,-1)
   if(['optical','l2-panel'].includes(obj.id))originalDirection.set(.13,.06,1)
   theme(state.bg)
   fit(state.top?new THREE.Vector3(0,1,.0001):originalDirection)
   renderer.shadowMap.needsUpdate=true
 }
 // The library controls navigation. Leave orbit, dolly and pan on the original canvas.
 renderer.domElement.addEventListener('click',e=>e.stopImmediatePropagation(),true)
 renderer.domElement.addEventListener('pointermove',e=>{if(obj?.kind&&!e.buttons)e.stopImmediatePropagation()},true)
 window.addEventListener('keydown',e=>{if(e.key==='Home')e.stopImmediatePropagation()},true)
 new ResizeObserver(()=>{if(shown&&stage.clientWidth&&stage.clientHeight)fit(opts.top?new THREE.Vector3(0,1,.0001):originalDirection)}).observe(stage)
 window.library={lodSource:()=>({THREE,root:shown,camera,renderer,scene,partsByMesh}),draw,theme,metrics:()=>({...renderer.info.render}),measure(){renderer.render(scene,camera);return this.metrics()},get ready(){return !!window.__atlas?.ready},
   getPose:()=>[...camera.position.toArray(),...controls.target.toArray(),...panPixels.toArray()],
   setPose(v){controls.target.fromArray(v,3);camera.position.fromArray(v);panPixels.fromArray(v,6);applyPan();camera.lookAt(controls.target);requestRender()}}
}
