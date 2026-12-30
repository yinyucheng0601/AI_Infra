const $=selector=>document.querySelector(selector),all=selector=>[...document.querySelectorAll(selector)];
const transportHost=$('#transport');
transportHost.innerHTML=atlasTransport.render('拆解动画');
transportHost.querySelector('[data-ts-progress]').id='timeline';
transportHost.querySelector('[data-ts-play]').id='play';
transportHost.querySelector('[data-ts-reset]').id='reset';
let rate=1;
const svg=$('#world'),annotation=$('#annotations'),separate=$('#separate'),
  timeline=$('#timeline'),play=$('#play'),buttons=all('[data-step]'),tip=$('#ui-tooltip');
const stage=$('main');
// Fit keyframes to the clear area, but project and hit-test across the whole window.
const camera={x:0,y:0,zoom:1};
let baseView;
function setView(view){
  baseView=view;
  const units=view[2]/svg.clientWidth;
  const x=-camera.x/camera.zoom,y=-camera.y/camera.zoom-stage.offsetTop;
  const w=svg.clientWidth/camera.zoom,h=svg.clientHeight/camera.zoom;
  svg.setAttribute('viewBox',[view[0]+x*units,view[1]+y*units,w*units,h*units].join(' '));
  annotation.setAttribute('viewBox',[x,y,w,h].join(' '));
}
function resetCamera(){
  Object.assign(camera,{x:0,y:0,zoom:1});
  if(baseView)setView(baseView);
}
function zoomAt(x,y,factor){
  const zoom=Math.max(.2,Math.min(10,camera.zoom*factor));
  camera.x=x-(x-camera.x)*zoom/camera.zoom;
  camera.y=y-(y-camera.y)*zoom/camera.zoom;
  camera.zoom=zoom;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let network=scene.network,topView=false,projectionControl;
function updateProjectionLabel(){
  const label=active===1?(lingqu||back?'Back':'Front'):'Top';
  if(projectionControl&&projectionControl.flatLabel!==label){
    projectionControl.update(topView?'top':'iso',label);
  }
}
let stops=scene.stops,duration=stops.at(-1);
let lingqu=false;
const routeTools=$('#route-tools'),assemble=$('#assemble');
let detail,overview,drawer,shell,neighbors,groups,layers,bases,pkg,branch,dieMap,coreMap,units,packageParts,seats,moves;
function bindHardware(){
  detail=$('#detail-rack');overview=$('#overview-rack');drawer=$('#drawer');shell=$('.rack-shell');
  neighbors=all('.neighbor');groups=all('#node-root [data-group]');layers=all('[data-layer],[data-ride]');
  bases=all('[data-base]');pkg=$('#package');branch=$('#interconnect');dieMap=$('#die-map');
  coreMap=$('#core-map');units=all('[data-unit]');packageParts=$('#package-parts');seats=$('#unit-seats');
  if(topView)for(const [items,rows,y] of [[groups,scene.groups,940],[layers,scene.layers,755]]){
    items.forEach((el,i)=>{
      if(el.hasAttribute('data-ride')||el.querySelector(':scope > .plan-caption'))return;
      el.insertAdjacentHTML('beforeend',`<text class="plan-caption" y="${y}">${rows[el.dataset.layer??i][0]}</text>`);
    });
  }
  moves=units.map(el=>el.dataset.offset.split(',').map(Number));
}
bindHardware();
let folded=0,foldTarget=0;
const rear=$('#rear'),bladeToggle=$('#blade-toggle');
const bladeOpenTime=11;
let bladeTarget=null;
let back=false;
let time=0,last=0,playing=!reduced.matches,active=-1,apart=0,goal=0,frame=0;
const clamp=x=>Math.max(0,Math.min(1,x));
function ramp(t,a,b){const x=clamp((t-a)/(b-a));return x*x*x*(10+x*(-15+6*x))}
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const plus=(p,v,s=1)=>p.map((x,i)=>x+v[i]*s);
const project=([x,y,z])=>plus(plus(plus([0,0],scene.vx,x),scene.vy,y),scene.vz,z);
const defaultSite=scene.silicon.sites.find(([name])=>name==='29');
let dieSite,chosen,offset,coreOrigin;
function selectCore(name){
  const site=scene.silicon.sites.find(row=>row[0]===name)||defaultSite;
  chosen=site[0];
  dieSite?.classList.remove('selected-site');
  dieSite?.removeAttribute('transform');
  dieSite=$(`[data-core-site="${chosen}"]`);
  dieSite.classList.add('selected-site');
  const delta=project([site[1]-defaultSite[1],site[2]-defaultSite[2],0]);
  $('#core-position').setAttribute('transform',`translate(${delta})`);
  offset=plus([0,0],delta,scene.silicon.dieScale);
  coreOrigin=plus(scene.coreOrigin,offset);
}
function fit([x,y,w,h],margin=0){
  const W=svg.clientWidth,H=stage.clientHeight;
  const width=Math.max(w*W/Math.max(1,W-2*margin),h*W/H),height=width*H/W;
  return [x+(w-width)/2,y+(h-height)/2,width,height];
}
function show(el,value){
  el.style.display=value<=0?'none':'';
  el.style.opacity=value;
  el.style.pointerEvents=value<.65?'none':'';
}
const rackLabels=[
  ['电源模块 × 18','3 × 6 PSU',[-221,652,2047],0,0],
  ['CPU 刀片 × 8','C01 – C08',[-179,652,1495],0,0],
  ['I/O 转换刀片 × 2','IO01 · IO02',[-175,652,1351],0,0],
  ['NPU 刀片 × 8','N01 – N08',[-168,652,1063],0,0],
  ['管理模块','MGMT',[156,652,1687],0,1]
];
const rearLabels=[
  ['灵衢互联刀片 × 4','L1.04 – L1.01',[-150,652,1398],0,0],
  ['上行光口 × 32 / 片','P01 – P32',[168,652,1150],0,1]
];
const packageLabels=[
  ['计算裸片 × 2','AI Die',[-178,-75,56],0,0],
  ['封装内存 × 4','HiZQ 2.0',[-175,309,56],0,0],
  ['I/O 裸片 × 2','I/O Die',[346,73,56],0,1],
  ['加固框','Stiffener',[410,-405,80],0,1]
];
const dieLabels=[
  ['任务调度','STARS',[-468,52,34.5],0,0],
  ['计算核 × 18','AI Core 18 – 35',[-379,124,51],0,0],
  ['内存接口','Memory I/F',[300,-405,29],0,1],
  ['二级缓存','L2 Cache',[315,344,39],0,1]
];
const labels=Array.from({length:8},()=>{
  annotation.insertAdjacentHTML('beforeend','<g><path/><circle r="2.4"/><text/><text class="sub"/></g>');
  return annotation.lastElementChild;
});
function annotate(items,origin,k,amount,view,opacity){
  annotation.style.display=opacity>.01?'block':'none';
  if(opacity<=.01)return;
  annotation.style.opacity=opacity;
  const w=svg.clientWidth,h=stage.clientHeight,small=w<720;

  const sides=[[],[]];
  labels.forEach((group,i)=>{
    group.style.display=items[i]?'':'none';
    if(!items[i])return;
    const [name,en,p,lift,side,move]=items[i];
    const anchor=move?plus(p,move,amount):p;
    const q=plus(origin,project([anchor[0],anchor[1],anchor[2]+lift*amount]),k);
    const [x,y]=q.map((v,j)=>(v-view[j])*w/view[2]);
    const dimension=items===dieLabels||items===packageLabels||items===scene.coreLabels ? .81 : items===rackLabels||items===rearLabels ? .46 : .43;
    const lineEnd=small?Math.max(9,w*.035):Math.max(34,w/2-h*dimension-52);
    const tx=side?w-lineEnd:lineEnd;
    sides[side].push({group,name,en,x,y,tx,side});
  });
  for(const column of sides){
    column.sort((a,b)=>a.y-b.y);
    if(small&&items===scene.coreLabels){
      // Terminate the two lower leaders in the same order as their anchors.
      const dir=column[0].side?1:-1;
      column.splice(2,2,...column.slice(2).sort((a,b)=>dir*(b.x-a.x)));
    }
    let prev=-60;
    const gap=small?31:42;
    column.forEach((label,i)=>{
      const {group,name,en,x,y,tx,side}=label;
      const desired=small&&items===scene.coreLabels?h/2+(i<2?-1:1)*Math.min(w*.36,h*.26)+(i%2-.5)*gap:
        small&&(items===packageLabels||items===dieLabels)?h/2+(i===0?-1:1)*Math.min(w*.39,h*.37):y;
      const ty=prev=Math.min(h-20-(column.length-i-1)*gap,Math.max(prev+gap,desired,24));
      const [path,circle,cn,sub]=group.children;
      const bend=x+(tx-x)*(small ? .18 : .35);
      path.setAttribute('d',Math.abs(ty-y)<1?`M${x},${y} H${tx}`:`M${x},${y} L${bend},${ty} H${tx}`);
      circle.setAttribute('cx',x);circle.setAttribute('cy',y);
      for(const [el,text,dy] of [[cn,name,-8],[sub,en,16]]){
        el.setAttribute('text-anchor',side?'end':'start');
        el.setAttribute('x',tx);el.setAttribute('y',ty+dy);el.textContent=text;
      }
    });
  }

}
const layerMove=(i,t)=>[(i%4-(i<4?1.5:1))*1110*t,(i<4?-595:595)*t,0];
function render(){
  const zoom=ramp(time,.4,3.2),open=ramp(time,3.7,5.95),close=ramp(time,4.9,7);
  const explode=ramp(time,7.25,10.65),focus=ramp(time,11.45,14.8);
  const die=ramp(time,15.45,17.7),core=ramp(time,19.55,21.65),lift=ramp(time,21.85,22.9)*(1-folded);
  const margin=svg.clientWidth<720?Math.min(86,svg.clientWidth*.2):Math.min(165,svg.clientWidth*.18);
  const poses=scene.shots.map((shot,i)=>fit(i<7?shot:plus(shot,[...offset,0,0]),[1,3,5].includes(i)||[4,6,7,8].includes(i)&&svg.clientWidth>=720?margin:0));
  branch.style.display=lingqu?'':'none';
  routeTools.hidden=!lingqu||time<3.2;
  groupPorts.hidden=!lingqu||time<14.5||time>17.5;
  if(lingqu){
    bladeToggle.hidden=assemble.hidden=separate.hidden=rear.hidden=true;
    show(shell,1);
    drawNetwork(poses,margin,zoom);
    updateProgress();
    return;
  }
  const view=[zoom,close,explode,focus,apart,die,core,lift].reduce((v,t,i)=>mix(v,poses[i+1],t),poses[0]);
  setView(view);
  const resolve=ramp(time,1.45,2.85);
  // Keep a solid cabinet behind the detail view during the handoff.
  show(overview,resolve<1?1:0);show(detail,resolve);
  overview.style.pointerEvents=resolve>=.65?'none':'';
  neighbors.forEach(n=>show(n,1-ramp(time,1,2.7)));
  show(shell,1-(topView?ramp(time,4.85,5.65):ramp(time,5.1,6.8)));
  rear.hidden=zoom<1||open>0||playing;
  if(rear.hidden)back=false;
  rear.textContent=back?'查看正面':'查看背面';rear.setAttribute('aria-pressed',String(back));
  show(frontFace,back?0:1);
  show(rearFace,back?1:0);
  show(drawer,back?0:topView?ramp(time,5.25,5.95):1);
  show($('#nose'),1-ramp(topView?explode:focus,0,.7));
  const travel=scene.travel*open;
  drawer.setAttribute('transform',`translate(${project([0,travel,0])})`);
  // Occlude the section behind the front plane until the tray clears the slot.
  if(!topView&&shell.style.display!=='none'){
    const y=652-travel-105*ramp(time,5.65,6.8);
    const points=[[-266,y,24],[266,y,24],[266,y,-24],[266,653,-24],[-266,653,-24],[-266,653,24]];
    $('#aperture').setAttribute('d','M'+points.map(([x,d,z])=>project([x,d,z+scene.slotZ])).join('L')+'Z');
    drawer.setAttribute('clip-path','url(#slot-window)');
  }else drawer.removeAttribute('clip-path');
  const hide=ramp(focus,.05,.9),reveal=ramp(focus,.53,.94);
  groups.forEach((el,i)=>{
    el.setAttribute('transform',`translate(${project(topView?[(i-2)*575*explode,0,0]:[0,0,scene.groups[i][3]*explode])})`);
    if(topView)show(el.querySelector(':scope > .plan-caption'),ramp(explode,.7,1)*(1-hide));
    if(i!==2)show(el,1-hide);
  });
  bases.forEach(el=>show(el,1-reveal));show(pkg,reveal);
  layers.forEach(el=>{
    const i=el.dataset.layer??el.dataset.ride;
    if(topView&&el.hasAttribute('data-layer'))show(el.querySelector('.plan-caption'),ramp(apart,.7,1));
    el.setAttribute('transform',`translate(${project(topView?layerMove(i,apart):[0,0,scene.layers[i][3]*apart])})`);
  });
  show(packageParts,1-ramp(die,.28,.9));
  show($('#contacts'),ramp(apart,0,.32));
  show(dieMap,ramp(die,.21,.76)*(1-ramp(core,.42,.91)));
  dieSite.setAttribute('transform',`translate(${project([0,0,scene.silicon.siteLift*ramp(time,19,19.65)])})`);
  show(coreMap,ramp(core,.18,.82));
  show(seats,topView?0:lift);
  if(topView)show($('#core-substrate'),1-ramp(lift,0,.3));
  units.forEach((el,i)=>el.setAttribute('transform',`translate(${moves[i][0]*lift} ${moves[i][1]*lift})`));
  assemble.hidden=time<duration;
  if(topView&&(focus<.8||apart>.5))annotation.style.display='none';
  else if(core>.7)annotate(scene.coreLabels,coreOrigin,scene.unitScale,lift,view,ramp(core,.9,1));
  else if(die>.7)annotate(dieLabels,scene.dieOrigin,scene.silicon.dieScale,0,view,ramp(die,.88,1)*(1-ramp(time,19,19.35)));
  else if(focus>.8)annotate(apart>.5?scene.layers:packageLabels,scene.packageOrigin,scene.packageScale,apart,view,(1-ramp(die,0,.15))*ramp(focus,.86,1)*(1-ramp(apart,0,.18)+ramp(apart,.82,1)));
  else if(explode>.5)annotate(scene.groups,scene.origin,1,explode,view,ramp(explode,.83,1)*(1-ramp(focus,0,.12)));
  else annotate(back?rearLabels:rackLabels,scene.rackOrigin,1,0,view,ramp(zoom,.94,1)*(1-ramp(open,0,.14)));
  separate.hidden=focus<1||die>0;
  bladeToggle.hidden=time<scene.stops[2]||focus>0;
  const expanded=bladeTarget===null?explode>=.5:bladeTarget===bladeOpenTime;
  bladeToggle.textContent=expanded?'合拢刀片':'展开刀片';
  bladeToggle.setAttribute('aria-pressed',String(expanded));
  const next=time<2?0:time<5.6?1:time<13.1?2:time<16.5?3:time<20.5?4:5;
  updateHeading(next);
  if(topView&&next===1)$('h1').textContent='R16 · 44 OU · '+(back?'背面':'正面');
  updateProgress();
}
function updateHeading(next){
  if(next!==active||rear.dataset.view!==String(back)){
    rear.dataset.view=String(back);
    active=next;
    const [,title,facts]=back?['','R16 · 机柜背面','4 片 L1 · 每片 32 个上行光口']:scene.steps[active];
    $('h1').textContent=active===5?'AI Die 1 · AI Core '+chosen:title;$('#facts').textContent=facts;
    buttons.forEach((b,i)=>b.setAttribute('aria-current',i===active?'step':'false'));
  }
}
function updateProgress(){
  updateProjectionLabel();
  svg.dataset.time=time.toFixed(3);
  updatePlay();
}
function updatePlay(){
  atlasTransport.update(transportHost,100*time/duration,playing,lingqu?'灵衢互联':'NPU 拆解');
  timeline.setAttribute('aria-valuetext',time.toFixed(2)+' / '+duration+' 秒');
  play.setAttribute('aria-pressed',String(playing));
}
function setGoal(value){
  goal=value;
  separate.textContent=goal?'合拢封装':'拆解封装';
  separate.setAttribute('aria-pressed',String(!!goal));
}
function setFold(value){
  foldTarget=value;
  assemble.textContent=value?'拆解单核':'合拢单核';
  assemble.setAttribute('aria-pressed',String(!value));
}
let jumpTarget=null;
function pause(){bladeTarget=null;jumpTarget=null;playing=false;updatePlay();rear.hidden=time<3.2||time>3.7||lingqu}
function seek(value){
  pause();clearTip();back=false;time=Math.max(0,Math.min(duration,value));last=0;apart=0;folded=Number(topView);setFold(folded);setGoal(0);render();
}
function schedule(){if(!frame&&!document.hidden&&(playing||bladeTarget!==null||apart!==goal||folded!==foldTarget))frame=requestAnimationFrame(tick)}
function tick(now){
  frame=0;
  const dt=last?Math.min((now-last)/1000,.1):0;
  const advance=dt*rate;
  last=now;
  if(bladeTarget!==null){
    // Replay just the tray's existing keyframes, in either direction.
    const diff=bladeTarget-time;
    if(Math.abs(diff)<=dt*5||reduced.matches){time=bladeTarget;bladeTarget=null}
    else time+=Math.sign(diff)*dt*5;
  }else if(playing&&jumpTarget!==null){
    const diff=jumpTarget-time;
    if(Math.abs(diff)<=advance*1.85){time=jumpTarget===21.6?duration:stops[4];pause()}
    else time+=Math.sign(diff)*advance*1.85;
  }else if(playing&&apart===0){time=Math.min(duration,time+advance);if(time>=duration)pause()}
  if(apart!==goal){
    apart+= (goal-apart)*(1-Math.exp(-dt*8));
    if(Math.abs(goal-apart)<.001||reduced.matches)apart=goal;
  }
  if(folded!==foldTarget){
    folded+=(foldTarget-folded)*(1-Math.exp(-dt*5));
    if(Math.abs(foldTarget-folded)<.001||reduced.matches)folded=foldTarget;
  }
  render();schedule();
}
atlasTransport.bind(transportHost,{
  getRate:()=>rate, onRate:next=>{rate=next},
  onSeek:percent=>seek(duration*percent/100),
  onReset(){resetCamera();seek(0)},
  onPlay(){
    if(time>=duration)seek(0);
    bladeTarget=null;jumpTarget=null;clearTip();setGoal(0);playing=!playing;last=0;updatePlay();schedule();
  }
});
function goToStep(i){
  if(lingqu&&!reduced.matches&&((active===4&&i===5)||(active===5&&i===4))){
    seek(Math.max(17.5,Math.min(21.6,time)));
    jumpTarget=i===5?21.6:17.5;
    playing=true;updatePlay();schedule();
  }else seek(stops[i]);
}
AtlasUI.mountOptionList($('.steps'),{attribute:'data-step',onChange:id=>goToStep(+id)});
AtlasUI.mountButton(rear,{variant:'secondary',onClick(){pause();clearTip();back=!back;render()}});
AtlasUI.mountButton(assemble,{variant:'secondary',onClick(){pause();clearTip();setFold(1-foldTarget);last=0;schedule()}});
AtlasUI.mountButton(bladeToggle,{variant:'secondary',onClick(){
  const target=bladeToggle.getAttribute('aria-pressed')==='true'?scene.stops[2]:bladeOpenTime;
  pause();clearTip();bladeTarget=target;last=0;render();schedule();
}});
AtlasUI.mountButton(separate,{variant:'secondary',onClick(){pause();clearTip();setGoal(1-goal);last=0;schedule()}});
// A wrapped heading or player changes the initial fit even without a window resize.
new ResizeObserver(render).observe(stage);
document.addEventListener('visibilitychange',()=>{last=0;schedule()});
document.addEventListener('keydown',e=>{
  if(e.target!==document.body)return;
  if(e.code==='Space'){e.preventDefault();play.click()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')goToStep(Math.max(0,Math.min(stops.length-1,active+(e.key==='ArrowRight'?1:-1))));
});
reduced.addEventListener('change',()=>{if(reduced.matches)pause()});
let hovered;
const pointers=new Map();
let dragged=false;
svg.addEventListener('wheel',e=>{
  e.preventDefault();clearTip();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?svg.clientHeight:1);
  zoomAt(e.clientX,e.clientY,Math.exp(-delta*(e.ctrlKey?.009:.002)));
  setView(baseView);
},{passive:false});
svg.addEventListener('dblclick',resetCamera);
svg.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2)return;
  if(!pointers.size)dragged=false;
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  clearTip();
});
function gesture(){
  const [a,b]=pointers.values();
  return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0];
}
svg.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const [x,y,d]=gesture();
  if(!dragged&&!d&&Math.hypot(e.clientX-x,e.clientY-y)<3)return;
  dragged=true;
  svg.setPointerCapture(e.pointerId);
  svg.classList.add('dragging');
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  const [cx,cy,dist]=gesture();
  if(d&&dist)zoomAt(x,y,dist/d);
  camera.x+=cx-x;camera.y+=cy-y;
  setView(baseView);
});
function endDrag(e){
  pointers.delete(e.pointerId);
  if(!pointers.size)svg.classList.remove('dragging');
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
svg.addEventListener('click',e=>{
  if(dragged){e.stopPropagation();dragged=false}
},true);
function clearTip(){
  hovered?.classList.remove('over');hovered=null;tip.hidden=true;
}
svg.addEventListener('pointermove',e=>{
  if(pointers.size||playing||bladeTarget!==null||apart!==goal||folded!==foldTarget||e.pointerType==='touch')return;
  const el=e.target.closest('[data-tip]');
  if(el!==hovered){
    clearTip();if(!el)return;
    hovered=el;
    el.classList.add('over');
    tip.textContent=el.dataset.tip;tip.hidden=false;
  }
  if(el){
    tip.style.left=Math.min(innerWidth-tip.offsetWidth-10,e.clientX+14)+'px';
    tip.style.top=Math.max(8,e.clientY-44)+'px';
  }
});
svg.addEventListener('pointerleave',clearTip);
window.anatomySeek=seek;
svg.addEventListener('click',e=>{
  const site=e.target.closest('[data-core-site]');
  if(!site||active!==4)return;
  selectCore(site.dataset.coreSite);
  seek(reduced.matches?stops[5]:stops[4]);
  if(!reduced.matches)play.click();
});
const query=new URLSearchParams(location.search),part=query.get('part');
const views={iso:$('#geometry'),top:$('#plan').content.querySelector('#geometry')};
function switchProjection(next){
  if(scene===scenes[next])return;
  clearTip();
  $('#geometry').replaceWith(views[next]);
  scene=scenes[next];network=scene.network;topView=next==='top';
  folded=Number(topView);setFold(folded);
  bindHardware();bindNetwork();
  selectCore(chosen);updateLink();active=-1;
  resetCamera();render();
}
function start(){
  const theme=$('#theme');
  function applyTheme(mode){
    document.documentElement.dataset.theme=document.body.dataset.theme=mode;
    theme.setAttribute('aria-pressed',String(mode==='dark'));
    theme.title=mode==='dark'?'切换浅色模式':'切换深色模式';
  }
  let initial=document.body.dataset.theme;
  try{if(initial==='light')initial=localStorage.getItem('atlas-anatomy-theme')||initial}catch{}
  applyTheme((query.get('theme')||initial)==='dark'?'dark':'light');
  AtlasUI.mountButton(theme,{variant:"icon",onClick(){
    const next=document.body.dataset.theme==='dark'?'light':'dark';
    applyTheme(next);
    try{localStorage.setItem('atlas-anatomy-theme',next)}catch{}
  }});
  const value=query.get('view')==='top'?'top':'iso';
  projectionControl=AtlasUI.mountProjectionSwitch($('#view-dial'),{value,onChange:switchProjection});
  switchProjection(value);
  selectCore(query.get('core'));
  const localSteps=new Map([['cluster',0],['950dt-package',3],['ai-die',4],['ai-core',5],['lingqu',1],['orthogonal',2],['l1',3],['optical',4],['fabric',5]]);
  setRoute(query.get('route')==='lingqu'||['lingqu','orthogonal','l1','optical','fabric'].includes(part));
  const initialStep=localSteps.get(part)??Atlas950PartBinding.targetFor(location.search,'anatomy');
  if(initialStep!==null)seek(stops[initialStep]);
  else{updatePlay();render();schedule()}
}
