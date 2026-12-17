// Timing metadata for the existing Decode events. No separate scene or player.
let latency=false
function timingFor(s){
  return latency&&s.layer.id===slowTrace.layer?slowTrace.lookup(s.p):null
}
function seekTiming(p,role){
  const i=events.findIndex(e=>e.s.layer.id===slowTrace.layer&&e.s.p===p&&e.role===role)
  if(i>=0)player.seek((i+.48)*period)
}
function mountTiming(){
  syncDiagnosis=()=>{}
  const {layer,limitMs,first,previous}=slowTrace
  const p=first.p
  const pane=$('article')
  el('aside h2','首次时延异常')
  const target=(pos,role)=>events.some(e=>e.s.layer.id===layer&&e.s.p===pos&&e.role===role)
  if(!target(p,'index')){
    pane.innerHTML=`<p>首次超时发生在位置 ${p} 的 L${layer} Indexer。</p><button id="returnSlow">回到首次异常</button>`
    $('#returnSlow').onclick=()=>$('#caseLatency').click()
    return
  }
  const links=[[previous.p,'index','上一步'],[p,'index','首次异常'],[p,'attn','下游读取']]
  pane.innerHTML=`<div class="slow-title">位置 ${p} 首次超过 ${limitMs} ms</div>
    <div class="slow-summary">${previous.total} ms → ${first.total} ms</div>
    <p>L${layer} 的 Indexer 等待执行资源 ${first.wait} ms，计算仍用 ${first.compute} ms。Attention 要等它返回选中的压缩 KV 编号。</p>
    <div class="diagnosis-steps">${links.map(([pos,role,label],i)=>`<button data-locate="${i}" ${target(pos,role)?'':'disabled'}>${label}</button>`).join('')}</div>
    <div id="timingCue"></div>
    <div class="compare-kv"><small>耗时</small><small>位置 ${previous.p}</small><small>位置 ${p}</small>
    ${[['Indexer 等待','wait'],['Indexer 计算','compute'],['其余计算','rest'],['整步','total']].map(([label,k])=>`<span>${label}</span><span>${previous[k]} ms</span><span class="${first[k]!==previous[k]?'mismatch':''}">${first[k]} ms</span>`).join('')}</div>
    <details><summary>如何判定首次异常</summary>
    <p>本次记录从位置 ${slowTrace.rows[0].p} 开始，前 ${slowTrace.rows.indexOf(first)} 步都在 ${limitMs} ms 内。首次超过 ${limitMs} ms 的位置为 ${p}。整步时间按串行关键路径求和，包含未展开的层。播放速度仅用于观察步骤。</p>
    <p>假设 Indexer 等待执行资源。压缩候选从 512 增至 513 是模型逻辑，额外等待是独立注入的，未采集真实运行数据。</p></details>`
  for(const b of pane.querySelectorAll('[data-locate]'))b.onclick=()=>seekTiming(...links[+b.dataset.locate])
  let last
  syncDiagnosis=(_,focus,done)=>{
    const key=done?-1:focus
    if(last===key)return
    last=key
    const {s,role}=events[focus]
    const i=links.findIndex(([pos,r])=>pos===s.p&&r===role&&s.layer.id===layer)
    for(const b of pane.querySelectorAll('[data-locate]'))b.setAttribute('aria-pressed',!done&&+b.dataset.locate===i)
    el('#timingCue',done?'回放结束':`位置 ${s.p} · L${s.layer.id} · ${describe(events[focus])[0].split('   ').at(-1)}`)
  }
  syncDiagnosis(0,0,false)
}
