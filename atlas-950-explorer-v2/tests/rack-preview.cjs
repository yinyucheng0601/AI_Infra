const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8926/'
;(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader'],executablePath:process.env.CHROME_PATH})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route(url,async r=>{
   const response=await r.fetch()
   const body=(await response.text()).replace('build().catch(error=>',
     'window.ouTest={rack,blades,geometry,THREE,camera,l1Socket};build().catch(error=>')
   await r.fulfill({response,body})
 })
 await p.goto(url)
 await p.waitForFunction(()=>window.__atlas?.ready)
 await p.waitForTimeout(1050)
 const counts=await p.evaluate(()=>{
   const {rack,blades}=ouTest
   function count(root,kind){
     const parts=new Set()
     root.traverse(o=>{
       for(const tag of o.userData.parts||[])if(tag?.startsWith(kind+':'))parts.add(tag)
     })
     return parts.size
   }
   const npus=blades.filter(b=>b.kind==='NPU')
   return [__atlas.contacts,count(rack,'psu'),count(rack,'transceiver'),count(rack,'patch'),
     npus.length,npus.every(b=>count(b.unit,'dualPlate')===4&&b.unit.getObjectByName('plate-faces').count===8)]
 })
 assert.deepEqual(counts,[72,18,32,2,8,true])
 for(const a of ['iso','front','back']){
   await p.locator('[data-angle="'+a+'"]').click()
   await p.mouse.move(4,4)
   await p.waitForTimeout(600)
   let w=a==='iso'?540:300
   await p.screenshot({path:'review/ou/'+a+'.png',clip:{x:720-w/2,y:76,width:w,height:750}})
 }
 // Project the physical plug, then exercise real picking through the loom.
 const point=await p.evaluate(()=>{
   const {geometry:g,THREE,camera,l1Socket}=ouTest
   const port=l1Socket(13)
   const v=new THREE.Vector3(g.lanes[3].x+port.x,g.switchY+port.y,-.565).project(camera)
   return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]
 })
 await p.mouse.click(...point)
 await p.waitForTimeout(500)
 const route=await p.evaluate(()=>__atlas.optical)
 assert.deepEqual([route?.lane,route?.port],[4,13])
 assert.deepEqual(errors,[])
 console.log('PASS rack, blades, paired cooling, L1.04 P13 through rear harness')
 }finally{await browser.close()}
})()
