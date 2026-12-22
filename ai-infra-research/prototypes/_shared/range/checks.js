// Each record describes the same configuration and selection as the host inspector.
let previousModel,coverage
function verifyCoverage(m){
 if(previousModel===m)return coverage
 let missing=0,duplicate=0,outside=0,wrongCore=0
 const intervals=Array.from({length:m.num},()=>[])
 for(const task of m.tasks){
   const r=m.ranges[task.core]
   if(!r||task.index<r.start||task.index>=r.end)wrongCore++
   for(let j=task.o;j<task.o+(task.cols||1);j++){
     if(!intervals[j]||task.start<0||task.count<=0||task.start+task.count>m.size){outside++;continue}
     intervals[j].push([task.start,task.start+task.count])
   }
 }
 for(const list of intervals){
   let end=0
   for(const [a,b] of list.sort((u,v)=>u[0]-v[0])){
     missing+=Math.max(0,a-end);duplicate+=Math.max(0,Math.min(b,end)-a);end=Math.max(end,b)
   }
   missing+=m.size-end
 }
 previousModel=m
 return coverage={missing,duplicate,outside,wrongCore}
}
function currentChecks(){
 const rows=[]
 const add=(title,detail,status='静态推导',action=null)=>rows.push({title,detail,status,action})
 if(id===0){
   add('搬运请求',audit.findings.length+' 个参数范围候选 · '+model.stages.length+' 个阶段',audit.findings.length?'待核对':'未命中')
   add('UB 队列','固定申请 240 KiB · 2 × 120 KiB','源码','allocation')
 }else if(id===1){
   const g=group(),tail=g.validLanes<8
   add('列覆盖','请求 8 列 · 参与计算 '+g.validLanes+' 列 · 写回 '+g.validLanes+' 列',tail?'尾组':'完整组','group')
   if(tail)add('d = 39 额外请求','偏移 '+M.offset(state.a,state.b,state.c,39)+' el · 未参与归约','待核对','tail')
   add('UB 申请参数','6 项合计 8,400 B · yQueue 长度需核对','源码','allocation')
 }else{
   const {missing,duplicate,outside,wrongCore}=verifyCoverage(model)
   const matrix=model.path==='Matrix deinterleave',row=model.path==='Row burst',task=selected.task
   const idle=state.kind==='core'&&state.core!==task.core
   const n=model.num*model.size,bytes=model.inner*model.bytes,aligned=Math.ceil(bytes/32)*32
   add('输出覆盖',n.toLocaleString('en-US')+' 项 · 遗漏 '+missing+' · 重复 '+duplicate+' · 越界区间 '+outside,missing||duplicate||outside?'有差异':'静态通过')
   add('任务分配',model.tasks.length+' Task · '+model.ranges.filter(r=>r.start===r.end).length+' 个空闲核 · 归属异常 '+wrongCore,wrongCore?'有差异':'静态通过')
   if(idle)add('Core '+state.core,'没有分配任务，跳过该核的 UB 核查','空闲')
   else{
     if(row)add('行对齐',bytes+' B → '+aligned+' B · 补位 '+(aligned-bytes)/model.bytes+' 项','静态推导','end')
     if(!row&&!matrix){
       const last=model.tasks.filter(t=>t.o===state.o&&t.row===task.row).at(-1)
       add('行尾分块','最后一块 '+last.count+' 项 · '+last.count*model.bytes+' B','静态推导','end')
     }
     const stride=row?model.rowsPerTask*aligned:32768
     const planned=matrix?188*1024:3*stride,requested=(matrix?188:128)*1024
     add('UB 申请',matrix?'90 + 90 + 8 KiB · 合计 188 KiB':'固定 128 KiB · 三槽合计 '+planned.toLocaleString('en-US')+' B',planned>requested?'超出申请':'查看依据','allocation')
     if(!matrix)add('Task '+task.index+' · Core '+task.core,'B'+((task.index-model.ranges[task.core].start)%3)+' · 当前任务 '+(row?task.rows*aligned:task.count*model.bytes).toLocaleString('en-US')+' B','静态推导')
   }
   if(id===3)add('CPU 参考',model.id==='case3'?'原样本 17,391 项 · 独立参考记录':'变体未运行 CPU 对照',model.id==='case3'?'历史通过':'未测')
 }
 return rows
}
const inspectorEl=document.getElementById('inspector')
const list=document.createElement('section')
list.id='liveChecks'
inspectorEl.querySelector('.panel-head').after(list)
function refreshChecks(){
 const scope=id===1?'Y['+state.c+', '+state.d+'] · a='+state.a+' · b='+state.b:model.shape.join(' × ')+' · '+(id===0?'Expand':model.path)
 const sync=id===2&&state.inspectorMode==='sync'
 const rows=currentChecks()
 const count=document.getElementById('auditCount')
 if(count&&id>=2){count.hidden=true;count.textContent=''}
 if(id===3)document.getElementById('auditToggle').hidden=false
 if(inspectorEl.hidden)return
 const old=document.getElementById('auditResults')
 if(id===0&&old?.querySelector('h3'))old.querySelector('h3').textContent='广播映射与请求定位'
 if(id===2&&old){
   old.hidden=!sync
   const h=old.querySelector('h3')
   if(h)h.textContent='同步候选 · 跨配置源码扫描'
 }
 list.innerHTML=(id===2?'<nav><button data-check="current" aria-pressed="'+!sync+'">当前配置</button><button data-check="sync" aria-pressed="'+sync+'">同步扫描</button></nav>':'')+
 (sync?'':'<h3>'+scope+'</h3>'+rows.map(r=>'<button '+(r.action?'data-check="'+r.action+'"':'disabled')+'><span>'+r.title+'</span><em>'+r.status+(r.action?' ›':'')+'</em><small>'+r.detail+'</small></button>').join('')+'<p>设备访问与运行结果未验证</p>')
}
function showAudit(){
 state.kind='audit';state.inspectorMode='object';state.syncOpen=false;state.syncStep=null;state.syncFinding=null
 if(inspectorEl.hidden)toggle('inspector','evidenceToggle')
 render();inspectorEl.scrollTop=0
}
list.onclick=e=>{
 const act=e.target.closest('[data-check]')?.dataset.check
 if(!act)return
 if(act==='sync'){state.inspectorMode='sync';state.kind='sync';state.syncOpen=true;render();fit();return}
 if(act==='current'){showAudit();fit();return}
 if(act==='allocation'){
   if(!open||state.syncOpen){open=true;state.syncOpen=false;render();fit()}
   document.querySelector('#coreMount .whyUB')?.click()
 }else if(act==='end')goTo((selected.outer+1)*model.inner-1)
 else if(id===1){state.kind=act;render()}
}
if(id===1){
 const tailButton=document.getElementById('tailDemo')
 tailButton.dataset.tip='自动核查当前列组'
 tailButton.setAttribute('aria-label',tailButton.dataset.tip)
 tailButton.onclick=()=>inspect('output')
 const oldInspector=inspector
 inspector=function(...args){oldInspector(...args);refreshChecks()}
}else{
 const oldInspector=renderInspector,oldContext=context
 renderInspector=function(...args){oldInspector(...args);refreshChecks()}
 context=function(...args){const data=oldContext(...args);data.rangeChecks=currentChecks();return data}
 if(id===2){
   sourceTargets.splice(0,sourceTargets.length,...buildSyncTargets())
   document.getElementById('auditToggle').onclick=showAudit
 }
}


// Only adapt a fitted camera. A manually positioned viewport remains user controlled.
let fitted=null
const fitHost=fit
function fitWithChecks(){
 fitHost()
 if(!inspectorEl.hidden&&innerWidth>=970){
   const room=innerWidth-inspectorEl.offsetWidth-40
   const w=id===1?1840:bounds.w
   const scale=Math.min(view.scale,(room-28)/w)
   const h=id===1?1060:bounds.h
   view.y+=(view.scale-scale)*h/2
   view.x=(room-w*scale)/2
   view.fitScale=view.scale=scale
   transform()
 }
 fitted=[view.x,view.y,view.scale]
}
fit=fitWithChecks
const atFit=()=>!fitted||[view.x,view.y,view.scale].every((v,i)=>Math.abs(v-fitted[i])<.01)
new MutationObserver(()=>{if(atFit())fitWithChecks()}).observe(inspectorEl,{attributes:true,attributeFilter:['hidden']})
if(id===1){
 const investigation=M.investigation
 M.investigation=(...args)=>investigation(...args)+'\n\n当前核查\n'+currentChecks().map(c=>c.title+' · '+c.detail+' · '+c.status).join('\n')
}
