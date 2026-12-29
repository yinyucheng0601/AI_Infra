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
