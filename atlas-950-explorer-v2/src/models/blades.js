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
  const {npus,rows,braces,headerOffset,sinks}=boards.npu
  const covers=group(g,'board-covers')
  for(const {x,z,id} of npus){
    const i=id-1
    const pkg=group(chips,'NPU '+serial(id),x,boards.tray.top,z)
    pkg.userData.part='npu:'+serial(id)
    slab(pkg,'black',0,.003,0,.092,.006,.102)
    slab(pkg,brass,0,.006,0,.086,.002,.096)
    slab(pkg,'iron',0,.009,0,.083,.005,.093)
    slab(pkg,'bevel',0,.013,0,.076,.004,.082)
    lids.setMatrixAt(i,new THREE.Matrix4().makeScale(.068,.002,.074).setPosition(x,-.016,z))
    stamp(pkg,'950DT',0,.0162,0,.054,.015,'top','#20252b')
    stamp(pkg,serial(id),0,.0162,.022,.025,.012,'top','#283038')
    const cap=group(plates,'plate-'+serial(id),x,-.015,z)
    cap.userData.part='plate:'+serial(id)
    slab(cap,brass,0,.0025,0,.089,.005,.115)
    slab(cap,'plate',0,.011,0,.088,.013,.112)
    slab(cap,'bevel',0,.018,0,.076,.003,.1)
    faces.setMatrixAt(i,new THREE.Matrix4().makeScale(.059,.002,.093).setPosition(x,.005,z))
    for(const u of bilateral)for(const v of bilateral)bolt(cap,u*.037,.019,v*.045,'y')
    for(const s of bilateral){
      const fitting=piece(cap,s<0?'inlet':'outlet',serial(id))
      pin(fitting,'iron',0,.024,s*.035,.010,.008)
      pin(fitting,'edge',0,.029,s*.035,.008,.006)
      const dz=z+s*.035
      coolant(plumbing,[[x,.017,dz],[x,.026,dz+s*.005],[x,.029,dz+s*.02],[x,.029,z+s*.086],[x,.021,z+s*headerOffset]],.005,s)
    }
    stamp(cap,'NPU '+serial(id),0,.0212,0,.047,.011,'top','#20252b')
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
      const end=npus[s<0?3:0].x
      straightPipe(plumbing,s,(side+end)/2,.015,row,.006,Math.abs(side-end),'x')
      for(const {x} of npus.slice(0,4))pin(piece(plumbing,'joint','@'+[x,row]),'steel',x,.015,row,.008,.013,'y')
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
  const duct=group(g,'shroud'),shroud=group(g,'cpu-loop'),disks=group(g,'disks')
  duct.userData.part='duct'
  shroud.userData.part='joint'
  for(const {id,x,z} of boards.cpu.cpus){
    const socket=group(chips,'CPU '+serial(id),x,boards.tray.top,z)
    socket.userData.part='cpu:'+serial(id)
    slab(socket,'iron',0,.005,0,.098,.01,.113)
    slab(socket,'edge',0,.011,0,.092,.002,.109)
    const cpu=cpuModel.clone(true)
    const bounds=new THREE.Box3().setFromObject(cpu),scale=.083/Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
    cpu.position.sub(bounds.getCenter(new THREE.Vector3())).multiplyScalar(scale)
    cpu.scale.setScalar(scale);cpu.position.y+=.023;socket.add(cpu)
    for(const u of bilateral)for(const v of bilateral)bolt(socket,u*.042,.014,v*.05,'y')
    const sink=piece(shroud,'cpuSink',serial(id))
    slab(sink,'steel',x,.02,z,.098,.024,.128)
    for(let k=0;k<12;k++)slab(sink,'fins',x+(k-5.5)*.008,.035,z,.002,.007,.119)
  }
  for(const {id,x,z} of boards.cpu.memory){
    const memory=piece(dimms,'dimm',serial(id))
    slab(memory,'dark',x,-.026,z,.007,.01,.206)
    slab(memory,'fins',x,-.002,z,.003,.042,.194)
    slab(memory,'steel',x,.019,z,.003,.001,.193)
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
  for(const {id,x,z} of boards.cpu.fans){
    const fans=piece(fanBank,'fan',serial(id))
    slab(fans,'dark',x,.003,z,.065,.064,.061)
    pin(fans,'steel',x,.003,z+.032,.029,.004,'z')
    pin(fans,'black',x,.003,z+.035,.027,.004,'z')
    for(let j=0;j<5;j++)slab(fans,'iron',x,.003,z+.038,.05,.005,.002,0,0,j*Math.PI/5)
    pin(fans,'steel',x,.003,z+.041,.009,.004,'z')
  }
  for(const {id,x,z} of boards.cpu.drives){
    const drives=piece(disks,'ssd',serial(id))
    slab(drives,'iron',x,-.009,z,.058,.042,.154)
    slab(drives,'steel',x,.012,z,.055,.003,.149)
    stamp(drives,'SSD '+serial(id),x,.014,z,.039,.012,'top')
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
const moduleBase=beveledPlate(.01,.065,.059,.00085)
function switchBlade(lane){
  const unit=group(null,lane.id)
  const g=piece(unit,'switch')
  slab(g,'steel',-.033,0,-.396,.005,.777,.504)
  mountBoard(unit,'L1')
  const covers=group(unit,'board-covers')
  for(const {y,id,z:moduleZ} of boards.fabric.modules){
    const contact=piece(unit,'socket',id)
    // The socket body ends behind the 6 mm face, leaving the mating plane at joinZ.
    slab(contact,'black',0,y-.005,geometry.joinZ-.026,.052,.044,.04)
    slab(contact,brass,0,y-.005,geometry.joinZ-.003,.054,.038,.006)
    for(const side of bilateral){
      solid(contact,socketSide,brass,side*.026,y-.005,-.154,1,1,1)
      bolt(g,side*.028,y-.005,-.152,'x')
    }
    for(const z of [-.234,-.49]){
      const g=piece(covers,'fins','@'+[y,z])
      slab(g,'dark',-.015,y,z,.02,.075,.095)
      for(let k=0;k<12;k++)slab(g,'fins',.005,y+(k-5.5)*.006,z,.026,.002,.092)
    }
    const module=piece(unit,'switchModule',id)
    solid(module,moduleBase,brass,-.018,y,moduleZ,1,1,1)
    slab(module,'steel',-.005,y,moduleZ,.02,.057,.051)
  }
  for(const s of bilateral){
    slab(g,'steel',0,s*.39,-.396,.081,.006,.49)
    grip(g,0,s*.322,-.651,-1,'red',.066)
  }
  slab(g,'iron',0,0,-.641,.096,.783,.018)
  for(const y of [-.304,.304]){
    const g=piece(covers,'fins','@'+y)
    slab(g,'steel',0,y,-.578,.071,.065,.099)
    for(let i=0;i<5;i++)slab(g,'dark',.036,y+(i-2)*.011,-.578,.003,.005,.074)
  }
  for(const y of [-.248,.248])slab(g,brass,0,y,-.651,.074,.003,.002)
  stamp(g,lane.id,0,.257,-.651,.083,.025,'back')
  for(let j=0;j<geometry.ports;j++){
    const g=piece(unit,'port',serial(j+1))
    const {x,y}=l1Socket(j+1)
    slab(g,'edge',x,y,-.652,.035,.022,.013)
    slab(g,'black',x,y,-.659,.029,.017,.007)
    slab(g,brass,x,y-.005,-.663,.024,.002,.002)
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
    mountBoard(tray,'NPU',true)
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
  const rows=blades.filter(b=>b.kind==='NPU')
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
