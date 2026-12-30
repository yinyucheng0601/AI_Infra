// Check component identity before comparing styles. The HTTP build must match the local artifact.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const file = name => pathToFileURL(path.resolve(__dirname, name)).href;
const catalog = file('../wse-migration/design-system/index.html');
const cases = [
  ['播放路径','ViewSwitcher','[data-view=lingqu]','lingqu'],
  ['视角切换','ProjectionDial','.dial-btn','top'],
  ['拆解播放','atlasTransport','[data-ts-rate]','player']
];
function visual(el) {
  const s=getComputedStyle(el);
  return [s.backgroundColor,s.color,s.height,s.paddingInline,s.borderRadius,s.boxShadow];
}
async function glass(page,selector){
  await page.waitForFunction(s=>{
    const el=document.querySelector(s);
    return el?.querySelector('.liquid-b-shine')?.style.backgroundImage &&
      getComputedStyle(el).backdropFilter.includes('liquid-slab') &&
      document.querySelector('filter feDisplacementMap');
  },selector);
}
async function run(){
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const errors=[];
    ctx.on('page',p=>p.on('pageerror',err=>{console.error(err.message);errors.push(err.message)}));
    ctx.setDefaultTimeout(8500);
    const page=await ctx.newPage(),docs=await ctx.newPage();
    const entry=new URL(process.env.ATLAS_URL||file('index.html'));
    entry.search='?part=optical&theme=light';
    const response=await page.goto(entry.href);
    if(entry.protocol!=='file:')assert((await response.body()).equals(fs.readFileSync(path.join(__dirname,'index.html'))),'Serving a different build');
    await docs.goto(catalog+'#case/视角切换');
    const shot=async(node,name)=>{
      if(process.env.SHOTS)await node.screenshot({path:path.join(process.env.SHOTS,'atlas950-'+name+'.png')});
    };
    for(const theme of ['light','dark']){
      for(const host of [docs,page])if(await host.getAttribute('html','data-theme')!==theme)await host.click('#theme');
      for(const selector of ['.view-toggles','#theme','#route-tools'])await glass(page,selector);
      await page.selectOption('#choose-lane','4');
      await page.selectOption('#choose-port','32');
      if(await page.textContent('.dial-caption')!=='Top')await page.click('#dial-btn');
      assert.equal(await page.textContent('.dial-caption'),'Top');
      assert.equal(await page.innerText('#receiver'),'→ U04 · S04 · P128');
      await page.mouse.move(0,0);
      for(const width of [320,390,1440]){
        await page.setViewportSize({width,height:width===1440?900:844});
        await page.waitForTimeout(250);
        const [routes,tools,dial,ports,player]=await Promise.all(['.routes .view-toggles','.tools','#view-dial','#route-tools','.player'].map(s=>page.locator(s).boundingBox()));
        for(const r of [routes,tools,dial,ports,player])assert(r.x>=0&&r.x+r.width<=width,JSON.stringify(r));
        assert(routes.x+routes.width<=tools.x);
        assert(dial.y>=tools.y+tools.height||tools.x+tools.width<=dial.x);
        if(width!==320)await shot(page,theme+'-'+width);
      }
      for(const [name,key,selector,suffix] of cases){
        await docs.evaluate(n=>location.hash='case/'+n,name);
        const card=docs.locator('[data-family="'+key+'"][data-preset="'+name+'"]');
        await card.locator('iframe[data-ready=anatomy]').waitFor();
        const frame=card.frameLocator('iframe');
        const button=frame.locator(selector);
        await button.click();
        await docs.mouse.move(0,0);
        await docs.waitForTimeout(200);
        if(key==='ProjectionDial'){
          assert.equal(await frame.locator('.dial-caption').innerText(),'Top');
          assert.equal(await frame.locator('.dial-cube path').first().getAttribute('d'),await page.locator('.dial-cube path').first().getAttribute('d'));
        }else if(key==='ViewSwitcher'){
          assert.equal(await button.getAttribute('aria-pressed'),'true');
          assert.match(await frame.locator('.view-toggles').evaluate(el=>getComputedStyle(el).backdropFilter),/liquid-slab/);
        }else{
          assert.equal(await button.innerText(),'2×');
          await frame.locator('[data-ts-progress]').press('End');
          assert.equal(await frame.locator('[data-ts-pct]').innerText(),'100%');
        }
        assert.deepEqual(await button.evaluate(visual),await page.locator(selector).evaluate(visual));
        await shot(card,theme+'-'+suffix);
        await card.locator('.api').click();await docs.waitForSelector('#flatCode:popover-open');
        assert.match(await docs.innerText('#flatCode'),/atlas-950-anatomy/);
        await docs.keyboard.press('Escape');
        const [demo]=await Promise.all([ctx.waitForEvent('page'),card.locator('.openScene').click()]);
        await demo.waitForLoadState();
        if(key==='ViewSwitcher')assert.equal(await demo.getAttribute(selector,'aria-pressed'),'true');
        if(key==='ProjectionDial')assert.equal(await demo.textContent('.dial-caption'),'Top');
        await demo.close();
        await card.locator('.templatePreset').selectOption({index:0});
      }
      await page.click('[data-ts-rate]');assert.equal(await page.innerText('[data-ts-rate]'),'2×');
      await page.click('[data-ts-rate]');await page.click('[data-ts-rate]');
      await page.click('#dial-btn');assert.equal(await page.textContent('.dial-caption'),'2.5D');
      await page.click('[data-view=compute]');await page.click('#reset');await page.mouse.move(0,0);
      await page.waitForTimeout(250);await shot(page,theme+'-home');
      await page.click('[data-view=lingqu]');await page.click('[data-step="4"]');
      console.log(theme+' passed');
    }
    await docs.fill('#assetSearch','ProjectionSwitch');
    await docs.waitForSelector('[data-preset=视角切换] iframe[data-ready]');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
