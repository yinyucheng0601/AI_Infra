const operatorPanel=$('operators'),opName=$('op-name'),opLength=$('op-length')
const opState={op:'MatMul',step:0,cell:0,t:128,rank:0,tile:1,round:0}
let opTimer=null
for(const name of operations.names)opName.add(new Option(name,name))
for(const n of operations.lengths)opLength.add(new Option('T = '+n,n))
function readOperator(params){
  const name=params.get('op')
  if([...operations.names,'FFN'].includes(name))opState.op=name
  const t=Number(params.get('t'))
  if(operations.lengths.includes(t))opState.t=t
  for(const [key,min,max] of [['step',1,operations.path(opState.op).length],['tile',1,64],['rank',0,3],['cell',1,16],['round',1,6]]){
    const n=Number(params.get(key))
    if(params.has(key)&&Number.isInteger(n)&&n>=min&&n<=max)opState[key]=n-(['step','round','cell'].includes(key)?1:0)
  }
}
function syncOperatorURL(active){
  if(!/^https?:$/.test(location.protocol))return
  const url=new URL(location.href),{op,step,t,rank,tile,round,cell}=opState
  for(const key of ['op','step','t','rank','tile','round','cell'])url.searchParams.delete(key)
  if(active){
    for(const key of ['part','board','die','core','link','comm','mode','edge','size'])url.searchParams.delete(key)
    const args=op==='FFN'?{op,t,rank,tile,round:round+1}:{op,cell:cell+1}
    for(const [key,v] of Object.entries({...args,step:step+1}))url.searchParams.set(key,v)
  }
  history.replaceState(null,'',url)
}

// Separate sibling so cached AI Core materials, pick targets and shadows stay intact.
const opHighlight=new THREE.Group()
const opPlane=new THREE.PlaneGeometry().rotateX(-Math.PI/2)
const opTint=new THREE.MeshBasicMaterial({color:0x79e6ff,transparent:true,opacity:.42,depthWrite:false,toneMapped:false})
for(const [kind,,,,x,z,w,d,y] of coreLayout()){
  const face=new THREE.Mesh(opPlane,opTint)
  face.name=kind
  face.position.set(x,y+.002,z)
  face.scale.set(w,1,d)
  face.raycast=()=>{}
  opHighlight.add(face)
}
function showOperator(immediate){
  const core=siliconAssembly('ai-core')
  detailRoot.visible=true
  prepareShadows(core)
  placeDetail(core)
  opHighlight.scale.copy(core.scale)
  opHighlight.position.copy(core.position)
  detailRoot.add(opHighlight)
  grid.position.y=.76
  aimOperator(immediate)
  renderOperator()
}
function aimOperator(immediate){
  const w=stage.clientWidth,h=stage.clientHeight
  const compact=h<=540&&w>=600,mobile=w<=780&&!compact,menu=w>1120&&h>700
  const left=menu?272:14,right=compact?w*.44+14:mobile?14:348
  const top=compact?98:mobile?108:130,bottom=compact?148:mobile?Math.min(346,h*.41)+169:185
  const span=Math.max(.136*h/Math.max(w-left-right,180),.091*h/Math.max(h-top-bottom,110))
  panPixels.set((right-left)/2,(bottom-top)/2)
  applyPan()
  aimAt([.18,2.1,1],detailRoot.position.toArray(),span/(.6096*Math.max(1,1.12/Math.max(camera.aspect,.3))),immediate)
}
function stopOperator(){
  clearInterval(opTimer)
  opTimer=null
  $('op-play').textContent='▶'
  $('op-play').setAttribute('aria-label','播放')
}
function leaveOperator(){
  stopOperator()
  syncOperatorURL(false)
}
function operatorStepFor(kind){
  const path=operations.path(opState.op)
  for(let n=1;n<=path.length;n++){
    const i=(opState.step+n)%path.length
    if(path[i].slice(2).includes(kind))return i
  }
  return -1
}
function goOperatorStep(index){
  stopOperator()
  opState.step=index
  renderOperator()
}
function chooseOperator(op){
  opState.op=op
  goOperatorStep(0)
}
opName.onchange=()=>chooseOperator(opName.value)
$('op-ffn').onclick=()=>chooseOperator(opState.op==='FFN'?opName.value:'FFN')
opLength.onchange=()=>{opState.t=Number(opLength.value);renderOperator()}
$('op-return').onclick=()=>openMenu('rack')
$('op-prev').onclick=()=>goOperatorStep(opState.step-1)
$('op-next').onclick=()=>goOperatorStep(opState.step+1)
$('op-play').onclick=()=>{
  if(opTimer)return stopOperator()
  const last=operations.path(opState.op).length-1
  if(opState.step===last)opState.step=0
  $('op-play').textContent='Ⅱ'
  $('op-play').setAttribute('aria-label','暂停')
  renderOperator()
  opTimer=setInterval(()=>{
    if(++opState.step===last)stopOperator()
    renderOperator()
  },1500)
}
const opFmt=(x,digits=3)=>String(Number(x.toFixed(digits))).replace('-','−')
const opMetric=(key,value)=>`<div class="op-pair"><span>${key}</span><b>${value}</b></div>`
const opStrip=(key,items,at=-1)=>`<div class="op-strip"><span>${key}</span>${items.map((n,i)=>`<b class="${i===at?'hot':''}">${opFmt(n)}</b>`).join('')}</div>`
function opTrace(op,s){
  const {a,b,x,i,j,y,w,g,mean,p,exp,max,total,scores,weights}=s
  const f=opFmt,row=opStrip('X 行 '+(i+1),a,j)
  if(op.startsWith('MatMul')){
    const acc=a.map((v,k)=>v*b[k])
    return opStrip('X 行 '+(i+1),a)+opStrip('W 列 '+(j+1),b)+opStrip('逐项积',acc)+
      opMetric('点积',`${acc.map(v=>f(v)).join(' + ').replaceAll('+ −','− ')} = ${f(y)}`)+
      (op==='MatMul'?'':opMetric('GELU · tanh 近似',`GELU(${f(y)}) ≈ ${f(s.value)}`))
  }
  if(op==='Attention')return opStrip('Q 行 '+(i+1),a)+
    '<details><summary>K 的四行</summary>'+s.keys.map((k,n)=>opStrip('K 行 '+(n+1),k)).join('')+'</details>'+opStrip('QKᵀ / √4',scores)+opStrip('P',weights)+
    opStrip('V 列 '+(j+1),b)+opMetric('Softmax 权重 × V',`P[${i+1}, :] · V[:, ${j+1}] ≈ ${f(s.value)}`)
  if(op==='RMSNorm')return row+opStrip('γ',s.gamma,j)+opMetric('Σx² / 4',f(mean,6))+
    opMetric('归一化',`${f(x)} × ${g} / √(${f(mean,6)} + 10⁻⁵)`)
  if(op==='Softmax')return row+opStrip('exp(x−m)',exp,j)+opMetric('行最大值 m',f(max))+
    opMetric('归一化',`exp(${f(x-max)}) / ${f(total,6)}`)
  if(op==='Add')return row+opMetric('对应位置相加',`${f(x)} + (${f(w)}) = ${f(s.value)}`)
  if(op==='SiLU')return row+opMetric('x · σ(x)',`${f(x)} / (1 + exp(${f(-x)}))`)
  return row+opMetric('x · Φ(x)',`${f(x)} × ${f(p,6)}`)
}
function sampleInspector(){
  const {op,cell}=opState
  const samples=Array.from({length:16},(_,n)=>operations.sample(op,n>>2,n%4))
  const s=samples[cell],mat=op.startsWith('MatMul'),att=op==='Attention'
  const work=att?'8.39 MFLOP':mat?'4.19 MFLOP':'16,384 项'
  const inputs=att?'Q / K / V · 96 KiB':mat||op==='Add'?'X / W · 64 KiB':op==='RMSNorm'?'X + γ · 32 KiB + 256 B':'X · 32 KiB'
  return `<h3>输出矩阵 <small>4 × 4 算例</small></h3>
    <div class="op-matrix">${samples.map(({value,i,j},n)=>`<button data-cell="${n}" aria-pressed="${cell===n}" aria-label="第 ${i+1} 行第 ${j+1} 列 ${opFmt(value)}">${opFmt(value)}</button>`).join('')}</div>
    <div class="op-result"><span>Y [${s.i+1}, ${s.j+1}]</span><strong>${opFmt(s.value,6)}</strong></div>
    ${opTrace(op,s)}
    <h3>计算规模 <small>128 × 128</small></h3>
    ${opMetric('输入 · FP16',inputs)}
    ${opMetric(att?'两次矩阵乘':mat?'矩阵乘':'元素数',work)}
    ${opMetric('输出 · FP16','32 KiB')}`
}
function tileCaption(tile){
  return `K ${64*(tile-1)}–${64*tile-1} · ${tile} / 64`
}
function ffnInspector(){
  const {t,rank,tile,round,step}=opState
  const d=operations.ffn(t,rank,tile),r=d.rounds[round]
  const tab=(field,n,label,active)=>`<button data-${field}="${n}" aria-pressed="${n===active}">${label}</button>`
  const rankTabs=d.inputs.map((_,i)=>tab('rank',i,'Rank '+i,rank)).join('')
  const shape=step===0?'4096 → 16384':step===1?'16384 → 16384':step===2?'16384 → 4096':'4096 → 4096'
  const slice=`<h3>四卡 FFN <small>全层特征 · ${shape}</small></h3>
    <div class="op-ranks">${rankTabs}</div>
    ${opMetric('W₁ 列 / W₂ 行',`${d.first}–${d.last}`)}
    ${opMetric('每卡两次矩阵乘',(d.flops/1e9).toFixed(2)+' GFLOP')}
    ${opMetric('局部输出 · FP16',`${t} × 4096 · ${bytesText(d.size)}`)}`
  const activate=`<h3>GELU 激活 <small>各卡独立</small></h3>
    ${opMetric('每卡元素数',(t*4096).toLocaleString('en-US'))}
    ${opMetric('128 × 128 输出块',t/128*32+' 块')}
    ${opMetric('L0C → Fixpipe','FP32 → FP16')}
    ${opMetric('UB → Vector','每块 16,384 项')}
    ${opMetric('本卡特征',d.first+'–'+d.last)}`
  const down=`<h3>下投影分块 <small>每卡独立求部分和</small></h3>
    ${opMetric('激活值',t+' × 4096')}
    ${opMetric('W₂ 行分片','4096 × 4096')}
    ${opMetric('全局 K 范围',d.first+'–'+d.last)}
    ${opMetric('每项局部乘加','4,096 / 16,384')}
    ${opMetric('待合并输出',t+' × 4096')}`
  const compute=`<h3>上投影分块 <small>128 × 128</small></h3>
    <label class="op-pair" for="op-tile">K 分块 <b id="op-k">${tileCaption(tile)}</b></label>
    <input id="op-tile" data-mac="${d.mac}" type="range" min="1" max="64" step="1" value="${tile}">
    ${opMetric('左块 · FP16','128 × 64 · 16 KiB')}
    ${opMetric('右块 · FP16','64 × 128 · 16 KiB')}
    ${opMetric('每块乘加',d.mac.toLocaleString('en-US')+' 次')}
    <div class="op-pair"><span>当前块累计乘加</span><b id="op-mac">${(tile*d.mac).toLocaleString('en-US')} 次</b></div>
    ${opMetric('L0C 累加 · FP32','64 KiB')}
    ${opMetric('Fixpipe → FP16','32 KiB')}
    ${opMetric('GELU 激活','16,384 项')}`
  const rows=r.cells.map((cells,i)=>`<span>R${i}</span>`+cells.map(({terms,value,mask},j)=>
    `<b class="${i===rank?'hot':''}" title="${'ABCD'[j]} · Rank ${i} · ${mask?terms.join(' + ')+' = '+value:'已发送'}">${value??'–'}</b>`).join('')).join('')
  const trace=r.cells.find(row=>row[0].terms.length===Math.min(4,round+2))[0]
  const reduce=`<h3>AllReduce <small>${r.phase} · ${round+1} / 6</small></h3>
    <div class="op-rounds">${d.rounds.map((_,i)=>tab('round',i,i+1,round)).join('')}</div>
    <div class="op-sums"><span></span><span>A</span><span>B</span><span>C</span><span>D</span>${rows}</div>
    ${opMetric('分片首项 A',trace.terms.join(' + ')+' = '+trace.value)}
    ${opMetric('每轮每卡',d.rows+' 行 · '+bytesText(d.chunk))}
    ${opMetric('每卡 / 全组发送',bytesText(d.sent)+' / '+bytesText(d.total))}`
  return slice+[compute,activate,down,reduce][step]+
    `<button id="op-ring">${step===3?'查看第 '+(round+1)+' 轮通信 ↗':'四卡归约 · '+bytesText(d.total)+' →'}</button>`
}
const opInspector=$('op-inspector')
opInspector.onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.id==='op-ring'){
    if(opState.step!==3)return goOperatorStep(3)
    Object.assign(commConfig,{op:'AllReduce',mode:'node',blade:1,npu:1,size:opState.t*4096*2})
    commRound=opState.round
    commEdge=opState.rank
    return openMenu('communication')
  }
  for(const key of ['cell','rank','round'])if(key in btn.dataset){
    opState[key]=Number(btn.dataset[key])
    renderOperator()
    opInspector.querySelector('[data-'+key+'="'+opState[key]+'"]').focus({preventScroll:true})
    return
  }
}
opInspector.oninput=e=>{
  if(e.target.id!=='op-tile')return
  opState.tile=Number(e.target.value)
  $('op-k').textContent=tileCaption(opState.tile)
  $('op-mac').textContent=(opState.tile*Number(e.target.dataset.mac)).toLocaleString('en-US')+' 次'
  syncOperatorURL(true)
}
$('op-steps').onclick=e=>{
  if(e.target.dataset.step!==undefined)goOperatorStep(Number(e.target.dataset.step))
}
function renderOperator(){
  const {op,t,step}=opState,ffn=op==='FFN'
  const path=operations.path(op),[title,description,...kinds]=path[step]
  for(const face of opHighlight.children)face.visible=kinds.includes(face.name)
  if(!ffn)opName.value=op
  opName.hidden=ffn
  opLength.hidden=!ffn
  opLength.value=String(t)
  $('op-ffn').setAttribute('aria-pressed',String(ffn))
  $('op-ffn').textContent=ffn?'← 单算子':'四卡 FFN'
  $('op-status').innerHTML=`<span>${step+1} / ${path.length}</span><strong>${title}</strong>${description}`
  $('op-prev').disabled=step===0
  $('op-next').disabled=step===path.length-1
  $('op-steps').innerHTML=path.map(([name],n)=>`<button data-step="${n}" title="${name}" aria-label="${name}" aria-pressed="${step===n}"></button>`).join('')
  // Preserve matrix focus and expanded K rows while the hardware path plays.
  const panelKey=ffn?[op,t,opState.rank,step,opState.round,opState.tile].join('/'):op+'/'+opState.cell
  if(opInspector.dataset.key!==panelKey){
    opInspector.dataset.key=panelKey
    const scroll=opInspector.scrollTop
    const expanded=opInspector.querySelector('details')?.open
    opInspector.innerHTML=ffn?ffnInspector():sampleInspector()
    if(expanded&&opInspector.querySelector('details'))opInspector.querySelector('details').open=true
    opInspector.scrollTop=scroll
  }
  syncOperatorURL(true)
  requestRender()
}
