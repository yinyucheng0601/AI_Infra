const tracePanel=$('trace'),traceInfo=$('trace-info')
const traceState={mode:'cross',step:8,token:0,expert:null,slot:0,count:8,col:0,tab:'任务',edits:{},guide:false}
let traceData,traceTimer,traceEvents=[]
const traceSteps=[
  ['RMSNorm','x / rms(x) × γ','8 × 16'],
  ['路由投影','logits = norm @ router','8 × 384'],
  ['专家评分','score = sqrt(softplus(logits))','8 × 384'],
  ['加入偏置','priority = score + bias','8 × 384'],
  ['选择专家','ids = stable_topk(priority, 6)','8 × 6'],
  ['分配权重','w = normalize(score[ids]) × 1.5','8 × 6'],
  ['按目的卡打包','send = group_by(ids // 96)','48 × 16'],
  ['分发','recv = all_to_all(send, ids)','48 × 16'],
  ['按专家排序','work = stable_sort(recv, ids)','48 × 16'],
  ['双路投影','gate, up = x @ Wg, x @ Wu','48 × 24'],
  ['门控激活','act = SiLU(clip_gate) × clip_up','48 × 12'],
  ['下投影','down = act @ Wd','48 × 16'],
  ['回传','slots = restore(all_to_all(unsort(down)))','8 × 6 × 16'],
  ['加权合并','routed = sum(w × slots)','8 × 16'],
  ['共享专家','shared = expert_384(norm)','8 × 16'],
  ['输出','output = routed + shared','8 × 16']
]
const guideSteps=[
  ['定位','256 NPU → Rank 0–3','从 256 颗 NPU 中定位 4 颗。选择放置方式，查看同一组 Rank 对应的设备。'],
  ['沿 K 切分','X @ W = Σ Xᵢ @ Wᵢ','X 为 128 × 4096，W 为 4096 × 4096。沿共同维度分四段，每卡取 1024 项。'],
  ['搬入','Xᵢ → 256 KiB    Wᵢ → 8 MiB','FP16 每项 2 B。每卡搬入 128 × 1024 个输入值和 1024 × 4096 个权重。'],
  ['下发','zᵢ = Xᵢ @ Wᵢ','本地结果为 128 × 4096。此时若调用 z.cpu()，每卡会额外读回 1 MiB。'],
  ['乘加','2 × 128 × 1024 × 4096','每卡 1,073,741,824 FLOP。每轮沿 K 处理 128 项，共 8 轮。'],
  ['全组求和','z = AllReduce(zᵢ)','每卡输入 1 MiB。Ring 运行六轮，每卡发送 1.5 MiB，全组发送 6 MiB。'],
  ['激活','y = GELU(z)','先求和再激活。若各卡先做非线性激活，合并时结果会改变。'],
  ['读回','y.cpu()','首项写入 FP16 时舍入为 5。读回整个 128 × 4096 输出块需要传输 1 MiB。']
]
const labChoice=(key,items,value,label)=>`<select id="${key}" aria-label="${label}">${items.map(([id,title])=>`<option value="${id}" ${id===value?'selected':''}>${title}</option>`).join('')}</select>`
const labTabs=(key,list,value)=>`<div class="lab-tabs">${list.map((label,i)=>`<button data-${key}="${i}" aria-pressed="${i===value}">${label}</button>`).join('')}</div>`
const numbered=(count,f)=>Array.from({length:count},(_,i)=>[i,f(i)])
const traceSizes=[8,128,1024,4096]
const traceTabs=['任务','流量','ATen']
function traceRead(p){
  const s=traceState
  s.guide=p.get('trace')==='guide'
  if(s.guide)s.step=1
  if(Object.hasOwn(collectives.placements,p.get('mode')))s.mode=p.get('mode')
  for(const [key,max] of [['step',s.guide?8:16],['token',7],['slot',5],['col',15]]){
    const n=Number(p.get(key))
    if(p.has(key)&&Number.isInteger(n)&&n>=(key==='step'?1:0)&&n<=max)s[key]=n
  }
  if(p.has('expert')&&Number.isInteger(+p.get('expert'))&&+p.get('expert')>=0&&+p.get('expert')<384)s.expert=+p.get('expert')
  if(traceSizes.includes(+p.get('count')))s.count=+p.get('count')
  if(traceTabs.includes(p.get('tab')))s.tab=p.get('tab')
  for(let i=0;i<8;i++)if(p.has('x'+i)&&Math.abs(+p.get('x'+i))<=1000)s.edits[i]=+p.get('x'+i)
}
function labURL(params){
  if(!/^https?:$/.test(location.protocol))return
  const url=new URL(location.href)
  url.search=new URLSearchParams(params).toString()
  history.replaceState(history.state,'',url)
}
function traceStop(){
  clearInterval(traceTimer)
  traceTimer=null
  $('trace-play').textContent='▶'
  $('trace-play').setAttribute('aria-label','播放')
}
function labFit(spanX,spanY,dir,now){
  const w=stage.clientWidth,h=stage.clientHeight
  const vertical=w<=800&&h>540,compact=h<=540,menu=w>1120&&h>700
  const left=menu?267:12,right=vertical?12:compact?w*.43:355
  const top=compact?106:vertical?121:135
  const bottom=(selectedView==='trace'?185:85)+(vertical?Math.min(345,h*.38)+8:0)
  panPixels.set((right-left)/2,(bottom-top)/2);applyPan()
  const span=Math.max(spanX*h/Math.max(140,w-left-right),spanY*h/Math.max(105,h-top-bottom))
  aimAt(dir,detailRoot.position.toArray(),span/(.6096*Math.max(1,1.12/camera.aspect)),now)
}
function traceAim(now){
  const single=traceState.mode==='node'
  labFit(single?1:2.04,single?.8:1.7,commDirection,now)
}
function showTrace(now){
  traceStop()
  traceData??=moe.run(traceState.edits)
  mountCommSites(collectives.locate(traceState.mode),traceState.mode)
  traceAim(now)
  drawTrace()
}
function traceChange(step){
  traceStop()
  traceState.step=step
  drawTrace()
}
function traceChoose(job){
  if(!job)return
  traceState.token=job.token
  traceState.slot=job.slot
  traceState.expert=null
  traceStop()
  drawTrace()
}
function traceRank(i){
  const s=traceState
  if(s.guide)return
  const task=traceData.tokens[s.token].tasks.find(j=>j.to===i)
  traceChoose(task||traceData.jobs.find(j=>j.from===i))
}
function traceValues(t,j){
  const {step,col,token}=traceState
  const k=Math.min(col,11),e=step>=2&&step<=4?(traceState.expert??j.id):j.id,f=v=>opFmt(v,8)
  const value=(label,x)=>opMetric(label,f(x))
  const detail=[
    ()=>value('输入 · 第 '+col+' 列',t.x[col])+value('RMS · ε = 10⁻²⁰',t.rms)+value('归一化',t.norm[col]),
    ()=>value('E'+e+' · 投影',t.logits[e]),
    ()=>value('logit',t.logits[e])+value('无偏置得分',t.scores[e]),
    ()=>value('偏置',moe.input(4,e))+value('排序分',t.biased[e]),
    ()=>opMetric('稳定降序 · 第 '+(j.slot+1)+' 名','E'+e)+value('排序分',t.biased[e]),
    ()=>value('无偏置得分',t.scores[e])+value('路由权重',j.weight)+value('六项合计',t.tasks.reduce((a,b)=>a+b.weight,0)),
    ()=>opMetric('发送行',j.send)+value('归一化输入',t.norm[col]),
    ()=>opMetric('到达 R'+j.to,traceData.counts.reduce((a,r)=>a+r[j.to],0)+' 条')+value('接收值',t.norm[col]),
    ()=>opMetric('接收行 → 计算行',j.receive+' → '+j.compute)+value('排序后',t.norm[col]),
    ()=>value('Gate',j.gate[k])+value('Up',j.up[k]),
    ()=>value('Gate · 最大 10',Math.min(j.gate[k],10))+value('Up · ±10',Math.max(-10,Math.min(j.up[k],10)))+value('激活',j.act[k]),
    ()=>value('专家输出',j.out[col]),
    ()=>opMetric('恢复位置',`T${token} · 槽 ${j.slot}`)+value('返回值',j.out[col]),
    ()=>t.tasks.map(a=>opMetric('E'+a.id,opFmt(a.weight,5)+' × '+opFmt(a.out[col],6))).join('')+value('六路加权和',t.combined[col]),
    ()=>value('共享专家 · 独立分支',t.shared.out[col]),
    ()=>value('路由分支',t.combined[col])+value('共享分支',t.shared.out[col])+value('输出',t.result[col])
  ]
  const width=[10,11].includes(step)?12:16
  const picker=step>=2&&step<=4?labChoice('trace-expert',numbered(384,n=>'E'+n),e,'投影专家'):
    step===5||step===6?'':labChoice('trace-col',numbered(width,n=>'列 '+n),width===12?k:col,'输出列')
  return `<h4>${traceSteps[step-1][2]} ${picker}</h4>`+detail[step-1]()
}
function traceTraffic(from,to){
  const {count,step}=traceState,d=moe.traffic(traceData,count,from,to)
  const bytes=n=>n.toLocaleString('en-US')+' B'
  return `<h4>四进程 · FP32 <small>固定 8 token</small></h4>`+
    opMetric('载荷',`R${from} → R${to}　 /　 全组`)+
    ['计数','分发','专家编号','回传','四次合计'].map((name,i)=>opMetric(name,bytes(d.pair[i]??d.direct)+'　/　'+bytes(d.group[i]??d.total))).join('')+
    `<h4>模型宽度 · BF16 ${labChoice('trace-count',traceSizes.map(n=>[n,n+' token']),count,'估算 token 数')}</h4>`+
    opMetric('5120 列 · 路由 × '+d.scale,d.rows+' 行 / 程')+
    opMetric('单程 / 两程',bytesText(d.one)+' / '+bytesText(2*d.one))+
    ([14,16].includes(step)?`<details open><summary>归约对照 · 独立 FP32 Ring</summary>${opMetric('每卡输入 / 分片',bytesText(d.size)+' / '+bytesText(d.size/4))}${opMetric('每卡 / 全组发送',bytesText(d.send)+' / '+bytesText(d.ring))}<button id="trace-ring">查看六轮归约 →</button></details>`:'')
}
function traceMatrix(reverse,from,to){
  const counts=traceData.counts
  const rows=counts.map((row,i)=>`<span>R${i}</span>`+row.map((v,j)=>{
    const n=reverse?counts[j][i]:v
    return `<button data-pair="${i*4+j}" ${n?"":"disabled"} ${i===j?'class="local"':''} aria-pressed="${from===i&&to===j}" aria-label="Rank ${i} 到 ${j}，${n} 条">${n}</button>`
  }).join('')).join('')
  return `<h4>${reverse?'回传':'分发'} · 行发列收 <small>${traceData.remote} / 48 跨卡</small></h4><div class="job-grid"><span></span><span>R0</span><span>R1</span><span>R2</span><span>R3</span>${rows}</div>`
}
function traceCPU(step){
  const records=cpuSample.steps[Object.keys(cpuSample.steps)[step-1]]
  const shape=a=>a.map(v=>'['+v.join('×')+']').join(' ')
  return `<h4>原始 CPU 样例 <small>PyTorch ${cpuSample.torch}</small></h4><p>固定输入的操作记录。编辑 token 后，此处保留原始记录。</p>`+
    (records.map(r=>`<div class="aten"><b>${r.op}</b> · L${r.line}<br>${shape(r.inputs)} → ${shape(r.outputs)}</div>`).join('')||'<p>本步无 ATen 记录。</p>')
}
function traceGuide(step){
  const d=moe.guide()
  return `<h3>四卡入门 <small>GELU(X @ W)</small></h3><p>${guideSteps[step-1][2]}</p>`+
    opStrip('Rank',[0,1,2,3])+opStrip('X',d.x)+opStrip('W',d.w)+opStrip('局部积',d.products)+
    (step>=6?opMetric('全局求和',d.y):'')+(step>=7?opMetric('先求和再激活',d.after.toFixed(6))+opMetric('先激活再求和',d.before.toFixed(6)):'')+
    (step===6?'<button id="trace-ring">查看六轮归约 →</button>':'')
}
function drawTrace(){
  const {step,mode,guide,slot,token,col,count,tab,edits}=traceState
  const steps=guide?guideSteps:traceSteps
  const t=traceData.tokens[token],j=t.tasks[slot],reverse=step===13
  const [from,to]=(reverse?[j.to,j.from]:[j.from,j.to])
  const local=from===to,site=collectives.locate(mode)
  const ring=guide&&step===6
  traceEvents=ring?site.map(({rank})=>({from:rank,to:(rank+1)%4})):
    !guide&&step>=7&&step<=13&&!local?[{from,to}]:[]
  $('comm-paths').style.visibility=traceEvents.length?'':'hidden'
  commLabels.forEach((el,i)=>{
    el.disabled=guide
    el.dataset.role=guide?(i===0?'source':''):i===from?'source':i===to&&traceEvents.length?'target':''
    el.dataset.note=commLocation(site[i]).replaceAll(' · ',' / ').replace('NPU ','')
    el.title=commLocation(site[i])
    el.textContent='Rank '+i
  })
  $('trace-choices').innerHTML=labChoice('trace-kind',[[false,'MoE 单步'],[true,'四卡入门']],guide,'单步示例')+
    labChoice('trace-mode',Object.entries(collectives.placements),mode,'设备放置')+
    (guide?'':labChoice('trace-token',numbered(8,i=>'T'+i),token,'Token'))
  $('trace-code').textContent=steps[step-1][1]
  $('trace-index').innerHTML=labChoice('trace-step',steps.map(([name],i)=>[i+1,serial(i+1)+'  '+name]),step,'代码步骤')
  $('trace-prev').disabled=step===1
  $('trace-next').disabled=step===steps.length
  $('trace-track').innerHTML=steps.map(([name],i)=>`<button aria-label="${name}" title="${name}" data-jump="${i+1}" aria-pressed="${i+1===step}"></button>`).join('')
  const chosen=`<h3>T${token} · Top 6 <small>Rank ${from} → ${local?'本卡':'Rank '+to}</small></h3>`+
    labTabs('slot',t.tasks.map(a=>'E'+a.id),slot)+(reverse?opMetric('计算 / 接收 / 原发送行',`${j.compute} → ${j.receive} → ${j.send}`):opMetric('发送 / 接收 / 计算行',`${j.send} → ${j.receive} → ${j.compute}`))
  const edit=`<div class="edit-token"><label for="trace-x">T${token} 首列</label><input type="number" step="any" min="-1000" max="1000" id="trace-x" value="${t.x[0]}"><button id="trace-clear">复原</button></div>`
  const data=tab==='ATen'?traceCPU(step):tab==='流量'?traceTraffic(from,to):
    edit+traceValues(t,j)+([7,8,9,13].includes(step)?traceMatrix(reverse,from,to):'')
  traceInfo.innerHTML=guide?traceGuide(step):chosen+labTabs('tab',traceTabs,traceTabs.indexOf(tab))+data
  const params={trace:guide?'guide':'moe',mode,step}
  if(!guide){
    Object.assign(params,{token,slot,col,count,tab})
    if(traceState.expert!==null)params.expert=traceState.expert
    for(const [i,v] of Object.entries(edits))params['x'+i]=v
  }
  labURL(params)
  requestRender()
}
function launchRing(size,mode){
  Object.assign(commConfig,{op:'AllReduce',size,mode,npu:1,blade:1})
  commRound=commEdge=0
  openMenu('communication')
}
tracePanel.onchange=e=>{
  const s=traceState,el=e.target
  traceStop()
  if(el.id==='trace-mode'){s.mode=el.value;return selectView('trace',true)}
  if(el.id==='trace-kind'){s.guide=el.value==='true';s.tab='任务';return traceChange(1)}
  if(el.id==='trace-step')return traceChange(+el.value)
  if(el.id==='trace-token'){s.token=+el.value;s.slot=0;s.expert=null}
  if(el.id==='trace-expert')s.expert=+el.value
  if(el.id==='trace-count')s.count=+el.value
  if(el.id==='trace-col')s.col=+el.value
  if(el.id==='trace-x'){
    if(el.value===''||!el.validity.valid)return drawTrace()
    s.edits[s.token]=+el.value
    traceData=moe.run(s.edits)
  }
  drawTrace()
}
tracePanel.onclick=e=>{
  const el=e.target.closest('button')
  if(!el)return
  const s=traceState,{jump,tab,slot,pair}=el.dataset
  if(el.id==='trace-play'){
    if(traceTimer)return traceStop()
    const last=s.guide?8:16
    if(s.step===last)s.step=1
    el.textContent='Ⅱ';el.setAttribute('aria-label','暂停')
    drawTrace()
    traceTimer=setInterval(()=>{
      if(++s.step===last)traceStop()
      drawTrace()
    },2000)
    return
  }
  traceStop()
  if(jump)return traceChange(+jump)
  if(el.id==='trace-prev'||el.id==='trace-next')return traceChange(s.step+(el.id==='trace-next'?1:-1))
  if(el.id==='trace-ring')return launchRing(s.guide?1048576:s.count*5120*4,s.mode)
  if(el.id==='trace-clear'){delete s.edits[s.token];traceData=moe.run(s.edits)}
  if(tab)s.tab=traceTabs[+tab]
  if(slot){s.slot=+slot;s.expert=null}
  if(pair){
    const i=Math.floor(+pair/4),j=+pair%4
    const matches=traceData.jobs.filter(a=>s.step===13?a.to===i&&a.from===j:a.from===i&&a.to===j)
    const current=matches.indexOf(traceData.tokens[s.token].tasks[s.slot])
    return traceChoose(matches[(current+1)%matches.length])
  }
  drawTrace()
}
