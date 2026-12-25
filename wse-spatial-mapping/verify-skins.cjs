// Run on the actual preview. Every selection below uses a live control.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-background-networking']})
 try{
  const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.setDefaultTimeout(7000)
  const ready=()=>p.waitForSelector('body[data-ready]',{state:'attached',timeout:25000})
  await p.goto('http://127.0.0.1:8816/wse-spatial-mapping/?device=ascend&autoplay=0')
  await ready()
  const id=()=>p.getAttribute('body','data-skin')
  const menu=p.locator('#skin-menu')
  const button=p.locator('#skin-trigger')
  const options=['graphite','copper','rack','wire']
  const state=()=>p.evaluate(()=>({
   selection:['layers','ops','rank-choice','block','tiling'].map(id=>document.getElementById(id).value).concat([
    document.getElementById('readout').textContent,document.getElementById('wafer').dataset.inspect,
    document.querySelector('[data-depth][aria-pressed=true]')?.dataset.depth]),
   viewport:[document.getElementById('wafer').dataset.view,...Array.from(document.querySelectorAll('section>svg>g'),g=>g.getAttribute('transform'))],
   board:Array.from(document.querySelectorAll('[data-mt][aria-pressed=true]'),n=>n.dataset.mt),
   mode:document.body.dataset.mode
  }))
  const choose=async key=>{
   const before=await state()
   await p.click('#device-trigger');await button.click()
   await menu.waitFor()
   assert.deepEqual(await menu.locator('button').evaluateAll(ns=>ns.map(n=>n.dataset.finish)),options)
   assert.equal(await menu.locator('[aria-checked=true]').getAttribute('data-finish'),await id())
   await menu.locator('[data-finish="'+key+'"]').click()
   assert(await menu.isHidden())
   assert.equal(await id(),key)
   assert.deepEqual(await state(),before)
  }
  const action=k=>p.locator('[data-action="'+k+'"]').first().click()
  assert.equal(await id(),'graphite')
  await action('inspect/rank')
  await p.click('#device-trigger');await button.click()
  await p.keyboard.press('Escape')
  assert(await menu.isHidden())
  if(await p.isVisible('#devices'))await p.keyboard.press('Escape')
  assert.equal(await p.getAttribute('#wafer','data-inspect'),'rank')
  await p.click('#device-trigger');await button.click()
  await menu.locator('[aria-checked=true]').press('End')
  await p.keyboard.press('Enter')
  assert.equal(await id(),'wire')
  const checkPicks=async(selector)=>{
   const hidden=await p.locator(selector).evaluateAll(nodes=>nodes.filter(n=>{
    const r=n.getBoundingClientRect()
    return !n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   }).map(n=>n.dataset.face||n.dataset.slice||n.dataset.block))
   assert.deepEqual(hidden,[],selector+' occluded: '+hidden)
  }
  const dial=p.frameLocator('#atlas').locator('#cycle-view')
  for(const key of options){
   await choose(key)
   for(let view=0;view<3;view++){
    assert.equal(await p.locator('[data-rank]').count(),2)
    assert.equal(await p.locator('[data-block][aria-pressed=true]').count(),1)
    assert.equal(await p.locator('[data-core]').count(),1)
    assert.equal(await p.locator('[data-tray],[data-tier],#spill,[fill*="spill"]').count(),0)
    await checkPicks('[data-block],[data-face]')
    for(const [r,id] of [[0,0],[1,23],[0,23],[1,0],[0,6]]){
     await p.click('[data-rank="'+r+'"] [data-block="'+id+'"]')
     assert.equal(await p.getAttribute('[data-core]','data-core'),String(id))
     assert.equal(await p.getAttribute('[data-expands]','data-expands'),r+'/'+id)
     assert.equal(await p.getAttribute('[data-block][aria-pressed=true]','data-block'),String(id))
     assert.equal(await p.getAttribute('[data-core]','data-owner'),String(r))
    }
    await p.click('[data-face=MTE2]')
    assert.match(await p.getAttribute('#readout b','data-tip'),/TLOAD/)
    await p.click('[data-slice="2"]')
    assert.match(await p.getAttribute('#readout b','data-tip'),/256:384/)
    await p.click('#step-back')
    await dial.click()
   }
  }
  console.log('PASS paired Ranks × 4 finishes × 3 projections, keyboard and direct picks')
  await require('./pick-model.cjs')(p,'#layers','0')
  await require('./pick-model.cjs')(p,'#ops','query')
  await p.click('#position-trigger');await p.click('[data-depth="0"]')
  assert.equal(await p.locator('[data-rank="1"] [data-block]').count(),64)
  for(const key of options){
   await choose(key)
   await checkPicks('[data-block],[data-face]')
  }
  await p.click('[data-rank="1"] [data-block="63"]')
  assert.equal(await p.inputValue('#block'),'63')
  await p.click('#overview')
  await require('./pick-model.cjs')(p,'#layers','20')
  await p.click('#position-trigger');await p.selectOption('#block','6');await p.keyboard.press('Escape')
  await p.click('#device-trigger');await p.click('[data-device=compare]')
  await p.click('[data-mt=p30]')
  await p.click('button[data-mode=both]')
  await p.click('#wafer .pct')
  await p.click('#wafer .zoom button:last-of-type')
  await p.click('#wafer .zoom button:last-of-type')
  assert.equal(await p.innerText('#wafer .pct'),'400%')
  const box=await p.locator('#wafer').boundingBox()
  await p.mouse.move(box.x+260,440);await p.mouse.down();await p.mouse.move(box.x+324,402,{steps:4});await p.mouse.up()
  for(const key of options)await choose(key)
  await p.reload();await ready()
  assert.equal(await id(),'wire')
  await p.click('#device-trigger');await p.click('[data-device=mtia]')
  for(const key of options){
   await choose(key)
   assert.equal(await p.frameLocator('#mtia').locator('html').getAttribute('data-finish'),key==='graphite'?null:key)
  }
  await p.click('#device-trigger');await p.click('[data-device=wse]')
  await p.setViewportSize({width:390,height:810})
  await p.waitForSelector('#wafer.portrait')
  await checkPicks('[data-block],[data-face]')
  await p.click('#device-trigger');await button.click()
  await menu.waitFor()
  const b=await menu.boundingBox()
  assert(b.x>=0&&b.x+b.width<=390)
  await p.mouse.click(8,400)
  assert(await menu.isHidden())
  await choose('graphite')
  assert.deepEqual(errors,[])
  console.log('PASS 64 blocks, 400% split camera, PE mapping, saved skin, native MTIA and mobile menu')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
