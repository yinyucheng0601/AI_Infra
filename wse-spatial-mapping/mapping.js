// Source: _jit_l3_decode_csa_20260903_010617. Block indices are logical.
// The reference sample has no qk_order dump. For the all-valid input the
// two stable passes of the planner (frontend 1492–1503) give identity order.
const spatial={rank:0,block:6,depth:0,slice:1,head:0,round:0,focus:'cube',timer:null}
const pad2=n=>String(n).padStart(2,'0')
const blockName=n=>'B'+pad2(n)
const spatialNote=()=>'R'+spatial.rank+' · '+blockName(spatial.block)+' · K'+(spatial.slice+1)
const kernels={
 // [left, right, result, M, N, K window, L0 reduction step, SPMD count, kernel]
 qk:['Q','Kᵀ','QKᵀ',32,128,512,128,24,'qk_pv'],
 pv:['P','V','Oᵢ',32,512,128,32,24,'qk_pv'],
 query:['Qᵣ','Wq','Qᵢ₃₂',64,512,1024,64,64,'qproj_matmul'],
 kvproj:['X','Wkv','KVᵢ',16,128,2048,128,32,'kv_proj_matmul'],
 output:['H','Woᵀ','Oₐ',128,128,4096,128,16,'tp_o_a']
}
kernels.query_projection=kernels.query
kernels.grouped_o_projection=kernels.output
function currentMapping(s=spatial){
 const [a,b,c,m,n,k,dk,count,kernel]=kernels[op[0]]
 const attn=kernel==='qk_pv',pv=op[0]==='pv',int8=kernel==='qproj_matmul',kv=kernel==='kv_proj_matmul'
 const block=s.block=Math.min(s.block,count-1)
 const steps=k/dk
 s.slice=Math.min(steps-1,s.slice)
 const rounds=attn?Math.ceil((1280-block)/24):1
 s.round=Math.min(s.round,rounds-1)
 const order=block+24*s.round,token=Math.floor(order/5),sb=order%5
 // 00_frontend.py L917–931, L1067–1081, L1277–1288, L1512–1574
 const m0=attn?token*64+s.head*32:int8?0:kv?(block%4)*16:Math.floor(block/8)*128
 const n0=attn?(pv?0:sb*128):int8?block*512:kv?Math.floor(block/8)*128:(block%8)*128
 const kBase=kv?Math.floor(block/4)%2*2048:pv?sb*128:0
 const k0=kBase+s.slice*dk
 const range=(i,l)=>i+':'+(i+l)
 const row=range(m0,m),col=range(n0,n),red=range(k0,dk)
 const aName=a+'['+row+', '+red+']'
 const bName=b+'['+red+', '+col+']'
 const cName=c+'['+row+', '+col+']'
 const slots=attn?'Token '+token+' · SB'+sb:'M '+row+' · N '+col
 const link=attn?'qk_order['+order+']':kernel
 const tensors=[
  {name:a,shape:[m,k],tile:[m,dk],buffer:'L0A',slice:aName},
  {name:b,shape:[k,n],tile:[dk,n],buffer:'L0B',slice:bName},
  {name:c,shape:[m,n],tile:[m,n],buffer:'L0C',slice:cName}
 ]
 const stages=[
  ['mte2','MTE2',pv?'P → L1 · V 复用':'GM → L1',pv?'TPOP · P 接收，V 复用 L1 中的 KV':'TLOAD · 将输入读入 L1'],
  ['mte1','MTE1','L1 → L0A / L0B','TEXTRACT · '+aName+' × '+bName],
  ['cube','Cube','L0A × L0B → L0C',(s.slice?'TMATMUL_ACC':'TMATMUL')+' · '+cName]
 ]
 if(attn)stages.push(['vector','Vector',pv?'P → Cube':'QKᵀ → Vector',pv?'TPUSH → TPOP · BF16 的 P 送回 Cube':'TPUSH → TPOP · 缩放、偏置、行最大值与 Exp'])
 else stages.push(['store','写回','L0C → GM','TSTORE · '+cName])
 // set_flag / wait_flag pairs in qk_pv_aic.cpp. Event IDs recur in the loop.
 const phase=pv?2:0
 const events=attn?{
  mte2:'MTE2 → MTE1 · Event '+(phase+s.head),
  mte1:'MTE1 → Cube · Event '+(phase*2+s.head*2+s.slice%2),
  cube:'等待 MTE1 · Event '+(phase*2+s.head*2+s.slice%2)
 }:{}
 const handoff=events[s.focus]
 return {count,kernel,steps,rounds,attn,pv,token,sb,tensors,stages,slot:slots,link,row,col,red,dk,kBase,events,event:handoff,
  dtype:int8?'INT8':'BF16',acc:int8?'INT32':'FP32'}
}
function stopSpatial(){
 clearInterval(spatial.timer)
 spatial.timer=null
 const play=document.querySelector('#step-play')
 play.textContent='▶'
 play.ariaLabel=play.dataset.tip='播放归约分块'
}
function spatialUpdate(key){
 drawWSE()
 highlight()
 if(key){
  const target=right.world.querySelector('[data-action="'+key+'"]')||
   right.world.querySelector('[data-unit="'+spatial.focus+'"],[data-block][aria-pressed=true]')
  target?.focus({preventScroll:true})
 }
}
function selectSpatial(action,keyboard=false){
 stopSpatial()
 if(comparison)board.pause()
 const [what,value]=action.split('/')
 const s=spatial
 if(what==='inspect')return inspectPlane(value)
 if(what==='op')return setOp(value,false)
 if(what==='depth'){
  if(value==='chip')return inspectPlane(comparison?'mesh':'chip')
  if(+value===2)return inspectPlane('core')
  s.depth=+value
  if(inspection&&inspection!=='rank')return inspectPlane(null)
 }else if(what==='pe'){
  s.pePart=+value
 }else if(what==='trace'){
  s.trace=s.trace===+value?null:+value
 }else if(what==='rank'){
  if(s.rank!==+value)s.trace=null
  s.rank=+value
 }else if(what==='block'){
  const [,rank,id]=action.split('/')
  if(s.rank===+rank&&s.block===+id){
   if(s.depth===1)return inspectPlane('core')
   s.depth=1
  }
  if(s.rank!==+rank)s.trace=null
  s.rank=+rank
  s.block=+id
 }else if(what==='slice'){s.slice=+value;s.focus='mte1'}
 else if(what==='sb'){
  const item=currentMapping().token*5+Number(value)
  s.block=item%24
  s.round=Math.floor(item/24)
 }
 else if(what==='head')s.head=value===undefined?1-s.head:+value
 else if(what==='round')s.round=value===undefined?(s.round+1)%currentMapping().rounds:+value
 else if(what==='stage'||what==='unit')s.focus=value
 spatialUpdate(keyboard?action:null)
}
function spatialClick(n,key){
 const button=n.closest('[data-action]')
 if(!button)return
 spatial.tensorSelected=button.hasAttribute('data-operand')
 if(usingAtlas&&spatial.tensorSelected)atlasStack.operand(+button.dataset.operand)
 selectSpatial(button.dataset.action,key)
}
// A single pulse follows the rendered conductors for one reduction step.
// Inputs converge first. Only the output leaves the selected Block.
function pulseStep(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 if(usingAtlas)return atlasStack.pulse()
 for(const line of right.world.querySelectorAll('[data-operand-route] :is(polyline,path),[data-leg="cube"] > :is(polyline,path),[data-leg="cube"]:is(path,polyline),[data-leg="result"],[data-chip-flow] > :is(polyline,path),[data-route]')){
  const role=line.parentNode.dataset.operandRoute
  const d=line.getAttribute('d')||'M'+line.getAttribute('points').trim().split(/\s+/).join('L')
  const out=role==='2',chip=line.parentNode.dataset.chipFlow
  const incoming=chip==='a'||chip==='b'||line.hasAttribute('data-route')
  const result=chip==='c'||line.dataset.leg==='result'
  const when=out ? .65 : result ? .51 : incoming ? .18 : role===undefined ? .36 : 0
  const timing=out?'keyPoints="1;0" keyTimes="0;1" calcMode="linear"':''
  const layer=document.createElementNS('http://www.w3.org/2000/svg','g')
  layer.setAttribute('class','nohit')
  layer.innerHTML='<circle cx="0" cy="0" r="3.8" fill="'+line.getAttribute('stroke')+'" visibility="hidden">'+
    '<animateMotion begin="indefinite" dur="'+(out||role!==undefined?'.20s':'.17s')+'" path="'+d+'" '+timing+'/></circle>'
  line.parentNode.append(layer)
  const pulse=layer.firstElementChild.firstElementChild
  pulse.addEventListener('beginEvent',()=>pulse.parentNode.setAttribute('visibility','visible'))
  pulse.addEventListener('endEvent',()=>layer.remove())
  pulse.beginElementAt(when)
 }
}
function stepSpatial(dir){
 const steps=currentMapping().steps
 spatial.slice=(spatial.slice+dir+steps)%steps
 spatial.focus='cube'
 spatialUpdate()
 pulseStep()
}
function spatialKey(e){
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 stopSpatial()
 stepSpatial(e.key==='ArrowRight'?1:-1)
 right.world.querySelector('[data-action="slice/'+spatial.slice+'"]')?.focus({preventScroll:true})
}
document.querySelectorAll('[data-depth]').forEach(b=>b.onclick=()=>{document.querySelector('#position-panel').hidePopover();selectSpatial('depth/'+b.dataset.depth)})
document.querySelector('#sparse-block').replaceChildren(...Array.from({length:5},(_,i)=>new Option('SB '+i,i)))
for(const [id,key] of [['heads','head'],['sparse-block','sb'],['rounds','round']]){
 document.getElementById(id).onchange=e=>selectSpatial(key+'/'+e.target.value)
}
document.querySelector('#rank-choice').onchange=e=>selectSpatial('rank/'+e.target.value)
document.querySelector('#block').onchange=e=>{
 stopSpatial()
 spatial.block=+e.target.value
 spatialUpdate()
}
document.querySelector('#step-next').onclick=()=>{stopSpatial();stepSpatial(1)}
document.querySelector('#step-back').onclick=()=>{stopSpatial();stepSpatial(-1)}
document.querySelector('#step-play').onclick=e=>{
 if(comparison)board.pause()
 if(spatial.timer)return stopSpatial()
 const steps=currentMapping().steps
 if(spatial.slice===steps-1)spatial.slice=0
 spatial.focus='cube'
 spatialUpdate()
 pulseStep()
 e.target.textContent='Ⅱ'
 e.target.ariaLabel=e.target.dataset.tip='暂停'
 spatial.timer=setInterval(()=>{
  stepSpatial(1)
  if(spatial.slice===steps-1)stopSpatial()
 },900)
}
