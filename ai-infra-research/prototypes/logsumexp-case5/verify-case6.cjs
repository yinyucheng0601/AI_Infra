const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = process.argv.includes('--catalog')
  ? '../../patterns/reduction-memory-inspector/case6.html'
  : 'case6.html';
const html = fs.readFileSync(path.join(__dirname, file), 'utf8');
const nodes = new Map();
const document = {getElementById(id) {
  if (!nodes.has(id)) nodes.set(id, {value: '0', querySelector: () => null});
  return nodes.get(id);
}};
const ctx = vm.createContext({document});
const read = code => vm.runInContext(code, ctx);
for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) read(script);
const {DATA, M} = read('({DATA,M})');
assert.match(DATA.sources.test.lines.join('\n'), /shape \{7, 27, 53, 39\}[\s\S]+ACL_FLOAT16[\s\S]+dim_ \{0, 1\}/);
assert.match(DATA.sources.generator.lines.join('\n'), /astype\(np.float16\)[\s\S]+logsumexp\(result,\[0, 1\]\)/);
const kernel = DATA.sources.kernel.lines.join('\n');
const active = kernel.slice(kernel.indexOf('\nclass KernelLogSumExp2 {'));
assert.match(active, /elemPerBlk = BLOCK_SIZE \/ sizeof\(T\)/);
assert.match(active.slice(active.indexOf('void ComputeSum(')), /if constexpr \(std::is_same_v<T, half>\) \{\s*\}\s*else/);
assert.match(active, /if \(outerTailTileLen\) \{\s*Duplicate[^\n]+\n\s*UpdateOuter\(outerTileLen\)/);
assert.equal(M.width, 16);
const mathCoverage = new Uint8Array(390663);
let extra = 0;
let outside = 0;
for (let c = 0; c < 53; c++) {
  for (let outer = 0; outer < 3; outer++) {
    for (let inner = 0; inner < 2; inner++) {
      const g = M.group(c, outer, inner);
      assert.equal(g.requested, (inner === 0 ? 16 : 11) * 7 * 16);
      assert.equal(g.validLanes, outer === 2 ? 7 : 16);
      for (const [index, slot] of g.slots.entries()) {
        const d = outer * 16 + index % 16;
        const span = inner === 0 ? 16 : 11;
        const b = inner * 16 + Math.floor(index / 16) % span;
        const a = Math.floor(index / (16 * span));
        const offset = a * 55809 + b * 2067 + c * 39 + d;
        assert.equal(slot.offset, offset);
        assert.equal(slot.bytes, 2 * offset);
        assert.equal(slot.localBytes, 2 * index);
        assert.equal(slot.consumed, false);
        if (d < 39) mathCoverage[offset]++;
        else extra++;
        if (offset >= mathCoverage.length) outside++;
      }
    }
  }
}
assert(mathCoverage.every(value => value === 1));
assert.equal(extra, 90153);
assert.equal(outside, 9);
nodes.get('row').value = '52';
nodes.get('group').value = '2';
nodes.get('a').value = '6';
nodes.get('b').value = '26';
nodes.get('group').onchange();
nodes.get('gm').onclick({target:{closest:()=>({dataset:{lane:'15'}})}});
assert.match(nodes.get('selection').innerHTML, /x\[6,26,52,47\].+d=32–47.+轴内 d=32–38.+14 B.+超出输入分配区/);
assert.match(nodes.get('ub').innerHTML, /data-lane="15" data-extra="true" aria-pressed="true"/);
assert.match(nodes.get('refs').innerHTML, /#L893-L920/);
console.log(`Case 06 ${file}: ${mathCoverage.length} mathematical inputs, ${extra} extra request slots, ${outside} out-of-allocation request slots, and selection DOM regression passed`);
