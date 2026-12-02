const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const data = require('./evidence-graph.json');
const errors = [];

async function verify() {
  const browser = await chromium.launch({channel: 'chrome'});
  try {
    const opts = {viewport: {width: 1280, height: 720}};
    const page = await browser.newPage(opts);
    const ref = await browser.newPage(opts);
    for (const tab of [ref, page]) {
      tab.on('pageerror', error => errors.push(String(error)));
      tab.on('requestfailed', request => errors.push(request.url() + ' ' + request.failure()?.errorText));
      tab.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    }
    await Promise.all([
      page.goto(pathToFileURL(join(__dirname, 'pattern.html')).href),
      ref.goto(pathToFileURL(join(__dirname, '../model-architecture-v41/vendor/patterns/model-architecture-v41/pattern.html')).href),
    ]);
    await ref.locator('.pto-model-graphviz-node').first().waitFor();
    await page.locator('#world .node').first().waitFor();
    const graphNode = id => page.locator('#world .node[data-object="' + id + '"]');
    const transform = () => page.locator('#world').evaluate(el => el.style.transform);
    const text = id => page.locator(id).textContent();
    const computed = (selector, property) => page.locator(selector).evaluate((el, prop) => getComputedStyle(el)[prop], property);
    const setPressed = async (id, on) => {
      const button = page.locator(id);
      if ((await button.getAttribute('aria-pressed') === 'true') !== on) await button.click();
    };
    if (process.env.PANGU_SHOTS) {
      await ref.screenshot({path: join(process.env.PANGU_SHOTS, 'pangu-reference.png')});
      await page.screenshot({path: join(process.env.PANGU_SHOTS, 'pangu-default.png')});
    }

    for (const item of data.cases) {
      await setPressed('#hardware', item.on950);
      await setPressed('#tp', item.tp > 1);
      await page.locator('#strategy').selectOption(item.strategy);
      assert.equal(await text('#result'), item.result[0]);
      const arg = item.result[1];
      assert.equal(await text('#argument'), arg === null ? '' : 'use_allreduce=' + (arg ? 'True' : 'False'));
      const hit = item.on950 ? 'ascend950' : item.strategy === 'other' || (item.tp === 1 && item.strategy === 'allreduce') ? 'fallback' : item.strategy;
      assert.equal(await graphNode(hit).getAttribute('data-state'), 'hit');
      assert.equal(await page.locator('#world [id^="call-edge-"].active').count(), 1);
    }
    await setPressed('#hardware', false);
    await setPressed('#tp', true);
    await page.locator('#strategy').selectOption('allreduce');
    await page.locator('#zoom-in').click();
    await page.mouse.move(451, 479);
    const beforeDrag = await transform();
    await page.mouse.down();
    await page.mouse.move(483, 492);
    await page.mouse.up();
    const moved = await transform();
    assert.notEqual(moved, beforeDrag);
    await page.locator('#source').click();
    assert.match(await text('#location'), /L366–370/);
    assert.match(await text('#code'), /use_allreduce=True/);
    assert.equal(await computed('#world .node[data-object="allreduce"] .tile', 'fill'), 'rgb(221, 248, 147)');
    assert.equal(await computed('#world .node[data-object="allreduce"] .tile', 'stroke'), 'none');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#inspector').isHidden(), true);
    assert.equal(await graphNode('allreduce').getAttribute('aria-pressed'), 'true');
    assert.equal(await transform(), moved);
    assert.equal(await page.locator('#source').evaluate(el => document.activeElement === el), true);
    await page.locator('#hardware').click();
    assert.equal(await graphNode('allreduce').getAttribute('data-state'), 'skip');
    await page.locator('#fit').click();
    await graphNode('call-ascend950').focus();
    await graphNode('call-ascend950').press('Enter');
    assert.match(await text('#location'), /L389–413/);
    assert.match(await text('#code'), /shared_output/);
    if (process.env.PANGU_SHOTS) await page.screenshot({path: join(process.env.PANGU_SHOTS, 'pangu-inspector.png')});
    await page.locator('#close-source').click();
    await page.locator('#info').click();
    assert.match(await text('#revision'), new RegExp(data.revision.slice(0, 12)));
    await page.locator('#close-info').click();
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    const op = page.locator('#world [data-op-category="router"]');
    assert.equal(await op.locator('[data-op-surface="capsule"]').getAttribute('rx'), '16');
    assert.equal(await op.locator('[data-op-surface="badge"]').getAttribute('r'), '11');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.controls')).backdropFilter.includes('url('));
    const glass = await computed('.controls', 'backdropFilter');
    assert.match(glass, /url\(/);
    const refGlass = await ref.locator('.v41-control-surface').evaluate(el => getComputedStyle(el).backdropFilter);
    assert.match(refGlass, /url\(/);
    await page.setViewportSize({width: 390, height: 844});
    await page.locator('#source').click();
    assert.match(await text('#location'), /L362–365/);
    const panel = await page.locator('#inspector').boundingBox();
    assert.ok(panel.x >= 0 && panel.x + panel.width <= 390);
    await page.locator('#close-source').click();
    assert.deepEqual(errors, []);
    const report = {
      status: 'passed', entry: 'pattern.html', protocol: 'file:', desktop: '1280×720', narrow: '390×844',
      sourceCases: data.cases.length, sourceSha256: data.sha256, consoleAndLoadErrors: errors,
      verified: ['branch priority and call arguments', 'line-numbered evidence', 'keyboard selection and return',
        'selection fill without outline', 'pan, zoom and fit', 'theme and legend', 'official router geometry',
        'shared Liquid Glass filter on reference and artifact', 'narrow source panel'],
      scope: 'Local Chrome; isolated _forward_single with stub call targets; no model runtime, device or deployment',
    };
    if (process.env.PANGU_REPORT) fs.writeFileSync(process.env.PANGU_REPORT, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}

verify().catch(error => { console.error(error); console.error(errors); process.exitCode = 1; });
