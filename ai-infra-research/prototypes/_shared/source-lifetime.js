(function (root) {
  'use strict';

  function bindSourceLifetimes(items, bounds = item => [item.start, item.end]) {
    const intervals = items.map(item => {
      const [start, end] = bounds(item);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
        throw new RangeError('Expected a nonempty source-step interval for ' + item.id);
      }
      return {item, start, end};
    });
    const contains = ({start, end}, step) => start <= step && step < end;
    return {
      at(step) {
        return intervals.filter(interval => contains(interval, step)).map(interval => interval.item);
      },
      locate(id, step) {
        const interval = intervals.find(({item}) => item.id === id);
        if (!interval) return null;
        return {item: interval.item, step: contains(interval, step) ? step : interval.start};
      }
    };
  }

  root.bindSourceLifetimes = bindSourceLifetimes;
  if (typeof module !== 'undefined') module.exports = bindSourceLifetimes;
})(globalThis);
