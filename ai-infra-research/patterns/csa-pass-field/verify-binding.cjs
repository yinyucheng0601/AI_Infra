const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {bindPass} = require('./pass-binding.js');
const evidence = require('./pass-evidence.json');
const artifact = require('./artifact-manifest.json');

const filename = path.join(__dirname,'index.html');
const html = readFileSync(filename,'utf8');
const sha = createHash('sha256').update(html).digest('hex');
assert.equal(evidence.htmlSha256,sha);
assert.equal(artifact.htmlSha256,sha);
assert.equal(evidence.runId,artifact.runId);
assert.match(html,/data-csa-pass-field-bundle/);
const cases = ['qk_pv','csa_merge_pack_publish'];
assert.deepEqual(Object.keys(evidence.cases),cases);
for (const callable of cases) {
  assert(html.includes(callable));
  const stages = evidence.cases[callable].stages;
  assert.equal(stages.length,51);
  for (const [i,stage] of stages.entries()) {
    const pass = i+1;
    const bound = bindPass(evidence,{callable,pass});
    assert.equal(bound.stage,stage);
    assert.equal(bound.entry.split('#')[0],'index.html');
    const params = new URLSearchParams(bound.entry.split('#')[1]);
    assert.deepEqual([...params],[['view','compile'],['callable',callable],['pass',String(pass)]]);
    assert.match(stage.before.sha256,/^[a-f0-9]{64}$/);
    assert.match(stage.after.sha256,/^[a-f0-9]{64}$/);
    if (i) assert.deepEqual(stage.before,stages[i-1].after);
  }
}
const qk = bindPass(evidence,{callable:cases[0],pass:35});
const merge = bindPass(evidence,{callable:cases[1],pass:35});
assert.equal(qk.stage.name,'MemoryReuse');
assert.equal(merge.stage.name,'MemoryReuse');
assert.deepEqual(qk.stage.after,merge.stage.after);
assert(qk.stage.affectedObjectIds.includes('kernel.aic'));
assert(!qk.stage.affectedObjectIds.includes('op.merge'));
assert(merge.stage.affectedObjectIds.includes('op.merge'));
assert(!merge.stage.affectedObjectIds.includes('kernel.aic'));
assert(qk.stage.sourceRefs.length > 0 && merge.stage.sourceRefs.length > 0);
assert.notDeepEqual(qk.stage.sourceRefs,merge.stage.sourceRefs);
assert.throws(()=>bindPass(evidence,{callable:'csa_cache_writeback',pass:35}),/not bundled/);
assert.throws(()=>bindPass(evidence,{callable:cases[0],pass:52}),/not available/);
console.log('CSA Pass Field: 102 callable/pass bindings, snapshot continuity, HTML fingerprint and P35 source isolation passed');
