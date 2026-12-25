const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-background-networking']})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
  p.setDefaultTimeout(4500)
  const url='http://127.0.0.1:8816/wse-spatial-mapping/'
  const open=async query=>{
   await p.goto(url+query)
   await p.waitForSelector('body[data-ready]',{state:'attached',timeout:15000})
  }
  await open('?mode=graph&autoplay=0')
  const click=s=>p.locator(s).first().click()
  const crumb=id=>click('#hardware-path [data-level="'+id+'"]')
  const reset=()=>click('#wafer .pct')
  const path=()=>p.locator('#hardware-path button').allTextContents()
  const planes=async(expanded=true)=>{
   assert.deepEqual(await p.locator('#wafer [data-plane]').evaluateAll(ns=>ns.map(n=>n.dataset.plane)),['tensor','supernode','server','chip',...(expanded?['core']:[])])
   for(const [selector,count] of Object.entries({'[data-server]':8,'[data-column]':16,'[data-slot]':128,'[data-chip]':16,'[data-core]':120,'[data-die-pe]':480,'[data-sram-layer]':1,'[data-sram-core]':120,'[data-pe]':expanded?4:0,'[data-hw-unit]':expanded?16:0,'[data-hw-unit=shared-mem],[data-hw-unit=core-sram]':0,'[data-mapping]':expanded?4:3,'[data-rank]':0}))
    assert.equal(await p.locator('#wafer '+selector).count(),count,selector)
   assert.deepEqual(errors,[])
  }
  const checkServer=async(server,chip)=>{
   const scene=p.locator('#wafer [data-plane=server]')
   assert.equal(await p.getAttribute('[data-server][aria-pressed=true]','data-server'),String(server))
   for(const [device,symbol] of [['cpu','cpu'],['chip','npu']]){
    const sel='[data-'+device+']'
    assert.equal(await scene.locator(sel+' use[href="#deployment-hw-'+symbol+'"]').count(),16)
    assert.equal(await scene.locator(sel+'[aria-pressed=true]').getAttribute('data-'+device),String(chip))
   }
   const pairs=await scene.locator('[data-pair]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.pair,+n.closest('[data-frame]').dataset.frame,n.classList.contains('ep-copper-path')]))
   const expected=[]
   for(const base of [0,8])for(let i=base+1;i<=base+8;i++)for(let j=i+1;j<=base+8;j++)
    expected.push([i+'-'+j,1+base/8,i===chip||j===chip])
   assert.deepEqual(pairs.sort(),expected.sort())
   assert.equal(await scene.locator('[data-ep-copper-overlay]').count(),7)
   assert.equal(await scene.locator('[data-current=true]').getAttribute('data-frame'),String(Math.ceil(chip/8)))
  }
  const checkCore=async()=>{
   assert.equal(await p.locator('[data-assembly=core]').count(),1)
   assert.deepEqual(await p.locator('#wafer [data-plane]').evaluateAll(ns=>ns.map(n=>n.dataset.plane)),['tensor','supernode','server','chip','core'])
   assert.equal(await p.locator('[data-sram-layer]').count(),1)
   assert.equal(await p.locator('[data-sram-core]').count(),120)
   assert.equal(await p.locator('[data-core]').count(),120)
   assert.equal(await p.locator('[data-shared-tile]').count(),1)
   assert.equal(await p.locator('[data-plane=pe]').count(),0)
   assert.equal(await p.locator('[data-mapping]').count(),4)
   assert.equal(await p.getAttribute('[data-core][aria-pressed=true]','data-core'),(await path())[3])
   assert.equal(await p.getAttribute('[data-sram-core][aria-pressed=true]','data-sram-core'),(await path())[3])
   const [chip,core]=await Promise.all(['chip','core'].map(id=>p.locator('[data-assembly='+id+']').boundingBox()))
   assert(core.y>chip.y+chip.height)
   const pane=await p.locator('#wafer').boundingBox()
   assert(chip.y>pane.y&&core.y+core.height<pane.y+pane.height)
   assert(await p.locator('[data-mapping=chip]').evaluate(line=>{
    const hits=(i,selector)=>{
     const pt=line.points.getItem(i).matrixTransform(line.getScreenCTM())
     const b=document.querySelector(selector).getBoundingClientRect()
     return Math.hypot(b.x+b.width/2-pt.x,b.y+b.height/2-pt.y)<1
    }
    return hits(0,'[data-die-pe][aria-pressed=true]')&&hits(line.points.length-1,'[data-l1-inlet]')
   }))
   assert.equal(await p.locator('[data-pe]').count(),4)
   assert.equal(await p.locator('[data-hw-unit]').count(),16)
   assert.equal(await p.locator('[data-pe-link]').count(),4)
   assert.equal(await p.locator('[data-sram-layer] > polygon').count(),0)
   assert(await p.locator('#wafer [data-atlas-stage]').evaluateAll(nodes=>{
    const boxes=nodes.map(n=>n.getBoundingClientRect())
    return boxes.every((b,i)=>Math.abs(b.x+b.width/2-boxes[0].x-boxes[0].width/2)<1&&(!i||b.y>boxes[i-1].bottom))
   }),'single vertical stack')
   assert.equal(await p.getAttribute('[data-pe][aria-pressed=true]','data-pe'),(await path())[4].slice(2))
   assert(await p.locator('[data-pe]').evaluateAll(pes=>{
    const front=document.querySelector('#wafer').dataset.view==='Front'
    const bus=document.querySelector('[data-shared-tile]').getBoundingClientRect()
    const positions=pes.map(n=>n.getBoundingClientRect())
    if(!pes.every((n,i)=>+n.dataset.pe===i&&positions[i].top>bus.bottom&&
     [...n.querySelectorAll('[data-hw-unit]')].map(u=>u.dataset.hwUnit).join('/')==='local-mem/cube/vector/scalar'))return false
    if(front)return positions.every((p,i)=>i===0||p.left>positions[i-1].right)
    // Projected PE0/1 form the back row and PE2/3 form the front row.
    const [a,b,c,d]=positions
    return b.left>a.left&&d.left>c.left&&c.top>a.top&&d.top>b.top&&
     Math.abs((b.left-a.left)-(d.left-c.left))<1&&Math.abs((c.top-a.top)-(d.top-b.top))<1&&
     Math.abs((b.left-a.left)*(c.top-a.top)-(c.left-a.left)*(b.top-a.top))>1&&
     [...document.querySelectorAll('[data-pe-link]')].every(n=>n.querySelectorAll('line').length===2)
   }),'Atlas core package and native PE positions')
  }
  await click('button[data-mode=wafer]')
  await planes()
  await checkCore()
  assert.deepEqual(await path(),['Supernode (128)','S1','Chip #1','c0','PE0'])
  const tensorColors=()=>p.locator('[data-atlas-stage=tensor] [data-operand][aria-pressed=true]').evaluateAll(nodes=>nodes.map(n=>n.dataset.hue))
  assert.deepEqual(await tensorColors(),['#B1EF6B','#B1EF6B','#F2C45F'])
  assert.deepEqual(await p.locator('[data-mapping]').evaluateAll(paths=>paths.map(p=>p.getAttribute('stroke'))),Array(4).fill('#f4ca67'))
  assert.equal(await p.getAttribute('[data-slot][aria-pressed=true]','data-slot'),'1')
  for(const hardware of ['slot','cpu','chip','pe']){
   const selected=p.locator('[data-'+hardware+'][aria-pressed=true]')
   const faces=selected.locator('[data-volume]').first().locator('.silver-face')
   assert(await faces.count()>0,hardware+' selected silver surface')
   const fills=await faces.evaluateAll(ns=>ns.map(n=>getComputedStyle(n).fill))
   assert.equal(new Set(fills).size,3,hardware+' distinct face values')
   assert(fills.every(fill=>!fill.startsWith('url(')))
  }
  await checkServer(1,1)
  await click('[data-zoom=supernode]')
  await click('[data-server="2"] [data-slot="15"] text')
  await checkServer(2,15)
  await click('[data-server="1"] [data-slot="1"] text')
  await checkServer(1,1)
  await reset()
  await crumb('server')
  await click('[data-cpu="8"]')
  await checkServer(1,8)
  await reset()
  await click('[data-server="3"]')
  await click('[data-chip="10"]')
  await checkServer(3,10)
  assert.match(await p.getAttribute('[data-chip="10"]','aria-label'),/S3 · Chip #10 .E123-125/)

  await crumb('chip')
  await click('[data-die-core=c45][data-die-pe="2"]')
  await checkCore()
  await click('[data-pe="3"]')
  await crumb('pe')
  await click('[data-pe="3"] [data-hw-unit=vector]')
  await crumb('chip')
  assert.equal(await p.getAttribute('[data-sram-core][aria-pressed=true]','data-sram-core'),'c45')
  await click('[data-sram-core=c45]')
  await checkCore()
  assert.deepEqual(await path(),['Supernode (128)','S3','Chip #10','c45','PE3'])
  await click('[data-sram-core=c70]')
  await checkCore()
  await click('[data-sram-core=c45]')
  await checkCore()
  await reset()
  await click('[data-operand="1"][data-index="0"]')
  assert.match(await p.innerText('#readout'),/K 1/)
  await click('#step-next')
  assert.match(await p.innerText('#readout'),/K 2/)
  await click('#step-play')
  await p.waitForFunction(()=>document.querySelector('#step-play').textContent==='▶')
  assert.match(await p.innerText('#readout'),/K 4/)
  await click('#position-trigger')
  assert(await p.locator('#depth').isHidden())
  assert(await p.locator('#rank-choice').isHidden())
  await p.selectOption('#layers','21')
  assert.equal(await p.locator('[data-deployed=true]').count(),80)
  await p.selectOption('#ops','output')
  assert.deepEqual(await tensorColors(),['#B1EF6B','#BCA0F3','#F2C45F'])
  assert.equal(await p.locator('[data-deployed=true]').count(),64)
  await p.keyboard.press('Escape')
  assert.deepEqual(await path(),['Supernode (128)','S3','Chip #10','c45','PE3'])
  assert(!await p.isVisible('#mapping-kind'))
  const only=async id=>assert.deepEqual(await p.locator('#wafer [data-plane]').evaluateAll(ns=>ns.map(n=>n.dataset.plane)),[id])
  await click('[data-layout=drill]')
  await only('supernode')
  await click('[data-server="3"] [data-slot="10"] text')
  await only('server')
  await click('[data-chip="10"]')
  await only('chip')
  await click('[data-sram-core=c45]')
  await only('core')
  await click('[data-pe="3"] [data-hw-unit=cube]')
  await only('pe')
  assert.equal(await p.locator('[data-pe]').count(),1)
  await crumb('server')
  await only('server')
  await click('[data-layout=stack]')
  assert.deepEqual(await path(),['Supernode (128)','S3','Chip #10','c45','PE3'])
  await planes()
  const mouse=p.mouse
  async function drag(x,y,dx,dy){
   await mouse.move(x,y);await mouse.down();await mouse.move(x+dx,y+dy,{steps:3});await mouse.up()
  }
  // Measure final screen-space face edges, including PE tiles in both
  // the complete die and the magnified core. Camera scale may vary by pane.
  async function checkParallel(){
   const mono=await p.locator('#wafer').evaluate(pane=>{
    const stages=[...pane.querySelectorAll('[data-atlas-stage]')]
    const boxes=stages.map(n=>n.getBoundingClientRect())
    const scale=pane.querySelector('[data-plane]').getScreenCTM().a
    const gaps=boxes.slice(1).map((r,i)=>(r.top-boxes[i].bottom)/scale)
    const lit=pane.classList.contains('lit')
    return {lit,visible:!pane.querySelector('#rank-material').hidden,
     gaps,scale,limit:pane.clientWidth<pane.clientHeight*.92?68:30,
     volumes:stages.slice(1).every(n=>n.querySelector('[data-volume] .atlas-face')),
     taps:pane.querySelectorAll('[data-read-tap]').length,
     plain:[...pane.querySelectorAll('[data-atlas-stage=core] polygon')].every(el=>getComputedStyle(el).stroke==='none'),
     continuous:[...pane.querySelectorAll('[data-pe-link]')].every(el=>!el.hasAttribute('mask')),
     masked:!!pane.querySelector('.atlas-wire[mask]')}
   })
   assert(mono.volumes&&mono.lit===mono.visible,JSON.stringify(mono))
   if(mono.lit)assert(mono.masked&&mono.taps===4&&mono.plain&&mono.continuous,JSON.stringify(mono))
   // Font hinting on projected frame captions rounds to screen pixels.
   assert(mono.gaps.every(x=>x>0&&Math.abs(x-mono.limit)*mono.scale<2),JSON.stringify(mono))
   console.log(mono.lit?'Rank Mono':'SVG fallback','stack gaps',mono.gaps.map(Math.round))

   const report=await p.locator('#wafer [data-atlas-stage]').evaluateAll(stages=>{
    const cap=document.querySelector('[data-operand] rect').getScreenCTM()
    const axes=[[cap.a,cap.b],[cap.c,cap.d],[0,1]]
    return stages.map(stage=>{
     let count=0,max=0,worst=''
     for(const node of stage.querySelectorAll('rect,polygon')){
      if(node.closest('defs,clipPath,mask,pattern'))continue
      const matrix=node.getScreenCTM()
      const pts=node.points?[...node.points]:[[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>({x,y}))
      for(let i=0;i<pts.length;i++){
       const a=pts[i],b=pts[(i+1)%pts.length]
       const x=b.x-a.x,y=b.y-a.y
       const dx=matrix.a*x+matrix.c*y,dy=matrix.b*x+matrix.d*y
       if(Math.hypot(dx,dy)<1e-6)continue
       const deg=Math.min(...axes.map(([u,v])=>Math.atan2(Math.abs(dx*v-dy*u),Math.abs(dx*u+dy*v))))*180/Math.PI
       count++
       if(deg>max){max=deg;worst=node.outerHTML.slice(0,120)}
      }
     }
     return {stage:stage.dataset.atlasStage,count,max,worst}
    })
   })
   for(const r of report)assert(r.count>0&&r.max<.005,JSON.stringify(r))
   console.log('2.5D edges',report.map(r=>r.stage+' '+r.count).join(', '),'max error',Math.max(...report.map(r=>r.max)).toFixed(5),'degrees')
  }
  async function checkView(i){
   const dial=p.frameLocator('#atlas').locator('#cycle-view')
   for(let j=0;j<3&&await p.getAttribute('#wafer','data-view')!==['2.5D','Front','Side'][i];j++)await dial.click()
   await reset()
   await checkServer(3,10)
   assert(await p.locator('[data-pair]').evaluateAll(wires=>wires.every(wire=>{
    const chips=wire.dataset.pair.split('-')
    return chips.every((id,k)=>{
     const pad=document.querySelector('[data-chip="'+id+'"] [data-peer="'+chips[1-k]+'"]')
     const end=wire.getPointAtLength(k*wire.getTotalLength()).matrixTransform(wire.getScreenCTM())
     const socket=new DOMPoint(pad.cx.baseVal.value,pad.cy.baseVal.value).matrixTransform(pad.getScreenCTM())
     return Math.hypot(end.x-socket.x,end.y-socket.y)<.1
    })
   })),'mesh contacts match all 112 ports')
   assert(await p.locator('[data-server],[data-chip],[data-cpu]').evaluateAll((nodes,view)=>nodes.every(n=>{
    const block=n.querySelector('[data-solid]')
    const cap=block.lastElementChild.firstElementChild.getScreenCTM()
    const direction=[1,0,-1][view]
    return block.childElementCount===(view===1?1:3)&&
      Math.abs(cap.b/cap.a-direction*.108)<.001&&Math.abs(cap.c/cap.a+direction*.44)<.001
   }),i),'projected device faces')
   assert.equal(await p.locator('[data-chip] [data-solid]').count(),16*(i===1?2:8))
   for(let n=0;n<2;n++)await click('#wafer .zoom button:last-of-type')
   assert.equal(await p.innerText('#wafer .pct'),'400%')
   if(i===0)await checkParallel()
   const tile=p.locator('[data-die-core=c45][data-die-pe="1"]')
   const {x,y,width:w,height:h}=await p.locator('#wafer').boundingBox()
   const center=async()=>{const b=await tile.boundingBox();return [b.x+b.width/2,b.y+b.height/2]}
   for(const [a,c] of [[65,47],[15,h/2],[w-18,h/2],[w*.5,10],[w*.5,h-10],[w*.5,h*.5]]){
    const [cx,cy]=await center()
    const dx=x+a-cx,dy=y+c-cy,steps=Math.ceil(Math.max(Math.abs(dx)/(w*.31),Math.abs(dy)/(h*.31)))
    for(let k=0;k<steps;k++)await drag(x+w*.49,y+h*.5,dx/steps,dy/steps)
    const [tx,ty]=await center()
    assert(Math.hypot(x+a-tx,y+c-ty)<4,JSON.stringify([i,a,c,tx-x,ty-y]))
    assert(await tile.evaluate((n,[x,y])=>{const el=document.elementFromPoint(x,y);return n.contains(el)||!!el.closest('nav,button,select')},[tx,ty]),'hit '+[i,tx,ty])
   }
   await mouse.click(x+w*.5,y+h*.5)
   assert.equal((await path()).at(-1),'PE1')
   await checkCore()
   await reset()
   await planes()
   assert(await p.locator('[data-sram-core]').evaluateAll(ns=>ns.every(n=>{
    const x=el=>{const b=el.getBoundingClientRect();return b.x+b.width/2}
    const c=document.querySelector('[data-core="'+n.dataset.sramCore+'"]')
    const cells=[...c.querySelectorAll('[data-die-pe]')]
    return Math.abs(x(n)-(x(cells[0])+x(cells[3]))/2)<1
   })))
   console.log('400% / pan / hit / reset',w,h,i)
  }
  for(let layout=0;layout<3;layout++){
   if(layout){
    await click('button[data-mode=both]')
    const {x,y,width,height}=await p.locator('#divider').boundingBox()
    await drag(x+width/2,y+height/2,layout===1?-80:0,layout===2?-55:0)
    await p.waitForTimeout(160)
   }
   for(let i=0;i<3;i++)await checkView(i)
  }
  await click('button[data-mode=wafer]')
  await p.setViewportSize({width:390,height:844})
  await p.waitForTimeout(200)
  await p.frameLocator('#atlas').locator('#cycle-view').click()
  await p.waitForSelector('#wafer[data-view="2.5D"]')
  await checkParallel()
  await planes()
  await checkCore()
  await crumb('chip')
  await planes(false)
  await crumb('core')
  await checkCore()
  await reset()
  await click('#device-trigger');await click('[data-device=wse]')
  assert.equal(await p.locator('#wafer [data-rank]').count()>0,true)
  await click('#device-trigger');await click('[data-device=atlas]')
  await planes()
  assert.deepEqual(errors,[])
  console.log('PASS WSE Atlas')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
