const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-background-networking']});try{
const p=await b.newPage({viewport:{width:1440,height:900}, reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400) console.log(r.url())});await p.goto('http://127.0.0.1:8816/wse-spatial-mapping/?device=ascend&autoplay=0');await p.waitForSelector('body[data-ready]',{state:"attached",timeout:10000});
p.setDefaultTimeout(5000)
const arch=p.frameLocator('#architecture')
const rail=arch.locator('#stage-labels')
const stage=i=>arch.locator('[data-stage="'+(i-1)+'"]').click()
const dial=p.frameLocator('#atlas').locator('#cycle-view')
const assertView=async i=>{
 const expected=['2.5D','Front','Side'][i]
 for(let n=0;n<3&&await p.getAttribute('#wafer','data-view')!==expected;n++)await dial.click()
 const assert=require('node:assert/strict')
 assert.equal(await p.getAttribute('#wafer','data-view'),expected)
 assert.equal(await p.getAttribute('#graph','data-view'),'Front')
 assert.match(await dial.getAttribute('aria-label'),new RegExp(expected))
}
const assert=require('node:assert/strict')
const ready=async()=>{await p.reload();await p.waitForSelector("body[data-ready]",{state:"attached"})}
const choose=async(s,i)=>p.selectOption(s,String(i))
const action=async a=>p.locator('[data-action="'+a+'"]').first().click()
const read=()=>p.getAttribute('#readout b','data-tip')
const slots=()=>p.locator('[data-buffer]').evaluateAll(ns=>ns.map(n=>n.textContent))
await require("./verify-planes.cjs")(p,assertView);await ready()
assert.equal(await p.locator('script[src*="gemv"]').count(),0)
assert.equal(await p.locator('#wafer [data-jump],#graph .plane').count(),0)
assert.equal(await p.locator('[data-block]').count(),48)
assert.deepEqual(await slots(),['L0ABF1632 × 128','L0BBF16128 × 128','L0CFP3232 × 128'])
for(let i=0;i<3;i++){
 if(i)await ready()
 await assertView(i)
 await p.click('#position-trigger');await p.click('[data-depth="0"]')
 const planes=await p.locator('[data-surface]').evaluateAll(ns=>ns.map(n=>[n.dataset.surface,n.getBoundingClientRect().y]))
 assert.deepEqual(planes.map(n=>n[0]),['tensor','tile','hardware'])
 assert(planes[0][1]<planes[1][1]&&planes[1][1]<planes[2][1])
 assert.equal(await p.locator('[data-block]').count(),48)
 await action('block/1/23')
 assert.equal(await p.inputValue('#block'),'23')
 assert.equal(await p.inputValue('#rank-choice'),'1')
 assert.equal(await p.locator('[data-core]').getAttribute('data-owner'),'1')
 await action('block/1/23')
 assert.equal(await p.locator('[data-block]').count(),24)
 await action('block/1/22')
 assert.equal(await p.locator('[data-core="22"]').count(),1)
 await action('block/1/22')
 assert.equal(await p.locator('[data-unit]').count(),5)
 await action('unit/mte1')
 assert.match(await read(),/TEXTRACT/)
 await action('unit/vector')
 assert.match(await read(),/TPUSH/)
 await p.click('#position-trigger');await p.click('#params');await choose('#sparse-block',4)
 assert.equal(await p.inputValue('#block'),'0')
 assert.match(await p.innerText('#queue-index'),/qk_order\[24\]/);await p.keyboard.press('Escape')
 await action('slice/3')
 assert.match(await read(),/384:512/)
 await p.click('#position-trigger');await p.click('#params');await choose('#heads',1);await p.keyboard.press('Escape')
 await action('unit/cube')
 assert.match(await read(),/Event 3/)
 await require('./pick-model.cjs')(p,'#ops','pv')
 assert.equal(await p.getAttribute('#wafer','data-inspect'),'core')
 assert.match(await read(),/Event 7/)
 await p.click('#overview')
 assert.deepEqual(await slots(),['L0ABF1632 × 32','L0BBF1632 × 512','L0CFP3232 × 512'])
 assert.match(await read(),/Event 7/)
 await p.click('#position-trigger');await p.click('#params');await choose('#heads',0);await p.keyboard.press('Escape')
 await require('./pick-model.cjs')(p,'#ops','qk')
 await p.click('#position-trigger');await choose('#block',6);await p.keyboard.press('Escape')
 await p.click('#position-trigger');await p.click('#params');await choose('#sparse-block',1);await p.keyboard.press('Escape')
 await p.click('#position-trigger');await p.click('[data-depth="1"]')
 await action('slice/1')
 console.log('QK / PV · logical block, slice, sync',i)
}
await p.click('#step-play')
await p.waitForFunction(()=>document.querySelector('#step-play').textContent==='▶')
assert.equal(await p.locator('[data-operand="0"][aria-pressed=true]').getAttribute('data-index'),'3')
await p.click('#position-trigger');await p.click('#locate')
assert.equal(await p.getAttribute('body','data-mode'),'both')
await p.click('#position-trigger');await p.click('[data-depth="0"]')
assert.equal(await p.locator('#layers option').count(),40)
assert.equal(await arch.locator('#stage-labels button').count(),7)
await stage(1)
const ticks=arch.locator('.layer-player .layer-button')
assert.equal(await ticks.count(),40)
for(const [i,node] of [[0,'attn/window'],[1,'engram'],[2,'attn/compress'],[19,'attn/shared_indices'],[20,'attn/index/candidate_mask'],[24,'attn/index/shared_k']]){
 await ticks.nth(i).click()
 assert.equal(await p.inputValue('#layers'),String(i))
 assert.equal(await arch.locator('.layer-frame strong').textContent(),String(i).padStart(2,'0'))
 assert.equal(await arch.locator('[data-node-id="v41/layer/'+i+'/'+node+'"]').count(),1)
 assert.equal(await arch.locator('[data-node-id="v41/embed"]').count(),0)
 const base='v41/layer/'+i+'/'
 if(node==='attn/shared_indices'){
  const bounds=part=>arch.locator('[data-node-id="'+base+part+'"]').boundingBox()
  const [op,kv,top]=await Promise.all(['attn','attn/shared_kv','attn/shared_indices'].map(bounds))
  assert(kv.x>op.x+op.width && top.x>op.x+op.width && kv.y+kv.height<top.y)
 }
 for(const [src,sub,out] of [['input','attention','middle'],['middle','ffn','output']]){
  const post=base+sub+'/post'
  const mark=arch.locator('[data-node-id="'+post+'"] [data-residual-variant="add"] .add-mark')
  assert.equal(await mark.getAttribute('d'),'M4 12h16M12 4v16')
  const lanes=arch.locator('.pto-dv4-mhc-bundle-line[data-report-residual="true"][data-source="'+base+src+'"][data-target="'+post+'"]')
  assert.equal(await lanes.count(),4,'L'+i+' '+sub+' residual')
  assert(await arch.locator('[data-source="'+post+'"][data-target="'+base+out+'"]').count()>0)
 }
}
assert.equal(await arch.locator('#play').isVisible(),false)
assert.equal(await arch.locator('.details').count(),0)
const firstRow=await rail.locator('button').first().boundingBox()
const thumbRow=()=>rail.evaluate(el=>parseFloat(getComputedStyle(el,'::after').top)/el.firstElementChild.getBoundingClientRect().height-.5)
assert.equal(await thumbRow(),0)
const x=firstRow.x+12,y=firstRow.y+firstRow.height/2
await p.mouse.move(x,y);await p.mouse.down()
await p.mouse.move(x,y+firstRow.height*.35,{steps:4})
const camera=()=>arch.locator('#canvas').evaluate(n=>getComputedStyle(n).transform)
await p.waitForTimeout(100)
const mid=await camera()
assert(Math.abs(await thumbRow()-.35)<.05)
await p.mouse.move(x,y+firstRow.height*.8,{steps:4})
await p.waitForTimeout(100)
assert.notEqual(mid,await camera())
await p.mouse.up()
assert.equal(await arch.locator('.deepseek-step-number').textContent(),'02')
await p.mouse.move(x,y+firstRow.height)
await p.mouse.down()
await p.mouse.move(x,y+firstRow.height*3,{steps:8})
await p.mouse.up()
assert.equal(await arch.locator('.deepseek-step-number').textContent(),'04')
assert.equal(await thumbRow(),3)
assert.equal(await p.inputValue('#layers'),'24')
await p.mouse.down()
await p.mouse.move(x,y+.2*firstRow.height,{steps:8});await p.mouse.up()
assert.equal(await arch.locator('.deepseek-step-number').textContent(),'01')
for(let i=3;i<=7;i++){
 await stage(i)
 assert.equal(await arch.locator('.deepseek-step-number').textContent(),'0'+i)
 assert.equal(await thumbRow(),i-1)
}
await rail.locator('button').first().focus()
assert.deepEqual(await rail.locator('button').evaluateAll(rows=>rows.filter(b=>getComputedStyle(b).color==='rgb(255, 255, 255)').map(b=>b.dataset.stage)),['6'])
await stage(3)
for(let i=0;i<40;i++){
 await require('./pick-model.cjs')(p,'#layers',i)
 const opts=await p.locator('#ops option').evaluateAll(ns=>ns.map(n=>n.value))
 for(const key of opts){
  await require('./pick-model.cjs')(p,'#ops',key)
  assert.equal(await arch.locator('.linked').getAttribute('data-bind'),key)
  const count={query:64,query_projection:64,kvproj:32,qk:24,pv:24,output:16,grouped_o_projection:16}[key]
  assert.equal(await p.locator('[data-block]').count(),count*2)
  assert.match(await read(),new RegExp('L'+i+' ·'))
 }
}
console.log('V4.1 · all 40 layer bindings')
await require('./pick-model.cjs')(p,'#layers',0);await require('./pick-model.cjs')(p,'#ops','query')
await arch.locator('[data-bind=kvproj]').click()
assert.equal(await p.inputValue('#ops'),'kvproj')
await stage(2)
await p.click('#position-trigger');await p.click('#locate')
assert.equal(await arch.locator('.linked').getAttribute('data-bind'),'kvproj')
await ready()
await p.click('button[data-mode=both]')
{
const assert=require('node:assert/strict'),mouse=p.mouse
async function drag(x,y,dx,dy){
 await mouse.move(x,y);await mouse.down();await mouse.move(x+dx,y+dy,{steps:3});await mouse.up()
}
async function verify(pane,v,rank=false){
 const sel='#'+pane, g=pane==='graph'
 if(g&&await arch.locator('.stack-layer.chosen').isVisible()){await arch.locator('.stack-layer.chosen').click();await stage(3)}
 await assertView(v)
 await (g?arch.locator('#fit'):p.locator(sel+' .pct')).click()
 for(let i=0;i<2;i++)await (g?arch.locator('#zoom-in'):p.locator(sel+' .zoom button:last-of-type')).click()
 assert.equal(await (g?arch.locator('#fit'):p.locator(sel+' .pct')).innerText(),'400%')
 const node=g?'[data-bind].linked':rank==='chip'?'[data-trace-core="41"]':rank?'[data-rank="1"] [data-block="21"]':'[data-buffer=L0B]'
 const target=(g?arch.locator(node):p.locator(sel+' '+node)).first()
 const center=async()=>{const b=await target.boundingBox();return [b.x+b.width/2,b.y+b.height/2]}
 const {x,y,width:w,height:h}=await p.locator(sel).boundingBox()
 for(const [a,b] of [[68,49],[g?8:24,h/2],[w-22,h/2],[w*.5,12],[w*.5,h-9],[w*.5,h*.5]]){
  const [cx,cy]=await center()
  let dx=x+a-cx,dy=y+b-cy,steps=Math.ceil(Math.max(Math.abs(dx)/(w*.31),Math.abs(dy)/(h*.31)))
  for(let i=0;i<steps;i++)await drag(x+w*.49,y+h*.5,dx/steps,dy/steps)
  const [tx,ty]=await center()
  assert(Math.hypot(x+a-tx,y+b-ty)<4,JSON.stringify([pane,v,a,b,tx-x,ty-y]))
  const hit=await target.evaluate((n,[x,y])=>{const root=document.elementFromPoint(x,y);const el=root.shadowRoot?.elementFromPoint(x,y)||root;return [n.contains(el),el.closest('button,nav,select')?.tagName||el.tagName,el.className.baseVal||el.className]},[tx,ty])
  if(!hit[0]&&!['BUTTON','NAV','SELECT'].includes(hit[1]))throw Error(JSON.stringify({pane,v,a,b,hit}))
 }
 await mouse.click(x+w*.5,y+h*.5)
 if(g)assert.equal(await p.locator(sel).getAttribute('data-view'),'Front')
 else if(rank==='chip'){
  assert.equal(await target.getAttribute('aria-pressed'),'true')
  const id=await p.inputValue('#block')
  await mouse.click(x+w*.5,y+h*.5)
  assert.equal(await target.getAttribute('aria-pressed'),'false')
  assert.equal(await p.inputValue('#block'),id)
 }else if(rank){
  assert.equal(await p.locator('[data-expands]').getAttribute('data-expands'),'1/21')
  await p.click('#position-trigger');await p.selectOption('#rank-choice','0');await p.keyboard.press('Escape')
 }else assert.equal(await p.locator('[data-buffer=L0B]').getAttribute('aria-pressed'),'true')
 await (g?arch.locator('#fit'):p.locator(sel+' .pct')).click()
 console.log('400% + edges + click + reset',rank==='chip'?'chip':rank?'rank':pane,v)
}
await require('./pick-model.cjs')(p,'#layers','20')
for(const mode of ['graph','wafer','both']){
 await p.click('button[data-mode='+mode+']')
 if(mode==='both'){
  let b=await p.locator('#divider').boundingBox()
  await drag(b.x+7,450,90,0)
  assert((await p.locator('#graph').boundingBox()).width>710)
 }
 for(const pane of (mode==='both'?['graph','wafer']:[mode]))for(const v of (pane==='graph'?[0]:[0,1,2])){
  await verify(pane,v)
  if(pane==='wafer'){await verify(pane,v,true);await verify(pane,v,'chip')}
 }
}
await p.click('button[data-mode=both]');await p.locator('#divider').dblclick()
console.log(await p.locator('#graph').boundingBox())
for(const pane of ['graph','wafer'])for(const v of (pane==='graph'?[0]:[0,1,2])){
  await verify(pane,v)
  if(pane==='wafer'){await verify(pane,v,true);await verify(pane,v,'chip')}
 }

}
await ready();await p.click('#position-trigger');await p.click('#locate')
{
const assert=require('node:assert/strict')
for(let v=0;v<2;v++){
 if(v)await p.click('button[data-mode=both]')
 await p.locator('#divider').dblclick()
 for(const pane of ['graph','wafer']){
  await assertView(0);await (pane==='graph'?arch.locator('#fit'):p.locator('#'+pane+' .pct')).click()
  for(let i=0;i<2;i++)await (pane==='graph'?arch.locator('#zoom-in'):p.locator('#'+pane+' .zoom button:last-of-type')).click()
  const n=(pane==='graph'?arch.locator('[data-bind].linked'):p.locator('[data-buffer=L0B]')).first()
  const panel=await p.locator('#'+pane).boundingBox()
  const rect=await n.boundingBox(),dx=720-(rect.x+rect.width/2),dy=450-(rect.y+rect.height/2)
  const k=Math.ceil(Math.max(Math.abs(dx)/panel.width,Math.abs(dy)/panel.height)*3)
  await p.keyboard.down('Shift')
  for(let i=0;i<k;i++){
   const x=panel.x+panel.width/2,y=panel.y+panel.height/2
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx/k,y+dy/k,{steps:2});await p.mouse.up()
  }
  await p.keyboard.up('Shift')
  const after=await n.boundingBox()
  console.log('split target',pane,v,after)
  assert(Math.hypot(after.x+after.width/2-720,after.y+after.height/2-450)<3)
  const probe=Math.min(18,(v?after.height:after.width)*.24)
  const result=await n.evaluate((n,{v,probe})=>[-probe,probe].map(d=>document.elementsFromPoint(720+(v?0:d),450+(v?d:0)).some(t=>n.contains(t))),{v,probe})
  console.log(pane,v,probe,result)
  assert.deepEqual(result,pane==='graph'?[true,false]:[false,true])
 }
}
}
await p.reload();await p.waitForSelector("body[data-ready]",{state:"attached"})
await p.click('#device-trigger');await p.click('[data-device=mtia]')
await require('./verify-mtia.cjs')(p,dial,assertView)
require('node:assert/strict').deepEqual(errors,[])
}finally{await b.close()}})()
