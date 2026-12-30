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
  const item={unit,id,title,base:unit.position.z,homeX:unit.position.x}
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
  const incoming=reportEntry(location.hash)
  if(incoming&&/^https?:$/.test(location.protocol)){
    const url=new URL(location.href)
    url.search=new URLSearchParams(incoming).toString()
    url.hash=''
    history.replaceState(history.state,'',url)
  }
  const params=new URLSearchParams(incoming??location.search)
  if(params.has('trace')){traceRead(params);return selectView('trace',true)}
  if(params.has('cluster')){readFleet(params);return selectView('cluster',true)}
  if(params.has('op')){readOperator(params);return selectView('operators',true)}
  if(params.has('comm')){readCommunication(params);return selectView('communication',true)}
  if(opticalLink(params))return selectView('optical',true)
  const part=Atlas950PartBinding.targetFor('?'+params,'explorer')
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

// Accept the report's entry fragments. Subsequent selection uses V2's query URLs.
function reportEntry(hash){
  const [model,view,name,mode,step]=hash.slice(1).split('/')
  if(!fleetData.catalog.some(c=>c.id===model))return
  if(!view)return {cluster:model}
  if(view==='npu')return {part:'950dt-package'}
  if(view==='split'&&model==='950-1024-16+2')return {link:name,mode:'split'}
  if(view==='trace'&&name==='moe')return {trace:name,mode,step}
  if(view==='run'&&name==='ffn')return {op:'FFN'}
  if(view==='operator'||view==='comm'){
    const names=view==='comm'?Object.keys(collectives.operators):operations.names
    const match=names.find(o=>o.toLowerCase().replace(/[^a-z]/g,'')===name)
    if(match)return view==='comm'?{comm:match,mode}:{op:match}
  }
}
