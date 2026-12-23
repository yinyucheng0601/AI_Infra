// Included in verify.cjs after an independent reload.
module.exports=async function verifyMTIA(p,dial,assertView){
const assert=require('node:assert/strict'),f=p.frameLocator('#mtia')
assert.equal(await f.locator('.slot').count(),72)
assert.equal(await p.locator('#wafer [data-jump]').count(),0)
await f.locator('.store[data-key=a0]').click()
assert.equal(await f.locator('.slot.covered').count(),2)
await p.click('#routes')
assert.equal(await f.locator('.slot.current').count(),4)
await p.click('#routes')
await p.selectOption('#tiling',{index:2})
await p.selectOption('#tiling',{index:1})
await f.locator('[data-pe="25"]').click()
console.log(await p.innerText('#readout'))
assert.match(await p.innerText('#readout'),/4,1/)
await dial.click()
assert.equal(await p.getAttribute('#wafer','data-view'),'Front')
await f.locator('.m0').click()
await f.locator('[data-pe="25"]').dragTo(f.locator('[data-pe="30"]'))
console.log(await p.innerText('#readout'))
assert.match(await p.innerText('#readout'),/5,0/)
await f.locator('#scope').click()
await f.locator('#scope').click()
await f.locator('#play').click()
await f.locator('#play').click()
await f.locator('.step').last().click()
await require('./pick-model.cjs')(p,'#layers','21')
await require('./pick-model.cjs')(p,'#layers','20')
assert.match(await p.innerText('#readout'),/5,0/)
assert.match(await p.innerText('#readout'),/Compute/)
await dial.click()
assert.equal(await p.getAttribute('#wafer','data-view'),'Side')
await require('./pick-model.cjs')(p,'#layers','30')
assert.equal(await p.inputValue('#layers'),'30')
await dial.click()
assert.equal(await p.getAttribute('#wafer','data-view'),'2.5D')
assert.match(await p.innerText('#readout'),/L30/)
await require('./pick-model.cjs')(p,'#layers','20')
assert.match(await p.innerText('#readout'),/5,0/)
console.log('MTIA layer, click, move, stage and state persistence passed')
for (const mode of ['both','wafer','vertical']){
 if(mode==='vertical'){await p.click('button[data-mode=both]');await p.click('button[data-mode=both]');await p.locator('#divider').dblclick()}
 else await p.click('button[data-mode='+mode+']')
 for(let i=0;i<3;i++){
  await assertView(i)
  await p.click('#wafer .pct')
  for(let j=0;j<2;j++)await p.click('#wafer .zoom button:last-of-type')
  assert.equal(await p.innerText('#wafer .pct'),'400%')
  const box=await p.locator('#wafer').boundingBox()
  const tracked=p.locator(i===1?'#mtia':'#wafer [data-hardware]')
  const anchor=async()=>{let r=await tracked.boundingBox();return {x:r.x+r.width/2,y:r.y+r.height/2}}
  for(const [a,b] of [[.46,.2],[.85,.52],[.48,.8],[.15,.53],[.5,.5]]){
    const x=box.x+box.width*.5,y=box.y+box.height*.5
    const pt=await anchor(),dx=box.x+box.width*a-pt.x,dy=box.y+box.height*b-pt.y
    const k=Math.ceil(Math.max(Math.abs(dx)/box.width,Math.abs(dy)/box.height)*3)
    await p.keyboard.down('Shift')
    for(let j=0;j<k;j++){
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx/k,y+dy/k,{steps:3});await p.mouse.up()
    }
    await p.keyboard.up('Shift')
    const dest=await anchor()
    assert(Math.hypot(dest.x-pt.x-dx,dest.y-pt.y-dy)<8,JSON.stringify({mode,i,pt,dest,dx,dy}))
  }
  if(i===1) {
   const delta=await p.evaluate(()=>{const r=document.querySelector('#mtia').getBoundingClientRect(),s=document.querySelector('[data-front-board]').getBoundingClientRect();return Math.abs(r.left-s.left)+Math.abs(r.bottom-s.bottom)})
   assert(delta<2,'projection offset '+delta)
  }
  await p.click('#wafer .pct')
  console.log('MTIA 400% pan + reset',mode,i)
 }
}
}
