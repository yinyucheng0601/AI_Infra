// Runs the delivered inline application against a DOM substitute. No visual acceptance claim.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const name of ['unpack','expand']){
 const nodes=new Map(),globalEvents={};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,hidden:['inspector','sourceWindow','info','tooltip'].includes(id),value:id==='question'?'核对当前映射':'',style:{},attrs:{},events:{},classList:{add(){},remove(){}},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},addEventListener(k,v){this.events[k]=v},focus(){},appendChild(){},insertBefore(child,before){this.lastInsert={child:child.id,before:before.id}},querySelector(){return {focus(){}}},getBoundingClientRect(){return {left:800,top:86}},setPointerCapture(){}});return nodes.get(id)};
 const ctx=vm.createContext({document:{getElementById:node,addEventListener(){},querySelectorAll(){return []},documentElement:{},createElement(){return {click(){}}}},innerWidth:1440,innerHeight:900,window:{addEventListener(k,v){globalEvents[k]=v}},navigator:{},getComputedStyle(){return {getPropertyValue(){return "150ms"}}},console,setTimeout(){},Blob,URL});
 const catalogEntries={unpack:'unpack-layout-inspector',expand:'expand-broadcast-inspector'};
 const path=process.argv.includes('--catalog')
  ? __dirname+'/../../patterns/'+catalogEntries[name]+'/index.html'
  : __dirname+'/'+name+'.html';
 const html=fs.readFileSync(path,'utf8');const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 // Last script is the unchanged Liquid Glass runtime, which requires an actual browser.
 for(const script of scripts.slice(0,-1))vm.runInContext(script,ctx);
 const read=code=>vm.runInContext(code,ctx);let transform=node('world').attrs.transform;
 if(process.argv.includes('--export-covers')){
  const b=read('bounds'),css=[...html.matchAll(/\.scene [^{]+\{[^}]+\}/g)].map(x=>x[0]).join('\n');
  const cover=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 40 ${b.w} ${b.h-20}" width="1200" height="720" role="img" aria-label="${name} mapping"><rect x="0" y="0" width="${b.w}" height="${b.h+40}" fill="#111"/><style>${css}</style><g class="scene">${node('world').innerHTML}</g></svg>`;
  fs.writeFileSync(__dirname+'/../../web/media/'+name+'-mapping-inspector-cover.svg',cover);
 }

 assert(node('inspector').hidden);assert(node('sourceWindow').hidden);assert(node('info').hidden);
 node('evidenceToggle').onclick();assert(!node('inspector').hidden);assert.equal(node('inspector').style.top,'86px');assert.equal(node('inspector').style.right,'26px');assert.equal(node('inspector').style.height,'auto');assert.equal(node('world').attrs.transform,transform);node('closeInspector').onclick();assert.equal(node('world').attrs.transform,transform);
 node('sourceToggle').onclick();assert(!node('sourceWindow').hidden);assert.equal(node('sourceWindow').style.height,'auto');assert.equal(node('sourceWindow').style.top,'86px');assert(node('sourceCode').textContent.length>100);node('closeSource').onclick();assert.equal(node('world').attrs.transform,transform);
 const before=read('({x:view.x,y:view.y,scale:view.scale})');node('plus').onclick();const after=read('({x:view.x,y:view.y,scale:view.scale})');assert(after.scale>before.scale);assert(Math.abs((720-before.x)/before.scale-(720-after.x)/after.scale)<1e-7);
 node('canvas').events.pointerdown({button:0,clientX:100,clientY:100});node('canvas').events.pointermove({clientX:170,clientY:145,pointerId:1});assert.equal(read('view.x'),after.x+70);assert.equal(read('view.y'),after.y+45);globalEvents.pointerup();
 transform=node('world').attrs.transform;read("selectElement('Y',16)");assert.equal(read('state.p'),16);assert.equal(node('world').attrs.transform,transform);assert.equal(JSON.parse(node('contextPreview').textContent).selection.position,16);
 node('evidenceToggle').onclick();node('question').value='边界元素核查';node('question').oninput();assert.equal(JSON.parse(node('contextPreview').textContent).question,'边界元素核查');globalEvents.keydown({key:'Escape'});assert(node('inspector').hidden);assert.equal(node('world').attrs.transform,transform);
 node('configTrigger').onclick();assert.equal(node('configTrigger').attrs['aria-expanded'],'true');node('configMenu').onkeydown({key:'Escape',target:{closest(){return {dataset:{config:0}}}},preventDefault(){}});assert.equal(node('configTrigger').attrs['aria-expanded'],'false');
 const configs=read('configs.length');for(let i=0;i<configs;i++){node('config').onchange({target:{value:i}});assert.equal(read('state.config'),i);assert.equal(read('state.p'),0);assert.equal(read('state.page'),0);assert(read('columns.length')>=2);assert(read('selected.src')===0);assert(read('view.scale')>0);}
 if(name==='expand'){node('config').onchange({target:{value:1}});assert.equal(read('columns.length'),3);read("selectElement('Y',29)");assert.equal(read('selected.srcBytes'),8);assert.equal(read('selected.dstBytes'),116);assert.equal(read('traceExpand(29).join(",")'),'2,14,29');assert.equal(read('audit.findings.length'),4);node('inspector').style.left='150px';node('inspector').style.top='400px';node('auditToggle').onclick();assert.equal(node('inspector').style.left,'auto');assert.equal(node('inspector').style.top,'86px');assert.equal(node('inspector').style.height,'auto');const beforeFinding=node('world').attrs.transform;read('locateFinding(audit.findings[3].id)');assert.equal(node('world').attrs.transform,beforeFinding);assert.equal(read('state.p'),0);assert.equal(node('inspector').lastInsert.child,'auditResults');assert.equal(node('inspector').lastInsert.before,'readouts');assert.equal(JSON.parse(node('contextPreview').textContent).selection.finding.source,'Workspace');read('handleSelection({dataset:{action:"stage",stage:"0"}})');assert.equal(node('selectedTitle').textContent,'S0 · 搬运');assert.equal(read('state.kind'),'stage');read('locateFinding(audit.findings[3].id)');node('openSelectedSource').onclick();assert(node('sourceCode').textContent.includes('cur_elems + align_elems - 1'));assert(node('infoBody').innerHTML.includes('核对广播索引'));}
 else{node('config').onchange({target:{value:0}});read('state.kind="core";state.core=0;renderInspector()');assert(node('selectedTitle').textContent==='C0');assert.equal(JSON.parse(node('contextPreview').textContent).selection.start,0);for(const relation of ['source-task','task-output','core-task'])assert(node('world').innerHTML.includes('data-relation="'+relation+'"'));const taskView=node('world').attrs.transform;read('handleSelection({dataset:{action:"task"}})');assert.equal(node('selectedTitle').textContent,'Task 0');assert.equal(JSON.parse(node('contextPreview').textContent).selection.task.core,3);assert.equal(node('world').attrs.transform,taskView);}

 assert(!html.includes('/*__'));console.log(name+': rendered-script model/selection/pan/zoom/fit/panel/context checks pass (DOM substitute)');
}
console.log('Real browser rendering and optical checks remain separate.');
