/* Set PLAYWRIGHT_MODULE to the path of the installed Playwright package if needed. */
const assert = require('node:assert/strict');
const { readFile, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const url = file => pathToFileURL(file).href;
const desktopSize = { width: 1440, height: 900 };
const mobileSize = { width: 390, height: 844 };
const evidence = {};
const errors = [];
const network = [];
const viewport = page => page.locator('#world').getAttribute('transform');
const tab = (page, name) => page.locator('#viewTabs [data-view="' + name + '"]');
const layout = (page, name) => page.locator('[data-layout="' + name + '"]');
const object = (page, name) => page.locator('#world [data-key="' + name + '"]');
const snapshot = (page, name) => process.env.MLA_SCREENSHOTS ?
  page.screenshot({ path: join(process.env.MLA_SCREENSHOTS, 'mla-' + name + '.png') }) : Promise.resolve();

async function controls(page, ids) {
  return page.evaluate(ids => ids.map(id => {
    const element = document.getElementById(id);
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return { width: box.width, height: box.height, gap: getComputedStyle(element.parentElement).gap,
      right: innerWidth - box.right, top: box.top, border: style.borderTopWidth,
      icon: element.querySelector('svg').innerHTML };
  }), ids);
}

async function open(browser, name, file, size) {
  const page = await browser.newPage({ viewport: size, acceptDownloads: true });
  page.on('pageerror', error => errors.push(name + ' ' + error.message));
  page.on('request', request => { if (/^https?:/.test(request.url())) network.push(name + ' ' + request.url()); });
  await page.goto(url(file));
  return page;
}

async function screen(browser) {
  const page = await open(browser, 'artifact', join(__dirname, 'index.html'), desktopSize);
  const ref = await open(browser, 'reference', join(__dirname, '../compute-investigation-trial/index.html'), desktopSize);
  const ids = ['auditToggle', 'evidenceToggle', 'sourceToggle', 'infoToggle'];
  await page.waitForSelector('#world .object');
  assert.deepEqual(await controls(page, ids), await controls(ref, ids));
  assert.equal(await object(page, 'kr').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.dock.config').evaluate(el => el.offsetHeight), 44);
  assert.equal(await page.locator('.dock.zoom').evaluate(el => el.offsetHeight), 44);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.config')).backdropFilter.startsWith('url'));
  evidence.glass = await page.locator('.config').evaluate(el => getComputedStyle(el).backdropFilter);
  assert.match(evidence.glass, /url\("#liquid-slab-/);
  const filter = evidence.glass.match(/#([^")]+)/)[1];
  assert.equal(await page.locator('[id="' + filter + '"] feDisplacementMap').count(), 2);
  assert.equal(await page.locator('.config').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(255, 255, 255, 0.05)');
  assert.match(await page.locator('.config .liquid-b-shine').evaluate(el => getComputedStyle(el).backgroundImage), /data:image/);
  evidence.controlMatch = await controls(page, ids);
  await snapshot(ref, 'reference');
  await snapshot(page, 'flow');

  const original = await viewport(page);
  const dockBox = await page.locator('.config').boundingBox();
  const nodeBox = await object(page, 'workspace').boundingBox();
  const deltaX = dockBox.x + dockBox.width / 2 - nodeBox.x - nodeBox.width / 2;
  const deltaY = dockBox.y + dockBox.height / 2 - nodeBox.y - nodeBox.height / 2;
  await page.mouse.move(72, 353);
  await page.mouse.down();
  await page.mouse.move(72 + deltaX, 353 + deltaY, { steps: 5 });
  await page.mouse.up();
  const throughGlass = await page.locator('.config').screenshot();
  await page.locator('.config').evaluate(el => el.style.backdropFilter = 'none');
  const transparent = await page.locator('.config').screenshot();
  assert.notDeepEqual(throughGlass, transparent);
  await page.locator('.config').evaluate((el, filter) => el.style.backdropFilter = filter, evidence.glass);
  evidence.glassOverScene = 'dragged workspace behind the toolbar and compared filtered and unfiltered pixels';
  await page.locator('#fit').click();

  await page.locator('#canvas').hover({ position: { x: 76, y: 359 } });
  await page.mouse.down();
  await page.mouse.move(124, 393, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await viewport(page), original);
  const dragged = await viewport(page);
  await page.mouse.wheel(0, -170);
  await page.waitForFunction(value => document.querySelector('#world').getAttribute('transform') !== value, dragged);
  const changed = await viewport(page);

  await tab(page, 'cache').click();
  await object(page, 'token-1').focus();
  assert.match(await page.locator('#demoHoverTip').innerText(), /逻辑槽 31/);
  await page.keyboard.press('Enter');
  assert.equal(await object(page, 'token-1').getAttribute('aria-pressed'), 'true');
  await object(page, 'token-2').click();
  const bsnd = await page.locator('#world').textContent();
  assert.match(bsnd, /Slot 32.*Page 1 · Row 0/);
  assert.equal(await page.locator('.physical-cell.on').count(), 2);
  await layout(page, 'PA_NZ').click();
  assert.equal(await object(page, 'token-2').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.physical-cell.on').count(), 36);
  const selected = await object(page, 'token-2').locator('.slot-bg').evaluate(el => {
    const style = getComputedStyle(el);
    return [style.fill, style.stroke, style.boxShadow, getComputedStyle(el.nextElementSibling).fill];
  });
  assert.deepEqual(selected, ['rgb(255, 255, 255)', 'none', 'none', 'rgb(17, 17, 17)']);
  assert.equal(await page.locator('.row-indicator').count(), 2);
  await snapshot(page, 'cache');
  await object(page, 'kr-footprint').click();
  const cacheCamera = await viewport(page);
  await page.locator('#evidenceToggle').click();
  assert.match(await page.locator('#selectedBody').innerText(), /2048, 2064/);
  const panelMaterial = await page.locator('#inspector').evaluate(el => {
    const style = getComputedStyle(el);
    return { fill: style.backgroundColor, blur: style.backdropFilter, border: style.borderTopWidth };
  });
  assert.deepEqual(panelMaterial, { fill: 'rgba(44, 44, 44, 0.86)', blur: 'blur(24px)', border: '0px' });
  evidence.panel = panelMaterial;
  await page.locator('#selectedLinks [data-source]').click();
  assert.match(await page.locator('#sourceCode').innerText(), /cacheIndexGm_/);
  await page.locator('[data-source-tab="scatter"]').click();
  assert.match(await page.locator('#sourceLink').getAttribute('href'), /f5ae984.*#L44-L72$/);
  assert.match(await page.locator('#sourceCode').innerText(), /paTokenIndex < 0/);
  await snapshot(page, 'source');
  await page.locator('#sourceWindow [data-close]').click();
  assert.equal(await page.locator('#inspector').isVisible(), true);
  assert.equal(await page.locator('#selectedLinks [data-source]').evaluate(el => el === document.activeElement), true);
  assert.equal(await viewport(page), cacheCamera);
  assert.equal(await object(page, 'kr').getAttribute('aria-pressed'), 'true');
  await page.locator('#inspector summary').first().click();
  const downloadEvent = page.waitForEvent('download');
  await page.locator('#exportContext').click();
  const download = await downloadEvent;
  assert.deepEqual(JSON.parse(await readFile(await download.path(), 'utf8')),
    JSON.parse(await page.locator('#contextPreview').textContent()));
  await page.locator('#copyContext').click();
  await page.waitForFunction(() => document.getElementById('copyStatus').value.length > 0);
  evidence.copy = await page.locator('#copyStatus').evaluate(el => el.value);
  await page.locator('#inspector [data-close]').click();

  await page.locator('#tokenTrigger').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await object(page, 'token-4').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.physical-cell.on').count(), 0);
  assert.match(await page.locator('#world').textContent(), /跳过写回/);
  await page.locator('#auditToggle').click();
  assert.equal(await page.locator('#auditBody h3').count(), 2);
  assert.equal((await page.locator('#auditBody').innerText()).match(/跳过写回/g).length, 2);
  await page.locator('#auditPanel [data-close]').click();
  await object(page, 'token-2').click();

  await tab(page, 'handoff').click();
  assert.equal(await object(page, 'kr').getAttribute('aria-pressed'), 'true');
  for (const key of ['workspace', 'cv-set', 'cv-wait', 'vec-done', 'host-tiling']) assert.equal(await object(page, key).count(), 1);
  assert.equal(await page.locator('[data-edge="cv-set/cv-wait"].related').count(), 1);
  await snapshot(page, 'handoff');
  await object(page, 'host-tiling').click();
  await page.locator('#sourceToggle').click();
  assert.match(await page.locator('#sourceCode').innerText(), /FillMatmul/);
  await page.keyboard.press('Escape');
  await tab(page, 'flow').click();
  assert.equal(await viewport(page), changed);
  await page.locator('#fit').click();
  assert.equal(await viewport(page), original);

  await page.locator('#infoToggle').click();
  assert.deepEqual(await page.locator('#info section h3').allTextContents(), ['价值', '使用', '来源与前提']);
  assert.match(await page.locator('#repoLink').getAttribute('href'), /f5ae984/);
  assert.match(await page.locator('#info').innerText(), /BF16.*32 槽|源码推导/);
  assert.equal(await tab(page, 'flow').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
  assert.equal(await layout(page, 'PA_NZ').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
  await snapshot(page, 'info');
  await page.locator('#usageOpen').click();
  assert.equal(await page.locator('#usageWindow').evaluate(el => el.open), true);
  await page.locator('#usageWindow .prompt-copy').click();
  await page.waitForFunction(() => document.getElementById('usageCopyStatus').value.length > 0);
  evidence.tutorialCopy = await page.locator('#usageCopyStatus').evaluate(el => el.value);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#usageWindow').evaluate(el => el.open), false);
  assert.equal(await viewport(page), original);
  assert.equal(await page.locator('[title]').count(), 0);
  assert.equal(await page.locator('[role="tooltip"]').count(), 1);
  await ref.close();
  await page.close();
}

async function mobile(browser) {
  const page = await open(browser, 'mobile artifact', join(__dirname, 'index.html'), mobileSize);
  const a = await page.locator('.identity').boundingBox();
  const b = await page.locator('.demo-top-actions').boundingBox();
  assert.ok(a.x + a.width <= b.x, 'identity must not overlap actions');
  await tab(page, 'cache').click();
  const stage = await page.locator('#world').boundingBox();
  assert.ok(stage.x >= 0 && stage.x + stage.width <= mobileSize.width);
  await page.locator('#tokenTrigger').click();
  await page.locator('[data-menu-token="4"]').click();
  assert.match(await page.locator('#world').textContent(), /跳过写回/);
  await page.locator('#sourceToggle').click();
  const source = await page.locator('#sourceWindow').boundingBox();
  assert.ok(source.x >= 0 && source.x + source.width <= mobileSize.width);
  await snapshot(page, 'mobile');
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await screen(browser);
    await mobile(browser);
    assert.deepEqual(errors, []);
    assert.deepEqual(network.filter(entry => entry.startsWith('artifact') || entry.startsWith('mobile')), []);
    const report = { status: 'passed', desktopSize, mobileSize, chrome: browser.version(), ...evidence };
    if (process.env.MLA_BROWSER_REPORT) await writeFile(process.env.MLA_BROWSER_REPORT, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
