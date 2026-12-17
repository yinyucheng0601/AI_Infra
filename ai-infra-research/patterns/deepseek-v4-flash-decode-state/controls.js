const cases=[[6,'CSA 压缩'],[127,'窗口覆盖'],[2050,'稀疏选择']]
const limit=4095
el('h1','DeepSeek-V4-Flash')
el('.sub','两步 Decode 状态图')
$('#scenes').innerHTML=cases.map(([p,name])=>btn('case'+p,name,name+' · '+p+' → '+(p+1))).join('')
$('#scenes').insertAdjacentHTML('beforeend',btn('caseFault','首错','L2 漏写 · 127 → 128')+btn('caseLatency','首次时延','首次出现时延异常的 Decode 步'))
$('nav').innerHTML=btn('front-back','返回对照','返回双层对照')+btn('track','追踪','选择任意历史位置')+btn('context','上下文','查看请求与首错传播')+btn('evict','定位移出','跳到所选位置被覆盖的那一步')+
  '<i></i><div class="step-nav">'+bar+'</div><i></i>'+btn('reset','重置','恢复 L2、L3 和位置 0')+btn('source','源码','核对当前层与状态')+
  btn('theme','<svg width="18" height="18" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 2a8 8 0 0 1 0 16Z" fill="currentColor"/></svg>','切换明暗主题',true)
$('#front-back').onclick=()=>{
  closePanel()
  const {opened}=fronts[frontStep]
  if(opened.has('moe')&&!opened.has('moe-folded'))toggleFront('front:moe')
  else if(opened.has('attention')&&!opened.has('attention-folded'))toggleFront('front:attention')
  else backFromFront()
}
$('#info').dataset.tip='查看数据来源、层配置和操作方法'
function arrangeTools(){
  const compact=innerWidth<=550
  $('#fit').textContent=compact?'适配':'适配整图'
  const host=compact?$('header'):$('nav')
  if($('#theme').parentElement!==host)host.append($('#theme'))
}
arrangeTools()
window.addEventListener('resize',arrangeTools)
const playback=$('#player'),trackRow=document.createElement('div'),buttons=document.createElement('div')
buttons.className='mb-process'
buttons.append($('#play'),$('#restart'),$('#prevBeat'),$('#nextBeat'))
trackRow.className='request-track'
trackRow.innerHTML='<div id="ep-progress"></div><div id="training-steps" role="group" aria-label="按解码步和层跳转"></div>'
trackRow.firstChild.append($('#seek'))
playback.replaceChildren(buttons,trackRow,$('#speed'))
const steps=$('#training-steps'),caption=$('#caption')
let anchor=null
function mountSteps(){
  anchor=null
  steps.replaceChildren()
  const groups=[]
  events.forEach(({j,s},i)=>{
    const name=(j?'t+1':'t')+' · L'+s.layer.id
    if(groups.at(-1)?.name===name){groups.at(-1).length++;return}
    groups.push({name,length:1})
    const b=document.createElement('button')
    b.textContent=name
    b.dataset.short=(j?'t+1':'t')+'·'+s.layer.id
    b.dataset.start=i
    b.dataset.tip='跳至位置 '+s.p+' 的 L'+s.layer.id+' '+s.layer.type
    b.onclick=()=>{
      if(detail!==null&&frontStep!==j){
        const column=frontColumn(),before=column.getBoundingClientRect()
        frontStep=j;syncExpansionBar()
        const after=frontColumn().getBoundingClientRect()
        if(after.left>=innerWidth||after.right<=0||before.width>innerWidth*.6){
          cam.x+=(before.left-after.left)/viewportScale;transform()
        }
      }
      player.seek(i*period)
    }
    steps.append(b)
  })
  steps.style.gridTemplateColumns=groups.map(g=>'minmax(0,'+g.length+'fr)').join(' ')
  steps.firstChild.setAttribute('aria-current','step')
}
function highlightStep(i){
  const active=[...steps.children].findLast(b=>+b.dataset.start<=i)
  for(const b of steps.children)b.setAttribute('aria-current',b===active?'step':'false')
  const {s,role}=events[i]
  anchor=world.querySelector('[data-event="'+phaseId(s,role)+'"][data-part="op"]')
  if(!anchor)anchor=world.querySelector('[data-event="'+phaseId(s,role)+'"][data-part="result"]')
  placeCaption()
}
function placeCaption(){
  if(!anchor||!anchor.isConnected||!aside.hidden)return
  const b=anchor.getBoundingClientRect(),top=$('header').getBoundingClientRect().bottom+6
  const bottom=$('footer').getBoundingClientRect().top-8
  const x=b.left+b.width/2,h=caption.offsetHeight,w=caption.offsetWidth
  if(anchor.matches('[data-residual-source]')&&x+w+32<innerWidth){
    caption.classList.add('at-side')
    caption.style.left=x+22+'px'
    caption.style.top=Math.max(top,Math.min(bottom-h,b.top+(b.height-h)/2))+'px'
    return
  }
  caption.classList.remove('at-side')
  const above=b.top-top>=h+7
  const left=Math.max(8,Math.min(innerWidth-w-8,x-w/2))
  caption.style.left=left+'px'
  caption.style.top=Math.max(top,Math.min(bottom-h,above?b.top-h-7:b.bottom+7))+'px'
  caption.style.setProperty('--pointer',Math.max(14,Math.min(w-14,x-left))+'px')
  caption.classList.toggle('below',!above)
}
function draw(reframe=false,preserve=false){
  const stamp=preserve?player?.time:0,oldH=H
  const contextOpen=selected==='context'
  $('#context').hidden=!missWrite&&!latency
  $('#context').dataset.tip=latency?'查看首次时延异常':'查看请求与首错传播'
  $('#caseLatency').setAttribute('aria-pressed',latency)
  $('#context').setAttribute('aria-pressed',contextOpen)
  $('#evict').hidden=missWrite
  aside.classList.toggle('diagnosis',contextOpen)
  tip.hidden=true
  world.innerHTML=scene()
  syncExpansionBar()
  if(fronts.some(f=>f.opened.has("moe")))bindExpertGrid()

  el('#track','追踪 '+origin)
  el('#read',step+' → '+(step+1))
  $('#back').disabled=step<=0
  $('#next').disabled=step>=limit-1
  $('#evict').disabled=origin+win>limit
  $('#evict').dataset.tip=$('#evict').disabled?'超出本例 4096 个位置的范围':'跳至槽 '+origin%win+' 被位置 '+(origin+win)+' 覆盖时'
  for(const [p] of cases)$('#case'+p).setAttribute('aria-pressed',!missWrite&&!latency&&p===step)
  $('#caseFault').setAttribute('aria-pressed',missWrite)
  $('#track').dataset.tip=missWrite&&origin===0?'L2 漏写，位置 0 在槽 0 留到位置 256 才被覆盖。':'位置 '+origin+' 在槽 '+origin%win+'，位置 '+(origin+win)+' 将覆盖它。点击更换追踪位置。'
  $('#track').setAttribute('aria-label',$('#track').dataset.tip)
  if(contextOpen)latency?mountTiming():mountDiagnosis()
  else if(!aside.hidden){details();$('article').scrollTop=0}
  if(oldH!==H)previous=null
  if(reframe||oldH!==H)fit()
  player?.reset()
  if(stamp)player.seek(stamp)
}
function inspect(key){
  if(aside.hidden)previous={...cam}
  selected=key;aside.hidden=false;draw(true,true)
}
function closePanel(){
  if(aside.hidden)return
  aside.hidden=true;selected=null;draw(false,true)
  if(previous){cam=previous;previous=null;transform()}else fit()
  reserveCardSpace()
}
function choose(n){
  if(selected==='context'){origin=n;draw(false,true);return}
  closePanel();origin=n;draw()
  if(!motionPref.matches)for(const node of many('.slot[data-key^="pos:'+n+':"]')){
    node.animate([{opacity:.45},{opacity:1}],{duration:350,delay:+node.dataset.key.split(':')[3]*110})
  }
}
// A paused transition still exposes the currently visible snapshot's position IDs.
svg.addEventListener('click',e=>{
  const prior=e.target.closest('[data-prior-key]')
  if(!prior||moved)return
  e.stopImmediatePropagation()
  act(prior.dataset.priorKey)
},true)
function selectLayer(id){
  if(detail!==null){detail=id;resetFront()}
  if(!ids.includes(id)){
    // Replace the matching type when possible, retaining the other comparison.
    let other=ids.find(i=>layerOf(i).type!==layerOf(id).type)
    if(ids.every(i=>layerOf(i).type!==layerOf(id).type))other=ids[1]
    ids=[id,other??ids[0]].sort((a,b)=>a-b)
  }
  folded.delete(id)
}
function pickLayer(id){
  const other=ids.find(i=>i!==id)
  inspect('src:layer')
  el('aside h2','替换 L'+id+'   ·   保留 L'+other)
  $('article').innerHTML='<div class="choices">'+model.layers.map(l=>`<button data-layer="${l.id}" data-tip="选择 L${l.id}" ${other===l.id?'disabled':''} aria-pressed="${l.id===id}">L${l.id} · ${l.type}</button>`).join('')+'</div>'
  for(const b of document.querySelectorAll('[data-layer]'))b.onclick=()=>{
    closePanel();if(detail!==null){detail=+b.dataset.layer;resetFront()};ids=[other,+b.dataset.layer].sort((a,b)=>a-b);folded.clear();draw(true)
  }
}
function act(key,target,keyboard=false){
  const [kind,v,p]=key.split(':')
  if(kind==='delay'){if(selected!=='context')inspect('context');return seekTiming(slowTrace.first.p,'index')}
  if(kind==='continue'&&latency)return $('#caseLatency').click()
  if(kind==='expand'&&latency&&selected==='context'){overviewExpand(+v,p,target,keyboard);return true}
  if(['src','entry','history'].includes(kind))return inspect(key)
  if(kind==='pos')return choose(+v)
  if(kind==='pick')return pickLayer(+v)
  if(kind==='jump')return player.seek(events.findIndex(e=>e.j===+v)*period)
  closePanel()
  if(kind==='continue'&&missWrite)return $('#case127').click()
  if(kind==='continue'){
    detail=null
    if(step===origin+win-1){
      ids=ids.includes(0)?[2,3]:[0,ids.includes(3)?3:2]
    }else if(origin+win<=limit)step=origin+win-1
    else {step=127;origin=0;ids=[2,3]}
    folded.clear();resetFront()
  }
  if(kind==='front'||kind==='group')return toggleFront(key,target,keyboard)
  if(kind==='expand'){overviewExpand(+v,p,target,keyboard);return true}
  if(kind==='layer')selectLayer(+v)
  if(kind==='fold')folded.has(+v)?folded.delete(+v):folded.add(+v)
  if(kind==='extra'&&p==='branch'){
    if(detail===+v){backFromFront();return true}
    resetFront();detail=+v

  }
  draw(true)
}
function move(d){
  const next=Math.min(limit-1,Math.max(0,step+d))
  if(step===next)return
  const before=selected?.split(':')
  step=next
  if(before&&selected!=='context'){
    if(before[0]==='src'&&before[1]!=='layer')selected=keyOf(before[1],before[2],+before[3]+d)
    else closePanel()
  }
  draw()
}
for(const [p] of cases)$('#case'+p).onclick=()=>{
  closePanel();latency=false;missWrite=false;step=p;folded.clear()
  const need=p===127?'HCA':'CSA'
  if(!(detail===null?ids:[detail]).some(id=>layerOf(id).type===need))selectLayer(need==='CSA'?2:3)
  if(p===2050){
    const l=(detail===null?ids:[detail]).map(layerOf).find(l=>l.type==='CSA')??layerOf(2)
    origin=model.snapshot(l,p+1).dropped[0]*l.r
  }else origin=0
  draw(true)
}
$('#caseFault').onclick=()=>{
  closePanel();inlineOpen.clear();detail=null;resetFront();folded.clear()
  latency=false;step=127;origin=0;ids=[2,3];missWrite=true
  draw(true)
  inspect('context')
  const i=events.findIndex(e=>e.s.fault?.first&&e.role==='local')
  if(i>=0)player.seek((i+.95)*period)
}
$('#caseLatency').onclick=()=>{
  closePanel();detail=null;resetFront();folded.clear();inlineOpen.clear()
  latency=true;missWrite=false;ids=[slowTrace.layer,3];step=slowTrace.previous.p
  origin=slowTrace.first.p
  draw(true);inspect('context');seekTiming(slowTrace.first.p,'index')
}
$('#context').onclick=()=>selected==='context'?closePanel():inspect('context')
$('#reset').onclick=()=>{inlineOpen.clear();detail=null;resetFront();ids=[2,3];$('#case127').click()}
$('#evict').onclick=()=>{closePanel();step=origin+win-1;folded.clear();draw(true)}
$('#source').onclick=()=>inspect(keyOf('attn',detail??ids[0],step+1))
$('#info').onclick=()=>inspect('src:layer')
$('#track').onclick=()=>inspect('history:0:'+Math.max(origin,step+1))
$('#back').onclick=()=>move(-1);$('#next').onclick=()=>move(1)
$('#theme').onclick=()=>{
  const root=document.documentElement
  root.dataset.theme=root.dataset.theme==='light'?'dark':'light'
  draw(false,true)
}
// Preserve semantic fills when the surrounding snapshot recedes during playback.
function dimTargets(g){
  if(g.classList.contains('tracked'))return []
  if(!g.querySelector('.tracked'))return [g]
  return [...g.children].flatMap(dimTargets)
}
const period=1.85,writeStart=.56
function describe({s,role,j}){
  const {layer,p,read,count,commit,evict,slot,dropped}=s
  const sample=timingFor(s)
  const [name,note]={
    ...atlasNotes,
    index:['独立索引',sample?`Indexer 等待 ${sample.wait} ms，计算 ${sample.compute} ms。`:`${count} 个候选，${dropped.length?'排除 C'+dropped[0]+(dropped.length>1?' 等 '+dropped.length+' 条':''):'选中 '+read.length+' 条'}。`],
    local:['滑动窗口',s.fault?.first?'首错 · 位置 128 漏写，槽 0 仍是位置 0。':evict==null?`位置 ${p} 写入槽 ${slot}，当前可读 ${s.local.length} 个位置。`:`槽 ${slot} 被改写，位置 ${evict} 移出，${p} 写入。`],
    compress:['压缩状态',commit?(layer.r===4&&count>1?`前组 ${spanText(p-7,p-4)} 与本组 ${spanText(p-3,p)} 共同压缩为 C${count-1}。`:`位置 ${spanText(...s.created)} 加权汇聚为 C${count-1}。`):`本组累积 ${s.rest}/${layer.r}，保留 ${count} 条压缩 KV。`],
    attn:['Attention',sample?.wait?`等到 Top-K 编号后，Q${p} 才能读取 ${read.length} 条压缩 KV。`:s.fault?`Q${p} 误读位置 0，缺少位置 128。读取数量仍正确。`:`Q${p} 读取 ${s.local.length} 个局部槽${layer.r?'和 '+read.length+' 条压缩 KV':''}。`],
    branch:['mHC 与 MoE',(layer.hash?'Hash 查表':'按分数路由')+'，6 个路由专家加 1 个共享专家。'],
    hidden:['隐藏状态',detail===null?'点击层名可展开该层。':'Q 和 KV 来自归一化输入，残差沿左侧四路旁路传递。']
  }[role]
  return [`${j?'t+1':'t'} · ${p}   /   L${layer.id}   ${name}`,note,rgb[role]]
}
function makeMovie(){
  const fx=overlay(),end=events.length*period
  const cues=events.map((ev,i)=>[i*period,...describe(ev)])
  const indices=new Map(events.map(({s,role},i)=>[phaseId(s,role),i]))
  const groups=many('[data-event]').map(g=>{
    let idx=indices.get(g.dataset.event)
    if(idx==null)idx=events.findIndex(e=>phaseId(e.s,'hidden')===g.dataset.event)
    const part=g.dataset.part
    const node=part==='op'?(g.querySelector('[data-key]')||g.firstElementChild):null
    const send=part==='bypass'?track(g):part!=='op'&&g.firstElementChild?.tagName==='path'?track(g.firstElementChild):null
    const fresh=[...g.querySelectorAll('.fresh')]
    return {g,idx,part,node,send,fresh,fade:dimTargets(g)}
  })
  const before=many('[data-before]').map(g=>({g,fade:dimTargets(g)}))
  const prior=many('[data-prior]').map(g=>{
    const idx=indices.get(g.dataset.prior)
    const current=groups.findLast(v=>v.idx===idx&&v.part==='result')
    return {g,idx,current:current.g}
  })
  return {cues,end,frame(time){
    const t=time/period, done=t>=events.length, focus=Math.min(events.length-1,Math.floor(t+1e-8))
    let marks=''
    const current=events[focus]
    if(selected==='context')syncDiagnosis(t,focus,done)
    for(const {g,idx,part,node,send,fresh,fade} of groups){
      if(idx<0)continue
      const u=t-idx,active=idx===focus&&!done,ev=events[idx],c=rgb[ev.role]
      const read=indices.get(ev.s.layer.id+':'+(step+1)+':'+ev.role)
      const carried=ev.j===0&&read===focus&&part==='result'&&['local','compress','index'].includes(ev.role)
      const amount=done?1:active||carried?1:u<0?.24:.68
      if(fade[0]!==g)tone(g,1)
      for(const target of fade)tone(target,amount)
      if(g.closest('.atlas')&&part==='op'){
        g.classList.toggle('playing-node',active)
        g.style.setProperty('--active',highlight[ev.role])
        if(active&&g.querySelector('[data-op-surface]'))light(g,1,highlight[ev.role])
        else if(g.querySelector('[data-op-surface]')){g.style.setProperty('--op-glyph-fill','var(--op)');g.style.setProperty('--op-glyph-ink','var(--ink)')}
      }else if(node&&!node.classList.contains('active-op'))light(node,active?.9+.1*span(u,.28,.62,.25):0,highlight[ev.role])
      if(send&&active){
        const [start,stop]=part==='in'||part==='bypass'?[0,.44]:part==='inside'?[.34,.68]:[writeStart,.94]
        const trace=send(tween(u,start,stop),c)
        if(trace&&g.closest('.atlas')){
          const m=world.getScreenCTM().inverse().multiply(g.getScreenCTM())
          marks+=wrap(`transform="matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})"`,trace)
        }else marks+=trace
      }
      for(const cell of fresh){
        const v=motionPref.matches||done?1:tween(u,.48,.91)
        tone(cell,active?1:.2+.8*v)
        shift(cell,0,-6*(1-v))
      }
    }
    for(const {g,fade} of before)for(const target of fade)tone(target,done||g.dataset.before===phaseId(current.s,current.role)?1:.64)
    for(const {g,idx,current} of prior){
      // Keep exactly one readable snapshot at the outgoing edge, even when seeking.
      const v=t-idx,active=!done&&idx===focus&&!motionPref.matches
      const old=active&&v+1e-8<writeStart
      g.style.display=old?'':'none'
      current.style.visibility=old?'hidden':''
      const slide=active&&!old&&events[idx].role==='local'?10*(1-tween(v,writeStart,.79)):0
      shift(current,slide)
    }
    fx.innerHTML=marks
  }}
}
function closingNote(){return ['位置 '+origin+'   ·   Q'+(step+1)+' 读取',graph.rows.map(r=>'L'+r.layer.id+' '+outcome(r.states[2],r.tracking[2]).split('·').at(-1)).join('　/　')]}
function nextTrace(){
  if(latency)return {question:'哪一步首次超时？',action:'定位首次异常',hint:'返回 L2 Indexer，比较相邻两步。'}
  if(missWrite)return {question:'对照槽 0 的正常写入',action:'正常回放',hint:'恢复正常写入，回到 127 → 128。'}
  if(origin+win>limit)return {question:'重新查看首个覆盖边界',action:'回到 127',hint:'本例可浏览位置 0–4095。'}
  if(step===origin+win-1)return {question:'移出窗口后，位置 '+origin+' 还会参与计算吗？',action:ids.includes(0)?'对照压缩层':'对照 SWA',hint:'保留当前位置，换一组层比较 Query 的读取范围。'}
  return {question:'位置 '+origin+' 何时离开局部窗口？',action:'定位移出',hint:'跳至位置 '+(origin+win)+' 覆盖槽 '+origin%win+' 的前后两步。'}
}
draw(true)
player=transport()
