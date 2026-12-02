(function (root) {
  'use strict';
  const fixture = Object.freeze({
    blockSize: 32, blockCount: 2, dtype: 'BF16', elementBytes: 2, alignmentBytes: 32,
    cacheIndex: Object.freeze([11, 31, 32, 45, -1]),
    widths: Object.freeze({ kv: 512, kr: 64 })
  });
  const layouts = Object.freeze(['PA_BSND', 'PA_NZ']);

  function access(token, cache, layout) {
    if (!Number.isInteger(token) || token < 0 || token >= fixture.cacheIndex.length ||
        !Object.hasOwn(fixture.widths, cache) || !layouts.includes(layout)) {
      throw new RangeError('Unsupported token, cache or layout');
    }
    const slot = fixture.cacheIndex[token];
    const width = fixture.widths[cache];
    if (slot < 0) return { token, cache, layout, slot, width, segments: [] };
    const { blockSize, elementBytes, alignmentBytes } = fixture;
    const page = Math.floor(slot / blockSize);
    const row = slot % blockSize;
    const col0 = alignmentBytes / elementBytes;
    const tiled = layout === 'PA_NZ';
    const count = tiled ? width / col0 : 1;
    const length = tiled ? col0 : width;
    const first = tiled ? page * blockSize * width + row * col0 : slot * width;
    const stride = tiled ? blockSize * col0 : width;
    const segments = Array.from({ length: count }, (_, index) => {
      const start = first + index * stride;
      return { start, end: start + length, byteStart: start * elementBytes,
        byteEnd: (start + length) * elementBytes, column: index * length };
    });
    return { token, cache, layout, slot, width, page, row, col0, stride, segments };
  }

  const api = { fixture, layouts, access };
  if (typeof module !== 'undefined') module.exports = api;
  else root.MlaModel = api;
})(globalThis);
