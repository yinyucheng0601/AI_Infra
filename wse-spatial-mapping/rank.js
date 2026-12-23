// The archived CSA host calls decode_csa on a TP pair. Rank-local
// SPMD indices cannot be joined to physical CoreId by their number.
const rankSpans=new Map()
async function loadRankSpans(){
 try{
  const response=await fetch('../pass-explorer/trace-cores.csv')
  if(!response.ok)return
  const [header,...lines]=(await response.text()).trim().split(/\r?\n/)
  const fields=header.split(',')
  for(const line of lines){
   const cells=line.split(',')
   const get=k=>cells[fields.indexOf(k)]
   if(!/^qk_pv_ai[cv]$/.test(get('kernel')))continue
   const id=Number(get('rank').replace('rank',''))
   const d=rankSpans.get(id)||{start:Infinity,end:-Infinity,aic:0,aiv:0,events:[]}
   const start=Number(get('kernel_start_us'))
   d.start=Math.min(d.start,start)
   d.end=Math.max(d.end,start+Number(get('kernel_duration_us')))
   const type=get('kernel').slice(-3)
   d[type]++
   d.events.push({type,id:Number(get('core_id')),us:Number(get('kernel_duration_us')),start,task:get('task_id'),device:get('device_dir')})
   rankSpans.set(id,d)
  }
 }catch(error){console.warn('Rank trace unavailable',error)}
}
function rankInfo(rank,data){
 const span=rankSpans.get(rank)
 const lines=['Rank '+rank+'  ·  TP 2',op[1]+'  ·  '+data.count+' 个逻辑 Block']
 if(comparison)lines.push('将该 Rank 的逻辑切片投到 MTIA 300','PE 布局和单播路由按原图规则计算')
 else if(data.attn&&span){
  lines.push('QK-PV 采集  ·  '+span.aic+' AIC  /  '+span.aiv+' AIV',
   '核函数整体跨度  '+(span.end-span.start).toFixed(2)+' μs','V4 Flash CSA  ·  两个算子合计')
 }
 return lines.join('\n')
}
function blockInfo(data,rank,id){
 const d=id===spatial.block?data:currentMapping({...spatial,rank,block:id})
 return ['Rank '+rank+'  /  '+blockName(id)+'  ·  逻辑 Block',d.slot+'  ·  '+d.link,
  d.tensors[2].slice,comparison?'MTIA 300  ·  4 个输出分块':d.attn?'AIC × 1  ·  AIV × 2':'AIC',
  spatial.rank===rank&&spatial.block===id?spatial.depth?'展开核内通路':'聚焦这个 Rank':'选择此块查看核内通路'].join('\n')
}
// Contact labels and status marks are attached to the front of the package.
function rankDrawing(data,ports){
 const {block,rank,depth}=spatial
 const ids=depth?[rank]:[0,1],w=depth?1050:548,gap=64
 const full=ids.length*w+(ids.length-1)*gap
 const tall=tallScene(),h=isFront()?frontLayout().rankHeight:tall?448:238,cols=tall&&!depth&&data.count<=32?4:data.count===24?6:data.count===16?(depth?8:4):8,rows=data.count/cols
 const field=projectLayer(centerX,deckY('rank'),full,h)
 const items=[]
 let cards='',wires='',outlet
 for(const [idx,r] of ids.entries()){
  const active=r===rank
  const p=projectLayer(...field.at(idx*(w+gap)+w/2,h/2),w,h)
  const spanX=(w-24)/cols,spanY=(h-20)/rows
  const track=(w-275)/data.count
  const tiles=[]
  let inlet,tail
  for(let id=0;id<data.count;id++){
   const on=active&&block===id,col=id%cols,row=Math.floor(id/cols)
   const width=spanX-10,height=spanY-(rows>5?6:10)
   const x=17+col*spanX,y=10+(spanY-height)/2+row*spanY
   const fill=on?finish.hot:active?finish.cell:finish.rest
   const font=tall?(cols>4?16:22):rows>5?12.5:18
   const name=blockName(id)
   const draw=pts=>{
    const text=faceLabel(p,x+width/2,y+height/2+font*.36,name,font,on?'#080a0d':active?'#edeef0':'#a3a4ac')
    return clickable('block/'+r+'/'+id,blockInfo(data,r,id),
     poly(pts,'transparent','data-block-face=""')+text,on,'data-block="'+id+'" data-hue="'+fill+'"')
   }
   tiles.push({x,y,width,height,fill,on,draw})
   if(!on)continue
   const ymid=y+height/2
   // Keep both traces in gaps. Never run a line across another Block.
   inlet=[p.at(x+width+5,0),p.at(x+width+5,ymid),p.at(x+width,ymid)]
   const slot=137+(block+.25)*track
   tail=[p.at(x,ymid),p.at(x-5,ymid),p.at(x-5,h-5),p.at(slot,h-5),p.at(slot,h)]
  }
  const plate3D=plate(p,w,h,'r'+r,tiles,{active,rise:rows>5?4:6,depth:34})
  items.push(plate3D.item)
  const tip=rankInfo(r,data)
  let strip=rect(0,0,w,34,'transparent')+circle([19,17],4,active?finish.signal:'#6e7076')+
   txt(34,23,'Rank '+r,18,active?ink:'#b3b5bd')+
   txt(w-16,22,data.count+' Blocks',15,active?ink:'#a3a4aa','end')
  for(let i=0;i<data.count;i++)
   strip+=rect(137+i*track,11,Math.max(1.2,track*.5),12,active&&i===block?finish.signal:'#ffffff24',1)
  const card=plate3D.body+clickable('rank/'+r,tip,plate3D.face(strip),active,'data-rank-tag="'+r+'"')
  if(active){
   const accent=finish.signal
   const last=tail.at(-1)
   const rise=plate3D.total
   outlet=off(last,0,rise)
   const entry=inlet[0]
   // The three operand contacts converge on the selected column at the back.
   let leads=''
   const via=[off(entry,0,-13),...inlet]
   if(!inspection)for(const i of layoutOrder){
    const a=ports[i],dx=(layoutOrder.indexOf(i)-1)*14
    const b=off(via[0],dx,dx*p.m.b)
    const level=isFront()?(a[1]+via[0][1])/2:tall?208:139
    const lane=routeLane(a,b,level,dx)
    leads+=group(guide(lane,roleInk[i],.86)+circle(a,3,roleInk[i])+circle(b,3,roleInk[i]),'data-operand-route="'+i+'"')
   }
   if(!inspection)leads+=path([off(via[0],-14,-14*p.m.b),off(via[0],14,14*p.m.b)],accent,1.6)
   if(!inspection)leads+=runWire(via,accent,2.4)
   leads+=runWire([...tail,outlet],accent,2.4)
   leads+=circle(outlet,3.5,accent)
   wires=group(leads,'class="nohit" data-target="'+r+'/'+block+'"')
  }
  cards+=group(card,'data-rank="'+r+'" data-active="'+active+'"')
 }
 return {body:group(cards+wires,'data-plane="rank" data-surface="hardware"'),items,outlet}
}
// All lanes share the projected baseline. The lane closest to each
// outside port is routed first to avoid crossing its neighbour.
function routeLane(a,b,level,dx){
 const slope=planeAxes[right.view][1]
 const y=level+dx*(b[0]>a[0]?-1:1)
 const bend=x=>[x,y+(x-centerX)*slope]
 return [a,bend(a[0]),bend(b[0]),b]
}
