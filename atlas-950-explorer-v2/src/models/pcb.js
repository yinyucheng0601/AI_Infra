// A single opaque board per tray. Local print axes are (x,z) or (-z,-y) on L1.
// Copper artwork is deterministic and independent of the interconnect model.
const boards=geometry.boards
// One reference designator and one origin for the body, lands, print and fan-out.
const {resistors}=boards.npu
const boardMaterials=new Map(),boardShapes=new Map()
function boardPrint(kind){
  const vertical=kind==='L1'
  const spec=vertical?boards.fabric:boards.tray
  const w=spec.width*1000,h=spec.depth*1000
  const canvas=document.createElement('canvas')
  // Draw in board-local millimetres, with enough samples for oblique close-ups.
  const density=Math.min(3.5,renderer.capabilities.maxTextureSize/Math.max(w,h))
  canvas.width=Math.floor(w*density);canvas.height=Math.floor(h*density)
  const c=canvas.getContext('2d',{alpha:false})
  c.scale(canvas.width/w,canvas.height/h)
  c.translate(w/2+(vertical?spec.z*1000:0),h/2-(vertical?0:spec.z*1000))
  const base='#242628',silk='#929799',pad='#a07a52',mask='#505457'
  const left=vertical?-spec.z*1000-w/2:-w/2,top=vertical?-h/2:spec.z*1000-h/2
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x-w/2,y-h/2,w,h)}
  const line=(points,color,weight)=>{
    c.beginPath();c.moveTo(...points[0])
    for(let i=1;i<points.length;i++)c.lineTo(...points[i])
    c.strokeStyle=color;c.lineWidth=weight;c.stroke()
  }
  function via(x,y,r=.88){
    for(const [radius,color] of [[r,pad],[r*.52,'#0d1115']]){
      c.fillStyle=color;c.beginPath();c.arc(x,y,radius,0,2*Math.PI);c.fill()
    }
  }
  function text(str,x,z,size=3.8){
    c.font='bold '+size+'px monospace';c.textBaseline='middle'
    c.textAlign='center'
    rect(x,z,c.measureText(str).width+1.6,size*1.15,base)
    c.fillStyle=silk;c.fillText(str,x,z)
  }
  function corners(x,z,w,h){
    for(const a of bilateral)for(const b of bilateral){
      const u=x+a*w/2,v=z+b*h/2
      line([[u-a*6,v],[u,v],[u,v-b*6]],silk,.58)
    }
  }
  // Parallel 45° jogs, with staggered knees to preserve line spacing in bends.
  function bundle(x,z,tx,tz,count,pitch,ink,weight=.59){
    const s=Math.sign(tz-z),d=Math.sign(tx-x)
    for(let i=0;i<count;i++){
      const k=(i-(count-1)/2)*pitch
      const knee=(z+tz-s*Math.abs(tx-x))/2-s*d*k*.4142
      c.globalAlpha=count>1&&i%2===1?.64:1
      line([[x+k,z],[x+k,knee],[tx+k,knee+s*Math.abs(tx-x)],[tx+k,tz]],ink,weight)
    }
    c.globalAlpha=1
  }
  c.fillStyle=base;c.fillRect(left,top,w,h)
  c.lineJoin='round'
  for(const d of [3,5]){
    c.strokeStyle=d===3?'#644d36':mask;c.lineWidth=.55
    c.strokeRect(left+d,top+d,w-2*d,h-2*d)
  }
  for(const s of bilateral){
    const x=left+w/2+s*(w/2-8)
    for(let i=0;i<Math.floor((h-18)/6);i++)via(x,top+10+i*6,.65)
  }
  const inks=['#956745','#725440','#656767','#805b40','#605247']
  if(kind==='NPU'){
    // 8 sites × two edges × nine five-trace banks, R124–R267.
    for(const chip of boards.npu.npus){
      const x=chip.x*1000,z=chip.z*1000
      for(const s of bilateral){
        const rear=chip.row===1&&s<0,front=chip.row===2&&s>0
        const link=boards.links[chip.col-1]
        const end=rear?1000*link.z+25:front?1000*boards.npu.sinks[chip.col-1].z-47.5:1000*boards.npu.braces[chip.row-1]-s*13
        const spread=rear?5.45:front?7.7:7.25
        for(const part of resistors){
          if(part.chipId!==chip.id||part.side!==s)continue
          const i=part.index
          const u=x+i*spread,v=end-s*(5+(4-Math.abs(i))*1.65)
          const from=part.x*1000
          bundle(from,z+s*50,u,v,5,1.06,inks[(i+4+chip.col)%5],.54)
          for(let k=-2;k<=2;k++)via(u+k*1.06,v-(k%2===0?0:1.5)*s,.49)
          if(rear||front)bundle(u,v,u,end,5,1.06,mask,.48)
          const rz=part.z*1000
          text(part.ref,from,rz-s*3.8,2.7)
          for(const d of bilateral)rect(from+d*2.25,rz,1.65,3.6,pad)
        }
        for(const a of bilateral){
          for(let i=0;i<6;i++)via(x+a*43,z+s*(94+i*3))
        }
      }
      if(chip.row===2){
        const front=boards.npu.sinks[chip.col-1].z*1000
        corners(x,front,90,95)
        for(let j=-4;j<=4;j++){
          const u=x+j*7.7
          rect(u,front-44,5,7,'#705338')
          for(let r=0;r<3;r++){
            for(const d of bilateral)rect(u+d*1.8,front-30+r*11,2.5,5.5,'#65503c')
          }
          for(let k=0;k<4;k++)via(u,front+9+k*5,.82)
        }
        text('P'+serial(chip.col),x,front+36,5)
      }
      // Central via fields terminate in the free space under the two crossbars.
      const sign=chip.row===1?1:-1
      const center=1000*(boards.npu.braces[0]+boards.npu.braces[1])/2
      for(let i=-4;i<=4;i++){
        const pin=x+i*7.25,end=center-sign*(5+Math.abs(i)*2.4)
        bundle(pin,z+sign*(Math.abs(boards.npu.braces[chip.row-1]*1000-z)-18-(4-Math.abs(i))*1.65),
          x+i*9.2,end,5,1.06,i%2?mask:inks[3],.53)
        for(let j=-2;j<=2;j++)via(x+i*9.2+j*1.06,end+sign*(j%2===0?0:1.42),.5)
      }
      corners(x,z,94,105)
      for(const a of bilateral)for(let j=-12;j<=12;j++){
        const u=x+47.5*a
        rect(u,z+j*3.75,2.7,1.52,'#76563c')
        via(u,z+j*3.75,.61)
      }
      text('U'+serial(chip.id),x,z-100,4.6)
    }
    for(const {x,z,id} of boards.npu.edgeCaps){
      const u=x*1000,v=z*1000
      c.strokeStyle=silk;c.lineWidth=.53;c.beginPath();c.arc(u,v,7.45,0,Math.PI*2);c.stroke()
      text('C'+serial(id),u,v+11,3.9)
      for(let i=0;i<3;i++)bundle(u+i*1.7,v-6,u-Math.sign(u)*10+i*1.7,v-24,1,1,mask)
    }
  }else if(kind==='CPU'){
    const {cpus,memory,fans,drives}=boards.cpu
    for(const cpu of cpus){
      const x=cpu.x*1000,z=cpu.z*1000
      corners(x,z,102,117)
      for(const s of bilateral){
        const link=boards.links[2*(cpu.id-1)+(s>0?1:0)]
        for(let j=-3;j<=3;j++){
          const tx=link.x*1000+j*6.7,rx=x+s*24+j*6.2
          bundle(tx,1000*link.z+25,rx,z-56,5,1.1,inks[(j+3)%5])
          for(let k=-1;k<=1;k++)via(tx+k*1.8,-61+Math.abs(j)*3,.74)
          bundle(rx,z+56,rx,332,4,1.15,inks[(j+3)%5])
        }
        text('CPU '+serial(cpu.id),x,z+s*65,5)
      }
    }
    for(const slot of memory){
      const x=slot.x*1000,z=slot.z*1000
      for(const s of bilateral){
        const u=x+slot.side*3,v=z+s*(136+(slot.id%3)*3)
        bundle(x,z+s*102,u,v,4,1.25,inks[slot.id%5])
        for(let j=0;j<4;j++)via(u+(j-1.5)*1.25,v+s*(j%2)*1.4,.62)
      }
      c.save();c.translate(x,z-122);c.rotate(-Math.PI/2)
      text('D'+serial(slot.id),0,0,3.6);c.restore()
    }
    for(const {x,z,id} of fans){
      corners(x*1000,z*1000,67,65)
      for(const d of bilateral){
        for(let j=-8;j<=8;j++)rect(x*1000+j*3,z*1000+d*28,1.65,4,'#795e41')
        for(const s of bilateral)via(x*1000+d*24,z*1000+s*19,1.85)
      }
      text('FAN '+serial(id),x*1000,z*1000,5)
      for(let k=-2;k<=2;k++){
        const u=x*1000+k*9
        bundle(u,z*1000+31,u+9,455,5,1.35,inks[k+2])
        for(let i=-1;i<=1;i++)via(u+9+i*2,455,.75)
      }

    }
    for(const {x,z,id} of drives){
      const u=x*1000,v=z*1000-77
      for(let k=-9;k<=9;k++)rect(u+k*2.65,v-3,1.5,6,pad)
      text('J'+serial(id),u,v-10,4)
      corners(u,v+71,56,139)
      for(const d of bilateral){
        via(u+d*21,v+9,1.75);via(u+d*21,v+130,1.75)
      }
      text('SSD '+serial(id),u,v+69,5)
    }
  }else{
    for(const {id,y,z} of boards.fabric.modules){
      const x=-z*1000,v=-y*1000
      corners(x,v,63,69)
      c.save();c.translate(x,v);c.rotate(-Math.PI/2)
      for(const side of bilateral)for(let i=-3;i<=3;i++){
        const u=i*8.6,end=side<0?-geometry.joinZ*1000+45:622
        bundle(u,side*29,u*.68-(side<0?5:0),end-x,5,1.18,inks[(i+3)%5],.68)
        for(const d of bilateral){
          via(u+d*1.5,side*40,.86)
          if(side>0)rect(u*.68+d*1.3,end-x+2,1.9,5,pad)
        }
      }
      c.restore()
      text(id,x+46,v,5)
    }
  }
  if(!vertical){
    for(const {x,id,z} of boards.links){
      corners(x*1000,z*1000,56,54)
      text(kind==='CPU'?'J'+id.slice(-2):id,x*1000,z*1000+33,4.4)
    }
    for(const x of [-211,211])for(const z of [-70,220,580])via(x,z,5.7)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  return new THREE.MeshStandardMaterial({map,metalness:.31,roughness:.74,envMapIntensity:.16})
}

function mountBoard(parent,kind,cut=false){
  const vertical=kind==='L1',spec=vertical?boards.fabric:boards.tray
  const depth=cut?.222:spec.depth,key=vertical?'L1':cut?'cut':'tray'
  if(!boardMaterials.has(kind))boardMaterials.set(kind,boardPrint(kind))
  if(!boardShapes.has(key)){
    // Map the print onto the solid itself, including a cropped rear section in
    // the orthogonal view. Edges and underside sample unprinted laminate.
    const geo=new THREE.BoxGeometry(spec.width,.006,depth)
    const {uv,normal}=geo.attributes
    for(let i=0;i<uv.count;i++){
      if(normal.getY(i)<.99)uv.setXY(i,0,0)
      else if(cut)uv.setY(i,1-(1-uv.getY(i))*depth/spec.depth)
    }
    boardShapes.set(key,geo)
  }
  const board=new THREE.Mesh(boardShapes.get(key),boardMaterials.get(kind))
  board.name='pcb-'+kind
  board.userData.part='board:'+kind
  if(vertical){
    board.rotation.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0,0,-1),new THREE.Vector3(1,0,0),new THREE.Vector3(0,-1,0)))
    board.position.set(spec.top-.003,0,spec.z)
  }else board.position.set(0,spec.top-.003,spec.z-(spec.depth-depth)/2)
  parent.add(board)
  if(kind!=='NPU'||cut)return
  // Batch surface-mount packages and their two terminals with the tray solids.
  for(const {x:u,z:v,ref} of resistors){
    const part=piece(parent,'resistor',ref)
    slab(part,'iron',u,spec.top+.0013,v,.0036,.0026,.0032)
    for(const a of bilateral)slab(part,'pale',u+a*.00222,spec.top+.0012,v,.001,.0024,.0032)
  }
  for(const {id,x,z} of boards.npu.edgeCaps){
    const part=piece(parent,'capacitor','C'+serial(id))
    slab(part,'dark',x,spec.top+.0015,z,.013,.003,.013)
    pin(part,'steel',x,spec.top+.009,z,.00585,.014)
    pin(part,'pale',x,spec.top+.01625,z,.0056,.0005)
    slab(part,'steel',x,spec.top+.01675,z,.0075,.0005,.0008)
  }
}
