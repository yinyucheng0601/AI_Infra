/* Run with PLAYWRIGHT_MODULE and optionally CHROME_PATH set to local installations. */
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '../..');
const fileUrl = relative => pathToFileURL(path.join(root, relative)).href;

async function readGlyphs(locator) {
  return locator.evaluateAll(nodes => nodes.filter(node => node.getClientRects().length && node.getBoundingClientRect().width).map(node => {
    const backing = node.querySelector('.ai-role-outline');
    const cells = [...node.querySelectorAll('.data-tile, circle')];
    const cell = cells[0];
    const boxes = cells.map(element => element.getBBox());
    const [, , width, height] = node.getAttribute('viewBox').trim().split(/\s+/).map(Number);
    const left = Math.min(...boxes.map(box => box.x));
    const top = Math.min(...boxes.map(box => box.y));
    const right = width - Math.max(...boxes.map(box => box.x + box.width));
    const bottom = height - Math.max(...boxes.map(box => box.y + box.height));
    return {
      variant: node.dataset.tensorVariant,
      opacity: getComputedStyle(backing).fillOpacity,
      base: getComputedStyle(backing).fill,
      cell: getComputedStyle(cell).fill,
      cellOpacity: getComputedStyle(cell).fillOpacity,
      ink: getComputedStyle(node.querySelector('text')).fill,
      geometry: cell.tagName.toLowerCase(),
      fixedCell: boxes.every(box => box.width === 12 && box.height === 12),
      balancedInsets: Math.abs(left-right)<.001 && Math.abs(top-bottom)<.001,
      minimumInset: Math.min(left, top, right, bottom),
    };
  }));
}

function assertGlyphs(glyphs) {
  assert(glyphs.length > 0);
  for (const glyph of glyphs) {
    assert.equal(glyph.opacity, '0.75');
    assert.equal(glyph.base, glyph.cell);
    assert.equal(glyph.cellOpacity, '1');
    assert.equal(glyph.ink, 'rgb(8, 11, 11)');
    assert.equal(glyph.geometry, glyph.variant === 'kv-cache' ? 'circle' : 'rect');
    assert(glyph.fixedCell && glyph.balancedInsets && glyph.minimumInset >= 3.999, JSON.stringify(glyph));
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    const page = await browser.newPage({viewport: {width:1440,height:1000}, reducedMotion:'reduce'});
    await page.goto(fileUrl('ai-infra-research/reports/llm-compute/diagram-legend-library/filled-tensor-preview.html'));
    const samples = await readGlyphs(page.locator('[data-tensor-variant]'));
    assert.equal(samples.length, 5);
    assertGlyphs(samples);
    if (process.env.TENSOR_SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.TENSOR_SCREENSHOT_DIR, 'tensor-preview.png')});
    }

    await page.goto(fileUrl('layer_stack/pangu-layer-stack_2.html'));
    const thumbnail = page.locator('#scene .plane[data-layer="18"] [data-tensor-variant]');
    await thumbnail.first().waitFor({state:'attached'});
    assertGlyphs(await readGlyphs(thumbnail));
    if (process.env.TENSOR_SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.TENSOR_SCREENSHOT_DIR, 'pangu-overview.png')});
    }
    await page.locator('#scene .plane[data-layer="18"]').focus();
    await page.keyboard.press('Enter');
    const front = page.locator('#layer-front [data-tensor-variant]');
    await front.first().waitFor({state:'visible'});
    assertGlyphs(await readGlyphs(front));
    const opSurfaces = await page.locator('#front-graph [data-op-surface]').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).stroke));
    assert(opSurfaces.length && opSurfaces.every(stroke => stroke === 'none'), 'PanGu OP surfaces must have no stroke');
    assert.notEqual(await page.locator('#front-graph .residual-circle').first().evaluate(node => getComputedStyle(node).stroke), 'none');
    if (process.env.TENSOR_SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.TENSOR_SCREENSHOT_DIR, 'pangu-layer.png')});
    }
    await page.locator('#layer-frame-close').focus();
    await page.keyboard.press('Enter');
    await front.first().waitFor({state:'hidden'});
    const patternRoot = 'ai-infra-research/patterns/';
    const cases = [
      ['paged-attention', 'paged-attention-graph/Design/Toolkit Studio/graph-style-preview.html'],
      ['rmsnorm', 'rmsnorm-residency-reuse/index.html'],
      ['fused-add', 'rmsnorm-residency-reuse/fused-add.html'],
      ['layernorm-v4', 'rmsnorm-residency-reuse/layer-norm-v4.html'],
    ];
    for (const [name, relative] of cases) {
      const errors = [];
      const onError = error => errors.push(error.message);
      page.on('pageerror', onError);
      try {
        await page.goto(fileUrl(patternRoot + relative));
        const glyphs = page.locator('[data-tensor-variant]');
        await glyphs.first().waitFor({state:'attached',timeout:8000});
        assertGlyphs(await readGlyphs(glyphs));
        assert.deepEqual(errors, [], name);
        if (process.env.TENSOR_SCREENSHOT_DIR) {
          await page.screenshot({path:path.join(process.env.TENSOR_SCREENSHOT_DIR, name + '-tensor.png')});
        }
        console.log('PASS:', name);
      } finally {
        page.off('pageerror', onError);
      }
    }
    for (const entry of ['index_comm.html', 'index_training.html']) {
      await page.goto(fileUrl(patternRoot + 'npu-memory-atlas/variants/' + entry));
      await page.evaluate(() => {
        const config = {...window.RankAtlasModel.baseline, dense: 1};
        const graph = window.RankComputeGraph;
        const layer = 0;
        const bindings = graph.bindings(config, 0, layer);
        const weight = graph.weightSelection(config, 0, layer, 0);
        const view = graph.render({...config, bindings, layer, weight});
        const host = document.createElement('section');
        host.id = 'tensor-rank-browser-fixture';
        host.className = 'cg-viewport';
        host.innerHTML = view.html;
        document.body.append(host);
      });
      const rankGraph = page.locator('#tensor-rank-browser-fixture');
      assertGlyphs(await readGlyphs(rankGraph.locator('[data-tensor-variant]')));
      const partition = rankGraph.locator('[data-sharded="true"] [data-owned="true"]');
      assert(await partition.count(), entry + ' missing locally owned shard');
      assert.equal(await rankGraph.locator('[data-sharded="true"] .data-tile').count(), 0);
      console.log('PASS: Rank compute drawer in', entry);
    }
    await page.evaluate(() => {
      const model = window.RankAtlasModel;
      const config = {...model.baseline, dense:0};
      const graph = window.RankComputeGraph;
      const layer = 0, rank = 0;
      const bindings = graph.bindings(config, rank, layer);
      const view = graph.render({...config, config, bindings, layer, rank, dp:model.dpReplica(config)});
      document.querySelector('#tensor-rank-browser-fixture').innerHTML = view.html;
    });
    const moe = page.locator('#tensor-rank-browser-fixture');
    assertGlyphs(await readGlyphs(moe.locator('[data-object="attention-state"] [data-tensor-variant]')));
    assert(await moe.locator('[data-representation="matrix"]').count(), 'MoE graph lost its shape matrices');
    console.log('PASS: MoE Attention state and shape matrices');
    const reports = 'ai-infra-research/reports/llm-compute/';
    await page.goto(fileUrl(reports + 'llm-inference-dense-to-clusters-v1.html'));
    await page.evaluate(() => { index = slides.findIndex(slide => slide.id === 'mla'); render(); });
    const cache = await readGlyphs(page.locator('#canvas [data-tensor-variant="kv-cache"]'));
    assert.equal(cache.length, 4);
    assertGlyphs(cache);
    await page.evaluate(() => { index = slides.findIndex(slide => slide.id === 'attention'); render(); });
    assertGlyphs(await readGlyphs(page.locator('#canvas [data-tensor-variant="tensor"]')));
    console.log('PASS: inference report Attention and MLA cache variants');

    await page.goto(fileUrl(reports + 'deepinfer-performance-atlas-v2.html'));
    const deepinfer = await page.evaluate(() => {
      for (let i = 0; i < chapters.length; i++) {
        for (let state = 0; state < (chapters[i].states?.length || 1); state++) {
          go(i, state);
          if (document.querySelector('#canvas [data-tensor-variant]')){
            return {chapter:chapters[i].id, state};
          }
        }
      }
      return null;
    });
    assert(deepinfer, 'DeepInfer report did not render any canonical Tensor');
    assertGlyphs(await readGlyphs(page.locator('#canvas [data-tensor-variant]')));
    console.log('PASS: DeepInfer V2 Tensor in', deepinfer.chapter, deepinfer.state);
    const architectureRoots = ['model-architecture-v4','model-architecture-v41','model-architecture-qwen3-14b'].map(name => path.join(root, patternRoot, name) + path.sep);
    const releasePrefix = '/AI_Infra/ai-infra-visual-arch-v3/ppt/';
    const releaseRoot = path.join(root, 'ai-infra-visual-arch-v3/ppt');
    const legend = '/ai-infra-research/reports/llm-compute/diagram-legend-library/';
    const glyphRenderers = new Set(['tensor-role-glyph.js', 'op-icons.js', 'op-glyph.js'].map(file => legend + file));
    const glassRoot = '/ai-infra-research/methods/design-spatial-systems-ui/assets/liquid-glass-controls/';
    const glassAssets = new Set(['liquid-glass.js', 'liquid-glass.css'].map(file => glassRoot + file));
    const server = http.createServer(async (req, res) => {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const relative = pathname.replace(/^\//,'');
      const isRelease = pathname.startsWith(releasePrefix);
      const suffix = pathname.slice(releasePrefix.length);
      const file = isRelease
        ? path.resolve(releaseRoot, /^\d+$/.test(suffix) || !suffix ? 'index.html' : suffix)
        : path.resolve(root, relative);
      if (!glyphRenderers.has(pathname) && !glassAssets.has(pathname) && !architectureRoots.some(directory => file.startsWith(directory))
          && !(isRelease && file.startsWith(releaseRoot + path.sep))) {
        res.writeHead(404).end();
        return;
      }
      try {
        const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp'};
        const body = await fs.readFile(file);
        res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'text/plain'}).end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}/${patternRoot}model-architecture-v41/index.html?level=l2&layer=24`);
      const v41 = page.locator('#canvas [data-tensor-variant]');
      await v41.first().waitFor({state:'attached',timeout:8000});
      assertGlyphs(await readGlyphs(v41));
      assert(await page.locator('#canvas [data-source][data-target]').count(), 'V4.1 graph lost edges');
      const v41Glyphs = await page.evaluate(() => {
        const readResidual = id => {
          const glyph = document.querySelector(`[data-node-id="v41/layer/24/${id}"] [data-residual-variant]`);
          return glyph && {variant:glyph.dataset.residualVariant, mark:glyph.querySelector('path').getAttribute('d')};
        };
        const tensor = document.querySelector('#canvas .ai-role-tensor');
        const capsule = document.querySelector('#canvas [data-op-surface="capsule"]');
        return {
          attention:readResidual('attention/post'), ffn:readResidual('ffn/post'),
          tensorWidth:tensor.getBoundingClientRect().width,
          slotWidth:tensor.closest('[data-node-id]').firstElementChild.getBoundingClientRect().width,
          capsuleStroke:capsule && getComputedStyle(capsule).stroke,
          legacyIcons:document.querySelectorAll('#canvas [data-op-icon]').length,
        };
      });
      assert.deepEqual(v41Glyphs.attention, {variant:'add',mark:'M4 12h16M12 4v16'});
      assert.deepEqual(v41Glyphs.ffn, v41Glyphs.attention);
      assert(Math.abs(v41Glyphs.tensorWidth - v41Glyphs.slotWidth) < 1, 'Tensor SVG should fit its layout slot');
      assert.equal(v41Glyphs.capsuleStroke, 'none');
      assert.equal(v41Glyphs.legacyIcons, 0);
      console.log('PASS: V4.1 formal Tensor/OP/Residual Add glyphs, dimensions and graph edges');
      const panguPattern = fileUrl(patternRoot + 'model-architecture-v41/vendor/patterns/model-architecture-v41/pattern.html');
      await page.goto(panguPattern + '?level=l0&layer=2&theme=dark&infoLayers=shape%2Cprecision%2Ccontrol&model=pangu&view=layer');
      const panguMerges = page.locator('[data-node-id^="pangu/layer/2/"][data-node-id$="/merge"] [data-residual-variant]');
      await panguMerges.first().waitFor({state:'attached'});
      const panguMarks = await panguMerges.evaluateAll(glyphs => glyphs.map(glyph =>
        [glyph.dataset.residualVariant, glyph.querySelector('path').getAttribute('d')]));
      assert.deepEqual(panguMarks, Array.from({length:2}, () => ['add','M4 12h16M12 4v16']));
      console.log('PASS: PanGu Layer 2 direct file URL renders both HC Post nodes as formal Add');

      await page.goto(fileUrl(patternRoot + 'model-architecture-v41/index.html'));
      await page.waitForFunction(() => window.V41Preview?.getState().layer === 24);
      assert.equal(new URL(page.url()).protocol, 'file:');
      await page.waitForFunction(() => {
        const controls = [...document.querySelectorAll('[data-liquid-glass="control"],[data-liquid-glass="icon"]')];
        return controls.length === 3 && controls.every(control => {
          const filter = getComputedStyle(control).backdropFilter.match(/url\(["']?#([^"')]+)/);
          return filter && document.getElementById(filter[1]) && control.querySelector('.liquid-b-shine');
        });
      }, null, {timeout:8000});
      const readStage = () => page.locator('#viewport').evaluate(el => {
        const {top, left, right, bottom} = el.getBoundingClientRect();
        return [top, left, innerWidth - right, innerHeight - bottom];
      });
      assert.deepEqual(await readStage(), [0, 0, 0, 0]);
      const expanded = page.locator('[data-cluster-id="v41/layer/24/attention"]');
      const readExpandedFill = () => expanded.locator(':scope > rect').first().evaluate(el => {
        const {fill, fillOpacity, stroke} = getComputedStyle(el);
        return [fill, fillOpacity, stroke];
      });
      const darkFill = await readExpandedFill();
      assert(['rgb(27, 27, 27)', 'rgb(36, 36, 36)'].includes(darkFill[0]));
      assert.deepEqual(darkFill.slice(1), ['1', 'none']);
      await page.getByRole('button', {name:'切换浅色模式'}).click();
      const lightFill = await readExpandedFill();
      assert(['rgb(255, 255, 255)', 'rgb(240, 240, 240)'].includes(lightFill[0]));
      assert.deepEqual(lightFill.slice(1), ['1', 'none']);
      const lightControls = await page.evaluate(() => {
        const node = document.querySelector('[data-node-id="v41/layer/24/attn"]');
        const surface = node.querySelector(':scope > rect');
        const toggle = node.querySelector('.pto-model-graphviz-toggle');
        return {
          op: getComputedStyle(document.querySelector('[data-op-surface="capsule"]')).fill,
          module: getComputedStyle(surface).fill,
          toggleStroke: getComputedStyle(toggle).stroke,
          toggleInset: surface.x.baseVal.value + surface.width.baseVal.value - toggle.cx.baseVal.value - toggle.r.baseVal.value,
          dropdowns: [...document.querySelectorAll('.v41-select')].map(wrapper => {
            const select = getComputedStyle(wrapper.querySelector('select'));
            return [select.appearance, select.paddingRight, getComputedStyle(wrapper, '::after').right];
          }),
        };
      });
      assert.equal(lightControls.op, lightControls.module);
      assert.equal(lightControls.op, 'rgb(213, 213, 213)');
      assert.equal(lightControls.toggleStroke, 'none');
      assert.equal(lightControls.toggleInset, 16);
      assert.deepEqual(lightControls.dropdowns, Array.from({length:3}, () => ['none', '34px', '12px']));
      await page.getByRole('button', {name:'切换深色模式'}).click();
      const readCamera = () => page.evaluate(() => {
        const {x, y} = window.V41Preview.getState();
        return [x, y];
      });
      await page.locator('#layer').selectOption('0');
      const layer0Attention = page.locator('[data-cluster-id="v41/layer/0/attention"]');
      const layer0Collapsed = page.locator('[data-node-id="v41/layer/0/attention"]');
      await layer0Attention.locator('.pto-model-graphviz-toggle-control').press('Enter');
      await layer0Collapsed.waitFor({state:'attached'});
      await layer0Collapsed.locator('.pto-model-graphviz-toggle-control').press('Enter');
      await layer0Attention.waitFor({state:'attached'});
      await page.locator('#layer').selectOption('24');
      const [beforeX, beforeY] = await readCamera();
      await page.mouse.move(480, 25);
      await page.mouse.down();
      await page.mouse.move(560, 69, {steps:8});
      await page.mouse.up();
      const [afterX, afterY] = await readCamera();
      assert.deepEqual([afterX - beforeX, afterY - beforeY], [80, 44]);
      await page.locator('#layer').selectOption('39');
      const beforeSource = await page.locator('#canvas').evaluate(el => el.style.transform);
      await page.locator('.v41-toolbar-menu:has-text("更多") > summary').click();
      await page.locator('#source').click();
      await page.locator('#source-code .source-active').first().waitFor({timeout:8000});
      assert.deepEqual(await readStage(), [0, 0, 0, 0]);
      assert.deepEqual(await page.locator('#inspector').evaluate(el => {
        const style = getComputedStyle(el);
        return [style.backdropFilter, style.backgroundColor, style.borderTopWidth];
      }), ['blur(24px)', 'rgba(44, 44, 44, 0.86)', '0px']);
      assert.match(await page.locator('#source-location').innerText(), /inference\/model\.py/);
      await page.locator('#source-files').selectOption('inference/config.json');
      assert.match(await page.locator('#source-code').innerText(), /"dim": 5120/);
      await page.locator('#close-source').click();
      assert(await page.locator('#inspector').isHidden());
      assert.equal(await page.locator('#layer').inputValue(), '39');
      assert.equal(await page.locator('#canvas').evaluate(el => el.style.transform), beforeSource);
      await page.mouse.move(10, 300);
      await page.mouse.wheel(0, -180);
      await page.waitForFunction(previous => document.querySelector('#canvas').style.transform !== previous, beforeSource);
      await page.locator('#fit').click();
      assert.deepEqual(await readStage(), [0, 0, 0, 0]);
      console.log('PASS: V4.1 file:// full viewport, live Liquid filters, pan/zoom canvas and bundled Inspector sources');
      await page.goto(`http://127.0.0.1:${server.address().port}/${patternRoot}model-architecture-v4/index.html`);
      const v4 = page.locator('#v4Graph [data-tensor-variant]');
      await v4.first().waitFor({state:'attached',timeout:8000});
      assertGlyphs(await readGlyphs(v4));
      console.log('PASS: V4 Pattern Tensor variants');
      await page.goto(`http://127.0.0.1:${server.address().port}/${patternRoot}model-architecture-qwen3-14b/index.html?level=l2`);
      const qwen = page.locator('#canvas [data-tensor-variant]');
      await qwen.first().waitFor({state:'attached',timeout:8000});
      assertGlyphs(await readGlyphs(qwen));
      assert(await page.locator('#canvas [data-source][data-target]').count(), 'Qwen graph lost edges');
      console.log('PASS: Qwen3 architecture Tensor variants and graph edges');
      const releaseUrl = `http://127.0.0.1:${server.address().port}${releasePrefix}`;
      await page.goto(releaseUrl + 'scenes/layers.html');
      const deployedQuery = page.locator('.selected-plane [data-node="query-activation"] [data-tensor-variant]').first();
      await deployedQuery.waitFor({state:'attached',timeout:10000});
      assertGlyphs(await readGlyphs(deployedQuery));
      assert.equal(await deployedQuery.locator('.tensor-outline').count(), 1);
      console.log('PASS: checked-in Slidev scene uses the canonical L18 Query');
      const releaseErrors = [];
      page.on('pageerror', error => releaseErrors.push(error.message));
      await page.goto(releaseUrl);
      await page.waitForFunction(() => document.querySelector('#app')?.__vue_app__?.config.globalProperties.$router);
      await page.evaluate(async () => {
        const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router;
        await router.isReady();
        await router.push({path:'/9',query:{clicks:'4'}});
      });
      try {
        await deployedQuery.waitFor({state:'attached',timeout:8000});
        assertGlyphs(await readGlyphs(deployedQuery));
        await page.waitForFunction(() => {
          const anchor = document.querySelector('.selected-plane [data-node="query-activation"] .tensor-outline');
          const link = document.querySelector('#layers .query-link');
          const matrix = link?.getScreenCTM();
          if (!anchor || !matrix) return false;
          const box = anchor.getBoundingClientRect();
          const from = new DOMPoint(box.right, box.top + box.height / 2).matrixTransform(matrix.inverse());
          const value = link.querySelector('path').getAttribute('d');
          const match = /^M([\d.]+) ([\d.]+)/.exec(value);
          return match && Math.abs(+match[1] - from.x) < 1 && Math.abs(+match[2] - from.y) < 1;
        }, null, {timeout:5000});
        console.log('PASS: Slidev release entry loaded the canonical L18 Query and anchored its link');
      } catch (error) {
        const surface = await page.locator('body').innerText({timeout:2000});
        throw new Error('Slidev release failed to show L18. Errors: '+releaseErrors.join(' | ')+' Surface: '+surface.slice(0,300), {cause:error});
      }
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
    await page.goto(fileUrl(reports + 'deepseek-v41-architecture/index.html'));
    const report = page.frameLocator('#explorer');
    const offlineTensor = report.locator('#canvas [data-tensor-variant]');
    await offlineTensor.first().waitFor({state:'attached',timeout:10000});
    assertGlyphs(await readGlyphs(offlineTensor));
    console.log('PASS: V4.1 offline architecture report Tensor variants');
    const embedded = fileUrl('ai-infra-visual-arch-v3/assets/layer-live/pangu-layer-stack_2.html');
    await page.goto(embedded + '?presentation=architecture');
    const architecture = page.locator('#scene [data-tensor-variant]');
    await architecture.first().waitFor({state:'attached',timeout:8000});
    assertGlyphs(await readGlyphs(architecture));
    assert.equal(await page.locator('#scene [data-layer="18"] .stack-face').count(), 1);
    console.log('PASS: offline presentation Layer Atlas');
    console.log('PASS: reference variants, PanGu thumbnail, layer entry and return');
  } finally {
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
