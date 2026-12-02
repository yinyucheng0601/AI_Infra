const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const binding = fs.readFileSync(path.join(root, 'prototypes/_shared/source-lifetime.js'), 'utf8');
const catalog = process.argv.includes('--catalog');
const paths = catalog
  ? ['index.html', 'fused-add.html', 'layer-norm-v4.html'].map(file => 'patterns/rmsnorm-residency-reuse/' + file)
  : ['rmsnorm-performance-investigation', 'fused-add-rmsnorm-independent', 'layernorm-v4-950']
    .map(folder => 'prototypes/' + folder + '/index.html');

function load(file) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  assert(html.includes(binding), file + ' must use the shared binding');
  const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
  scripts.forEach(script => new vm.Script(script));
  const data = JSON.parse(scripts.find(script => script.startsWith('const DATA=')).slice(11, -1));
  const context = vm.createContext({DATA: data});
  const run = script => vm.runInContext(script, context);
  run(binding);
  return {data, run, app: scripts.find(script => script.includes('const $') && !script.startsWith('const DATA='))};
}

function verifyIntervals(items, binder, bounds, source) {
  let checks = 0;
  for (const item of items) {
    const [start, end] = bounds(item);
    const [text, first, last] = source(item);
    const lines = text.split('\n').length;
    assert([first, last].every(line => Number.isInteger(line) && line > 0 && line <= lines), item.id);
    assert(binder.at(start).includes(item), item.id);
    assert(binder.at(end - 1).includes(item), item.id);
    assert(!binder.at(end).includes(item), item.id);
    assert.equal(binder.locate(item.id, end).step, start, item.id);
    checks++;
  }
  return checks;
}

const rms = load(paths[0]);
const constants = rms.app.split('\n').find(line => line.startsWith('const K='));
rms.run(constants + `
  let state = {index:0, mode:'auto'};
  ${rms.app.split('\n').find(line => line.startsWith('function config()'))}
  ${rms.app.slice(rms.app.indexOf('function executionModel()'), rms.app.indexOf('const hardwareColors='))}
  ${rms.app.slice(rms.app.indexOf('function queueLifetimeData()'), rms.app.indexOf('function destroyQueueOverview()'))}
  const queueBounds = t => [t.allocTick, t.freeTick];
`);
let rmsCount = 0;
for (const [index, config] of rms.data.cases.entries()) {
  if (config.dtype !== 'fp32') continue;
  for (const mode of ['full', 'split']) {
    const id = mode === 'full' ? 'row_resident_1pass' : 'row_split_2pass';
    if (!config.alternatives.some(item => item.template === id && item.feasible)) continue;
    rms.run(`state = {index:${index}, mode:'${mode}'}; var queue = queueLifetimeData();`);
    const items = rms.run('queue.tensors');
    rmsCount += verifyIntervals(items, rms.run('bindSourceLifetimes(queue.tensors, queueBounds)'),
      item => [item.allocTick, item.freeTick],
      item => [rms.data.sources[item.srcFile].text, item.srcLineStart, item.srcLineEnd]);
  }
}

const fused = load(paths[1]);
fused.run(`
  let ci = 0, step = 0;
  const current = () => DATA.cases[ci];
  ${fused.app.split('\n').find(line => line.startsWith('function sourceLink('))}
  ${fused.app.split('\n').find(line => line.startsWith('function handoff('))}
`);
let fusedCount = 0;
for (const [index, item] of fused.data.cases.entries()) {
  fused.run(`ci = ${index};`);
  const bind = fused.run('bindSourceLifetimes(current().life)');
  fusedCount += verifyIntervals(item.life, bind, life => [life.start, life.end],
    life => [fused.data.sources.kernel.text, life.line, life.endLine]);
  for (const [step, event] of item.events.entries()) {
    const payload = fused.run(`step = ${step}; handoff('review')`);
    assert.deepEqual(payload.intervals, bind.at(step));
    assert(payload.source.endsWith('#L' + event.line));
  }
}

const layer = load(paths[2]);
layer.run(`
  let caseIndex = 0, step = 0;
  const current = () => DATA.cases[caseIndex];
  ${layer.app.split('\n').find(line => line.startsWith('const living ='))}
`);
let layerCount = 0;
for (const [index, item] of layer.data.cases.entries()) {
  layer.run(`caseIndex = ${index};`);
  const bind = layer.run('bindSourceLifetimes(current().life)');
  layerCount += verifyIntervals(item.life, bind, life => [life.start, life.end],
    life => [layer.data.sources[life.ref.file], life.ref.line, life.ref.end]);
  item.events.forEach((_, step) => assert.deepEqual(layer.run(`step = ${step}; living()`), bind.at(step)));
}
assert(rmsCount > 0 && fusedCount > 0 && layerCount > 0);
console.log(`Source lifetime checks passed on ${catalog ? 'catalog' : 'prototype'} HTML: ${rmsCount} RMSNorm, ${fusedCount} Fused Add and ${layerCount} LayerNormV4 intervals.`);
