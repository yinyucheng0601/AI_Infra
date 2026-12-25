// The same fixed-volume material as the Rank Pattern. Keep SVG picking,
// typography and non-WebGL projection paths independent of the renderer.
let projectMaterialBox,material,materialItems=[],available=true
const litCanvas=document.querySelector('#rank-material')
function showMaterial(items){
 materialItems=items
 const lit=Boolean(material && available && items.length && device==='wse' && right.view===0)
 litCanvas.hidden=!lit
 wafer.classList.toggle('lit',lit)
 if(lit)material.update({items,selection:null,fade:.06,power:0})
}
async function mountMaterial(){
 try{
  const {createBox3D,projectBox}=await import('../layer_stack/box-3d.js?v=plane-axes-1')
  projectMaterialBox=projectBox
  if(!litCanvas.getContext('webgl2',{antialias:true,alpha:true}))return
  material=createBox3D({canvas:litCanvas,world:right.world,scale:160,axes:planeAxes[0],onAvailability(ok){
   available=ok;showMaterial(materialItems)
  }})
  showMaterial(materialItems)
 }catch(e){
  available=false;showMaterial([])
  console.warn('Rank 3D unavailable. Using the SVG faces.',e)
 }
}

// Rank and core use the same camera, instanced geometry and face coordinates.
// A board has one base and a single coplanar set of functional units.
function plate(p,w,h,id,tiles,{rise=6,depth=30,active=true}={}){
 const total=depth+rise
 const base=skin==='wire'?'#161617':active?finish.base:finish.side
 // Front has one continuous surface including its status row. No
 // extrusions, bevels or perspective texture under the picking polygons.
 if(isFront()){
  let art=rect(0,0,w,h+depth,base),hits=''
  for(const {x,y,width:a,height:b,fill,draw} of tiles){
   art+=rect(x,y,a,b,fill)
   hits+=draw([p.at(x,y),p.at(x+a,y),p.at(x+a,y+b),p.at(x,y+b)])
  }
  const face=body=>p.wrap(transform(body,translate(0,h)))
  return {body:group(p.wrap(art),'class="nohit" data-flat-plate="'+id+'"')+hits,face,total:depth}
 }
 const parts=[{offset:[0,0,0],size:[1,1,depth/total],color:base}]
 const item={id,anchor:off(p.at(0,0),0,total),position:[0,0,0],size:[w/160,h/160,total/160],parts,tint:1}
 const at=(x,y,z)=>off(p.at(x,y),0,z)
 const corners=(x,y,a,b,z)=>[at(x,y,z),at(x+a,y,z),at(x+a,y+b,z),at(x,y+b,z)]
 const wall=(a,b,t,col)=>poly([a,b,off(b,0,t),off(a,0,t)],col)
 const side=(points,t,fill)=>wall(points[3],points[2],t,tint(fill,1.04))+
  (right.view===2?wall(points[0],points[3],t,tint(fill,.66)):wall(points[1],points[2],t,tint(fill,.66)))
 const hull=corners(0,0,w,h,rise)
 let fallback=side(hull,depth,base)+poly(hull,base)
 let overlay='',hits=''
 const glass=skin==='rack',wire=skin==='wire'
 for(const tile of tiles){
  const {x,y,width:a,height:b,fill,on,draw}=tile
  const pts=corners(x,y,a,b,0)
  parts.push({offset:[x/w,y/h,depth/total],size:[a/w,b/h,rise/total],color:fill})
  fallback+=side(pts,rise,fill)+poly(pts,fill)
  let face=''
  if(on)face+=rect(x,y,a,b,fill)
  else if(glass||wire)face+=glassFace(x,y,a,b,glass?'url(#smoke)':fill,wire?1.3:.95,wire?'#e8e8ee9f':'#dddded38')
  else face+=rect(x,y,a,b,'url(#metal)')
  if(glass&&!on)face+=rect(x,y,a,b,'url(#pinholes)',0,'opacity=".26"')
  if(skin==='copper'&&!on)face+=rect(x,y,Math.min(19,a*.24),b,'url(#circuit)',0,'opacity=".42"')
  overlay+=face
  hits+=draw(pts)
 }
 const sidePoints=right.view===2?[hull[0],hull[3]]:[hull[1],hull[2]]
 const [u,v]=sidePoints
 let grooves=''
 for(let i=7;i<h-3;i+=10){
  const pos=[u[0]+(v[0]-u[0])*i/h,u[1]+(v[1]-u[1])*i/h]
  grooves+=rect(pos[0],pos[1]+4,1.2,depth-8,glass?'#d5d9ff51':'#ffffff23')
 }
 const face=body=>transform(body,'matrix('+[p.m.a,p.m.b,0,1,...hull[3]].join(' ')+')')
 const trim=face(rect(0,0,w,1,wire?'#ebebebaa':'#ffffff25')+rect(0,depth-1,w,1,wire?'#ebebebaa':'#ffffff20'))
 const body=group(fallback,'class="plate-fallback nohit"')+group(p.wrap(overlay)+grooves+trim,'class="nohit"')+hits
 return {item,body,face,total}
}
function blockTip(data,id,key,name){
 const t=data.tensors.find(t=>t.buffer===name)
 const stage=data.stages.find(a=>a[0]===key)
 const title='R'+spatial.rank+' · '+blockName(id)+'  /  '+(name.startsWith('V')?'AIV '+name[1]+' · Vector':name)
 const roles={
  L0A:'左矩阵缓冲  →  Cube',L0B:'右矩阵缓冲  →  Cube',L0C:'Cube  →  累加缓冲',
  UB:'AIV 的向量缓冲',L1:'AIC 的输入缓冲  ·  MTE2 → L1 → MTE1',
  Cube:'矩阵乘与累加  ·  L0A × L0B → L0C',MTE1:'分块提取  ·  L1 → L0A / L0B',
  MTE2:data.pv?'P 接收与 KV 复用':'输入搬运  ·  GM → L1',GM:'结果写回  ·  L0C → GM'
 }
 const detail=t?[t.slice,t.tile.join(' × ')+'  ·  '+(name==='L0C'?data.acc:data.dtype)+'  ·  '+amount(t,data)]:
  [stage[3],data.events[key]]
 return [title,roles[name]||stage[2],...detail,data.slot+'  ·  '+data.link].filter(Boolean).join('\n')
}

// Each part is at the same z height. Separation is functional. Wiring
// uses the exact edges used by both the material and the picking layer.
function coreDrawing(data,outlet){
 const {rank,block,focus}=spatial,w=1020,h=248
 const p=projectLayer(centerX,deckY('core'),w,h)
 const layout=[
  ['mte2','MTE2',16,61,100,126],['mte2','L1',143,61,80,126],
  ['mte1','MTE1',250,61,94,126],['mte1','L0A',386,15,98,96],
  ['mte1','L0B',386,137,98,96],['cube','Cube',528,61,117,126],
  ['cube','L0C',673,61,94,126]
 ]
 if(data.attn)for(let i=0;i<2;i++){
  layout.push(['vector','UB',817,15+122*i,66,96],['vector','V'+i,910,15+122*i,92,96])
 }
 else layout.push(['store','GM',817,61,185,126])
 const tiles=layout.map(([key,name,x,y,width,height])=>{
  const t=data.tensors.find(item=>item.buffer===name)
  const unit=!(t||name==='UB'||name==='L1'),on=unit&&focus===key
  const fill=on?finish.hot:unit?finish.cell:finish.rest
  const draw=pts=>{
   const anchor=(s,dy,size,col)=>faceLabel(p,x+width/2,y+height/2+dy,s,size,col)
   const attrs='data-part="'+name+'" data-stage="'+key+'" data-hue="'+fill+'" '+(unit?'data-unit="'+key+'"':'data-memory="'+name+'"')
   let art=poly(pts,'transparent','data-face="'+name+'"')
   art+=anchor(name,t?-4:6,19,on?'#0d0e10':ink)
   if(t)art+=anchor(amount(t,data),18,13.5,dim)
   if(unit&&name==='Cube'){
    let cells=''
    for(let i=0;i<10;i++)for(let j=0;j<2;j++)cells+=rect(x+11+9.6*i,y+10+j*99,6.5,7,on?'#10111238':'#ffffff1f',.7)
    art+=p.wrap(cells)
   }
   return clickable('unit/'+key,blockTip(data,block,key,name),art,on,attrs)
  }
  return {x,y,width,height,fill,on,draw}
 })
 const board=plate(p,w,h,'core',tiles,{rise:8,depth:36})
 let flow=''
 const arrow=(stage,points)=>{
  const ps=points.map(q=>p.at(...q)),[a,b]=ps.slice(-2)
  const angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI
  const active=focus===stage,col=active?finish.signal:'#92959f'
  const line=runWire(ps,col,active?2.8:1.6)
  flow+=group(line+transform(poly([[0,0],[-7,3.5],[-7,-3.5]],col),translate(...b)+' rotate('+angle+')'),'data-leg="'+stage+'"')
 }
 arrow('mte2',[[116,124],[143,124]])
 arrow('mte1',[[223,124],[250,124]])
 for(const [i,y] of [63,185].entries()){
  arrow('mte1',[[344,124],[366,124],[366,y],[386,y]])
  arrow('cube',[[484,y],[506,y],[506,101+i*46],[528,101+i*46]])
 }
 arrow('cube',[[645,124],[673,124]])
 if(!data.attn)arrow('store',[[767,124],[817,124]])
 else if(data.pv){
  for(const y of [63,185]){
   arrow('vector',[[910,y],[883,y]])
   flow+=path([[817,y],[792,y],[792,240]].map(q=>p.at(...q)),focus==='vector'?finish.signal:'#92959f',1.8)
  }
  arrow('vector',[[792,240],[66,240],[66,187]])
 }else for(const y of [63,185]){
  arrow('vector',[[767,124],[792,124],[792,y],[817,y]])
  arrow('vector',[[883,y],[910,y]])
 }
 const activeStage=data.stages.find(([key])=>focus===key)
 const front=board.face(txt(16,24,'R'+rank+'  /  '+blockName(block),18,ink)+txt(156,23,activeStage[2],15,dim)+
  txt(w-16,23,data.attn?'AIC × 1   ·   AIV × 2':'AIC × 1',16,ink,'end'))
 const info='R'+rank+' · '+blockName(block)+' 核内执行\n'+activeStage[3]
 let label=inspection==='core'?group(front,'data-tip="'+info+'"'):
  clickable('inspect/core',info,board.face(rect(0,0,w,36,'transparent'))+front)
 // In a focused hardware view the tensor plane is out of view. Expose
 // the same reduction selectors without another copy of the operands.
 if(inspection==='core'||inspection==='rank'){
  const pitch=394/data.steps
  for(let i=0;i<data.steps;i++){
   const on=spatial.slice===i,x=403+i*pitch,k=data.kBase+i*data.dk
   const tile=rect(x,5,pitch-2,26,on?finish.hot:'#ffffff0f',3)
   const caption=data.steps>16?'':mid(x+(pitch-2)/2,23,(data.steps<=4?'K':'')+(i+1),13,on?'#111214':ink)
   label+=clickable('slice/'+i,'归约切片 K'+(i+1)+'\nK ['+k+':'+(k+data.dk)+']',
    board.face(tile+caption),on,'data-slice="'+i+'"')
  }
 }
 let link=''
 if(outlet){
  const a=p.at(13,0),b=p.at(w-13,0)
  const span=outlet
  link=poly([span,b,a],finish.signal+'10')
  for(const pt of [a,b])link+=path([span,pt],finish.signal,1.15,'opacity=".56" stroke-dasharray="4 6"')+circle(pt,2.8,finish.signal)
 }
 const body=group(board.body+label+group(flow,'class="nohit" data-flow="core"'),'data-core="'+block+'" data-owner="'+rank+'"')
 const ports=[.16,.84,.5].map(f=>off(p.at(w*f,h),0,board.total))
 return {body:group(group(link,'class="nohit" data-expands="'+rank+'/'+block+'"')+body,'data-plane="core"'),item:board.item,ports}
}
