const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {bind} = require('./trace-binding.js');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const box = {window:{}};
vm.runInNewContext(read('data.js'), box);
const ranks = JSON.parse(JSON.stringify(box.window.CSA_DATA));
const files = process.argv.slice(2);
assert(files.length === 0 || files.length === ranks.length);
for (const rank of ranks) {
  const {lanes,tasks,edges,edgeEvidence} = rank;
  assert.equal(lanes.length, 72);
  assert.equal(tasks.length, 4038);
  assert.equal(edges.length, 142);
  assert.equal(rank.unresolved, 172);
  assert.equal(edges.length, edgeEvidence.length);
  assert(tasks.every(t => t.end >= t.start && lanes[t.lane] && t.evidence.pid === 4));
  if (files.length) {
    const bytes = fs.readFileSync(files[rank.rank]);
    const raw = JSON.parse(bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), rank.sha256);
    // Independently select the Worker X events and compare their original array positions.
    const originals = raw.traceEvents.flatMap((event,index) =>
      event.pid === 4 && event.ph === 'X' && event.tid >= 10000 && event.tid < 11000 ? [[index,event]] : []);
    assert.equal(originals.length, tasks.length);
    for (const [i,[index,event]] of originals.entries()) {
      const task = tasks[i];
      assert.equal(task.evidence.eventIndex,index);
      assert.equal(task.id,event.id);
      assert.equal(task.start,event.ts);
      assert.equal(task.end,event.ts + event.dur);
    }
    for (const [i,[from,to]] of edges.entries()) for (const [a,b] of edgeEvidence[i]) {
      const start = raw.traceEvents[a], end = raw.traceEvents[b];
      assert.equal(start.ph,'s');
      assert.equal(end.ph,'f');
      assert.equal(start.id,end.id);
      assert.equal(start.bind_id,tasks[from].id);
      assert.equal(end.bind_id,tasks[to].id);
    }
    assert.deepEqual(bind(raw,{rank:rank.rank,source:rank.source,sha256:rank.sha256}),rank);
  }
  console.log(`Rank ${rank.rank}: ${tasks.length} events with source indexes, ${edges.length} trace flow pairs`);
}

const html = read('index.html');
assert(html.indexOf('src="trace-binding.js"') < html.indexOf('src="import.js"'));
assert(read('import.js').includes('CSATraceBinding.bind'));
const nodes = new Map();
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    id, hidden:true, clientWidth:1280, clientHeight:800, textContent:'', innerHTML:'',
    children:[], style:{}, classList:{add(){},remove(){},toggle(){}},
    setAttribute(){}, removeAttribute(){}, addEventListener(){}, focus(){this.focused=true},
    setPointerCapture(){}, getBoundingClientRect(){return {left:0,top:0}},
    getContext(){return new Proxy({}, {get:(ctx,name)=>ctx[name] ?? (()=>({width:20}))})},
    append(...children){this.children.push(...children)}, replaceChildren(){this.children=[]}
  });
  return nodes.get(id);
}
const context = vm.createContext({
  CSA_DATA:ranks, window:{addEventListener(){}}, devicePixelRatio:1,
  innerWidth:1280, innerHeight:800,
  document:{querySelector:node,createElement:tag=>node(tag+nodes.size)},
  SequenceNavigation:{mount:()=>({update(){}})}
});
vm.runInContext(read('analysis.js'), context);
context.CSAAnalysis = context.window.CSAAnalysis;
vm.runInContext(read('view.js'), context);
const chart = node('#chart'), panel = node('#panel');
for (const rank of ranks) {
  node('#fit').onclick();
  node('#rank').onchange({target:{value:String(rank.rank)}});
  const lane = rank.tasks[0].lane;
  const first = rank.rank * 72;
  const row = Math.max(7,(800-110-80)/71);
  const x = 140 + ((rank.tasks[0].start+rank.tasks[0].end)/2) /
    Math.max(...ranks.map(r=>r.end)) * (1280-140-24);
  const y = 110 + (first+lane)*row + rank.rank*164 + (lane >= 24 ? 48 : 0);
  const pointer = {clientX:x,clientY:y,pointerId:1};
  chart.onpointerdown(pointer);
  chart.onpointerup(pointer);
  assert.equal(panel.hidden,false);
  const fields = panel.children.find(child=>child.id.startsWith('dl')).children;
  assert(fields.some(child=>child.textContent === rank.source));
  assert(fields.some(child=>String(child.textContent).startsWith(`traceEvents[${rank.tasks[0].evidence.eventIndex}]`)));
  node('#plus').onclick();
  assert.equal(panel.hidden,false);
  panel.children[0].onclick();
  assert.equal(panel.hidden,true);
  assert(chart.focused);
}
console.log('Catalog entry DOM substitute: both rank selections, raw event evidence, zoom and return passed');
