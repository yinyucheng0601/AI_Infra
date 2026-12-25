const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH})
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6000)
  await p.goto('http://127.0.0.1:8816/wse-spatial-mapping/?device=ascend&autoplay=0')
  await p.waitForSelector('body[data-ready]',{state:'attached',timeout:20000})
  const click=s=>p.click(s)
  const shot=async name=>{
   await p.mouse.move(4,4)
   await p.waitForTimeout(200)
   await p.screenshot({path:'/private/tmp/dock-'+name+'.png'})
  }
  const check=async label=>{
   await p.waitForTimeout(160)
   const bad=await p.evaluate(()=>{
    const issues=[]
    const rect=n=>n.getBoundingClientRect()
    const pane=rect(document.querySelector('#wafer'))
    for(const n of document.querySelectorAll('nav button,nav select,#readout,.flyout button,.flyout select')){
     if(!n.getClientRects().length)continue
     const r=rect(n),x=r.left+r.width/2,y=r.top+r.height/2
     const tag=n.id||n.textContent
     if(n.closest('section')&&(r.left<pane.left||r.right>pane.right||r.top<pane.top||r.bottom>pane.bottom))issues.push('clipped '+tag)
     const hit=document.elementFromPoint(x,y)
     if(!document.querySelector(':popover-open')&&!n.contains(hit)&&n.id!=='readout')issues.push('covered '+tag+' by '+hit?.tagName+' '+hit?.id)
    }
    const boxes=[...document.querySelectorAll('header,nav,#transport>#readout')].filter(n=>n.offsetWidth)
    for(const [i,n] of boxes.entries())for(const m of boxes.slice(i+1)){
     const a=rect(n),b=rect(m)
     if(a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top)issues.push((n.id||n.tagName)+' overlaps '+(m.id||m.className))
    }
    return issues
   })
   if(bad.length)errors.push([label,bad])
  }
  await check('desktop')
  await click('#position-trigger')
  await click('#params')
  await p.waitForSelector('#heads')
  await p.keyboard.press('Escape')
  await shot('desktop')
  await click('[data-rank="1"] [data-block="23"]')
  await p.click('#position-trigger');await p.selectOption('#rank-choice','1');await p.keyboard.press('Escape')
  await p.click('#position-trigger');await p.selectOption('#block','23');await p.keyboard.press('Escape')
  const transform=()=>p.getAttribute('#wafer>svg>g','transform')
  const before=await transform()
  await click('[data-operand="0"][data-index="1"]');await click('#slice-trigger')
  await p.selectOption('#rounds','52')
  await p.selectOption('#heads','1')
  assert.equal(await p.innerText('#queue-index'),'qk_order[1271] · B23')
  await shot('slice')
  await p.keyboard.press('Escape')
  assert.equal(await transform(),before)
  await click('#step-next')
  assert.match(await p.innerText('#readout'),/K 3 \/ 4/)
  await click('#device-trigger')
  await p.waitForSelector('#devices button:focus')
  await p.keyboard.press('ArrowDown')
  await p.keyboard.press('Enter')
  assert.equal(await p.textContent('#devices [aria-pressed=true]'),'MTIA 300')
  await check('compare')
  await click('#device-trigger');await click('[data-device=wse]')
  await click('[data-content=fabric]')
  await check('network')
  await shot('network')
  await click('[data-content=compute]')
  await click('button[data-mode=both]')
  const stack=p.frameLocator('#architecture').locator('.model-stack')
  await stack.waitFor({state:'visible'})
  assert.equal(await stack.locator('.stack-layer').count(),40)
  assert.equal(await p.locator('#rotate,#linkbar').count(),0)
  await shot('split')
  for(const x of [360,630,824,965,1080]){
   await p.mouse.move((await p.locator('#divider').boundingBox()).x+7,410)
   await p.mouse.down();await p.mouse.move(x,410,{steps:5});await p.mouse.up()
   await check('split '+x)
  }
  await shot('tight')
  await p.dblclick('#divider')
  await click('button[data-mode=both]')
  await check('vertical')
  await shot('vertical')
  await click('button[data-mode=wafer]')
  for(const w of [1280,1120,1060,1024,820,768,540,430,390,360,320]){
   await p.setViewportSize({width:w,height:844})
   await check(w)
   if(w===390){
    await shot('mobile')
    await click('[data-operand="0"][data-index="1"]');await click('#slice-trigger')
    await check('mobile panel')
    await p.keyboard.press('Escape')
   }
  }
  assert.deepEqual(errors,[])
  console.log('PASS desktop, split, mobile, queue, hardware, playback')
 }finally{await browser.close()}
})()
