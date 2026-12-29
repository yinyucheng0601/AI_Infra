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
  const bases=group(chips,'npu-bases'),tops=group(chips,'npu-tops'),blocks=group(plates,'cold-blocks')
  const lids=silverInserts(tops,'chip-lids'),faces=silverInserts(blocks,'plate-faces')
  const {npus,rows,braces,headerOffset,sinks}=boards.npu
  const covers=group(g,'board-covers')
  for(const {x,z,id} of npus){
    const i=id-1
    // Batch all eight packages per tray while retaining per-instance hover IDs.
    const pkg=piece(bases,'npu',serial(id)),lid=piece(tops,'npu',serial(id)),top=boards.tray.top
    slab(pkg,'black',x,top+.003,z,.092,.006,.102)
    slab(pkg,brass,x,top+.006,z,.086,.002,.096)
    slab(pkg,'iron',x,top+.009,z,.083,.005,.093)
    slab(pkg,'bevel',x,top+.013,z,.076,.004,.082)
    lids.setMatrixAt(i,new THREE.Matrix4().makeScale(.068,.002,.074).setPosition(x,-.016,z))
    stamp(lid,'950DT',x,top+.0162,z,.054,.015,'top','#20252b')
    stamp(lid,serial(id),x,top+.0162,z+.022,.025,.012,'top','#283038')
    // One continuous dual-site cold plate per adjacent pair; the two
    // inspection windows keep their individual NPU IDs for drilling down.
    const cap=piece(blocks,'plate',serial(id)),left=id%2===1
    if(left){
      const pair=piece(blocks,'dualPlate',serial((id+1)/2))
      slab(pair,brass,x+.05,-.0125,z,.19,.005,.115)
      slab(pair,'plate',x+.05,-.004,z,.189,.013,.112)
      slab(pair,'bevel',x+.05,.002,z,.18,.003,.102)
      for(const u of bilateral)for(const v of bilateral)bolt(pair,x+.05+u*.085,.005,z+v*.045,'y')
      for(const v of bilateral)bolt(pair,x+.05,.005,z+v*.045,'y')
    }
    faces.setMatrixAt(i,new THREE.Matrix4().makeScale(.073,.002,.09).setPosition(x,.005,z))
    stamp(cap,'NPU '+serial(id),x,.0062,z,.049,.018,'top','#20252b')
    const side=left?-1:1,dz=z+side*.034
    const fitting=piece(blocks,left?'inlet':'outlet',serial(id))
    pin(fitting,'iron',x,.014,dz,.010,.016)
    pin(fitting,'edge',x,.023,dz,.008,.006)
    coolant(plumbing,[[x,.024,dz],[x,.033,dz+side*.012],[x,.034,z+side*.071],
      [x,.028,z+side*.088],[x,.015,z+side*headerOffset]],.0055,side)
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
      const end=npus[s<0?2:1].x
      straightPipe(plumbing,s,(side+end)/2,.015,row,.006,Math.abs(side-end),'x')
      for(const {x} of npus.slice(0,4).filter(p=>p.col%2===(s<0?1:0)))pin(piece(plumbing,'joint','@'+[x,row]),'steel',x,.015,row,.008,.013,'y')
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
  const processors=group(chips,'cpu-caps'),mounts=group(chips,'cpu-mounts')
  const duct=group(g,'shroud'),shroud=group(g,'cpu-loop'),disks=group(g,'disks')
  duct.userData.part='duct'
  shroud.userData.part='joint'
  for(const {id,x,z} of boards.cpu.cpus){
    const socket=group(mounts,'CPU '+serial(id),x,boards.tray.top,z)
    socket.userData.part='cpu:'+serial(id)
    slab(socket,'iron',0,.005,0,.098,.01,.113)
    slab(socket,'edge',0,.011,0,.092,.002,.109)
    const cpu=cpuModel.clone(true)
    const bounds=new THREE.Box3().setFromObject(cpu),scale=.083/Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
    cpu.position.sub(bounds.getCenter(new THREE.Vector3())).multiplyScalar(scale)
    cpu.scale.setScalar(scale);cpu.position.y+=.023
    const processor=group(processors,'CPU package '+serial(id),x,boards.tray.top,z)
    processor.userData.part=socket.userData.part
    processor.add(cpu)
    for(const u of bilateral)for(const v of bilateral)bolt(socket,u*.042,.014,v*.05,'y')
    const sink=piece(shroud,'cpuSink',serial(id))
    slab(sink,'plate',x,.013,z,.094,.018,.128)
    slab(sink,'steel',x,.024,z,.085,.005,.12)
    for(const u of bilateral)for(const v of bilateral)bolt(sink,x+u*.039,.028,z+v*.048,'y')
    stamp(sink,'CPU '+serial(id),x,.027,z,.044,.012,'top')
    for(const side of bilateral){
      const rail=piece(shroud,'dimmLoop',serial(id)+(side<0?' A':' B'))
      const dx=x+side*.077
      slab(rail,'steel',dx,.024,z,.044,.007,.195)
      for(let k=-2;k<=2;k++)slab(rail,'edge',dx+k*.008,.028,z,.003,.002,.19)
      coolant(shroud,[[x+side*.037,.021,z-.043],[dx,.032,z-.071],[dx,.032,z+.071],[x+side*.037,.021,z+.043]],.003,side)
    }
  }
  for(const {id,x,z} of boards.cpu.memory){
    const memory=piece(dimms,'dimm',serial(id))
    slab(memory,'dark',x,-.026,z,.007,.01,.206)
    slab(memory,'fins',x,-.002,z,.003,.042,.194)
    slab(memory,'edge',x,.019,z,.003,.001,.193)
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
  const rotors=group(fanBank,'rotors')
  rotors.scale.y=1/geometry.bladeScale
  for(const {id,x,z} of boards.cpu.fans){
    const fans=piece(fanBank,'fan',serial(id))
    slab(fans,'dark',x,.003,z,.065,.064,.061)
    // A circular rotor in a thin chassis uses the physical height of the bay.
    for(const side of bilateral){
      const rotor=piece(rotors,'fan',serial(id)),cx=x+side*.016,cy=.003*geometry.bladeScale,cz=z+.032
      pin(rotor,'steel',cx,cy,cz,.015,.002,'z')
      pin(rotor,'black',cx,cy,cz+.0015,.014,.002,'z')
      for(let j=0;j<5;j++)slab(rotor,'iron',cx,cy,cz+.003,.026,.002,.001,0,0,j*Math.PI/5)
      pin(rotor,'steel',cx,cy,cz+.004,.004,.002,'z')
    }
  }
  for(const {id,x,z} of boards.cpu.drives){
    const drives=piece(disks,'ssd',serial(id))
    slab(drives,'iron',x,-.009,z,.058,.042,.154)
    slab(drives,'steel',x,.012,z,.055,.003,.149)
    stamp(drives,'SSD '+serial(id),x,.014,z,.039,.012,'top')
  }
  for(const side of bilateral){
    const riser=piece(disks,'riser',side<0?'A':'B')
    slab(riser,'rail',side*.167,-.006,.54,.073,.05,.15)
    slab(riser,'steel',side*.167,.02,.54,.074,.004,.147)
    for(let i=-3;i<=3;i++)slab(riser,'dark',side*.167+i*.008,.023,.515,.004,.002,.07)
    stamp(riser,'RISER',side*.167,.023,.585,.043,.012,'top')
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
const moduleBase=beveledPlate(.01,.039,.059,.00085)
function switchBlade(lane){
  const unit=group(null,lane.id)
  const frame=group(unit,'switch-frame'),g=piece(frame,'switch')
  const contacts=group(unit,'sockets'),modules=group(unit,'modules'),ports=group(unit,'ports')
  const {height,width,depth}=geometry.l1
  const mid=geometry.joinZ-depth/2,rear=geometry.joinZ-depth
  slab(g,'steel',-.033,0,mid,.005,height-.012,depth-.012)
  mountBoard(group(unit,'fabric-board'),'L1')
  const covers=group(unit,'board-covers')
  for(const contact of boards.fabric.contacts){
    const y=contact.y-.005*geometry.bladeScale
    const port=piece(contacts,'socket',contact.id)
    slab(port,'black',0,y,geometry.joinZ-.026,.052,.041,.04)
    slab(port,brass,0,y,geometry.joinZ-.003,.054,.038,.006)
    for(const side of bilateral){
      solid(port,socketSide,brass,side*.026,y,-.154,1,1,1)
      bolt(port,side*.028,y,-.152,'x')
    }
  }
  for(const {y,id,z:moduleZ} of boards.fabric.modules){
    for(const z of [-.231,-.401]){
      const fins=piece(covers,'fins','@'+[y,z])
      slab(fins,'dark',-.015,y,z,.02,.041,.082)
      for(let k=0;k<9;k++)slab(fins,'fins',.005,y+(k-4)*.0045,z,.026,.0017,.079)
    }
    const module=piece(modules,'switchModule',id)
    solid(module,moduleBase,brass,-.018,y,moduleZ,1,1,1)
    slab(module,'steel',-.005,y,moduleZ,.02,.034,.051)
  }
  for(const s of bilateral){
    slab(g,'steel',0,s*(height/2-.003),mid,width,.006,depth-.002)
    grip(g,0,s*.403,rear,-1,'edge',.074)
    for(const row of [.293,.335,.47]){
      const vent=piece(frame,'vent','@'+row*s)
      slab(vent,'dark',0,row*s,rear-.001,.065,.032,.003)
      grille(vent,0,row*s,rear-.003,.062,.029,'back',.004)
    }
    const heat=piece(covers,'fins','@'+s)
    slab(heat,'rail',-.015,s*.35,mid,.016,.206,.24)
    for(let j=0;j<24;j++)slab(heat,'fins',.003,s*.35+(j-11.5)*.008,mid,.02,.002,.224)
    for(const x of [-.026,.026])bolt(frame,x,s*.495,rear)
  }
  slab(g,'iron',0,0,rear+.009,width,height-.012,.018)
  for(const y of [-.248,.248])slab(g,brass,0,y,rear-.001,.069,.002,.002)
  stamp(g,lane.id,0,.263,rear-.001,.065,.018,'back')
  for(let j=0;j<geometry.ports;j++){
    const g=piece(ports,'port',serial(j+1))
    const {x,y}=l1Socket(j+1)
    slab(g,'edge',x,y,rear-.002,.033,.022,.013)
    slab(g,'black',x,y,rear-.009,.029,.017,.007)
    slab(g,brass,x,y-.005,rear-.013,.024,.002,.002)
  }
  flushParts();return unit
}
function horizontalBlades(){
  return geometry.front.map(({id,kind,y})=>{
    const unit=rack.getObjectByName(id)
    return {code:id,unit,kind,y,title:unit.userData.assembly}
  })
}
// Same assembly transforms as the full cabinet. Only the joining ends are exposed.
function interfaceView(){
  const g=group(null,'orthogonal')
  for(const b of horizontalBlades()){
    const tray=group(g,b.code,0,b.y-geometry.switchY,0)
    tray.scale.y=geometry.bladeScale
    tray.userData.assembly=b.title
    tray.userData.part='board'
    if(b.kind==='IO')slab(tray,'trayBoard',0,-.034,-.006,.445,.006,.222)
    else mountBoard(tray,b.kind,true)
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
  const rows=horizontalBlades()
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
