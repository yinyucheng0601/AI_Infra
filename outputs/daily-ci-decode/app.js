const M=window.MODEL,$=id=>document.getElementById(id),ns='http://www.w3.org/2000/svg';
const state={id:null,x:0,y:0,z:1},view={width:1240,height:710};
function comparison(r) {
  if (!r) return null;
  const ratio = r.candidate_us / r.baseline_us;
  return {r, ratio, status: ratio > 1 ? '退化' : '持平或改善'};
}
function visible(){return M.rows.map(comparison)}
function add(p,t,a={},text){const e=document.createElementNS(ns,t);for(const[k,v]of Object.entries(a))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;p.append(e);return e}
let axisMax=1.10;const x=v=>350+(v-.95)/(axisMax-.95)*610;
function render(){const s=$('scene');s.replaceChildren();const rows=visible();axisMax=Math.max(1.10,...rows.map(c=>c.ratio+.02));view.height=115+rows.length*32+90;for(const t of [.95,1,1.05,1.10]){add(s,'line',{x1:x(t),x2:x(t),y1:55,y2:view.height-30,stroke:t===1?'#858585':'#383838','stroke-dasharray':t===1?'4 4':''});add(s,'text',{x:x(t),y:32,'text-anchor':'middle'},t.toFixed(2)+'×')}add(s,'text',{x:350,y:12,class:'sub'},'耗时比率 ← 更快');add(s,'text',{x:30,y:55,class:'sub'},'CASE / IMPLEMENTATION');add(s,'text',{x:1010,y:55,class:'sub'},'时延变化 / 判断');let last='',gap=0;rows.forEach((c,i)=>{const group='Simpler #1791 / a2a3';if(group!==last&&i)gap+=26;const y=100+i*32+gap;if(group!==last){add(s,'text',{x:30,y:y-22,class:'sub'},group);last=group}const g=add(s,'g',{class:'row',tabindex:0,role:'button','aria-label':`${c.r.case} ${c.r.variant} ${c.status}`,'data-id':c.r.id,'data-tip':'查看 '+c.r.case+' 的 A/B 证据','aria-pressed':String(state.id===c.r.id)});add(g,'rect',{x:20,y:y-14,width:1200,height:27,rx:3,class:'hit'+(state.id===c.r.id?' active':'')});add(g,'text',{x:32,y:y+4},c.r.case);add(g,'text',{x:172,y:y+4,class:'sub'},c.r.variant);add(g,'line',{x1:x(1),x2:x(c.ratio),y1:y,y2:y,stroke:'#626262'});add(g,'circle',{cx:x(c.ratio),cy:y,r:4,fill:c.ratio>1?'#fd5644':'#e8e8e8'});add(g,'text',{x:1010,y:y+4,class:c.ratio>1?'bad':''},`${((c.ratio-1)*100).toFixed(2)}% ${c.ratio>1?'◆':''} ${c.status.split(' ·')[0]}`);g.onclick=()=>select(c.r.id);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(c.r.id);s.querySelector('[data-id="'+c.r.id+'"]').focus()}}});transform()}
function current(){return comparison(M.rows.find(r=>r.id===state.id))}
function payload(){
  return {target:M.target, selected_id:state.id, comparison:current(), rank_context:state.id==='rank'?M.rank:null, reference:M.reference, question:$('question').value};
}
function preview(){$('preview').textContent=JSON.stringify(payload(),null,2)}
function select(id){
  state.id=id;
  $('info').hidden=true;
  $('panel').hidden=false;
  for(const button of document.querySelectorAll('[data-target]')){
    button.setAttribute('aria-pressed',String(button.dataset.target===id));
  }
  render();
  detail();
  syncActions();
  if(!$('sourcePanel').hidden)sourceRecord();
}
function detail(){
  const c=current();
  const details=$('details');
  if(!c){
    details.replaceChildren($('candidate-'+state.id).content.cloneNode(true));
  }else{
    details.innerHTML=`<small>公开 A/B · Device 4 复现命令</small><h2>${c.r.case}</h2><p>基线 ${c.r.baseline_us.toFixed(1)} µs → 变更后 ${c.r.candidate_us.toFixed(1)} µs</p><p>中位 effective_us 增加 ${((c.ratio-1)*100).toFixed(2)}%。每组预热 5 次、测量 100 次。逐轮样本与区间未提供。</p>`;
  }
  preview();
}
function transform(){$('scene').setAttribute('transform',`translate(${state.x} ${state.y}) scale(${state.z})`);$('zoom').textContent=Math.round(state.z*100)+'%'}
window.addEventListener('resize',fit);
function fit(){const r=$('chart').getBoundingClientRect();state.z=Math.min((r.width-30)/1240,(r.height-15)/view.height);state.x=(r.width-1240*state.z)/2;state.y=(r.height-view.height*state.z)/2;transform()}
function zoom(f,cx,cy){const r=$('chart').getBoundingClientRect(),px=cx===undefined?r.width/2:cx-r.left,py=cy===undefined?r.height/2:cy-r.top,z=Math.max(.2,Math.min(5,state.z*f));state.x=px-(px-state.x)*z/state.z;state.y=py-(py-state.y)*z/state.z;state.z=z;transform()}
let drag=null,moved=false;$('canvas').onpointerdown=e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,ox:state.x,oy:state.y};moved=false};$('canvas').onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(moved){state.x=drag.ox+dx;state.y=drag.oy+dy;transform()}};window.addEventListener('pointerup',()=>{drag=null;setTimeout(()=>moved=false,0)});$('canvas').addEventListener('click',e=>{if(moved)e.stopImmediatePropagation()},true);$('canvas').addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)},{passive:false});$('plus').onclick=()=>zoom(1.2);$('minus').onclick=()=>zoom(1/1.2);$('fit').onclick=fit;$('close').onclick=()=>$('panel').hidden=true;$('closeInfo').onclick=()=>$('info').hidden=true;$('infoButton').onclick=()=>{$('info').hidden=!$('info').hidden;$('panel').hidden=true};
for(const button of document.querySelectorAll('[data-target]')){
  button.onclick=()=>select(button.dataset.target);
}
$('question').oninput=preview;$('source').href=M.source;$('export').onclick=()=>{const blob=new Blob([JSON.stringify(payload(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='decode-investigation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};window.onkeydown=e=>{if(e.key==='Escape'){$('panel').hidden=true;$('info').hidden=true}};render();fit();

for(const panel of [$('panel'),$('info'),$('sourcePanel')]){const head=panel.querySelector('.head');let d;head.style.cursor='move';head.onpointerdown=e=>{if(e.target.closest('button'))return;const r=panel.getBoundingClientRect();d={x:e.clientX,y:e.clientY,l:r.left,t:r.top};head.setPointerCapture(e.pointerId)};head.onpointermove=e=>{if(!d)return;panel.style.left=Math.max(0,Math.min(innerWidth-180,d.l+e.clientX-d.x))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-80,d.t+e.clientY-d.y))+'px';panel.style.right='auto'};head.onpointerup=()=>d=null;head.onpointercancel=()=>d=null}

// Unpack Case3 top-action group, adapted to benchmark evidence.
function syncActions(){ $('infoButton').setAttribute('aria-expanded',String(!$('info').hidden));$('sourceToggle').setAttribute('aria-expanded',String(!$('sourcePanel').hidden)) }
function sourceRecord(){const r=state.id?M.rows.find(r=>r.id===state.id):null;$('rawLink').href=M.source;$('rawRecord').textContent=JSON.stringify({target:M.target, reference:M.reference, selected_id:state.id, rank_context:state.id==='rank'?M.rank:null, measurements:r||M.rows},null,2)}

$('auditToggle').onclick=()=>{const rows=visible(),bad=rows.filter(c=>c.ratio>1&&c.lo>1);const i=bad.findIndex(c=>c.r.id===state.id);select((bad.length?bad[(i+1)%bad.length]:rows.find(c=>c.lo<=1&&c.hi>=1)||rows[0]).r.id);syncActions()};
$('sourceToggle').onclick=()=>{$('sourcePanel').hidden=!$('sourcePanel').hidden;sourceRecord();syncActions()};$('closeSource').onclick=()=>{$('sourcePanel').hidden=true;syncActions()};
for(const id of ['close','closeInfo','infoButton']){const original=$(id).onclick;$(id).onclick=()=>{original();syncActions()}};
window.addEventListener('keydown',e=>{if(e.key==='Escape'){$('sourcePanel').hidden=true;syncActions()}});
