import assert from 'node:assert/strict'
import {configurations} from '../src/data/specifications.mjs'
import {createFabric} from '../src/data/optical.mjs'

const {pair,source,l1,l2}=createFabric(configurations)
for(const [mode,racks,cabinets,devices] of [
  ['reference',4,1,4],['cloud',16,2,8],['split',16,2,8],['product',16,4,4]
]){
  const routes=new Set(),ends=new Set()
  for(let rack=1;rack<=racks;rack++)for(let lane=1;lane<=4;lane++)for(let port=1;port<=32;port++){
    const e=pair(mode,rack,lane,port),a=l1(port),b=l2(e.peer)
    assert.equal(a.row+16*(a.col-1),port)
    assert.equal(e.plane,(lane-1)*2+a.col)
    assert.equal(e.pic,Math.ceil(port/4))
    assert.equal(e.sub,port-4*(e.pic-1))
    assert.equal(e.half,e.sub<3?0:1)
    assert.equal(e.row%2,port%2)
    assert.equal(e.row,b.row)
    assert.equal(e.column,b.col)
    assert.equal(Math.ceil(e.row/2),Math.ceil(a.row/4))
    assert.ok(e.cabinet>=1&&e.cabinet<=cabinets)
    assert.ok(e.device>=1&&e.device<=devices)
    assert.ok(e.peer>=1&&e.peer<=128)
    assert.deepEqual(source(mode,e.cabinet,e.device,e.peer),e)
    if(port%4===1){
      const other=pair(mode,rack,lane,port+2)
      assert.equal(other.peer,e.peer)
      if(mode==='split'){
        assert.equal(other.device,e.device)
        assert.equal(other.cabinet,e.cabinet+1)
      }else{
        assert.equal(other.cabinet,e.cabinet)
        assert.equal(other.device,e.device+1)
      }
    }
    routes.add(e.number)
    ends.add([e.cabinet,e.device,e.peer].join('/'))
  }
  assert.equal(routes.size,racks*128)
  assert.equal(ends.size,cabinets*devices*128)
  assert.equal(Math.min(...routes),64*racks+1)
  assert.equal(Math.max(...routes),192*racks)
  console.log(mode,ends.size,'unique uplinks, all reverse lookups matched')
}
for(const [mode,r,l,p,expected] of [
  ['reference',1,1,1,[257,1,1,1,1]],['reference',1,1,3,[259,1,1,2,1]],
  ['reference',1,1,17,[273,2,1,3,1]],['reference',4,4,32,[768,8,1,4,128]],
  ['split',16,4,17,[3057,8,1,8,121]],['split',16,4,19,[3059,8,2,8,121]],
  ['cloud',16,4,17,[3057,8,2,7,121]],['product',16,4,32,[3072,8,4,4,128]]
]){
  const e=pair(mode,r,l,p)
  assert.deepEqual([e.number,e.plane,e.cabinet,e.device,e.peer],expected)
}
for(const args of [['reference',5,1,1],['cloud',1,5,1],['single',1,1,1],['split',1,1,0],['reference',1,1,33]]){
  assert.throws(()=>pair(...args),RangeError)
}
