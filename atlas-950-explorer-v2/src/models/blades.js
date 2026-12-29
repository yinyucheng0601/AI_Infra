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
