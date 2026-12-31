// Both routes share the clock, navigation controls, cabinet and projection.
const groupPorts=$('#group-ports');
let packet,owners,badges,switches,joins,cables,strands,rearLanes,panels,mating,cross,vertical,
  cableGroup,rearFace,frontFace,sourcePanel,receivers,fiberGroup;
function bindNetwork(){
  packet=$('#packet');
  owners=all('[data-owner]').map(el=>({
  node:el,cab:el.querySelector('.owner'),label:el.querySelector('.owner-label'),
  leader:el.querySelector('.locator')
}));
  badges=all('[data-badge]');switches=all('[data-switch]');joins=all('[data-join]');cables=all('[data-cable]');
  strands=all('[data-strand]');rearLanes=all('[data-lane]');
  panels=$('#panels');mating=$('#mating');cross=$('#horizontal');vertical=$('#vertical');
  cableGroup=$('#cables');rearFace=$('#rear-face');frontFace=$('#front-face');
  sourcePanel=$('#uplinks');receivers=$('#receivers');fiberGroup=$('#strands');
}
bindNetwork();
let grouped=false,trace;
const laneSelect=$('#choose-lane'),portSelect=$('#choose-port');
const two=n=>String(n).padStart(2,'0');
const valid=(v,n)=>Number.isInteger(+v)&&+v>=1&&+v<=n?+v:1;
let line=valid(query.get('lane'),network.edges.length);
let port=valid(query.get('port'),network.edges[0].length);
const edge=()=>network.edges[line-1][port-1];
const laneName=()=> 'L1.'+two(line);
const endpoint=e=>'U'+two(e.cabinet)+' · S'+two(e.device)+' · P'+two(e.peer);
const nameOf=e=>'R16 · L1.'+two(e.lane)+' · P'+two(e.port)+' → '+endpoint(e);

const jack=(i,p)=>$('[data-panel="'+i+'"][data-jack="'+p+'"]');
const laneArt=i=>switches.find(el=>+el.dataset.switch===i);
const portArt=(i,p)=>laneArt(i).querySelector('[data-uplink="'+p+'"]');
function updateLink(){
  const e=edge(),first=port-e.sub+1;
  laneSelect.value=line;portSelect.value=port;
  $('#bundle-label text').textContent=laneName()+' · 32 路';
  $('#receiver').textContent='→ '+endpoint(e);
  groupPorts.setAttribute('aria-pressed',String(grouped));
  panels.classList.toggle('grouped',grouped);
  for(const [i,{label}] of owners.entries()){
    label.children[0].textContent=i?'U'+two(e.cabinet)+' 互联柜':'R16 计算柜';
    label.children[1].textContent=i?'L2 · S'+two(e.device)+' / P'+two(e.peer):laneName()+' / P'+two(port);
  }
  badges.forEach(b=>b.classList.toggle('picked',+b.dataset.badge===e.cabinet||+b.dataset.badge===5));
  all('[data-uplink][data-tip]').forEach(el=>el.removeAttribute('data-tip'));
  all('.linked,.related').forEach(el=>el.classList.remove('linked','related'));
  rearLanes.forEach(el=>el.classList.toggle('picked',el.dataset.lane===laneName()));
  $('#rear-face [data-port="'+laneName()+' / P'+two(port)+'"]').classList.add('linked');
  joins.forEach(el=>el.classList.toggle('picked',+el.dataset.join===line));
  cables.forEach(el=>el.classList.toggle('picked',+el.dataset.cable===line));
  $('#routes-art').append(cables[line-1]);
  $('[data-panel-title="0"]').textContent='R16 · '+laneName();
  for(const i of [1,2]){
    const r=network.edges[line-1][first-1+(i-1)*2];
    $('[data-device="'+i+'"]').classList.toggle('standby',i!==1+e.half);
    $('[data-panel-title="'+i+'"]').textContent='U'+two(r.cabinet)+'   /   L2 · S'+two(r.device)+(grouped?'     ·     PIC '+two(r.pic)+'   /   '+(i===1?'1–2':'3–4'):'');
    for(const el of all('[data-panel="'+i+'"]')){
      el.dataset.tip='U'+two(r.cabinet)+' · S'+two(r.device)+' · P'+two(el.dataset.jack);
    }
  }
  for(const r of network.edges[line-1])jack(0,r.port).dataset.tip=nameOf(r);
  strands.forEach((el,i)=>{
    const r=network.edges[line-1][first+i-1],dest=1+r.half;
    const from=network.panels[0][r.port-1],to=network.panels[dest][r.peer-1];
    const [x,y]=plus(from,scene.vx,-14*network.portScale),[u,v]=plus(to,scene.vx,17);
    const bend=32+12*i;
    // The second column exits between rows so all socket numbers remain visible.
    const [a,b]=r.port>16?plus(plus(from,scene.vx,-65*network.portScale),topView?scene.vy:scene.vz,topView?14.5*network.portScale:-14.5*network.portScale):[x,y];
    const lead=r.port>16?` Q${x-5},${y+4} ${x-5},${y+20} L${a},${b}`:'';
    const d=`M${x},${y}${lead} C${a-100},${b+bend} ${u+104},${v+bend} ${u},${v}`;
    const active=r.port===port;
    if(active)trace={el,start:[x,y],end:[u,v],knee:[a,b],bend,second:r.port>16,d};
    el.classList.toggle('picked',active);
    el.dataset.tip=nameOf(r);
    el.querySelectorAll('path').forEach(path=>path.setAttribute('d',d));
    el.querySelectorAll('circle').forEach((c,j)=>{
      c.setAttribute('cx',j?u:x);c.setAttribute('cy',j?v:y);
    });
    for(const node of [jack(0,r.port),jack(dest,r.peer),portArt(line,r.port)]){
      node.classList.add(active?'linked':'related');
      node.dataset.tip=nameOf(r);
    }
  });
  $('#strands').append(strands[e.sub-1]);
  network.bladeLabels[0]=[laneName()+' / P'+two(port),'上行光口 → L2',network.sockets[port-1],0,0];
}
function setRoute(useLink){
  lingqu=useLink;
  active=-1;
  svg.classList.toggle('lingqu',lingqu);
  svg.classList.remove('plan-bundles');
  stops=lingqu?network.stops:scene.stops;
  duration=stops.at(-1);
  timeline.step=1/duration; // 0.01 s on the shared 0–100 range
  const rows=lingqu?network.steps:scene.steps;
  $('.steps').classList.toggle('six',rows.length===6);
  buttons.forEach((b,i)=>{
    b.hidden=i>=rows.length;
    if(b.hidden)return;
    b.lastChild.textContent=rows[i][0];
    b.setAttribute('aria-label','步骤 '+(i+1)+' · '+rows[i][0]);
  });
  routeControl.update(lingqu?'lingqu':'compute');
  svg.setAttribute('aria-label',lingqu?'Atlas 950 灵衢互联，从计算机柜正交对接到 L1、L2 光口配对与跨柜连接':'Atlas 950 从计算柜、NPU 刀片和 950DT 封装到 AI Die 与 AI Core');
}
function changeRoute(next){
  if(lingqu===next)return;
  resetCamera();
  const keepPlaying=playing;
  setRoute(next);
  seek(keepPlaying?Math.min(time,stops[1]):stops[1]);
  if(keepPlaying)play.click();
}
const routeControl=mountAnatomyRoutes($('.routes'),{
  onChange:value=>changeRoute(value==='lingqu')
});
function pickLink(l,p,step){
  line=l;port=p;
  updateLink();
  if(step!==undefined)seek(stops[step]);
  else{pause();clearTip();render()}
}
AtlasUI.mountButton(groupPorts,{variant:'secondary',onClick(){
  pause();clearTip();grouped=!grouped;
  updateLink();render();
}});
AtlasUI.mountSelect(laneSelect,value=>pickLink(+value,port));
AtlasUI.mountSelect(portSelect,value=>pickLink(line,+value));
svg.addEventListener('click',event=>{
  const lane=event.target.closest('[data-lane]');
  if(!lane)return;
  const socket=event.target.closest('[data-port]');
  if(!lingqu)setRoute(true);
  pickLink(+lane.dataset.lane.slice(-2),socket?+socket.dataset.port.slice(-2):port,1);
});
svg.addEventListener('click',event=>{
  const el=event.target.closest('[data-switch],[data-cable],[data-jack],[data-strand],[data-badge]');
  if(!el)return;
  const item=el.dataset;
  if(item.switch){
    const hit=event.target.closest('[data-uplink]');
    if(active===3&&hit)pickLink(line,+hit.dataset.uplink,4);
    else pickLink(+item.switch,port,3);
  }else if(item.badge==='5')seek(stops[1]);
  else if(item.cable||item.badge)pickLink(+(item.cable||item.badge),port,5);
  else if(item.panel==='0')pickLink(line,+item.jack,4);
  else if(item.strand)pickLink(line,port-edge().sub+1+Number(item.strand),4);
  else if(item.panel){
    const r=network.edges[line-1].find(e=>e.peer===+item.jack&&e.half===+item.panel-1&&e.plane===edge().plane);
    if(r)pickLink(line,r.port,4);
  }
});
function networkHeading(index){
  const e=edge();
  const [,title,facts]=network.steps[index];
  const route='R16 → U'+two(e.cabinet);
  $('h1').textContent=index===3?'R16 · '+laneName()+' 互联刀片':index===4?route+' · 光口配对':index===5?route+' · 跨柜互联':title;
  $('#facts').textContent=index===4?(grouped?'PIC '+two(e.pic)+' · 4 路光纤 · 选中子口 '+e.sub:'L1 上行光口 → L2 接收光口 · '+network.portRate+'G')+' · 参考配线':
    index===5?'高亮连线包含 '+laneName()+' 的 P'+two(port)+' 等 32 路上联 · 参考配线':facts;
  if(topView&&index>0&&index<5)$('#facts').textContent=[
    '', '机柜背面 · 4 片 L1 · 每片 32 个上行光口','N05 与 4 片 L1 的对接位置','L1 俯视 · 32 个光口平铺','光口面板平铺 · '+$('#facts').textContent
  ][index];
  buttons.forEach((b,i)=>b.setAttribute('aria-current',i===index?'step':'false'));
  active=index;
}
const place=(box,anchor)=>plus(box,[...anchor,0,0]);

// Match the source panel to the blade's 2 × 16 socket grid, then move
// that same grid into the pairing view without losing the picked port.
function expandPorts(amount,bladeOrigin){
  const center=network.panelCenter;
  const [x,y]=mix(plus(bladeOrigin,network.bladeCenter),center,amount);
  const scale=(1-amount)/network.portScale+amount;
  sourcePanel.setAttribute('transform',`translate(${x},${y}) scale(${scale}) translate(${-center[0]},${-center[1]})`);
  show($('#uplink-shell'),ramp(amount,0,.035));
  // Hand the ports over at the same coordinates, with only one copy visible.
  for(const blade of switches){
    blade.querySelector('.blade-grid').style.display=amount>0&&+blade.dataset.switch===line?'none':'';
  }
}
function drawNetwork(poses,margin,zoom){
  const cut=ramp(time,3.95,6.05),slide=ramp(time,5.1,7.35);
  const pull=ramp(time,8.2,11.25),optical=ramp(time,12,14.5),wide=clamp((time-17.5)/4.1);
  const resolve=ramp(time,1.45,2.85);
  back=true;
  rear.dataset.view='network';
  show(frontFace,0);
  show(rearFace,1);
  show(drawer,0);
  show(detail,resolve*(1-ramp(cut,.12,.75)));
  const fleet=ramp(wide,.76,.99);
  if(topView)svg.classList.toggle('plan-bundles',wide>.75);
  show(overview,resolve<1?1:fleet);
  overview.style.pointerEvents=resolve<.65||wide>=.65?'':'none';
  neighbors.forEach(n=>show(n,1-ramp(time,1,2.7)+fleet));
  const base=network.origin;
  const selectedX=network.xPositions[line-1],gap=network.opening*slide;
  const delta=project([0,gap,0]);
  const bladeOrigin=project([selectedX,gap,0]);
  const shift=plus(base,bladeOrigin);
  const box=(b,m=0)=>fit(place(b,base),m);
  const m=svg.clientWidth<720?Math.min(68,margin):margin;
  const w=svg.clientWidth,h=stage.clientHeight;
  const stacked=w<Math.min(910,h*1.34);
  const panelShot=box(network.panelShot,stacked?0:Math.min(270,w*.205));
  if(stacked){
    const scale=Math.min(1,Math.max(.45,(h-184)/h));
    const size=Math.max(panelShot[2],network.panelShot[3]*w/(h*scale));
    panelShot[0]+=(panelShot[2]-size)/2;
    panelShot[1]+=(panelShot[3]-size*h/w)/2-32*size/w;
    panelShot[2]=size;panelShot[3]=size*h/w;
  }
  const shots=[poses[0],poses[1],box(network.local[0],m),box(network.local[line],m),panelShot];
  const view=wide>0?poses[0]:[zoom,cut,pull,optical].reduce((v,t,i)=>mix(v,shots[i+1],t),shots[0]);
  setView(view);
  show(mating,ramp(cut,.15,.82)*(1-ramp(optical,.06,.4)));
  show(cross,1-ramp(pull,.03,.57));
  vertical.setAttribute('transform',`translate(${delta})`);
  for(const b of switches){
    if(topView)show(b.querySelector('.blade-grid'),ramp(pull,.65,.98)*(1-ramp(optical,0,.01)));
    show(b,+b.dataset.switch===line?1:1-ramp(pull,.04,.65));
  }
  joins.forEach((path,i)=>{
    const a=project([network.xPositions[i],0,network.slotZ]);
    path.setAttribute('d','M'+a+' L'+plus(a,delta));
  });
  show($('#joins'),slide*(1-ramp(pull,0,.36)));
  show(panels,optical>0?1:0);
  show($('#bundle-label'),0);
  expandPorts(optical,bladeOrigin);
  // Introduce L2 only after the panel has moved clear of its destination.
  show(receivers,ramp(optical,.48,.96));
  const entry=1-optical;
  receivers.setAttribute('transform',`translate(${-310*entry},${240*entry})`);
  show(fiberGroup,ramp(optical,.87,1)*(1-ramp(wide,.98,1)));
  show(cableGroup,ramp(wide,.79,.99));
  if(wide>.75){
    const unit=view[2]/svg.clientWidth;
    for(const el of badges)el.setAttribute('transform','scale('+unit*(svg.clientWidth<620?.65:1)+') translate(0,20)');
  }
  cableGroup.style.setProperty('--travel',1-ramp(wide,.79,.99));
  if(optical>0)linkToFleet(panelShot,poses[0],optical,wide,stacked);
  if(topView||optical>.6)annotation.style.display='none';
  else if(pull>.5)annotate(network.bladeLabels,shift,1,0,view,ramp(pull,.83,1)*(1-ramp(optical,0,.15)));
  else if(cut>.5)annotate(network.labels,base,1,0,view,ramp(slide,.82,1)*(1-ramp(pull,0,.13)));
  else annotate(rearLabels,scene.rackOrigin,1,0,view,ramp(zoom,.94,1)*(1-ramp(cut,0,.25)));
  const index=time<2?0:time<5.3?1:time<9.6?2:time<13.2?3:time<19.62?4:5;
  if(active!==index||rear.dataset.link!==String(edge().number)||rear.dataset.grouped!==String(grouped)){
    rear.dataset.grouped=String(grouped);
    networkHeading(index);
    rear.dataset.link=String(edge().number);
  }
}
updateLink();

// Work in the 05 panel coordinate system until the selected strand coincides
// with the 06 bundle. Invert the camera change on the entire group, once.
function linkToFleet(shot,overviewShot,optical,wide,stacked){
  const w=svg.clientWidth,h=stage.clientHeight,u=shot[2]/w;
  const origin=network.origin,ratio=shot[2]/overviewShot[2];
  const screen=(x,y)=>[shot[0]-origin[0]+x*u,shot[1]-origin[1]+y*u];
  const off=screen(-overviewShot[0]*ratio/u,-overviewShot[1]*ratio/u);
  const targets=network.bundles[line-1].points.map(p=>plus(off,p,ratio));
  if(wide>0)panels.setAttribute('transform',`translate(${-origin[0]},${-origin[1]}) scale(${1/ratio}) translate(${-off[0]},${-off[1]})`);
  else panels.removeAttribute('transform');
  // Collapse each panel into its cabinet before revealing the rest of the fleet.
  const dock=ramp(wide,0,.43),move=ramp(wide,.53,.94),roofs=[];
  const size=stacked?Math.min(.022,w*.00006,h*.000035):Math.min(.075,h*.000089,w*.000066);
  for(const [i,{node,cab,label,leader}] of owners.entries()){
    const x=w*(stacked?(i?.23:.77):(i?.13:.87)),y=stacked?22+(h*.36-22)*dock:h*.32;
    const roof=mix(screen(x,y),targets[i?3:0],move);
    roofs.push(roof);
    const scale=size*u*(1-move)+ratio*move;
    cab.setAttribute('transform',`translate(${roof}) scale(${scale}) translate(0,${-project([0,0,2250])[1]})`);
    label.setAttribute('transform',`translate(${roof[0]},${roof[1]+(topView?1200:3000)*scale+22*u}) scale(${u})`);
    const anchor=topView?(i?[-1007,edge().half?242:-242]:[228,0]):i?[-730,edge().half?-110:-530]:[320,-130];
    const start=screen(x+(i?1:-1)*size*(topView?380:920),y+(topView?0:1200)*size);
    leader.setAttribute('d',`M${start} H${(start[0]+anchor[0])/2} L${anchor}`);
    show(node,ramp(optical,.75,1)*(1-ramp(wide,.91,1)));
    show(leader,stacked?0:1-ramp(wide,0,.12));
    const readable=stacked?1-ramp(dock,.02,.18)+ramp(dock,.87,1):1;
    show(label,readable*(1-ramp(move,.2,.63)));
  }
  const {start,end,knee,bend,second,el}=trace;
  const a=mix(start,roofs[0],dock),b=mix(end,roofs[1],dock);
  const arch=[0,-Math.min(h*.23,w*.24)*u];
  const c=mix(plus(knee,[-100,bend]),mix(plus(roofs[0],arch),targets[1],move),dock);
  const d=mix(plus(end,[104,bend]),mix(plus(roofs[1],arch),targets[2],move),dock);
  const k=1-dock;
  const lead=second?` Q${plus(a,[-5,4],k)} ${plus(a,[-5,20],k)} L${plus(a,plus(knee,start,-1),k)}`:'';
  const caption=$('#bundle-label');
  show(caption,ramp(wide,.34,.45));
  if(wide>.34){
    const mid=mix(mix(a,b,.5),mix(c,d,.5),.75);
    const unit=u*(w<620?.78:1);
    const world=plus(mid,off,-1).map(x=>x/ratio);
    caption.setAttribute('transform',`translate(${world}) scale(${unit/ratio})`);
  }
  const curve=wide?`M${a}${lead} C${c} ${d} ${b}`:trace.d;
  show(sourcePanel,1-ramp(dock,.62,.99));
  if(wide){
    show(receivers,1-ramp(dock,.62,.99));
    for(const [panel,p,q] of [[sourcePanel,start,a],[receivers,end,b]]){
      panel.setAttribute('transform',`translate(${q}) scale(${k}) translate(${-p[0]},${-p[1]})`);
    }
  }
  const travel=ramp(time,14.15,15.35);
  fiberGroup.style.setProperty('--others',1-ramp(wide,0,.045));
  fiberGroup.style.setProperty('--travel',1-travel);
  el.querySelectorAll('path').forEach(path=>path.setAttribute('d',curve));
  el.querySelectorAll('circle').forEach((circle,i)=>{
    const p=i?b:a;
    circle.setAttribute('cx',p[0]);circle.setAttribute('cy',p[1]);
    circle.setAttribute('r',5*k+52*ratio*dock);
  });
  show(packet,travel>0&&travel<1?1:0);
  if(travel>0&&travel<1){
    const path=el.querySelector('.fiber'),p=path.getPointAtLength(travel*path.getTotalLength());
    packet.setAttribute('cx',p.x);packet.setAttribute('cy',p.y);
  }
}
