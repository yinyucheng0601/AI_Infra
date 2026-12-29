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
