import assert from 'node:assert/strict'
import {createCollectives} from '../src/data/collectives.mjs'
const {compute,operators,placements,sizes}=createCollectives()
const MiB=2**20
const expected={
  AllReduce:[6,6,6,6],AllGather:[3,3,3,3],ReduceScatter:[3,3,3,3],AlltoAll:[3,3,3,3],
  Broadcast:[8,4,0,0],Reduce:[0,4,4,4],Gather:[0,1,1,1],Scatter:[3,0,0,0],'Send/Recv':[4,0,0,0]
}
const ring=compute()
assert.deepEqual(ring.sites.map(s=>s.npu),[1,4,8,5])
assert.deepEqual(ring.rounds.map(r=>r.events.map(e=>e.chunk).join('')),['ABCD','DABC','CDAB','BCDA','ABCD','DABC'])
assert.deepEqual(ring.rounds.map(r=>r.cells.map(row=>row[0])),[
 [0,3,1<<2,1<<3],[0,0,7,8],[0,0,0,15],[15,0,0,15],[15,15,0,15],[15,15,15,15]
])
assert.ok(ring.rounds.at(-1).cells.flat().every(v=>v===15))
assert.deepEqual([400,800,1600].map(gbps=>compute({gbps}).us.toFixed(3)),['31.457','15.729','7.864'])
assert.equal(ring.rounds[0].us.toFixed(3),'2.621')
assert.deepEqual(compute({mode:'cross'}).sites.map(s=>[s.rack,s.blade,s.npu]),[[1,1,1],[2,3,4],[3,5,7],[4,7,2]])
for(const mode of Object.keys(placements)){
 for(let npu=1;npu<=8;npu++)for(let blade=1;blade<=8;blade++){
   const {sites}=compute({mode,npu,blade})
   assert.equal(new Set(sites.map(s=>[s.rack,s.blade,s.npu].join('/'))).size,4)
   assert.equal(sites[0].npu,npu)
   assert.equal(sites[0].blade,blade)
   assert.ok(sites.every(s=>s.blade<=8&&s.blade>=1&&s.npu<=8&&s.npu>=1))
 }
 for(const size of sizes)for(const op of Object.keys(operators)){
   const c=compute({mode,op,size})
   assert.deepEqual(c.sent,expected[op].map(n=>size*n/4))
   assert.equal(c.total,c.received.reduce((a,b)=>a+b))
   assert.equal(c.total,c.sent.reduce((a,b)=>a+b))
   assert.equal(c.cross,mode==='cross'?c.total:0)
   assert.ok(c.rounds.every(r=>r.events.every(e=>e.from!==e.to)))
 }
}
for(const root of [0,1,2,3]){
 const gather=compute({op:'Gather',root}),scatter=compute({op:'Scatter',root})
 assert.equal(gather.received[root],.75*MiB)
 assert.equal(scatter.sent[root],.75*MiB)
 assert.deepEqual(gather.rounds.at(-1).cells[root],[1,2,4,8])
 assert.ok(scatter.rounds.at(-1).cells.every((row,i)=>row[i]===(1<<root)))
 for(const peer of [0,1,2,3]){
   if(peer===root)assert.throws(()=>compute({op:'Send/Recv',root,peer}))
   else assert.equal(compute({op:'Send/Recv',root,peer}).received[peer],MiB)
 }
}
console.log('PASS 192 placements, 9 schedules, 16 sizes, per-rank bytes, contribution masks, roots and peers')
