const assert=require('node:assert/strict')
const cfg=require('./config.json')
const m=require('./state.js')(cfg)
assert.equal(m.layers.length,43)
assert.equal(cfg.compress_ratios[43],0)
for(const l of m.layers){
  assert.equal(l.type,l.id<2?'SWA':l.id%2?'HCA':'CSA')
  assert.equal(l.hash,l.id<3)
  for(const p of [0,3,6,7,126,127,128,129,2050,2051,4095]){
    const s=m.snapshot(l,p),t=m.trackPosition(s,0)
    assert.equal(t.local,p<=127)
    assert.equal(s.slot,p%128)
    assert.equal(s.count,l.r?Math.floor((p+1)/l.r):0)
    assert.equal(s.attention.length,Math.min(p+1,128)+Math.min(l.r===4?512:Infinity,s.count))
    assert.equal(new Set(s.attention).size,s.attention.length)
    assert.equal(s.route.scores.length,6)
    assert(Math.abs(s.route.scores.reduce((n,e)=>n+e.w,0)-1.5)<1e-9)
    if(l.r===4)assert.deepEqual(s.index.dims,[8,256])
    else assert.equal(s.index,null)
  }
}
const check=(t,pos)=>m.pair(t,[2,3],pos).rows
const [c,h]=check(127,0)
assert.strictEqual(c.steps[0].after,c.steps[1].before)
assert.deepEqual(c.tracking[2].groups.filter(g=>g.read).map(g=>g.id),[0,1])
assert.deepEqual(h.tracking[2].groups.filter(g=>g.read).map(g=>g.id),[0])
assert.deepEqual(h.states.map(s=>s.rest),[127,0,1])
assert.equal(h.states[2].evict,0)
assert.deepEqual(h.states[2].attention,[...Array.from({length:127},(_,i)=>i+1),0,128])
const [{states:ss}]=check(6,0)
assert.deepEqual(ss[2].created,[0,7])
assert.deepEqual(ss[1].main.cur,[4,5,6])
assert.deepEqual(ss[2].main.prev,[4,5,6,7])
assert.notStrictEqual(ss[2].main,ss[2].index)
assert.deepEqual(ss[2].main.dims,[8,1024])
const [{states:[,a,b]}]=check(2050,1868)
assert.deepEqual([a.count,b.count,a.read.length,b.read.length],[512,513,512,512])
assert.deepEqual(b.dropped,[467])
assert(b.hit.has(468)&&!b.hit.has(467))
assert.equal(b.scores[467],Math.min(...b.scores))
assert.deepEqual(b.scores,check(2050,0)[0].states[2].scores)
console.log('43 layers, 3 boundaries, shared snapshots, provenance, attention slots and synthetic ranking OK')
for(const p of [127,128,129,255,256]){
  for(const id of [2,3]){
    const normal=m.snapshot(m.layers[id],p),test=m.snapshot(m.layers[id],p,true)
    if(id!==2||p<128||p>=256){assert.deepEqual(test,normal);continue}
    assert.equal(test.fault.first,p===128)
    assert.equal(test.local.find(x=>x.slot===0).pos,0)
    assert.equal(m.trackPosition(test,128).local,false)
    assert.equal(m.trackPosition(test,0).local,true)
    assert.deepEqual(test.attention,normal.attention)
    assert.equal(test.local.filter((cell,i)=>cell.pos!==normal.local[i].pos).length,1)
  }
}

const trace=m.slowTrace
assert.equal(trace.first.p,2051)
assert.equal(trace.previous.total,12)
assert.equal(trace.first.total,36)
assert(trace.rows.filter(t=>t.p<trace.first.p).every(t=>t.total<=trace.limitMs))
assert.equal(trace.first.total-trace.previous.total,trace.first.wait)
assert.equal(trace.lookup(2052).total,trace.previous.total)
