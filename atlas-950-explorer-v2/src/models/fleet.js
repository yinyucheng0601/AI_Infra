const fleetPanel=$('fleet')
const fleetState={id:'950-256',rack:1,node:1,chip:1,lane:1,port:1,detail:false,access:false,split:false,peer:8}
const fleetConfig=()=>fleetData.catalog.find(c=>c.id===fleetState.id)
let fleetRoot,fleetDir,fleetExtent
Object.assign(partTips,{
  podRack:['计算柜 R#','查看本柜节点及其接入路径。'],
  podSwitch:['互联柜 U#','查看接入这台互联柜的计算柜。'],
  podCable:['互联链路','沿正交路径连接两端。'],
  podNode:['计算节点 #','选择节点查看内部器件。'],
  podChip:['NPU #','选择处理器以定位所属节点和关联接口。'],
  podCpu:['主处理器','负责通用计算与调度。'],
  podFan:['风扇组','从机框后部排出热空气。'],
  podSlot:['内存槽','主处理器的内存接口。'],
  podDrive:['存储盘位','位于节点前部的存储接口。'],
  podPort:['网络接口 #','连接节点和外部网络。'],
  podPower:['供电模块','为节点供电。'],
  podCool:['液冷冷板 #','覆盖相邻两颗处理器。']
})
function readFleet(p){
  const s=fleetState
  if(fleetData.catalog.some(c=>c.id===p.get('cluster')))s.id=p.get('cluster')
  const c=fleetConfig()
  for(const [key,max] of Object.entries({rack:c.racks,node:c.nodes,chip:c.chips,lane:4,port:32,peer:15})){
    const n=Number(p.get(key))
    if(Number.isInteger(n)&&n>=(key==='peer'?0:1)&&n<=max)s[key]=n
  }
  s.detail=p.get('detail')==='1'
  s.access=!c.fabric||p.get('access')==='1'
  s.split=c.map==='cloud'&&p.get('split')==='1'
}
function fleetLink(c){
  const {rack,node,chip,lane,port,access,split,peer}=fleetState
  const local=((rack-1)*c.nodes+node-1)*c.chips+chip
  if(c.type==='650e'){
    const id=local-1,other=id===peer?(peer+8)%16:peer
    const n=fleetData.direct.findIndex(([a,b])=>a===Math.min(id,other)&&b===Math.max(id,other))+1
    return {number:n,title:`N${Math.floor(id/8)+1} · ${serial(id%8+1)} → N${Math.floor(other/8)+1} · ${serial(other%8+1)}`,rate:112,unit:'GB/s',peer:other,access:true}
  }
  if(access||!c.fabric){
    const a2=c.type==='a2',dt=c.type==='950'
    const end=a2?'RoCE '+(chip%2?'A':'B'):dt?'L1.'+serial(lane):c.type==='flex'?'P'+serial(4*((chip-1)%8)+1)+'–'+serial(4*((chip-1)%8)+4):'节点接入'
    return {number:local,title:`N${serial(node)} · NPU ${serial(chip)} → ${end}`,access:true,
      rate:a2?200:dt?1.68:0,unit:a2?'Gbit/s':'TB/s'}
  }
  if(c.map){
    const edge=fabricMap.pair(split?'split':c.map,rack,lane,port)
    return {edge,number:edge.number,cabinet:edge.cabinet,title:`L1.${serial(lane)} / ${portName(port)} → ${receiverName(edge)} / ${portName(edge.peer)}`,rate:800,unit:'Gbit/s'}
  }
  const cabinet=1+Math.floor((rack-1)*c.fabric/c.racks)
  return {number:c.total+rack,cabinet,title:`R${serial(rack)} → U${serial(cabinet)} · 接入段`,rate:0}
}
function fleetPlan(c){
  const groups=c.racks>32?8:c.racks>8?c.racks/8:1
  const nr=c.racks/groups,nu=c.fabric/groups,cols=nr+nu
  const result=[]
  for(let row=0;row<groups;row++){
    let r=row*nr,u=row*nu
    for(let i=0;i<cols;i++){
      const net=i>=Math.floor(nr/2)&&i<Math.floor(nr/2)+nu
      result.push({net,id:net?++u:++r,x:(i-(cols-1)/2)*.8,z:(row-(groups-1)/2)*2.05})
    }
  }
  return result
}
function fleetPart(root,kind,id,selected){
  const part=piece(root,kind,id)
  if(selected)root.userData.selection.add(part.part)
  return part
}
function fleetCable(root,points,active){
  const g=fleetPart(root,'podCable','@'+root.userData.cableIndex++,active)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],center=a.map((x,k)=>(x+b[k])/2)
    const thick=active?.036:.014
    const size=a.map((x,k)=>Math.abs(b[k]-x)+thick)
    slab(g,'edge',...center,...size)
  }
}
function fleetOverview(root,c,link){
  const layout=fleetPlan(c),s=fleetState
  const anchor=layout.find(p=>p.id===s.rack&&!p.net)
  const compact=c.racks>32
  for(const p of layout){
    const {net,id,x,z}=p,chosen=net?id===link.cabinet:id===s.rack
    const body=fleetPart(root,net?'podSwitch':'podRack',id,chosen)
    slab(body,'iron',x,1.125,z,.60,2.25,1.34)
    slab(body,'dark',x,1.10,z+.67,.55,2.13,.046)
    for(const side of bilateral)slab(body,'steel',x+side*.285,1.125,z+.69,.026,2.25,.042)
    slab(body,'edge',x,2.26,z,.6,.024,1.34)
    if(!compact||chosen)stamp(body,(net?'U':'R')+serial(id),x,2.028,z+.703,.36,.126)
    const fullRack=!net&&c.type==='950'&&!compact
    const rows=net&&c.map?c.racks/c.fabric:net?8:fullRack?18:c.nodes
    for(let j=0;j<rows;j++){
      const y=1.05+(.5-(j+.5)/rows)*1.54,h=1.54/rows
      const computeRow=!fullRack||j>=5&&j<13
      const converter=fullRack&&(j===4||j===13)
      slab(body,net?'steel':'plate',x,y,z+.703,.51,h*.9,.033)
      slab(body,'black',x,y,z+.722,.43,h*.69,.016)
      if(compact)continue
      if(net||converter){
        for(let col=0;col<8;col++)slab(body,'pale',x+(col-3.5)*.05,y,z+.735,.04,h*.39,.012)
      }else{
        grille(body,x,y,z+.733,.40,h*.6,'front',.012)
        for(const side of bilateral)slab(body,fullRack&&computeRow?'red':'edge',x+.24*side,y,z+.74,.018,h*.66,.044)
      }
    }
    if(!net&&c.fabric){
      const cabinet=chosen&&link.cabinet?link.cabinet:1+Math.floor((id-1)*c.fabric/c.racks)
      const end=layout.find(o=>o.net&&o.id===cabinet)
      const h=2.48+.055*(id%4),a=z-.4+.096*(id%8)
      const points=[[x,2.27,a],[x,h,a],[end.x,h,a],[end.x,h,end.z+(a-z)],[end.x,2.27,end.z+(a-z)]]
      fleetCable(root,points,chosen&&!link.access)
      if(chosen&&!link.access)link.length=Math.ceil(points.slice(1).reduce((v,b,i)=>v+b.reduce((n,t,j)=>n+Math.abs(t-points[i][j]),0),0)*2)/2
    }
  }
  if(c.type==='a2')for(let i=0;i<3;i++)for(const z of [-.27,.27]){
    const x=layout[i].x
    fleetCable(root,[[x,2.27,z],[x,2.48,z],[x+.8,2.48,z],[x+.8,2.27,z]],s.rack===i+1||s.rack===i+2)
  }
  if(link.access){
    const x=anchor.x,z=anchor.z
    const y=1.05+(.5-(c.type==='950'&&!compact?(s.node+4.5)/18:(s.node-.5)/c.nodes))*1.54
    fleetCable(root,[[x,y,z+.75],[x+.33,y,z+.75],[x+.33,y,z-.48],[x+.33,1.8,z-.48],[x,1.8,z-.48]],true)
  }
  fleetDir=compact?[.22,1.24,1]:[.38,.58,1]
}
function fleetNode(root,c,link){
  const s=fleetState,a2=c.type==='a2',flex=c.type==='flex',dual=c.type==='650e'
  const air=!flex&&!a2&&c.type!=='950'
  const centers=[]
  const units=flex||dual?2:1
  for(let q=0;q<units;q++){
    const x=(q-(units-1)/2)*1.38,base=piece(root,'podNode',dual?q+1:s.node)
    slab(base,'iron',x,0,0,1.18,.09,1.89)
    slab(base,'trayBoard',x,.05,0,1.13,.024,1.84)
    for(const side of bilateral)slab(base,'edge',x+side*.574,.09,0,.022,.15,1.87)
    for(let k=0;k<8;k++){
      const id=q*8+k+1,px=x+((k%4)-1.5)*.256,pz=Math.floor(k/4)*.85-.44
      centers.push([px,.143,pz])
      const chosen=dual?(id===(s.node-1)*8+s.chip||id===link.peer+1):id===s.chip
      const chip=fleetPart(root,'podChip',id,chosen)
      slab(chip,'dark',px,.09,pz,.238,.063,.25)
      slab(chip,brass,px,.124,pz,.209,.012,.216)
      slab(chip,0xc9c9c9,px,.144,pz,.198,.03,.205)
      stamp(chip,serial(k+1),px,.16,pz,.114,.066,'top','#282828')
    }
    // Mounting rails, heat spreaders and paired contact runs stay batched.
    for(let i=0;i<4;i++){
      const dx=x+(i-1.5)*.256
      for(const side of bilateral){
        const dz=side*.44
        for(let j=0;j<8;j++)slab(base,brass,dx+(j-3.5)*.016,.065,dz-side*.16,.003,.003,.08)
        for(const r of bilateral)for(const k of bilateral)pin(base,'pale',dx+r*.109,.127,dz+k*.112,.007,.009)
        for(let j=0;j<10;j++)slab(base,'steel',dx+(j-4.5)*.021,.102,side*.608,.01,.081,.048)
      }
    }
    if(flex||c.type==='950')for(let k=0;k<4;k++){
      const g=piece(root,'podCool',q*4+k+1)
      const dx=x+(k%2-.5)*.512,dz=Math.floor(k/2)*.85-.44
      slab(g,'steel',dx,.34,dz,.48,.03,.185)
      for(const side of bilateral)pin(g,brass,dx+.185*side,.37,dz,.021,.04)
    }
    const cpu=piece(root,'podCpu'),mem=piece(root,'podSlot')
    const count=a2?4:flex?(q?0:2):air?1:0
    const height=a2?.42:.13
    if(a2)slab(cpu,'pcb',x,.36,0,1.1,.03,.45)
    for(let i=0;i<count;i++){
      const cx=x+((i+.5)/count-.5)*1.05
      slab(cpu,'plate',cx,height,0,.18,.068,.19)
      slab(cpu,0xbcbcbc,cx,height+.041,0,.143,.02,.15)
    }
    if(a2||flex&&!q)for(let i=0;i<(a2?32:24);i++)slab(mem,'steel',x+((i+.5)/(a2?32:24)-.5)*1.06,height,i%2?.167:-.167,.015,.092,.108)
    const fans=air?30:a2?8:flex&&!q?5:0,cols=air?10:fans
    const fan=piece(root,'podFan')
    for(let i=0;i<fans;i++){
      const dx=x+(((i%cols)+.5)/cols-.5)*1.08,dy=.14+Math.floor(i/cols)*.115
      slab(fan,'dark',dx,dy,-.81,1.05/cols,.11,.12)
      pin(fan,'edge',dx,dy,-.74,.047,.025,'z')
      pin(fan,'black',dx,dy,-.72,.035,.02,'z')
    }
    if(!q||dual)for(let i=0;i<(air?6:a2?4:flex?2:0);i++){
      const n=air?6:a2?4:2
      const g=piece(root,'podPower')
      slab(g,'steel',x+((i+.5)/n-.5)*1.1,air?.5:.29,-.79,1.04/n,.11,.27)
    }
    if(a2||flex&&!q)for(let i=0;i<10;i++)slab(piece(root,'podDrive'),'iron',x+(i-4.5)*.106,.156,.736,.097,.048,.21)
    for(const side of bilateral)for(let k=0;k<5;k++)pin(base,'pale',x+.573*side,.172,(k-2)*.418,.014,.009)
    const ports=flex?32:a2?8:0
    for(let i=0;i<ports;i++){
      const chosen=Math.floor(i/(flex?4:1))+q*8+1===s.chip
      const g=fleetPart(root,'podPort',q*32+i+1,chosen)
      const dx=x+((i%16+.5)/Math.min(ports,16)-.5)*1.07,dy=.084+Math.floor(i/16)*.053
      slab(g,'edge',dx,dy,.938,.058,.046,.059)
      slab(g,'black',dx,dy,.97,.045,.034,.008)
    }
    stamp(base,flex?(q?'上层':'下层'):c.type==='650e'?'N0'+(q+1):fleetData.specs[c.type][0],x,.064,.61,.32,.072,'top')
  }
  if(dual){
    const a=centers[(s.node-1)*8+s.chip-1],b=centers[link.peer]
    fleetCable(root,[a,[a[0],.33,a[2]],[a[0],.33,b[2]],[b[0],.33,b[2]],b],true)
  }
  fleetDir=[.34,1.43,1]
}
function releaseFleet(){
  if(!fleetRoot)return
  fleetRoot.traverse(o=>{
    if(o.isInstancedMesh){
      hoverGeometry.get(o)?.dispose()
      o.dispose()
    }
    else if(o.isMesh&&o.geometry!==unitBox&&o.geometry!==unitRound)o.geometry.dispose()
  })
  fleetRoot.removeFromParent()
  fleetRoot=null
}
function fleetAim(now){
  const {x,y,z}=fleetExtent
  const v=new THREE.Vector3(...fleetDir).normalize(),u=new THREE.Vector3(v.z,0,-v.x).normalize()
  const up=new THREE.Vector3().crossVectors(v,u)
  labFit((x*u.x-z*u.z)*1.14,(x*Math.abs(up.x)+y*up.y+z*Math.abs(up.z))*1.14,fleetDir,now)
}
function showFleet(now){
  releaseFleet()
  const c=fleetConfig(),link=fleetLink(c),s=fleetState
  const root=fleetRoot=group(null,c.name)
  root.userData.assembly=c.name+' · '+c.total+' 卡'
  root.userData.selection=new Set()
  root.userData.cableIndex=0
  if(s.detail)fleetNode(root,c,link)
  else{
    fleetOverview(root,c,link)
    // Normalize only display units. The 3° camera has a 200-unit orbit limit.
    // Leave modeled cable lengths in metres before scaling.
    root.scale.setScalar(1/Math.max(2,c.racks>32?12:c.racks>8?6:c.racks))
  }
  flushParts()
  detailRoot.visible=true
  prepareShadows(root)
  highlightParts(root,root.userData.selection)
  const {bounds}=placeDetail(root)
  fleetExtent=bounds.getSize(new THREE.Vector3())
  grid.position.y=.8-fleetExtent.y/2-.04
  fleetAim(now)
  drawFleet(c,link)
}
function fleetRefresh(){
  selectView('cluster',true)
}
function fleetHit(part){
  if(!part)return
  const s=fleetState,c=fleetConfig(),id=+part.id
  if(part.kind==='podRack'){
    if(id===s.rack)s.detail=true
    s.rack=id
  }else if(part.kind==='podSwitch'){
    s.rack=1+Math.floor((id-1)*c.racks/c.fabric)
    s.access=false
    if(c.map)s.lane=1+Math.floor((id-1)*4/c.fabric)
    s.split=false
  }else if(part.kind==='podChip'||part.kind==='podPort'||part.kind==='podCool'){
    let n=part.kind==='podPort'?Math.ceil(id/(c.type==='flex'?4:1)):part.kind==='podCool'?2*id-1:id
    if(c.type==='650e'){s.node=Math.ceil(n/8);n=(n-1)%8+1}
    s.chip=n
    s.access=true
  }else if(part.kind==='podCable'){
    const edge=fleetLink(c).edge
    if(edge)return openOptical(edge)
    s.detail=true
  }else return
  fleetRefresh()
}
function sparkline(stats){
  const path=stats.history.map((n,i)=>(i?'L':'M')+(i*4.6).toFixed(1)+' '+(60-.6*n).toFixed(1)).join('')
  return `<svg viewBox="0 0 272 62" role="img" aria-label="60 个利用率样本"><path fill="#244149" d="${path}V62H0Z"/><path d="${path}" stroke="#8ce8fc" stroke-width="1.6" fill="none"/></svg>`
}
function drawFleet(c,link){
  const s=fleetState,{detail,rack,node,chip,lane,port}=s
  const choose=(key,n,v,prefix)=>labChoice('fleet-'+key,numbered(n,i=>prefix+serial(i+1)).map(([i,name])=>[i+1,name]),v,prefix)
  const specs=fleetData.specs[c.type]
  const avg=c.id==='950-8192'?[8192,{FP8:8000,FP4:16000}]:fleetData.averages[c.type]
  const avgText=avg?Object.entries(avg[1]).map(([key,p])=>opMetric(key+' · '+(key==='INT8'?'TOPS':'TFLOPS'),opFmt(p*1000/avg[0],4))).join(''):''
  $('fleet-choices').innerHTML=labChoice('fleet-id',fleetData.catalog.map(a=>[a.id,a.name+' · '+a.total+' 卡']),s.id,'设备配置')+
    choose('rack',c.racks,rack,'R')+`<button id="fleet-detail">${detail?'集群概览':'节点拆解'}</button>`
  const addr=choose('node',c.nodes,node,'N')+choose('chip',c.chips,chip,'NPU ')
  const access=link.access
  const ports=c.map&&!access?choose('lane',4,lane,'L1.')+choose('port',32,port,'P')+
    (c.map==='cloud'?labChoice('fleet-split',[[false,'同柜'],[true,'跨柜']],s.split,'L2 配对'):''):''
  const branches=access&&c.type==='950'?choose('lane',4,lane,'L1.'):''
  const length=access?(35+5*((node-1)%4))/100:link.length
  const stats=length&&link.rate&&fleetData.samples(link.number,access,length,link.rate)
  const peer=c.type==='650e'?labChoice('fleet-peer',numbered(16,i=>`N${1+Math.floor(i/8)} · ${serial(i%8+1)}`).filter(([i])=>i!==(node-1)*8+chip-1),link.peer,'直连对端'):''
  const controls=access?addr+branches:ports
  $('fleet-info').innerHTML=`<h3>${c.name}<small>${specs[0]}</small></h3>
    <div class="fleet-count">${c.racks} × ${c.nodes} × ${c.chips} <b>= ${c.total} NPU</b></div>
    ${opMetric('计算柜 / 互联柜',c.racks+' / '+c.fabric)}
    <p>${c.note}</p>
    ${c.fabric?labTabs('branch',['柜内接入','柜间上联'],access?0:1):''}
    <div class="fleet-picks">${controls}</div>
    ${peer?opMetric('直连对端',peer):''}
    <h4>${c.map||access?'L'+String(link.number).padStart(3,'0'):'柜间路径'} <small>R${serial(rack)}</small></h4>
    <div class="fleet-target">${link.title}</div>
    ${link.edge?`<button id="fleet-optical">查看两端光口 →</button>`:''}
    ${stats&&c.type==='950'?`<h4>模拟采样 · 60 秒 <small>${stats.u}%</small></h4>
      ${sparkline(stats)}${opMetric('吞吐量',opFmt(stats.throughput)+' '+link.unit)}
      ${opMetric('模型线长 / 时延',length.toFixed(2)+' m / '+stats.latency.toFixed(2)+' μs')}`:''}
    ${!link.rate&&c.type==='950'?'<p>仅展示柜组接入，未分配逐口带宽。</p>':''}
    ${c.type==='650e'?opMetric('每条双向 / 单向','896 / 448 Gbit/s'):''}
    ${c.type==='950'&&c.map?opMetric('L1 / 上联口',c.racks*4+' / '+c.racks*128):''}
    ${c.type==='flex'&&access?opMetric('所在抽屉',chip<=8?'下层':'上层'):''}
    ${detail&&!access?`<div class="fleet-picks">${addr}</div>`:''}
    ${c.type==='950'?'<button id="fleet-rack">进入计算柜 →</button><button id="fleet-blade">定位刀片 →</button>':''}
    <details ${detail?'open':''}><summary>设备规格</summary>${specs.slice(1).map(line=>`<p>${line}</p>`).join('')}</details>
    ${avg?`<details><summary>整机折算 · 每颗均值</summary>${opMetric('配置除数',avg[0]+' 颗')}${avgText}</details>`:''}`
  const {id,...rest}=s
  labURL({cluster:id,...rest,access:+s.access,split:+s.split,detail:+s.detail})
}
fleetPanel.onchange=e=>{
  const key=e.target.id.slice(6),v=e.target.value,s=fleetState
  if(key==='id'){
    Object.assign(s,{id:v,node:1,chip:1,rack:1,lane:1,port:1,peer:8,split:false,access:!fleetConfig().fabric})
  }else s[key]=key==='split'?v==='true':Number(v)
  fleetRefresh()
}
fleetPanel.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const s=fleetState
  if(b.id==='fleet-rack')return openMenu('rack')
  if(b.id==='fleet-blade'){
    activeBlade=blades.find(v=>v.code==='N'+serial(s.node))
    return openMenu('npu-blade')
  }
  if(b.id==='fleet-optical')return openOptical(fleetLink(fleetConfig()).edge)
  if(b.id==='fleet-detail')s.detail=!s.detail
  else if(b.dataset.branch!==undefined)s.access=b.dataset.branch==='0'
  else return
  fleetRefresh()
}
