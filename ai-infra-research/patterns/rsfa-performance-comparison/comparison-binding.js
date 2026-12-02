(function (root) {
  'use strict';

  const validTime = time => Number.isFinite(time) && time > 0;
  const median = row => {
    const times = row.times_ms.slice().sort((a,b) => a-b);
    const middle = Math.floor(times.length / 2);
    return times.length % 2 ? times[middle] : (times[middle-1] + times[middle]) / 2;
  };
  const valid = row => row != null && !row.error &&
    [row.avg_ms,row.min_ms,row.max_ms].every(validTime) &&
    row.min_ms <= row.avg_ms && row.avg_ms <= row.max_ms &&
    Array.isArray(row.times_ms) && row.times_ms.length > 0 && row.times_ms.every(validTime);
  const key = row => JSON.stringify([row.mode,row.case,row.variant]);

  function bind(rows) {
    const index = new Map();
    for (const row of rows) {
      const id = key(row);
      if (index.has(id)) throw new Error('Duplicate performance record: ' + row.id);
      index.set(id,row);
    }
    function compare(r, {reference,metric,threshold}) {
      if (!r || r.variant === reference) return null;
      const b = index.get(key({...r,variant:reference}));
      if (!b || !valid(r) || !valid(b)) return null;
      if (metric !== 'median' && metric !== 'avg_ms') throw new Error('Unsupported duration metric: ' + metric);
      const value = metric === 'median' ? median : row => row.avg_ms;
      const ratio = value(r) / value(b), lo = r.min_ms / b.max_ms, hi = r.max_ms / b.min_ms;
      const gain = 1 - ratio;
      const status = lo <= 1 && hi >= 1 ? '范围跨 1 · 需复测' :
        ratio > 1 ? '退化' : gain >= threshold / 100 ? '采用候选' : '收益低于门槛';
      return {r,b,ratio,lo,hi,gain,status};
    }
    function select({mode,...options}) {
      const candidates = rows.filter(row => row.variant !== options.reference &&
        (mode === 'all' || row.mode === mode));
      const comparisons = [], unavailable = [];
      for (const row of candidates) {
        const comparison = compare(row,options);
        if (comparison) comparisons.push(comparison);
        else unavailable.push(row.id);
      }
      return {comparisons,unavailable};
    }
    return {compare,select};
  }
  const api = {bind,median};
  root.PerformanceComparison = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
