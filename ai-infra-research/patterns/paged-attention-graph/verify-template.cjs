const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const base=__dirname;
const studio=path.join(base,'Design/Toolkit Studio');
const repo=path.resolve(base,'../../..');
const layer=path.join(repo,'layer_stack');
const read=file=>fs.readFileSync(file,'utf8');
const captured=JSON.parse(read(path.join(base,'validation-inputs.json')));
if(process.argv[2]){
  const raw=read(path.join(process.argv[2],captured.source));
  assert.equal(createHash('sha256').update(raw).digest('hex'),captured.sourceSha256);
  assert(raw.includes(captured.run));
  const lengths=raw.match(/--seq-lens (\d+,\d+)/)[1].split(',').map(Number);
  assert.deepEqual(captured.instances.map(x=>x.sequenceLength),lengths);
}
const html=read(path.join(studio,'graph-style-preview.html'));
const ordered=[...html.matchAll(/<script src="([^"]+)"/g)].map(match=>match[1]);
const required=['paged-attention-pypto-source.js','semantic-computation-graph.js','paged-attention-semantic-graph.js',
  'page-stack-binding.js','paged-attention-intro.js','paged-attention-execution.js'];
const graph=vm.createContext({URLSearchParams});
graph.window=graph;
const run=s=>vm.runInContext(s,graph);
let previous=-1;
for(const name of required){
  const i=ordered.findIndex(value=>value.endsWith(name));
  assert(i>previous,name);
  previous=i;
  run(read(path.resolve(studio,ordered[i])));
}
const controller=read(path.join(studio,'js/graph-style-preview.js'));
const boot=controller.slice(controller.indexOf('const initial='),controller.indexOf('const expanded='));
const graphCases=[[4,1,128],[5,2,1]];
for(const [i,item] of captured.instances.entries()){
  const controls={};
  graph.location={search:`?task=${item.task}&seq=${item.sequenceLength}`};
  graph.document={querySelector(id){return controls[id]??={};}};
  run('{const model=PTO_PYPA_SEMANTIC_GRAPH;'+boot+'}');
  assert.equal(controls['#seq'].value,String(item.sequenceLength));
  const counts=graph.PtoPagedAttentionExecution.derive(graph.PTO_PYPA_SEMANTIC_GRAPH,
    graph.PtoPagedAttentionIntro.model,{task:item.task,seqLen:item.sequenceLength});
  const [pages,stacks,valid]=graphCases[i];
  assert.equal(counts.pages,pages);
  assert.equal(counts.stacks,stacks);
  assert.equal(counts.stacksDetail.at(-1).pages.at(-1).validTokens,valid);
  assert.equal(counts.nodes.qk.count,pages);
  assert.equal(counts.nodes.softmax.count,stacks);
  assert.equal(counts.pvMatmulAcc,pages-stacks);
}
assert.equal(run('PagedAttentionBinding.scenario("?seq=9999",PTO_PYPA_SEMANTIC_GRAPH)'),null);

const stackEntry=path.resolve(base,'../inference-layer-stack/index.html');
const stack=read(path.join(layer,'inference-layer-stack.html'));
const sourceProfile=read(path.join(layer,'inference-profile-data.json'));
const profile=JSON.parse(sourceProfile);
const evidence=JSON.parse(read(path.resolve(base,'../inference-layer-stack/invocation-evidence.json')));
assert.equal(evidence.sourceSha256,createHash('sha256').update(sourceProfile).digest('hex'));
for(const [key,value] of Object.entries(evidence))if(key!=='sourceSha256')assert.deepEqual(value,profile[key]);
const pageInvocations=JSON.parse(stack.match(/^const qwenInvocations=(\[.*\]);$/m)[1]);
assert.deepEqual(pageInvocations,profile.invocations);
const {select}=require('../inference-layer-stack/invocation-binding.js');
for(const [request,layerIndex] of [[0,0],[1,39]]){
  const expected=profile.invocations[request];
  const search=`?model=qwen&invocation=${expected.id}&layer=${layerIndex}`;
  let url;
  vm.runInNewContext(read(stackEntry).match(/<script>([\s\S]*?)<\/script>/)[1],
    {location:{hostname:'',search,hash:'',replace(value){url=value;}}});
  assert.equal(path.resolve(path.dirname(stackEntry),url.split('?')[0]),path.join(layer,'inference-layer-stack.html'));
  assert(url.endsWith(search));
  const caseData=select(search,profile);
  assert.equal(caseData.invocationId,expected.id);
  assert.equal(caseData.stage,expected.stage);
  assert.equal(caseData.durationUs,expected.durationUs);
  assert.equal(caseData.tokenPosition,null);
  const controls={'model-select':{onchange(){}}};
  const events=[];
  const context={location:{search},InferenceInvocationBinding:{select},qwenInvocations:pageInvocations,
    modelSpecs:{qwen:{ratios:Array(profile.layerCount)}}, pausePlayback(){events.push('paused');},get:id=>controls[id],
    selectRequest:(...args)=>events.push(args),restoreSceneState(){throw Error('Explicit entry should override scene storage');}};
  const from=stack.indexOf('const initialInvocation='),to=stack.indexOf("\nfor(const type of ['click'",from);
  assert(from>=0&&to>from);
  vm.runInNewContext(stack.slice(from,to),context);
  assert.deepEqual(events,['paused',[request,layerIndex]]);
  assert.equal(controls['model-select'].value,'qwen');
}
assert.equal(select('?model=qwen&invocation=invocation-0&layer=40',profile),null);
assert.equal(profile.kvPageSize,null);
console.log('PA Graph: two captured lengths and tail counts; Layer Stack: two Qwen calls, routed layers and preserved KV gaps passed');
