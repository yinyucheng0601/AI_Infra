(function (root) {
  'use strict';
  const logicalId = name => String(name).match(/\((r\d+t\d+)\)/)?.[1];

  function bind(raw, {source, rank = 0, sha256} = {}) {
    const events = Array.isArray(raw) ? raw : raw?.traceEvents;
    if (!Array.isArray(events)) throw new Error('请选择包含 traceEvents 的 Chrome Trace JSON。');
    const workers = new Set(events.filter(e => e.ph === 'M' && e.name === 'process_name' &&
      e.args?.name === 'Worker View').map(e => e.pid));
    const tracks = events.filter(e => e.ph === 'M' && e.name === 'thread_name' &&
      /^AI[CV]_/.test(e.args?.name) && (!workers.size || workers.has(e.pid)));
    const processes = new Set(tracks.map(e => e.pid));
    if (processes.size !== 1) throw new Error('每份 Trace 需要一组可识别的 AIC/AIV Worker 泳道。');
    const [pid] = processes;
    const names = new Map(tracks.map(e => [e.tid, e.args.name]));
    const tids = [...names.keys()].sort((a, b) => a - b);
    const lanes = tids.map(tid => names.get(tid));
    const laneByTid = new Map(tids.map((tid, i) => [tid, i]));
    const ids = new Map(), groups = {}, tasks = [];
    const sourceEvents = [];
    events.forEach((e, eventIndex) => {
      if (e.pid !== pid || e.ph !== 'X' || !laneByTid.has(e.tid)) return;
      if (!Number.isFinite(e.ts) || !Number.isFinite(e.dur) || e.dur < 0 ||
          !Number.isFinite(e.ts + e.dur)) throw new Error('任务时间或持续时间无效。');
      const index = tasks.length;
      if (e.id != null) {
        if (ids.has(e.id)) throw new Error('Worker 的原始事件 ID 重复。');
        ids.set(e.id, index);
      }
      tasks.push({id:e.id, lane:laneByTid.get(e.tid), name:String(e.name || 'Task'),
        start:e.ts, end:e.ts + e.dur, task:String(e.args?.taskId ?? ''),
        evidence:{eventIndex, pid, tid:e.tid, ts:e.ts, dur:e.dur}});
      sourceEvents.push(e);
      const key = logicalId(e.name);
      if (key) (groups[key] ??= []).push(index);
    });
    if (!tasks.length) throw new Error('文件中没有可显示的核心执行记录。');
    const originUs = tasks.reduce((min, task) => Math.min(min, task.start), 0);
    for (const task of tasks) {
      task.start -= originUs;
      task.end -= originUs;
    }
    const logical = new Set();
    for (const e of sourceEvents) {
      const from = logicalId(e.name);
      if (!from) continue;
      for (const to of String(e.args?.['fanout-hint'] || '').match(/r\d+t\d+/g) || []) {
        if (groups[to]) logical.add(`${from}:${to}`);
      }
    }
    const pending = new Map(), pairs = new Map();
    let unresolved = 0;
    events.forEach((e, index) => {
      if (e.pid !== pid || (e.ph !== 's' && e.ph !== 'f') || e.id == null) return;
      const key = JSON.stringify([e.cat, e.id]);
      if (e.ph === 's') pending.set(key, {event:e, index});
      if (e.ph !== 'f' || !pending.has(key)) return;
      const start = pending.get(key);
      pending.delete(key);
      const from = ids.get(start.event.bind_id), to = ids.get(e.bind_id);
      if (from === undefined || to === undefined) {
        unresolved++;
      } else if (from !== to) {
        const id = `${from}:${to}`;
        const pair = pairs.get(id) || {from, to, refs:[]};
        pair.refs.push([start.index, index]);
        pairs.set(id, pair);
      }
    });
    const sorted = [...pairs.values()].sort((a, b) => a.from-b.from || a.to-b.to);
    return {rank, lanes, tasks, groups, logical:[...logical].sort().map(key => key.split(':')),
      edges:sorted.map(({from,to}) => [from,to]), edgeEvidence:sorted.map(pair => pair.refs),
      end:Math.max(1, tasks.reduce((max,t) => Math.max(max,t.end), 0)), source, sha256, unresolved, originUs};
  }

  const api = {bind};
  if (typeof module !== 'undefined') module.exports = api;
  root.CSATraceBinding = api;
})(globalThis);
