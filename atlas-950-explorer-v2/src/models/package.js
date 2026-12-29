// 950DT layout in reference scene units. The scale is for the inspection
// camera, not a conversion from measured package dimensions.
function packageMap(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  return map
}

// Print directly into the surface albedo. The marks share the part's
// reflections, hover mask and motion, with no extra pickable planes.
function packageMark(ctx,text,x,y,size,ink,vertical=false){
  ctx.save()
  ctx.translate(x,y)
  if(vertical)ctx.rotate(-Math.PI/2)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='600 '+size+'px system-ui, sans-serif'
  ctx.fillStyle=ink
  ctx.fillText(text,0,0)
  ctx.restore()
}
function dieMap(io,id){
  const cols=io?6:12,rows=io?14:20
  return packageMap(cols*64,rows*64,ctx=>{
    ctx.fillStyle='#777777'
    ctx.fillRect(0,0,cols*64,rows*64)
    // Reticle pattern, unrelated to the number of active compute cores.
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=i*64,y=j*64
      ctx.fillStyle='#acacac'
      ctx.fillRect(x+3,y+3,58,58)
      ctx.fillStyle='rgba(40,40,40,.19)'
      ctx.fillRect(x+7,y+6,13,52)
      for(let k=0;k<9;k++)ctx.fillRect(x+23,y+7+k*6,34,2)
      ctx.fillStyle='rgba(255,255,255,.42)'
      for(let k=0;k<4;k++)ctx.fillRect(x+8,y+8+k*13,10,9)
      ctx.fillRect(x+4,y+58,56,2)
      ctx.fillRect(x+60,y+4,2,54)
    }
    // Dark lettering on the unbroken reticle. Keep the gaps lighter than the type.
    packageMark(ctx,(io?'I/O DIE ':'AI DIE ')+id,cols*32,rows*32,io?84:105,'#151515',io)
  })
}

function packageOutline(inset){
  const r=5-inset
  return new THREE.Shape([[-r,r],[r,r],[r,-r],[-r+.38,-r],[-r,-r+.38]].map(([x,y])=>new THREE.Vector2(x,y)))
}
function makeNPUPackage(){
  const g=new THREE.Group()
  g.name='950dt-package'
  g.scale.setScalar(.011)
  g.userData.assembly='950DT 封装'
  const [frameLayer,dice,ioDice,memories,interposer,board,balls]=packageLayers.map(layer=>{
    layer.node=group(g,layer.name)
    return layer.node
  })
  const carrier=piece(board,'substrate'),bridge=piece(interposer,'interposer')
  const frame=packageOutline(.052)
  const opening=[[2.37,4.68],[-2.37,4.68],[-4.344,2.695],[-4.344,-2.695],
    [-2.37,-4.68],[2.37,-4.68],[4.344,-2.695],[4.344,2.695]]
  frame.holes.push(new THREE.Path(opening.map(([x,y])=>new THREE.Vector2(x,y))))
  const rimShape=new THREE.ExtrudeGeometry(frame,{depth:.616,bevelThickness:.052,bevelSize:.052,bevelSegments:3})
  rimShape.rotateX(-Math.PI/2)
  const {position,normal,uv}=rimShape.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(Math.abs(normal.getY(i))>.5)uv.setXY(i,.5+x/10,.5-z/10)
    else uv.setXY(i,.5+(x*normal.getZ(i)-z*normal.getX(i))/15,y/10)
  }
  const rim=new THREE.Mesh(rimShape,brushedMetal(0x5a5a5a,.41,.43))
  rim.position.y=.132
  rim.userData.part='frame950'
  frameLayer.add(rim)
  const base=new THREE.ExtrudeGeometry(packageOutline(.021),{depth:1,bevelEnabled:false})
  base.rotateX(-Math.PI/2)
  solid(carrier,base,0x282828,0,-.52,0,1,.36,1)
  solid(carrier,base,0x343434,0,-.16,0,1,.055,1)
  const shoulder=packageOutline(.021)
  shoulder.holes.push(new THREE.Path([[-4.68,-4.81],[4.68,-4.81],[4.68,4.81],[-4.68,4.81]].map(([x,y])=>new THREE.Vector2(x,y))))
  const seat=new THREE.ExtrudeGeometry(shoulder,{depth:.185,bevelEnabled:false})
  seat.rotateX(-Math.PI/2)
  solid(carrier,seat,0x2b2b2b,0,-.105,0,1,1,1)
  slab(bridge,0x202020,0,-.013,0,9.36,.184,9.62)
  const tracks=packageMap(1024,1024,(ctx,w,h)=>{
    ctx.fillStyle='#202020';ctx.fillRect(0,0,w,h)
    ctx.strokeStyle='#443733';ctx.lineWidth=.9
    for(const u of bilateral)for(const v of bilateral){
      ctx.save();ctx.translate(512,512);ctx.scale(u,v)
      for(let i=0;i<86;i++){
        const z=6+i*5.65,x=230+i*1.2
        ctx.beginPath();ctx.moveTo(506,z);ctx.lineTo(x+67,z)
        ctx.lineTo(x,z*.76);ctx.lineTo(24,z*.76);ctx.stroke()
      }
      ctx.restore()
    }
  })
  const traces=new THREE.Mesh(new THREE.PlaneGeometry(9.35,9.61),
    new THREE.MeshStandardMaterial({map:tracks,metalness:.26,roughness:.62,envMap:scene.environment,envMapIntensity:.09}))
  traces.rotation.x=-Math.PI/2;traces.position.y=.08;traces.userData.part='interposer';interposer.add(traces)
  for(const s of bilateral)for(const v of bilateral)for(let i=0;i<8;i++){
    const x=s*4.102,z=v*(.27+i*.201+Math.floor(i/4)*.161)
    const cap=piece(interposer,'cap','@'+[s,v,i])
    slab(cap,0x363636,x,.108,z,.083,.056,.147)
    for(const end of bilateral)slab(cap,0x7c7c7c,x,.118,z+end*.054,.091,.076,.037)
  }
  // Repeated passive banks stay inside the chamfered frame opening.
  for(const u of bilateral)for(const v of bilateral){
    for(let k=0;k<6;k++){
      const pad=piece(interposer,'cap','@bank'+[u,v,k])
      const x=u*(2.54+.195*(k%3)),z=v*(2.58+.23*Math.floor(k/3))
      slab(pad,'rail',x,.102,z,.117,.045,.16)
      for(const end of bilateral)slab(pad,'pale',x,.11,z+.067*end,.119,.068,.033)
    }
    for(let k=0;k<8;k++){
      const pad=piece(interposer,'pad','@via'+[u,v,k])
      pin(pad,brass,u*(2.47+k*.16),.085,v*1.97,.026,.01)
    }
  }
  const plane=new THREE.PlaneGeometry().rotateX(-Math.PI/2)
  // Top-side contacts share the same centres and extents as their devices.
  function pads(x,z,w,d){
    const nx=Math.floor((w-.064)/.227),nz=Math.floor((d-.064)/.227)
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)
      solid(bridge,plane,brass,x+(i-(nx-1)/2)*.227,.083,z+(j-(nz-1)/2)*.227,.094,1,.094)
  }
  const dieEdge=brushedMetal(0xbcbcbc,.29,.65)
  for(const [kind,w,d,offset] of [['die',2.288,3.44,1.189],['ioDie',1.08,2.36,3.119]]){
    const edge=beveledPlate(w-.06,.048,d-.06,.022)
    for(const sign of bilateral){
      const id=kind==='die'?(sign<0?'0':'1'):(sign<0?'01':'02')
      const part=piece(kind==='die'?dice:ioDice,kind,id),x=sign*offset
      // Polished neutral silicon. The stiffener retains its directional grain.
      const surface=new THREE.MeshStandardMaterial({
        color:0xffffff,map:dieMap(kind==='ioDie',id),roughness:.275,metalness:.8,
        envMap:scene.environment,envMapIntensity:.355
      })
      pads(x,0,w,d)
      slab(part,brass,x,.135,0,w,.11,d)
      slab(part,0x232323,x,.35,0,w-.045,.32,d-.045)
      solid(part,edge,dieEdge,x,.534,0,1,1,1)
      solid(part,plane,surface,x,.56,0,w-.108,1,d-.108)
      const count=Math.floor((d-.1)/.147)
      for(const side of bilateral)for(let k=0;k<count;k++)
        slab(part,brass,x+side*(w/2-.022),.237,(k-(count-1)/2)*.147,.015,.06,.055)
    }
  }
  let id=0
  const rows=bilateral.map(v=>group(memories,'memory-'+v))
  for(const v of bilateral)for(const u of bilateral){
    const memoryRow=rows[v<0?0:1]
    const number=serial(++id)
    const memory=piece(memoryRow,'mem',number),x=u*1.135,z=v*3.166
    const map=packageMap(384,432,(ctx,w,h)=>{
      ctx.fillStyle='#292929';ctx.fillRect(0,0,w,h)
      packageMark(ctx,'HiZQ 2.0',w/2,h*.47,44,'#d0d0d0')
      packageMark(ctx,'MEMORY '+number,w/2,h*.57,22,'#a8a8a8')
    })
    const memoryTop=new THREE.MeshStandardMaterial({map,roughness:.34,metalness:.54,envMap:scene.environment,envMapIntensity:.17})
    pads(x,z,2.07,2.345)
    slab(memory,0x272727,x,.12,z,2.07,.08,2.345)
    // Edge bands communicate stacking and do not encode a physical die count.
    for(let layer=0;layer<5;layer++){
      const y=.16+layer*.072
      slab(memory,0x686868,x,y+.007,z,2.029,.014,2.306)
      slab(memory,0x202020,x,y+.043,z,2.04,.058,2.319)
    }
    slab(memory,0x484848,x,.539,z,2.038,.038,2.319)
    solid(memory,plane,memoryTop,x,.56,z,2.003,1,2.279)
  }
  const solder=new THREE.MeshStandardMaterial({color:0xd2d2d2,metalness:.78,roughness:.25})
  const ball=new THREE.SphereGeometry(.105,8,6)
  for(let i=0;i<30;i++)for(let j=0;j<26;j++){
    const a=Math.min(i,29-i),b=Math.min(j,25-j)
    if(a+b<2||(a>=11&&b>=9)||(a===6&&b>3)||(b===6&&a>3))continue
    solid(carrier,plane,brass,(i-14.5)*.322,-.102,(j-12.5)*.37,.139,1,.139)
    solid(piece(balls,'ball','@'+[i,j]),ball,solder,(i-14.5)*.322,-.61,(j-12.5)*.37,1,1,1)
  }
  flushParts()
  return g
}
