import assert from 'node:assert/strict'
import {createOperators} from '../src/data/operators.mjs'
import {createCollectives} from '../src/data/collectives.mjs'
const ops=createOperators(createCollectives())
const rows={
  MatMul:[-2,5,-1,0],GELU:[.841,1.954,0,-.159],SiLU:[.731,1.762,0,-.269],
  Add:[2,2,-1,0],RMSNorm:[1.021,1.633,0,-1.225],Softmax:[.237,.644,.087,.032],
  Attention:[.532,.538,-.386,1.316]
}
for(const op of ops.names){
  for(let i=0;i<4;i++){
    const values=Array.from({length:4},(_,j)=>ops.sample(op,i,j).value)
    assert.ok(values.every(Number.isFinite))
    if(!i&&rows[op])assert.deepEqual(values.map(x=>Number(x.toFixed(3))),rows[op],op)
    if(op==='Softmax')assert.ok(Math.abs(values.reduce((a,b)=>a+b)-1)<1e-12)
  }
  assert.ok(ops.path(op).every(s=>s.length>2))
}
const fused=(i,j)=>ops.sample('MatMul + GELU',i,j)
assert.equal(fused(0,0).value.toFixed(3),'-0.045')
assert.equal(fused(1,0).y,-1)
assert.deepEqual(fused(3,2).a,[-2,1,1,0])
assert.deepEqual(ops.sample('Attention',0,0).scores,[0,1.5,2.5,-1])
for(const [t,flops,mib] of [[128,'8.59',1],[512,'34.36',4],[2048,'137.44',16]]){
  for(let rank=0;rank<4;rank++){
    const d=ops.ffn(t,rank,64)
    assert.equal((d.flops/1e9).toFixed(2),flops)
    assert.deepEqual([d.first,d.last,d.k,d.mac],[4096*rank,4096*(rank+1)-1,4032,1048576])
    assert.deepEqual([d.size,d.rows,d.chunk,d.sent,d.total],[mib*2**20,t/4,mib*2**18,mib*1.5*2**20,mib*6*2**20])
    assert.equal(d.rounds.length,6)
    assert.deepEqual(d.rounds.slice(0,3).map((r,k)=>r.cells[k+1][0].value),[4,6,10])
    assert.deepEqual(d.rounds[5].cells[rank].map(c=>c.value),[10,8,12,14])
  }
}
assert.throws(()=>ops.ffn(128,0,65),RangeError)
console.log('PASS · 8 operators × 16 cells, FFN sizes, K ranges, six rounds and final sums')
