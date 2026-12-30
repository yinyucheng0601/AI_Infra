const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

const root=resolve(__dirname,'..')
const url=process.env.PREVIEW_URL||'http://127.0.0.1:8926/'
;(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader'],executablePath:process.env.CHROME_PATH})
 try{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 p.setDefaultTimeout(60000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)})
 p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,240))})
 p.on('requestfailed',r=>errors.push(r.url().slice(0,120)))
 const open=async address=>{
   await p.goto(address)
   await p.waitForFunction(()=>window.__atlas?.ready||document.getElementById('load-progress')?.textContent.includes('重试'))
   assert.equal(await p.evaluate(()=>window.__atlas?.contacts),72,await p.locator('#load-progress').textContent())
   await p.waitForTimeout(950)
   console.log(address,await p.evaluate(()=>window.__atlas))
 }
 const click=s=>p.locator(s).click()
 const panel=async name=>{
   await p.locator('#spec-'+name).waitFor({state:'visible'})
   assert.equal(await p.locator('#about section:visible').count(),1)
   assert.ok(await p.locator('#about').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 const shot=async name=>{
   await p.mouse.move(5,5)
   await p.waitForTimeout(230)
   await p.screenshot({path:resolve(root,'review/round-04/regression/'+name+'.png')})
 }
 const view=async name=>{
   await click('#navigation [data-view="'+name+'"]')
   assert.equal(await p.evaluate(()=>window.__atlas.view),({compute:"inner","cpu-blade":"inner","npu-blade":"inner",network:"switch-inner"})[name]??name)
 }
 // Probe the rendered part under the pointer, outside the tooltip rectangle.
 const hoverPart=async(x,y,title,name,pipeColor=null)=>{
   const probe=()=>p.screenshot({clip:{x:x-10,y:y-10,width:20,height:20}})
   const before=await probe()
   await p.mouse.move(x,y)
   const tip=p.locator('#hover-label')
   await tip.waitFor({state:'visible',timeout:4000})
   assert.match(await tip.locator('strong').innerText(),title)
   assert.ok((await tip.locator('span').innerText()).length>8)
   const after=await probe()
   // Ignore unchanged background pixels and allow for antialiasing at edges.
   const stats=await p.evaluate(async ({images,pipeColor})=>{
     const [base,hover]=await Promise.all(images.map(async data=>{
       const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
       const bmp=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
       const ctx=new OffscreenCanvas(bmp.width,bmp.height).getContext('2d')
       ctx.drawImage(bmp,0,0)
       return ctx.getImageData(0,0,bmp.width,bmp.height).data
     }))
     let changed=0,matched=0
     for(let i=0;i<base.length;i+=4){
       if([0,1,2].every(c=>base[i+c]===hover[i+c]))continue
       changed++
       if(pipeColor){
         const [r,g,b]=hover.subarray(i,i+3)
         const gray=Math.abs(base[i]-base[i+2])<12
         if(gray&&(pipeColor==='blue'?b>g&&g>r:r>g&&g>b))matched++
       }else if([0,1,2].every(c=>Math.abs(Math.min(255,base[i+c]*1.10)-hover[i+c])<=1.5))matched++
     }
     return {changed,matched}
   },{images:[before,after].map(buffer=>buffer.toString('base64')),pipeColor})
   console.log(name,stats)
   assert.ok(stats.changed>10&&stats.matched/stats.changed>.7,name+' expected '+(pipeColor||'10% brighter RGB'))
   await p.screenshot({path:resolve(root,'review/round-04/regression/hover-'+name+'.png')})
   await p.mouse.move(5,5)
   await tip.waitFor({state:'hidden',timeout:4000})
   assert.ok(before.equals(await probe()))
 }
 await open(url)
 const state=()=>p.evaluate(()=>({blade:window.__atlas.blade,lane:window.__atlas.lane,pulled:window.__atlas.pulled}))
 const choose=async code=>{await p.selectOption('#slot-picker',code);await p.waitForTimeout(150)}
 const angle=async key=>{await click('[data-angle="'+key+'"]');await p.waitForTimeout(160)}
 assert.deepEqual(await p.evaluate(()=>window.__atlas.layout),[8,8])
 await shot('01-explorer')
 // A static scene must wake for pointer, wheel and automatic rotation.
 const snapshot=()=>p.screenshot({clip:{x:550,y:200,width:340,height:480}})
 const frozen=await snapshot()
 await p.mouse.move(720,450)
 await p.mouse.wheel(0,-280)
 await p.waitForTimeout(360)
 const zoomed=await snapshot()
 assert.ok(!zoomed.equals(frozen))
 await p.mouse.down()
 await p.mouse.move(810,480,{steps:12})
 await p.mouse.up()
 await p.waitForTimeout(400)
 assert.ok(!zoomed.equals(await snapshot()))
 await click('#options-toggle')
 await click('#auto-rotate')
 await p.waitForTimeout(500)
 const rotated=await snapshot()
 await p.waitForTimeout(420)
 assert.ok(!rotated.equals(await snapshot()))
 await click('#auto-rotate')
 await p.keyboard.press('Escape')
 await p.waitForTimeout(850)
 await view('rack')
 for(const key of ['front','back','right']){
   await angle(key);await shot(key)
 }
 await click('#options-toggle');await click('#show-shell');await p.keyboard.press('Escape')
 await shot('side-open')
 await angle('iso');await shot('open');await angle('left');await shot('left-open')
 await click('#options-toggle');await click('#show-shell');await p.keyboard.press('Escape')
 await angle('front')
 const point=await p.locator('#stage canvas').first().boundingBox()
 await p.mouse.move(point.x+point.width/2,point.y+point.height*.535)
 await p.waitForTimeout(240)
 assert.match(await p.locator('#hover-label').textContent(),/N06.*NPU/)
 await p.mouse.click(point.x+point.width/2,point.y+point.height*.535)
 assert.equal(await p.evaluate(()=>window.__atlas.view),'compute')
 assert.equal((await state()).blade,'N06')
 assert.deepEqual((await state()).pulled,['N06'])
 await shot('02-extracted')
 for(const code of await p.evaluate(()=>window.__atlas.geometry)){
   await choose(code);assert.deepEqual((await state()).pulled,[code])
 }
 await choose('N06')
 await view('compute');assert.equal((await state()).blade,'N06')
 await shot('03-inside')
 await hoverPart(589,434,/NPU 05.*冷板/,'plate')
 await hoverPart(757,421,/横梁/,'brace')
 await p.mouse.move(720,450);await p.mouse.wheel(0,-520)
 await p.mouse.move(5,5);await p.waitForTimeout(480)
 await hoverPart(755,204,/供液管/,'supply','blue')
 await hoverPart(592,513,/回液管/,'return','orange')
 await view('compute')
 const boardToggle=async()=>{
   await click('#options-toggle');await click('#show-board');await p.keyboard.press('Escape')
   await p.waitForTimeout(240)
 }
 await boardToggle()
 await shot('board-npu')
 await hoverPart(589,445,/NPU 05.*950DT/,'board-chip')
 assert.match(await p.locator('#hover-label small').textContent(),/N06.*第2行第1列/)
 await hoverPart(733,453,/主板.*NPU/,'board-copper')
 await hoverPart(735,230,/板边电容.*C01/,'board-cap')
 await p.mouse.move(720,450);await p.mouse.wheel(0,-560)
 await shot('board-close')
 await boardToggle()
 await view('npu-blade');await view('npu');await shot('npu')
 await hoverPart(573,522,/NPU 06.*950DT/,'npu')
 // At the upper orbit limit, the ceiling reflection must leave room for hover.
 await view('npu-package')
 await p.mouse.move(720,320);await p.mouse.down()
 await p.mouse.move(720,650,{steps:6});await p.mouse.up()
 await p.waitForTimeout(850)
 await shot('package-top')
 for(const [x,y,title] of [
   [675,408,/AI Die 0/],[765,493,/AI Die 1/],
   [601,337,/I\/O Die 01/],[839,563,/I\/O Die 02/],
   [720,160,/金属外框/],[720,450,/中介层/],
   [790,290,/堆叠内存 01/],[880,380,/堆叠内存 02/],
   [560,520,/堆叠内存 03/],[650,610,/堆叠内存 04/]
 ])await hoverPart(x,y,title,'package-'+x+'-'+y)
 const layers=p.locator('#package-labels button:visible')
 assert.equal(await p.locator('#tour').evaluate(b=>getComputedStyle(b).fontSize),
   await p.locator('#explode').evaluate(b=>getComputedStyle(b).fontSize))
 await click('#explode')
 await shot('package-exploded')
 assert.equal(await layers.count(),7)
 for(let i=0;i<7;i++){
   await layers.nth(i).click()
   await p.locator('#package-labels button[aria-pressed=true]').waitFor({state:'visible'})
   assert.equal(await layers.count(),1)
   await layers.first().click()
   assert.equal(await layers.count(),7)
 }
 await click('#explode')
 assert.equal(await layers.count(),0)
 await click('#explode')
 await view('compute')
 assert.ok(await p.locator('#explode').isVisible())
 assert.equal(await p.locator('#explode').getAttribute('aria-pressed'),'false')
 assert.equal(await layers.count(),0)
 await choose('C04');await shot('cpu')
 await hoverPart(548,545,/SSD 01/,'ssd')
 await choose('C02');await view('cpu-blade');await view('cpu')
 await p.mouse.move(720,420);await p.mouse.wheel(0,-400)
 await shot('cpu-brushed')
 await hoverPart(891,535,/CPU 02/,'cpu')
 await view('cpu')
 await p.mouse.click(666,397)
 assert.equal(await p.evaluate(()=>__atlas.view),'ram')
 await shot('ram')
 await hoverPart(678,397,/DIMM 07/,'dimm')
 await view('network')
 for(const code of await p.evaluate(()=>window.__atlas.network)){
   await choose(code);assert.equal((await state()).lane,code)
 }
 await choose('L1.03');await shot('04-interconnect')
 await shot('l1')
 await view('orthogonal');await shot('05-orthogonal')
 for(const [name,id] of [['液冷系统','cooling'],['供电系统','power']]){
   await view('rack')
   await click('#explode')
   await p.locator('#package-labels button').filter({hasText:name}).click()
   assert.equal(await p.evaluate(()=>__atlas.view),id)
   assert.deepEqual(await p.locator('#path-nav button').allTextContents(),['计算机柜',name])
   assert.equal(await p.locator('#rack-spread').inputValue(),'0')
   await shot(id==='cooling'?'06-cooling':id)
 }
 await view('patch');await shot('patch')
 assert.deepEqual(await p.locator('#path-nav button').allTextContents(),['计算机柜','灵衢互联','I/O 转换刀片'])
 await view('rack')
 await click('#about-open')
 for(const [key,name] of [['rack','02-rack'],['chip','03-chip'],['network','04-network']]){
   await click('[aria-controls="spec-'+key+'"]')
   await panel(key)
   await shot(name)
 }
 assert.equal(await p.locator('[data-config]').count(),4)
 await click('#about summary')
 await p.locator('#about .attribution').first().waitFor({state:'visible'})
 await p.keyboard.press('Escape')
 for(const target of ['compute','npu-blade','npu','npu-package','ai-die','ai-core','cpu-blade','cpu','network','optical','orthogonal','patch','rack']){
   await view(target)
   if(target==='ai-core'){
     await hoverPart(664,458,/Cube/,'cube-metal')
     await hoverPart(521,312,/Vector 1/,'vector-metal')
     await hoverPart(792,383,/L1/,'l1-graphite')
   }
   if(['npu-package','optical','orthogonal'].includes(target)){
     await click('#about-open')
     await panel(target==='npu-package'?'chip':'network')
     await click('#about .close')
     assert.equal(await p.evaluate(()=>window.__atlas.view),target)
   }
 }
 for(const angle of ['front','back','left','right','iso'])await click('[data-angle="'+angle+'"]')
 await click('#options-toggle')
 await click('#show-shell')
 await click('#show-grid')
 await click('#options-reset')
 await p.keyboard.press('Escape')
 await click('#tour')
 await p.keyboard.press('Home')
 assert.equal(await p.evaluate(()=>window.__atlas.view),'rack')
 await p.emulateMedia({reducedMotion:'no-preference'})
 await open(url+'dist/?part=compute-drawer')
 await p.waitForTimeout(1500)
 assert.deepEqual((await state()).pulled,['N04'])
 await view('rack')
 await p.waitForFunction(()=>window.__atlas.pulled.length===0)
 await p.emulateMedia({reducedMotion:'reduce'})
 await view('compute');await view('npu-blade');await view('npu');await view('npu-package')
 await click('#about-open');await panel('chip')
 for(const [code,viewId] of [['N06','inner'],['C03','inner'],['L1.03','switch-inner']]){
   await open(url+'?board='+code)
   assert.equal(await p.evaluate(()=>__atlas.view),viewId)
   assert.equal(await p.locator('#slot-picker').inputValue(),code)
   assert.ok(await p.locator('#show-board').isChecked())
   await shot('board-'+code)
   await click('#options-toggle');await click('#options-reset')
   assert.ok(!await p.locator('#show-board').isChecked())
 }
 await p.context().setOffline(true)
 await open(pathToFileURL(resolve(root,'index.html')).href)
 await click('#about-open');await panel('rack')
 await p.setViewportSize({width:390,height:844})
 for(const key of ['rack','chip','network']){
   await click('[aria-controls="spec-'+key+'"]')
   await panel(key)
 }
 assert.deepEqual(errors,[])
 console.log('PASS · all views, direction, options, context, standalone, dist, mobile dialog')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
