const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(5000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)})
 await p.goto('http://127.0.0.1:8816/wse-spatial-mapping/?device=ascend&autoplay=0')
 await p.waitForSelector('body[data-ready]',{state:'attached',timeout:15000})
 const shot=async name=>{await p.mouse.move(5,5);await p.waitForTimeout(220);await p.screenshot({path:'/private/tmp/content-'+name+'.png'})}
 const click=q=>p.locator(q).first().click()
 const dial=p.frameLocator('#atlas').locator('#cycle-view')
 const comm='button[data-content=fabric]',calc='button[data-content=compute]'
 await click('#device-trigger');await click('#skin-trigger')
 await click('[data-finish=rack]')
 await p.evaluate(()=>window.initialChip=document.querySelector('[data-plane=chip]'))
 const box=await p.locator(calc).boundingBox()
 await p.mouse.move(box.x+39,box.y+14);await p.mouse.down()
 await p.mouse.move(box.x+86,box.y+14,{steps:6})
 await p.screenshot({path:'/private/tmp/content-mid.png'})
 const alpha=await p.locator('[data-bank="0"]').evaluate(n=>+n.style.opacity)
 assert(alpha>0&&alpha<1)
 assert.equal(await p.locator('[data-block-face][points*="NaN"]').count(),0)
 await p.mouse.move(box.x+110,box.y+14)
 await p.mouse.up()
 await p.waitForTimeout(500)
 assert.equal(await p.locator('#wafer').getAttribute('data-content'),'fabric')
 assert(await p.evaluate(()=>window.initialChip===document.querySelector('[data-plane=chip]')&&initialChip.querySelectorAll('.b-fan').length===64))
 const tiers=await p.locator('[data-tier]').evaluateAll(ns=>ns.map(n=>{
  const b=n.getBoundingClientRect()
  return [n.dataset.tier,b.x+b.width/2,b.y+b.height/2]
 }))
 assert.deepEqual(tiers.map(t=>t[0]),['Host','Mesh','L1','L2','POD','Board'])
 assert(tiers.every(([,x,y],i)=>Math.abs(x-tiers[0][1])<4&&(!i||y>tiers[i-1][2])))
 await shot('fabric')
 await dial.click()
 await shot('front')
 // Front is an orthographic drawing, including nested glyphs and labels.
 const checkFlat=async q=>{
  const matrices=await p.locator(q).evaluateAll(nodes=>nodes.map(n=>{
   const {a,b,c,d}=n.getScreenCTM()
   return [a,b,c,d]
  }))
  assert(matrices.length)
  for(const [a,b,c,d] of matrices)assert(a>0&&Math.abs(a-d)+Math.abs(b)+Math.abs(c)<1e-5,JSON.stringify({q,a,b,c,d}))
 }
 await checkFlat('[data-fragment] .data-tile,[data-bank] text,[data-board] .b-npul')
 for(const [r,slot] of [[0,1],[1,6]]){
  const x=async q=>{const b=await p.locator(q).first().boundingBox();return b.x+b.width/2}
  assert(Math.abs(await x('[data-bank="'+r+'"]')-await x('[data-action="slot/'+slot+'"]'))<2)
 }
 assert.equal(await p.locator('.b-fan.is-hot + [data-ep-copper-overlay]').count(),8)
 assert.equal(await p.locator('.b-mesh.is-hot + [data-ep-copper-overlay]').count(),7)
 await click('[data-action="plane/2"]')
 assert.equal(await p.locator('.b-l12 + [data-ep-copper-overlay]').count(),4)
 await click('[data-action="slot/6"]')
 await click('[data-exchange=rs]')
 await shot('rs')
 await click(calc)
 await p.waitForTimeout(950)
 await shot('back')
 await checkFlat('[data-plane] text:visible,[data-plane] .data-tile:visible')
 assert.equal(await p.locator('[data-flat-plate]').count(),4)
 assert.equal(await p.locator('.plate-fallback').count(),0)
 const face=await p.locator('[data-block-face]').first().boundingBox()
 assert(Math.abs(face.height/face.width-44.5/(524/6-10))<.001)
 assert.equal(await p.locator('#rank-choice').inputValue(),'1')
 // Reproduce the Tensor → B06 connection at a readable detail scale.
 const selected=p.locator('[data-rank="0"] [data-block="6"]')
 await selected.click()
 await p.mouse.move(720,450);await p.mouse.wheel(0,-350);await p.mouse.wheel(0,-110)
 await p.waitForFunction(()=>parseInt(document.querySelector('#wafer .pct').innerText)>245)
 const block=await selected.boundingBox()
 await p.mouse.move(300,180);await p.mouse.down()
 await p.mouse.move(300+335-block.x,180+541-block.y,{steps:8});await p.mouse.up()
 await p.mouse.move(5,5)
 assert.equal(await selected.getAttribute('aria-pressed'),'true')
 await p.screenshot({path:'/private/tmp/content-front-detail.png',clip:{x:270,y:73,width:835,height:708}})
 await click('#wafer .pct')
 await click('[data-rank="1"] [data-block="6"]')
 await click(comm);await p.waitForTimeout(950)
 await dial.click()
 await shot('side')
 await p.emulateMedia({reducedMotion:'reduce'})
 await click('[data-exchange=ag]')
 const drag=async(x,y,dx,dy)=>{
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:3});await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));await p.mouse.up()
 }
 for(const pane of ['wafer','both','vertical']){
  if(pane==='both'){
   await click('button[data-mode=both]')
   const d=await p.locator('#divider').boundingBox()
   await drag(d.x+7,440,-90,0)
   await shot('split')
  }
  if(pane==='vertical'){await click('button[data-mode=both]');await p.locator('#divider').dblclick()}
  for(let i=0;i<3;i++){
   await dial.click()
   await click('#wafer .pct')
   await click('#wafer .zoom button:last-of-type');await click('#wafer .zoom button:last-of-type')
   assert.equal(await p.locator('#wafer .pct').innerText(),'400%')
   const {x,y,width:w,height:h}=await p.locator('#wafer').boundingBox()
   const sel='[data-action="slot/6"]'
   const center=async()=>{const t=await p.locator(sel).boundingBox();return [t.x+t.width/2,t.y+t.height/2]}
   for(const [a,b] of [[68,42],[16,h/2],[w-20,h/2],[w/2,10],[w/2,h-10],[w/2,h/2]]){
    const [cx,cy]=await center(),dx=x+a-cx,dy=y+b-cy
    const steps=Math.ceil(Math.max(Math.abs(dx)/(w*.36),Math.abs(dy)/(h*.36)))
    for(let j=0;j<steps;j++)await drag(x+w*.5,y+h*.5,dx/steps,dy/steps)
    const [sx,sy]=await center()
    assert(Math.hypot(sx-x-a,sy-y-b)<4,JSON.stringify({pane,i,a,b,sx,sy,x,y,w,h,cx,cy,steps}))
    assert(await p.locator(sel).evaluate((n,xy)=>{const hit=document.elementFromPoint(...xy);return n.contains(hit)||!!hit.closest('nav,button,select')},[sx,sy]))
   }
   await click(sel)
   const view=await p.locator('#wafer').getAttribute('data-view')
   await click(calc);await click(comm)
   assert.equal(await p.locator('#wafer').getAttribute('data-view'),view)
   assert.equal(await p.locator('#wafer .pct').innerText(),'400%')
   await click('#wafer .pct')
   console.log(pane,view,'400% edges, round trip')
  }
 }
 await click('button[data-mode=wafer]')
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 await click('#device-trigger');await click('button[data-device=compare]')
 assert(await p.locator('#mapping-kind').isHidden())
 await click('#device-trigger');await click('button[data-device=wse]')
 await click(comm)
 assert.equal(await p.locator('.b-l1').count(),8)
 await p.setViewportSize({width:1440,height:900})
 await p.goto('http://127.0.0.1:8816/wse-spatial-mapping/?mapping=fabric')
 await p.waitForSelector('#wafer[data-content=fabric] .b-fan.is-hot',{state:'attached',timeout:15000})
 await require('./pick-model.cjs')(p,'#ops','query')
 assert.equal(await p.locator('[data-exchange=ag]').getAttribute('aria-pressed'),'true')
 await click(calc)
 assert.equal(await p.locator('[data-block]').count(),128)
 await click(comm)
 await click(calc)
 await click('[data-block="38"]')
 assert.equal(await p.locator('#block').inputValue(),'38')
 console.log('PASS mobile, direct entry, projection kernel and Block selection')
 assert.deepEqual(errors,[])
}finally{await b.close()}
})()
