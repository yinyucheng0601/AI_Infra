const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {resolve}=require('node:path')
const base=process.env.PREVIEW_URL||'http://127.0.0.1:8926/'
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  // Test-only access to the actual scene. No debug globals in either build.
  const url=base+'?board=L1.02'
  await p.route(url,async r=>{
   const response=await r.fetch()
   const body=(await response.text()).replace('build().catch(error=>',
    'window.lighting={camera,controls,detailRoot,orbitCenter,THREE,boards,requestRender,brass,silver,key,scene,rack};build().catch(error=>')
   await r.fulfill({response,body})
  })
  await p.goto(url)
  await p.waitForFunction(()=>window.__atlas?.ready)
  await p.mouse.move(1,1)
  const shot=async(name,clip={x:400,y:240,width:640,height:420})=>{
   await p.waitForFunction(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
   return p.screenshot({clip,path:resolve(__dirname,'../review/round-04/'+name+'.png')})
  }
  const info=await p.evaluate(()=>{
   const {brass,silver,rack,scene,key}=lighting
   const parts={}
   rack.traverse(m=>{
    if(m.material!==brass)return
    for(const tag of m.userData.parts){
     const kind=(tag||m.parent.name).split(':')[0]
     parts[kind]=(parts[kind]||0)+1
    }
   })
   return {parts,plain:!brass.map&&!silver.map,room:brass.envMap===scene.environment&&silver.envMap===scene.environment,
    shadow:key.shadow.map?.width,reflection:brass.envMapIntensity,intensity:key.shadow.intensity}
  })
  assert.ok(info.plain&&info.room&&info.shadow>0)
  assert.equal(info.parts.switchModule,32)
  assert.equal(info.parts.socket,96)
  assert.ok(info.parts.port&&info.parts.powerPlug&&info.parts.psu&&info.parts.link)
  const focus=async(direction,module=false)=>p.evaluate(({direction,module})=>{
   const {camera,controls,detailRoot,orbitCenter,THREE,boards,requestRender}=lighting
   const row=boards.fabric.modules[3]
   const local=module?[-.013,row.y,row.z]:[.028,row.y-.005,-.154]
   const center=detailRoot.children[0].localToWorld(new THREE.Vector3(...local))
   camera.position.set(...direction).normalize().multiplyScalar(3.9).add(center)
   orbitCenter.copy(center);controls.target.copy(center);controls.update();requestRender()
  },{direction,module})
  await focus([1,.44,-.81])
  await shot('socket-side')
  await p.mouse.move(761,455)
  await p.locator('#hover-label').waitFor({timeout:5000})
  assert.match(await p.innerText('#hover-label'),/正交对接座/)
  await p.mouse.move(1,1)
  await focus([1,.1,.37])
  const reflected=await shot('socket-front')
  const light=async(reflection,intensity)=>p.evaluate(({reflection,intensity})=>{
   lighting.brass.envMapIntensity=reflection
   lighting.key.shadow.intensity=intensity
   lighting.requestRender()
  },{reflection,intensity})
  await light(0,info.intensity)
  assert.ok(!reflected.equals(await shot('socket-no-environment')))
  await light(info.reflection,info.intensity)
  await focus([1,.55,-.8],true)
  await shot('module-base')
  await p.click('#navigation [data-view="compute"]')
  await p.click('#navigation [data-view="inner"]')
  await p.click('#options-toggle')
  await p.uncheck('#show-board')
  await p.keyboard.press('Escape')
  await p.mouse.move(1,1)
  const board={x:365,y:146,width:720,height:625}
  const shadows=await shot('blade-shadow',board)
  await light(info.reflection,0)
  assert.ok(!shadows.equals(await shot('blade-no-shadow',board)))
  await light(info.reflection,info.intensity)
  assert.deepEqual(errors,[])
  console.log('PASS shared metals, room reflection, socket hover, blade shadows')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
