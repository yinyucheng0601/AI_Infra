(function(global){
'use strict';
const NS='http://www.w3.org/2000/svg',ms=n=>Number(n).toFixed(3)+' ms';
let nextClip=0;
function mount(root,data,options={}){
 const E=data.evidence,records=E.records,byId=new Map(records.map(r=>[r.id,r])),abort=new AbortController();
 const on=(e,n,f)=>e.addEventListener(n,f,{signal:abort.signal});
 const onTransient=(e,n,f)=>e.addEventListener(n,f);
 const linksByEvent=new Map(records.map(record=>[record.id,[]]));
 for(const link of E.links){
  linksByEvent.get(link.from).push(link);
  linksByEvent.get(link.to).push(link);
 }
 const maxTime=Math.max(data.run.request.end,...records.map(r=>r.end)),full=[0,maxTime];
 let mode='overview',stepIndex=0,range=[...full],selected=null,related=new Map(),showPanel=false,help=false,drag=null,canvasScaleY=1;
 const clipId='evidence-clip-'+ ++nextClip;
 let playbackTimer=null;
 const hash=new URLSearchParams(options.syncHash?location.hash.slice(1):'');
 const found=data.steps.findIndex(s=>s.id===(hash.get('step')||options.step));if(found>=0)stepIndex=found;
 if(hash.get('view')==='detail'){mode='detail';range=stepRange(data.steps[stepIndex]);}
 root.classList.add('ev');root.innerHTML=`<header><h1></h1><div class="scope"></div></header>
 <nav class="view-controls" aria-label="时间尺度"><button data-mode="overview">Overview</button><button data-mode="detail">Step Detail</button><select class="step-picker" aria-label="选择调用组"></select><span class="view-note"></span><div class="tools"><button data-inspect aria-label="当前证据">证据</button><button data-info aria-label="数据口径与帮助">ⓘ</button></div></nav>
 <div class="stage"><svg tabindex="0" role="group" aria-label="Serving Host Device Runner Execution 时间轴"></svg></div>
 <aside class="evidence-panel" hidden></aside><div class="bottom-controls"><div class="navigator" aria-label="完整采集时间导航"></div></div><nav class="toolbar" aria-label="Canvas zoom"><button data-zoom="out">−</button><button data-zoom="in">＋</button><button data-fit>Fit</button></nav><div class="tip" role="tooltip" hidden></div>`;
 const $=s=>root.querySelector(s),svg=$('.stage svg'),panel=$('.evidence-panel'),tip=$('.tip'),picker=$('.step-picker');
 let playButton;
 if(options.playback){
  root.classList.add('ev-playback');
  const playback=document.createElement('nav');
  playback.className='toolbar playback';
  playback.setAttribute('aria-label','按采集调用组播放');
  playback.innerHTML='<button data-play aria-pressed="false">播放</button>';
  $('.bottom-controls').before(playback);
  playButton=$('[data-play]');
  on(playButton,'click',togglePlayback);
  control(playButton,'按调用组顺序播放或暂停；步进间隔用于阅读');
 }
 $('h1').textContent=data.run.title;$('.scope').textContent=E.requests.length+' requests · '+data.steps.length+' calls · '+ms(maxTime);
 for(const s of data.steps){const opt=document.createElement('option');opt.value=s.id;opt.textContent=s.label;picker.append(opt);}
 const stepSelector=TraceSelector.mount(picker);
 const navigation=SequenceNavigation.mount($('.navigator'),{variant:'time',full,items:data.steps.map(s=>({label:s.label,start:s.absoluteStart,end:s.absoluteEnd})),onSelect:i=>jump(i),onFocus:i=>jump(i),onRange:next=>{pause();range=next;render();}});
 $('.navigator').querySelectorAll('button').forEach(b=>{b.removeAttribute('title');control(b,b.getAttribute('aria-label'));});
 const navWindow=$('.sequence-window');control(navWindow,'拖动平移时间窗；拖动两端缩放；方向键平移，＋ / − 缩放');
 function node(parent,tag,attrs={},value){const el=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))el.setAttribute(k,['y','y1','y2','height'].includes(k)&&typeof v==='number'?v*canvasScaleY:v);if(value!=null)el.textContent=value;parent.append(el);return el;}
 function text(parent,x,y,value,cls){return node(parent,'text',{x,y,class:cls||''},value);}
 function stepRange(s){const rs=s.rawEventIds.map(id=>byId.get(id)).filter(Boolean);const lo=Math.min(s.absoluteStart,...rs.map(r=>r.start)),hi=Math.max(s.absoluteEnd,...rs.map(r=>r.end)),pad=Math.max(.2,(hi-lo)*.04);return [Math.max(0,lo-pad),Math.min(maxTime,hi+pad)];}
 function sync(){options.onContextChange?.({step:data.steps[stepIndex].id,view:mode,range:[...range],selected});if(options.syncHash){const h=new URLSearchParams({view:mode,step:data.steps[stepIndex].id});history.replaceState(null,'','#'+h);}}
 function hideTip(){tip.hidden=true;}
 function showTip(value,e,el){tip.textContent=value;tip.hidden=false;const b=el?.getBoundingClientRect(),x=e?.clientX??b?.left??20,y=e?.clientY??b?.bottom??20;tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-12,x+14))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-tip.offsetHeight-12,y+14))+'px';}
 function control(el,value,listen=on){listen(el,'pointerenter',e=>showTip(typeof value==='function'?value():value,e,el));listen(el,'focus',()=>showTip(typeof value==='function'?value():value,null,el));listen(el,'pointerleave',hideTip);listen(el,'blur',hideTip);}
 function chooseEvent(r){
  pause();
  const matching=data.steps.findIndex(s=>s.rawEventIds.includes(r.id));
  if(matching>=0)stepIndex=matching;
  selected=r.id;related=new Map([[r.id,'selected']]);
  // Resolve exact and nesting chains first so a temporal candidate cannot mask them.
  for(const allowTemporal of [false,true]){
   const queue=[{id:r.id,depth:0,temporal:false}],seen=new Set([r.id]);
   for(let i=0;i<queue.length;i++){const q=queue[i];if(q.depth>=3)continue;
    for(const link of linksByEvent.get(q.id)){
     const next=link.from===q.id?link.to:link.from;
     const temporal=link.basis==='temporal-candidate';
     if(temporal&&(!allowTemporal||q.temporal))continue;
     const usesTemporal=q.temporal||temporal,key=usesTemporal?next+':temporal':next;
     if(seen.has(key))continue;
     seen.add(key);
     if(!related.has(next))related.set(next,usesTemporal?'temporal-candidate':link.basis);
     queue.push({id:next,depth:q.depth+1,temporal:usesTemporal});
    }
   }
  }
  showPanel=true;help=false;render();sync();
  // Consumers must resolve physical placement separately; no inferred lane/worker identity.
  root.dispatchEvent(new CustomEvent('trace-evidence-selection',{bubbles:true,detail:{eventId:r.id,objectRef:{scope:E.scope,id:r.id},start:r.start,end:r.end,observedWorkerId:r.track==='runtime'?r.args.worker_id??null:null,runId:r.args.run_id??null,dispatchId:r.args.dispatch_id??null,evidence:data.eventTracks?'synthetic':'observed-host-runtime',physicalMappingVerified:false,networkPath:null,moeCommunication:null,layerProgress:null}}));
 }
 function recordTip(r){return r.name+'\n'+ms(r.start)+' → '+ms(r.end)+' · '+ms(r.end-r.start)+'\nPID '+r.pid+' · TID '+r.tid+'\n'+Object.entries(r.args).filter(([k])=>['run_id','dispatch_id','worker_id','step_id','inv','batch_size','actual_batch','new_tokens'].includes(k)).map(([k,v])=>k+'='+v).join(' · ');}
 function mark(r,y,h,X,parent=svg,value,focusFill,segment,ink){
  if(r.end<range[0]||r.start>range[1])return;
  const state=related.get(r.id),fill=r.id===selected?(ink?'#f4ef57':'#e5df91'):state==='temporal-candidate'?'#c09257':state?'#d4ce87':focusFill||'#858585';
  const x=X(Math.max(r.start,range[0])),w=Math.max(.7,X(Math.min(r.end,range[1]))-x);
  const task=!segment&&['scheduler','executor','orchestration','runtime','bind','runner'].includes(r.track);
  if(task){const thin=1.4*740/Math.max(1,$('.stage').clientHeight,options.minCanvasHeight||0);y+=(h-thin)/2;h=thin;}
  const group=node(parent,'g',{'data-event':r.id,tabindex:0,role:'button','aria-label':r.name+' '+ms(r.end-r.start)});
  node(group,'rect',{x,y:y-3,width:Math.max(3,w),height:h+6,fill:'transparent'});
  node(group,'rect',{x,y,width:segment?Math.max(.7,w-2):w,height:h,rx:0,fill,opacity:selected&&!state&&!ink?'.4':'1','pointer-events':'none'});
  if(segment&&w>=42){
   const availableWidth=w-14,barHeight=h*canvasScaleY;
   const label=text(group,x+6,0,segment,'path-segment-label');
   label.setAttribute('pointer-events','none');
   if(ink)label.style.fill=state?'#111':ink;
   let count=segment.length;
   while(count && label.getComputedTextLength()>availableWidth){
    label.textContent=segment.slice(0,--count)+'…';
   }
   const bounds=label.getBBox();
   if(!count || bounds.height>barHeight-2)label.remove();
   else label.setAttribute('y',y*canvasScaleY+(barHeight-bounds.height)/2-bounds.y);
  }
  control(group,()=>value||recordTip(r),onTransient);
  onTransient(group,'click',e=>{e.stopPropagation();chooseEvent(r);});
  onTransient(group,'keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();chooseEvent(r);}});
 }
 function diagnostic(s){
  const a=s.lanes,latest=a.reduce((p,c)=>p.rrStart>c.rrStart?p:c),last=a.reduce((p,c)=>p.rrEnd>c.rrEnd?p:c);
  return {entry:Math.max(...a.map(l=>l.rrStart))-Math.min(...a.map(l=>l.rrStart)),completion:Math.max(...a.map(l=>l.rrEnd))-Math.min(...a.map(l=>l.rrEnd)),latest:last.dev===latest.dev,tail:Math.max(0,last.rrEnd-Math.max(...a.filter(l=>l!==last).map(l=>l.rrEnd))),last,latestEntry:latest};
 }
 function renderPanel(){
  panel.hidden=!showPanel;if(!showPanel)return;panel.replaceChildren();delete panel.dataset.eventId;
  const close=document.createElement('button');close.className='panel-close';close.textContent='×';close.setAttribute('aria-label','关闭证据');onTransient(close,'click',()=>{showPanel=false;panel.hidden=true;hideTip();$('[data-inspect]').focus();});control(close,'关闭证据并保留视角与选择',onTransient);panel.append(close);
  const h=document.createElement('h2');panel.append(h);
  const para=value=>{const p=document.createElement('p');p.textContent=value;panel.append(p);};
  if(data.eventTracks){
   const r=byId.get(selected);
   h.textContent=r?r.name:data.run.title;
   para(data.run.sourceNote);
   if(r){panel.dataset.eventId=r.id;para(recordTip(r));const pre=document.createElement('pre');pre.textContent=JSON.stringify(r.args,null,2);panel.append(pre);}
   return;
  }
  if(help){h.textContent='Trace 证据与操作';
   for(const s of ['Overview 显示完整采集，Step Detail 单独放大一组调用；两者均保持真实线性时间。滚轮缩放、拖动画布平移，底部 Overview 可定位时间。','Serving：Request Lifecycle 使用请求 ID 配对的起始与流式结束；Actual Batch Size 使用实际采集字段；Token Output 为服务端 new_tokens，不是客户端送达时间。','Host：Scheduler 属于 API 进程；Executor / WorkerProcess 属于共享服务 Worker 进程；Per-worker Runtime 使用 node.* 的 worker_id。chip child PID 序号不等于 worker_id。','Device Runner Execution：Host 侧 chip.run.runner_run 调用窗，不能据此计算芯片有效利用率或算子执行时长。','选中为浅黄填充。字段匹配 / 同线程嵌套为浅黄关联，跨层时间候选为棕橙色。Entry / Completion Skew 为时间差异，不自动判定异常。','Critical-path Impact 尚无因果证据；只展示观测尾差与末端 lane，不能把相关性解释为收益估算。','Deployment × Lingqu 接口只发送观测到的 Runtime worker_id；没有物理映射时不高亮硬件。网络路径、MoE 通信、模型 Layer 进度不由这份 Trace 驱动。'])para(s);
   const a=document.createElement('a');a.href=data.run.provenanceFile;a.textContent='数据来源与指纹';panel.append(a);control(a,'查看采集指纹和关联依据',onTransient);return;
  }
  const r=byId.get(selected),s=data.steps[stepIndex],d=diagnostic(s);
  h.textContent=r?r.name:s.label;
  if(r){panel.dataset.eventId=r.id;para(recordTip(r));const pre=document.createElement('pre');pre.textContent=JSON.stringify(r.args,null,2);panel.append(pre);
   const source=document.createElement('a');source.href=data.run.provenanceFile;
   source.textContent='采集指纹 · 原始事件 '+r.id;panel.append(source);control(source,'核对采集文件指纹和关联依据',onTransient);
   const edges=linksByEvent.get(r.id);
   para('直接关联 '+edges.length+' 条 · 可选高亮含最多 3 跳关系，最多经过一次时间候选');
   for(const l of edges.slice(0,12)){const other=byId.get(l.from===r.id?l.to:l.from);para((other?.name||'')+' · '+l.basis+' · '+l.fields.join(' + '));}
  }
  const dh=document.createElement('h2');dh.textContent=s.label+' · 时间差异';panel.append(dh);
  const dl=document.createElement('dl');for(const [k,v]of [['Entry Skew',ms(d.entry)],['Completion Skew',ms(d.completion)],['末端尾差',ms(d.tail)],['末端 lane',String(d.last.dev)],['最晚进入 lane',String(d.latestEntry.dev)]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dd.className='skew';dl.append(dt,dd);}panel.append(dl);
  para('Critical-path Impact：未确认。末端尾差 = 最晚 runner 结束 − 次晚 runner 结束；该差值不是优化后的收益。');
 }
 function render(){
  hideTip();svg.replaceChildren();const width=$('.stage').clientWidth,height=Math.max($('.stage').clientHeight,options.minCanvasHeight||0);svg.style.height=height+'px';
  const W=width,H=740,pathHeight=65;canvasScaleY=Math.max(1,height-pathHeight)/H;svg.setAttribute('viewBox','0 0 '+W+' '+height);svg.setAttribute('preserveAspectRatio','xMinYMin meet');
  const left=W<800?142:172,right=W-18,X=t=>left+(t-range[0])/(range[1]-range[0])*(right-left);
  const defs=node(svg,'defs'),clip=node(defs,'clipPath',{id:clipId});node(clip,'rect',{x:left,y:0,width:right-left,height:H});
  const s=data.steps[stepIndex];
  if(data.eventTracks){
   svg.setAttribute('aria-label',data.run.title);
   const plot=node(svg,'g',{'clip-path':'url(#'+clipId+')'});
   data.eventTracks.forEach(({id,label,color,ink},i)=>{
    const y=45+i*76;
    const barHeight=Math.max(34,18/canvasScaleY);
    text(svg,18,y+24,label,'layer');
    node(plot,'line',{x1:left,x2:right,y1:y+barHeight,y2:y+barHeight,stroke:'#555',opacity:.4});
    for(const r of records.filter(event=>event.track===id))mark(r,y,barHeight,X,plot,recordTip(r),color,r.name,ink);
   });
   for(let i=0;i<=5;i++){const t=range[0]+i*(range[1]-range[0])/5;
    const tick=text(svg,X(t),690,t.toFixed(2)+' ms','sublabel');if(i===5)tick.setAttribute('text-anchor','end');
   }
  }else{
  const pathTrack=node(svg,'g',{'data-track':'critical-path'});
  const pathPlot=node(pathTrack,'g',{'clip-path':'url(#'+clipId+')'});
  const steps=mode==='detail'?[data.steps[stepIndex]]:data.steps;
  const focusColor='#e5a352',focusEvents=new Set(),pairs=[];
  for(const step of steps){
   const events=step.rawEventIds.map(id=>byId.get(id));
   const runner=events.filter(event=>event?.track==='runner')
    .reduce((latest,event)=>!latest||event.start>=latest.start?event:latest,null);
   if(!runner)continue;
   const bind=events.filter(event=>event?.track==='bind'&&event.pid===runner.pid&&event.end<=runner.start)
    .reduce((latest,event)=>!latest||event.end>latest.end?event:latest,null);
   if(bind){
    focusEvents.add(bind.id);
    pairs.push({bind,runner});
    mark(bind,24/canvasScaleY,21/canvasScaleY,X,pathPlot,step.label+' · 同 lane 的 Host bind\n'+recordTip(bind),'#555','bind');
   }
   focusEvents.add(runner.id);
   mark(runner,24/canvasScaleY,21/canvasScaleY,X,pathPlot,step.label+' · 最晚进入 runner_run 的 lane\n'+recordTip(runner),'#555','runner_run');
  }
  const lanes=node(svg,'g',{transform:'translate(0 '+pathHeight+')'});
  const plot=node(lanes,'g',{'clip-path':'url(#'+clipId+')'});
  const label=(name,y,fullName=name)=>{const el=text(lanes,46,y+7,name,'sublabel');el.setAttribute('tabindex','0');el.setAttribute('role','img');el.setAttribute('aria-label',fullName);el.classList.add('lane-label');control(el,fullName,onTransient);return el;};
  const row=(name,y,fullName=name)=>{label(name,y,fullName);node(plot,'line',{x1:left,x2:right,y1:y+11,y2:y+11,stroke:'#222'});};
  const pathIcon=node(pathTrack,'g',{transform:'translate(20 5)'});
  node(pathIcon,'circle',{cx:10,cy:10,r:10,fill:'#282828'});
  const icon=node(pathIcon,'g',{transform:'translate(4 4)',fill:'none',stroke:'#aaa','stroke-width':1.15});
  node(icon,'path',{d:'M2 2v4a4 4 0 0 0 4 4h4M2 2h8'});
  for(const [x,y] of [[2,2],[10,2],[10,10]])node(icon,'circle',{cx:x,cy:y,r:1.4,fill:'#282828'});
  const pathLabel=text(pathTrack,46,19/canvasScaleY,'关键路径','path-heading');
  const axisOrigin=mode==='detail'?data.steps[stepIndex].absoluteStart:0;
  for(const t of [range[0],(range[0]+range[1])/2])text(pathTrack,X(t),61/canvasScaleY,ms(t-axisOrigin),'path-tick');
  const candidateLabel=node(pathLabel,'tspan',{dx:9,class:'path-status'},'候选');
  candidateLabel.setAttribute('aria-hidden','true');
  const pathHint='关键路径关注线索 · 每组最晚进入 runner_run 的 lane，从同 lane 的 bind 连到 runner_run 调用窗。虚线表示两段间隔。';
  pathLabel.classList.add('lane-label');
  pathLabel.setAttribute('tabindex','0');
  pathLabel.setAttribute('aria-label',pathHint);
  control(pathLabel,pathHint,onTransient);
  function layerHeading(name,y,iconPath){
   const heading=node(lanes,'g',{'data-lane-heading':name});
   const badge=node(heading,'g',{transform:'translate(20 '+(y*canvasScaleY-12)+')','aria-hidden':'true'});
   node(badge,'circle',{cx:9,cy:9,r:9,fill:'#282828',class:'lane-heading-badge'});
   node(badge,'path',{d:iconPath,fill:'none',stroke:'#aaa','stroke-width':1, 'stroke-linecap':'round','stroke-linejoin':'round',class:'lane-heading-icon'});
   text(heading,46,y+1,name,'layer');
  }
  layerHeading('Serving',20,'M4 5h10v3H4zM4 10h10v3H4zM6 6.5h1m-1 5h1');
  row('Requests',34,'Request Lifecycle · '+E.requests.length+' requests · start / queued / stream finished');
  E.requests.forEach((q,i)=>{
   const r=byId.get(q.eventIds.find(id=>byId.get(id).name==='http.stream_completion')||q.eventIds[0]);
   mark({...r,start:q.start,end:q.end??maxTime},35+i*2.1,1.4,X,plot,q.id+'\nstart '+ms(q.start)+'\nqueued '+(q.queued==null?'unknown':ms(q.queued))+'\nfinished '+(q.end==null?'not observed':ms(q.end)));
  });
  E.requests.forEach((q,i)=>{if(q.queued!=null&&q.queued>=range[0]&&q.queued<=range[1])node(plot,'rect',{x:X(q.queued),y:34+i*2.1,width:1,height:3,fill:'#bbb','pointer-events':'none'});});
  row('Batch Size',82,'Actual Batch Size · 实际采集的 Prefill / Decode batch');let lastBatchLabel=-Infinity;const peak=Math.max(1,...E.batchSamples.map(b=>b.value||0));
  for(const b of E.batchSamples){const r=byId.get(b.eventId);mark(r,96-b.value/peak*14,Math.max(2,b.value/peak*14),X,plot,b.kind+' · actual batch '+b.value+'\n'+recordTip(r));if(r.start>=range[0]&&r.start<=range[1]&&X(r.start)-lastBatchLabel>35){text(plot,X(r.start)+3,79,String(b.value));lastBatchLabel=X(r.start);}}
  row('Token Output',110,'Token Output · '+E.tokenSamples.reduce((n,t)=>n+(t.value||0),0)+' new_tokens · 服务端输出处理');
  for(const t of E.tokenSamples){const r=byId.get(t.eventId);mark(r,117-Math.min(12,t.value??0),Math.max(2,Math.min(12,t.value??0)),X,plot,'Server output · '+t.value+' new_tokens\n'+recordTip(r));}
  layerHeading('Host',146,'M4 5h10v6H4zM7 14h4m-2-3v3');
  for(const [track,y,name]of [['scheduler',161,'Scheduler'],['executor',183,'Executor']]){
   row(name,y,track==='scheduler'?'Global Scheduler · API process · scheduler.*':'Executor · shared serving worker process · PyptoExecutor.*');for(const r of records.filter(r=>r.track===track&&(track!=='executor'||r.name.startsWith('PyptoExecutor.'))))mark(r,y,8,X,plot);
  }
  for(const [phase,y,name]of [['prepare',205,'Prepare'],['dispatch',219,'Dispatch'],['reclaim',233,'Reclaim']]){
   row(name,y,'WorkerProcess · '+phase+' · shared serving worker process');for(const r of records.filter(r=>r.track==='orchestration'&&(phase==='dispatch'?/dispatch_decode|batch_prefill|batch_decode/.test(r.name):r.name.includes(phase+'_decode'))))mark(r,y,6,X,plot);
  }
  label('Runtime',246,'Per-worker Runtime · node.submit / node.dispatch / node.frame_submit / node.complete · worker_id 0–15');
  for(let dev=0;dev<16;dev++){const y=259+dev*8;text(lanes,left-26,y+6,String(dev),'row-number');for(const r of records.filter(r=>r.track==='runtime'&&r.args.worker_id===dev))mark(r,y+(['node.submit','node.dispatch','node.frame_submit','node.complete'].indexOf(r.name))*1.4,1.2,X,plot);}
  label('Bind',392,'Host bind · chip.run.bind · chip child PID ordinal，非物理设备编号');
  const pids=[...new Set(records.filter(r=>r.track==='bind').map(r=>r.pid))].sort((a,b)=>a-b);
  pids.forEach((pid,i)=>{const y=408+i*7;text(lanes,left-26,y+5,String(i),'row-number');for(const r of records.filter(r=>r.track==='bind'&&r.pid===pid))mark(r,y,4,X,plot,undefined,focusEvents.has(r.id)?focusColor:undefined);});
  layerHeading('Device',546,'M5 5h8v8H5zM8 8h2v2H8zM7 3v2m4-2v2m-4 8v2m4-2v2M3 7h2m-2 4h2m8-4h2m-2 4h2');label('Runner',556,'Device Runner Execution · chip.run.runner_run · Host-side 调用窗，非芯片算子有效计算时间');
  pids.forEach((pid,i)=>{const y=574+i*8;text(lanes,left-26,y+6,String(i),'row-number');for(const r of records.filter(r=>r.track==='runner'&&r.pid===pid))mark(r,y,5,X,plot,undefined,focusEvents.has(r.id)?focusColor:undefined);});
  for(const {bind,runner} of pairs){
   const lane=pids.indexOf(runner.pid);
   if(lane<0||bind.end===runner.start||runner.start<range[0]||bind.end>range[1])continue;
   node(plot,'line',{x1:X(bind.end),x2:X(runner.start),y1:410+lane*7,y2:576.5+lane*8,stroke:focusColor,'stroke-dasharray':'3 4',opacity:.7,'pointer-events':'none'});
  }
  const d=diagnostic(s);
  text(lanes,left,732,s.id+' · Entry Skew '+ms(d.entry)+'   Completion Skew '+ms(d.completion),'sublabel').setAttribute('style','fill:#e5a352');
  const span=range[1]-range[0],unit=Math.pow(10,Math.floor(Math.log10(span/6))),tick=Math.max(.001,Math.ceil(span/6/unit)*unit);
  for(let t=Math.ceil(range[0]/tick)*tick;t<=range[1];t+=tick){const x=X(t);node(svg,'line',{x1:x,x2:x,y1:697,y2:702,stroke:'#777'});text(lanes,x,713,mode==='detail'?(t-s.absoluteStart).toFixed(2)+' ms':t>=1000?(t/1000).toFixed(2)+' s':t.toFixed(tick<1?2:0)+' ms');}
  }
  const visibleSpan=range[1]-range[0];
  navigation.update({index:stepIndex,range});
  root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  picker.value=s.id;stepSelector.sync();$('.view-note').textContent=(mode==='overview'?'完整采集':'相对调用起点')+' · '+ms(visibleSpan);
  renderPanel();
 }
 function view(next){mode=next;range=mode==='overview'?[...full]:stepRange(data.steps[stepIndex]);sync();render();}
 function jump(index,{fromPlayback=false}={}){
  if(!fromPlayback)pause();
  stepIndex=index;selected=null;related.clear();view('detail');
 }
 function pause(){
  if(playbackTimer!==null)clearInterval(playbackTimer);
  playbackTimer=null;
  if(playButton){playButton.textContent='播放';playButton.setAttribute('aria-pressed','false');}
 }
 function togglePlayback(){
  if(playbackTimer!==null){pause();return;}
  const last=data.steps.length-1;
  jump(stepIndex===last?0:stepIndex);
  playButton.textContent='暂停';playButton.setAttribute('aria-pressed','true');
  playbackTimer=setInterval(()=>{
   jump(stepIndex+1,{fromPlayback:true});
   if(stepIndex===last)pause();
  },1200);
 }
 root.querySelectorAll('[data-mode]').forEach(b=>{on(b,'click',()=>{pause();view(b.dataset.mode);});control(b,b.dataset.mode==='overview'?'查看完整采集的真实时间比例':'放大当前调用组，保留真实线性时间');});
 on(picker,'change',()=>jump(data.steps.findIndex(s=>s.id===picker.value)));
 function bounded(a,b){const w=Math.min(maxTime,Math.max(.1,b-a)),start=Math.max(0,Math.min(maxTime-w,a));return[start,start+w];}
 function zoom(f,anchor=.5){pause();const w=range[1]-range[0],at=range[0]+w*anchor;range=bounded(at-w*f*anchor,at+w*f*(1-anchor));render();}
 root.querySelectorAll('[data-zoom]').forEach(b=>{on(b,'click',()=>zoom(b.dataset.zoom==='in'?.65:1.5));control(b,b.dataset.zoom==='in'?'放大当前时间窗':'缩小当前时间窗');});
 on($('[data-fit]'),'click',()=>{pause();view(mode);});control($('[data-fit]'),'恢复当前 Overview 或 Step Detail 的完整时间窗');
 on($('[data-info]'),'click',()=>{help=!help;showPanel=help;renderPanel();});control($('[data-info]'),'查看数据来源、关系口径与操作方法');
 on($('[data-inspect]'),'click',()=>{help=false;showPanel=!showPanel;renderPanel();});control($('[data-inspect]'),'查看选中事件、关联字段与时间偏差');
 on(svg,'wheel',e=>{e.preventDefault();const b=svg.getBoundingClientRect(),left=b.width<800?142:172;zoom(Math.exp(Math.max(-100,Math.min(100,e.deltaY))*.004),Math.max(0,Math.min(1,(e.clientX-b.left-left)/(b.width-left-18))));});
 on(svg,'pointerdown',e=>{if(e.target.closest('[data-event]'))return;pause();drag={x:e.clientX,range:[...range]};svg.setPointerCapture(e.pointerId);});
 on(svg,'pointermove',e=>{if(!drag)return;const delta=(e.clientX-drag.x)/Math.max(100,svg.clientWidth-(svg.clientWidth<800?142:172)-18)*(drag.range[1]-drag.range[0]);range=bounded(drag.range[0]-delta,drag.range[1]-delta);render();});
 on(svg,'pointerup',()=>drag=null);on(svg,'pointercancel',()=>drag=null);
 on(root,'keydown',e=>{if(e.key==='Escape'){pause();selected=null;related.clear();showPanel=false;help=false;render();}if(['ArrowLeft','ArrowRight'].includes(e.key)&&e.target.tagName!=='SELECT'&&!e.target.closest('.trace-selector,.navigator')){e.preventDefault();jump(Math.max(0,Math.min(data.steps.length-1,stepIndex+(e.key==='ArrowRight'?1:-1))));}});
 const observer=new ResizeObserver(render);observer.observe(root);sync();render();
 return{getState:()=>({step:data.steps[stepIndex].id,view:mode,range:[...range],selected,related:[...related],playing:playbackTimer!==null}),selectEvent:id=>{const r=byId.get(id);if(!r)throw Error('Unknown event');chooseEvent(r);},setRange:next=>{if(!Array.isArray(next)||next.length!==2||!next.every(Number.isFinite)||next[0]>=next[1])throw Error('Invalid range');pause();range=bounded(...next);render();},setStep:id=>{const i=data.steps.findIndex(s=>s.id===id);if(i<0)throw Error('Unknown step');jump(i);},destroy:()=>{pause();observer.disconnect();stepSelector.destroy();navigation.destroy();abort.abort();root.replaceChildren();root.classList.remove('ev','ev-playback');}};
}
global.TraceEvidenceView={mount};
})(window);
