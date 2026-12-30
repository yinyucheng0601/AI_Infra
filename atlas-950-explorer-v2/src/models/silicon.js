// Logical floorplan, 36-Cube configuration. Positions follow Ascend Lab 3D
// (9fe3342, appendix 5.1), not mask data. Die and core indices are zero-based.
const siliconViews=['ai-die','ai-core']
const siliconCache=new Map()
let coreIndex=29,unitFocus=null
const dieIndex=()=>Math.floor(coreIndex/18)
function coreLayout(){
  const rows=[
    ['busIF','','BUS INTERFACE','',0,-2.92,9.78,.47,.28],
    ['l1Store','','L1','512 KB',0,-1.49,3.15,.94,.49],
    ['l0aStore','','L0A','64 KB',-.816,-.506,1.52,.84,.49],
    ['l0bStore','','L0B','64 KB',.816,-.506,1.52,.84,.49],
    ['cubeUnit','','CUBE','16 × 16 × 16   FP16',0,1.148,3.15,2.25,.72],
    ['l0cStore','','L0C','256 KB',0,2.767,3.15,.76,.53]
  ]
  for(const [i,x] of [0,3.315,-3.315].entries())
    rows.push(['scalarUnit',i,'SCALAR '+i,'',x,-2.32,3.15,.51,.4])
  for(const [i,sign] of [1,-1].entries())rows.push(
    ['vectorUnit',i,'VECTOR '+i,'SIMD  /  SIMT',3.735*sign,.157,2.31,4.235,.66],
    ['ubStore',i,'UB'+i,'256 KB',2.105*sign,.593,.735,5.11,.51],
    ['registers',i,'REG '+i,'',3.735*sign,2.767,2.31,.76,.48])
  return rows
}
function dieLayout(die){
  const rows=[],side=die?-1:1
  let next=18*die
  for(let row=0;row<5;row++)for(let col=0;col<4;col++){
    const site=row*4+(die?3-col:col)
    const processor=site===3||site===16
    const id=processor?'@'+site:serial(next++)
    rows.push([processor?'linx':'coreSite',id,processor?'CPU':id,'',(col-1.5)*2.12,(row-2)*1.24,2.01,1.13,.51])
  }
  for(const s of bilateral)rows.push(
    ['l2Store','@'+s,'L2 CACHE','',0,3.445*s,8.365,.59,.39],
    ['memIF','@'+s,'MEMORY I/F','',0,4.045*s,8.365,.425,.29],
    ['dvpp','@'+s,'DVPP','',-4.68*side,3.03*s,.78,2.455,.345],
    ['d2d','@'+s,'D2D','',4.68*side,3.03*s,.78,2.455,.345])
  rows.push(['d2d','@0','D2D','',-4.68*side,0,.78,3.37,.345],
    ['stars','','STARS','',4.68*side,0,.78,3.37,.345])
  return rows
}

// Plate and bank tones. Only contacts use brass. The die overview repeats
// the relative lightness of the matrix and vector units at the next level.
const graphite={
  l1Store:['#454545','#9c9c9c'],
  l0aStore:['#373737','#828282'],
  l0bStore:['#373737','#828282'],
  l0cStore:['#373737','#828282'],
  ubStore:['#2b2b2b','#6c6c6c'],
  scalarUnit:['#323232','#757575'],
  registers:['#323232','#757575'],
  coreSite:['#383838','#c1c1c1'],
  cubeUnit:['#d1d1d1','#e7e7e7'],
  vectorUnit:['#585858','#afafaf']
}
const peripheralTone=['#2e2e2e','#676767']

// One mipmapped surface for each assembly. Adjacent blocks share the same
// texel density, but remain separate solids for picking, lighting and zoom.
function siliconSurface(rows,w,d){
  const px=192
  return packageMap(Math.round(w*px),Math.round(d*px),(c,width,height)=>{
    c.translate(width/2,height/2);c.scale(width/w,height/d)
    c.fillStyle='#2a2a2a';c.fillRect(-w/2,-d/2,w,d)
    for(const [kind,,title,sub,x,z,b,l] of rows){
      c.save();c.translate(x,z)
      const rotate=l>b*2&&kind!=='vectorUnit'
      if(rotate)c.rotate(-Math.PI/2)
      const a=rotate?l:b,h=rotate?b:l
      const vec=kind==='vectorUnit',cube=kind==='cubeUnit',site=kind==='coreSite'
      const [plate,ink]=graphite[kind]??peripheralTone
      c.fillStyle=plate
      c.fillRect(-a/2-.008,-h/2-.008,a+.016,h+.016)
      // Register banks, memory banks and execution lanes have distinct pitches.
      function banks(x,y,b,l,n,m,color){
        const dx=b/n,dy=l/m
        for(let i=0;i<n;i++)for(let j=0;j<m;j++){
          const ox=x+i*dx,oy=y+j*dy
          c.fillStyle=color;c.globalAlpha=cube?.93:.78
          c.fillRect(ox+.012,oy+.011,dx-.024,dy-.022)
          c.fillStyle='#171717';c.globalAlpha=cube?.34:vec?.28:.35
          const count=vec?6:8
          for(let k=1;k<count;k++)c.fillRect(ox+dx*k/count,oy+.018,.009,dy-.036)
          if(!vec)for(let k=1;k<6;k++)c.fillRect(ox+.015,oy+dy*k/6,dx-.03,.008)
          c.fillStyle='#ffffff';c.globalAlpha=cube?.32:.18
          c.fillRect(ox+.017,oy+.014,dx-.034,.01)
          // Vary the internal routing and break up the flat grid at high zoom.
          for(let k=0;k<count;k++){
            const tx=ox+.016+k*(dx-.032)/count
            const ty=oy+.023+((k*3+i+j)%5)*(dy-.046)/5
            c.fillRect(tx,ty,(dx-.032)/count*.68,.008)
            if(!vec)c.fillRect(tx,ty,.006,(dy-.03)*.14)
          }
          c.globalAlpha=1
        }
      }
      if(vec||cube){
        const bankH=(h-(vec?.74:.8))/2
        for(const y of [-h/2+.04,h/2-.04-bankH]){
          if(cube){
            c.fillStyle='#7b7b7b'
            c.fillRect(-a/2+.04,y,a-.08,bankH)
          }
          banks(-a/2+.04,y,a-.08,bankH,vec?2:8,vec?16:2,ink)
        }
      }else if(site){
        banks(-a/2+.035,-h/2+.04,.685,h-.08,3,5,ink)
        banks(a/2-.72,-h/2+.04,.685,h-.08,2,10,'#868686')
      }else{
        const bankW=Math.max(.13,(a-Math.max(.94,title.length*.195+.2))/2-.05)
        for(const u of [-a/2+.035,a/2-.035-bankW])
          banks(u,-h/2+.035,bankW,h-.07,Math.max(1,Math.round(bankW/.28)),Math.max(1,Math.round(h/.26)),ink)
      }
      c.textAlign='center';c.textBaseline='middle'
      c.fillStyle=cube?'#202020':'#f6f6f6'
      const size=cube?.335:vec?.274:site?.309:Math.min(h*.43,.273)
      c.font='500 '+size+'px system-ui, sans-serif'
      c.fillText(title,0,sub?-.078:0,a-.1)
      if(sub){
        c.fillStyle=cube?'#1e1e1e':'#dedede'
        c.font='500 .15px system-ui, sans-serif'
        c.fillText(sub,0,.167)
      }
      c.restore()
    }
  })
}
function siliconAssembly(id){
  const core=id==='ai-core',die=dieIndex()
  const name=core?'AI Core':'AI Die '+die
  if(siliconCache.has(name))return siliconCache.get(name)
  const root=group(null,name)
  root.scale.setScalar(.011)
  root.userData.assembly=name
  const w=10.36,d=core?6.9:8.92,rows=core?coreLayout():dieLayout(die)
  const board=piece(root,'siliconBase')
  slab(board,0x222222,0,-.33,0,w-.04,.14,d-.04)
  slab(board,0x6e6e6e,0,-.247,0,w-.02,.026,d-.02)
  slab(board,0x323232,0,-.117,0,w,.234,d)
  for(const s of bilateral){
    for(let i=0;i<144;i++)slab(board,brass,(i-71.5)*.071,.012,s*(d/2-.135),.021,.024,.12)
    for(let i=0;i<88;i++)slab(board,brass,s*(w/2-.135),.012,(i-43.5)*(d-.5)/88,.12,.024,.023)
  }
  const map=siliconSurface(rows,w,d)
  const face=new THREE.MeshStandardMaterial({map,color:0xbcbcbc,metalness:.35,roughness:.55,envMapIntensity:.1})
  const metals=core?{
    cubeUnit:brushedMetal(0xcdcdcd,.47,.79),
    vectorUnit:brushedMetal(0xb5b5b5,.5,.74)
  }:{}
  for(const mat of Object.values(metals))mat.map=map
  const top=new THREE.PlaneGeometry().rotateX(-Math.PI/2)
  const patches=[]
  for(const [kind,id,,,x,z,b,l,y] of rows){
    const part=piece(root,kind,String(id))
    slab(part,0x363636,x,.032,z,b+.027,.064,l+.027)
    slab(part,0x292929,x,(y+.064)/2-.03,z,b,y-.124,l)
    slab(part,0x6e6e6e,x,y-.05,z,b,.02,l)
    slab(part,0x3a3a3a,x,y-.022,z,b,.036,l)
    for(const side of bilateral)for(let i=.08;i<b-.05;i+=.143)
      slab(part,brass,x-b/2+i,.105,z+side*l/2,.045,.08,.018)
    const u=.5+(x-b/2)/w,v=.5-(z+l/2)/d
    if(metals[kind]){
      // Keep the shared metal lighting and hover shaders intact. Only these
      // three top faces need individual UVs for the brushed finish.
      const plane=top.clone(),uv=plane.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,u+uv.getX(i)*b/w,v+uv.getY(i)*l/d)
      solid(part,plane,metals[kind],x,y,z,b,1,l)
    }else{
      solid(part,top,face,x,y,z,b,1,l)
      patches.push(u,v,b/w,l/d)
    }
  }
  top.setAttribute('patchUV',new THREE.InstancedBufferAttribute(new Float32Array(patches),4))
  face.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 patchUV;\n'+shader.vertexShader.replace('#include <uv_vertex>',
      '#include <uv_vertex>\nvMapUv = patchUV.xy + uv * patchUV.zw;')
  }
  flushParts()
  siliconCache.set(name,root)
  return root
}

function siliconNav(id){
  const core=id==='ai-core'
  const bar=$('silicon-nav')
  bar.hidden=!siliconViews.includes(id)
  unitFocus=null
  $('cube-open').hidden=!core
  $('unit-back').hidden=true
  if(bar.hidden)return
  const die=$('die-picker'),picker=$('core-picker')
  die.value=String(dieIndex())
  picker.hidden=!core
  if(core){
    picker.replaceChildren()
    for(let i=dieIndex()*18;i<(dieIndex()+1)*18;i++)
      picker.add(new Option('AI Core '+serial(i),i,false,i===coreIndex))
  }
  die.onchange=()=>{
    coreIndex=Number(die.value)*18+coreIndex%18
    selectView(id,true)
    die.focus({preventScroll:true})
  }
  picker.onchange=()=>{
    clearHover()
    coreIndex=Number(picker.value)
  }
}
// A single long-lens three-quarter view, close to the package orientation.
// Fit in camera space so the same angle also works for the narrow UB banks.
const siliconDirection=new THREE.Vector3(.94,1.15,1).normalize()
function siliconAim(immediate){
  const root=detailRoot.children[0]
  const box=unitFocus?unitFocus.box.clone().applyMatrix4(root.matrixWorld):visibleBounds(root)
  box.getCenter(orbitCenter)
  const width=stage.clientWidth,height=stage.clientHeight
  const usableW=width-(width>=1150?544:40)
  const usableH=Math.max(height*.42,height-(width<=850?352:276))
  const right=new THREE.Vector3().crossVectors(camera.up,siliconDirection).normalize()
  const up=new THREE.Vector3().crossVectors(siliconDirection,right)
  const half=box.getSize(new THREE.Vector3()).multiplyScalar(.5)
  const focalPixels=height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))
  // Every corner must fit, including the ones nearer the lens.
  let radius=0
  for(const x of bilateral)for(const y of bilateral)for(const z of bilateral){
    const v=new THREE.Vector3(x,y,z).multiply(half)
    const extent=Math.max(Math.abs(v.dot(right))/usableW,Math.abs(v.dot(up))/usableH)
    radius=Math.max(radius,v.dot(siliconDirection)+2*focalPixels*extent)
  }
  if(unitFocus)radius*=1.14
  const eye=orbitCenter.clone().addScaledVector(siliconDirection,radius/cameraDistanceScale)
  moveCamera(eye.toArray(),orbitCenter.toArray(),immediate)
}
function focusUnit(kind,id){
  clearHover()
  panPixels.set(0,0);applyPan()
  const row=coreLayout().find(([k,i])=>kind===k&&String(i)===id)
  if(!row||unitFocus?.key===kind+id){
    unitFocus=null
  }else{
    const [,,,,x,z,w,d,y]=row
    const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x,y/2,z),new THREE.Vector3(w,y,d))
    unitFocus={key:kind+id,box}
  }
  $('unit-back').hidden=!unitFocus
  siliconAim(false)
}
$('unit-back').onclick=()=>focusUnit()
