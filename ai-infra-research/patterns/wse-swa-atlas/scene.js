'use strict';
// World units. Every object, relation and hit target travels with the same transform.
const W=1536,H=876, $=id=>document.getElementById(id)
const {groups,cores,windows}=SWA
const ink='#f2f2f4',muted='#a6a6ad',purple='#bda1ff',amber='#f2c45f',cyan='#7bd6f2',black='#111113',sourceTint='var(--source-tint)',sourceLink='var(--source-link)'
const stages=[
  ['载入 Q / KV','打包 Query，按有效窗口位置解码 KV。','query_src','query','window_pool','kv_block','positions','visible','mode','count'],
  ['QKᵀ','沿 512 维分 8 个 K64 块累加分数。','query','kv_block'],
  ['交换峰值','每核贡献 32 个局部最大值，五核各收集 5 组统计量。','local_stat','all_stats','sink'],
  ['计算指数','合并峰值，计算 exp(score − peak)。','all_stats','sink'],
  ['交换分母','复用统计缓冲区，交换局部和并计入一次 sink。','local_stat','all_stats','sink'],
  ['计算 PV','概率与 V 相乘，每个 PE 产生 8 行有效部分结果。','partial_o','kv_block'],
  ['核内同步','各核的 4 个 PE 发布部分结果后才能进行组内收集。','partial_o','member'],
  ['收集结果','每轮各核贡献 4 行，组根收集 20 行后写回，共 8 轮。','partial_o','gathered_o'],
  ['根核写回','根核逐轮合并 5 份贡献，写出 32 × 512 的 BF16 结果。','gathered_o','output']
]
const baseBuffer=['query_src','query','local_stat','all_stats','local_stat','partial_o','partial_o','gathered_o','output']
const stepFor={query_src:0,query:1,window_pool:0,kv_block:1,local_stat:2,all_stats:2,partial_o:5,gathered_o:7,output:8,sink:3,member:6}
const hex=n=>'0x'+n.toString(16).toUpperCase()
const size=n=>n>=1024&&n%1024===0?n/1024+' KiB':n+' B'
const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const rect=(x,y,w,h,fill,rx=4,cls='face')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" class="${cls}"/>`
const dot=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const txt=(x,y,str,sz=14,color=ink,weight=500,align='start',cls='')=>`<text x="${x}" y="${y}" class="${cls}" text-anchor="${align}" font-size="${sz}" font-weight="${weight}" fill="${color}" dominant-baseline="central">${escapeText(str)}</text>`
const mid=(x,y,s,n,c,w,cl)=>txt(x,y,s,n,c,w,'middle',cl)
const end=(x,y,s,n,c,w,cl)=>txt(x,y,s,n,c,w,'end',cl)
const path=(d,c='#9baeca',w=1.5,arrow=false,extra='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${arrow?'marker-end="url(#arrow)"':''} ${extra}/>`
const hit=(action,hint,body)=>`<g role="button" tabindex="0" data-a="${action}" aria-label="${escapeText(hint)}">${body}</g>`
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const windowRange=r=>windows[r].join('–')
function context(s){
  const ids=groups[s.group],id=ids[s.lane],root=ids[0],head=s.group%2*32,lo=head+8*s.pe
  const net=s.step>=5?7:s.step>=4?4:2
  const cpu=samples.cases[s.sample][s.group>>1]
  const valid=cpu.slots.flatMap((slot,w)=>slot>=0?[w]:[])
  const counts=windows.map(([a,z])=>valid.filter(i=>i>=a&&i<=z).length)
  return {...s,cpu,valid,counts,ids,id,root,head,lo,net,q:s.group>>1,reticle:cores[id].reticle}
}
function scoreLabel(s,i,p,row,col){
  const w=windows[i][0]+col,h=s.head+8*p+row,j=s.valid.indexOf(w)
  return j<0?'无效位置 · 跳过':`KV slot ${s.cpu.slots[w]} · Score ${s.cpu.scores[h][j].toFixed(5)} · P ${s.cpu.prob[h][j].toPrecision(4)}`
}
function bufferInfo(s,key){
  const owner=['output','gathered_o'].includes(key)?s.root:key==='all_stats'?s.ids[s.peer]:s.id
  const b=cores[owner].buffers[key]
  return {...b,owner,address:b.base+b.offset}
}
const rangeTip=(s,r,p)=>`C${s.ids[r]} · PE ${p}   /   Query ${s.q}\nHead ${s.head+p*8}–${s.head+p*8+7}   ·   Window ${windowRange(r)}`

const g=(x,y,body,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`
const note=(x,y,v,c=muted,n=14)=>txt(x,y,v,n,c,500,'start','mono')
const label=(i,y,name,sub)=>note(6,y-24,'0'+i,muted,13)+txt(6,y,name,18,ink,620)+txt(6,y+24,sub,14,muted)
function volume(name,rows,cols,w,h,color,shape){
  const model={name,key:'swa',shape,rows,cols,width:w,height:h,cellWidth:w/cols,cellHeight:h/rows,
    unitRows:shape[0]/rows,unitCols:shape[1]/cols,dtype:'BF16',location:'SRAM'}
  return `<g fill="${color}" class="volume">${TensorStage(model)}</g>`
}
const mono=(x,y,t,n=13,color=ink)=>mid(x,y,t,n,color,580,'mono')
// A common trunk links the selected core column to each set of five windows.
function mappingBus(anchor,ports,track,s){
  const [x,y]=anchor
  const branch=i=>{
    const [u,v]=ports[i],on=s.lock&&i===s.lane
    const c=on?sourceTint:'#969698'
    return path(`M${x} ${y}V${track}H${u}V${v}`,c,on?2:1.2,false,on?'':'opacity=".58" stroke-dasharray="3 4"')+dot(u,v,on?3:2,c)
  }
  const left=Math.min(x,...ports.map(p=>p[0])),right=Math.max(x,...ports.map(p=>p[0]))
  return path(`M${x} ${y}V${track} M${left} ${track}H${right}`,'#858589',1.2,false,'stroke-dasharray="3 4"')+
    seq(5,i=>i===s.lane&&s.lock?'':path(`M${ports[i][0]} ${track}V${ports[i][1]}`,'#858589',1.2,false,'stroke-dasharray="3 4"')+dot(...ports[i],2,muted))+
    (s.lock?branch(s.lane):'')
}
function tensorLayer(s,detail){
  const p=Mapping.plane(154,28)
  let b=label(1,83,'Tensor','张量切分'),face='',tags=''
  const ports=[]
  const text=(x,y,value,n=16,c=ink,anchor='middle')=>txt(x,y,value,n,c,560,anchor)
  const fields=[[0,126,'Q','32 × 512',sourceTint],[146,114,'Kᵀ','512 × 128',purple],[291,286,'Score → Softmax','32 × 128',amber],[610,86,'V','128 × 512',purple],[717,107,'O','32 × 512',cyan]]
  for(const [x,w,name,shape,c] of fields){
    face+=rect(x-4,-3,w+8,122,'#222224',4)
    tags+=text(x,-17,name,17,c,'start')+text(x+w,-17,shape,13,ink,'end')
  }
  for(let pe=0;pe<4;pe++){
    const on=pe===s.pe&&s.lock
    face+=hit('pe:'+pe,rangeTip(s,s.lane,pe)+' · 5 核共用 Q',g(0,pe*29,volume('Q',1,8,126,27,on?sourceTint:'#455579',[8,512])))
    tags+=text(63,pe*29+13.5,'H'+(s.head+pe*8)+'–'+(s.head+pe*8+7),14,on?black:ink)
  }
  for(let i=0;i<5;i++){
    const [a,z]=windows[i],n=z-a+1,sel=s.lock&&s.lane===i
    const x=291+286*a/128,w=286*n/128-3
    const kw=114*n/128-2,kh=116*n/128-2
    face+=hit('key:'+i,'Kᵀ · C'+s.ids[i]+' · Window '+windowRange(i)+' · 有效 '+s.counts[i],g(146+a*114/128,0,volume('K',8,1,kw,114,!s.counts[i]?'#333237':sel?purple:'#655587',[512,n])))
    face+=hit('value:'+i,'V · C'+s.ids[i]+' · Window '+windowRange(i)+' · 有效 '+s.counts[i],g(610,a*116/128,volume('V',1,4,86,kh,!s.counts[i]?'#333237':sel?purple:'#655587',[n,512])))
    for(let j=0;j<4;j++){
      const hot=sel&&j===s.pe,y=j*29
      const valid=s.counts[i]
      let box=rect(x,y,w,27,!valid?(hot?'#775e35':'#333237'):hot?'#ffda77':sel?'#e9af49':s.lock&&j===s.pe?'#c7923f':'#67552f',2)
      if(detail===2){
        const pitch=w/n
        box+=seq(n,k=>s.cpu.slots[a+k]<0?rect(x+k*pitch,y,pitch,27,'#2d2d31',0):'')
        box+=seq(n-1,k=>path(`M${x+(k+1)*pitch} ${y}v27`,black,.25))+seq(7,k=>path(`M${x} ${y+27*(k+1)/8}h${w}`,black,.25))
        if(hot&&s.index)box+=rect(x+s.index.col*pitch,y+s.index.row*27/8,pitch,27/8,black,0)
        box+=`<g data-grid="${i}:${j}" data-offset="${x},${y},${w},${n}">${rect(x,y,w,27,'transparent',0)}</g>`
      }else{
        const values=s.cpu.scores[s.head+j*8+(s.index?.row??0)].filter((v,k)=>s.valid[k]>=a&&s.valid[k]<=z)
        const peak=valid?Math.max(...values):null
        tags+=text(x+w/2,y+13.5,valid?peak.toFixed(2):'—',13,valid&&(sel||s.lock&&j===s.pe)?black:ink)
      }
      face+=hit('tile:'+i+':'+j,rangeTip(s,i,j)+'\nScore · 8 × '+n+' · FP32',box)
    }
    tags+=text(x+w/2,133,windowRange(i),13,sel?amber:ink)
    ports.push(p.at(x+w/2,145))
  }
  face+=hit('buffer:output','L0/ctx · 根核 C'+s.root+' · 32 KiB',g(717,0,volume('O',4,8,107,114,s.step===8?cyan:'#73a0b2',[32,512])))
  tags+=text(770,57,'C'+s.root,20,black)+''
  for(const [x,t] of [[136,'×'],[275,'→'],[594,'×'],[707,'→']])tags+=text(x,57,t,19)
  b+=p.wrap(face+tags)
  const h=s.lo+(s.index?.row??0)
  const scores=s.cpu.scores[h],peak=scores.length?Math.max(...scores):null
  const selected=s.index?windows[s.lane][0]+s.index.col:null
  const ix=s.valid.indexOf(selected)
  const readout=selected!==null?(ix<0?'W'+selected+' · 无效位置':`W${selected} → KV ${s.cpu.slots[selected]} · ${scores[ix].toFixed(4)}`):peak===null?'空窗口':`峰值 ${peak.toFixed(3)} · W${s.valid[scores.indexOf(peak)]}`
  b+=note(6,124,'CPU · '+s.valid.length+'/128',cyan,13)+note(6,145,'行内峰值',muted,13)
  b+=note(154,161,readout,amber,13)+end(978,161,`H${h} · O[0] ${s.cpu.output[h][0].toFixed(4)}`,14,cyan,500,'mono')
  return {b,ports}
}
function chipLayer(s){
  const p=Mapping.plane(154,205),gridH=142,captionH=22
  const tiles=[],rails=[]
  let b=label(2,276,'Placement','120 Core'),input,output
  for(let r=0;r<4;r++){
    const start=r*208
    for(let j=0;j<30;j++){
      const id=r*30+j,c=cores[id],x=start+6+j%6*32,y=4+Math.floor(j/6)*28
      const worker=c.group!==undefined,root=c.lane===0,member=c.group===s.group
      const on=member&&s.lock&&id===s.id,recv=member&&s.lock&&id===s.ids[s.peer]
      const fill=on?sourceTint:recv?cyan:member?sourceLink:root?'#73737b':worker?'#48484e':'#29292d'
      const hint=worker?`R${r} · C${id} · ${root?'根核':'计算核'}\nQuery ${c.group>>1} · H${c.group%2*32}–${c.group%2*32+31} · Window ${windowRange(c.lane)}`:`C${id} · 仅启动，未分配 SWA 分片`
      if(id===s.id){
        // All five workers share a column. Route along its gutters and around the caption.
        input=p.at(x+30,0)
        output=p.at(start+3,gridH+captionH)
        if(on)rails.push([input,p.at(x+30,y+12),p.at(x+28,y+12)],
                         [p.at(x,y+12),p.at(x-2,y+12),p.at(x-2,gridH),p.at(start+3,gridH),output])
      }
      tiles.push({x,y,width:28,height:24,fill,draw(){
        const node=p.wrap(rect(x,y,28,24,'transparent',2)+mono(x+14,y+12,id,id>=100?12.5:14,member?black:worker?ink:'#85858a'))
        return worker?hit('core:'+id,hint,node):`<g data-info="${hint}">${node}</g>`
      }})
    }
  }
  const plate=Mapping.plate(p,824,gridH,'main-120',tiles,captionH)
  b+='<g data-plate="main-120">'+plate.body+plate.face(seq(4,r=>note(10+r*208,11,'R'+r+(s.reticle===r?'   ·   Q'+s.q+' / H'+s.head+'–'+(s.head+31):'   ·   30 Core'),s.reticle===r?sourceTint:muted,13)))+'</g>'
  return {b,input,output,rail:rails.map(pts=>Mapping.runWire(pts,sourceTint,2)).join('')}
}
// Compute Explorer's static lane grid, one cell per window position.
function lanes(s,detail){
  const p=Mapping.plane(160,436)
  const blocks=s.ids.map((core,index)=>{
    const [start,end]=windows[index],slots=end-start+1,validCount=s.counts[index]
    const entries=Array.from({length:slots},(_,iteration)=>({id:start+iteration,iteration}))
    return {index,core,validCount,entries,sb0Count:validCount,cmpCount:0}
  })
  const {positions,html}=assignmentLayout({blocks})
  const lanes=html.replace(/(\d+) 个位置/g,'$1 有效').replace(/(\d+) 槽/g,(()=>{let i=0;return ()=>blocks[i++].entries.length+' 槽'})()).replaceAll(/<g class="csa-qk-canvas-lane" data-qk-lane="(\d+)"/g,(_,i)=>`<g class="csa-qk-canvas-lane${s.lane==i&&s.lock?' current':''}" data-a="core:${s.ids[i]}" data-qk-lane="${i}"`)
  let b=label(3,504,'Assignment','核间通信'),cells='',captions=''
  const ports=[]
  for(const block of blocks){
    const i=block.index,selected=s.lane===i&&s.lock,x=i*164
    ports.push(p.at(x+78,0))
    for(const e of block.entries){
      const pos=positions.get(e.id)
      const valid=s.cpu.slots[e.id]>=0
      const selectedCell=selected&&s.index?.col===e.iteration
      cells+=hit('window:'+i+':'+e.iteration,`C${block.core} · Window ${e.id} · 组内 Rank ${i}\n${scoreLabel(s,i,s.pe,s.index?.row??0,e.iteration)}`,
        rect(pos.x,pos.y,pos.w,pos.h,selectedCell?sourceTint:!valid?'#18181b':selected?sourceLink:'#63759a',1)+(detail===2?mono(pos.x+6,pos.y+6,e.id,5,valid||selectedCell?black:muted):''))
    }
    for(let j=0;j<4;j++){
      const on=selected&&s.pe===j
      cells+=hit('lanepe:'+i+':'+j,rangeTip(s,i,j),rect(55+x+j*34,196,30,28,on?sourceTint:'#515157',2)+mono(70+x+j*34,210,'P'+j,12,on?black:ink))
    }
    captions+=hit('sender:'+i,'查看 C'+block.core+' 的贡献',rect(x,159,156,25,selected?sourceTint:'#36363a',4)+mono(x+78,171.5,'C'+block.core+'  ·  W'+windowRange(i),14,selected?black:ink))
  }
  b+=p.wrap(g(-44,-98,lanes+cells)+captions)
  return {b,ports}
}
function network(s,ports){
  const merge=s.net===7,active=s.net===s.step,recv=s.ids[s.peer]
  const ids=s.ids,port=id=>ports[ids.indexOf(id)]
  const flows=merge?ids.slice(1).map(source=>({source,target:s.root})):ids.filter(t=>t!==s.id).map(target=>({source:s.id,target}))
  let b=''
  flows.forEach((f,i)=>{
    const from=ids.indexOf(f.source),to=ids.indexOf(f.target),on=from===s.lane&&to===s.peer
    const [x,y]=port(f.source),[u,v]=port(f.target)
    const track=y-11-10*(Math.abs(from-to)-1)
    const offset=(i-1.5)*12
    const d=`M${x+(merge?0:offset)} ${y}V${track}H${u+(merge?offset:0)}V${v}`
    const col=on?cyan:active?purple:'#878193'
    b+=hit('edge:'+from+':'+to,`C${f.source} → C${f.target} · ${merge?'8 KiB / 轮':'128 B'}\n${stages[s.net][0]} · 逻辑传递`,
      path(d,'transparent',9)+path(d,col,on?2.5:1.5,true)+(on&&active&&s.playing?path(d,'white',2,false,'class="pulse nohit"'):'')+dot(x+(merge?0:offset),y,2.5,col))
  })
  return b+note(6,556,merge?'Gather':'AllGather',active?cyan:muted,14)
}

const rx=1052
function calculation(s){
  let b=txt(0,16,'Attention',19,ink,640)+end(471,16,`Q${s.q}  ·  H${s.lo}–${s.lo+7}  ·  PE ${s.pe}`,15,ink,550,'mono')
  for(const [index,step,kind,name,shape] of [[0,1,'matmul','QKᵀ','32 × 128'],[1,3,'softmax','Softmax','32 × 128'],[2,5,'matmul','PV','32 × 512']]){
    const on=index===0?s.step<=1:index===1?s.step<=4:s.step>=5
    const x=index*168
    if(index)b+=path('M'+(x-27)+' 64h20',muted,1.5,true)
    const card=PtoStudioComputationGraph.cardHtml({id:name,card:true,overlay:{shape,shapeTitle:shape}})
    b+=hit('stage:'+step,stages[step][1],`<g style="--op-glyph-fill:${on?(index===1?amber:sourceTint):'#36363a'};--op-glyph-ink:${on?black:ink}">`+
      PtoOpGlyph.render({id:name,category:kind,label:name,x,y:43,width:135,height:43})+
      `<foreignObject x="${x}" y="90" width="135" height="24"><div xmlns="http://www.w3.org/1999/xhtml" class="shape-card">${card}</div></foreignObject></g>`)
  }
  return b
}
function memoryDetail(s,detail){
  const merge=s.net===7,target=merge?'gathered_o':'all_stats',source=merge?'partial_o':'local_stat'
  const dest=s.ids[s.peer],v=bufferInfo(s,s.buffer),src=bufferInfo(s,source)
  let b=note(0,141,'04',muted,13)+txt(29,141,'Memory',19,ink,650)+note(125,142,'C'+v.owner+' · SRAM',ink,15)+end(471,141,'128 MiB / Core',14,muted,500,'mono')
  const data=Object.entries(cores[v.owner].buffers).map(([key,x])=>({key,address:x.base+x.offset,value:x.size})).sort((a,b)=>a.address-b.address)
  const min=data[0].address,max=Math.max(...data.map(d=>d.address+d.value))
  const bufferColor=key=>['kv_block','window_pool'].includes(key)?purple:['all_stats','gathered_o','output'].includes(key)?cyan:sourceTint
  const pos=n=>471*(n-min)/(max-min)
  b+=rect(0,168,471,24,'#313136',2)
  data.forEach(d=>{
    const x=pos(d.address)
    b+=hit('address:'+d.key+':'+v.owner,`C${v.owner} · ${d.key} · ${hex(d.address)} · ${size(d.value)}`,rect(x,168,Math.max(.5,pos(d.address+d.value)-x-2),24,d.key===s.buffer?bufferColor(d.key):stages[s.step].includes(d.key)?bufferColor(d.key):'#65656b',2))
  })
  b+=dot(pos(v.address),166,4,bufferColor(s.buffer))+note(0,209,s.buffer,ink,15)+end(471,209,hex(v.address)+'   ·   '+size(v.size),14,bufferColor(s.buffer),500,'mono')
  const keys=['query_src','query','window_pool','kv_block','local_stat','all_stats','partial_o','gathered_o','output']
  keys.forEach((k,i)=>{
    const info=bufferInfo(s,k),active=k===s.buffer&&s.lock,x=i%3*159,y=232+Math.floor(i/3)*35
    const here=stages[s.step].includes(k)
    b+=hit('buffer:'+k,`C${info.owner} · ${k} · ${size(info.size)}\n${info.type.toUpperCase()} [${info.shape}] · ${hex(info.address)}`,
      rect(x,y,153,30,active?bufferColor(k):here?`color-mix(in srgb, ${bufferColor(k)} 75%, #222)`:'#262629',6)+mono(x+76,y+15,detail===2?hex(info.address):k,14,active||here?black:'#c8c8cb'))
  })
  b+=txt(0,366,'跨核归约',18,ink,640)
  ;[2,4,7].forEach((j,i)=>{
    const x=114+121*i
    b+=hit('stage:'+j,stages[j][1],rect(x,349,115,33,j===s.net?'var(--ui-selected)':'#29292c',17)+mid(x+57,365,['峰值交换','分母交换','结果收集'][i],14,j===s.net?black:ink,600))
  })
  b+=note(0,411,'5 × '+source,ink)+end(471,411,`C${dest} · ${target}`,14,cyan,540,'mono')
  const len=merge?4:32,sel=merge?(s.index?.row??0)%4:s.pe*8+(s.index?.row??0)
  // The Inspector uses a shared pitch for both arrays. A column is one FP32 stat
  // (or one 512-wide partial row per merge round). The source is local to each worker.
  const {GRID,rect:cell,connect}=Reduction,pitch=GRID.pitch
  let m=''
  for(let i=0;i<5;i++){
    const on=s.lane===i&&s.lock,y=i*pitch
    m+=hit('sender:'+i,'C'+s.ids[i]+' · 组内 Rank '+i,rect(-4,y,43,14,on?sourceTint:'#39393d',2)+mono(17,y+7,'C'+s.ids[i],11,on?black:ink))
    for(let j=0;j<8;j++){
      const localHead=merge?Math.floor((s.pe*8+(s.index?.row??0))/4)*4+j:s.pe*8+j
      if(j>=len)continue
      const h=s.head+localHead,srcCol=merge?j:localHead
      const action='stat:'+i+':'+localHead
      const hint=`C${s.ids[i]} → C${dest} · H${h}\n${target} +${(i*len+srcCol)*(merge?2048:4)} B`
      const chosen=on&&srcCol===sel
      for(const [x,cls] of [[54,'source'],[240,'receive']]){
        m+=hit(cls==='source'?'local:'+i+':'+localHead:action,hint,cell(x+j*pitch,y,GRID.cell,GRID.cell,'member '+cls+(chosen?' selected':on?' linked':'')))
      }
    }
  }
  const row=merge?sel:sel%8
  const count=merge?4:8
  // Route source row to its actual receive row, then to reduction work.
  m+=connect(54,240,405,0,row,s.lane,count)
  for(let i=0;i<5;i++){
    const head=merge?Math.floor((s.pe*8+(s.index?.row??0))/4)*4+row:s.pe*8+row
    m+=hit('stat:'+i+':'+head,'C'+s.ids[i]+' · H'+(s.head+head)+' → C'+dest,
      cell(405+row*pitch,16*i,13,13,'member '+(i===s.lane?'selected':'receive linked')))
  }
  const right=426+row*pitch
  m+=path(`M${right} 0h7v77h-7M${right+7} 39H577`,amber,1.6,true)
  m+=hit('stage:'+(merge?8:s.net===2?3:5),merge?'按核求和':'按核合并统计量',rect(578,21,42,36,amber,6)+mono(599,39,s.net===2?'max':'Σ',16,black))
  b+=g(3,435,m,.75)
  const stride=merge?8192:128
  b+=note(0,514,merge?'4 行 / 轮':'8 Head / PE',muted,13)+note(182,514,'+'+(stride*s.lane+(merge?2048:4)*sel)+' B',cyan,13)+end(471,514,'H'+(s.lo+(s.index?.row??0))+' · FP32',13,muted)
  b+=txt(0,547,merge?'组根接收':'接收核',14,muted,540)
  for(let i=0;i<5;i++){
    const x=83+i*78,r=i===s.peer
    b+=merge&&i?'' :hit('receiver:'+i,`C${s.ids[i]} · ${target} · ${merge?'40 KiB / 轮':'640 B'}`,rect(x,532,72,30,r?'var(--ui-selected)':'#303036',6)+mono(x+36,547,'C'+s.ids[i],14,r?black:ink))
  }
  if(merge)b+=end(471,547,'Gather  ·  5 × 8 KiB / 轮',14,muted,500,'mono')
  // Same normalized slice layout as Physical Rank View, bound to actual byte intervals.
  const slices=atlasSlices(s.ids.map(()=>({value:stride})),stride*5)
  for(const {i,y,length} of slices){
    const width=length*471/155,x=(155-y-length)*471/155
    b+=hit('edge:'+i+':'+s.peer,`C${s.ids[i]} → C${dest} · 偏移 +${stride*i} B`,rect(x,577,width-2,12,s.lane===i&&s.lock?purple:'#655886',2))
  }
  b+=note(0,607,`C${s.id} → C${dest}  ·  ${size(stride)}`,ink,14)+end(471,607,merge?'40 KiB / 轮':'AllGather · 640 B',14,cyan,550,'mono')
  return b
}

function pipeline(s,detail){
  const rows=s.ids.flatMap((id,i)=>s.expand&&s.lane===i?[0,1,2,3].map(pe=>({id,i,pe})):[{id,i,pe:null}])
  const cores=[],blocks=[],layout={cores,blocks,xOrigin:154,labelW:139,width:1480,height:222,maxT:8,groups:[],syncEdges:[],reuseArcs:[]}
  const pitch=146,dy=184/rows.length
  const names=['Load','QKᵀ','Max','Exp','Sum','PV','Barrier','Gather','Store']
  const icons=[null,'matmul',null,'softmax',null,'matmul',null,null,null]
  for(const [k,{id,i,pe}] of rows.entries()){
    const top=31+dy*k,core='C'+id
    cores.push({id:core,top,height:dy,pipes:[],title:core,badge:pe===null?(i?'R'+i:'Root'):'P'+pe,subtitle:''})
    for(let j=0;j<9;j++){
      if(j===8&&i!==0)continue
      const type=[0,2,4,6,7,8].includes(j)?'dma-block':'op-pill'
      blocks.push({core,uid:'event:'+i+':'+j+':'+(pe??s.pe),symbol:baseBuffer[j],pipe:'swa'+j,
        x:154+j*pitch,y:top+2,h:dy-5,w:pitch-12,title:!s.counts[i]&&[1,3,5].includes(j)?'—':names[j],subtitle:'',icon:icons[j],kind:type,
        debugTip:core+' · '+stages[j][0]+' · '+stages[j][1]})
    }
  }
  const uid='event:'+(s.step===8?0:s.lane)+':'+s.step+':'+s.pe
  let body=Pipeline(layout,s.lock?{kind:'block',uid}:null)
  body=body.replace(/data-csa-pi-uid="([^"]+)"/g,'data-a="$1" data-csa-pi-uid="$1"')
    .replace(/title="([^"]+)"/g,'aria-label="$1"')
    .replace(/>u(\d)<\/span>/g,(_,n)=>`>${Number(n)+1} · ${stages[n][0]}</span>`)
    .replaceAll('逻辑步 →','Core / PE')
    .replace(/data-core="C(\d+)"/g,(_,id)=>`data-core="C${id}" data-a="core:${id}" data-focus="${+id===s.id}" aria-label="C${id} · 选择计算核"`)
  body=body.replace(/<span class="viz2-pi-axis__mark"/g,(()=>{let n=0;return ()=>`<span data-a="stage:${n}" role="button" tabindex="0" aria-label="${stages[n++][1]}" class="viz2-pi-axis__mark ${n-1===s.step?'now':''}"`})())
  // Match each label to its core row without changing the shared camera.
  const hdr=note(6,643,'05',muted,13)+txt(35,643,'Pipeline',18,ink,650)+hit('expand',s.expand?'收起 PE 泳道':'展开 PE 泳道',
      rect(127,628,65,30,s.expand?'var(--ui-selected)':'#303033',15)+mid(159,643,s.expand?'− PE':'+ PE',14,s.expand?black:ink,600))+
    txt(210,643,'源码步骤 · 非实测时长',14,muted)+end(1522,643,stages[s.step][1],15,muted,520)
  return hdr+`<foreignObject x="4" y="660" width="1525" height="216"><div xmlns="http://www.w3.org/1999/xhtml" class="pipe ${s.expand?'expanded':''}" data-phase="${s.step}" style="--active:${s.step}">${body}</div></foreignObject>`
}
function drawScene(state,detail){
  const s=context(state),t=tensorLayer(s,detail),chip=chipLayer(s),lane=lanes(s,detail)
  const space=(id,content)=>`<g data-space="${id}">${content}</g>`
  const lines=mappingBus(chip.input,t.ports,189,s)+mappingBus(chip.output,lane.ports.map(([x,y])=>[x-58,y]),379,s)
  const [x,y]=lane.ports[s.peer]
  const destination=path(`M${x+58} ${y}V387H1028V${440+12*s.lane}H1050`,cyan,1.4,true,'stroke-dasharray="4 4"')
  return space('links','<g class="nohit">'+lines+destination+'</g>')+space('tensor',t.b+g(rx,0,calculation(s)))+
    space('placement',chip.b+'<g class="nohit">'+chip.rail+'</g>')+space('network',lane.b+network(s,lane.ports))+
    space('memory',g(rx,0,memoryDetail(s,detail)))+space('timeline',pipeline(s,detail))
}
