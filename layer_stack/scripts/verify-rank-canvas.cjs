const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome"});
 try {
  const p=await browser.newPage({viewport:{width:1680,height:1050},reducedMotion:"reduce"});
  await p.goto(process.env.ATLAS_URL || "http://127.0.0.1:8916/layer_stack/inference-layer-stack.html?atlasModel=deepseek");
  await p.waitForSelector("#issue-tags[aria-pressed=true]",{state:"attached"});
  await p.click("#rank-split");
  for(const [width,height] of [[1680,1050],[390,844]]){
   await p.setViewportSize({width,height});
   for(const mode of ["2.5D","Front","Side"]){
    await p.waitForFunction(m=>!cameraTransition && get("view-name").textContent===m,mode);
    const box=await p.locator("#parallel-rank-scene").boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await p.evaluate(()=>zoomRank(4/rankSceneZoom));
    const card=p.locator('#parallel-rank-scene [data-rank-id="8"]');
    const start=await card.boundingBox();
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+20,y-30,{steps:5});await p.mouse.up();
    const end=await card.boundingBox();
    assert(Math.abs(end.y-start.y+30)<1 && Math.abs(end.x-start.x-20)<1,mode+" drag");
    const hits=await p.evaluate(()=>{
     const svg=get("parallel-rank-scene"), pane=get("kv-memory").getBoundingClientRect(), r=svg.getBoundingClientRect();
     const node=svg.querySelector('[data-rank-id="8"]'), b=node.getBoundingClientRect();
     const v=svg.viewBox.baseVal, k=svg.getScreenCTM().a;
     const horizontal=innerWidth<=760;
     const probe=(x,y)=>{
      svg.setAttribute("viewBox",[(v.x+(b.x+b.width/2-x)/k),(v.y+(b.y+b.height/2-y)/k),v.width,v.height].join(" "));
      const hit=(x,y)=>document.elementsFromPoint(x,y).some(n=>node.contains(n));
      return [hit(x,y),horizontal?hit(x,pane.top-3):hit(pane.left-3,y)];
     };
     return horizontal?probe(innerWidth/2,pane.top+6):probe(pane.left+9,r.top-28);
    });
    assert.deepEqual(hits,[true,false],mode+" canvas edge "+width+" "+hits);
    await p.click("#rank-fit");
    await p.click("#cycle-view");
    console.log("PASS",mode,width);
   }
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
