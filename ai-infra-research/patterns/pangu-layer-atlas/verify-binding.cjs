const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(file,'utf8');
const here = __dirname;
const graphFile = path.resolve(here,'../model-architecture-pangu/model_architecture_graph.json');
const graph = JSON.parse(read(graphFile));
const moduleSource = read(path.join(here,'selection-binding.js'));
const dataSource = read(path.join(here,'reference-data.js'));
const fixtures = [
  ['index.html','?layer=0&reference=openpangu-92b','DSA / Dense',0],
  ['atlas-2.html','?layer=2&reference=openpangu-92b&observation=in','SWA / MoE',2]
];

async function check([entry,search,structure,layer]) {
  const wrapper = path.join(here,entry);
  const script = read(wrapper).match(/<script>(.*?)<\/script>/)[1];
  let target;
  vm.runInNewContext(script,{location:{search,hash:'',replace(url){target=url;}}});
  const host = path.resolve(here,target.split('?')[0]);
  let previewTarget;
  vm.runInNewContext(script,{location:{search,hash:'',hostname:'127.0.0.1',
    pathname:'/patterns/pangu-layer-atlas/'+entry,replace(url){previewTarget=url;}}});
  assert.equal(previewTarget,'/sources/ai-infra/layer_stack/'+path.basename(host)+search);
  const html = read(host);
  assert(target.endsWith(search));
  assert(html.includes('id="layer-structure-reference"'));
  assert(html.includes('pangu-layer-atlas/selection-binding.js'));
  const inline = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match=>match[1]);
  inline.forEach(script=>new vm.Script(script));
  const app = inline.find(script=>script.includes('function choose(')) ||
    read(path.resolve(path.dirname(host),'pangu-layer-stack-preview.js'));
  new vm.Script(app);
  const anchor = {hidden:true,removeAttribute(key){delete this[key];}};
  const inspector = {hidden:true};
  const opened = {};
  const context = vm.createContext({location:{search},URLSearchParams,anchor,inspector,opened,
    document:{getElementById(){return anchor;}},openInspector:{setAttribute(k,v){opened[k]=v;}}});
  const run = source => vm.runInContext(source,context);
  run(dataSource);
  run(moduleSource);
  assert.equal(run('LayerAtlasReference.graphSha256'),createHash('sha256').update(read(graphFile)).digest('hex'));
  const actualEdge = graph.edges.find(edge=>edge.source===`pangu/layer/${layer}/attn/query` &&
    edge.target===`pangu/layer/${layer}/attn/compute`);
  assert.equal(run(`LayerAtlasReference.layers[${layer}].query.id`),actualEdge.id);
  const initial = app.split('\n').find(line=>line.startsWith('const atlasInitial='));
  const choose = app.split('\n').find(line=>line.startsWith('function choose('));
  const reference = app.split('\n').find(line=>line.includes('LayerAtlasSelection.updateReference('));
  const boot = app.slice(app.indexOf('async function boot(){'), app.indexOf('\nboot();'));
  assert(initial && choose && reference && boot.includes('choose(atlasInitial.layer??selected)'));
  run(`
    ${initial}
    let selected=0, observation='query', hovered=null, mbPlaying=false, enteringLayer=false;
    const hiddenSnapshots=new Map(), dataSource={queryHidden:async()=>({status:'missing'})};
    const queryContext=()=>({}), syncScenarioData=async()=>true, paintGeometry=()=>{};
    function startMB(){selected=0;observation='query';mbPlaying=true}
    function pauseMB(){mbPlaying=false}
    function redraw(){${reference}}
    ${choose}
    ${boot}
  `);
  await run('boot()');
  assert.equal(run('selected'),layer);
  assert.equal(run('mbPlaying'),false);
  assert.equal(inspector.hidden,false);
  assert.equal(opened['aria-expanded'],'true');
  assert.match(anchor.textContent,new RegExp(structure));
  assert.match(anchor.href,new RegExp('layer='+layer+'$'));
  assert.equal(run('LayerAtlasSelection.boundary(selected, observation, 49)'), layer===0 ? 1 : 2);
  run('choose(48)');
  assert.equal(anchor.href,undefined);
  assert.match(anchor.textContent,/暂无主干结构参考/);
  run(`choose(${layer})`);
  assert.match(anchor.href,new RegExp('layer='+layer+'$'));
}
Promise.all(fixtures.map(check)).then(()=>console.log('Layer Atlas: both catalog routes, real L0/L2 structure, selection, tensor and missing layer state passed'));
