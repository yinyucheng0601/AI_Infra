(function (root) {
  'use strict';

  function bindBroadcast(inputShape, outputShape, bytes) {
    if (!Array.isArray(inputShape) || !Array.isArray(outputShape) ||
        inputShape.length !== outputShape.length || !Number.isSafeInteger(bytes) || bytes < 1 ||
        ![...outputShape].every((size, axis) =>
          Number.isSafeInteger(size) && size > 0 &&
          (inputShape[axis] === 1 || inputShape[axis] === size))) {
      throw new RangeError('Expected aligned broadcast shapes and a positive element byte width');
    }
    const input = inputShape.slice();
    const output = outputShape.slice();
    const size = output.reduce((product, dimension) => product * dimension, 1);
    if (!Number.isSafeInteger(size * bytes)) throw new RangeError('Broadcast byte range exceeds safe integers');

    return function mapOutput(position) {
      if (!Number.isSafeInteger(position) || position < 0 || position >= size) {
        throw new RangeError('Output position outside broadcast shape');
      }
      const coords = new Array(output.length);
      let remaining = position;
      for (let axis = output.length - 1; axis >= 0; axis--) {
        coords[axis] = remaining % output[axis];
        remaining = Math.floor(remaining / output[axis]);
      }
      const inputCoords = coords.map((coord, axis) => input[axis] === 1 ? 0 : coord);
      const src = inputCoords.reduce((offset, coord, axis) => offset * input[axis] + coord, 0);
      return {coords, inputCoords, src, srcBytes: src * bytes, dstBytes: position * bytes};
    };
  }

  const api = {bindBroadcast};
  if (typeof module !== 'undefined') module.exports = api;
  root.BroadcastMapping = api;
})(globalThis);
