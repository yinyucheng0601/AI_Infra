const assert = require('node:assert/strict');
const {writeFile} = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error') errors.push(e.text())});
    await page.goto(new URL('index.html',pathToFileURL(__filename)).href);
    await page.locator('.edge').first().waitFor();
    assert.deepEqual(await page.locator('.lane-title strong').allTextContents(),['L24','L2']);
    assert.equal(await page.locator('.relation').count(),7);
    assert.equal(await page.locator('.edge').count(),10);
    const edge = (role,side)=>page.locator('.edge[data-role="'+role+'"][data-side="'+side+'"]');
    const isPressed = target=>target.getAttribute('aria-pressed');
    const inspector = i=>page.locator('[data-inspector="'+i+'"]');

    for (const role of ['bypass','write','read']) {
      const l = await edge(role,0).boundingBox(), r = await edge(role,1).boundingBox();
      assert(l.y===r.y && l.x+l.width<r.x && r.x+r.width<1280 && l.y+l.height<720);
      await edge(role,0).click();
      assert.equal(await isPressed(edge(role,1)), 'true');
      assert.equal(await edge(role,0).getAttribute('data-active-origin'), '');
      await edge(role,1).press('Enter');
      assert.equal(await isPressed(edge(role,0)), 'true');
      assert.equal(await edge(role,1).getAttribute('data-active-origin'), '');
    }
    assert.equal(await page.locator('[data-tensor-variant="kv-cache"]').count(),4);
    assert.equal(await page.locator('[data-residual-variant]').count(),2);
    const fill = await edge('read',0).evaluate(el=>({bg:getComputedStyle(el).backgroundColor, color:getComputedStyle(el).color,border:getComputedStyle(el).borderStyle,shadow:getComputedStyle(el).boxShadow}));
    assert.deepEqual(fill,{bg:'rgb(193, 242, 120)',color:'rgb(20, 20, 17)',border:'none',shadow:'none'});
    assert.match(await edge('read',1).evaluate(el=>getComputedStyle(el,'::after').content),/定位同角色/);

    for (const i of [0,1]) {
      const ref = await inspector(i).getByText('查看源码').boundingBox();
      assert(ref.y + ref.height <= 720);
    }
    await inspector(0).getByText('查看源码').click();
    await inspector(1).getByText('查看源码').click();
    assert.match(await inspector(0).locator('summary').first().innerText(), /inference\/model\.py · 766/);
    assert.match(await inspector(1).locator('summary').first().innerText(), /npu_pangu\.py · 1296/);
    assert.match(await inspector(0).locator('pre').first().innerText(),/def forward|window_kv/);
    assert.match(await inspector(1).locator('pre').first().innerText(),/_forward_decode|swa/);
    await page.screenshot({path:new URL('sources.png',pathToFileURL(__filename)).pathname,fullPage:true});
    await inspector(1).getByText('收起源码').click();
    assert(await edge('read',1).evaluate(el=>el===document.activeElement));
    assert(await inspector(0).locator('pre').first().isVisible());
    assert.equal(await isPressed(edge('read',0)),'true');

    for (const [role,only] of [['compress',0],['index',0],['candidate',0],['postnorm',1]]) {
      await edge(role,only).click();
      assert.equal(await page.locator('.edge[aria-pressed=true]').count(),1);
      assert.equal(await edge(role,1-only).count(),0);
      assert.match(await page.locator('[data-row="'+role+'"] .absent[data-located]').innerText(), /无对应关系/);
      assert.equal(await inspector(1-only).getByText('查看源码').isHidden(),true);
    }
    await inspector(1).getByText('查看源码').click();
    assert.match(await inspector(1).locator('summary').first().innerText(), /pangu_v2_moe\.py · 1732/);
    await edge('compress',0).click();
    await inspector(0).getByText('查看源码').click();
    assert.match(await inspector(0).locator('summary').first().innerText(), /inference\/model\.py · 740/);
    await inspector(0).getByText('收起源码').click();
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.screenshot({path:new URL('comparison-light.png',pathToFileURL(__filename)).pathname});
    assert.deepEqual(errors,[]);
    const results = {viewport:[1280,720],status:'passed',matchedRoles:3,unmatchedRoles:4,errors,checks:['two lanes same row','left and right initiated linkage','formal glyphs','selected fill','keyboard focus tooltip and return','independent simultaneous source evidence','unmatched roles and no fabricated edges','light theme']};
    await writeFile(new URL('validation.json',pathToFileURL(__filename)),JSON.stringify(results,null,2));
    console.log(JSON.stringify(results));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
