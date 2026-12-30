import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {product,silicon,a5,reference,configurations,planes,portsPerRack,sources} from '../src/data/specifications.mjs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
assert.deepEqual(configurations.map(c=>[c.compute,c.fabric,c.npu,c.uplinks]),[
  [1,0,64,0],[4,1,256,512],[16,4,1024,null],[16,2,1024,2048]])
for(const c of configurations){
  assert.ok(sources[c.source])
  assert.equal(c.perRack,64)
}
import {layout as g} from '../src/data/layout.mjs'
const npu=g.slots.filter(b=>b.kind==='NPU'),cpu=g.slots.filter(b=>b.kind==='CPU')
assert.equal(npu.length*g.npuCount,64)
assert.equal(cpu.length*g.cpuCount,16)
assert.equal(cpu.length*g.dimms,192)
assert.equal(g.lanes.length*g.ports,128)
assert.deepEqual(g.slots.map(b=>b.id).join(' '),'C01 C02 C03 C04 N01 N02 N03 N04 N05 N06 N07 N08 C05 C06 C07 C08')
assert.equal(new Set(g.lanes.map(l=>l.x)).size,4)
assert.deepEqual([g.width,g.height,g.depth],[.6,2.25,1.4])
for(const [i,b] of g.slots.entries()){
 if(i)assert.ok(g.slots[i-1].y-b.y>g.bladeHeight)
 if(b.kind==='NPU')assert.ok(Math.abs(b.y-g.switchY)<.36)
}
assert.deepEqual([g.bladeWidth,g.bladeHeight],[.530,.0465])
assert.deepEqual(g.front.map(b=>b.ou),[31,30,29,28,27,26,25,24,23,21,20,19,18,17,16,15,14,13])
assert.deepEqual(g.ioSlots.map(b=>b.ou),[27,13])
assert.equal(g.shelves.length,3)
assert.equal(g.ouCenters.length,44)
assert.equal(g.boards.fabric.contacts.length*g.lanes.length,72)
for(const b of g.front)assert.ok(Math.abs(b.y-g.switchY)+g.bladeHeight/2<g.l1.height/2)
assert.ok(g.travel.compute>0&&g.travel.network<0)
assert.equal(a5.npuPerRack/a5.nodesPerRack,8)
assert.equal(reference.bladesPerRack*reference.npuPerBlade,64)
assert.equal(reference.l2Devices*reference.portsPerL2,configurations[1].uplinks)
assert.equal(planes,8)
assert.equal(portsPerRack,128)
assert.equal(planes*a5.l2PerPlane,a5.fabricRacks*a5.l2PerFabricRack)
assert.equal(planes*a5.l2PerPlane*a5.portsPerL2,configurations[3].uplinks)
assert.equal(product.memoryGB*a5.npuPerRack,6144)
assert.equal(silicon.maxMemoryGB,144)
assert.equal(product.chip,silicon.model)
assert.equal(product.maxMemoryTBps,silicon.maxMemoryTBps)
assert.deepEqual([silicon.aiDie,silicon.ioDie,silicon.memoryModules],[2,2,4])
for(const {cube,vector} of silicon.variants)assert.equal(vector,2*cube)
const base=read('../../atlas-950-explorer/index.html'), copy=read('../index.html')
assert.equal(createHash('sha256').update(base).digest('hex'),'b908a5a69c836c1cc8cf3082d113ed10c766bf315758327dcd848d5d7d452eb1')
const resources=html=>html.split('id="atlas-bundled-resources" type="application/json">')[1].split('</script>')[0]
assert.equal(resources(copy)===resources(base),true,'asset or module drift')
const nav=[...copy.matchAll(/data-view="([^"]+)" data-scene="([^"]+)"(?: data-parent="([^"]+)")?/g)]
const parents=new Map(nav.map(([,key,,parent])=>[key,parent]))
assert.equal(nav.length,17)
assert.deepEqual(nav.filter(m=>m[3]==='rack').map(m=>m[1]),['compute','network'])
assert.equal(parents.get('patch'),'network')
assert.ok(!parents.has('power')&&!parents.has('cooling'))
assert.equal(parents.size,nav.length)
assert.deepEqual(nav.filter(m=>m[3]==='compute').map(m=>m[1]),['npu-blade','cpu-blade'])
assert.equal(parents.get('npu-package'),'npu')
assert.equal(parents.get('ai-core'),'ai-die')
assert.equal(parents.get('ai-die'),'npu-package')
assert.equal(parents.get('npu'),'npu-blade')
assert.equal(parents.get('cpu'),'cpu-blade')
assert.deepEqual(nav.filter(m=>m[3]==='npu-blade').map(m=>m[1]),['npu'])
assert.deepEqual(nav.filter(m=>m[3]==='cpu-blade').map(m=>m[1]),['cpu'])
assert.equal(parents.has('inner')||parents.has('switch-inner'),false)
assert.deepEqual(nav.map(m=>m[2]),['rack','inner','inner','npu','npu-package','ai-die','ai-core','inner','cpu','switch-inner','patch','optical','orthogonal','cluster','communication','operators','trace'])
console.log('PASS · 4 configurations, A5 capacity, 950DT, original hash, unchanged assets and navigation tree')

// Technical appendix 02 — disassembly positions, with a single uniform scale.
const {npu:board,cpu:host,fabric,tray,links}=g.boards
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)
const inside=(p,halfX,halfZ)=>{
  assert.ok(Math.abs(p.x)+halfX<tray.width/2)
  assert.ok(Math.abs(p.z-tray.z)+halfZ<tray.depth/2)
}
assert.deepEqual(board.npus.map(p=>p.id),[1,2,3,4,5,6,7,8])
for(const [i,p] of board.npus.entries()){
  const scale=.1/.428
  close(p.x,[-.642,-.214,.214,.642][i%4]*scale)
  close(p.z,.2195+((i<4?.396:1.610)-1.003)*scale)
  close(p.x,links[i%4].x)
  assert.deepEqual([p.row,p.col],[1+Math.floor(i/4),i%4+1])
  inside(p,.046,.094)
  for(const z of board.braces) assert.ok(Math.abs(p.z-z)>.094+.013)
  const passives=board.resistors.filter(r=>r.chipId===p.id)
  assert.equal(passives.length,18)
  for(const r of passives){
    inside(r,.00272,.0016)
    close(r.z-p.z,r.side*.0587)
    assert.ok(Math.abs(r.x-p.x)+.00272<.046)
    assert.ok(Math.abs(r.z-p.z)-.0016>.051&&Math.abs(r.z-p.z)+.0016<.0665)
  }
}
assert.equal(new Set(board.resistors.map(r=>r.ref)).size,144)
assert.equal(board.resistors[0].ref,'R124')
assert.equal(board.resistors.at(-1).ref,'R267')
assert.equal(new Set(board.edgeCaps.map(p=>p.x+'/'+p.z)).size,22)
for(const p of board.edgeCaps){
  inside(p,.0065,.0065)
  for(const z of [-.07,.22,.58])assert.ok(Math.abs(z-p.z)>.0065+.004)
}
assert.equal(host.cpus.length,2)
assert.equal(host.memory.length,24)
for(const p of host.cpus){
  const bank=host.memory.filter(d=>d.cpu===p.id)
  assert.equal(bank.length,12)
  for(const d of bank){
    inside(d,.0035,.103)
    assert.ok(Math.abs(d.x-p.x)>.049+.0035)
    for(const other of host.memory)if(d!==other)assert.ok(Math.abs(other.x-d.x)>.007)
  }
}
assert.equal(fabric.modules.length,8)
for(const [i,m] of fabric.modules.entries()){
  assert.equal(m.id,npu[i].id)
  close(m.y+g.switchY,npu[i].y)
  assert.ok(Math.abs(m.y)+.0325<fabric.depth/2)
}
console.log('PASS · 8 NPU sites, R124–R267, 22 capacitors, CPU/DIMM clearances, 8 L1 rows')
