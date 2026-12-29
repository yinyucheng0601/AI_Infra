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
