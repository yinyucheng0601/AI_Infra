// Exercise the composed view itself. Passing the separate MTIA page alone
// does not establish that the original routes are present in the stack.
const assert=require('node:assert/strict')
// Compare both basis vectors in the rendered SVG, independent of each
// plate's size. A matching long edge alone missed the old MTIA shear.
async function checkParallel(p){
 const vectors=await p.evaluate(()=>{
  function axes(n){
   const m=n.getScreenCTM()
   const pts=n.points?Array.from(n.points):[new DOMPoint(),new DOMPoint(1,0),null,new DOMPoint(0,1)]
   const [o,x,,y]=pts.map(pt=>pt?.matrixTransform(m))
   return [x,y].map(q=>Math.atan2(q.y-o.y,q.x-o.x)*180/Math.PI)
  }
  const selectors=['[data-operand] rect','[data-buffer] rect','[data-rank] [data-block-face]']
  if(document.querySelector('#mt-plane'))selectors.push('#mt-plane [data-mt="a0"] rect','#mt-plane [data-mt="p10"] rect','[data-pe-unit] rect')
  else selectors.push('[data-trace-face]','[data-engine-face]','[data-face]')
  return selectors.map(k=>axes(document.querySelector(k)))
 })
 for(const axis of vectors.slice(1))for(let i=0;i<2;i++)
  assert(Math.abs(axis[i]-vectors[0][i])<.01,JSON.stringify(vectors))
}
async function hover(p,selector,expected){
 await p.locator(selector).first().hover()
 await p.locator('#tip.card').waitFor()
 const tip=await p.locator('#tip').innerText()
 for(const s of expected)assert(tip.includes(s),tip+' missing '+s)
 const b=await p.locator('#tip').boundingBox()
 const pane=await p.locator('#wafer').boundingBox()
 assert(b.x>=pane.x&&b.y>=pane.y&&b.x+b.width<=pane.x+pane.width&&b.y+b.height<=pane.y+pane.height)
}
module.exports=async function verifyPlanes(p,assertView){
 const action=k=>p.click('[data-action="'+k+'"]')
 const plane=p.locator('#mt-plane')
 const select=k=>plane.locator('[data-mt="'+k+'"]').click()
 const selected=async k=>assert.equal(await plane.locator('[data-mt="'+k+'"]').getAttribute('aria-pressed'),'true')
 const checkStack=async()=>{
  await checkParallel(p)
  const plates=await p.locator('[data-plane]').evaluateAll(nodes=>nodes.map(n=>{
   const r=n.getBoundingClientRect()
   return {kind:n.dataset.plane,y:r.top,b:r.bottom}
  }))
  assert.deepEqual(plates.map(t=>t.kind),['tensor','rank','chip','core'])
  assert(plates[0].y<plates[1].y&&plates[1].y<plates[2].y&&plates[2].y<plates[3].y,JSON.stringify(plates))
  // Compare the occupied faces in projected-normal coordinates, excluding
  // the expansion leaders which deliberately span the gutters.
  const gaps=await p.evaluate(()=>{
   const first=document.querySelector('[data-block-face]').points
   const slope=(first[1].y-first[0].y)/(first[1].x-first[0].x)
   const limits=['[data-buffer] rect','[data-block-face]','[data-mt] rect,[data-trace-face],[data-engine-face]','[data-pe-unit] rect,[data-face]'].map(sel=>{
    const vals=Array.from(document.querySelectorAll(sel)).flatMap(n=>{
     const {x,y,width:w,height:h}=n.getBBox()
     const corners=n.points?Array.from(n.points):[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(k=>new DOMPoint(...k))
     return corners.map(q=>{const a=q.matrixTransform(n.getScreenCTM());return a.y-slope*a.x})
    })
    return [Math.min(...vals),Math.max(...vals)]
   })
   return limits.slice(1).map(([m],i)=>m-limits[i][1])
  })
  assert(gaps.every(g=>Number.isFinite(g)&&g>0),'plane gaps '+gaps)
  assert.equal(await p.getAttribute('[data-rank-link]','data-rank-link'),await p.getAttribute('[data-expands]','data-expands'))
  if(!await plane.count()){
   assert.equal(await p.locator('[data-kind=aic]').count(),24)
   assert.equal(await p.locator('[data-kind=aiv]').count(),48)
   assert.equal(await p.locator('[data-chip-flow]').count(),4)
   return
  }
  assert.equal(await p.locator('[data-pe-unit]').count(),8)
  assert.equal(await p.locator('[data-unit]').count(),0)
  assert.equal(await plane.locator('[data-mt^=p]').count(),72)
  assert.equal(await plane.locator('[data-tip^=Router]').count(),16)
  assert.equal(await plane.locator('[data-tip^=HBM]').count(),6)
  assert.equal(await plane.locator('[data-route]').count(),2)
 }
 assert.deepEqual(await p.locator('[data-plane]').evaluateAll(ns=>ns.map(n=>n.dataset.plane)),['tensor','rank','chip','core'])
 await hover(p,'[data-rank-tag="0"]',['Rank 0','24 AIC','48 AIV','886.04'])
 await hover(p,'[data-rank-tag="1"]',['Rank 1','948.22'])
 await checkStack()
 await hover(p,'[data-trace-core="6"]',['Core ID 6','384.74','8589934645'])
 await action('trace/6')
 await action('block/1/14')
 assert.equal(await p.getAttribute('[data-plane=chip]','data-task'),'R1 / B14')
 assert.equal(await p.getAttribute('[data-core]','data-core'),'14')
 await action('block/0/6')
 await p.click('#position-trigger');await p.click('[data-depth=chip]')
 assert.equal(await p.locator('[data-plane]').count(),1)
 await action('unit/vector')
 await p.click('#overview')
 await p.click('[data-unit=cube]')
 assert.equal(await p.locator('[data-rank]').count(),2)
 assert.equal(await p.locator('[data-core="6"]').count(),1)
 // Sample the actual shader under the four corners of each projected SVG
 // face. A rotated WebGL surface can otherwise pass the SVG-only checks.
 const shader=await p.evaluate(()=>{
  if(!wafer.classList.contains('lit'))return 'SVG'
  material.render()
  const copy=document.createElement('canvas')
  copy.width=litCanvas.width;copy.height=litCanvas.height
  const ctx=copy.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(litCanvas,0,0)
  const bbox=litCanvas.getBoundingClientRect()
  for(const n of document.querySelectorAll('[data-core="6"] [data-face],[data-block-face],[data-trace-face]')){
   const [o,x,,y]=Array.from(n.points,pt=>pt.matrixTransform(n.getScreenCTM()))
   const expected=n.closest("[data-hue]").dataset.hue.slice(1).match(/../g).map(pair=>parseInt(pair,16))
   for(const u of [.22,.78])for(const v of [.22,.78]){
    const a=o.x+u*(x.x-o.x)+v*(y.x-o.x),b=o.y+u*(x.y-o.y)+v*(y.y-o.y)
    const rgb=ctx.getImageData((a-bbox.left)*copy.width/bbox.width,(b-bbox.top)*copy.height/bbox.height,1,1).data
    if(expected.some((c,i)=>Math.abs(c-rgb[i])>47))return JSON.stringify([n.dataset.face,u,v,expected,...rgb])
   }
  }
  return 'WebGL'
 })
 assert(['WebGL','SVG'].includes(shader),shader)
 console.log('Plane directions and aligned surface samples',shader)
 assert(await p.evaluate(()=>materialItems.length===4&&materialItems.every(item=>item.parts.slice(1).every(part=>part.offset[2]===item.parts[0].size[2]&&Math.abs(part.size[2]+part.offset[2]-1)<1e-6))))
 await p.click('#position-trigger');await p.click('[data-depth="1"]')
 const board=p.locator('[data-core="6"]')
 assert.equal(await board.locator('[data-band]').count(),0)
 assert.deepEqual(await board.locator('[data-memory]').evaluateAll(ns=>ns.map(n=>n.dataset.memory)),
  ['L1','L0A','L0B','L0C','UB','UB'])

 assert.equal(await p.locator('[data-path="execution"]').count(),0)
 for(const [part,info] of [['L0A','8 KiB'],['L0B','32 KiB'],['L0C','16 KiB'],['Cube','TMATMUL_ACC'],['MTE1','TEXTRACT'],['V0','TPUSH']])
  await hover(p,'[data-core="6"] [data-face="'+part+'"]',['B06',info,'Token 1','SB1'])
 const card=await p.locator('#tip').boundingBox(),chip=await board.boundingBox()
 assert(card.x>chip.x+chip.width||card.x+card.width<chip.x,'desktop detail card overlaps active block '+JSON.stringify({card,chip}))
 await hover(p,'[data-block="4"]',['B04','Token 0','SB4'])
 await p.click('#position-trigger');await p.selectOption('#block','4');await p.keyboard.press('Escape')
 await hover(p,'[data-core="4"] [data-face="L0A"]',['B04','Token 0','SB4','Q[0:32, 128:256]'])
 await p.click('#position-trigger');await p.selectOption('#block','6');await p.keyboard.press('Escape')
 await p.click('#device-trigger');await p.click('[data-device=compare]')
 await checkStack()
 await hover(p,'[data-action="inspect/mesh"]',['MTIA','188 KiB·hop','4 × 4 Router'])
 await hover(p,'[data-mt=sa0]',['4 KiB','BF16'])
 await hover(p,'[data-pe-unit="3"]',['16 × 128','128 × 64','16 × 64'])
 await require('./pick-model.cjs')(p,'#ops','pv')
 await hover(p,'[data-mt=sa0]',['1 KiB','BF16'])
 await hover(p,'[data-pe-unit="3"]',['16 × 32','32 × 256','16 × 256'])
 assert.equal(await p.getAttribute('[data-hardware=mtia]','data-cost'),'155')
 await require('./pick-model.cjs')(p,'#ops','qk')
 await hover(p,'[data-mt="p10"]',['PE (1,4)','16 KiB','3 跳'])
 await p.mouse.move(10,10)
 assert(await p.locator('#tip').isHidden())
 await selected('p10')
 await select('a0')
 await selected('p25');await selected('p10')
 await select('c1');await select('p30')
 await hover(p,'[data-mt="p30"]',['PE (5,0)'])
 assert.equal(await p.getAttribute('[data-pe]','data-pe'),'30')
 assert.notEqual(await p.getAttribute('[data-hardware=mtia]','data-cost'),'188')
 await action('inspect/mesh')
 await selected('p30')
 assert.equal(await p.locator('[data-plane]').count(),1)
 await p.click('#routes')
 assert.equal(await plane.locator('[data-route]').count(),8)
 await p.click('#routes')
 await p.selectOption('#tiling',{index:2})
 assert.equal(await plane.locator('[data-mt^=a]').count(),4)
 await p.selectOption('#tiling',{index:1})
 await select('c1')
 for(const i of [1,2,0]){
  await assertView(i)
  await selected('p30')
  await select('p10');await selected('p10')
  await select('p30');await selected('p30')
 }
 await p.keyboard.press('Escape')
 await checkStack()
 await p.click('#device-trigger');await p.click('[data-device=mtia]')
 assert.match(await p.innerText('#readout'),/5,0/)
 await p.click('#device-trigger');await p.click('[data-device=compare]')
 await selected('p30')
 await select('p10');await selected('p10')
 await p.click('#device-trigger');await p.click('[data-device=wse]')
 await action('inspect/tensor')
 assert.equal(await p.locator('[data-result]').count(),3)
 await action('op/pv')
 assert.equal(await p.inputValue('#ops'),'pv')
 await action('op/qk')
 await action('slice/2')
 await hover(p,'[data-buffer="L0A"]',['Q[64:96, 256:384]','8 KiB'])
 await p.click('#overview')
 await action('inspect/rank')
 assert.equal(await p.locator('[data-rank]').count(),1)
 assert.equal(await p.locator('[data-core="6"]').count(),1)
 await p.click('#position-trigger');await p.click('[data-depth="2"]')
 assert.equal(await p.locator('[data-unit]').count(),5)
 await p.click('[data-unit="cube"]')
 await hover(p,'[data-face="Cube"]',['TMATMUL_ACC'])
 assert.equal(await p.locator('[data-flow=core]').count(),1)
 await p.click('#overview')
 for(const i of [1,2,0]){
  await assertView(i)
  await checkStack()
  await p.click('#position-trigger');await p.click('[data-depth="2"]')
  assert.equal(await p.locator('[data-plane=core]').count(),1)
  assert.equal(await p.locator('[data-plane]').count(),1)
  await p.click('#position-trigger');await p.click('[data-depth="0"]')
  await checkStack()
  await p.click('#position-trigger');await p.click('[data-depth="1"]')
 }
 await p.setViewportSize({width:390,height:810})
 await p.waitForSelector('#wafer.portrait')
 for(const key of ['tensor','rank','chip','core']){
  await action('inspect/'+key)
  assert.equal(await p.locator('[data-plane]').count(),key==='rank'?3:1)
  await p.click('#overview')
 }
 await p.setViewportSize({width:1440,height:900})
 await p.waitForSelector('#wafer:not(.portrait)')
 console.log('MTIA in the composition · 72 PE, routes, tiling, shared placement, isolated layers, buffer sizes')
}
