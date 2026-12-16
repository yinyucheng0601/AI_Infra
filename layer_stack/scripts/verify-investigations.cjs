const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||"chrome"});
  try{
    const p=await browser.newPage({viewport:{width:1680,height:1050},reducedMotion:"reduce"});
    p.setDefaultTimeout(4500);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.stack));
    const url=process.env.ATLAS_URL || "http://127.0.0.1:8916/layer_stack/inference-layer-stack.html?atlasModel=deepseek";
    const click=s=>p.locator(s).click();
    const scene=async id=>{
      await click("#scene-selector");
      await click("#"+id);
      assert.equal(await p.locator("#scene-options [aria-pressed=true]").getAttribute("id"),id);
    };
    const counts={"issue-tags":0,"layer-timing":8,"rank-tail":2,"group-slow":8,"block-skew":2,"comm-wait":null,"expert-skew":4};
    const read=()=>p.evaluate(()=>({
      ranks:[...document.querySelectorAll("#parallel-rank-scene [data-rank-id]")].map(n=>+n.dataset.rankId),
      viewIndex,rankSplit,rankPrimary,selected,selectedRank,
      scenario:document.body.dataset.scenario,marks:[...document.querySelectorAll("[data-rank-timing]")].map(n=>+n.dataset.rankTiming),
      extra:document.querySelectorAll("#case-evidence,.core-lanes,.case-timeline,[data-expert-layout]").length,
      experts:document.querySelectorAll("#front-graph [data-node-id=routed],#front-graph [data-node-id=shared]").length,
      trace:get("trace-workspace").hidden,play:get("play").disabled,axis:requestAxis.disabled
    }));
    await p.goto(url);
    const verifyDefault=async()=>{
      await p.waitForSelector('#issue-tags[aria-pressed="true"]',{state:"attached"});
      assert(await p.evaluate(()=>!rankSplit && !rankPrimary && viewIndex===0 && !document.body.dataset.scenario));
    };
    await verifyDefault();
    for(const source of ["stack","rank","split"]){
      for(const [id,count] of Object.entries(counts)){
        await scene("issue-tags");
        if(source==="rank")await click(".rank-overview");
        if(source==="split")await click("#rank-split");
        const before=await read();
        if(source!=="stack")assert.equal(before.ranks.length,16);
        if(!count&&count!==0){
          await click("#scene-selector");
          assert(await p.locator("#comm-wait").isDisabled());
          await p.keyboard.press("Escape");
          assert.deepEqual(await read(),before);
          continue;
        }
        await scene(id);
        const result=await read();
        const fixed=count>0&&id!=="layer-timing";
        assert.equal(result.rankSplit,!!count);
        assert.equal(result.rankPrimary,false);
        assert.equal(result.viewIndex,fixed?1:count?2:0);
        assert.equal(result.ranks.length,count?16:0,JSON.stringify(result));
        assert.equal(result.extra,0);
        assert.equal(result.experts,id==="expert-skew"?2:0);
        assert(result.trace);
        assert.equal(result.play,false);
        assert.equal(result.axis,false);
        if(count)assert.equal(result.selected,36);
        if(fixed){
          assert.deepEqual(result.marks,id==="rank-tail"?[0,4]:Array.from({length:count},(_,i)=>i));
          assert.equal(await p.locator("[data-case-metric]").count(),count);
          assert.equal(await p.locator(".timing-delta").count(),0);
          assert.equal(await p.locator("#trace-mode").isDisabled(),id!=="rank-tail");
          assert(await p.evaluate(()=>!!inferenceScenes.cases.frontBounds()));
        }
      }
      console.log("PASS",source,"6 presets + communication disabled");
    }
    for(const id of ["rank-tail","group-slow","block-skew","expert-skew"]){
      await scene(id);
      for(const name of ["Side","2.5D","Front"]){
        await click("#cycle-view");
        await p.waitForFunction(v=>!cameraTransition && get("view-name").textContent===v,name);
        const result=await p.evaluate(()=>{
          const cards=[...document.querySelectorAll("#parallel-rank-scene [data-rank-id]")];
          const dial=document.querySelector(".view-dial").getBoundingClientRect();
          const renderer=sourceRankRenderer(rankViews[rankViewIndex],selectedRank);
          return [rankViews[rankViewIndex],cards.length,cards.every((g,i)=>{
            const [x,y]=renderer.position(i);
            const m=g.transform.baseVal.getItem(0).matrix;
            const r=g.getBoundingClientRect();
            return Math.abs(m.e-x)<.01 && Math.abs(m.f-y)<.01 && !!g.querySelector("[data-rank-live]") && !!g.querySelector(".rank-band-name") &&
              r.width>0 && (r.top>dial.bottom || r.right<dial.left);
          }),get("play").disabled];
        });
        assert.deepEqual(result,[name,16,true,false],id);
      }
      await click("#architecture-prev");
      assert.equal(await p.locator("[data-case-metric],[data-expert-layout],[data-event],[data-core]").count(),0);
      assert.match(await p.locator(".rank-timing-heading").innerText(),/没有对应样本/);
      await click(".rank-timing-heading button");
      assert.equal((await read()).selected,36);
      console.log("PASS",id,"native projections + missing layer");
    }
    await scene("layer-timing");
    const coverage=await p.evaluate(()=>{
      const bad=[];
      for(let i=0;i<43;i++){
        choose(i);
        const count=document.querySelectorAll("[data-rank-timing]").length;
        if(selected!==i || count!==(i===36?8:0))bad.push(i);
      }
      return bad;
    });
    assert.deepEqual(coverage,[]);
    await scene("rank-tail");
    await click('[data-event="R4/Wait/0"]');
    assert.equal(await p.evaluate(()=>traceView.getState().selected),"R4/Wait/0");
    await scene("group-slow");
    assert((await read()).trace);
    await click('[data-rank-timing="2"] .timing-rank-name');
    assert.match(await p.locator(".rank-timing-heading").innerText(),/R2.*3.86/);
    assert.match(await p.locator(".rank-timing-heading").innerText(),/缺少.*基线/);
    await scene("block-skew");
    assert.match(await p.locator(".rank-timing-heading").innerText(),/2.28×.*\n核 22.*829.90.*1493.82/);
    assert.equal(await p.locator(".rank-timing-heading option").count(),25);
    await p.selectOption(".rank-timing-heading select","22");
    await click(".rank-timing-heading .case-choices button:last-child");
    assert.match(await p.locator(".case-finding").textContent(),/829.90/);
    await click('[data-rank-timing="1"] .timing-rank-name');
    assert.match(await p.locator(".rank-timing-heading").innerText(),/R1/);
    await click('[data-rank-id="12"] .rank-outer-border');
    assert.equal((await read()).ranks.length,1);
    assert.equal(await p.locator("[data-rank-content]").count(),1);
    assert.match(await p.locator(".rank-timing-heading").innerText(),/暂无/);
    await click("#rank-fit");
    assert.equal((await read()).ranks.length,16);
    const bodies=await p.locator("#parallel-rank-scene [data-rank-id]").elementHandles();
    await scene("expert-skew");
    assert(await bodies[0].evaluate(n=>n.isConnected));
    const expertIds=await p.locator("#front-graph [data-expert]").evaluateAll(ns=>ns.map(n=>Number(n.dataset.expert)));
    assert.deepEqual(expertIds,Array.from({length:256},(_,i)=>i));
    assert.equal(await p.locator('#front-graph [data-kind="expert"]').count(),257);
    assert.equal(await p.locator('#front-graph [data-node-id="dispatch"],#front-graph [data-node-id="combine"]').count(),2);
    const camera=()=>p.locator("#front-graph").getAttribute("viewBox");
    const initial=await camera();
    await click('#front-graph [data-expert="255"]');
    assert.match(await p.locator('[data-case-note]').textContent(),/E255.*仅覆盖/);
    assert.equal(await p.locator('[data-slot][aria-pressed=true]').count(),0);
    await click('#front-graph [data-expert="0"]');
    assert.equal(await camera(),initial);
    assert(await p.locator('[data-route-focus]').getAttribute("d"));
    const replicas=()=>p.locator('[data-rank-timing] [data-slot][aria-pressed=true]').count();
    assert.equal(await replicas(),2);
    await click(".case-choices button:last-child");
    assert.equal(await replicas(),5);
    assert.match(await p.locator(".rank-timing-heading strong:last-child").last().textContent(),/1.017/);
    await p.selectOption(".rank-timing-heading select","3");
    assert.equal(await replicas(),1);
    await click(".case-choices button:first-child");
    assert.equal(await replicas(),2);
    assert.equal(await camera(),initial);
    assert(await p.evaluate(()=>getComputedStyle(frontGraph).clipPath==="none" && frontGraph.getBoundingClientRect().height===innerHeight));
    await p.mouse.move(350,520);
    await p.mouse.wheel(0,-125);
    await p.waitForFunction(box=>frontGraph.getAttribute("viewBox")!==box,initial);
    const zoom=await camera();
    await p.mouse.down();
    await p.mouse.move(405,395,{steps:4});
    await p.mouse.up();
    assert.notEqual(await camera(),zoom);
    await click("#viewport-fit");
    assert.equal(await camera(),initial);
    await click("#theme-mode");
    await p.setViewportSize({width:390,height:844});
    for(const id of ["rank-tail","group-slow","block-skew","expert-skew"]){
      await scene(id);
      assert.equal(await p.locator("#pane-divider").getAttribute("aria-orientation"),"horizontal");
      assert.equal((await read()).ranks.length,16);
      assert(await p.evaluate(()=>get("kv-memory").scrollWidth<=innerWidth));
    }
    await p.setViewportSize({width:1680,height:1050});
    await p.selectOption("#model-select","qwen");
    assert.equal(await p.locator("[data-case-metric],[data-expert-layout]").count(),0);
    await p.selectOption("#model-select","deepseek");
    await verifyDefault();
    await p.goto(url+"&scenario=rank-tail");
    await p.waitForSelector('[data-event="R4/Wait/0"]');
    await p.goto(url+"&experiment=eplb");
    await p.waitForSelector("[data-eplb-action]");
    await p.goto(url+"&experiment=364");
    await p.waitForFunction(()=>servingAtlas369.active()==='364');
    assert.deepEqual(errors,[]);
    console.log("PASS Traceview, rank comparison, raw AIC, E00, narrow light theme, model switch, scenario, EPLB and Serving links");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
