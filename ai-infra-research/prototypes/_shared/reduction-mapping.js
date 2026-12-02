(function (root) {
  'use strict';

  // This fixed KernelLogSumExp2 adapter handles [A,B,C,D] reduced over [0,1].
  function bindReduction({shape, elementBytes, blockBytes, innerTile, hasComputeSum}) {
    const [as, bs, cs, ds] = shape;
    const total = as * bs * cs * ds;
    const width = blockBytes / elementBytes;
    const offset = (a, b, c, d) => ((a * bs + b) * cs + c) * ds + d;
    const decode = n => n < 0 || n >= total ? null :
      [Math.floor(n / (bs * cs * ds)), Math.floor(n / (cs * ds)) % bs, Math.floor(n / ds) % cs, n % ds];

    function group(c, outer, inner) {
      const b0 = inner * innerTile;
      const L = Math.min(innerTile, bs - b0);
      const d0 = outer * width;
      const validLanes = Math.min(width, ds - d0);
      if (!Number.isInteger(c) || c < 0 || c >= cs ||
          !Number.isInteger(outer) || outer < 0 || validLanes <= 0 ||
          !Number.isInteger(inner) || inner < 0 || L <= 0) {
        throw new RangeError('Invalid reduction group');
      }
      const src = [[d0, d0 + width - 1, 0, 1, ds], [c, c, 0, 1, cs],
        [b0, b0 + L - 1, 0, 1, bs], [0, as - 1, 0, 1, as]];
      const dst = [[0, width - 1, 0, 1, width], [0, 0, 0, 1, 1],
        [0, L - 1, 0, 1, L], [0, as - 1, 0, 1, as]];
      const slots = [];
      for (let a = 0; a < as; a++) {
        for (let b = b0; b < b0 + L; b++) {
          for (let lane = 0; lane < width; lane++) {
            const d = d0 + lane;
            const n = offset(a, b, c, d);
            const work = a * L + b - b0;
            const local = work * width + lane;
            const legalCoordinate = d < ds;
            slots.push({a, b, c, d, lane, offset: n, bytes: n * elementBytes, local,
              localBytes: local * elementBytes, work, consumed: hasComputeSum && legalCoordinate,
              legalCoordinate, inAllocation: n < total, alias: decode(n)});
          }
        }
      }
      const computeLen = as * L;
      return {id: `c${c}/d${d0}/b${b0}`, c, outer, inner, b0, L, d0, validLanes, src, dst,
        slots, computeLen, repeat: Math.ceil(computeLen / width), requested: computeLen * width,
        writtenBytes: computeLen * width * elementBytes, yOffset: c * ds + d0};
    }
    return {shape, width, offset, decode, group};
  }

  root.bindReduction = bindReduction;
  if (typeof module !== 'undefined') module.exports = bindReduction;
})(globalThis);
