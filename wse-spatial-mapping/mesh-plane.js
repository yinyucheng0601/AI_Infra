// Transport follows the original board's placement and unicast Router
// paths. Reprice from the selected K window, leaving the FP16 board intact.
function mtiaWindow(state,data){
 const {m,n}=state.model
 const blocks=data.tensors.map(({tile},i)=>{
  const [r,c]=tile
  const shape=[i===1?r:r/m,i===0?c:c/n]
  const bytes=i===2?4:data.dtype==='INT8'?1:2
  return {shape,size:shape[0]*shape[1]*bytes/1024,type:i===2?data.acc:data.dtype}
 })
 let total=0
 const jobs=state.model.jobs.map(job=>{
  const copies=job.copies.map(c=>{
   const size=blocks[c.d==='a'?0:1].size,cost=size*c.hops
   total+=cost
   return {...c,size,cost}
  })
  return {...job,copies}
 })
 return {m,n,blocks,jobs,total}
}
function meshDrawing(state,data,t){
 const {px,py,rx,bus,coord,sub}=board.geometry
 const {focus,all,stage,playing}=state
 const jobs=t.jobs.filter(j=>all||(focus.d==='c'?focus.i===j.z:focus.i===(focus.d==='a'?j.i:j.j)))
 const copies=jobs.flatMap(j=>j.copies).filter(c=>all||focus.d==='c'||c.d===focus.d)
 const colors={a:roleInk[0],b:roleInk[1],c:roleInk[2]}
 const names=mtiaNames()
 const price=selected=>selected.map(c=>c.d.toUpperCase()+sub(c.idx)+'  ·  '+c.size+' KiB  ·  '+c.hops+' 跳')
 const detail=inspection==='mesh'
 const sy=isFront()?1.30:detail?1.18:.765
 const p=projectLayer(centerX,deckY('mesh'),1060,800,1.30,sy)
 // The operand rail is lifted vertically, preserving the two board axes.
 const [cx,cy]=p.at(530,70)
 const rail=projectLayer(cx,cy-7,1060,140,1.30,sy)
 const {at}=p
 const pick=(id,tip,on,content)=>{
  const role=id[0]==='s'?id[1]:id[0]==='p'?'c':id[0]
  return group(content,'data-mt="'+id+'" data-hue="'+colors[role]+'" data-tip="'+tip+'" tabindex="0" role="button" aria-label="'+tip+'" aria-pressed="'+on+'"')
 }
 const print=(x,y,str,size,color=ink)=>faceLabel(p,x,y,str,size,color)
 const railText=(x,y,str,size,col,anchor)=>faceLabel(rail,x,y,str,size,col,anchor)
 const custom=skin!=='graphite'
 let plate=custom?surfaceTop(0,152,1060,617,finish.base,6,false):rect(0,152,1060,617,'#191a1d',7)
 const base=[at(0,769),at(1060,769),at(1060,152)]
 const edge=(a,b,col)=>poly([a,b,off(b,0,7),off(a,0,7)],col)
 const walls=isFront()?'':custom?fascia(p,0,152,1060,617,8):edge(base[0],base[1],'#323438')+(right.view===2?edge(base[0],at(0,152),'#202126'):edge(base[1],base[2],'#101012'))
 let content='',legend='',links='',route=''
 for(let j=0;j<4;j++){
  plate+=rect(140,bus(j)-2,780,5,'#54565a')+rect(rx[j]-2,165,5,586,'#44474a')
  for(let i=0;i<4;i++){
   const x=rx[i],y=bus(j)
   plate+=rect(x-12,y-141,24,127,'#303237',2)
   legend+=group(p.wrap(rect(x-12,y-141,24,146,'transparent'))+print(x,y-60,'R',9.5,'#adb0b4')+circle(at(x,y),2.6,'#919397'),'data-tip="Router ('+j+','+i+') · 路由节点"')
  }
  for(const x of [177,883]){
   const y=223+149*j
   plate+=rect(x-21,y-58,42,116,'#292b2f',4)
   for(let k=0;k<5;k++)plate+=rect(x-12,y-45+k*6,24,2,'#505257')
   legend+=group(p.wrap(rect(x-21,y-58,42,116,'transparent'))+print(x,y+25,'ME',10,dim),'data-tip="ME · 消息引擎"')
  }
 }
 const stores={}
 for(const d of ['a','b']){
  const a=d==='a',mx=a?110:950,hx=a?40:1020,n=a?t.m:t.n
  for(let i=0;i<3;i++){
   const y=257+198*i,id='S'+(2*i+(a?0:1))
   plate+=rect(hx-27,y-91,54,182,'#303236',3)
   for(let j=0;j<7;j++)plate+=rect(hx-15,y-70+8*j,30,4,'#484a50',1)
   legend+=group(p.wrap(rect(hx-27,y-91,54,182,'transparent'))+print(hx,y+15,'HBM',9,dim)+print(hx,y+55,id,10,ink),'data-tip="HBM · '+id+'"')
  }
  legend+=print(mx,143,'SRAM',10.5,colors[d])
  for(let i=0;i<n;i++){
   const top=160+588/n*i,y=top+294/n,key=d+i,name=d.toUpperCase()+sub(i)
   const active=copies.some(c=>c.d===d&&c.idx===i)
   const col=colors[d],w=60
   const store=rect(mx-w/2,top,w,588/n-6,active?col:tint(col,.32),4)
   stores[key]=at(mx,y)
   content+=pick('s'+key,['SRAM  ·  '+name,t.blocks[a?0:1].size+' KiB  ·  '+data.dtype,...t.jobs.filter(j=>(a?j.i:j.j)===i).map(j=>j.name+' → PE '+coord(j.id))].join('\n'),active,
    p.wrap(store)+print(mx,y+12,name,18,active?'#101114':col))
  }
 }
 for(let id=0;id<72;id++){
  const row=Math.floor(id/6),col=id%6,x=px[col],y=py(row)
  const job=t.jobs.find(j=>j.id===id),on=jobs.includes(job)
  const color=on?colors[all?'c':focus.d]:job?'#71747a':custom?finish.cell:'#36393e'
  const name=job?job.name:row+','+col
  const desc=job?[job.name+' → PE '+coord(id),t.blocks[2].shape.join(' × ')+'  ·  '+data.acc,...price(job.copies),'全局搬运代价  '+t.total+' KiB·hop'].join('\n'):
   'PE '+coord(id)+(focus.d==='c'&&!all?' · 将 '+t.jobs[focus.i].name+' 移到此处':' · 空闲')
  const face=p.wrap(rect(x-31,y-17,62,34,color,3))
  content+=pick('p'+id,desc,on,face+print(x,y+12,name,job?15:13,on?'#101114':job?'white':'#c2c4ca'))
 }
 for(const [idx,d] of ['a','c','b'].entries()){
  const x0=[37,387,737][idx]
  const m=d==='b'?1:t.m,n=d==='a'?1:t.n,w=286/n,h=92/m
  const title=d.toUpperCase()+' · '+names[[0,2,1][idx]]
  const index=layoutOrder[idx],info=t.blocks[index],tensor=data.tensors[index]
  legend+=railText(x0,0,title,18,colors[d],'start')+railText(x0+286,0,tensor.tile.join(' × '),16,dim,'end')
  for(let i=0;i<m*n;i++){
   const x=x0+(i%n)*w,y=39+Math.floor(i/n)*h
   const job=d==='c'?t.jobs[i]:null
   const active=job?jobs.includes(job):copies.some(c=>c.d===d&&c.idx===i)
   const name=job?job.name:d.toUpperCase()+sub(i)
   const tip=[name+'  ·  '+title,info.shape.join(' × ')+'  ·  '+info.type+'  ·  '+info.size+' KiB',tensor.slice,...(job?['PE '+coord(job.id),...price(job.copies)]:t.jobs.filter(j=>(d==='a'?j.i:j.j)===i).map(j=>j.name+' → PE '+coord(j.id)))].join('\n')
   let face=rect(x,y,w-3,h-4,active?colors[d]:tint(colors[d],.30),4)
   if(!job)face+=transform(texture('mt-'+d+i,w-3,Math.max(20,h-4),'#131416'),translate(x,y))
   content+=pick(d+i,tip,active,rail.wrap(face)+railText(x+w/2,y+h/2+10,name,m===4?10:14,active?'#101114':ink))
   if(active&&(job||stage>0)){
    const to=job?at(px[job.c],py(job.r)-18):stores[d+i]
    links+=tick([rail.at(x+w/2,y+h-3),to],colors[d],.66)
   }
  }
 }
 if(stage>=2)for(const c of copies){
  const start=at(c.d==='a'?140:920,160+588/(c.d==='a'?t.m:t.n)*(c.idx+.5))
  const points=[start,at(c.points[0][0],160+588/(c.d==='a'?t.m:t.n)*(c.idx+.5)),...c.points.map(v=>at(...v))]
  const color=colors[c.d]
  route+=runWire(points,color,custom?2.9:2.1,'data-route="'+c.d+c.idx+'"')+circle(points[0],2.8,color)+circle(points.at(-1),2.6,color)
  if(playing&&stage===2&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   route+='<circle r="4" fill="white"><animateMotion dur="1.35s" repeatCount="2" path="M'+points.map(pt).join('L')+'"/></circle>'
 }
 const {rank,block}=spatial
 const detailTip=['MTIA 300 · '+state.partName+'  /  '+state.step,t.m+' × '+t.n+' 切分  ·  '+data.dtype,'12 × 6 PE  ·  4 × 4 Router','所选切片  '+t.total+' KiB·hop','按原图单播规则估算'].join('\n')
 const [a,b]=[at(0,769),at(1060,769)]
 const foot=poly([a,b,off(b,0,34),off(a,0,34)],isFront()?(custom?finish.base:'#191a1d'):finish.side)+
  print(115,769+22/p.m.d,'MTIA 300  /  R'+rank+' · '+blockName(block),18)+
  print(550,769+22/p.m.d,'12 × 6 PE    ·    '+t.m+' × '+t.n,17,dim)+
  faceLabel(p,1038,769+22/p.m.d,t.total+' KiB·hop',18,finish.signal,'end')
 const main=walls+p.wrap(plate)+group(links,'class="nohit"')+legend+content+group(route,'class="nohit"')+
  clickable('inspect/mesh',detailTip,foot)
 const plane=group(main,'data-plane="chip" data-hardware="mtia" data-cost="'+t.total+'"')
 const bridges=fanFromRank(bridgePorts,[rail.at(180,-38),rail.at(880,-38)])
 const job=jobs.find(j=>j.z===state.focus.i&&state.focus.d==='c')||jobs[0]
 const from=at(px[job.c],py(job.r)+16)
 const channel=px[job.c]+(job.c%2?36:-36)
 const outlet=off(at(channel,769),0,34)
 const link=[from,at(px[job.c],py(job.r)+20),at(channel,py(job.r)+20),at(channel,768)]
 const lead=group(guide(link,finish.signal,.85)+circle(from,3.3,finish.signal)+circle(outlet,3.5,finish.signal),'class="nohit"')
 if(detail)return plane
 const core=peDrawing(job,data,t,inspection==='core'?null:outlet)
 return inspection==='core'?core:bridges+plane+lead+core
}
