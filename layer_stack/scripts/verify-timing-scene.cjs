const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || "chrome"});
  try {
    const page = await browser.newPage({viewport:{width:1680,height:1050}, reducedMotion:"reduce"});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const click = selector => page.locator(selector).click({timeout:4000});
    async function verifyMenu() {
      await click("#scene-selector");
      const options = page.locator("#scene-options");
      assert.deepEqual(await options.locator("button > span").allTextContents(),
        ["Issue 标签","耗时分析","单卡拖尾","多卡共性慢","块负载不均","通信阻塞","专家负载不均"]);
      assert.equal(await options.locator("button:disabled").count(),1);
      assert.equal(await options.locator("button:focus").getAttribute("id"),"layer-timing");
      assert(await options.evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
      }));
      await page.keyboard.press("Escape");
      assert(await options.isHidden());
      assert(await page.locator("#scene-selector:focus").count());
    }
    async function verifyBars() {
      const bars = await page.locator(".timing-side > rect:first-child, .timing-strip > rect:nth-child(2), [data-metric] > rect")
        .evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().width).filter(Boolean));
      assert(bars.length >= 18 && Math.max(...bars) <= 7.01 && Math.max(...bars)-Math.min(...bars)<.01,JSON.stringify(bars));
      const values = await page.locator(".timing-value").allTextContents();
      assert.equal(values.length,16);
      assert(values.every(t => /^\d\.\d$/.test(t)));
      assert(await page.locator("[data-rank-timing]").evaluateAll(pairs => pairs.every(pair => {
        const box = selector => pair.querySelector(selector).getBoundingClientRect();
        const a = box(".timing-csa"), b = box(".timing-qkpv");
        const label = box('[data-metric="qkpv"] .timing-value');
        return label.left > a.right && b.left - a.left < label.width;
      })));
      assert(await page.locator(".timing-csa,.timing-qkpv").evaluateAll(nodes => nodes.every(n => {
        const [r,g,b] = getComputedStyle(n).fill.match(/\d+/g);
        return r===g && g===b;
      })));
    }
    async function scene(id) {
      await click("#scene-selector");
      await click("#" + id);
      assert.equal(await page.locator("#scene-options [aria-pressed=true]").getAttribute("id"), id);
    }
    async function verifyProjection(name) {
      await page.waitForFunction(expected => !cameraTransition && get("view-name").textContent === expected, name, {timeout:4000});
      assert.deepEqual(await page.locator(".pane-title:visible").allTextContents(),["Model Architecture","Rank"]);
      assert(await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect();
        const left = box("#architecture-title"), right = box("#rank-title");
        const detail = box(document.body.classList.contains("front-view") ? ".architecture-nav" : ".architecture-scope");
        const identity = box("#identity-layer");
        return (innerWidth > 760 ? left.top === right.top : left.bottom < right.top) &&
          identity.height > 0 && identity.bottom <= Math.min(left.top,right.top) &&
          get("identity-layer").textContent === "L36" &&
          !document.querySelector(".rank-timing-heading").textContent.includes("L36") &&
          left.bottom <= detail.top && right.bottom <= box(".rank-timing-heading").top;
      }));
      const state = await page.evaluate(() => {
        const dial = document.querySelector(".view-dial").getBoundingClientRect();
        const controls = document.querySelector(".top-actions").getBoundingClientRect();
        const collides = node => {
          const r = node.getBoundingClientRect();
          return dial.right > r.left && dial.left < r.right && dial.bottom > r.top && dial.top < r.bottom;
        };
        const rows = [...document.querySelectorAll("#parallel-rank-scene [data-rank-id]")];
        const renderer = sourceRankRenderer(rankViews[rankViewIndex], selectedRank);
        const attached = rows.every((card,id) => {
          const [x,y] = renderer.position(id);
          const origin = card.transform.baseVal.getItem(0).matrix;
          const mark = card.querySelector(`:scope > [data-rank-timing="${id}"]`);
          return Math.abs(origin.e-x)<.01 && Math.abs(origin.f-y)<.01 &&
            (id<8 ? mark?.querySelectorAll("[data-metric]").length===2 : !mark);
        });
        const coords = rows.map(card => card.querySelector(".rank-outer-border").getBoundingClientRect());
        return {
          attached,ascending:coords.every((box,i) => !i || (coords[i-1].x < box.x && coords[i-1].y > box.y)),
          pitch:Math.round(rows[1].transform.baseVal.getItem(0).matrix.e - rows[0].transform.baseVal.getItem(0).matrix.e),
          projection:rankViews[rankViewIndex], scene:get("scene").dataset.view,
          atRight:dial.right >= innerWidth - 32 && dial.top >= controls.bottom,
          overlap:[...document.querySelectorAll(".rank-timing-heading,[data-rank-timing]")].some(collides),
          geometry:rows.map(svg => svg.querySelector(".rank-outline").tagName)
        };
      });
      assert(state.attached);
      assert.equal(state.ascending,name === "2.5D");
      assert.equal(state.pitch,{"2.5D":175,Front:121,Side:185}[name]);
      assert.equal(state.projection,name);
      assert.equal(state.scene,name.toLowerCase());
      assert(state.atRight && !state.overlap,JSON.stringify(state));
      assert.deepEqual(state.geometry,Array(16).fill(name === "2.5D" ? "path" : "polygon"));
      await verifyBars();
    }
    async function verifyPreset() {
      await verifyProjection("Side");
      assert.deepEqual(await page.evaluate(() => [viewIndex,phase,selected,rankSplit,rankPrimary,playback]),
        [2,"decode",36,true,false,null]);
      assert.equal(await page.locator("[data-timing-layer]").count(),43);
      assert.equal(await page.locator("#parallel-rank-scene [data-rank-timing]").count(),8);
      assert.equal(await page.locator("#parallel-rank-scene [data-rank-id][aria-pressed=true]").getAttribute("data-rank-id"),"4");
      assert.deepEqual(await page.locator(".timing-reading text:last-child").allTextContents(),["1.50 ms","4.80 ms","1.70 ms"]);
      assert.deepEqual(await page.locator(".timing-delta").allTextContents(),["+2.0 ms","+1.9 ms"]);
      const rows = await page.locator("#parallel-rank-scene [data-rank-timing]").evaluateAll(nodes => nodes.map(row =>
        [...row.querySelectorAll(".timing-value")].map(n => Number(n.textContent))));
      assert.deepEqual(rows[4],[6.2,3.5]);
      const peers = rows.filter((_,i) => i !== 4);
      const medians = [0,1].map(k => peers.map(r => r[k]).sort((a,b)=>a-b)[3].toFixed(2));
      const ticks = await page.locator('[data-rank-timing="4"] [data-metric]').evaluateAll(marks => marks.map(m => {
        const h = m.querySelector("rect").height.baseVal.value;
        const ms = Number(m.querySelector(".timing-value").textContent);
        return (Math.abs(m.querySelector("path").getBBox().y)*ms/h).toFixed(2);
      }));
      assert.deepEqual(ticks,medians);
      assert(await page.locator("#kv-memory-graphic").evaluate(n => getComputedStyle(n).overflow === "visible"));
      assert(await page.locator(".timing-reading").evaluateAll(nodes => nodes.every(n => {
        const r = n.getBoundingClientRect(), pane = document.getElementById("scene").getBoundingClientRect();
        return r.top >= pane.top && r.right <= pane.right && r.bottom <= pane.bottom;
      })));
    }
    const timingURL = new URL(process.env.ATLAS_URL || "http://127.0.0.1:8916/layer_stack/inference-layer-stack.html");
    timingURL.searchParams.set("scenario","timing");
    await page.goto(timingURL.href);
    await page.waitForSelector("#parallel-rank-scene [data-rank-timing]");
    await verifyPreset();
    await verifyMenu();
    const entry = page.locator("[data-side-entry] rect");
    assert((await entry.boundingBox()).width > 70);
    await entry.click({timeout:4000});
    await page.waitForFunction(()=>viewIndex===1 && !cameraTransition);
    assert.equal(await page.locator("[data-timing-callout]:visible").count(),0);
    await click("#rank-split");
    assert.equal(await page.locator("[data-rank-timing-entry]:visible").count(),1);
    await click("[data-rank-timing-entry] rect");
    assert.equal(await page.locator("[data-timing-callout]:visible").count(),0);
    await click(".timing-compare");
    await click('[data-event="R4/Wait/0"]');
    await click(".rank-timing-heading button:last-child");
    await scene("layer-timing");
    await click("#restart");
    assert.equal(await page.locator("#identity-layer").textContent(),"L0");
    await click("#play");
    await page.waitForFunction(()=>selected>0 && playback!==null,null,{timeout:4000});
    await click("#play");
    assert(await page.evaluate(()=>rankSplit && playback===null && inferenceScenes.timingActive()));
    await click(".rank-timing-heading button");
    await page.locator("#request-axis").press("ArrowLeft");
    assert.equal(await page.locator("#identity-layer").textContent(),"L35");
    await page.locator("#request-axis").press("ArrowRight");
    await verifyPreset();
    await page.setViewportSize({width:1158,height:1020});
    await verifyPreset();
    await click('[data-rank-timing="2"] .timing-rank-name');
    for (const projection of ["2.5D","Front","Side"]) {
      await click("#cycle-view");
      await verifyProjection(projection);
      assert.equal(await page.locator("#parallel-rank-scene [data-rank-id][aria-pressed=true]").getAttribute("data-rank-id"),"2");
    }
    await page.setViewportSize({width:1680,height:1050});
    await scene("issue-tags");
    assert.equal(await page.locator(".pane-title:visible").count(),0);
    assert.deepEqual(await page.evaluate(() => [viewIndex,rankSplit,rankPrimary]),[0,false,false]);
    await click("#rank-split");
    assert.equal(await page.locator(".pane-title:visible").count(),2);
    for (const projection of ["Front","Side","2.5D"]) {
      await click("#cycle-view");
      await page.waitForFunction(view => !cameraTransition && get("view-name").textContent === view, projection);
      assert.equal(await page.locator("#parallel-rank-scene").getAttribute("aria-label"),projection+" · attention");
    }
    await click("#rank-split");
    await scene("layer-timing");
    await verifyPreset();
    await click("#rank-split");
    await click(".rank-overview");
    await page.waitForSelector(".rank-primary");
    await scene("layer-timing");
    await verifyPreset();
    await page.mouse.move(840,525);
    await page.mouse.down();
    await page.mouse.move(958,525,{steps:5});
    await page.mouse.up();
    const share = () => page.locator("#pane-divider").getAttribute("aria-valuenow");
    assert.equal(await share(),"57");
    await click('[data-rank-timing="2"] .timing-rank-name');
    assert.match(await page.locator(".timing-peak-name").textContent(),/R2/);
    const camera = () => page.locator("#parallel-rank-scene").getAttribute("viewBox");
    const before = await camera();
    const card = page.locator('[data-rank-id="2"] .rank-outer-border').first();
    const box = await card.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.wheel(0,-80);
    await page.waitForFunction(prev => get("parallel-rank-scene").getAttribute("viewBox") !== prev,before);
    const enlarged = await camera();
    await verifyBars();
    await page.mouse.down();
    await page.mouse.move(box.x+box.width/2+24,box.y+box.height/2+20,{steps:3});
    await page.mouse.up();
    const moved = await camera();
    assert.notEqual(moved,enlarged);
    const zoomedCard = await card.boundingBox();
    await page.mouse.click(zoomedCard.x+zoomedCard.width/2,zoomedCard.y+zoomedCard.height/2);
    assert.equal(await page.locator("#parallel-rank-scene [data-rank-id]").count(),1);
    await click("#rank-fit");
    assert.equal(await camera(),moved);
    await click(".timing-drill");
    assert.equal(await page.locator("#scene-options [aria-pressed=true]").getAttribute("id"),"rank-tail");
    await click('[data-event="R4/Wait/0"]');
    assert.equal(await page.evaluate(()=>traceView.getState().selected),"R4/Wait/0");
    assert.match(await page.locator("#trace-status").textContent(),/384.*R0.*R4/);
    await click(".rank-timing-heading button:last-child");
    assert.equal(await camera(),moved);
    assert.equal(await share(),"57");
    assert.equal(await page.locator("#parallel-rank-scene [data-rank-id][aria-pressed=true]").getAttribute("data-rank-id"),"2");
    await click('[data-timing-layer="35"] .timing-side > rect:first-child');
    assert.equal(await page.locator("#identity-layer").textContent(),"L35");
    assert.equal(await page.locator(".rank-timing-heading > div").textContent(),"该层暂无逐卡耗时");
    assert.equal(await page.locator("#parallel-rank-scene [data-rank-timing]").count(),0);
    await click(".rank-timing-heading button");
    await scene("layer-timing");
    await verifyPreset();
    await click("#theme-mode");
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(() => document.querySelector("#pane-divider").getAttribute("aria-orientation")==="horizontal");
    await verifyPreset();
    await verifyMenu();
    await page.setViewportSize({width:1680,height:1050});
    await page.selectOption("#model-select","qwen");
    assert.equal(await page.locator("#parallel-rank-scene [data-rank-timing]").count(),0);
    await click("#rank-split");
    assert.equal(await page.locator('.rank-cube svg[data-view="Side"] .rank-outline').count(),2);
    await click("#cycle-view");
    assert.equal(await page.locator('.rank-cube svg .rank-cube-frame').count(),2);
    await click("#rank-split");
    await page.selectOption("#model-select","deepseek");
    await verifyPreset();
    assert.deepEqual(errors,[]);
    console.log("PASS native rank positions and overlays, dial, zoom, pan, drill and return, three entry layouts, independent TP8 medians, 57% split, Traceview, layer fallback, narrow theme and model switch");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
