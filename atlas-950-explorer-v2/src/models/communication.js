// Device placement for the four-rank, 256-NPU example. The actual 950 blade
// clones keep their instance transforms, labels, materials and hover targets.
const comm=$('communication'),commDirection=[.65,1.24,1]
const commConfig={op:'AllReduce',mode:'node',blade:1,npu:1,size:1048576,root:0,peer:1,gbps:800}
const commChoices={op:Object.keys(collectives.operators),mode:Object.keys(collectives.placements),
  size:collectives.sizes,blade:[1,2,3,4,5,6,7,8],npu:[1,2,3,4,5,6,7,8],root:[0,1,2,3],peer:[0,1,2,3],gbps:[400,800,1600]}
const bytesText=n=>{
  const scale=n>=2**30?3:n>=2**20?2:n>=1024?1:0
  return n/1024**scale+' '+['B','KiB','MiB','GiB'][scale]
}
const commFields={
  op:v=>v,mode:v=>collectives.placements[v],size:bytesText,blade:v=>'N'+serial(v),
  npu:v=>'NPU '+serial(v),root:v=>(commConfig.op==='Send/Recv'?'发端 ':'根卡 ')+v,peer:v=>'收端 '+v,gbps:v=>v+' Gbit/s'
}
const commAssembly=group(null,'communication'),commTrays=new Map(),commAnchors=[]
const commLabels=[],commLines=[]
commAssembly.userData.assembly='通信组'
let commData,commRound=0,commEdge=0,commTimer=null
const commLocation=s=>'R'+serial(s.rack)+' · N'+serial(s.blade)+' · NPU '+serial(s.npu)
function readCommunication(params){
  for(const [key,values] of Object.entries(commChoices)){
    const value=values.find(v=>String(v)===params.get(key==='op'?'comm':key))
    if(value!==undefined)commConfig[key]=value
  }
  if(commConfig.peer===commConfig.root)commConfig.peer=(commConfig.root+1)%4
  commRound=Number(params.get('round'))-1
  commEdge=Number(params.get('edge'))
}
function commURL(active){
  if(!/^https?:$/.test(location.protocol))return
  const url=new URL(location.href)
  if(active)for(const k of ['part','board','die','core','link','mode'])url.searchParams.delete(k)
  const data={...commConfig,comm:commConfig.op,round:commRound+1,edge:commEdge}
  delete data.op
  for(const [key,value] of Object.entries(data)){
    if(active&&(key==='comm'||key==='mode'||value!==commConfigDefaults[key]))url.searchParams.set(key,value)
    else url.searchParams.delete(key)
  }
  if(url.href!==location.href)history.replaceState(history.state,'',url)
}
const commConfigDefaults={...commConfig,round:1,edge:0}
function stopCommunication(){
  clearInterval(commTimer);commTimer=null
  $('comm-play').textContent='▶'
  $('comm-play').setAttribute('aria-label','播放')
}
function leaveCommunication(){
  stopCommunication()
  commURL(false)
  delete window.__atlas.communication
}
function syncCommInputs(){
  const point=commConfig.op==='Send/Recv'
  $('comm-peer').hidden=!point
  $('comm-root').hidden=!point&&!['Reduce','Broadcast','Gather','Scatter'].includes(commConfig.op)
  for(const [key,values] of Object.entries(commChoices)){
    const el=$('comm-'+key)
    el.replaceChildren(...values.map(v=>new Option(commFields[key](v),String(v))))
    el.value=String(commConfig[key])
    if(key==='peer')el.options[commConfig.root].disabled=true
  }
  $('comm-size').title=collectives.operators[commConfig.op]
}
function computeComm(){
  commData=collectives.compute(commConfig)
  if(!Number.isInteger(commRound)||!commData.rounds[commRound])commRound=0
  if(!Number.isInteger(commEdge)||!commData.rounds[commRound].events[commEdge])commEdge=0
  syncCommInputs()
  drawCommStep()
}
for(const key of Object.keys(commChoices)){
  $('comm-'+key).onchange=e=>{
    stopCommunication()
    commConfig[key]=typeof commConfig[key]==='string'?e.target.value:Number(e.target.value)
    if(commConfig.peer===commConfig.root)commConfig.peer=(commConfig.root+1)%4
    if(key==='op'||key==='root'||key==='peer')commRound=commEdge=0
    if(['mode','npu','blade'].includes(key))selectView('communication',true)
    else{
      computeComm()
      if(key==='op')aimCommunication(true)
    }
  }
}
function aimCommunication(immediate){
  const w=stage.clientWidth,h=stage.clientHeight
  const above=comm.querySelector('.comm-controls').getBoundingClientRect().bottom+10
  const compact=matchMedia('(max-width:930px),(max-height:700px)').matches
  const below=$(compact?'comm-stats':'comm-player').getBoundingClientRect().top-22
  const width=Math.max(200,w-(w>1120?534:w>930?460:28)),height=Math.max(160,below-above)
  const single=commConfig.mode==='node'
  const span=Math.max((single?.94:1.99)*h/width,(single?.78:1.68)*h/height)
  panPixels.set(0,(h-above-below)/2)
  applyPan()
  aimAt(commDirection,detailRoot.position.toArray(),span/(.6096*Math.max(1,1.12/Math.max(camera.aspect,.3))),immediate)
}
function showCommunication(immediate){
  stopCommunication()
  computeComm()
  mountCommSites(commData.sites,commConfig.mode)
  aimCommunication(immediate)
}
function mountCommSites(sites,mode){
  commAssembly.clear()
  commAnchors.length=0
  const single=mode==='node'
  for(const site of sites){
    const code='N'+serial(site.blade)
    if(!commTrays.has(code)){
      const original=blades.find(b=>b.code===code)
      const tray=original.unit.clone()
      for(const part of tray.children)part.visible=part.name!=='coldplate'
      commTrays.set(code,tray)
    }
    const tray=commTrays.get(code)
    if(!site.rank||!single){
      const x=[-1,1,1,-1][site.rank],z=[-1,-1,1,1][site.rank]
      tray.position.set(single?0:x*.315,0,single?0:z*.465)
      tray.userData.assembly='R'+serial(site.rack)+' · '+code+' · NPU 刀片'
      commAssembly.add(tray)
    }
    const lids=tray.getObjectByName('chip-lids'),m=new THREE.Matrix4()
    lids.getMatrixAt(site.npu-1,m)
    commAnchors.push({lids,p:new THREE.Vector3().setFromMatrixPosition(m)})
  }
  // Scope hover descriptions to the currently represented cabinet.
  indexedRoots.delete(commAssembly)
  detailRoot.visible=true
  prepareShadows(commAssembly)
  const {bounds}=placeDetail(commAssembly)
  buildCommRoutes(single)
  grid.position.y=.8-bounds.getSize(new THREE.Vector3()).y/2-.035
}
function pickCommSite(mesh,npu,drill){
  let tray=mesh
  while(tray&&tray.parent!==commAssembly)tray=tray.parent
  if(!tray||selectedView!=='communication')return
  const site=commData.sites.find(s=>s.npu===npu&&commTrays.get('N'+serial(s.blade))===tray)
  if(drill){
    activeBlade=blades.find(b=>b.code===tray.name)
    selectedNpu=npu
    openMenu('npu-package')
  }else if(site)focusCommRank(site.rank)
  else if(commConfig.mode==='node'){
    commConfig.npu=npu
    selectView('communication',true)
  }
}
function focusCommRank(rank){
  const events=commData.rounds[commRound].events
  let index=events.findIndex(e=>e.from===rank)
  if(index<0)index=events.findIndex(e=>e.to===rank)
  if(index<0){
    commRound=commData.rounds.findIndex(r=>r.events.some(e=>e.from===rank||e.to===rank))
    if(commRound<0){commRound=0;return}
    index=commData.rounds[commRound].events.findIndex(e=>e.from===rank||e.to===rank)
  }
  commEdge=index
  drawCommStep()
}
function stepComm(delta){
  commRound=(commRound+delta+commData.rounds.length)%commData.rounds.length
  if(!commData.rounds[commRound].events[commEdge])commEdge=0
  drawCommStep()
}
$('comm-prev').onclick=()=>{stopCommunication();stepComm(-1)}
$('comm-next').onclick=()=>{stopCommunication();stepComm(1)}
$('comm-return').onclick=()=>openMenu('rack')
$('comm-play').onclick=()=>{
  if(commTimer)return stopCommunication()
  if(commRound===commData.rounds.length-1)stepComm(1)
  $('comm-play').textContent='Ⅱ'
  $('comm-play').setAttribute('aria-label','暂停')
  commTimer=setInterval(()=>{
    if(commRound===commData.rounds.length-1)return stopCommunication()
    stepComm(1)
  },1650)
}
for(let i=0;i<4;i++){
  const label=document.createElement('button')
  label.ondblclick=()=>{
    if(selectedView==='trace')return
    const site=commData.sites[i]
    pickCommSite(commAnchors[i].lids,site.npu,true)
  }
  label.onclick=()=>{if(selectedView==='trace')return traceRank(i);stopCommunication();focusCommRank(i)}
  $('comm-ranks').append(label)
  commLabels.push(label)
  const base=document.createElementNS(svgNS,'path')
  base.classList.add('under')
  const path=document.createElementNS(svgNS,'path')
  const arrow=document.createElementNS(path.namespaceURI,'path')
  $('comm-paths').append(base,path,arrow)
  commLines.push({base,path,arrow})
}
function drawCommStep(){
  const {sites,rounds,sent,received,total,cross,us}=commData
  const round=rounds[commRound],edge=round.events[commEdge]
  const src=sites[edge.from],dst=sites[edge.to]
  // Incoming and outgoing links share a riser at each site. Draw the selected one last.
  const selected=commLines[commEdge]
  $('comm-paths').append(selected.base,selected.path,selected.arrow)
  window.__atlas.communication={...commConfig,round:commRound+1,edge,...commData}
  $('comm-phase').textContent=round.phase+'　'+(commRound+1)+' / '+rounds.length
  const once=rounds.length===1
  for(const id of ['comm-prev','comm-play','comm-next'])$(id).disabled=once
  $('comm-steps').replaceChildren(...rounds.map((r,i)=>{
    const b=document.createElement('button')
    b.title=r.phase+' · 第 '+(i+1)+' 轮'
    b.setAttribute('aria-label',b.title)
    b.setAttribute('aria-pressed',String(i===commRound))
    b.onclick=()=>{stopCommunication();stepComm(i-commRound);$('comm-steps').children[i].focus({preventScroll:true})}
    return b
  }))
  $('comm-events').replaceChildren(...round.events.map((e,i)=>{
    const b=document.createElement('button')
    b.textContent=e.from+' → '+e.to+(e.chunk?'　'+e.chunk:'')
    b.title=commLocation(sites[e.from])+' → '+commLocation(sites[e.to])+' · '+bytesText(e.bytes)
    b.setAttribute('aria-pressed',String(i===commEdge))
    b.onclick=()=>{stopCommunication();commEdge=i;drawCommStep();$('comm-events').children[i].focus({preventScroll:true})}
    return b
  }))
  const target=commConfig.mode==='node'?'NPU '+serial(dst.npu):commLocation(dst)
  const hops={node:'刀片内 UB',rack:'L1',cross:'L1 → L2 → L1'}
  const routeLabel=$('comm-route')
  routeLabel.textContent=commLocation(src)+' → '+hops[commConfig.mode]+' → '+target+'　'+bytesText(edge.bytes)
  if(commConfig.mode==='cross'){
    // Reuse the 4+1 optical map. Pick the same plane and L2 device at both
    // ends. A deterministic example route, not a trace of an HCCL runtime.
    const path=document.createElement('div')
    const links=[src,dst].map(s=>fabricMap.pair('reference',s.rack,edge.from+1,1))
    const link=e=>{
      const a=document.createElement('a'),url=new URL(location.href)
      url.search=''
      url.searchParams.set('link','R'+serial(e.rack)+'-L1.'+serial(e.lane)+'-'+portName(e.port))
      a.href=url.href;a.target='_blank';a.rel='noopener'
      a.textContent=linkName(e)+' ↗'
      a.title=sourceName(e)+' '+portName(e.port)+' → '+receiverName(e)+' '+portName(e.peer)
      return a
    }
    path.append('参考路径　',link(links[0]),' → '+receiverName(links[0])+' → ',link(links[1]))
    routeLabel.append(path)
  }
  const row=(k,v)=>'<div><span>'+k+'</span><b>'+v+'</b></div>'
  const opticalTotals=new Map()
  if(commConfig.mode==='cross')for(const r of rounds)for(const e of r.events){
    for(const rank of [e.from,e.to]){
      const id=fabricMap.pair('reference',sites[rank].rack,e.from+1,1).number
      opticalTotals.set(id,(opticalTotals.get(id)||0)+e.bytes)
    }
  }
  window.__atlas.communication.opticalBytes=Object.fromEntries(opticalTotals)
  showCommCells(round,edge)
  $('comm-totals').innerHTML=row(collectives.operators[commConfig.op],bytesText(commConfig.size))+
    row('本轮发送',bytesText(round.total))+row('全组发送',bytesText(total))+row('跨柜发送',bytesText(cross))+
    row(edge.from+' → '+edge.to+' 合计',bytesText(rounds.flatMap(r=>r.events)
      .reduce((n,e)=>n+(e.from===edge.from&&e.to===edge.to?e.bytes:0),0)))+
    (opticalTotals.size?row('光纤逐跳累计',bytesText([...opticalTotals.values()].reduce((a,b)=>a+b,0))):'')+
    row('Rank '+edge.from+' 发送',bytesText(sent[edge.from]))+row('Rank '+edge.from+' 接收',bytesText(received[edge.from]))
  $('comm-time').innerHTML=row('本次理论耗时',(edge.bytes*8/(commConfig.gbps*1000)).toFixed(3)+' μs')+
    row('全程理论耗时',us.toFixed(3)+' μs')
  commLabels.forEach((label,i)=>{
    const site=sites[i]
    label.textContent='Rank '+i
    label.title=commLocation(site)+' · 发送 '+bytesText(sent[i])+' · 接收 '+bytesText(received[i])
    label.dataset.note=commConfig.mode==='node'?'NPU '+serial(site.npu):commLocation(site).replaceAll(' · ',' / ').replace('NPU ','')
    label.dataset.role=i===edge.from?'source':i===edge.to?'target':''
    label.disabled=!rounds.some(r=>r.events.some(e=>e.from===i||e.to===i))
  })
  commURL(true)
  requestRender()
}
// Build the twelve directed routes once per placement in world space.
// Y sets the sender's level. X and Z follow the blade width and depth.
let commRoutes=[]
function buildCommRoutes(single){
  const sites=commAnchors.map(anchor=>{
    anchor.world=anchor.p.clone().applyMatrix4(anchor.lids.matrixWorld)
    return anchor.world
  })
  commRoutes=sites.map((a,from)=>sites.map((b,to)=>{
    if(from===to)return null
    const height=Math.max(a.y,b.y)+(single ? .092+.022*from : .185+.048*from)
    const rise=a.clone().setY(height),drop=b.clone().setY(height)
    if(a.x===b.x||a.z===b.z)return [a,rise,drop,b]

    // Adjacent trays turn above their shared aisle. Opposite corners
    // take different axes so the two diagonals do not trace the same run.
    const diagonal=Math.abs(from-to)===2
    const axis=diagonal?(from%2?'z':'x'):((from<2)===(to<2)?'x':'z')
    const bend=single?(a[axis]+b[axis])/2:detailRoot.position[axis]
    const enter=rise.clone(),exit=drop.clone()
    enter[axis]=exit[axis]=bend
    return [a,rise,enter,exit,drop,b]
  }))
}
const commPoint=new THREE.Vector3()
function projectCommunication(events=commData.rounds[commRound].events,selected=commEdge){
  const w=stage.clientWidth,h=stage.clientHeight
  function screen(world){
    commPoint.copy(world).project(camera)
    return {x:(1+commPoint.x)*w/2,y:(1-commPoint.y)*h/2}
  }
  commAnchors.forEach(({world},i)=>{
    const {x,y}=screen(world)
    commLabels[i].style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)'
  })
  commLines.forEach(({base,path,arrow},i)=>{
    const e=events[i]
    base.style.display=path.style.display=arrow.style.display=e?'':'none'
    if(!e)return
    const route=commRoutes[e.from][e.to].map(screen)
    const d='M'+route.map(p=>p.x+' '+p.y).join('L')
    path.setAttribute('d',d)
    base.setAttribute('d',d)
    // Choose a visible straight run, never the chord across two corners.
    let segment=1,longest=0
    for(let j=1;j<route.length-2;j++){
      const p=route[j],q=route[j+1]
      const len=Math.hypot(q.x-p.x,q.y-p.y)
      if(len>longest){longest=len;segment=j}
    }
    if(longest<18)segment=route.length-2
    const start=route[segment],end=route[segment+1]
    const x=(start.x+end.x)/2,y=(start.y+end.y)/2
    const angle=Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI
    arrow.setAttribute('d','M8 0L-5 -5L-5 5Z')
    arrow.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')')
    path.classList.toggle('active',i===selected)
    arrow.classList.toggle('active',i===selected)
    arrow.classList.add('head')
  })
}

$('comm-toggle').onclick=()=>{
  const next=$('comm-stats').classList.toggle('expanded')
  $('comm-toggle').textContent=next?'流量':'分片'
  $('comm-toggle').setAttribute('aria-expanded',String(next))
  aimCommunication(true)
}
function showCommCells(round,edge){
  const el=$('comm-matrix')
  el.hidden=$('comm-toggle').hidden=!round.cells
  if(!round.cells){
    $('comm-stats').classList.remove('expanded')
    $('comm-toggle').textContent='分片'
    $('comm-toggle').setAttribute('aria-expanded','false')
    return
  }
  const reduce=['AllReduce','ReduceScatter'].includes(commConfig.op)
  const header=commConfig.op==='AlltoAll'?'来源':'分片'
  let html='<small>本轮结束 · '+(reduce?'已合并的卡数':'来源 Rank')+'</small><div><span>'+header+'</span>'
  for(const c of (commConfig.op==='AlltoAll'?'0123':'ABCD'))html+='<span>'+c+'</span>'
  round.cells.forEach((row,r)=>{
    html+='<span>Rank '+r+'</span>'
    row.forEach((mask,i)=>{
      const ranks=[0,1,2,3].filter(k=>mask&(1<<k))
      const active=r===edge.to&&i===(commConfig.op==='AlltoAll'?edge.from:'ABCD'.indexOf(edge.chunk))
      const value=mask?(reduce?ranks.length:ranks[0]):'–'
      html+='<b class="'+(active?'received':mask?'present':'')+'" title="'+(mask?'来自 Rank '+ranks.join('、'):'空位或已转发')+'">'+value+'</b>'
    })
  })
  el.innerHTML=html+'</div>'
}
