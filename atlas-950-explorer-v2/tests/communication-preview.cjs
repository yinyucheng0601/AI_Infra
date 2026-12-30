const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.PREVIEW_URL||'http://127.0.0.1:8926/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 p.setDefaultTimeout(9000)
 const open=async url=>{await p.goto(url);await p.waitForFunction(()=>window.__atlas?.ready)}
 const state=()=>p.evaluate(()=>__atlas.communication)
 const select=(k,v)=>p.selectOption('#comm-'+k,String(v))
 const shot=async name=>{
   await p.mouse.move(1,1);await p.waitForTimeout(280)
   await p.screenshot({path:'review/communication/'+name+'.png'})
 }
 // Inspect the same world-space vertices that feed the SVG renderer.
 await p.route(base,async r=>{
   const response=await r.fetch()
   const body=(await response.text()).replace('build().catch(error=>',
     'window.commProbe={routes:()=>commRoutes,camera,controls,requestRender};build().catch(error=>')
   await r.fulfill({response,body})
 })
 const checkRoutes=async()=>{
   const paths=await p.evaluate(()=>commProbe.routes().flat().filter(Boolean).map(path=>path.map(v=>v.toArray())))
   assert.equal(paths.length,12)
   for(const path of paths){
     const axes=path.slice(1).map((v,i)=>{
       const changed=v.map((x,k)=>x!==path[i][k])
       assert.equal(changed.filter(Boolean).length,1,'Each segment must follow exactly one world axis')
       return changed.indexOf(true)
     })
     assert.equal(axes[0],1)
     assert.equal(axes.at(-1),1)
     assert.ok(axes.slice(1,-1).every((k,i)=>k!==1&&k!==axes[i]))
   }
 }
 await open(base)
 await p.click('[data-view=communication]')
 await shot('node')
 await checkRoutes()
 assert.equal(await p.locator('#comm-matrix b').count(),16)
 assert.equal(await p.locator('#comm-matrix .received').innerText(),'2')
 assert.ok(await p.locator('#comm-stats').evaluate(e=>e.scrollWidth<=e.clientWidth))
 await p.locator('#comm-steps button').last().click()
 assert.ok((await p.locator('#comm-matrix b').allTextContents()).every(v=>v==='4'))
 await p.locator('#comm-steps button').first().click()
 assert.deepEqual((await state()).sites.map(s=>s.npu),[1,4,8,5])
 await p.locator('#comm-ranks button').nth(3).click()
 assert.match(await p.innerText('#comm-route'),/NPU 05.*NPU 01/)
 await p.click('#comm-next')
 assert.equal((await state()).edge.chunk,'C')
 await select('mode','rack')
 await p.locator('#comm-steps button').nth(3).click()
 await shot('rack-raised')
 await checkRoutes()
 const line=p.locator('#comm-paths path.active:not(.head)')
 assert.equal((await line.getAttribute('d')).split('L').length,6)
 assert.equal((await state()).edge.from,3)
 assert.equal((await state()).edge.to,0)
 for(const angle of ['iso','right']){
   await p.click('[data-angle="'+angle+'"]')
   if(angle==='right'){
     await shot('rack-side')
     const rows=await p.locator('#comm-paths .head').evaluateAll(els=>els.map(el=>
       Math.round(el.transform.baseVal.getItem(0).matrix.f)))
     assert.equal(new Set(rows).size,4,'Side view should separate all four arrow heights')
   }
   const coords=(await line.getAttribute('d')).slice(1).split('L').map(pt=>pt.split(' ').map(Number))
   const [a,up]=coords,[down,b]=coords.slice(-2)
   assert.ok(a[1]-up[1]>35&&b[1]-down[1]>35,'Both ends must rise above the NPU lids')
   assert.ok(Math.abs(a[0]-up[0])<5&&Math.abs(b[0]-down[0])<5)
 }
 await p.evaluate(()=>{
   const {camera,controls,requestRender}=commProbe
   const distance=camera.position.distanceTo(controls.target)
   camera.position.copy(controls.target)
   camera.position.y+=distance
   camera.position.z+=.00001
   controls.update()
   requestRender()
 })
 await shot('rack-top')
 const routes=await p.locator('#comm-paths path:not(.head,.under)').evaluateAll(paths=>
   paths.map(path=>path.getAttribute('d').slice(1).split('L').map(pt=>pt.split(' ').map(Number))))
 for(const pts of routes)for(let j=2;j<pts.length-1;j++){
   assert.ok(pts[j].some((x,k)=>Math.abs(x-pts[j-1][k])<.1),'No diagonal spans in plan view')
 }
 await p.click('[data-angle="iso"]')
 await p.locator('#comm-steps button').nth(1).click()
 await select('mode','cross')
 await shot('cross')
 await checkRoutes()
 const refs=await p.locator('#comm-route a').evaluateAll(nodes=>nodes.map(n=>n.href))
 assert.equal(refs.length,2)
 const devices=[]
 for(const ref of refs){
   const tab=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
   await tab.goto(ref)
   await tab.waitForFunction(()=>window.__atlas?.optical)
   const e=await tab.evaluate(()=>__atlas.optical)
   devices.push([e.plane,e.cabinet,e.device])
   await tab.close()
 }
 assert.deepEqual(devices[0],devices[1])
 assert.equal((await state()).cross,6291456)
 assert.equal(Object.values((await state()).opticalBytes).reduce((a,b)=>a+b),12582912)
 await p.reload()
 await p.waitForFunction(()=>window.__atlas?.communication)
 assert.equal((await state()).edge.from,3)
 assert.equal((await state()).round,2)
 await select('gbps',400)
 assert.equal((await state()).us.toFixed(3),'31.457')
 await select('mode','rack')
 await select('blade',8);await select('npu',7)
 assert.deepEqual((await state()).sites.map(s=>s.blade),[8,2,4,6])
 for(const op of ['AllReduce','AllGather','ReduceScatter','AlltoAll','Broadcast','Reduce','Gather','Scatter','Send/Recv']){
   await select('op',op)
   const c=await state()
   assert.equal(c.op,op)
   assert.equal(await p.locator('#comm-events button').count(),c.rounds[0].events.length)
 }
 await select('root',1);await select('peer',3)
 assert.equal((await state()).edge.to,3)
 await p.setViewportSize({width:390,height:844})
 await shot('mobile')
 await select('op','AllReduce')
 await p.click('#comm-toggle')
 await shot('mobile-cells')
 assert.ok(await p.locator('#comm-matrix').isVisible())
 assert.ok(await p.locator('#comm-stats').evaluate(e=>e.scrollWidth<=e.clientWidth))
 await p.click('#comm-return')
 assert.equal(await p.evaluate(()=>__atlas.view),'rack')
 assert.equal(new URL(p.url()).searchParams.has('comm'),false)
 await p.setViewportSize({width:1440,height:900})
 await open(base+'dist/?comm=AllReduce&mode=node')
 await p.click('#comm-play')
 await p.waitForFunction(()=>__atlas.communication.round===2)
 await p.click('#comm-play')
 await p.locator('#comm-ranks button').nth(3).dblclick()
 await p.waitForFunction(()=>__atlas.view==='npu-package')
 await p.click('[data-view=rack]')
 assert.equal(await p.locator('#communication').isVisible(),false)
 assert.deepEqual(errors,[])
 console.log('PASS 9 operators, placement, playback, rank selection, URL, split build and mobile')
 }finally{await browser.close()}
})()
