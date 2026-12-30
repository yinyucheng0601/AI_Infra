const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const base=process.env.PREVIEW_URL||'http://127.0.0.1:8926/'
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
    p.setDefaultTimeout(10000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.route(base+'?cluster=*',async route=>{
      const response=await route.fetch()
      const body=(await response.text()).replace('build().catch(error=>',`
        window.fleetProbe=()=>{
          const tags=new Set()
          fleetRoot.traverse(mesh=>{
            const mask=mesh.geometry?.attributes.partHover
            if(mask)mesh.userData.parts.forEach((tag,i)=>{if(mask.getX(i))tags.add(tag)})
          })
          const roofs=fleetPlan(fleetConfig()).slice(0,2).map(({x,z})=>{
            const v=fleetRoot.localToWorld(new THREE.Vector3(x,2.272,z+.38)).project(camera)
            return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)]
          })
          return {tags:[...tags],roofs}
        }
        build().catch(error=>`)
      await route.fulfill({response,body})
    })
    await p.goto(base+'?cluster=950-256&rack=1')
    await p.waitForFunction(()=>window.__atlas?.ready)
    const probe=()=>p.evaluate(()=>fleetProbe())
    const [first,second]=(await probe()).roofs
    const sample=async ([x,y])=>{
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      const image=await p.screenshot({clip:{x:x-4,y:y-4,width:9,height:9}})
      return p.evaluate(async png=>{
        const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(png),c=>c.charCodeAt(0))]))
        const ctx=new OffscreenCanvas(9,9).getContext('2d')
        ctx.drawImage(bitmap,0,0)
        const pixels=ctx.getImageData(0,0,9,9).data
        return [0,1,2].map(c=>Array.from({length:81},(_,i)=>pixels[4*i+c]).sort((a,b)=>a-b)[40])
      },image.toString('base64'))
    }
    const hover=async point=>{
      await p.mouse.move(...point)
      await p.waitForSelector('#hover-label:not([hidden])')
      return sample(point)
    }
    const brighter=(a,b)=>assert.ok(a.every((v,i)=>Math.abs(v*1.1-b[i])<=1.5),`${a} → ${b}`)
    const a=await sample(first),b=await sample(second)
    assert.deepEqual(await hover(first),a)
    brighter(b,await hover(second))
    await p.mouse.move(2,2)
    assert.deepEqual(await sample(second),b)
    await p.selectOption('#fleet-choices select:nth-of-type(2)','2')
    const c=await sample(first),d=await sample(second)
    brighter(c,a)
    brighter(b,d)
    const {tags}=await probe()
    assert.deepEqual(tags.sort(),['podCable:@1','podRack:2','podSwitch:1'])
    await p.screenshot({path:'review/migration/cluster-r02.png'})
    await p.click('#fleet-detail')
    await p.selectOption('#fleet-chip','3')
    assert.deepEqual((await probe()).tags,['podChip:3'])
    await p.selectOption('#fleet-id','flex-4')
    assert.deepEqual((await probe()).tags.sort(),['podChip:1','podPort:1','podPort:2','podPort:3','podPort:4'])
    assert.deepEqual(errors,[])
    console.log('PASS R01, R02 base → selection RGB',c,a,b,d,'hover, exit, link, chip and port masks')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
