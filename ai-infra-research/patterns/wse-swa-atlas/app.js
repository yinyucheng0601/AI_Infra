'use strict'
const board=$('board'), world=$('world'), tip=$('tip'), drawer=document.querySelector('aside')
const query=$('query'),heads=$('heads'),scrub=$('scrub')
const init={sample:'spread_window',group:0,lane:2,pe:0,step:2,peer:0,buffer:'local_stat',expand:false,lock:true,playing:false}
let state={...init},timer,mode='',focusOrigin=null
query.innerHTML=seq(8,i=>`<option value="${i}">Query ${i}</option>`)
const camera={x:0,y:0,z:1,auto:true}
let detail=0
function cameraFrame(){
  const {x,y,z}=camera
  world.setAttribute('transform',`translate(${x} ${y}) scale(${z})`)
  $('percent').textContent=Math.round(z*100)+'%'
  const level=z>=3.2?2:z>=1.65?1:0
  if(detail!==level){detail=level;render()}
}
function fit(){
  const w=board.clientWidth,top=document.querySelector('header').offsetHeight
  const h=board.clientHeight-top-document.querySelector('footer').offsetHeight
  const z=Math.max(.08,Math.min((w-28)/W,(h-18)/H))
  Object.assign(camera,{x:(w-W*z)/2,y:top+(h-H*z)/2,z,auto:true})
  cameraFrame()
}
function zoom(z,x=board.clientWidth/2,y=board.clientHeight/2){
  hideTip()
  z=Math.min(8,Math.max(.08,z))
  camera.x=x-(x-camera.x)*z/camera.z
  camera.y=y-(y-camera.y)*z/camera.z
  camera.z=z;camera.auto=false;cameraFrame()
}
function center(x,y,z){
  Object.assign(camera,{x:board.clientWidth/2-x*z,y:board.clientHeight/2-y*z,z,auto:false});cameraFrame()
}
function focusAt(e){
  const p=local(e)
  center((p.x-camera.x)/camera.z,(p.y-camera.y)/camera.z,camera.z<1.6?2:4)
}
function changeStep(s,n){
  s.step=Math.max(0,Math.min(8,n))
  s.buffer=baseBuffer[s.step]
  if(s.step>=5)s.peer=0
  if(s.step===3)s.peer=s.lane
}
function transition(original,action){
  const [type,...args]=action.split(':'),[i,j,p]=args.map(Number)
  const s={...original,lock:true}
  if(type==='window'){s.lane=i;s.index={col:j,row:s.index?.row??0};changeStep(s,1)}
  if(type==='stat'||type==='local'){ s.lane=i;s.pe=Math.floor(j/8);s.index={row:j%8,col:Math.min(windows[i][1]-windows[i][0],s.index?.col??0)};changeStep(s,context(s).net);s.buffer=type==='local'?(s.step===7?'partial_o':'local_stat'):(s.step===7?'gathered_o':'all_stats')}
  if(type==='tile'){s.lane=i;s.pe=j;changeStep(s,1)}
  if(type==='lanepe'){s.lane=i;s.pe=j}
  if(type==='cell'){s.lane=i;s.pe=j;s.index={row:p,col:args[3]*1};changeStep(s,1)}
  if(type==='key'||type==='value'){s.lane=i;changeStep(s,type==='key'?1:5);s.buffer='kv_block'}
  if(type==='core'){s.group=cores[i].group;s.lane=cores[i].lane}
  if(type==='pe')s.pe=i
  if(type==='expand')s.expand=!s.expand
  if(type==='stage')changeStep(s,i)
  if(type==='event'){s.lane=i;s.pe=p;changeStep(s,j)}
  if(type==='group')s.group=i
  if(type==='edge'||type==='sender'||type==='receiver'){
    changeStep(s,context(s).net)
    if(type!=='receiver')s.lane=i
    if(type==='edge')s.peer=j
    if(type==='receiver')s.peer=i
    if(type!=='sender')s.buffer=s.step===7?'gathered_o':'all_stats'
    else s.buffer=s.step===7?'partial_o':'local_stat'
  }
  if(type==='buffer'||type==='address'){
    const k=args[0]
    if(type==='address'){
      s.lane=cores[Number(args[1])].lane
      if(k==='all_stats')s.peer=s.lane
    }
    if(!stages[s.step].includes(k))changeStep(s,stepFor[k]??0)
    s.buffer=k
  }
  if(s.step>=5)s.peer=0
  if(s.step===3)s.peer=s.lane
  if(!['cell','window','stat','local'].includes(type)&&(type==='tile'||s.lane!==original.lane||s.group!==original.group||s.pe!==original.pe))s.index=null
  return s
}
function render(keyboardAction){
  hideTip()
  const s=context(state)
  world.innerHTML=drawScene(state,detail)
  if(keyboardAction)world.querySelector(`[data-a="${keyboardAction}"]`)?.focus({preventScroll:true})
  $('sample').value=s.sample
  scrub.style.setProperty('--played',(s.step/8*100)+'%')
  heads.value=s.group%2;query.value=s.q
  $('phase').textContent=stages[s.step][0]
  $('counter').textContent='0'+(s.step+1)+' / 09'
  $('location').textContent=!s.lock?'L0 SWA · 120 Core':s.index?`C${s.id} · PE ${s.pe} · H${s.lo+s.index.row} · W${windows[s.lane][0]+s.index.col}`:`R${s.reticle} · C${s.id} · PE ${s.pe} · W ${windowRange(s.lane)}`
  scrub.value=s.step
  $('prev').disabled=s.step===0;$('next').disabled=s.step===8
  $('play').innerHTML='<svg viewBox="0 0 24 24"><path d="'+(s.playing?'M6 5h4v14H6zM14 5h4v14h-4z':'M7 4L20 12L7 20Z')+'"/></svg>'
  $('play').setAttribute('aria-label',s.playing?'暂停':'播放')
  board.dataset.core=s.id;board.dataset.pe=s.pe;board.dataset.step=s.step;board.dataset.group=s.group
  if(mode==='detail')inspector(s)
}
function stop(){clearInterval(timer);state.playing=false}
function act(action,keyboard=false){
  stop()
  state=transition(state,action)
  render(keyboard?action:null)
}
function play(){
  if(state.playing){stop();render();return}
  if(state.step===8)changeStep(state,0)
  state.playing=true;state.lock=true;render()
  timer=setInterval(()=>{
    changeStep(state,state.step+1)
    if(state.step===8)stop()
    render()
  },1550)
}
function inspector(s){
  const k=s.buffer, v=bufferInfo(s,k), source=SWA.proof[s.step]
  const bufferNames=Object.keys(cores[s.id].buffers)
  if(s.id!==s.root)bufferNames.push('gathered_o','output')
  const text=escapeText
  const dst=s.ids[s.peer]
  const info=s.net===7?`C${s.id} → C${s.root} · 每轮 4 × 512 × 4 B。根核每轮接收 5 份，复用 40 KiB。第 ${s.pe*2+1}、${s.pe*2+2} 轮读取当前计算 PE 的 8 行，合并时每个 PE 各负责一行。`:
    `C${s.id} → C${dst} · 每核贡献 32 × FP32。PE ${s.pe} 的 8 个值占 32 B，在 C${dst} 的 all_stats 中位于 +${s.lane*128+s.pe*32} B。包含本地贡献。`
  const win=windows[s.lane]
  const shard=samples.shards.find(a=>a.side==='input'&&a.owner==='c'+s.id)
  const out=samples.shards.find(a=>a.side==='output'&&a.owner==='c'+s.root)
  const rows=s.cpu.slots.flatMap((slot,i)=>slot>=0&&i>=win[0]&&i<=win[1]?[i]:[])
  const selected=s.index?win[0]+s.index.col:rows[0]
  const col=s.valid.indexOf(selected)
  const head=s.lo+(s.index?.row??0)
  $('title').textContent='C'+s.id+' · '+stages[s.step][0]
  $('details').innerHTML=`
    <p>${stages[s.step][1]}</p>
    <h3>CPU 参考值 · ${s.sample}</h3>
    <code>Q${s.q} / H${head} · 本核有效 ${rows.length}/${win[1]-win[0]+1}<br>${col<0?'该位置无有效 KV':`W${selected} → KV slot ${s.cpu.slots[selected]}<br>QKᵀ / √512 = ${s.cpu.scores[head][col].toFixed(6)}<br>Softmax = ${s.cpu.prob[head][col].toPrecision(6)}`}<br>sink = ${s.cpu.sink[head].toFixed(6)}<br>O[0–3] = ${s.cpu.output[head].map(x=>x.toPrecision(4)).join(' · ')}</code>
    <p>按算子库固定种子重建输入，使用 dense CPU 参考公式，结果按 BF16 舍入。深灰格为无效位置。窗口和实际 KV 槽号分别显示。</p>
    <h3>部署清单 · ${samples.workload} / ${samples.evidence}</h3>
    <code>${[shard,out].map(a=>a.tensor+' · '+a.owner+' · '+a.view+'<br>['+a.start+'] + ['+a.shape+'] · '+size(+a.payloadB)+'<br>'+a.source.locator.split('#').at(-1)).join('<br>')}</code>
    <h3>张量与分配</h3>
    <code>Q${s.q} · Head ${s.lo}–${s.lo+7} · PE ${s.pe}<br>Window ${windowRange(s.lane)} · ${win[1]-win[0]+1} 个槽位<br>R${s.reticle} · 组内 Rank ${s.lane} · Shard Rank ${cores[s.id].shardRank}</code>
    ${s.index?`<p>Score [${s.lo+s.index.row}, ${win[0]+s.index.col}] · 逻辑位置</p>`:''}
    <p>查询分片在 ${s.ids.map(id=>'C'+id).join('、')} 复制。当前 PE 使用 Query 工作区第 ${16*s.pe}–${16*s.pe+7} 行，接下来 8 行为填充。窗口中的无效 slot 跳过。</p>
    <h3>缓冲区 · C${v.owner} / ${v.memory}</h3>
    <code>${k} · ${v.type.toUpperCase()} [${v.shape}]<br>[${hex(v.address)}, ${hex(v.address+v.size)})<br>${v.alloc} + ${v.offset} B → ${v.id}</code>
    <p>地址带按该核 SWA 缓冲区的首尾地址缩放，亮点标记起址。分配容量与通信载荷分别计量。</p>
    <h3>逻辑通信 · ${stages[s.net][0]}</h3>
    <p>${info}</p>
    <h3>源码 · ${text(source.path.split('/').pop())} L${source.line}</h3>
    <code>${text(source.path)}</code><p>${stages[s.step][1]}</p>
    <h3>关联缓冲区 · 发送核、接收核与组根</h3>
    ${bufferNames.map(name=>{
      const b=bufferInfo(s,name)
      return `<button class="row ${name===k?'on':''}" data-buffer="${name}"><span>C${b.owner} · ${name}</span><span>${size(b.size)}</span></button>`
    }).join('')}
    <h3>来源</h3>
    <small>wse-ide/examples/dsv41.json · l0_swa · ${SWA.source.revision.slice(0,9)}<br>repo · wse-kernel-lib · ${SWA.rev.slice(0,9)}<br>examples/dsv41/operators/swa/tensor-shapes.md</small>
    <p>核与地址来自部署清单，分片和执行依赖按源码核对。两份材料修订不同。交换线表示组内数据关系，未采集物理路由和耗时。</p>`
}
function panel(next){
  mode=mode===next?'':next;drawer.hidden=!mode
  $('help').setAttribute('aria-expanded',String(mode==='help'))
  $('inspect').setAttribute('aria-expanded',String(mode==='detail'))
  if(!mode){focusOrigin?.focus({preventScroll:true});return}
  focusOrigin=mode==='detail'?$('inspect'):$('help')
  drawer.scrollTop=0
  if(mode==='detail')inspector(context(state))
  else{
    $('title').textContent='画布操作'
    $('details').innerHTML=`<p>点选 Score 格子或阵列中的计算核，追踪同一组数据。悬停预览关联，双击聚焦。深灰色核仅参与启动。</p>
    <h3>平移与缩放</h3><p>拖动画布平移，滚轮或双指捏合缩放。触控板双指平移，按 F 回到全景。放大至 165% 可见分片大小和地址，320% 起可点选 Score 的单个逻辑位置。</p>
    <h3>播放</h3><p>空格播放或暂停，左右方向键单步。选择「+ PE」展开泳道。峰值与分母分两次交换，结果收集和根核写回按 8 轮交替进行。阶段宽度不代表耗时。</p>
    <h3>核对来源</h3><p>检查器可查看所选缓冲区和当前阶段源码。按 Esc 关闭浮层或清除高亮。归并阶段用 PE 标识计算来源，根核按每轮 4 行重新分工。</p>
    <button id="reset">恢复初始状态</button>`
  }
}
$('details').onclick=e=>{
  const k=e.target.closest('[data-buffer]')?.dataset.buffer
  if(k){act('buffer:'+k);drawer.scrollTop=0}
  if(e.target.id==='reset'){stop();state={...init};panel('');render();fit()}
}
$('help').onclick=()=>panel('help')
$('inspect').onclick=()=>panel('detail')
$('close').onclick=()=>panel('')
$('sample').onchange=()=>{stop();state.sample=$('sample').value;state.index=null;render()}
query.onchange=heads.onchange=()=>act('group:'+(+query.value*2+Number(heads.value)))
$('in').onclick=()=>zoom(camera.z*1.25)
$('out').onclick=()=>zoom(camera.z/1.25)
$('percent').onclick=()=>zoom(1)
$('fit').onclick=fit
$('play').onclick=play
$('prev').onclick=()=>act('stage:'+(state.step-1))
$('next').onclick=()=>act('stage:'+(state.step+1))
scrub.oninput=()=>act('stage:'+scrub.value)

const local=e=>{const r=board.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
let previewTimer,hovered,preview=false
function hideTip(){
  clearTimeout(previewTimer);tip.hidden=true;hovered=null
  if(preview){world.innerHTML=drawScene(state,detail);preview=false}
}
function gridPoint(e){
  const grid=e.target.closest('[data-grid]')
  if(!grid)return
  const [x,y,w,n]=grid.dataset.offset.split(',').map(Number)
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(grid.getScreenCTM().inverse())
  const row=Math.max(0,Math.min(7,Math.floor((pt.y-y)*8/27)))
  const col=Math.max(0,Math.min(n-1,Math.floor((pt.x-x)*n/w)))
  const [i,p]=grid.dataset.grid.split(':').map(Number)
  return {action:'cell:'+i+':'+p+':'+row+':'+col,
    label:'Head '+(state.group%2*32+p*8+row)+' · Window '+(windows[i][0]+col)+' · C'+groups[state.group][i]+' / PE '+p+'\n'+scoreLabel(context(state),i,p,row,col)}
}
function hover(e){
  const el=e.target.closest('[data-a],[data-info]')
  if(!el){hideTip();return}
  const action=el.dataset.a
  if(hovered!==el){
    const hint=el.dataset.info||el.getAttribute('aria-label')
    const space=el.closest('[data-space]').dataset.space
    // Keep the hovered surface mounted so the same target can be clicked.
    clearTimeout(previewTimer)
    if(preview){
      const initial=document.createElementNS(board.namespaceURI,'g')
      initial.innerHTML=drawScene(state,detail)
      for(const child of initial.querySelectorAll('[data-space]')){
        if(child.dataset.space!==space)world.querySelector('[data-space="'+child.dataset.space+'"]').replaceWith(child)
      }
      preview=false
    }
    hovered=el;tip.textContent=hint;tip.hidden=false
    if(action&&action!=='expand'&&!state.playing)previewTimer=setTimeout(()=>{
      const next=transition(state,action)
      const group=document.createElementNS(board.namespaceURI,'g')
      group.innerHTML=drawScene(next,detail)
      for(const child of group.querySelectorAll('[data-space]')){
        if(child.dataset.space!==space)world.querySelector('[data-space="'+child.dataset.space+'"]').replaceWith(child)
      }
      preview=true
    },240)
  }
  const cell=gridPoint(e)
  if(cell)tip.textContent=cell.label
  tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14))+'px'
  tip.style.top=(e.clientY+tip.offsetHeight+23>innerHeight?e.clientY-tip.offsetHeight-14:e.clientY+17)+'px'
}
const pointers=new Map()
let drag,pinch,lastTap
function dist(){
  const [a,b]=[...pointers.values()]
  return {d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2,y:(a.y+b.y)/2}
}
board.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  const action=gridPoint(e)?.action||e.target.closest('[data-a]')?.dataset.a
  hideTip()
  board.setPointerCapture(e.pointerId)
  const p=local(e);pointers.set(e.pointerId,p)
  if(pointers.size===2){pinch=dist();drag=null;return}
  drag={...p,tx:camera.x,ty:camera.y,action,moved:false}
})
board.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId)){
    if(!pointers.size&&e.pointerType!=='touch')hover(e)
    return
  }
  const p=local(e);pointers.set(e.pointerId,p)
  if(pointers.size===2&&pinch){
    const cur=dist()
    zoom(camera.z*cur.d/pinch.d,pinch.x,pinch.y)
    camera.x+=cur.x-pinch.x;camera.y+=cur.y-pinch.y;cameraFrame()
    pinch=cur;return
  }
  if(!drag)return
  const dx=p.x-drag.x,dy=p.y-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<4)return
  drag.moved=true
  board.classList.add('drag')
  Object.assign(camera,{auto:false,x:drag.tx+dx,y:drag.ty+dy})
  cameraFrame()
})
function endPointer(e){
  const p=local(e)
  pointers.delete(e.pointerId);board.classList.remove('drag')
  if(drag&&!drag.moved&&e.type==='pointerup'){
    if(lastTap&&performance.now()-lastTap.t<320&&Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<6){
      focusAt(e);lastTap=null
    }else{
      lastTap={...p,t:performance.now()}
      if(drag.action)act(drag.action)
    }
  }
  drag=null;pinch=null
}
board.addEventListener('pointerup',endPointer)
board.addEventListener('pointercancel',endPointer)
board.addEventListener('pointerleave',hideTip)
board.addEventListener('wheel',e=>{
  e.preventDefault();hideTip()
  const p=local(e)
  if(e.shiftKey||(!e.ctrlKey&&e.deltaX)){
    camera.x-=e.deltaX||e.deltaY;camera.y-=e.deltaX?e.deltaY:0;camera.auto=false;cameraFrame()
  }else zoom(camera.z*Math.exp(-e.deltaY*(e.deltaMode ? .04 : e.ctrlKey ? .009 : .002)),p.x,p.y)
},{passive:false})
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(mode)panel('')
    else {stop();state.lock=false;render()}
    return
  }
  if(e.target.matches('input,select')||e.metaKey||e.altKey||e.ctrlKey)return
  if(e.key==='Enter'&&e.target.dataset.a)act(e.target.dataset.a,true)
  if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();play()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')act('stage:'+(state.step+(e.key==='ArrowRight'?1:-1)))
  if(e.key.toLowerCase()==='f')fit()
})
new ResizeObserver(()=>{if(camera.auto)fit()}).observe(board)
render();fit()

for(const el of document.querySelectorAll('header button,header select,footer button,footer input,#close')){
  const label=el.title
  el.removeAttribute('title')
  const show=()=>{
    const r=el.getBoundingClientRect()
    tip.textContent=label||el.getAttribute('aria-label')||el.textContent
    tip.hidden=false
    tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-6,r.left+(r.width-tip.offsetWidth)/2))+'px'
    tip.style.top=(r.y>innerHeight/2?r.top-tip.offsetHeight-8:r.bottom+8)+'px'
  }
  for(const name of ['pointerenter','focus'])el.addEventListener(name,show)
  for(const name of ['pointerleave','blur','pointerdown','change'])el.addEventListener(name,hideTip)
}
