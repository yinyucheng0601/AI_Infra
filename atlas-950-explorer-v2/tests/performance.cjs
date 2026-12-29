// Run against a standalone build, optionally passing an older index.html for comparison.
// Chrome timings are diagnostic only. Picking must agree with exhaustive raycasting.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')

;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,reducedMotion:'reduce'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const path=process.argv[2]||resolve(__dirname,'../index.html')
    // Expose private references only in the test page, never in the published file.
    const html=readFileSync(path,'utf8').replace('build().catch(error',
      'window.probe={selectView,renderer,controls,hitAt,requestRender,raycaster,rack,clickTargets,detailTargets};build().catch(error')
    const url='http://localhost:8926/'
    await page.route(url,r=>r.fulfill({body:html,contentType:'text/html'}))
    await page.goto(url)
    await page.waitForFunction(()=>window.__atlas?.ready)
    for(const id of ['rack','compute','inner','network','power','network','npu-package']){
      const result=await page.evaluate(async id=>{
        const {selectView,renderer,controls,hitAt,requestRender,raycaster,rack,clickTargets,detailTargets}=window.probe
        const frame=()=>new Promise(requestAnimationFrame)
        selectView(id,true)
        for(let i=0;i<5;i++)await frame()
        const targets=(rack.visible?clickTargets:detailTargets).filter(mesh=>{
          for(let node=mesh;node;node=node.parent)if(!node.visible)return false
          return true
        })
        let matches=0
        for(let y=105;y<820;y+=75)for(let x=390;x<1080;x+=60){
          const hit=hitAt({clientX:x,clientY:y})
          const all=raycaster.intersectObjects(targets,false)
          let reference=all[0]
          // The plug takes precedence over its fiber at the connector centre.
          if(reference?.object.userData.part==='loom'){
            const rear=all.find(h=>h.object.userData.part!=='loom')
            if(rear?.object.userData.parts?.[rear.instanceId]?.startsWith('transceiver:'))reference=rear
          }
          if(hit?.object!==reference?.object||hit?.instanceId!==reference?.instanceId)
            throw Error(id+' incorrect hit at '+x+','+y)
          if(hit)matches++
        }
        const start=performance.now()
        for(let i=0;i<80;i++)hitAt({clientX:550+i*4,clientY:350+i*2})
        const pickMs=(performance.now()-start)/80
        controls.autoRotate=true
        requestRender()
        for(let i=0;i<6;i++)await frame()
        const t0=await frame()
        let end
        for(let i=0;i<90;i++)end=await frame()
        controls.autoRotate=false
        const {triangles,calls}=renderer.info.render
        return {id,matches,pickMs,calls,triangles,frameMs:(end-t0)/90,width:renderer.domElement.width}
      },id)
      console.log(result)
      assert(result.matches>0)
      assert.equal(result.width,2880)
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
