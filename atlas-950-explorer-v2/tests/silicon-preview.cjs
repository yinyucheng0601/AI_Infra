const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {resolve}=require('node:path')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,750));errors.push(m.text())}})
 p.setDefaultTimeout(6500)
 const shot=async n=>{await p.mouse.move(1330,815);await p.waitForTimeout(360);return p.screenshot({path:resolve(__dirname,'../review/silicon/'+n+'.png')})}
 // Sample real output including lights, environment, tone mapping and texture.
 const graySamples=async (png,points)=>{
   const colors=await p.evaluate(async ({img,points})=>{
     const bytes=Uint8Array.from(atob(img),c=>c.charCodeAt(0))
     const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
     const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d')
     ctx.drawImage(bitmap,0,0)
     return Object.entries(points).map(([label,[x,y]])=>{
       const data=ctx.getImageData(x-6,y-6,12,12).data
       const rgb=[0,0,0]
       for(let i=0;i<data.length;i+=4)for(let c=0;c<3;c++)rgb[c]+=data[i+c]
       return [label,rgb.map(v=>Math.round(v/144))]
     })
   },{img:png.toString('base64'),points})
   console.log(colors)
   for(const [label,rgb] of colors)assert.ok(Math.max(...rgb)-Math.min(...rgb)<=2,label+' cast: '+rgb)
   return Object.fromEntries(colors)
 }
 const url='http://127.0.0.1:8926/'
 // Inspect the actual perspective projection without shipping a test API.
 await p.route(url+'?part=*',async route=>{
   const response=await route.fetch()
   const body=(await response.text()).replace('build().catch(error',`window.pose=()=>{
     const eye=camera.position.clone().sub(controls.target)
     return {perspective:camera.isPerspectiveCamera,fov:camera.fov,eye:eye.normalize().toArray(),
       radius:camera.position.distanceTo(controls.target),center:controls.target.toArray()}
   };build().catch(error`)
   await route.fulfill({response,body})
 })
 const pose=async()=>{
   const value=await p.evaluate(()=>window.pose())
   const [x,y,z]=value.eye
   assert.ok(value.perspective&&value.fov>0&&value.fov<=4)
   assert.ok(Math.abs(Math.atan2(x,z)*180/Math.PI-43)<1)
   assert.ok(Math.abs(Math.asin(y)*180/Math.PI-40)<1)
   return value
 }
 const open=async part=>{
   await p.goto(url+'?part='+part)
   await p.waitForFunction(()=>window.__atlas?.ready)
   await p.waitForTimeout(550)
 }
 const state=async id=>assert.equal(await p.evaluate(()=>__atlas.view),id)
 const hover=async (x,y,pattern)=>{
   await p.mouse.move(x,y)
   await p.waitForFunction(rx=>new RegExp(rx).test(document.querySelector('#hover-label:not([hidden]) strong')?.textContent||''),pattern)
 }
 await open('950dt-package')
 await shot('package')
 await p.click('#explode')
 await shot('exploded')
 await p.click('#explode')
 await p.mouse.move(720,450)
 await p.mouse.wheel(0,-1820)
 await p.waitForTimeout(550)
 const oblique=await graySamples(await shot('die-markings'),{die:[686,238],io:[380,161]})
 await p.click('#reset')
 await p.mouse.move(720,320);await p.mouse.down()
 await p.mouse.move(720,650,{steps:6});await p.mouse.up()
 await p.waitForTimeout(850)
 const top=await graySamples(await shot('top'),{frame:[720,160],die:[701,367],io:[585,330],memory:[791,249]})
 for(const part of ['die','io']){
   assert.ok(top[part][0]*1.1<255,part+' needs highlight headroom for hover')
   assert.ok(Math.abs(top[part][0]-oblique[part][0])>10,part+' should reflect the room as the camera moves')
 }
 await hover(800,540,'AI Die 1')
 await p.mouse.click(800,540)
 await state('ai-die')
 await graySamples(await shot('die'),{coreSite:[515,374]})
 await pose()
 await hover(515,374,'AI Core 29')
 await p.mouse.click(515,374)
 await state('ai-core')
 await graySamples(await shot('core'),{cube:[664,458],vector:[521,312],scalar:[662,259],l1:[792,383],ub:[583,385]})
 const home=await pose()
 await p.click('[data-angle=front]')
 await p.click('[data-angle=iso]')
 assert.ok(Math.abs((await pose()).radius-home.radius)<1e-6)
 assert.equal(await p.inputValue('#core-picker'),'29')
 assert.equal(await p.locator('#core-picker option').count(),18)
 assert.equal(await p.isVisible('#explode'),false)
 for(const [x,y,name] of [[664,458,'Cube'],[521,312,'Vector 1'],[907,545,'Vector 0'],
   [583,385,'UB1'],[801,517,'UB0'],[861,347,'总线接口'],[662,259,'Scalar 2'],
   [832,360,'Scalar 0'],[1005,463,'Scalar 1'],[792,383,'L1'],[702,390,'L0A'],
   [787,441,'L0B'],[585,522,'L0C'],[393,408,'Reg 1'],[779,644,'Reg 0']]){
   console.log('check',name)
   await hover(x,y,name)
   assert.match(await p.innerText('#hover-label small'),/AI Die 1 · AI Core 29/)
   await p.mouse.click(x,y)
   await p.waitForSelector('#unit-back')
   if(name==='Cube'){
     await shot('focus')
     assert.ok((await pose()).radius<home.radius)
     await p.click('#reset')
     assert.ok(Math.abs((await pose()).radius-home.radius)<1e-6)
     assert.ok(await p.isHidden('#unit-back'))
     continue
   }
   await p.click('#unit-back')
   await p.waitForSelector('#unit-back',{state:'hidden'})
 }
 await p.selectOption('#die-picker','0')
 assert.equal(await p.inputValue('#core-picker'),'11')
 await p.selectOption('#core-picker','0')
 await hover(664,458,'Cube')
 assert.match(await p.innerText('#hover-label small'),/AI Die 0 · AI Core 00/)
 await p.click('[data-view="ai-die"]')
 await state('ai-die')
 assert.equal(await p.inputValue('#die-picker'),'0')
 await hover(680,263,'AI Core 00')
 await p.mouse.click(680,263)
 await state('ai-core')
 await p.selectOption('#slot-picker','C03')
 await state('inner')
 assert.equal(await p.isVisible('#silicon-nav'),false)
 await p.setViewportSize({width:390,height:844})
 await open('950dt-package')
 await p.click('#explode')
 await shot('exploded-mobile')
 assert.equal(await p.locator('#package-labels button:visible').count(),7)
 await open('ai-core&core=29')
 await state('ai-core')
 assert.equal(await p.inputValue('#core-picker'),'29')
 await shot('mobile')
 await pose()
 await p.mouse.click(173,425)
 await p.click('#unit-back')
 await p.getByRole('button',{name:'AI Die',exact:true}).click()
 await state('ai-die')
 assert.deepEqual(errors,[])
 console.log('PASS · 2 dies, 15 core units, picker, focus, navigation and mobile')
 }finally{await b.close()}
})()
