const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
 const nodes=new Map(),globalEvents={};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,hidden:['inspector','sourceWindow','info','tooltip'].includes(id),value:id==='question'?'核对当前映射':'',style:{},attrs:{},events:{},classList:{add(){},remove(){}},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},addEventListener(k,v){this.events[k]=v},focus(){},appendChild(){},insertBefore(child,before){this.lastInsert={child:child.id,before:before.id}},querySelector(){return {focus(){}}},getBoundingClientRect(){return {left:800,top:86}},setPointerCapture(){}});return nodes.get(id)};
 const ctx=vm.createContext({document:{getElementById:node,addEventListener(){},querySelectorAll(){return []},documentElement:{},createElement(){return {click(){}}}},innerWidth:1440,innerHeight:900,window:{addEventListener(k,v){globalEvents[k]=v}},navigator:{},getComputedStyle(){return {getPropertyValue(){return "150ms"}}},console,setTimeout(){},Blob,URL});
 const html=fs.readFileSync(process.argv[2]||__dirname+'/unpack.html','utf8');const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 // Last script is the unchanged Liquid Glass runtime, which requires an actual browser.
 for(const script of scripts.slice(0,-1))vm.runInContext(script,ctx);
const read=code=>vm.runInContext(code,ctx);
node('auditToggle').onclick();assert.equal(read('syncFindings().length'),3);assert.equal(node('auditCount').textContent,2);
read('locateSyncFinding("sync-1")');assert.equal(read('state.config'),1);assert.equal(read('syncState().route.kind'),'compact');assert.equal(read('state.syncFinding'),'sync-1');assert(node('world').innerHTML.includes('L430'));assert(!node('auditResults').innerHTML.includes('L366'));assert(node('auditResults').innerHTML.includes('L554'));node('openSelectedSource').onclick();assert(node('sourceCode').textContent.includes('ComputeUnpackCompactMatrixTask'));
read('locateSyncFinding("sync-2")');assert.equal(read('state.config'),0);assert.equal(read('syncState().route.kind'),'packed');assert.equal(read('syncState().route.elementScope'),'vector');assert.equal(read('state.o'),0);assert.equal(read('state.p'),0);
read('locateSyncFinding("sync-0")');assert.equal(read('state.config'),0);assert.equal(read('syncFindings()[0].targets.length'),0);assert(node('sourceCode').textContent.includes('RunUnpackCompactMatrixTask'));assert(!node('sourceWindow').hidden);
for(let i=0;i<6;i++){node('config').onchange({target:{value:i}});assert.equal(node('selectedTitle').textContent,'同步核查');assert.equal(node('auditCount').textContent,2);assert(!node('auditResults').innerHTML.includes('L366'));assert(node('auditResults').innerHTML.includes('L430'));assert(node('auditResults').innerHTML.includes('L554'));}
read('locateSyncFinding("sync-1")');node('question').value='保留我的调查问题';node('question').oninput();const v=node('world').attrs.transform;read('renderInspector()');assert.equal(node('question').value,'保留我的调查问题');assert.equal(node('world').attrs.transform,v);const context=JSON.parse(node('contextPreview').textContent);assert.equal(context.sync.findings.length,3);assert.equal(context.sync.selectedFinding,'sync-1');
console.log('PASS: full stable list and count across six shapes; candidate jumps to compatible shape/Task; unbound candidate opens source without invented config; context/question consistency. DOM substitute only.');

read('locateSyncFinding("sync-1")');assert(node('world').innerHTML.includes('M4 4h9v16H4z'));assert(!node('world').innerHTML.includes('data-kind="op"'));console.log('PASS: Gather uses full approved OP icon renderer.');

const exported = () => JSON.parse(node('contextPreview').textContent).sync;
const replay = outcome => node('simulateReview').onclick({
 target:{closest:()=>({dataset:{reviewOutcome:outcome}})}
});
const candidate = id => exported().findings.find(f=>f.id===id);
const rawScan = candidate('sync-1').message;
assert.equal(candidate('sync-1').review.status,'pending');
node('auditResults').onclick({target:{closest:selector=>selector==='[data-sync-finding]'?{dataset:{syncFinding:'sync-1'}}:null}});
assert(node('auditResults').innerHTML.includes('data-sync-finding="sync-1" aria-current="true"'));
assert(node('world').innerHTML.includes('data-candidate-id="sync-1"'));
assert.equal(node('simulateReview').attrs['data-candidate-id'],'sync-1');
assert.equal(exported().reviewHandoff.candidateId,'sync-1');
assert(exported().reviewHandoff.sourceRevision);
assert.deepEqual(exported().reviewHandoff.evidenceIds,['sync-L430']);
replay('result');
assert.equal(candidate('sync-1').review.status,'excluded');
assert(candidate('sync-1').review.evidence.length);
assert.equal(candidate('sync-2').review.status,'pending');
assert(node('auditResults').innerHTML.includes('复核回放'));
replay('insufficient');
assert.equal(candidate('sync-1').review.status,'needs-evidence');
assert(candidate('sync-1').review.remainingEvidence.length);
const previousReview=candidate('sync-1').review;
replay('failed');
assert.deepEqual(candidate('sync-1').review,previousReview);
assert.deepEqual(exported().reviewExecution,{mode:'replay',status:'failed',retry:true});
assert(node('simulateReview').innerHTML.includes('回放重试'));
replay('result');
assert.equal(candidate('sync-1').review.status,'excluded');
assert.equal(exported().reviewExecution.status,'completed');
assert.equal(candidate('sync-1').message,rawScan);
assert.equal(exported().selectedFinding,'sync-1');
const confirmed=candidate('sync-1').review;
replay('mismatch');
assert.deepEqual(candidate('sync-1').review,confirmed);
assert.equal(exported().reviewExecution.status,'context-mismatch');
assert.ok(node('simulateReview').innerHTML.includes('已留档，候选判断未更新'));
const mismatch=exported().reviewArchive.at(-1);
assert.equal(mismatch.started.candidateId,'sync-1');
assert.notEqual(mismatch.started.sourceRevision,mismatch.returned.sourceRevision);
assert.equal(mismatch.finding,null);
assert.ok(mismatch.unappliedFinding.evidence.length);
read('const wrongCase=startSyncReplay()');
read('receiveSyncReplay(wrongCase, {...wrongCase,caseId:"another-case"}, "result")');
assert.deepEqual(candidate('sync-1').review,confirmed);
assert.deepEqual(exported().reviewArchive.at(-1).execution.differingFields,['caseId']);

read('const launched=startSyncReplay()');
read('locateSyncFinding("sync-2")');
assert.equal(read('state.config'),0);
assert.ok(node('simulateReview').innerHTML.includes('已切换配置'));
read('receiveSyncReplay(launched, launched, "insufficient")');
assert.equal(exported().selectedFinding,'sync-2');
assert.equal(candidate('sync-2').review.status,'pending');
assert.equal(candidate('sync-1').review.status,'pending');
assert.equal(exported().reviewArchive.at(-1).started.candidateId,'sync-1');
assert.equal(exported().reviewArchive.at(-1).started.configIndex,1);
assert.equal(exported().reviewArchive.at(-1).started.step,'copy-out');
read('locateSyncFinding("sync-1")');
assert.equal(candidate('sync-1').review.status,'needs-evidence');
read('const older=startSyncReplay(), newer=startSyncReplay()');
read('receiveSyncReplay(newer, newer, "result")');
read('receiveSyncReplay(older, older, "insufficient")');
assert.equal(candidate('sync-1').review.status,'excluded');
assert.equal(exported().reviewArchive.at(-1).execution.status,'superseded');
const archiveCount=exported().reviewArchive.length;
read('receiveSyncReplay(newer, newer, "result")');
assert.equal(exported().reviewArchive.length,archiveCount);
console.log('PASS: four sync-1 replay outcomes, cross-config hint, launch ownership after selection changes, stale and duplicate returns, and original scan preservation. DOM substitute only.');

if(process.argv[2]){
 const config=read('configs.findIndex(c=>c.id==="compact-2065x5")');
 assert(config>=6);
 node('config').onchange({target:{value:config}});
 assert.equal(read('model.id'),'compact-2065x5');
 assert.deepEqual(JSON.parse(read('JSON.stringify(model.tasks.map(t=>[t.start,t.count]))')),[[0,2048],[2048,17]]);
 assert.equal(exported().sourcePath.binding.task,0);
 const M=require('./model.js'),cfg=JSON.parse(read('JSON.stringify(configs[state.config])')),m=M.unpack(cfg);
 for(let row=0;row<2065;row++)for(let output=0;output<5;output++){
  const element=M.unpackElement(m,output,row);
  assert.equal(element.src,row*5+output);
  assert.equal(element.task.index,row<2048?0:1);
 }
 node('pos').onchange({target:{value:2048}});
 read('locateSyncFinding("sync-1")');
 assert.equal(read('state.config'),config);
 assert.equal(exported().sourcePath.binding.task,1);
 assert.equal(exported().sourcePath.binding.rowEnd,2064);
 assert.equal(exported().sourcePath.axis,'source-step');
 assert(exported().sourcePath.edges.every(e=>e.from.scope===e.to.scope));
 assert(exported().sourcePath.evidence.some(e=>e.locator==='L412-L433'));
 assert.equal(exported().reviewHandoff.task,1);
 assert.equal(read('startSyncReplay()'),null);
 assert(node('auditResults').innerHTML.includes('Task 1 · 行 [2048, 2064)'));
 assert(!node('simulateReview').innerHTML.includes('data-review-outcome'));
 node('auditResults').onclick({target:{closest:s=>s==='[data-open-source-path]'?{dataset:{openSourcePath:'sync-L430'}}:null}});
 assert(node('sourceCode').textContent.includes('DataCopyPad(yGm[rowStart]'));
 assert(node('sourceMeta').innerHTML.includes('定位当前 Task'));
 node('sourceMeta').onclick({target:{closest:s=>s==='[data-return-to-task]'?{}:null}});
 assert.equal(exported().reviewHandoff.task,1);
 assert.equal(read('state.config'),config);

 node('pos').onchange({target:{value:2064}});
 assert.deepEqual(exported().sourcePath.gap.rows,[2064,2065]);
 assert.equal(exported().sourcePath.binding,undefined);
 assert.equal(exported().reviewHandoff,null);
 assert(node('auditResults').innerHTML.includes('未绑定 L430'));
 node('auditResults').onclick({target:{closest:s=>s==='[data-open-source-path]'?{dataset:{openSourcePath:'sync-compact-tail'}}:null}});
 assert(node('sourceCode').textContent.includes('lastVectorRows == 0'));
 assert(!node('sourceMeta').innerHTML.includes('定位当前 Task'));
 node('config').onchange({target:{value:1}});
 assert.equal(read('model.id'),'matrix-compact');
 assert.equal(exported().sourcePath.binding.task,0);
 assert.notEqual(exported().sourcePath.scope,read('projectedCases["compact-2065x5"].scope'));
 console.log('PASS: same workbench with two source-derived configs, two new Task bindings, L430 round trip, tail evidence gap, no replay leakage. DOM substitute only.');
}
