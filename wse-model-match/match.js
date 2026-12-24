const $=s=>document.querySelector(s), left=$('#left iframe'),frame=$('#right iframe'), db=await (await fetch('dsv41-flash.json')).json()
const layers=Object.fromEntries(db.layers.map(l=>[l.id,l]))
const url=new URL(location.href),params=url.searchParams
let mode=params.get('mode')||'diff',filter='all',selected='',rows=[],last='',doc
const q=new URLSearchParams('level=l0&layer=24&theme=dark&infoLayers=&guide=architecture&step=1&choice=0&phase=prefill')
for(const [k,v] of params)if(k!=='mode')q.set(k,v)
const original='../ai-infra-research/patterns/model-architecture-v41/vendor/patterns/model-architecture-v41/step1.html'
const ranges={0:'0–1',2:'2 / 8 / 14',3:'3–7 · 9–13 · 15–19',21:'21–23',24:'24 / 28 / 32 / 36',25:'25–27 · 29–31 · 33–35 · 37–39'}
function match(el,overview){
 const id=el.dataset.node,name=el.getAttribute('aria-label')||el.textContent.trim()
 const m=id.match(/v41\/layer\/(\d+)(?:\/(.*))?$/),n=m?.[1],key=m?m[2]||'layer':id.slice(4)
 const lid=m?'L'+n:['tokens','embed','expand'].includes(key)?'input':'output'
 const layer=layers[lid],family=layer?.family,available=db.families[family]?.operators||[]
 const row={el,id,name,lid,family,ops:[],type:'none',label:'WSE 未定义',note:'当前 WSE 文件未提供独立对应项。'}
 function link(ids,label='',idx=[],note='',group=false){
  const ops=ids.split(' ').filter(k=>available.includes(k))
  if(!ops.length)return row
  const parts=idx.map(i=>db.operators[ops[0]].steps[i]).filter(Boolean)
  return {...row,ops,parts,label:label||parts[0]?.name||db.operators[ops[0]].name,note,type:group||ops.length>1||parts.length>1?'group':'direct'}
 }
 if(id.startsWith('view/layers/')||key==='layer'){
  const span=id.split('/').pop().split('-')
  return {...row,lid:m?lid:'L'+span[0],label:m?family:'L'+span.join('–'),type:'group',note:'层实例分组，打开代表层查看算子。'}
 }
 if(!m){
  const entry={tokens:['input','tokens'],embed:['input'],expand:['initMix'],collapse:['finalMix','',[0]],main_hidden:['finalMix','Mix residual streams',[0],'对应混合后的中间状态。',true],norm:['finalMix','',[1]],head:['head'],logits:['head','logits']}[key]
  return entry?link(...entry):row
 }
 const index=available.find(x=>['li','reindex','qw2'].includes(x))
 const reuse=available.find(x=>x.startsWith('reuse'))
 const sparse=available.find(x=>x.startsWith('sparse'))||'swa'
 const compressor=available.includes('c2')?'c2':'c1'
 const bindings=layer.bindings
 if(key==='attn'||key==='moe'){
  const moe=key==='moe',ops=moe?['router','shared','routed','exit']:available.slice(available.indexOf('window'),available.indexOf('wo')+1)
  return link(ops.join(' '),moe?'Expert gate + experts':family,[],overview&&ranges[n]?'覆盖 L'+ranges[n]+'，下方展示代表层。':'')
 }
 if(key.startsWith('engram'))return link('engram',key==='engram'?'Engram':'',key==='engram'?[]:[key.endsWith('lookup')?0:1],'L1、L14 启用 Engram。',key!=='engram')
 if(key==='attn/index/shared_k')return link('reindex','history · FP4',[3],'WSE 将历史索引键作为外部输入，没有绑定到 L20。',true)
 if(key==='attn/index/cache')return link('li','Index keys',[3],'L20 计算索引键，但 WSE 未声明它写入 L24.history。',true)
 const defs={
 input:[available.includes('engram')?'engram':'pre',bindings.streams||bindings.residual||'residual'],'attention/mixes':['pre','pre · mix',[],'WSE 没有独立 Sinkhorn 步骤。',true],
 'attention/pre':['pre','',[0]],'attention/norm':['pre','',[1]],'attention/post':['residual','',[0]],middle:['residual','res2'],
 'ffn/mixes':['residual','residual · mix',[],'仅定位到混合阶段。',true],'ffn/pre':['residual','',[1]],'ffn/norm':['residual','',[2]],'ffn/post':['exit','',[2]],output:['exit',lid+'.out'],
 'attn/query':['window','Project QA → Q',[4,5,6,7]],'attn/window/proj':['window','',[0]],'attn/window/norm':['window','',[1]],'attn/window/rope':['window','',[2]],
 'attn/window/cache':['window','Pack window',[3]],'attn/window/values':['window','win',[],'WSE 合并为窗口输出。',true],
 'attn/sparse':[sparse],'attn/output':['wo'],'attn/compress':[compressor],'attn/cache':[compressor,lid+'.kv'],
 'attn/shared_kv':[reuse||sparse,'Read '+bindings.kv],'attn/shared_indices':[reuse,'Read '+bindings.ids],
 'attn/index':[index,'',[],'按候选块和索引输出对应。',true],'attn/index/candidate_mask':['li',lid+'.cand',[],'候选块与 mask 的表示可能不同。',true],
 'attn/index/positions':[index,lid+'.ids'],'attn/index/q':[index,'Project index query',[1,2]],
 'attn/index/score':[index,'Rescore · score',index==='reindex'?[3]:[4],'分数计算归在选择阶段。',true],
 'attn/index/top':[index,'Rescore · select',index==='reindex'?[3]:[4],'按索引选择阶段对应。',true],
 'moe/experts':['router routed','Gate → Routed experts'],'moe/shared':['shared'],'moe/join':['exit','Combine experts',[0,1]],
 'moe/router':['router'],'moe/routed':['routed']
 }
 const d=defs[key]
 return d?.[0]?link(...d):row
}
const types={all:'全部',direct:'对应',group:'组合 / 近似',none:'缺口'}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;')
function paint(active){
 for(const r of rows){
  const on=r.id===active
  r.el.classList.toggle('wse-on',on)
 }
}
function select(r){
 selected=r?.id||''
 paint(selected)
 for(const b of $('#list').children)b.setAttribute('aria-pressed',b.dataset.id===selected)
 if(!r){$('#detail').innerHTML='';return}
 const href='model.html?layer='+r.lid
 $('#detail').innerHTML='<b>'+esc(r.name)+'</b><br><code>'+esc(r.id)+'</code><p>'+r.note+'</p>'+
 (r.type==='none'?'':('<a target="_blank" href="'+href+'">'+r.lid+' · '+layers[r.lid].family+' ↗</a>'))+
 r.ops.map(k=>{
  const o=db.operators[k],steps=r.parts.length?r.parts:o.steps
  const partPorts=steps.map(s=>'<p><code>'+s.name+'</code><br><small>'+s.inputs.join(' · ')+' → '+s.outputs.join(' · ')+'</small></p>').join('')
  const ports=a=>a.map(x=>layers[r.lid].bindings[x]||x).join(' · ')
  return '<div><a target="_blank" href="'+href+'&op='+k+'">'+k+' ↗</a> '+o.name+
   '<p><small>IN　</small>'+ports(o.inputs)+'<br><small>OUT　</small>'+ports(o.outputs)+'</p>'+partPorts+'</div>'
 }).join('')
 $('#detail').scrollTop=0
}
function list(){
 $('#filters').innerHTML=Object.entries(types).filter(([k])=>k!=='none').map(([k,v])=>'<button aria-pressed="'+(filter===k)+'" data-filter="'+k+'">'+(k==='all'?'':'<i class="dot '+k+'"></i>')+v+' '+rows.filter(r=>k==='all'||r.type===k).length+'</button>').join('')
 $('#list').replaceChildren()
 for(const r of rows.filter(r=>filter==='all'||filter===r.type)){
  const b=document.createElement('button')
  b.className='row';b.dataset.id=r.id
  b.innerHTML='<i class="dot '+r.type+'"></i><span>'+esc(r.label)+'<small>'+esc(r.name)+'</small></span><small>'+(r.type==='none'?'—':r.lid)+'</small>'
  b.onclick=()=>{select(r.id===selected?null:r);b.scrollIntoView({block:'nearest'})}
  b.onmouseenter=b.onfocus=()=>paint(r.id)
  b.onmouseleave=b.onblur=()=>paint(selected)
  $('#list').append(b)
 }
 select(rows.find(r=>r.id===selected))
}
$('#filters').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;selected='';list()}}
function restore(){
 for(const r of rows){
  r.el.classList.remove('wse-on')
  if(r.text){r.text.textContent=r.old;r.text.style.fontSize=r.size}
 }
}
function refresh(force=false){
 if(!doc||!doc.defaultView||mode==="original")return
 projectWse()
 const copy=['.deepseek-step-number','.deepseek-step-title'].map(s=>doc.querySelector(s)?.textContent||'')
 const nodes=[...doc.querySelectorAll('svg [data-node]:not([data-cluster-id])')].filter(x=>+getComputedStyle(x).opacity>.5&&x.getBoundingClientRect().width)
 const signature=copy.slice(0,2).join(' ')+nodes.map(x=>x.dataset.node).join()
 if(!force&&signature===last&&nodes.every((x,i)=>rows[i]?.el===x))return
 restore();last=signature;selected='';filter='all'
 rows=nodes.map(x=>match(x,copy[0]==='01')).filter(r=>r.type!=='none')
 $('#heading').textContent=copy.slice(0,2).join(' · ')
 $('#count').textContent=rows.length+' 个节点'
 if(mode==='original')return
 for(const r of rows){
  const t=[...r.el.querySelectorAll('text')].find(t=>t.textContent.trim()===r.name)||r.el.querySelector('text')
  if(!t)continue
  if(!t.children.length){
   r.text=t;r.old=t.textContent;r.size=t.style.fontSize;t.textContent=r.label
   const max=r.el.getBBox().width*.7,len=t.getComputedTextLength()
   if(len>max)t.style.fontSize=parseFloat(getComputedStyle(t).fontSize)*max/len+'px'
  }
 }
 list()
}
frame.onload=()=>{
 doc=frame.contentDocument
 const style=doc.createElement('style')
 style.textContent='.wse-on,.wse-on *{--op-glyph-fill:#eee!important;--op-glyph-ink:#111!important}.wse-on text{fill:#111!important}.wse-on [data-op-surface="body"],.wse-on .data-tile{fill:#eee!important}.wse-on .ai-role-outline{fill:#bbb!important;stroke:none!important}'
 doc.head.append(style)
 doc.addEventListener('pointerover',e=>{
  if(mode==='original')return
  const r=rows.find(r=>r.el===e.target.closest('[data-node]'))
  if(!r||selected||$('aside').hidden)return
  const b=[...$('#list').children].find(b=>b.dataset.id===r.id)
  if(b){b.scrollIntoView({block:'nearest'});b.setAttribute('aria-pressed',true)}
 })
 doc.addEventListener('pointerout',()=>{if(!selected)$('#list [aria-pressed=true]')?.setAttribute('aria-pressed',false)})
 doc.addEventListener('click',e=>{
  if(mode==='original'||!e.altKey)return
  const r=rows.find(r=>r.el===e.target.closest('[data-node]'))
  if(r){e.stopPropagation();e.preventDefault();if(mode==="wse")toggleMapping(true);select(r)}
 },true)
 refresh(true)
}
const excluded=/^v41\/(vision|images|merge|dspark|sample|output)(\/|$)/
function projectWse(){
 const svg=doc.querySelector('svg.pto-model-graphviz-svg')
 if(!svg)return
 const step=doc.querySelector('.deepseek-step-number')?.textContent
 const choice=new URL(frame.contentWindow.location.href).searchParams.get('choice')
 const title=doc.querySelector('.deepseek-step-title'),note=doc.querySelector('.deepseek-guide-note')
 function set(el,value){if(el&&el.textContent!==value)el.textContent=value}
 if(step!=='07')doc.querySelectorAll('[data-wse-muted]').forEach(e=>{e.style.display='';delete e.dataset.wseMuted})
 if(step==='07'){
  set(title,'主干输出')
  set(note,'L39 的残差流经 finalMix 合并与归一化，再由 head 投影为词表 logits。')
  doc.querySelectorAll('.deepseek-guide-options,.flash-cache-controls').forEach(e=>{e.dataset.wseMuted='';e.style.display='none'})
 }
 if(step==='06'&&choice==='0')set(note,'Token IDs 经 Embedding 查表，初始化四路残差流与混合系数。')
 for(const b of doc.querySelectorAll('.deepseek-guide-pill')){
  if(b.textContent==='Vision'||b.textContent==='多模态输入'){set(b,'文本输入');b.title='文本输入';b.dataset.controlTip='查看文本输入'}
  if(b.textContent==='DSpark'||b.textContent.includes('论文原图'))b.style.display='none'
 }
 if(svg.dataset.projected&&svg.querySelector('[data-node]')===svg.firstWseNode)return
 const hidden=new Set()
 for(const el of svg.querySelectorAll('[data-node]')){
  const id=el.dataset.node
  if(excluded.test(id)||(!el.hasAttribute('data-cluster-id')&&match(el,false).type==='none')){
   hidden.add(id);el.style.setProperty('display','none','important')
  }
 }
 for(const e of svg.querySelectorAll('[data-edge]')){
  if(e.dataset.edge.replace(/^hit:/,'').split('>').some(id=>hidden.has(id)||excluded.test(id)))e.style.setProperty('display','none','important')
 }
 // Join the text embedding directly to initMix after removing the multimodal merge.
 const embed=svg.querySelector('[data-node="v41/embed"]'),expand=svg.querySelector('[data-node="v41/expand"]')
 if(embed&&expand){
  const point=(el,side)=>{
   const box=el.getBBox()
   const matrix=el.transform.baseVal.consolidate()?.matrix
   return new DOMPoint(box.x+box.width/2,box.y+side*box.height).matrixTransform(matrix)
  }
  const a=point(embed,1),b=point(expand,0)
  const tokens=svg.querySelector('[data-node="v41/tokens"]')
  const dx=b.x-a.x
  const dy=tokens?0:Math.max(0,b.y-a.y-30*(point(expand,1).y-b.y)/48)
  if(dx||dy)embed.setAttribute('transform',`translate(${dx} ${dy}) ${embed.getAttribute('transform')||''}`)
  const path=doc.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',`M${b.x} ${a.y+dy} V${b.y} m-4 -6 l4 6 4 -6`)
  path.setAttribute('fill','none');path.setAttribute('stroke','#858585')
  path.setAttribute('stroke-width','1.3');path.style.pointerEvents='none'
  path.style.opacity=getComputedStyle(embed).opacity
  svg.prepend(path)
 }
 svg.dataset.projected='1';svg.firstWseNode=svg.querySelector('[data-node]')
}
// Keep the original guide's playback clock and pointer handlers in both layouts.
function layoutGuide(f){
 const d=f.contentDocument
 if(!d?.querySelector('#viewport'))return
 const split=mode==='diff'
 const host=$('#transport')
 if(!d.getElementById('split-layout')){
  const style=d.createElement('style')
  style.id='split-layout'
  style.textContent=`
   .v41-identity,.v41-actions,.paired.follower .v41-zoom-dock{display:none!important}
   .paired .v41-identity,.paired .deepseek-guide-copy,.paired .deepseek-guide-transport{display:none!important}
   .paired .v41-workspace,.paired #viewport{
    --guide-aside:0px!important;--v41-safe-top:82px!important;--v41-safe-bottom:98px!important
   }`
  d.head.append(style)
 }
 d.documentElement.classList.toggle('paired',split)
 d.documentElement.classList.toggle('follower',f===left)
 if(f===left){
  const bar=d.querySelector('.deepseek-guide-transport')
  if(split&&bar){
   f.home=bar.parentNode
   if(!bar.shadowRoot.querySelector('#shared-hit')){
    const style=d.createElement('style')
    style.id='shared-hit'
    style.textContent='.evolution-bottom{pointer-events:auto}'
    bar.shadowRoot.append(style)
   }
   host.replaceChildren(bar)
  }else if(!split&&host.firstChild&&f.home?.ownerDocument===d){
   const play=host.firstChild.shadowRoot.querySelector('#play')
   if(mode==='wse'&&play.dataset.playing==='true')play.click()
   f.home.append(host.firstChild)
  }
 }
 requestAnimationFrame(()=>d.querySelector('#fit')?.click())
}
// Keep the right pane's native controls. Apply the same intent to both renderers
// without reloading their guides (which would reset camera position and playback).
function wireGlobalControls(d){
 const mirror=e=>{
  if(mode!=='diff'||!left.onloadReady)return
  const el=e.target.closest('button,select,input')
  if(!el)return
  const other=left.contentDocument
  let selector
  if(e.type==='change'){
   if(el.dataset.infoLayer)selector='[data-info-layer="'+el.dataset.infoLayer+'"]'
   else if(['scope','layer'].includes(el.id))selector='#'+el.id
  }else if(['zoom-in','zoom-out','fit','theme','source','focus','close-source'].includes(el.id)){
   selector='#'+el.id
  }else if(el.dataset.level)selector='[data-level="'+el.dataset.level+'"]'
  if(!selector)return
  const peer=other.querySelector(selector)
  if(!peer)return
  if(e.type==='change'){
   if(el.type==='checkbox'){
    if(peer.checked!==el.checked)peer.click()
   }else{
    peer.value=el.value
    peer.dispatchEvent(new left.contentWindow.Event('change',{bubbles:true}))
   }
  }else if(el.id!=='theme'||other.documentElement.dataset.theme!==d.documentElement.dataset.theme)peer.click()
  if(el.id==='theme'||el.dataset.infoLayer){
   for(const pane of [left,frame])seen.set(pane,pane.contentWindow.location.search)
   const state=new URL(frame.contentWindow.location.href).searchParams
   for(const k of ['theme','infoLayers'])if(state.has(k))q.set(k,state.get(k))
   updateUrl()
  }
 }
 d.addEventListener('click',mirror)
 d.addEventListener('change',mirror)
 d.querySelectorAll('.v41-more a').forEach(a=>a.target='_blank')
}
const seen=new Map()
function show(target,query){
 const next=new URLSearchParams(query)
 if(target===frame&&next.get('step')==='1'&&next.get('choice')==='3')next.set('choice','0')
 if(target===frame&&next.get('step')==='7'){
  next.set('choice','0');next.set('part','all')
 }
 seen.delete(target)
 target.onloadReady=false
 target.src=original+'?'+next
}
function absorb(target){
 const current=new URL(target.contentWindow.location.href)
 if(!current.pathname.endsWith('/step1.html'))return
 const key=current.search
 if(!target.onloadReady)return
 if(seen.get(target)===key)return
 seen.set(target,key)
 if(target===frame&&current.searchParams.get('step')==='7'&&current.searchParams.get('choice')==='1'){
  show(frame,current.searchParams);return
 }
 for(const k of [...q.keys()])q.delete(k)
 for(const [k,v] of current.searchParams)q.set(k,v)
 if(mode==='diff')show(target===left?frame:left,q)
 updateUrl()
}
function updateUrl(){
 const theme=q.get('theme')||'dark'
 document.documentElement.dataset.theme=theme
 $('#themeBtn').textContent=theme==='light'?'☾':'☼'
 url.search=q.toString();url.searchParams.set('mode',mode)
 history.replaceState(null,'',url)
 $('#versions').hidden=mode!=='diff'
 $('#versions').textContent=q.get('step')==='7'&&q.get('choice')==='1'?'左 · DSpark　右 · WSE 主干输出':'左 · 现版　右 · WSE'
}
for(const f of [left,frame])f.addEventListener('load',()=>{
 seen.set(f,f.contentWindow.location.search);f.onloadReady=true
 layoutGuide(f)
 if(!f.contentDocument.querySelector('.deepseek-guide-copy')){
  const ready=new MutationObserver(()=>{
   if(f.contentDocument.querySelector('.deepseek-guide-copy')){ready.disconnect();layoutGuide(f)}
  })
  ready.observe(f.contentDocument.body,{childList:true,subtree:true})
 }
 if(f===frame){
  wireGlobalControls(f.contentDocument)
  const stages=f.contentWindow.DeepSeekArchitectureStages
  if(stages?.[6]&&!Object.isFrozen(stages[6]))stages[6].initialChoice=0
  const observer=new MutationObserver(()=>{if(mode!=='original')refresh()})
  observer.observe(doc.querySelector('#canvas')||doc.body,{childList:true,subtree:true})
  f.contentWindow.addEventListener('pagehide',()=>observer.disconnect(),{once:true})
 }
})
function toggleMapping(open){
 const b=$('#mappingToggle')
 $('aside').hidden=!open
 b.setAttribute('aria-expanded',open)
 b.setAttribute('aria-pressed',open)
 b.setAttribute('aria-label',open?'收起节点映射':'展开节点映射')
 if(!open&&selected)select(null)
}
$('#mappingToggle').onclick=()=>toggleMapping($('aside').hidden)
function switchMode(next){
 const old=mode
 mode=next
 $('#left').hidden=mode==='wse'
 $('#right').hidden=mode==='original'
 $('main').classList.toggle('split',mode==='diff')
 $('#mappingToggle').hidden=mode!=='wse'
 toggleMapping(false)
 for(const f of [left,frame])if(f.onloadReady)layoutGuide(f)
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode))
 if(mode!=='wse'&&(!left.src||old==='wse'))show(left,q)
 if(mode!=='original'&&(!frame.src||old==='original'))show(frame,q)
 updateUrl()
}
$('nav').onclick=e=>{if(e.target.dataset.mode)switchMode(e.target.dataset.mode)}
switchMode(mode)
setInterval(()=>{
 if(mode!=='wse')absorb(left)
 if(mode!=='original'){absorb(frame);refresh()}
},240)

// One header delegates to the active renderer, including the paired controls.
const activeDoc=()=> (mode==='original'?left:frame).contentDocument
const menu=$('#choices')
function closeMenu(){if(menu.matches(':popover-open'))menu.hidePopover()}
$('#themeBtn').onclick=()=>{
 const d=activeDoc()
 d.querySelector('#theme')?.click()
 $('#themeBtn').textContent=d.documentElement.dataset.theme==='light'?'☾':'☼'
}
function populate(kind){
 const d=activeDoc()
 menu.replaceChildren()
 function action(text,fn){
  const b=document.createElement('button')
  b.textContent=text;b.onclick=fn;menu.append(b);return b
 }
 function link(el){
  const a=document.createElement('a')
  a.href=el.href;a.textContent=el.textContent;a.target='_blank';a.rel='noopener'
  menu.append(a)
 }
 if(kind==='models'){
  for(const el of d.querySelectorAll('.v41-identity a')){
   if(el.textContent.includes('DS 4.1 WSE'))continue
   if(el.textContent.includes('V4.1 Flash')){
    action(el.textContent,()=>{closeMenu();switchMode('original')})
    action('推理 · DS 4.1 WSE',()=>{closeMenu();switchMode('wse')})
   }else link(el)
  }
 }
 if(kind==='layers')for(const input of d.querySelectorAll('[data-info-layer]')){
  const b=action(input.getAttribute('aria-label'),()=>{
   input.click()
   b.setAttribute('aria-pressed',input.checked)
  })
  b.disabled=input.disabled;b.setAttribute('aria-pressed',input.checked)
 }
 if(kind==='more'){
  for(const [label,id] of [['图例与架构信息','info'],['源码','source']]){
   action(label,()=>{closeMenu();d.getElementById(id).click()})
  }
  d.querySelectorAll('.v41-more a').forEach(link)
 }
}
for(const button of document.querySelectorAll('[data-menu]')){
 button.onclick=()=>{
  closeMenu()
  populate(button.dataset.menu)
  const box=button.getBoundingClientRect()
  menu.showPopover()
  menu.style.top=box.bottom+7+'px'
  menu.style.left=Math.min(box.left,innerWidth-menu.offsetWidth-10)+'px'
 }
}
window.addEventListener('blur',closeMenu)
