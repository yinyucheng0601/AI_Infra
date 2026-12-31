import {symbolPaint,bladePalette,lift,packageSurface,diePalette} from './lod-palette.mjs'
// Screen-space marks shared by SVG <use> and camera-facing WebGL instances.
// One mark identifies one catalogue entry. Stripes denote a bank, not its capacity.
export const counts=[1,16,256,4096]
const profiles={
 cluster:'cluster',fabric:'fabric',rack:'compute-cabinet podRack',network:'podSwitch',
 blade:'compute-drawer podNode',host:'cpu-drawer',switch:'switch',cross:'mating',
 cable:'fabric-link fiber loom podCable',panel:'l2-panel optFrame',
 package:'950dt-package',die:'ai-die',core:'ai-core',grid:'ball',frame:'frame950',
 chip:'npu podChip cpu podCpu module-base',tile:'die coreSite linx cubeUnit',split:'dualPlate podCool',
 stack:'mem ssd podDrive',base:'substrate interposer siliconBase board tray',pad:'plate cpuSink pad',
 vertical:'ioDie vectorUnit ubStore memIF d2d dvpp stars',bank:'l2Store registers l1Store l0aStore l0bStore l0cStore',
 bar:'busIF scalarUnit dimm dimmLoop podSlot busbar',component:'cap resistor capacitor',
 fan:'fan podFan',grille:'fins vent blank',card:'ubCard riser ioSwitch switchModule',face:'face patch management rackControl',
 socket:'powerPlug link socket transceiver service',port:'port opticSource opticA opticB io podPort',
 handle:'grip clip passThrough',pin:'bolt joint inlet outlet coupler led foot',pipe:'supply return',
 power:'power psu podPower',rail:'rail brace beam guide divider',post:'post',shell:'shell rear duct bay',
 structure:'frame',flat:'roof plinth nameplate'
}
const profile=new Map(Object.entries(profiles).flatMap(([key,ids])=>ids.split(' ').map(id=>[id,key])))
export const symbolProfile=id=>profile.get(id)
// Same 48° azimuth / 30° elevation as Anatomy. Orthographic axes are
// expressed in model coordinates; the viewBox handles the final scale.
const angle=48*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle),z=Math.cos(Math.PI/6)
const matrix=(...v)=>'matrix('+v.map(n=>+n.toFixed(5)).join(' ')+')'
const face=(transform,content)=>'<g transform="'+transform+'">'+content+'</g>'
const box=(x,y,w,h)=>'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z'
const path=(color,d,shadow='',sites='')=>'<path '+(sites?'data-sites="'+sites+'" ':'')+'fill-rule="evenodd" fill="'+color+'" d="'+d+'"'+(shadow?' style="filter:'+shadow+'"':'')+'/>'
const wrap=(view,art)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'">'+art+'</svg>'

// L2 and L3 share one rack envelope and one list of OU centres. The
// far view collapses contiguous drawers, not the physical gaps between banks.
export function cabinet({w,h,d,shelves,trays},network,dark,top,detail=false){
 const shell=dark?'#484848':'#dfdfe3',bay=dark?'#262626':'#aaaab2'
 const panel=dark?'#393939':'#ececef',silver=dark?'#616161':'#f5f5f7'
 const shadow=lift(w*1.8,dark)
 let front=path(shell,box(0,0,w,h-36)+box(28,h-36,70,36)+box(w-98,h-36,70,36))
 front+=path(bay,box(32,44,w-64,h-156))
 const power=shelves.map(y=>detail?Array.from({length:6},(_,i)=>box(54+83*i,y-37,70,74)).join(''):box(54,y-34,w-108,68)).join('')
 front+=path(shell,power,shadow)
 if(network){
  front+=path(silver,[500,930,1360].map(y=>box(58,y,484,330)).join(''),shadow)
  front+=path(panel,[500,930,1360].map(y=>box(104,y+48,392,234)).join(''))
 }else{
  const banks=[]
  for(const [type,y] of trays){
   const last=banks.at(-1)
   if(!detail&&last?.type===type&&y-last.end<60)last.end=y
   else banks.push({type,start:y,end:y})
  }
  const strip=type=>banks.filter(b=>b.type===type).map(({start,end})=>box(46,start-19,w-92,end-start+38)).join('')
  front+=path(shell,strip('CPU')+strip('IO'),shadow)
  front+=path(detail?silver:shell,strip('NPU'),shadow)
  if(detail){
   front+=path(panel,trays.filter(([k])=>k==='CPU').map(([,y])=>box(202,y-14,202,28)).join(''))
   front+=path(panel,trays.filter(([k])=>k==='NPU').map(([,y])=>box(105,y-15,390,30)).join(''))
  }
 }
 front+=path(panel,box(48,h-584,w-96,420)+box(48,388,w-96,172),shadow)
 if(top)return wrap([0,0,w,h].join(' '),front)
 let roof=path(dark?silver:'#e4e4e8',box(0,0,w,d))
 let side=path(bay,box(0,0,d,h-36))
 if(detail){
  roof+=path(dark?panel:bay,[128,d-334].map(y=>box(74,y,184,202)+box(342,y,184,202)).join(''),shadow)
  side+=path(dark?'#2d2d2d':'#c9c9cc',box(48,68,d-96,h-188))
  side+=path(shell,[188,h-392].map(y=>box(112,y,204,146)+box(d-316,y,204,146)).join(''),shadow)
 }else if(!dark)side=path('#c9c9cc',box(0,0,d,h-36))
 return wrap([0,0,w*s+d*c,h*z+(w*c+d*s)/2].join(' '),
  face(matrix(s,c/2,-c,s/2,d*c,0),roof)+
  face(matrix(c,-s/2,0,z,w*s,(w*c+d*s)/2),side)+
  face(matrix(s,c/2,0,z,0,d*s/2),front))
}

// Keep a single pair of reusable three-face cabinet drawings for the whole
// fleet. Back row first, then front row, in the same order as Anatomy.
export function fleetMark({w,h,d,units,uplink,shelves,trays},dark,top,level=3){
 const width=Math.max(...units.map(([x])=>x))+w,depth=Math.max(...units.map(([,y])=>y))+d
 const view=top?[width,depth]:[width*s+depth*c,(width*c+depth*s)/2+h*z]
 const stem=(uplink!=null?'lod-fabric-':'lod-cluster-')+level+'-'
 const templates=[0,1].map(net=>{
  const roof=net?(dark?'#757575':'#bcbcc3'):(dark?'#555555':'#eeeef1')
  const front=net?(dark?'#666666':'#c9c9cc'):(dark?'#404040':'#dfdfe3')
  const side=dark?'#272727':'#bcbcc3'
  let art=path(roof,box(0,0,w,d),lift(w*2,dark))
  if(level<3){
   const ribs=level===1?6:2
   const grille=[130,d-350].map(y=>Array.from({length:ribs},(_,i)=>box(64,y+i*240/ribs,w-128,138/ribs)).join('')).join('')
   art+=path(front,grille)
   if(level===1)art+=path(side,box(64,42,w-128,30)+box(64,d-72,w-128,30))
  }
  if(!top){
   let fascia=path(front,box(0,0,w,h))
   const tray=dark?'#5a5a5a':'#f5f5f7'
   if(level===1){
    fascia+=path(side,box(40,54,w-80,h-148))
    if(net){
     fascia+=path(front,box(46,64,w-92,174))
     fascia+=path(tray,Array.from({length:8},(_,i)=>box(46,h-366-i*230,w-92,195)).join(''))
    }else{
     fascia+=path(front,shelves.map(y=>Array.from({length:6},(_,i)=>box(45+i*85,y-41,79,82)).join('')).join(''))
     fascia+=path(front,box(45,386,510,196)+box(45,1640,510,470))
     // A low-contrast backing prevents subpixel gaps from flickering at small scales.
     fascia+=path(front,box(45,trays[0][1]-21,510,trays.at(-1)[1]-trays[0][1]+42))
     fascia+=path(tray,trays.map(([,y])=>box(45,y-18,510,36)).join(''))
    }
   }else{
    fascia+=path(side,box(58,160,w-116,260)+box(58,h-478,w-116,316))
    if(level===2){
     const groups=net?4:2
     fascia+=path(tray,Array.from({length:groups},(_,i)=>box(58,660+i*960/groups,w-116,840/groups)).join(''))
    }
   }
   art=face(matrix(s,c/2,-c,s/2,d*c,0),art)+
    face(matrix(c,-s/2,0,z,w*s,(w*c+d*s)/2),path(side,box(0,0,d,h)))+
    face(matrix(s,c/2,0,z,0,d*s/2),fascia)
  }
  return '<g id="'+stem+net+'">'+art+'</g>'
 }).join('')
 const project=([x,y])=>top?[x,y]:[x*s+(depth-d-y)*c,(x*c+y*s)/2]
 const instances=units.map(unit=>{
  const [u,v]=project(unit)
  return '<use href="#'+stem+Number(unit[2])+'" x="'+u+'" y="'+v+'"/>'
 }).join('')
 let links=''
 if(uplink!=null){
  // The fabric overview connects the centre of R16's roof to U01–U04.
  const center=unit=>{
   const [x,y]=project(unit)
   return top?[x+w/2,y+d/2]:[x+(w*s+d*c)/2,y+(w*c+d*s)/4]
  }
  const [x,y]=center(units[uplink])
  links=units.filter(unit=>unit[2]).map((unit,i)=>{
   const [u,v]=center(unit),rise=top?Math.min(v+180,1150):h*.82+i*116
   const curve='M'+x+' '+y+'C'+x+' '+(y-rise)+' '+u+' '+(v-rise)+' '+u+' '+v
   return '<path fill="none" stroke="'+(dark?'#e6e6e6':'#55555e')+'" stroke-width="58" stroke-linecap="round" d="'+curve+'"/>'
  }).join('')
 }
 return wrap('0 0 '+view.join(' '),'<defs>'+templates+'</defs>'+instances+links)
}
// Collapse the perimeter into four banks. Keep the silicon floorplan and
// the height of the substrate, edge banks and twenty sites independently.
function dieMark({w,d,base,cell:[cw,cd,h],tiles},dark,top){
 const p=diePalette(dark),rim=34.5
 const width=top?w:w*s+d*c,depth=top?d:(w*c+d*s)/2+(base+h)*z
 const surface=(height,art)=>top?art:face(matrix(s,c/2,-c,s/2,d*c,(h-height)*z),art)
 const blocks=tiles.map(([x,y,core])=>[x+(w-cw)/2,y+(d-cd)/2,cw,cd,core])
 const banks=[[11,20.25,78,851.5],[w-89,20.25,78,851.5],
  [99.75,20.25,836.5,110.75],[99.75,d-131,836.5,110.75]]
 // Batch all equal-height visible walls before their caps. Both visible
 // planes project from the same corners as the top, including the 11-unit gaps.
 function walls(rects,height,thickness,front,side){
  if(top)return ''
  let near='',right=''
  for(const [x,y,a,b] of rects){
   const u=(x+a)*s+(d-y-b)*c,v=((x+a)*c+(y+b)*s)/2+(h-height)*z
   const quad=(dx,dy)=>'M'+u+' '+v+'l'+dx+' '+dy+'v'+thickness*z+'l'+(-dx)+' '+(-dy)+'Z'
   near+=quad(-a*s,-a*c/2)
   right+=quad(b*c,-b*s/2)
  }
  return path(front,near)+path(side,right)
 }
 const caps=rects=>rects.map(([x,y,a,b])=>box(x,y,a,b)).join('')
 const board=walls([[0,0,w,d]],0,base,p.front,p.side)+surface(0,path(p.board,box(0,0,w,d)))
 const edge=walls(banks,rim,rim,p.front,p.side)+surface(rim,path(p.bank,caps(banks)))
 const sites=walls(blocks,h,h-rim,p.contact,p.front)+surface(h,
   path(p.bank,caps(blocks.filter(b=>!b[4])),'','cpus')+path(p.core,caps(blocks.filter(b=>b[4])),lift(cw,dark),'cores'))
 // Fit the rear bank's actual corner. The raised core array starts further
 // inside the carrier, leaving unused space above a full-height bounding box.
 const [x,y]=banks[0]
 const start=top?0:(x*c+y*s)/2+(h-rim)*z
 return wrap([0,start,width,depth-start].join(' '),board+edge+sites)
}
// Retain the actual Core 29 floorplan and the independent height of each
// functional block. All faces share their projected edges, without strokes.
function coreMark({w,d,base,units},dark,top){
 const p=diePalette(dark)
 const project=(x,y,h)=>top?[x,y]:[x*s+(d-y)*c,(x*c+y*s)/2-h*z]
 const poly=(...points)=>'M'+points.map(pt=>pt.map(n=>+n.toFixed(3)).join(' ')).join('L')+'Z'
 let art=''
 function slab(name,x,y,a,b,height,thickness,color,shadow){
  const far=project(x,y,height),left=project(x,y+b,height)
  const near=project(x+a,y+b,height),right=project(x+a,y,height)
  if(!top){
   const lower=([u,v])=>[u,v+thickness*z]
   art+=path(color===p.bank||!name?p.front:p.contact,poly(left,near,lower(near),lower(left)))
   art+=path(p.side,poly(near,right,lower(right),lower(near)))
  }
  art+=path(color,poly(far,right,near,left),shadow,name)
 }
 slab('',0,0,w,d,0,base,p.board)
 for(const [name,x,y,a,b,h] of units){
  const compute=name==='CUBE'||name.startsWith('VECTOR')
  const color=compute?(dark?'#c9c9c9':p.core):name.startsWith('SCALAR')?(dark?p.core:'#ededf0'):p.bank
  slab(name,x+(w-a)/2,y+(d-b)/2,a,b,h,h,color,compute?lift(a,dark):'')
 }
 // The carrier is the outermost surface even at the highest unit.
 return wrap([0,0,top?w:w*s+d*c,top?d:(w*c+d*s)/2+base*z].join(' '),art)
}
export function symbol(id,dark,{plan,rack,fleet,die,core}={},top=true){
 const kind=profile.get(id)
 if(!kind)throw Error('缺少远景符号 '+id)
 const {board:body,frame:mid,chip:light,rib:metal}=symbolPaint(dark)
 let viewBox='0 0 24 24'
 const paths=[]
 function rect(x,y,w,h,c=body){paths.push([c,'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z'])}
 function dot(x,y,r,c=body){paths.push([c,`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 -${2*r} 0`])}
 const row=(n,x,y,w,h,g,c)=>{for(let i=0;i<n;i++)rect(x+i*(w+g),y,w,h,c)}
 switch(kind){
  case 'cluster':case 'fabric':return fleetMark(fleet,dark,top)
  case 'rack':case 'network':return cabinet(rack,kind==='network',dark,top)
  case 'blade':case 'host':{
   const p=bladePalette(dark)
   if(plan){
    // Keep the grouped cooling plates, physical ports and fascia, but
    // omit small fins, fasteners, side rails and internal crossbars.
    viewBox='-265 -130 530 779'
    const bank=(points,w,h)=>points.map(([x,y])=>box(+(x-w/2).toFixed(3),+(y-h/2).toFixed(3),w,h)).join('')
    paths.push([p.board,box(-234,-126,468,753)])
    paths.push([p.link,bank(plan.links,52,50)+box(-265,627,530,22)])
    if(kind==='blade'){
     const pairs=plan.chips.filter((_,i)=>i%2===0).map(([x,y])=>[x+50,y])
     paths.push([p.frame,bank(pairs,190,115)])
     paths.push([p.recess,bank(plan.sinks,90,95)])
    }else{
     const banks=plan.chips.flatMap(([x,y])=>[[x-77,y],[x+77,y]])
     paths.push([p.rail,bank(banks,44,195)+bank(plan.risers,74,147)])
     paths.push([p.recess,bank(plan.drives,58,154)])
    }
    paths.push([p.chip,bank(plan.chips,...plan.contact)])
   }else{
    rect(3,1,18,21,p.board)
    row(4,4.5,0,3,2,1,p.link)
    for(const y of [4,12]){
      row(2,4,y,7.5,6,1,p.frame)
      for(const x of [4.5,13])row(2,x,y+.5,3,5,.5,p.chip)
    }
    rect(2,21,20,3,p.recess)
   }
   break
  }
  case 'cross':rect(1,8,22,8);rect(8,1,8,22,mid);rect(9,9,6,6,light);break
  case 'cable':case 'pipe':
   paths.push([body,'M1 19V8Q1 4 5 4H18V1L24 6L18 11V8H7Q5 8 5 10V19Z'])
   if(kind==='cable')paths.push([mid,'M8 23V16Q8 12 12 12H23V16H14Q12 16 12 18V23Z'])
   else rect(0,18,7,4,mid)
   break
  case 'switch':rect(6,0,12,24);for(let y=2;y<22;y+=4)rect(8,y,6,2,light);rect(15,1,2,22,mid);break
  case 'panel':rect(0,4,24,16);for(const y of [6,13])row(4,2,y,3.5,5,2,light);break
  case 'package':{
   const p=packageSurface(dark)
   rect(1,1,22,22,p.rim)
   paths.push([p.board,'M7 2H17L22 7V17L17 22H7L2 17V7Z'])
   for(const y of [2.5,16.5])row(2,7,y,4.5,5,1,p.memory)
   row(2,7,8.25,4.5,7.5,1,light);for(const x of [4,18])rect(x,9.5,2,5,light);break
  }
  case 'die':return dieMark(die,dark,top)
  case 'grid':
   for(let y=2;y<22;y+=4)row(4,3,y,3,3,2,body)
   break
  case 'core':return coreMark(core,dark,top)
  case 'chip':rect(0,2,24,20,mid);rect(2,0,20,24,mid);rect(2,2,20,20);rect(6,6,12,12,light);break
  case 'frame':case 'structure':case 'shell':case 'handle':{
   const x=kind==='structure'?5:1,y=kind==='handle'?5:1
   paths.push([body,`M${x} ${y}H${24-x}V${24-y}H${x}ZM${x+3} ${y+3}H${21-x}V${21-y}H${x+3}Z`])
   if(kind==='shell')rect(4,4,16,16,mid)
   if(kind==='structure')rect(5,11,14,2)
   break
  }
  case 'tile':rect(2,3,20,18);rect(5,6,14,12,mid);rect(8,8,8,8,light);break
  case 'split':rect(0,5,24,14);row(2,2,7,9,10,2,light);break
  case 'stack':for(let y=18;y>=2;y-=5)rect(3,y,18,4,y===2?mid:body);break
  case 'base':rect(1,2,22,20);rect(3,4,18,14,mid);row(5,3,19,2,2,2,metal);break
  case 'pad':rect(2,3,20,18);rect(4,5,16,14,light);break
  case 'vertical':rect(5,0,14,24);for(let y=3;y<22;y+=5)rect(7,y,10,3,mid);break
  case 'bank':rect(0,5,24,14);row(4,2,7,3.5,10,2,mid);break
  case 'bar':rect(0,8,24,8);row(5,3,10,2,4,2,light);break
  case 'component':rect(0,6,24,12,mid);rect(5,6,14,12);break
  case 'fan':rect(1,1,22,22);dot(12,12,9,mid);dot(12,12,4,light);break
  case 'grille':row(5,2.5,4,3,16,1);break
  case 'card':rect(0,4,24,14);rect(3,7,10,8,mid);rect(4,18,16,2,metal);break
  case 'face':rect(0,7,24,10);row(4,3,10,3,4,2,light);break
  case 'socket':rect(0,5,24,14);row(5,3,8,2,8,2,metal);break
  case 'port':rect(1,3,22,18);rect(4,6,16,10,mid);rect(8,16,8,2,metal);break
  case 'pin':dot(12,12,10);dot(12,12,5,mid);break
  case 'power':rect(1,4,22,16);dot(8,12,5,mid);rect(15,10,5,4,light);break
  case 'rail':rect(0,9,24,6);rect(1,9,22,2,mid);break
  case 'post':rect(9,0,6,24);rect(9,0,2,24,mid);break
  case 'flat':rect(0,7,24,10);rect(0,7,24,2,mid);break
  default:throw Error(kind)
 }
 const combined=[]
 for(const [c,d] of paths){
   if(combined.at(-1)?.[0]===c && !(kind==='chip'||kind==='blade'||kind==='host'))combined.at(-1)[1]+=d
   else combined.push([c,d])
 }
 const shadow=lift(plan?779:24,dark)
 const art=combined.map(([color,d],i)=>path(color,d,i||combined.length===1||plan&&!dark?shadow:'')).join('')
 if(top)return wrap(viewBox,art)
 const [x,y,w,h]=viewBox.split(' ').map(Number)
 // Front-mounted parts stand upright; boards and silicon lie in the tray.
 if(['panel','face','power','port','grille','structure','shell','post'].includes(kind)){
  return wrap('0 0 '+(w*s)+' '+(h*z+w*c/2),face(matrix(s,c/2,0,z,0,0),art))
 }
 const depth=plan?46:kind==='package'?2.5:0
 let walls=''
 if(plan){
  // Draw side planes in their own coordinate systems.
  walls=face(matrix(c,-s/2,0,z,(w-31)*s,((w-31)*c+h*s)/2),path(mid,box(0,0,h,depth)))+
   face(matrix(s,c/2,0,z,0,h*s/2),path(body,box(0,0,w,depth)))
 }else if(depth){
  walls=face(matrix(c,-s/2,0,z,23*s+c,23*(c+s)/2),path(mid,box(0,0,22,depth)))+
   face(matrix(s,c/2,0,z,s+c,(c+23*s)/2),path(metal,box(0,0,22,depth)))
 }
 const plane=matrix(s,c/2,-c,s/2,(h+y)*c-x*s,-(x*c+y*s)/2)
 return wrap([0,0,w*s+h*c,(w*c+h*s)/2+depth*z].join(' '),walls+face(plane,art))
}
