const repo='https://huggingface.co/deepseek-ai/DeepSeek-V4-Flash/blob/'+D.revision+'/'
const modelURL=repo+'inference/model.py'
function snippets(starts){
  return starts.map(start=>{
    const lines=D.code[start]
    const indent=Math.min(...lines.filter(l=>l.trim()).map(l=>l.match(/^ */)[0].length))
    return `<h3><a href="${modelURL}#L${start}" target="_blank" rel="noopener">model.py · ${start}–${start+lines.length-1} ↗</a></h3><pre class="code">`+
      lines.map((line,i)=>`<span class="rowline"><small>${start+i}</small><code>${esc(line.slice(indent))}</code></span>`).join('')+'</pre>'
  }).join('')
}
const posButton=n=>`<button data-pos="${n}" aria-pressed="${origin===n}" data-tip="追踪位置 ${n}">${n}</button>`
const pgrid=(a,b)=>'<div class="grid">'+range(Math.max(0,b-a+1)).map(k=>posButton(k+a)).join('')+'</div>'
const block=body=>'<pre>'+esc(body)+'</pre>'
function historyPage(first,last,anchor=origin){
  const start=first+Math.floor((Math.min(last,Math.max(first,anchor))-first)/80)*80
  const end=Math.min(last,start+79)
  el('aside h2','追踪位置  ·  '+spanText(first,last))
  $('article').innerHTML=`<p>位置从 0 开始。选中一个位置，两个层和三列快照会一起更新。</p>
    <form id="lookup"><label>Position <input aria-label="Position" data-tip="输入历史位置" type="number" required min="${first}" max="${last}" value="${Math.max(first,Math.min(origin,last))}"></label>
    <button data-tip="追踪指定位置">追踪</button></form>
    <div class="pager"><button id="earlier" data-tip="上一页" ${start<=first?'disabled':''}>上一页</button>${start} – ${end}<button id="later" data-tip="下一页" ${end>=last?'disabled':''}>下一页</button></div>`+pgrid(start,end)
  $('#lookup').onsubmit=e=>{e.preventDefault();choose($('#lookup input').valueAsNumber)}
  $('#earlier').onclick=()=>historyPage(first,last,start-1)
  $('#later').onclick=()=>historyPage(first,last,end+1)
}
function details(){
  const [kind,v,a,b]=selected.split(':')
  if(kind==='history')return historyPage(+v,+a)
  const role=kind==='entry'?'compress':v
  const id=kind==='entry'?+v:+a,p=kind==='entry'?+a:+b
  const s=graph.rows.find(r=>r.layer.id===id)?.states.find(st=>st.p===p)
  const names={layer:'Decoder 与数据来源',hidden:'Hidden State 与投影',local:'Local KV',compress:'压缩 KV',index:'Indexer',attn:'Attention',branch:'mHC 与 MoE'}
  for(const [key,[name]] of Object.entries(atlasNotes))names[key]=name
  el('aside h2',s?`L${id}  ·  ${names[role]}  /  ${p<0?'步前':p}`:names.layer)
  let body='',refs=[]
  const {head_dim:d,hidden_size:h,num_attention_heads:heads,index_head_dim:di,hc_mult:hc}=cfg
  if(role==='layer'){
    body=`<p>点击位置或省略号，再点「定位移出」。亮绿跟踪局部位置，亮紫标出索引分组中的同一位置，亮蓝标出关联且被选中的压缩条目，橙色 × 表示落选。横向读写同一层的持久状态，纵向计算只属于当前步。</p>
      <p>点击层号切换对照。点层标题右侧的「换层」可单独换层。L0–L${cfg.num_hidden_layers-1} 为解码主干，末尾的 ${cfg.num_nextn_predict_layers} 项供额外 MTP 层使用。</p>`+
      block('compress_ratios\n'+cfg.compress_ratios.join(' · '))+
      `<p>按官方配置与单 Token 推理分支推导，假定前缀已就绪。形状按全局逻辑维度列出，B 为批量。位置 0 表示初始化。回放按数据依赖分段，时长不代表延迟。</p>
      <p>没有接入运行时 Trace。Indexer 分数和 Top-K 成员、Token ID、专家及权重由固定种子生成。图中不生成激活值，也无法从压缩表示还原原始 Token。</p>`
    refs=[453,466,785,803]
  }else{
    const {layer,main,index,local,read,count,hit,dropped,route}=s
    const {r}=layer,tr=model.trackPosition(s,origin)
    const summary=outcome(s,tr)
    if(role==='local'){
      body=`<p>${summary}。位置 ${origin} 写入物理槽 ${tr.slot}，位置 ${tr.eviction} 会覆盖它。窗口改变读取顺序，其余槽位原地保留。</p>`+
        block(`slot = p % ${win}\nvalid = [max(0, p − ${win-1}), p]\nLocal KV [B, ${win}, ${d}]\n${p<0?'空':`本步写入 ${p} → 槽 ${s.slot}`}`)+
        '<h3>有效历史位置 · 按读取顺序</h3>'+pgrid(local[0]?.pos??0,p)
      refs=[530,255,507,466]
    }
    if(role==='hidden'){
      body='<p>四路残差先经过 mHC 和归一化。Q、局部 KV 和各压缩器分别取输入 x。Indexer 另外读取低秩查询 qr。</p>'+
        block(`x [B, 1, ${h}]\nqr = RMSNorm(WqA x)  ·  ${cfg.q_lora_rank}\nQ = RoPE(norm(WqB qr))\nQ [B, 1, ${heads}, ${d}]\nKV [B, 1, ${d}] · 共享 ${cfg.num_key_value_heads} 头`)
      refs=[496,689]
    }
    if(role==='index'||role==='compress'){
      const isIndex=role==='index',buf=isIndex?index:main
      const group=kind==='entry'?+b:tr.groups.find(g=>g.exists)?.id??count-1
      if(group>=0){
        const [lo,hi]=model.bounds(r,group)
        body+=`<p><strong>${isIndex?'I':'C'}${group} ← ${spanText(lo,hi)}</strong>　${hit.has(group)?'选中':'落选'} · 主 KV 槽 ${win+group}</p>`
        if(index&&group>0)body+=`<p>前组 ${spanText(lo,lo+r-1)} 取前半通道，当前组 ${spanText(lo+r,hi)} 取后半通道。</p>`
        body+=pgrid(lo,hi)
      }
      body+=`<p>${isIndex?'索引压缩器独立保存 I。它先更新并打分，只将选中的编号交给 Attention。':'压缩器对各位置的投影逐通道加权聚合。C 保存压缩表示，无法无损取回单个位置。'}${index?'首组缺少的前驱以 −∞ 屏蔽。满组后复制当前组供下一轮重叠使用。':'满组后从下一组首位继续累积。'}</p>`
      const list=xs=>xs.length?spanText(xs[0],xs.at(-1)):'空'
      body+=block(`r = ${r}   ·   完成数 ⌊(p + 1) / r⌋ = ${count}\n触发 (p + 1) % r = 0\nKV、score 各 [B, ${buf.dims.join(', ')}]\n${index?'前组 '+list(buf.prev)+'  ·  ':''}当前有效 ${list(buf.cur)}\n池化 Σ softmaxₚ(gate + APE) · kvₚ\n有效缓存 [B, ${count}, ${buf.dim}]`)
      if(isIndex){
        body+=block(`Index Q [B, 1, ${cfg.index_n_heads}, ${di}]\nscoreᵢ = Σₕ wₕ ReLU(qₕ · Iᵢ)\nTop min(${topK}, ${count}) = ${read.length} 条\n主缓存读取槽 = ${win} + i`)
      }
      if(count){
        body+=`<details><summary>${index?'分数与选择':'全部压缩条目'} · ${count} 条</summary>`+
          [...dropped,...read].map(k=>`<button class="record" data-entry="${id}:${p}:${k}" data-tip="查看 C${k} 的来源">C${k}　${spanText(...model.bounds(r,k))}　${index?s.scores[k].toFixed(5):''}　${hit.has(k)?'读取':'排除'}</button>`).join('')+'</details>'
      }
      refs=isIndex?[398,411,420,427,507]:[301,343,362,376,490,530]
    }
    if(role==='attn'){
      body=`<p>${summary}。${index?'按 Indexer 选出的编号读取压缩 KV，具体成员由固定种子生成。':r?'全部有效压缩条目均可读。':'这一层只读取有效的局部窗口。'}局部与压缩部分可能依赖同一位置，按不同槽位参与同一次 Attention。</p>`+
        block(`Q [B, 1, ${heads}, ${d}]\n有效槽 ${local.length} + ${read.length} = ${s.attention.length}\nO = sparse_attn(Q, KV, sink, indices, 1/√${d})\n输出投影 [B, 1, ${h}]`)+
        '<details><summary>有效读取槽 · 按索引顺序</summary>'+block(s.attention.join(', '))+'</details>'
      refs=[507,530,541,...(r&&!index?[269]:[])]
    }
    if(role==='input'||role==='head'){
      body=role==='input'?`<p>位置 ${p} 的 Token 经 Embedding 复制为四路${id?'，经 L0 到 L'+(id-1)+' 传到本层':''}。每个位置的四路只沿当前步的层序向下传递。</p>`:
        `<p>${id<42?'L'+(id+1)+' 至 L42 继续更新四路。':''}HC Head 把四路加权合为一路，经 Final RMSNorm 和 LM Head 得到 logits。采样发生在模型前向之外。</p>`
      body+=block(`X [B, 1, ${hc}, ${h}]\nlogits [B, ${cfg.vocab_size}]`)
      refs=[803,717]
    }
    if(['pre','norm','post','add1','ffnpre','ffnnorm','ffnpost','add2','branch'].includes(role)){
      const ffn=role.startsWith('ffn')||role==='add2'||role==='branch'
      const input='X'+id+(ffn?'′':''),output=ffn?'X'+(id+1):'X'+id+'′'
      const fn=ffn?'FFN':'Attention'
      body=`<p>${fn} · ${input} → ${output}。${atlasNotes[role]?.[1]??'路由专家与共享专家的输出相加后进入 HC Post。'}</p>
        <p>左侧四路保留 ${input}。HC Pre 从同一输入计算 pre、post 和混合矩阵 B。图中的 HC Post 表示主路回写，加号完成源码 hc_post 内部的逐路相加。</p>`+
        block(`${input} [B, 1, ${hc}, ${h}]\nz = Σᵢ preᵢ ${input}ᵢ\nu = ${fn}(RMSNorm(z))\n${output}ⱼ = postⱼ u + Σᵢ Bᵢⱼ ${input}ᵢ\nB = comb [B, 1, ${hc}, ${hc}] · Sinkhorn × ${cfg.hc_sinkhorn_iters}`)
      refs=[678,689]
    }
    if(role==='branch'){
      body+=`<p>前 ${cfg.num_hash_layers} 层按 Token ID 查表，之后按评分加偏置选专家。本层使用 ${layer.hash?'Hash Routing':'评分路由'}，${cfg.n_routed_experts} 选 ${cfg.num_experts_per_tok}，另加 ${cfg.n_shared_experts} 个共享专家。偏置不参与权重归一化。</p>`+
        block(`s = √softplus(logits)\nw = ${cfg.routed_scaling_factor} × s / Σ选中 s\nToken ID ${route.token} · 专家权重\n`+route.scores.map(a=>'E'+a.k+'   '+a.w.toFixed(4)).join('\n'))
      refs=[678,689,571,626,640]
    }
  }
  const timing=s&&timingFor(s)
  if(timing&&role==='index'){
    body=`<h3>Indexer 耗时 · ${timing.index} ms</h3><p>等待执行资源 ${timing.wait} ms，Indexer 计算 ${timing.compute} ms。下方源码说明索引选择逻辑，耗时来自预设。</p>`+body
  }
  if(s?.fault&&['local','attn'].includes(role)){
    const f=s.fault
    const trace='<h3>首错 · L2 / 位置 128</h3><p>槽 0 漏写。Q'+p+' 仍读了 128 个局部槽，内容却错了一项。位置 256 再次写入时恢复。这里只检查缓存，不推断输出文本。</p>'+
      block('槽 0         位置    Token ID\n预期          128    '+f.expectedId+'\n实际            0    '+f.actualId)
    body=trace+(role==='local'?'<h3>实际读取位置 · 按槽读取顺序</h3><div class="grid">'+s.local.map(c=>posButton(c.pos)).join('')+'</div>':body)
  }
  $('article').innerHTML=body+`<p>官方配置与源码推导 · 无实测 Trace<br><a href="${repo}config.json" target="_blank" rel="noopener">config.json ↗</a>　DeepSeek-V4-Flash · ${D.revision.slice(0,9)}</p>`+snippets(refs)
}
$('article').onclick=e=>{
  const b=e.target.closest('button')
  if(b?.dataset.pos!=null)choose(+b.dataset.pos)
  if(b?.dataset.entry)inspect('entry:'+b.dataset.entry)
}

// A mock request with a copy rule, not a prediction from model weights.
let syncDiagnosis=()=>{}
function mountDiagnosis(){
  syncDiagnosis=()=>{}
  el('aside h2','首错定位')
  const at=(p,role)=>events.findIndex(e=>e.s.layer.id===2&&e.s.p===p&&e.role===role)
  const write=at(win,'local'),read=at(win,'attn')
  const article=$('article')
  if(write<0||read<0){
    article.innerHTML='<p>首错发生在 L2 的位置 128。</p><button id="returnFault">回到首错</button>'
    $('#returnFault').onclick=()=>$('#caseFault').click()
    return
  }
  const state=events[write].s, prior=graph.rows.find(r=>r.layer.id===2).states[events[write].j]
  const expected=model.snapshot(state.layer,state.p)
  const slot=s=>s.local.find(c=>c.slot===state.slot).pos
  const words=new Map([[0,'红'],[win-1,'答'],[win,'蓝']])
  const word=p=>words.get(p)??''
  const chip=p=>`<button data-pos="${p}" aria-pressed="${origin===p}" data-tip="追踪位置 ${p} · Token ID ${model.tokenAt(p)}">${word(p)}<small>${p}</small></button>`
  const points=[at(win-1,'local'),write,read,events.length]
  const labels=['写入前','首错','误读','输出']
  article.innerHTML=`<div id="faultSummary"></div>
    <div id="divergence"></div>
    <div class="diagnosis-steps">${labels.map((label,i)=>`<button data-phase="${i}" ${points[i]<0?'disabled':''}>${label}</button>`).join('')}</div>
    <div class="compare-kv"><small>L2 · 位置 128</small><small>正常</small><small>本次</small>
      <span>槽 0</span><span id="expectedKV"></span><span id="actualKV"></span>
      <span>Q128 读槽 0</span><span id="expectedRead"></span><span id="actualRead"></span>
      <span>假设输出 · 129</span><span id="expectedOut"></span><span id="actualOut"></span></div>
    <div class="request-line" id="cueLabel"></div>
    <div class="request-line">用户 · 位置 0–126</div>
    <div class="utterance">${chip(0)} 是旧色。… 新色是蓝，请连写两次。</div>
    <div class="request-line">回复 · 位置 127–129</div>
    <div class="utterance">${chip(win-1)} <span id="blueToken">${chip(win)}</span> <strong id="copyToken">…</strong></div>
    <div class="trace-point" id="tracePoint"></div>
    <details><summary>查看漏写条件与输出假设</summary>
    <p>假设 Decode 在首次回绕时误跳过槽 0 的写入。故障只注入一次。</p>
    ${block('slot = p % 128\nif p == 128 and slot == 0:\n    skip_write()  # 故障注入')}
    <p>文字与位置为手工映射。为展示误读的可能后果，假设下一词复制 Q128 从槽 0 读取的颜色。未运行模型，真实输出可能不变。</p></details>`
  for(const b of article.querySelectorAll('[data-phase]'))b.onclick=()=>player.seek(Math.min(player.duration,(points[+b.dataset.phase]+.95)*period))
  let last=''
  syncDiagnosis=(t,focus,done)=>{
    const phase=done?3:t>=read?2:t>=write+writeStart?1:0
    if(last===focus+'-'+phase)return
    last=focus+'-'+phase
    const ev=events[focus],p=ev.s.p
    $('#blueToken').hidden=p<win
    el('#cueLabel',done?'回放结束 · 下一词':`位置 ${p}　/　L${ev.s.layer.id}　/　${describe(ev)[0].split('   ').at(-1)}`)
    el('#tracePoint',`追踪 ${origin} · ${word(origin)}　槽 ${origin%win}　Token ID ${model.tokenAt(origin)}`)
    for(const b of article.querySelectorAll('[data-phase]'))b.setAttribute('aria-pressed',+b.dataset.phase===phase)
    const normal=slot(expected),actual=slot(state)
    const cell=n=>word(n)+' · '+n
    const out=n=>phase===3?word(n):'…'
    const value=(id,text,bad=false)=>{
      el('#'+id,text)
      $('#'+id).classList.toggle('mismatch',bad)
    }
    value('expectedKV',cell(phase?normal:slot(prior)))
    value('actualKV',cell(phase?actual:slot(prior)),phase>0)
    value('expectedRead',phase>=2?cell(normal):'…')
    value('actualRead',phase>=2?cell(actual):'…',phase>=2)
    value('expectedOut',out(normal))
    value('actualOut',out(actual),done)
    value('copyToken',out(actual),done)
    el('#faultSummary',['槽 0 还没被覆盖','L2 漏写了「蓝」','Q128 读到了旧的「红」','第二个「蓝」可能变成「红」'][phase])
    el('#divergence',[
      '槽 0 仍保存「红」。下一次回绕应把它换成「蓝」。',
      '位置 128 应覆盖位置 0。回绕时漏写，槽 0 仍保存「红」。',
      'Q128 读取的局部槽仍有 128 个，只有槽 0 的内容错了。',
      '假设复制刚读到的颜色，回复会从「蓝蓝」变成「蓝红」。'
    ][phase])
  }
  syncDiagnosis(0,0,false)
}
