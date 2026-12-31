import {counts} from './lod-symbols.mjs'
import {mountLOD} from './lod.js'
const $=s=>document.querySelector(s),ui=window.AtlasUI
const data=await fetch('dist/audit.json',{cache:'no-cache'}).then(r=>r.json())
const {entries,files}=data
const qs=new URLSearchParams(location.search||'id=compute-drawer&tab=lod&type=svg&v=base&theme=light&count=16&level=3&projection=top')
const num=n=>n.toLocaleString('en-US'),mb=n=>(n/1e6).toFixed(2)+' MB'
const percent=(a,b)=>((1-b/a)*100).toFixed(1)+'%'
const classes=o=>o.view?(o.svg?'both':'gl'):'svg'
const modes=[['pair','图元对照'],['lod','LOD 对比'],['compare','瘦身对照'],['audit','资产盘点']]
const typeName={gl:'3D',svg:'SVG'},versionName={base:'原版',lean:'瘦身版'}
const groups=[...new Set(entries.map(e=>e.group))]
let mode=modes.find(r=>r[0]===qs.get('tab'))?.[0]||'pair',active=entries.find(e=>e.id===qs.get('id'))||entries[0]
let type=qs.get('type')==='svg'?'svg':'gl',version=qs.get('v')==='lean'?'lean':'base'
let theme=qs.get('theme')==='dark'?'dark':'light',top=false,explode=false,filter='all',serial=0
// LOD has its own source selection. A previous comparison of Explorer files
// should not silently choose the visual reference for the next LOD review.
let lodType=mode==='lod'?qs.get('type'):null
function enterLOD(projection){
 if(mode!=='lod')return
 type=active.svg&&(lodType!=='gl'||!active.view)?'svg':'gl'
 top=!active.isoOnly&&(projection?projection==='top':type==='svg'&&!!active.lod.plan)
}
enterLOD(qs.get('projection'))
let visible=entries,panes=[],linkCancel,lodSession
const density={count:counts.find(n=>n===Number(qs.get('count')))||256,level:['0','1','2','3'].includes(qs.get('level'))?qs.get('level'):'auto'}
const button=(selector,onClick)=>ui.mountButton($(selector),{variant:'icon',onClick})
function segment(selector,label,options,value,onChange){
 const host=$(selector)
 host.innerHTML=ui.renderSegmentedControl({label,options,value,variant:'secondary'})
 const control=ui.mountSegmentedControl(host.firstElementChild,{onChange(v){control.update(v);onChange(v)}})
}
const switcher=ui.mountViewSwitcher($('#modes'),{label:'图元库视图',exclusive:true,items:modes.map(([id,label])=>({id,label})),pressed:[mode],onToggle:s=>{mode=s;enterLOD();closeMenu();render()}})
function closeMenu(){document.body.classList.remove('browse')}
button('#menu',()=>document.body.classList.toggle('browse'))
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()})
$('main').addEventListener('click',e=>{if(document.body.classList.contains('browse')){e.preventDefault();e.stopPropagation();closeMenu()}},true)
function colors(){
 document.documentElement.dataset.theme=document.body.dataset.theme=theme
 $('#theme').title=theme==='light'?'切换深色':'切换浅色'
 $('#theme').setAttribute('aria-label',$('#theme').title)
 $('#theme svg').innerHTML=theme==='light'?'<path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/>':'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>'
}
const background=()=>getComputedStyle($('figure')).backgroundColor
const api=p=>p.frame?.contentWindow?.library
button('#theme',()=>{theme=theme==='light'?'dark':'light';colors();if(mode==='lod')render();else{for(const p of panes)api(p)?.theme(background(),theme);persist()}})
button('#reset',()=>{top=false;render()})
$('#more').onclick=e=>{e.preventDefault();mode='audit';render()}
$('#group').innerHTML='<option value="">全部分类</option>'+groups.map(g=>'<option>'+g+'</option>').join('')
ui.mountSelect($('#group'),list)
ui.mountInput($('#query'),{onInput:list,onKeyDown(e){if(e.key==='Enter'&&visible.length)choose(visible[0].id);if(e.key==='Escape'){$('#query').value='';list()}}})
segment('#filter','版本覆盖',[['all','全部'],['both','双版'],['gl','仅 3D'],['svg','仅 SVG']],filter,v=>{filter=v;list()})
function list(){
 const q=$('#query').value.trim().toLowerCase(),g=$('#group').value
 visible=entries.filter(o=>(!g||g===o.group)&&(filter==='all'||filter===classes(o))&&[o.title,o.id,o.group,o.alt||'',o.desc].join(' ').toLowerCase().includes(q))
 if(q){
   const rank=o=>o.id.toLowerCase()===q?0:[o.title,o.id].some(s=>s.toLowerCase().startsWith(q))?1:[o.title,o.id].some(s=>s.toLowerCase().includes(q))?2:3
   visible.sort((a,b)=>rank(a)-rank(b))
 }
 $('#count').textContent=visible.length+' / '+entries.length
 $('#list').innerHTML=[...new Set(visible.map(e=>e.group))].map(g=>{
  const sub=visible.filter(o=>o.group===g)
  return sub.length?'<h3>'+g+'<span>'+sub.length+'</span></h3>'+sub.map(o=>'<button data-id="'+o.id+'" aria-pressed="'+(o===active)+'"><span class="num">'+String(1+entries.indexOf(o)).padStart(3,'0')+'</span><span class="label">'+o.title+'</span><span class="formats"><span class="'+(o.view?'':'off')+'">3D</span><span class="'+(o.svg?'':'off')+'">SVG</span></span></button>').join(''):''
 }).join('')||'<p class="empty">没有匹配的图元</p>'
 ui.mountOptionList($('#list'),{attribute:'data-id',onChange:choose,verticalKeys:true})
 $('#list').scrollTop=0
 if(mode==='audit')matrix()
}
function choose(id){
 active=entries.find(e=>e.id===id)
 if(mode==='audit')mode='pair'
 explode=false
 if(active.isoOnly)top=false
 if(!active.view)type='svg'
 if(!active.svg)type='gl'
 enterLOD()
 closeMenu()
 render()
}
function persist(){
 const search=new URLSearchParams({id:active.id,tab:mode,type,v:version,theme})
 if(mode==='lod'){search.set('count',density.count);search.set('level',density.level);search.set('projection',top?'top':'iso')}
 history.replaceState(null,'','?'+search)
}
function jump(k,v,o){
 const params=new URLSearchParams()
 if(k==='gl'){
   if(o.view==='cluster'){params.set('cluster',o.alt||'950-1024');if(o.detail)params.set('detail',1);if(o.access)params.set('access',1)}
   else if(o.view==='inner'||o.view==='switch-inner')params.set('board',o.cpu?'C05':o.view==='inner'?'N05':'L1.01')
   else if(o.view==='orthogonal')params.set('board','L1.01')
   else if(o.view==='optical')params.set('link','R01-L1.01-P01')
   else params.set('part',o.view==='rack'?'compute-cabinet':o.view==='npu-package'?'950dt-package':o.view)
 }else{
   params.set('part',(['cluster','compute-cabinet','compute-drawer','950dt-package','ai-die','ai-core'][o.svg[0]]||['','lingqu','orthogonal','l1','optical','fabric'][o.svg[0]-10]))
   params.set('theme',theme)
 }
 return 'dist/'+k+'-'+v+'.html?'+params
}
function makeFrame(k,v,i){
 const node=document.createElement('figure')
 node.innerHTML='<div class="paneHead"><strong></strong><span class="tag"></span><a target="_blank" rel="noopener">完整场景 ↗</a></div><div class="viewport"><span class="small">正在加载图元…</span></div><div class="readings"></div>'
 const p={node,k,v,info:node.querySelector('.readings'),space:node.querySelector('.viewport')}
 if(!v)return p
 const frame=p.frame=document.createElement('iframe')
 frame.title=typeName[k]+' '+versionName[v]+' 图元'
 frame.src='preview.html?type='+k+'&v='+v+'&rev=blade-light1'
 frame.style.visibility='hidden'
 p.space.append(frame)
 return p
}
function linked(){
 linkCancel?.abort()
 if(mode!=='compare'||panes.some(p=>!api(p)))return
 const signal=(linkCancel=new AbortController()).signal
 for(const src of panes){
   const dst=panes.find(p=>p!==src)
   let timer,until=0,down=false
   function sync(){
     if(signal.aborted)return
     api(dst)?.setPose(api(src).getPose())
     timer=(down||performance.now()<until)?requestAnimationFrame(sync):null
   }
   for(const event of ['pointerdown','pointerup','pointercancel','wheel','dblclick']){
     src.frame.contentWindow.addEventListener(event,()=>{
       if(event.startsWith('pointer'))down=event==='pointerdown'
       until=performance.now()+1100
       if(!timer)timer=requestAnimationFrame(sync)
     },{signal,capture:true,passive:true})
   }
 }
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function mount(p,i,n){
 const {node,k,v,info,space}=p
 const title=k==='gl'?'3D · Explorer':'SVG · Anatomy'
 node.querySelector('strong').textContent=mode==='lod'?'LOD 0':mode==='pair'?title:versionName[v]
 node.querySelector('.tag').textContent=mode==='lod'?'精细':mode==='pair'?(v?versionName[v]:'未收录'):typeName[k]
 const a=node.querySelector('a')
 a.hidden=!v||mode==='lod'
 if(!v){
   space.innerHTML='<div class="empty"><b>'+typeName[k]+' 暂无独立图元</b>当前来源没有可独立提取的对应对象。</div>'
   return
 }
 a.href=jump(k,v,active);a.onclick=()=>{a.href=jump(k,v,active)}
 info.textContent=''
 try{
   for(let j=0;!api(p)?.ready;j++){
     if(n!==serial)return
     if(j>500)throw Error('预览加载超时，请刷新重试')
     await wait(40)
   }
   if(n!==serial)return
   const lib=api(p)
   const asset=mode==='lod'&&k==='svg'&&active.lod.assembly?.[top?'top':'iso']
   let assembly
   if(asset){
    const response=await fetch(asset)
    if(!response.ok)throw Error('无法读取刀片整板')
    assembly=await response.text()
    if(n!==serial)return
   }
   lib.draw(active,{mode:theme,bg:background(),top,explode,assembly})
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   if(n!==serial)return
   const m=lib.metrics()
   p.metrics=m
   const metrics=k==='gl'?[['三角面',num(m.triangles)],['Draw calls',num(m.calls)]]:[['图元节点',num(m.nodes)],['画布节点',num(m.world)]]
   space.firstElementChild.textContent=''
   info.innerHTML=ui.renderMetrics(metrics,{inline:true})+'<span class="hint">'+(k==='gl'?'拖动旋转':'拖动平移')+' · 滚轮缩放</span>'
   if(mode==='lod'){
    const metrics=k==='gl'?[['三角面',num(m.triangles)],['调用',m.calls]]:[['子树节点',num(m.nodes)]]
    info.innerHTML=ui.renderMetrics(metrics,{inline:true})
    await lodSession.draw(lib,m)
    if(n!==serial)return
   }
   p.frame.style.visibility='visible'
   node.dataset.ready=active.id
 }catch(e){if(n!==serial)return;console.error(e);space.firstElementChild.textContent=e.message;p.frame.style.visibility='hidden';node.dataset.error=e.message}
}
function source(o,k,v){
 const name=k==='gl'?'Explorer V2':'Anatomy'
 if(!v)return '<div class="proof"><div class="sourceLine">'+name+'</div><p>该来源没有独立版本，保留缺口。</p></div>'
 const local=k==='gl'?o.glFiles.join(' · '):o.svgFile+'.mjs'
 const part=k==='gl'?o.kind||o.view:o.svg[1]
 const note=k==='gl'?(o.alt?'A2 节点简图':o.kind?'按部件 ID 提取原网格与材质':'复用原场景装配与材质'):(o.partial?'局部版本 · '+o.partial:o.isoOnly?'仅 2.5D 视角':'原生 SVG · 2.5D / Top')
 return '<div class="proof"><div class="sourceLine"><strong>'+name+'</strong><code>'+local+'</code></div><p>'+note+'</p><p><code>'+part+'</code></p></div>'
}
function budget(k){
 const f=files[k],gl=k==='gl'
 return '<div class="budget"><div class="statline"><strong>'+typeName[k]+' · 独立 HTML</strong><span class="small">节省 '+num(f.before-f.after)+' B</span></div><div class="compare"><span class="byte">'+mb(f.before)+' → '+mb(f.after)+'</span><span class="percentage">−'+percent(f.before,f.after)+'</span></div><div class="bar">'+ui.barSegment(f.after/f.before*100,{compact:true})+'</div><p>'+(gl?'移出 21 个未引用的资源，保留原始材质、BGA 焊球和全部几何细节。':'将完全相同的装饰矩形组改为共享引用，保留端口编号、触点和选中区域。')+'</p><details><summary>'+(gl?'查看 21 个资源':'查看两种投影的结构变化')+'</summary>'+(gl?data.removed.map(r=>'<div class="statline"><code>'+r.name+'</code><span>'+num(r.encoded)+' B</span></div>').join('')+'<p>逐项按 Base64 载荷统计，文件差额另含清单字段。</p>':data.stats.map(s=>'<p>'+s.projection+' · '+s.groups+' 组复用，几何标记 '+num(s.before)+' → '+num(s.after)+'</p>').join('')+'<p>按构建时 geometry 内部的 SVG 标记统计，不含浏览器实例树。</p>')+'</details></div>'
}
function matrix(){
 $('#range').textContent='当前筛选 · '+visible.length+' 项'
 $('#matrix').innerHTML='<div class="entry head"><span>分类</span><span>图元</span><span>3D · 三角面 / 调用</span><span>SVG · 原版 → 瘦身</span></div><div class="ui-choice">'+visible.map(o=>'<button class="entry" data-id="'+o.id+'" aria-pressed="'+(o===active)+'"><span>'+o.group+'</span><span>'+o.title+'<br><span class="mono">'+o.id+'</span></span><span>'+(o.view?(o.metrics?num(o.metrics.gl.triangles)+' / '+o.metrics.gl.calls:'已收录'):'—')+'</span><span>'+(o.svg?(o.metrics?num(o.metrics.base.iso)+' → '+num(o.metrics.lean.iso)+(o.partial?'<br>'+o.partial:''):'已收录'):'—')+'</span></button>').join('')+'</div>'
 ui.mountOptionList($('#matrix'),{attribute:'data-id',onChange:choose,verticalKeys:true})
}
function render(){
 const n=++serial
 document.body.dataset.ready=''
 switcher.select(mode);linkCancel?.abort()
 lodSession?.dispose();lodSession=null
 $('#detail').classList.toggle('lod',mode==='lod')
 $('#density').hidden=mode!=='lod'
 $('.evidence').hidden=mode==='lod'
 document.querySelectorAll('#list button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===active.id))
 if(mode==='audit'){
    $('#panes').replaceChildren()
    panes=[]
 }
 $('#detail').hidden=mode==='audit';$('#audit').hidden=mode!=='audit'
 $('main').scrollTop=0
 if(mode==='audit'){
   persist();matrix();return
 }
 const dialHost=$('.dialHost')
 dialHost.replaceChildren()
 dialHost.hidden=!!active.isoOnly
 if(!active.isoOnly)ui.mountProjectionSwitch(dialHost,{value:top?'top':'iso',onChange:value=>{top=value==='top';render()}})
 $('#name').textContent=active.title
 const supplement=mode==='lod'&&type==='svg'&&active.lod.assembly
 $('#desc').textContent=supplement?'C05 · 2 颗 CPU、24 条内存、6 组风扇、4 块 SSD。':active.desc
 $('#path').innerHTML=active.group+' <span>/</span> <span class="mono">'+active.id+'</span>'
 $('#open').hidden=!active.explode
 if(active.explode)segment('#open','装配状态',[['whole','合拢'],['apart','拆解']],explode?'apart':'whole',v=>{explode=v==='apart';render()})
 let specs
 if(mode==='pair'){
   segment('#type','资源版本',Object.entries(versionName),version,v=>{version=v;render()})
   specs=[['gl',active.view?version:null],['svg',active.svg?version:null]]
 }else{
   if(!active.view)type='svg'
   if(!active.svg)type='gl'
   segment('#type','对照对象',Object.entries(typeName),type,v=>{type=v;if(mode==='lod')lodType=v;render()})
   for(const b of document.querySelectorAll('#type button'))b.disabled=b.dataset.segment==='gl'?!active.view:!active.svg
   // Always anchor LOD comparison to the original, independent of the file-size tab.
   specs=mode==='lod'?[[type,'base']]:[[type,'base'],[type,'lean']]
 }
 persist()
 const host=$('#panes')
 for(const p of panes.slice(specs.length))p.node.remove()
 panes=specs.map(([k,v],i)=>{
   const old=panes[i]
   if(old?.k===k&&old.v===v&&v)return old
   const fresh=makeFrame(k,v,i)
   if(old)old.node.replaceWith(fresh.node);else host.append(fresh.node)
   return fresh
 })
 for(const p of panes){delete p.node.dataset.ready;delete p.node.dataset.error}
 $('#section-title').textContent=mode==='pair'?'图元来源':'独立文件对照'
 $('#proof').innerHTML=mode==='pair'?panes.map(p=>source(active,p.k,p.v)).join(''):budget(type)+'<div class="proof"><strong>本次保留</strong><p>'+(type==='gl'?'着色、几何、纹理、可拾取实例。对照两侧的绘制调用与三角面数。':'轴测与顶视几何、原有填色与标注。节点数按当前 DOM 统计，引用的实例不展开计数。')+'</p><p>下载完整页面　<a href="dist/'+type+'-base.html" download>原版 ↓</a>　<a href="dist/'+type+'-lean.html" download>瘦身版 ↓</a></p></div>'
 $('#notes').innerHTML='<span>'+(mode==='compare'?'左右相机联动 · 文件大小按完整页面计算':active.partial?'SVG 仅收录'+active.partial+'，两侧细节范围不同。':active.isoOnly?'此部件仅提供轴测投影。':'同一对象独立取景，切换投影或拆解可同时更新两侧。')+'</span><span>'+(active.view?'<a href="dist/gl-base.html" target="_blank">Explorer 3D ↗</a>　':'')+(active.svg?'<a href="dist/svg-base.html" target="_blank">Anatomy SVG ↗</a>':'')+'</span>'
 if(mode==='lod'){
   $('#notes').innerHTML='<span>前三档同步'+(type==='gl'?'旋转':'平移')+'与缩放，四档同步切换投影。'+(supplement?' 整板依据共享布局补绘，原生前面板见「图元对照」。':type==='svg'&&active.partial?' SVG 仅收录'+active.partial+'。':'')+'</span><span>同屏数量为建议值</span>'
   lodSession=mountLOD({host,entry:active,type,top,theme,density,segment,persist,ui})
 }
 Promise.all(panes.map((p,i)=>mount(p,i,n))).then(()=>{if(n===serial){linked();document.body.dataset.ready=active.id}})
}
$('#stats').innerHTML=ui.renderMetrics([['全部图元',entries.length],['双版本',entries.filter(o=>classes(o)==='both').length],['仅 3D',entries.filter(o=>classes(o)==='gl').length],['仅 SVG',entries.filter(o=>classes(o)==='svg').length]],{box:'metric'})
$('#ablation').innerHTML=budget('gl')+budget('svg')
const comparisons=data.comparison?.results||[]
$('#findings').innerHTML='<div class="proof"><div class="sourceLine"><strong>审查记录</strong><span class="small">'+comparisons.filter(r=>r.diff===0).length+' / '+comparisons.length+' 组画面像素一致</span></div>'+
 '<p>3D 按独立视口中的三角面与绘制调用统计，SVG 按轴测图元子树节点统计。父子项有重叠，不累加。</p>'+
 '<details><summary>重复对象与覆盖缺口</summary>'+data.duplicates.map(([title,id,note])=>'<p><b>'+title+'</b>　<code>'+id+'</code>　'+note+'</p>').join('')+data.gaps.map(t=>'<p>'+t+'</p>').join('')+'</details>'+
 '<details><summary>部件定位差异</summary>'+Object.entries(data.bindings).map(([id,text])=>'<p><code>'+id+'</code>　'+text+'</p>').join('')+'</details>'+
 '<details><summary>验证范围与逐项结果</summary><p>1440 × 900 · 原始页面与独立瘦身版，逐像素比较。图元成本基于 496 × 404 视口，默认合拢状态。</p>'+comparisons.map(r=>'<div class="statline"><code>'+r.test+'</code><span>'+r.diff+' 个差异像素</span></div>').join('')+'</details></div>'
colors();list();render()
$('#list [aria-pressed=true]')?.scrollIntoView({block:'nearest'})
