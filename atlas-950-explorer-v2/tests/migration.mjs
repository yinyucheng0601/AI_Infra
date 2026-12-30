import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createFleet} from '../src/data/fleet.mjs'
import {createTrace} from '../src/data/trace.mjs'
import {createCollectives} from '../src/data/collectives.mjs'
const trace=createTrace(),data=trace.run(),t=data.tokens[0],job=t.tasks[0]
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b)
assert.deepEqual(data.counts,[[1,3,1,7],[7,1,2,2],[3,5,2,2],[3,3,2,4]])
assert.deepEqual(t.tasks.map(a=>a.id),[300,35,222,335,328,115])
assert.deepEqual([job.send,job.receive,job.compute],[5,0,1])
close(t.x[0],-.515625)
close(t.norm[0],-1.150329)
close(t.logits[0],-.666757)
close(job.weight,.258363)
close(t.combined[0],-.02351147,1e-8)
close(t.shared.out[0],-.00056333,1e-8)
close(t.result[0],-.02407480,1e-8)
for(const d of [data,trace.run({0:1,2:-2,6:0})]){
  for(const row of d.tokens){
    close(row.tasks.reduce((n,a)=>n+a.weight,0),1.5)
    assert.ok(row.result.every(Number.isFinite))
  }
  for(let r=0;r<4;r++){
    const inbound=d.jobs.filter(j=>j.to===r)
    assert.equal(new Set(inbound.map(j=>j.compute)).size,inbound.length)
    assert.equal(new Set(inbound.map(j=>j.receive)).size,inbound.length)
    assert.equal(new Set(d.jobs.filter(j=>j.from===r).map(j=>j.send)).size,12)
  }
  let sum=0
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)sum+=trace.traffic(d,8,i,j).direct
  assert.equal(sum,trace.traffic(d,8,0,0).total)
}
const traffic=trace.traffic(data,8,0,3)
assert.deepEqual(traffic.group,[48,2560,160,2560])
assert.deepEqual(traffic.pair,[4,448,28,192])
assert.equal(traffic.direct,672)
assert.equal(traffic.total,5328)
const comm=createCollectives()
for(const [count,kib] of [[8,400],[128,6400],[1024,51200],[4096,204800]]){
  const {one,ring,size}=trace.traffic(data,count,0,3)
  assert.equal(one,kib*1024)
  for(const mode of Object.keys(comm.placements)){
    const model=comm.compute({size,mode})
    assert.equal(model.total,ring)
    assert.deepEqual(model.sites,comm.locate(mode))
    assert.equal(model.total,model.received.reduce((a,b)=>a+b))
  }
}
close(trace.guide().before,8.904950)
const fleet=createFleet()
assert.deepEqual(fleet.catalog.map(c=>c.total),[64,128,256,512,1024,1024,8192,128,128,32,64,96,768,32,64,16,256])
assert.equal(fleet.direct.length,120)
assert.equal(fleet.direct.filter(([i,j])=>i<8&&j>=8).length,64)
assert.equal(fleet.samples(1,true,.35,1.68).latency.toFixed(2),'0.68')
assert.equal(fleet.samples(257,false,3,800).u,84.6)
assert.equal(fleet.samples(1,true,.35,1.68).u,58.3)
assert.equal(fleet.peak('FP16',36,1024).us.toFixed(4),'4.4187')
assert.equal(fleet.peak('FP16',36,8192).us.toFixed(4),'2262.3696')
const cpu=JSON.parse(readFileSync(new URL('../src/data/cpu-sample.json',import.meta.url)))
assert.equal(Object.keys(cpu.steps).length,16)
console.log('PASS · MoE routing, editable inputs, totals, Ring handoff, 17 configurations, links, Cube peaks and CPU reference')
