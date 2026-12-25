// Projection and SVG primitives shared by all four planes.
const ink='#f0f1f2',dim='#a7abb2'
const fmt=n=>+n.toFixed(3),pt=q=>q.map(fmt).join(','),off=(p,x,y)=>[p[0]+x,p[1]+y]
const txt=(x,y,s,size,color=ink,anchor='start',cl='num',more='')=>`<text class="${cl}" x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" fill="${color}" font-size="${size}" ${more}>${s}</text>`
const poly=(ps,f,more='')=>`<polygon points="${ps.map(pt).join(' ')}" fill="${f}" ${more}/>`
const path=(ps,col,w=1,more='')=>`<polyline points="${ps.map(pt).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" ${more}/>`
const circle=(p,r,f,more='')=>`<circle cx="${fmt(p[0])}" cy="${fmt(p[1])}" r="${r}" fill="${f}" ${more}/>`
const rect=(x,y,w,h,f,rx=0,more='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" rx="${rx}" ${more}/>`
const group=(s,extra='')=>`<g ${extra}>${s}</g>`
const mid=(x,y,s,size=16,color=ink)=>txt(x,y,s,size,color,'middle')
const tint=(color,k)=>'#'+color.slice(1).match(/../g).map(x=>Math.min(255,Math.round(parseInt(x,16)*k)).toString(16).padStart(2,'0')).join('')
const clickable=(key,title,body,on=false,extra='')=>group(body,`data-action="${key}" role="button" tabindex="0" aria-label="${title}" aria-pressed="${on}" data-tip="${title}" ${extra}`)

// Each drawing owns a flat coordinate system. A single transform projects
// its artwork and hit targets. Inter-plane leaders use the same matrix.
const roleInk=['#b5ef76','#bfa6ff','#f0f2f5']
const layoutOrder=[0,2,1]
const centerX=660
const translate=(x,y)=>'translate('+fmt(x)+' '+fmt(y)+')'
const transform=(body,m)=>group(body,'transform="'+m+'"')
const tag=(x,y,text,size=15,color=dim)=>txt(x,y,text,size,color,'start','name')
const tick=(ps,col,opacity=1)=>guide(ps,col,opacity)
// All planes use the same two screen directions. Layout scales are allowed
// to change tile dimensions but cannot rotate either axis independently.
const planeAxes=[[1,.108,-.44,.442],[1,0,0,1],[1,-.108,.44,.442]]
const isFront=()=>right.view===1
// Layout the full-height faces before fitting the camera. Leave room for
// the links and, in portrait panes, the headings between consecutive rows.
function frontLayout(){
 const tall=tallScene(),gap=tall?146:60
 const rankTop=tall?342:252,rankHeight=tall?448:238
 const chipTop=rankTop+rankHeight+34+gap
 const mesh=chipTop+60+400*1.30
 const coreTop=(comparison?mesh+369*1.30+34:chipTop+444+38)+gap
 return {rankTop,rankHeight,rank:rankTop+rankHeight/2,chipTop,chip:chipTop+222,mesh,core:coreTop+124,coreTop}
}
function projectLayer(cx,cy,width,height,sx=1,sy=1,axes=planeAxes[right.view]){
 const [u,v,l,r]=axes
 const a=u*sx,b=v*sx,c=l*sy,d=r*sy
 const m=new DOMMatrix([a,b,c,d,cx-(a*width+c*height)/2,cy-(b*width+d*height)/2])
 const at=(x,y)=>[a*x+c*y+m.e,b*x+d*y+m.f]
 return {at,wrap:body=>transform(body,m),m}
}
function faceLabel(p,x,y,s,size,color=ink,anchor='middle'){
 if(isFront())return p.wrap(txt(x,y,s,size,color,anchor))
 // Typeset in face coordinates. Keep the cap centre fixed while compensating
 // for foreshortening, then project both glyph axes with the surface.
 const rise=size*.36
 return p.wrap(transform(txt(0,rise,s,size,color,anchor),translate(x,y-rise)+' scale(1 1.45)'))
}
function texture(id,w,h,color){
 return group(PtoTensorRoleGlyph.render({id,variant:'tensor',color,label:'',width:w,height:h}),'class="texture nohit"')
}
// On narrow, tall panes reserve a row above each plate for its heading.
function tallScene(){return !inspection&&wafer.classList.contains('portrait')}
function heading(y,no,title,plane,summary){
 if(inspection)return ''
 if(tallScene()){
  const layout=frontLayout()
  const row=isFront()?{tensor:-136,rank:layout.rankTop-66,chip:layout.chipTop-54,mesh:layout.chipTop-54,core:layout.coreTop-54}[plane]:{tensor:-84,rank:273,chip:707,mesh:707,core:deckY('core')-130}[plane]
  const x=-87,cy=row+(x-centerX)*planeAxes[right.view][1]
  const art=rect(x,cy-58,340,90,'transparent')+txt(x,cy,no+'  '+title+' ↗',38,ink)
  return clickable('inspect/'+plane,'展开'+title+'\n'+summary,art)
 }
 const x=-282
 const icon=transform('<path d="M3 15L15 3 M5 3H15V13" fill="none" stroke="currentColor" stroke-width="1.6"/>',translate(x+90,y-12))
 const art=rect(x-6,y-37,126,69,'transparent')+txt(x,y-15,no,16,'#858891')+
   tag(x,y+14,title,24,ink)+transform(icon,translate(0,12))
 return clickable('inspect/'+plane,'展开'+title+'\n'+summary,art)
}
// system-value roles are independent of the hardware finish.
const tensorPalette={activation:'#B1EF6B',weight:'#BCA0F3',aggregate:'#F2C45F'}
function tensorFace(id,x,y,width,height,role,active,color=tensorPalette[role]){
 const svg=PtoTensorRoleGlyph.render({id,variant:'tensor',label:'',color,width,height})
 return group(svg,`class="tensor-face nohit" transform="${translate(x,y)}" data-role="${role}" opacity="${active?1:.31}"`)
}
// A tensor and its current L0 window occupy consecutive rows of one
// flat drawing. Both rows are constructed from the same matrix.
function tensorDrawing(data){
 const w=338,h=148,width=1160,yTile=160,depth=224
 const p=projectLayer(centerX,60,width,depth)
 let art='',labels='',tiles='',chassisArt=''
 const ports=[]
 for(const i of [0,1,2]){
  const pos=layoutOrder.indexOf(i)
  const x=pos*411,t=data.tensors[i],output=i===2
  const role=output?'aggregate':i===1&&!data.attn?'weight':'activation'
  const color=tensorPalette[role]
  const buffer=usingAtlas&&!fabric.enabled()?['Tile A','Tile B','Tile C'][i]:comparison?['Tile A','Tile B','Tile C'][i]:t.buffer
  const count=output?1:data.steps
  const box=j=>i===1?[x,j*h/count,w,h/count]:[x+j*w/count,0,w/count,h]
  chassisArt+=fascia(p,x,0,w,h,5)+fascia(p,x,yTile,w,depth-yTile,5)
  art+=rect(x,0,w,h,'#141619',4)
  // Narrow K partitions share one continuous grid. Their actual boundaries
  // come from the compiler, independent of the number of decorative cells.
  const dense=count>4
  if(dense)art+=tensorFace('tensor-'+i,x,0,w,h,role,true)
  for(let j=0;j<count;j++){
   const [u,v,a,b]=box(j),active=output||j===spatial.slice
   if(dense){
    if(!active)art+=rect(u,v,a,b,'#111317',0,'opacity=".72"')
    if(j)art+=rect(u,v,i===1?a:1,i===1?1:b,'#141619')
   }else art+=tensorFace('tensor-'+i+'-'+j,u+1,v+1,a-2,b-2,role,active,color)
   const start=data.kBase+j*data.dk
   const slice=output?t.slice:t.name+'['+(i===0?data.row+', '+start+':'+(start+data.dk):start+':'+(start+data.dk)+', '+data.col)+']'
   const title=[t.name+'  ·  '+(output?'累加结果':'K'+(j+1)),slice,(output?data.acc:data.dtype)+'  ·  '+buffer+'  ·  '+amount(t,data),
    output?'累加进度  '+(spatial.slice+1)+' / '+data.steps:'点击选择这一段归约'].join('\n')
   const key=output?'stage/cube':'slice/'+j
   let shape=p.wrap(rect(u,v,a,b,'transparent'))
   if(count<=4)shape+=faceLabel(p,u+a/2,v+b/2+7,output?'Σ '+(spatial.slice+1)+' / '+data.steps:'K'+(j+1),output?24:19,active?'#080b0b':'#f5f6f7')
   labels+=clickable(key,title,shape,active,'data-hue="'+color+'" data-operand="'+i+'" data-index="'+j+'"')
  }
  labels+=faceLabel(p,x,-20,t.name,tallScene()?25:24,color,'start')+faceLabel(p,x+w,-20,t.shape.join(' × '),tallScene()?21:18,dim,'end')
  ports[i]=p.at(x+w/2,depth)
  let rail=rect(x,yTile,w,depth-yTile,finish.base,4)
  const pitch=(w-30)/data.steps
  for(let k=0;k<data.steps;k++){
   const on=output?k<=spatial.slice:k===spatial.slice
   rail+=rect(x+15+k*pitch,yTile+49,pitch-2,7,on?color:'#ffffff24',1)
  }
  const tip=[buffer+'  ·  '+(comparison||usingAtlas?'当前分块':output?'累加缓冲':i===0?'左矩阵缓冲':'右矩阵缓冲'),t.slice,
   t.tile.join(' × ')+'  ·  '+(output?data.acc:data.dtype)+'  ·  '+amount(t,data),usingAtlas?'WSE Atlas · '+atlasStack.note():comparison?'Rank '+spatial.rank+' · '+blockName(spatial.block)+' · MTIA 300':output?'Cube → L0C':'MTE1 → '+t.buffer+' → Cube'].join('\n')
  tiles+=clickable(output?'stage/cube':'stage/mte1',tip,p.wrap(rail)+faceLabel(p,x+19,yTile+33,buffer,19,color,'start')+
   faceLabel(p,x+w/2,yTile+33,output?data.acc:data.dtype,16,dim)+faceLabel(p,x+w-14,yTile+33,t.tile.join(' × '),17,ink,'end'),spatial.focus===(output?'cube':'mte1'),'data-hue="'+color+'" data-buffer="'+buffer+'"')
 }
 return {body:group(group(chassisArt+p.wrap(art)+labels,'data-surface="tensor"')+group(tiles,'data-surface="tile"'),'data-plane="tensor"'),ports}
}

// QK-PV before merge, per 32-head tile. Each stored result is split
// into two 16-row assemble operations by the compiler.
function sparseContext(data){
 const p=projectLayer(centerX,338,1018,252)
 const w=202
 let body='',links=''
 const link=(x,y,u,v)=>{
  const a=p.at(x,y),b=p.at(u,v)
  const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI
  links+=path([a,b],'#aaaeb6',1.7)+transform(poly([[0,0],[-9,4],[-9,-4]],'#aaaeb6'),translate(...b)+' rotate('+angle+')')
 }
 const nodes=[
  ['qk','Q × Kᵀ','32 × 128','QKᵀ · FP32','32 个头和 128 个候选位置的点积'],
  ['scale','缩放 + Bias','32 × 128','S · FP32','QKᵀ / √512 加上当前 1 × 128 的偏置行'],
  ['exp','exp(S − mᵢ)','32 × 128','块内指数 · FP32','逐行减去块内最大值。转换为 BF16 后作为 P 输入 PV'],
  ['pv','P × V','32 × 512','PV · FP32 累加','V 复用这次 QK 的 128 × 512 KV 窗口']
 ]
 const outputs=[['mᵢ','32 × 1','逐行最大值','sparse_blk_mi'],['lᵢ','32 × 1','逐行指数和','sparse_blk_li'],['Oᵢ','32 × 512','局部加权结果','sparse_blk_oi']]
 for(const [i,[id,name,shape,role,hint]] of nodes.entries()){
  const x=i*272,target=id==='qk'||id==='pv',on=id===op[0]
  const tip=[role,hint,target?'点击查看 '+id.toUpperCase()+' 切片':'Vector  ·  '+data.slot].join('\n')
  let chip=panel(p,x,0,w,106,on?finish.hot:finish.cell,6,on)
  chip+=faceLabel(p,x+w/2,44,name,19,on?'#101115':ink)+faceLabel(p,x+w/2,82,shape,15,on?'#17191d':dim)
  body+=target?clickable('op/'+id,tip,chip,on):group(chip,'data-tip="'+tip+'" tabindex="0"')
  if(!i)continue
  link(x-70,53,x,53)
  link(x+w/2,118,x+w/2,176)
  const [symbol,dims,meaning,tensor]=outputs[i-1]
  const face=p.wrap(rect(x,176,w,76,finish.rest,4))+faceLabel(p,x+17,223,symbol,19,ink,'start')+
   faceLabel(p,x+w-16,223,dims,15,dim,'end')
  body+=group(face,'data-result="'+tensor+'" tabindex="0" data-tip="'+[symbol+' · '+meaning,tensor+' · FP32','32 行分两次写入，每次 16 行'].join('\n')+'"')
 }
 body+=faceLabel(p,0,223,'Merge 输入',16,dim,'start')
 return group(group(links,'class="nohit"')+body,'data-kernel="qk_pv"')
}

function amount(t,data){
 const bytes=t.buffer==='L0C'?4:data.dtype==='INT8'?1:2
 return t.tile[0]*t.tile[1]*bytes/1024+' KiB'
}
function spatialReadout(data){
 const s=spatial,stage=data.stages.find(step=>step[0]===s.focus)
 const out=$('#readout')
 const trigger=$('#slice-trigger')
 $('#params').hidden=!data.attn
 trigger.hidden=!data.attn||!(s.tensorSelected||inspection==='tensor')
 if(data.attn){
  $('#heads').value=s.head
  $('#sparse-block').value=data.sb
  const rounds=$('#rounds')
  if(rounds.length!==data.rounds)rounds.replaceChildren(...Array.from({length:data.rounds},(_,i)=>new Option((i+1)+' / '+data.rounds,i)))
  rounds.value=s.round
  $('#token-index').textContent='Token '+data.token
  $('#queue-index').textContent=data.link+' · '+blockName(s.block)
 }
 const part=comparison?binding?.partName||'MTIA':stage[1]
 const title=label()+'　·　R'+s.rank+' / '+blockName(s.block)+'　/　K '+(s.slice+1)+' / '+data.steps+'　·　'+part
 const tip=(comparison?[title,...data.tensors.map(t=>t.slice), 'MTIA 300 · 按该切片估算单播路径']:
  [title,stage[2],stage[3],data.event]).filter(Boolean).join('\n')
 let status=out.querySelector('b.progress')
 if(!status){
  status=document.createElement('b')
  status.className='progress'

  out.replaceChildren(status)
 }
 status.dataset.tip=tip+'\n点击选择层级、Rank 和 Block'
 status.textContent='K '+(s.slice+1)+' / '+data.steps
 const unit=document.createElement('span')
 const [source,dest]=part.split(' → ')
 if(dest){
  const from=document.createElement('i')
  from.textContent=source+' → '
  unit.append(from,dest.replace('PE ','PE'))
 }else unit.textContent=part==='All routes'?'全部路径':part
 status.append(unit)
}
// Selected operand, rank and execution surfaces all stay in one camera.
// A focused plane only changes which drawings participate in the initial fit.
function drawWSE(){
 fabric.resetScene()
 hide()
 if(skin==='wire')materialGrid()
 const data=currentMapping(),s=spatial
 if(!data.stages.some(a=>a[0]===s.focus))s.focus='cube'
 const chooser=$('#block')
 if(chooser.options.length!==data.count)chooser.replaceChildren(...Array.from({length:data.count},(_,n)=>new Option('Block '+pad2(n),n)))
 chooser.value=s.block
 $('#rank-choice').value=s.rank
 for(const b of document.querySelectorAll('[data-depth]'))b.ariaPressed=String(b.dataset.depth===(inspection==='core'?'2':inspection==='chip'||inspection==='mesh'?'chip':String(s.depth)))
 const tensors=tensorDrawing(data)
 if(usingAtlas&&!fabric.enabled())return atlasStack.draw(data,tensors)
 const ranks=rankDrawing(data,tensors.ports)
 const isolated=inspection&&inspection!=='rank'
 const source=isolated?null:ranks.outlet
 const chip=comparison?null:chipDrawing(data,source)
 const core=comparison?null:coreDrawing(data,inspection==='core'?null:chip.outlet)
 const mount=group('','id="mt-plane"')
 const title=heading(60,'01','Tensor','tensor',op[1]+' · 单次矩阵乘法\n'+data.dtype+' → '+data.acc+'  ·  K ['+data.red+']')+
  heading(deckY('rank'),'02','Rank','rank','TP 2  ·  每 Rank '+data.count+' 个逻辑 Block\n'+data.slot+'  ·  '+data.link)+
  heading(deckY(comparison?'mesh':'chip'),'03','Chip',comparison?'mesh':'chip',comparison?'MTIA 300  ·  12 × 6 PE  /  4 × 4 Router':'Ascend  ·  '+data.slot+'\n'+(data.attn&&rankSpans.has(s.rank)?'上方显示联合任务的核记录，下方显示逻辑通路':'上方显示归约切片，下方显示逻辑通路'))+
  heading(deckY('core'),'04','Core','core',comparison?'MTIA 300 · PE 内部':'Rank '+s.rank+'  ·  '+blockName(s.block)+'  ·  核内通路\n'+(data.attn?'AIC × 1   AIV × 2':'AIC × 1'))
 const frame=(x,y,w,h)=>rect(x,y,w,h,'transparent',0,'class="nohit"')
 const bounds=tallScene()?frame(-152,-223,1624,deckY('core')+418):frame(-298,-78,1916,deckY('core')+255)
 const lower=comparison?mount:chip.body+core.body
 const overview=bounds+group(title,'data-captions=""')+tensors.body+ranks.body+lower
 const focused={
  tensor:frame(24,-84,1272,data.attn?650:316)+tensors.body+(inspection==='tensor'&&data.attn?sparseContext(data):''),
  rank:frame(-150,isFront()?frontLayout().rankTop:95,1620,deckY('core')+178-(isFront()?frontLayout().rankTop:95))+ranks.body+lower,
  chip:chip?.body,core:comparison?mount:core.body,mesh:mount
 }
 right.world.innerHTML=focused[inspection]||overview
 const items=[]
 if(!isolated)items.push(...ranks.items)
 if(!comparison){
  if(!isolated||inspection==='chip')items.push(chip.item)
  if(!isolated||inspection==='core')items.push(core.item)
 }
 showMaterial(isFront()?[]:items)
 if(fabric.enabled())fabric.restore()
 else if(!comparison||inspection==='tensor')spatialReadout(data)
 else{
  const id=layer+'/'+op[0]
  bridgePorts=source
  if(board.current()===id)renderMeshState(binding)
  else board.show(id,boardStatus,true,mtiaNames())
 }
}
