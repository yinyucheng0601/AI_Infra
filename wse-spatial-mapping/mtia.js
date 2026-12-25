// Front uses the whole MTIA document. The selected 2.5D plane uses its live #board.
const mtiaFrame=document.querySelector('#mtia')
let bridgePorts
let device='wse', board, binding, projection
let mtiaReady
function loadMTIA(){return mtiaReady??=new Promise((resolve,reject)=>{
 mtiaFrame.onload=()=>{
  const doc=mtiaFrame.contentDocument,script=doc.createElement('script')
  script.src=new URL('mtia-adapter.js?v=surface-1',location.href)
  script.onerror=reject
  script.onload=()=>{
   board=mtiaFrame.contentWindow.mtiaBoard
   enableBoardCamera(right)
   resolve()
  }
  doc.body.append(script)
 }
 mtiaFrame.src='mtia-source.html'
})}
function projectBoard(){
 if(!projection||mtiaFrame.hidden)return
 const camera=right.world.transform.baseVal.consolidate().matrix
 const m=new DOMMatrix([camera.a,camera.b,camera.c,camera.d,camera.e,camera.f]).multiply(projection)
 mtiaFrame.style.transform=m.toString()
 return m
}
function enableBoardCamera({zoom,pan}){
 const doc=mtiaFrame.contentDocument
 let down
 doc.addEventListener('wheel',e=>{
  if(e.target.closest('.help'))return
  e.preventDefault()
  const p=projectBoard().transformPoint(new DOMPoint(e.clientX,e.clientY))
  zoom(Math.exp(-Math.max(-350,Math.min(350,e.deltaY))*.002),p.x,p.y)
 },{passive:false})
 doc.addEventListener('pointerdown',e=>{
  if(e.button!==0||(!e.shiftKey&&e.target.closest('button,label,input,summary,a,.help')))return
  e.stopPropagation()
  doc.body.setPointerCapture(e.pointerId)
  down=e
 },true)
 doc.addEventListener('pointermove',e=>{
  if(down?.pointerId!==e.pointerId)return
  pan(e.screenX-down.screenX,e.screenY-down.screenY)
  down=e
 })
 doc.addEventListener('lostpointercapture',()=>down=null)
}
function renderMeshState(state){
 const plane=$('#mt-plane')
 if(!plane)return
 const data=currentMapping(),mapped=mtiaWindow(state,data)
 plane.innerHTML=meshDrawing(state,data,mapped)
 const tip=$('[data-action="inspect/mesh"]')
 const summary='MTIA 300 · 12 × 6 PE  /  4 × 4 Router\n'+state.partName+'  ·  '+state.step+'\n'+mapped.total+' KiB·hop · 当前 K 切片的单播估算'
 if(tip){tip.dataset.tip=summary;tip.ariaLabel=summary}
 if(inspection!=='mesh')spatialReadout(data)
 highlight()
 if(inspection==='mesh')updateMTIAReadout({...state,cost:mapped.total})
}
function boardStatus(state){
 binding=state
 if(device!=='mtia')return renderMeshState(state)
 updateMTIAReadout(state)
 if(right.view===2)drawSide(state,mtiaNames())
 highlight()
}
function updateMTIAReadout(state){
 const names=mtiaNames()
 $('#readout').innerHTML='<b>L'+layer+' · '+op[1]+'　/　'+state.partName+'</b><span>'+names[0]+' × '+names[1]+' → '+names[2]+(device==='mtia'?'　·　128 × 128 FP16':'')+'　·　'+['1 × 4','2 × 2','4 × 1'][state.mode]+'　·　'+state.step+'　·　'+state.cost+' KiB·hop</span>'
 $('#tiling').selectedIndex=state.mode
 $('#routes').ariaPressed=String(state.all)
 $('#replay').textContent=state.playing?'Ⅱ':'▶'

}
function mtiaNames(){
 if(comparison)return currentMapping().tensors.map(t=>t.name)
 return ['Activation','Weight','Output']
}
function drawMTIA(){
 showMaterial([])
 const front=right.view===1,iso=right.view===0
 mtiaFrame.hidden=right.view===2
 $('#mt-controls').hidden=front
 projection=null
 if(front||iso){
  mtiaFrame.width=iso?1060:1460
  mtiaFrame.height=iso?800:984
  projection=iso?new DOMMatrix([...planeAxes[0],0,0]):new DOMMatrix()
  right.world.innerHTML=group(rect(0,0,+mtiaFrame.width,+mtiaFrame.height,'#18191b',0,iso?'data-hardware="mtia"':'data-front-board=""'),
   'transform="'+projection.toString()+'"')
 }
 board.show(layer+'/'+op[0],boardStatus,iso,mtiaNames())
 if(!mtiaFrame.hidden&&right.world.transform.baseVal.length)projectBoard()
}
document.querySelector('#tiling').onchange=e=>board.setMode(e.target.selectedIndex)
document.querySelector('#routes').onclick=()=>board.scope()
document.querySelector('#replay').onclick=()=>board.play()

function drawSide(state,names){
 const {rx,px,bus,py,sub,coord}=board.geometry
 const {model:t,focus,all,stage,playing}=state
 const colors={a:roleInk[0],b:roleInk[1],c:roleInk[2]}
 const jobs=t.jobs.filter(j=>all||(focus.d==='c'?focus.i===j.z:focus.i===(focus.d==='a'?j.i:j.j)))
 const copies=jobs.flatMap(j=>j.copies).filter(v=>all||focus.d==='c'||v.d===focus.d)
 const project=(x,y,z=0)=>[925-1.95*y+.14*x,.65*x-z]
 const center=([x,y],s,size=18,color=ink)=>txt(x,y+size*.34,s,size,color,'middle')
 const pickable=(key,title,active,body)=>group(body,'role="button" tabindex="0" aria-pressed="'+active+'" data-mt="'+key+'" aria-label="'+title+'" data-tip="'+title+'"')
 function block(x,y,w,h,z,fill,depth='#28282c'){
  const a=project(x-w/2,y-h/2,z),b=project(x+w/2,y-h/2,z)
  const c=project(x+w/2,y+h/2,z),d=project(x-w/2,y+h/2,z)
  const face=(u,v,col)=>poly([u,v,off(v,0,z),off(u,0,z)],col)
  return face(d,c,depth)+face(b,c,depth)+poly([a,b,c,d],fill)
 }
 const line=(points,color,width,extra='')=>path(points,color,width,'class="nohit" '+extra)
 const dashed='stroke-dasharray="6 7" opacity=".68"'
 let base=block(530,454,1050,616,13,finish.base,finish.side),elements='',labels='',links='',tiles=''
 // Physical connections and routers use the reference's bus and PE positions.
 for(let g=0;g<4;g++){
  base+=line([project(140,bus(g)),project(920,bus(g))],'#505155',5)
  for(let c=0;c<4;c++){
   const x=rx[c],y=228+149*g
   if(g===0)base+=line([project(x,163),project(x,bus(3))],'#525357',5)
   base+=block(x,y,27,130,5,'#34353a')
   base+=center(project(x,y,5),'R',15,'#9a9da3')+circle(project(x,bus(g)),6,'#85858a')
  }
  for(const x of [177,883])base+=block(x,223+149*g,41,117,7,'#37383d')+center(project(x,223+149*g,7),'ME',16,dim)
 }
 for(let id=0;id<72;id++){
  const row=Math.floor(id/6),col=id%6,x=px[col],y=py(row)
  const job=t.jobs.find(j=>j.id===id),active=jobs.includes(job)
  const on=active?colors[all?'c':focus.d]:job?'#939598':finish.cell
  const z=active?13:6
  const shape=block(x,y,61,34,z,on,active?'#929398':'#2b2c31')
  const name=job?job.name:row+','+col
  const desc='PE '+coord(id)+(job?' · '+job.name:' · 空闲')
  elements+=pickable('p'+id,desc,active,shape+center(project(x,y,z),name,job?20:17,job?'#111':'#c4c5ca'))
 }
 const stores={}
 for(const d of ['a','b']){
  const a=d==='a',x=a?110:950,hbm=a?40:1020,count=a?t.m:t.n
  for(let j=0;j<3;j++){
   const y=257+198*j
   base+=block(hbm,y,54,183,14,'#34353a')
   labels+=center(project(hbm,y,14),'S'+(2*j+(a?0:1)),19,dim)
  }
  labels+=center(project(hbm,121),'HBM',18,dim)+center(project(x,121),'SRAM',18,colors[d])
  for(let i=0;i<count;i++){
   const y=160+588/count*(i+.5),active=copies.some(v=>v.d===d&&v.idx===i)
   const name=d.toUpperCase()+sub(i),point=project(x,y,10)
   stores[d+i]=point
   elements+=pickable('s'+d+i,'SRAM · '+name+' · '+32/count+' KiB',active,
    block(x,y,60,588/count-8,10,active?colors[d]:tint(colors[d],.28))+center(point,name,21,active?'#111':colors[d]))
  }
 }
 // The three tensor windows are logical operands, independent of chip depth.
 const centers=[-220,210,640]
 for(const [idx,d] of ['a','c','b'].entries()){
  const cx=centers[idx],m=d==='b'?1:t.m,n=d==='a'?1:t.n
  const w=326/n,h=128/m
  const title=d.toUpperCase()+'  ·  '+names[[0,2,1][idx]]
  tiles+=txt(cx-163,-214,title,26,colors[d])+txt(cx+163,-214,'128 × 128',18,dim,'end')
  for(let i=0;i<m*n;i++){
   const x=cx-163+(i%n+.5)*w,y=-185+(Math.floor(i/n)+.5)*h
   const job=d==='c'?t.jobs[i]:null
   const active=job?jobs.includes(job):copies.some(v=>v.d===d&&v.idx===i)
   const name=job?job.name:d.toUpperCase()+sub(i)
   const fill=active?colors[d]:tint(colors[d],.24)
   const tipText=name+' · '+128/m+' × '+128/n+(job?' → PE '+coord(job.id):' · '+32/(m*n)+' KiB')
   let face=rect(x-w/2+2,y-h/2+2,w-4,h-4,fill,4)
   if(!job){
    for(let u=0;u<Math.floor(w/14);u++)for(let v=0;v<Math.floor(h/14);v++)
     face+=rect(x-w/2+5+u*14,y-h/2+5+v*14,10,10,'#111',1,'opacity=".10"')
   }
   tiles+=pickable(d+i,tipText,active,face+center([x,y],name,22,active?'#101010':colors[d]))
   if(!active)continue
   if(job){
    if(stage===0||stage===4||(!all&&focus.d==='c')){
     const target=project(px[job.c],py(job.r),28)
     links+=line([[x,y+h/2],[x,-32],target],'#ddd',2,dashed)+circle(target,4,ink)
    }
   }else if(stage>0){
    const pt=stores[d+i]
    links+=line([[x,y+h/2],[x,-30],pt],colors[d],2.5,dashed)
   }
  }
 }
 let routes=''
 if(stage>=2)for(const v of copies){
  const color=colors[v.d],s=stores[v.d+v.idx],a=v.d==='a'
  const entry=v.points[0]
  const points=[s,project(entry[0],160+588/(a?t.m:t.n)*(v.idx+.5),7),...v.points.map(([x,y])=>project(x,y,7))]
  routes+=line(points,color,4.5,'data-route="'+v.d+v.idx+'"')+circle(points.at(-1),5,color)
  if(playing&&stage===2&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   routes+='<circle r="6" fill="white"><animateMotion dur="1.35s" repeatCount="2" path="M'+points.map(pt).join('L')+'"/></circle>'
 }
 right.world.innerHTML=group(base+labels+links+elements+group(routes,'class="nohit"')+tiles,'data-hardware="mtia"')
}
