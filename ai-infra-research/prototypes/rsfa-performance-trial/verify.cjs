const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

const dir = process.argv.includes('--catalog')
  ? path.resolve(__dirname,'../../patterns/rsfa-performance-comparison')
  : __dirname;
const read = file => fs.readFileSync(path.join(dir,file),'utf8');
const rawText = read('source/ablation_raw_data.json');
const raw = JSON.parse(rawText);
const manifest = JSON.parse(read('source-manifest.json'));
assert.equal(createHash('sha256').update(rawText).digest('hex'),manifest.files['ablation_raw_data.json']);
const nodes = new Map();
const defaults = {metric:'avg_ms',reference:'baseline',mode:'all',threshold:'1'};
function element(id) {
  return {id,value:defaults[id]??'',hidden:true,children:[],style:{},attrs:{},
    classList:{add(){},remove(){}},append(...children){this.children.push(...children)},
    replaceChildren(){this.children=[]},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]},
    addEventListener(){},querySelector(){return element('child')},querySelectorAll(){return []},
    getBoundingClientRect(){return {left:0,top:0,width:1280,height:800}}};
}
const get = id => {
  if (!nodes.has(id)) nodes.set(id,element(id));
  return nodes.get(id);
};
const ctx = vm.createContext({window:{addEventListener(){}},setTimeout(){},
  document:{getElementById:get,createElementNS:(_,tag)=>element(tag),addEventListener(){}}});
const run = text => vm.runInContext(text,ctx);
const entry = read('index.html');
const appFiles = [...entry.matchAll(/<script src="([^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(appFiles,['model.js','comparison-binding.js','app.js']);
for (const file of appFiles) run(read(file));
const model = ctx.window.MODEL;
assert.equal(model.revision,manifest.revision);
assert.equal(model.timestamp,raw.timestamp);
assert.equal(model.rows.length,30);
for (const row of model.rows) {
  const {mode,variant,case:caseId,id,...record} = row;
  assert.equal(id,`${mode}/${variant}/${caseId}`);
  assert.deepEqual(JSON.parse(JSON.stringify(record)),raw[mode][variant][caseId]);
}

for (const [mode,expected] of [['non_causal',6],['causal',12]]) {
  get('mode').value=mode;
  get('mode').onchange();
  const rows = run('visible()');
  assert.equal(rows.length,expected);
  for (const {r,b,ratio,lo,hi} of rows) {
    const measured=raw[mode][r.variant][r.case],baseline=raw[mode].baseline[r.case];
    assert.equal(b.id,`${mode}/baseline/${r.case}`);
    assert.equal(ratio,measured.avg_ms/baseline.avg_ms);
    assert.equal(lo,Math.min(...measured.times_ms)/Math.max(...baseline.times_ms));
    assert.equal(hi,Math.max(...measured.times_ms)/Math.min(...baseline.times_ms));
  }
  const row = rows[0];
  get('scene').children.find(node=>node.attrs['data-id']===row.r.id).onclick();
  const evidence=JSON.parse(get('preview').textContent);
  assert.equal(evidence.comparison.r.id,row.r.id);
  assert.equal(evidence.comparison.b.id,row.b.id);
  const transform=get('scene').attrs.transform;
  get('sourceToggle').onclick();
  assert.equal(JSON.parse(get('rawRecord').textContent).id,row.r.id);
  get('closeSource').onclick();
  assert.equal(get('scene').attrs.transform,transform);
  assert.equal(JSON.parse(get('preview').textContent).selected_id,row.r.id);
}
get('metric').value='median';
get('metric').onchange();
const medianRow=JSON.parse(get('preview').textContent).comparison;
const middle=record=>record.times_ms.slice().sort((a,b)=>a-b).slice(9,11).reduce((a,b)=>a+b)/2;
assert.equal(medianRow.ratio,middle(medianRow.r)/middle(medianRow.b));
get('mode').value='non_causal';
get('reference').value='fused_split';
get('mode').onchange();
assert.equal(run('comparisons().unavailable.length'),12);
assert.equal(JSON.parse(get('preview').textContent).comparison,null);
assert.match(get('details').textContent,/无可比记录/);
get('auditToggle').onclick();
console.log('RSFA: 30 raw records, 600 samples, both cohorts, median, missing baseline, evidence and return passed');
