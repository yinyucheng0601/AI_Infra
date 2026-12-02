const assert = require('node:assert/strict');
const { fixture, layouts, access } = require('./model.js');

// Independently enumerate the physical axis order for a complete cache.
function reference(width, layout) {
  const cells = new Map();
  let offset = 0;
  for (let page = 0; page < fixture.blockCount; page += 1) {
    if (layout === 'PA_BSND') {
      for (let row = 0; row < fixture.blockSize; row += 1) {
        for (let col = 0; col < width; col += 1) cells.set([page, row, col].join(), offset++);
      }
    } else {
      const col0 = fixture.alignmentBytes / fixture.elementBytes;
      for (let chunk = 0; chunk < width / col0; chunk += 1) {
        for (let row = 0; row < fixture.blockSize; row += 1) {
          for (let col = 0; col < col0; col += 1) cells.set([page, row, chunk * col0 + col].join(), offset++);
        }
      }
    }
  }
  return cells;
}

let count = 0;
let comparedElements = 0;
for (const [cache, width] of Object.entries(fixture.widths)) {
  for (const layout of layouts) {
    const physical = reference(width, layout);
    const seen = new Set();
    for (const [token, slot] of fixture.cacheIndex.entries()) {
      const result = access(token, cache, layout);
      assert.equal(result.slot, slot);
      if (slot < 0) {
        assert.equal(result.segments.length, 0);
        assert.equal(Object.hasOwn(result, 'page'), false);
      } else {
        const actual = result.segments.flatMap(({ start, end, byteStart, byteEnd }) => {
          assert.equal(byteStart, start * fixture.elementBytes);
          assert.equal(byteEnd, end * fixture.elementBytes);
          return Array.from({ length: end - start }, (_, index) => start + index);
        });
        const expected = Array.from({ length: width }, (_, col) =>
          physical.get([Math.floor(slot / fixture.blockSize), slot % fixture.blockSize, col].join()));
        assert.deepEqual(actual, expected);
        for (const offset of actual) {
          assert.equal(seen.has(offset), false);
          seen.add(offset);
        }
        comparedElements += width;
      }
      count += 1;
    }
  }
}
assert.throws(() => access(-1, 'kr', 'PA_NZ'), RangeError);
assert.throws(() => access(2, 'query', 'PA_NZ'), RangeError);
assert.throws(() => access(2, 'kr', 'BSND'), RangeError);
console.log(JSON.stringify({ cases: count, comparedElements, invalidInputs: 3, status: 'passed' }));
