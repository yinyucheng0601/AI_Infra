// Chip coordinates are a functional diagram. Rank-local Block IDs never
// address a worker. The two populations below come from distinct sources.
function deckY(plane){
 if(isFront())return frontLayout()[plane]
 const tall=tallScene()
 if(plane==='rank')return tall?451:229
 if(plane==='mesh')return (tall?926:495)+58
 if(plane==='chip')return tall?926:495
 return (tall?1270:750)+(comparison?100:0)
}
function fanFromRank(source,targets){
 if(!source)return ''
 let art=''
 for(const [i,target] of targets.entries()){
  const tone=roleInk[i]
  const slope=planeAxes[right.view][1]
  const n=q=>q[1]-(q[0]-centerX)*slope
  const lane=routeLane(source,target,(n(source)+n(target))/2,0)
  art+=guide(lane,tone,.86)+circle(target,3.6,tone)
 }
 return group(art,'data-rank-link="'+spatial.rank+'/'+spatial.block+'" class="nohit"')
}
function chipDrawing(data,source){
 const {rank,block,focus,slice}=spatial,w=1380,h=444
 const p=projectLayer(centerX,deckY('chip'),w,h)
 const tiles=[],ports=[]
 let detail='',paths=''
 const span=data.attn&&rankSpans.get(rank)
 const selected=span&&span.events.find(e=>e.id===spatial.trace)
 const tag=(x,y,text,size=18,color=ink,anchor='middle')=>faceLabel(p,x,y,text,size,color,anchor)
 const tile=(x,y,width,height,fill,on,draw)=>tiles.push({x,y,width,height,fill,on,draw})
 const id='R'+rank+' / '+blockName(block)
 // Ordered by observed CoreId within each engine class only. The small
 // interval in a cell uses a common t0 and t1 within this Rank's task.
 if(span){
  const events=span.events.slice().sort((a,b)=>a.id-b.id)
  const length=span.end-span.start
  for(const [type,x,w] of [['aic',206,318],['aiv',546,628]]){
   const rows=events.filter(e=>e.type===type),cols=Math.ceil(rows.length/3)
   const pitch=w/cols
   const active=selected?.type===type
   detail+=tag(x,50,type.toUpperCase()+' × '+rows.length,20,active?finish.signal:ink,'start')
   const caption=active?'#'+pad2(selected.id)+' · '+selected.us.toFixed(2)+' μs':type==='aic'?'Core ID':'QK + PV  /  '+length.toFixed(2)+' μs'
   detail+=tag(x+w-5,49,caption,16,active?finish.signal:dim,'end')
   rows.forEach((e,i)=>{
    const left=x+i%cols*pitch,top=69+Math.floor(i/cols)*61,a=pitch-5
    const on=selected===e
    const tip=['Rank '+rank+'  ·  '+e.device+'  /  '+type.toUpperCase()+'  ·  Core ID '+e.id,
     'qk_pv_'+type+'  ·  Task '+e.task,'开始 '+e.start.toFixed(2)+' μs  ·  执行 '+e.us.toFixed(2)+' μs',
     '短线表示此核在联合任务中的执行区间','Trace 未记录 Block 与物理核的对应关系'].join('\n')
    tile(left,top,a,53,on?finish.hot:type==='aic'?finish.cell:finish.rest,on,pts=>{
     const mark=on?'#111318':ink
     const bar=rect(left+3,top+41,a-6,5,on?'#0003':'#ffffff11',1)+
      rect(left+3+(a-6)*(e.start-span.start)/length,top+41,(a-6)*e.us/length,5,on?'#131416':'#b0b5c6',1)
     return clickable('trace/'+e.id,tip,poly(pts,on?finish.hot:'transparent','data-trace-face=""')+
       tag(left+a/2,top+32,pad2(e.id),16,mark)+p.wrap(bar),on,'data-trace-core="'+e.id+'" data-kind="'+type+'" data-hue="'+(on?finish.hot:type==='aic'?finish.cell:finish.rest)+'"')
    })
   })
  }
 }else{
  // Projection kernels have compiler tiles, no matching per-core Trace.
  const count=data.steps,cols=Math.min(16,count),rows=Math.ceil(count/cols),dx=968/cols,dy=180/rows
  detail+=tag(206,50,'K 分段   /   '+count,20,ink,'start')+tag(1170,50,data.link+'  ·  '+data.dtype+' → '+data.acc,18,dim,'end')
  for(let i=0;i<count;i++){
   const x=206+i%cols*dx,y=68+Math.floor(i/cols)*dy,on=slice===i
   const k=data.kBase+i*data.dk
   tile(x,y,dx-6,dy-7,on?finish.hot:finish.cell,on,pts=>clickable('slice/'+i,
    id+' · K'+(i+1)+'\nK ['+k+':'+(k+data.dk)+']\n编译切片 · 无逐核采集',
    poly(pts,'transparent')+tag(x+(dx-6)/2,y+dy/2+3,'K'+(i+1),16,on?'#101114':ink),on,'data-chip-k="'+i+'"'))
  }
 }
 // The two side regions denote operand sources, not separate HBM banks.
 for(const [i,x] of [[0,16],[1,1200]]){
  const t=data.tensors[i],tone=roleInk[i],origin=data.pv?(i?'L1':'AIV'):'GM'
  const on=focus==='mte2',cx=x+82
  const how=data.pv?(i?'复用 QK 的 KV 窗口':'Vector 生成 P，经 TPOP 接收'):'全局内存 · MTE2 → L1'
  const tip=[id+' · '+origin+' / '+t.name,t.slice,t.tile.join(' × ')+' · '+data.dtype+' · '+amount(t,data),how].join('\n')
  ports.push(p.at(cx,0))
  tile(x,16,164,410,finish.rest,false,pts=>{
   let stamps=''
   for(let j=0;j<data.steps;j++)stamps+=rect(x+17,91+104*j/data.steps,130,82/data.steps,j===slice?tone:'#ffffff22',1)
   const strip=rect(x+12,274,140,136,on?tone:tint(tone,.28),4)
   return clickable('stage/mte2',tip,poly(pts,'transparent')+p.wrap(stamps+strip)+
    tag(cx,66,origin,22)+tag(cx,236,'K '+(slice+1)+' / '+data.steps,17,dim)+
    tag(cx,333,t.name,23,on?'#101114':ink)+tag(cx,383,amount(t,data),17,on?'#101114':ink),on,
    'data-input="'+i+'" data-hue="'+tone+'"')
  })
 }
 // A separate logical execution path, below the worker intervals.
 const acc=data.tensors[2]
 const side=data.pv?'TPOP':'L1'
 const stages=[[317,side,'mte2',data.pv?'P':'MTE2'],[607,'AIC','cube','Cube × 1'],
  [897,data.pv?'L1':data.attn?'AIV':'GM',data.pv?'mte2':data.attn?'vector':'store',data.pv?'KV':data.attn?'Vector × 2':'写回']]
 for(const [x,title,key,sub] of stages){
  const on=key===focus||focus==='mte1'&&key==='mte2'
  tile(x,277,166,136,on?finish.hot:finish.cell,on,pts=>{
   const c=on?'#101114':ink
   const hint=data.stages.find(a=>a[0]===key)
   return clickable('unit/'+key,[id+' · '+title,hint[2],hint[3],data.slot,'逻辑通路 · 未绑定 Core ID'].join('\n'),
    poly(pts,'transparent','data-engine-face=""')+tag(x+83,343,title,23,c)+tag(x+83,387,sub,16,on?c:dim),on,'data-engine="'+title+'"')
  })
 }
 function flow(x,to,color,key,caption){
  const a=p.at(x,345),b=p.at(to,345),sign=to>x?1:-1
  const head=poly([b,p.at(to-sign*12,336),p.at(to-sign*12,354)],color)
  paths+=group(runWire([a,b],color,3)+head+tag((x+to)/2,324,caption,16,color),'class="nohit" data-chip-flow="'+key+'"')
 }
 flow(168,317,roleInk[0],'a',data.tensors[0].name)
 flow(483,607,roleInk[0],'a',data.pv?'P':'L0A')
 if(data.pv){
  flow(1212,1063,roleInk[1],'b','V')
  flow(897,773,roleInk[1],'b','L0B')
 }else{
  flow(773,897,roleInk[2],'c','L0C')
  // Right operand goes to the input path, bypassing the result engine.
  const pts=[[1212,380],[1080,380],[1080,264],[690,264],[690,277]].map(q=>p.at(...q))
  paths+=group(runWire(pts,roleInk[1],2.8)+poly([p.at(690,277),p.at(681,261),p.at(699,261)],roleInk[1])+
   tag(1144,349,'L1 → L0B',16,roleInk[1]),'class="nohit" data-chip-flow="b"')
 }
 const pack=plate(p,w,h,'ascend-chip',tiles,{rise:6,depth:38})
 const outlet=off(p.at(690,h),0,pack.total)
 const summary=span?'Trace  ·  '+span.aic+' AIC  /  '+span.aiv+' AIV':'K × '+data.steps+'  /  '+data.dtype
 const strip=rect(0,0,w,38,'transparent')+txt(18,26,'Ascend 910B   /   '+id,19)+
  mid(w/2,26,acc.name+'   '+acc.tile.join(' × ')+'   ·   '+amount(acc,data),18,finish.signal)+
  txt(w-18,26,summary,17,dim,'end')
 const footer=clickable(inspection==='chip'?'inspect/core':'inspect/chip',
  [id+'  ·  '+data.slot,acc.slice+'  ·  '+data.acc,'两侧按操作数分区，路径表示数据依赖','上排为'+(span?'按 Core ID 排列的采集记录':'当前算子的编译切片')].join('\n'),pack.face(strip))
 const lead=source?group(path([p.at(690,413),p.at(690,444)],finish.signal,2)+circle(outlet,3.5,finish.signal),'class="nohit"'):''
 const body=group(pack.body+detail+paths+lead+footer,'data-plane="chip" data-hardware="ascend" data-task="'+id+'"')
 return {body:fanFromRank(source,ports)+body,item:pack.item,outlet}
}
