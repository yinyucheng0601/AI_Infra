const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const repo = path.resolve(__dirname, '..');
const url = file => pathToFileURL(path.join(repo, file)).href;
const artifactDir = process.env.ARCHITECTURE_EVIDENCE_DIR;
const graphNode = (page, id) => page.locator(`[data-node-id="${id}"]`);
const group = (page, id) => page.locator(`[data-cluster-id="${id}"]`);
const more = page => page.locator('.v41-toolbar-menu').filter({hasText:'更多'}).locator('summary');
const snapshot = async (page, name) => {
  if (artifactDir) {
    await mkdir(artifactDir, {recursive:true});
    await page.screenshot({path:path.join(artifactDir, name + '.png')});
  }
};

async function openModel(page, model) {
  const entry = {qwen:'qwen3-14b/architecture.html', gemma2:'gemma2-2b/index.html', qnext:'qwen3-next/index.html'}[model] || model + '/index.html';
  await page.goto(url(`patterns/model-architecture-${entry}`));
  await page.waitForFunction(id => window.ModelArchitecturePreview?.modelId === id, model);
  assert.equal(new URL(page.url()).pathname.split('/').at(-1), 'pattern.html');
  assert.equal(await page.locator('#loading').isHidden(), true);
  assert.deepEqual(await page.locator('#viewport').evaluate(view => {
    const r = view.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height];
  }), [0,0,1280,720]);
  await page.waitForFunction(() => document.querySelector('.v41-control-surface .liquid-b-shine'));
  await page.locator('#layer').hover();
  assert.equal(await page.getByRole('tooltip').innerText(),'选择主干层');
  assert.equal(await page.locator('#layer').getAttribute('title'),null);
  await page.mouse.move(20,680);
  await page.locator('#layer').focus();
  assert.equal(await page.getByRole('tooltip').innerText(),'选择主干层');
  await page.keyboard.press('Escape');
}

async function verifyProjection(page) {
  const report = await page.evaluate(() => {
    const {canonical, getGraph} = ModelArchitecturePreview;
    const g = getGraph();
    const nodes = new Map();
    const visit = n => {nodes.set(n.id,n); n.children.forEach(visit);};
    canonical.roots.forEach(visit);
    const edgeIds = new Set(canonical.edges.map(edge => edge.id));
    const visible = new Map([...g.nodes, ...g.clusters].map(node => [node.id,node]));
    const onBoundary = (id, point) => {
      const node = visible.get(id);
      const rect = {left:node.x-node.width/2,right:node.x+node.width/2,
                    top:node.y-node.height/2,bottom:node.y+node.height/2};
      return point && point.x>=rect.left-1 && point.x<=rect.right+1 &&
        point.y>=rect.top-1 && point.y<=rect.bottom+1 &&
        [point.x-rect.left,point.x-rect.right,point.y-rect.top,point.y-rect.bottom].some(delta=>Math.abs(delta)<=1);
    };
    return {
      nodes: nodes.size,
      dangling: canonical.edges.filter(e => !nodes.has(e.source) || !nodes.has(e.target)).length,
      projected: g.edges.filter(e => !visible.has(e.source) || !visible.has(e.target) ||
        !e.canonicalIds?.every(id => edgeIds.has(id))).length,
      invalidPorts: g.edges.filter(e => !onBoundary(e.source,e.sourcePoint) ||
        !onBoundary(e.target,e.targetPoint)).map(e=>e.id),
      pathCount: document.querySelectorAll('#canvas path[data-source][data-target]').length,
      available: new Set(canonical.sources.map(s => s.path)).size,
      glyphs: document.querySelectorAll('#canvas .v41-formal-glyph').length,
      unbound: document.querySelectorAll('#canvas [data-glyph-resolution="unresolved"]').length,
      routingFailures: g.metadata.routingFailures,
    };
  });
  assert(report.nodes && report.pathCount && report.glyphs && report.available);
  assert.equal(report.dangling, 0);
  assert.equal(report.projected, 0);
  assert.equal(report.unbound, 0);
  assert.deepEqual(report.invalidPorts, []);
  assert.deepEqual(report.routingFailures, []);
}

async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  const page = await browser.newPage({viewport:{width:1280,height:720}, reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {if(message.type()==='error') errors.push(message.text());});
  try {
    await openModel(page,'v41');
    const sharedEntry = new URL(page.url()).pathname;
    assert.equal(await page.locator('#layer option').count(), 40);
    await snapshot(page, 'v41-dark-l24');
    await page.locator('#layer').selectOption('24');
    await graphNode(page,'v41/layer/24/attn').locator('.pto-model-graphviz-toggle-control').press('Enter');
    await group(page,'v41/layer/24/attn').waitFor({state:'attached'});
    await verifyProjection(page);
    assert.equal(await graphNode(page,'v41/layer/24/attention/post').locator('[data-residual-variant="add"] > path[d="M4 12h16M12 4v16"]').count(),1);
    await more(page).click();
    await page.locator('#source').click();
    await page.locator('#source-code .source-active').first().waitFor();
    assert.match(await page.locator('#source-location').innerText(), /inference\/model\.py/);
    await page.locator('#close-source').click();
    assert.equal(await page.locator('#layer').inputValue(), '24');
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.locator('#layer').selectOption('24');
    await page.keyboard.press('Escape');
    await snapshot(page,'v41-light-l24');

    await openModel(page,'pangu');
    assert.equal(new URL(page.url()).pathname, sharedEntry);
    assert.match(await page.locator('h1').innerText(), /OpenPanGu/);
    assert.equal(await page.locator('#layer option').count(), 46);
    assert.equal(await graphNode(page,'pangu/backbone').count(), 1);
    assert.equal(await graphNode(page,'pangu/logits').count(), 1);
    assert.equal(await graphNode(page,'pangu/mtp').count(), 1);
    await snapshot(page,'pangu-dark-overview');
    await page.locator('#layer').selectOption('0');
    assert.match(await page.locator('#summary').innerText(), /DSA \/ Dense/);
    assert.equal(await graphNode(page,'pangu/layer/0/block_norm').count(),1);
    assert.equal(await graphNode(page,'view/layers/after').count(), 1);
    assert.equal(await graphNode(page,'pangu/layer/0/mlp').count(), 1);
    assert.equal(await graphNode(page,'pangu/layer/0/attention/merge').locator('[data-residual-variant="add"] > path[d="M4 12h16M12 4v16"]').count(),1);
    assert.equal(await page.locator('[data-source="pangu/layer/0/attention/residual"][data-target="pangu/layer/0/attention/merge"][data-report-residual="true"]').count(),1);
    await graphNode(page,'pangu/layer/0/attn').locator('.pto-model-graphviz-toggle-control').press('Enter');
    assert.equal(await graphNode(page,'pangu/layer/0/attn/cache').locator('[data-tensor-variant="kv-cache"]').count(),1);
    assert.equal(await graphNode(page,'pangu/layer/0/attn/index').count(),1);
    assert.equal(await group(page,'pangu/layer/0/attn').count(),1);
    await group(page,'pangu/layer/0/attn').locator('.pto-model-graphviz-toggle-control').press('Enter');
    assert.equal(await graphNode(page,'pangu/layer/0/attn').count(),1);
    await page.locator('#layer').selectOption('2');
    assert.match(await page.locator('#summary').innerText(), /SWA \/ MoE/);
    assert.equal(await graphNode(page,'pangu/layer/2/block_norm').count(),0);
    assert.equal(await graphNode(page,'view/layers/before').count(),1);
    await snapshot(page,'pangu-dark-l2');
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    const surface = group(page,'pangu/layer/2/attention').locator(':scope > rect').first();
    assert.equal(await surface.evaluate(el => getComputedStyle(el).stroke),'none');
    await snapshot(page,'pangu-light-l2');
    await more(page).click();
    await page.locator('#scope').selectOption('ffn');
    await more(page).click();
    await page.keyboard.press('Escape');
    await snapshot(page,'pangu-light-l2-ffn');
    await graphNode(page,'pangu/layer/2/moe').locator('.pto-model-graphviz-toggle-control').press('Enter');
    assert.equal(await graphNode(page,'pangu/layer/2/moe/shared').count(),1);
    assert.equal(await graphNode(page,'pangu/layer/2/moe/combine').locator('[data-residual-variant="add"]').count(),1);
    await verifyProjection(page);
    const camera = await page.locator('#canvas').evaluate(el=>el.style.transform);
    await graphNode(page,'pangu/layer/2/attention/merge').press('Enter');
    await page.locator('#source-code .source-active').first().waitFor();
    assert.match(await page.locator('#source-location').innerText(), /pangu_v2_moe\.py/);
    assert.equal(await page.locator('#details [data-evidence-path*="inference/model.py"]').count(),0);
    await page.locator('#details [data-ref]').filter({hasText:'mhc_sandwich_norm_post_pre'}).click();
    await page.waitForFunction(() => document.querySelector('#source-code [data-line="1514"]')?.classList.contains('source-active'));
    await page.locator('#close-source').click();
    assert.equal(await page.locator('#inspector').isHidden(),true);
    assert.equal(await page.locator('#layer').inputValue(),'2');
    assert.equal(await page.locator('#canvas').evaluate(el=>el.style.transform),camera);
    assert.equal(await group(page,'pangu/layer/2/moe').count(),1);
    await more(page).click();
    await page.locator('#scope').selectOption('mtp');
    assert.equal(await graphNode(page,'pangu/mtp/46').count(),1);
    assert.equal(await graphNode(page,'pangu/mtp/48').count(),1);
    await page.locator('[data-level="l0"]').click();
    assert.equal(await graphNode(page,'pangu/backbone').count(), 1);

    await openModel(page,'qwen');
    assert.equal(new URL(page.url()).pathname, sharedEntry);
    assert.equal(await page.locator('#layer option').count(), 40);
    const overview = await page.evaluate(() => ModelArchitecturePreview.getGraph().edges
      .map(({source,target}) => source + '>' + target));
    const mainPath = ['tokens','embed','backbone','norm','head','logits'];
    assert(mainPath.slice(1).every((key,index) => overview.includes('qwen/'+mainPath[index]+'>qwen/'+key)));
    await verifyProjection(page);
    await snapshot(page,'qwen-dark-overview');
    for (const index of [0,39,24]) {
      await page.locator('#layer').selectOption(String(index));
      assert.equal(await graphNode(page,'view/layers/before').count(), Number(index > 0));
      assert.equal(await graphNode(page,'view/layers/after').count(), Number(index < 39));
      await verifyProjection(page);
    }
    await snapshot(page,'qwen-dark-l24');
    const l24 = 'qwen/layer/24';
    const toggle = '.pto-model-graphviz-toggle-control';
    await graphNode(page,l24+'/attn').locator(toggle).press('Enter');
    await graphNode(page,l24+'/mlp').locator(toggle).press('Enter');
    assert.equal(await graphNode(page,l24+'/attn/kv').locator('[data-tensor-variant="kv-cache"]').count(),1);
    assert.equal(await graphNode(page,l24+'/add1').locator('[data-residual-variant="add"]').count(),1);
    assert.equal(await graphNode(page,l24+'/add2').locator('[data-residual-variant="add"]').count(),1);
    assert.equal(await page.locator('[data-source="'+l24+'/mlp/up"][data-target="'+l24+'/mlp/mul"]').count(),1);
    await verifyProjection(page);
    const cameraQwen = await page.locator('#canvas').evaluate(el=>el.style.transform);
    await graphNode(page,l24+'/attn/kn').press('Enter');
    await page.locator('#source-code .source-active').first().waitFor();
    assert.match(await page.locator('#source-code .source-active').allTextContents().then(lines=>lines.join('\n')), /self.k_norm/);
    await page.locator('#close-source').click();
    assert.equal(await page.locator('#canvas').evaluate(el=>el.style.transform),cameraQwen);
    assert.equal(await page.locator('#layer').inputValue(),'24');
    assert.equal(await group(page,l24+'/attn').count(),1);
    assert.equal(await group(page,l24+'/mlp').count(),1);
    await graphNode(page,l24+'/attn/core').locator(toggle).press('Enter');
    assert.equal(await graphNode(page,l24+'/attn/core/repeat_k').count(),1);
    assert.equal(await graphNode(page,l24+'/attn/core/repeat_v').count(),1);
    await verifyProjection(page);
    await snapshot(page,'qwen-dark-l24-expanded');
    await group(page,l24+'/attn').locator(toggle).press('Enter');
    assert.equal(await graphNode(page,l24+'/attn').count(),1);
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await more(page).click();
    await page.locator('[data-level="l0"]').click();
    await more(page).click();
    assert.equal(await graphNode(page,'qwen/backbone').count(),1);
    await snapshot(page,'qwen-light-overview');
    await page.setViewportSize({width:390,height:844});
    await page.reload();
    await page.waitForFunction(() => window.ModelArchitecturePreview?.modelId === 'qwen');
    await page.locator('#layer').selectOption('39');
    await graphNode(page,'qwen/layer/39/norm1').press('Enter');
    await page.locator('#source-code .source-active').first().waitFor();
    const narrowInspector = await page.locator('#inspector').boundingBox();
    assert(narrowInspector.x >= 0 && narrowInspector.x + narrowInspector.width <= 390);
    await snapshot(page,'qwen-narrow-source');
    await page.locator('#close-source').click();
    assert.equal(await page.locator('#layer').inputValue(),'39');
    await page.setViewportSize({width:1280,height:720});

    await openModel(page,'gemma2');
    assert.equal(new URL(page.url()).pathname, sharedEntry);
    assert.equal(await page.locator('#layer option').count(), 26);
    const gemmaEdge = (source,target) => page.locator(`#canvas path[data-source="gemma2/${source}"][data-target="gemma2/${target}"]`);
    for (const [source, target] of [
      ['tokens','embed'], ['embed','scale'], ['scale','backbone'], ['backbone','norm'],
      ['norm','positions'], ['positions','head'], ['head','final_cap'], ['final_cap','sample'],
      ['sample','logits'], ['sample','output'], ['embed_weight','embed'], ['embed_weight','head'],
    ]) {
      assert.equal(await gemmaEdge(source,target).count(),1,source+' → '+target);
    }
    await verifyProjection(page);
    await snapshot(page,'gemma2-dark-overview');

    for (const index of [0,1,25]) {
      await page.locator('#layer').selectOption(String(index));
      assert.match(await page.locator('#summary').innerText(),index===0 ? /Local/ : /Global/);
      const layerPath = 'layer/'+index;
      const branch = part => graphNode(page,'gemma2/'+layerPath+'/'+part);
      for (const part of ['attn','mlp']) {
        await branch(part).locator(toggle).press('Enter');
      }
      for (const sublayer of ['attention','ffn']) {
        const role = layerPath+'/'+sublayer;
        assert.equal(await gemmaEdge(role+'/post_norm',role+'/add').count(),1);
        assert.equal(await gemmaEdge(role+'/residual',role+'/add').getAttribute('data-report-residual'),'true');
        assert.equal(await branch(sublayer+'/add').locator('[data-residual-variant="add"]').count(),1);
      }
      assert.match(await branch('attn/mask').textContent(), index===0 ? /Local Causal Mask.*4096/ : /Global Causal Mask/);
      assert.equal(await branch('attn/cache').locator('[data-tensor-variant="kv-cache"]').count(),1);
      for (const [source, target] of [
        ['attn/softcap','attn/softmax'], ['attn/mask','attn/softmax'],
        ['mlp/gelu','mlp/multiply'], ['mlp/up','mlp/multiply'],
      ]) {
        assert.equal(await gemmaEdge(layerPath+'/'+source,layerPath+'/'+target).count(),1);
      }
      await verifyProjection(page);
      const camera = await page.locator('#canvas').evaluate(el=>el.style.transform);
      await branch('attn/softcap').press('Enter');
      assert.match(await page.locator('#source-location').innerText(), /model\.py/);
      const source = () => page.locator('#source-code .source-active').allTextContents().then(lines=>lines.join(' '));
      assert.match(await source(), /torch\.tanh/);
      await page.locator('[data-ref]').filter({hasText:'get_config_for_2b_v2'}).click();
      assert.match(await page.locator('#source-location').innerText(), /config\.py/);
      assert.match(await source(), /attn_logit_softcapping=50\.0/);
      assert.match(await source(), /final_logit_softcapping=30\.0/);
      await page.locator('#close-source').click();
      assert.equal(await page.locator('#canvas').evaluate(el=>el.style.transform),camera);
      assert.equal(await page.locator('#layer').inputValue(),String(index));
      assert.equal(await group(page,'gemma2/'+layerPath+'/attn').count(),1);
      assert.equal(await group(page,'gemma2/'+layerPath+'/mlp').count(),1);
    }
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await more(page).click();
    await page.locator('#scope').selectOption('attention');
    await page.keyboard.press('Escape');
    await snapshot(page,'gemma2-light-l25-attention');
    await openModel(page,'qnext');
    assert.equal(new URL(page.url()).pathname, sharedEntry);
    assert.equal(await page.locator('#layer option').count(),48);
    assert.equal(await graphNode(page,'qnext/backbone').count(),1);
    assert.equal(await graphNode(page,'qnext/logits').count(),1);
    await verifyProjection(page);
    await page.locator('#layer').selectOption('2');
    const setScope = async value => {
      await more(page).click();
      await page.locator('#scope').selectOption(value);
      await more(page).click();
    };
    const attn = 'qnext/layer/2/attn/';
    const tokenNode = (token,key) => graphNode(page,attn+token+'/'+key);
    const temporalContext = () => page.evaluate(() => ({
      selected: ModelArchitecturePreview.getState().selected,
      layer: ModelArchitecturePreview.getState().layer,
      open: ModelArchitecturePreview.getState().open,
      scope: document.querySelector('#scope').value,
      camera: document.querySelector('#canvas').style.transform,
    }));
    await setScope('decode-pair');
    await verifyProjection(page);
    assert.equal(await group(page,attn+'t').count(),1);
    assert.equal(await group(page,attn+'t1').count(),1);
    const temporalCarry = page.locator('#canvas path[data-temporal-carry]');
    assert.equal(await temporalCarry.count(),2);
    const carries = await temporalCarry.evaluateAll(paths => paths.map(path => ({
      name: path.dataset.temporalCarry,
      source: path.dataset.source,
      target: path.dataset.target,
    })));
    assert.deepEqual(carries.map(edge=>edge.name).sort(),['conv','recurrent']);
    for (const {name,source,target} of carries) {
      assert.equal(source,attn+'t/'+name+'_write');
      assert.equal(target,attn+'t1/'+name+'_read');
    }
    await snapshot(page,'qnext-dark-two-token-journey');

    // A view-only jump reproduces the original template's behavior on the same graph.
    await tokenNode('t','conv_write').press('Enter');
    await page.locator('#close-source').click();
    await page.evaluate(() => delete PtoArchitectureModels.qnext.scopes.find(s => s.id === 'decode-t1').tokenStep);
    await setScope('decode-t1');
    assert.equal((await temporalContext()).selected,attn+'t/conv_write');
    await page.evaluate(() => PtoArchitectureModels.qnext.scopes.find(s => s.id === 'decode-t1').tokenStep = 1);

    const activeCode = () => page.locator('#source-code .source-active').allTextContents().then(lines=>lines.join(' '));
    for (const [role, readExpr, writeExpr] of [
      ['conv', /return layer\.conv_states/, /conv_state\.copy_/],
      ['recurrent', /return layer\.recurrent_states/, /cache\.update_recurrent_state/],
    ]) {
      await setScope('decode-t');
      await tokenNode('t',role+'_write').press('Enter');
      assert.match(await activeCode(),writeExpr);
      const origin = await temporalContext();
      await page.locator('#close-source').click();
      assert.deepEqual(await temporalContext(),origin);
      await setScope('decode-t1');
      const next = await temporalContext();
      assert.equal(next.selected,attn+'t1/'+role+'_read');
      assert.equal(next.scope,'decode-t1');
      await tokenNode('t1',role+'_read').press('Enter');
      assert.match(await activeCode(),readExpr);
      assert.match(await page.locator('#source-location').innerText(),/cache_utils\.py/);
      assert.match(await page.locator('#details').innerText(),new RegExp('layers\\[2\\]\\.'+role+'_states'));
      await page.locator('#close-source').click();
      assert.deepEqual(await temporalContext(),next);
    }
    await setScope('decode-t');
    assert.equal((await temporalContext()).selected,attn+'t/recurrent_write');
    await tokenNode('t','recurrent_read').press('Enter');
    await setScope('decode-t1');
    assert.equal((await temporalContext()).selected,attn+'t1/recurrent_read');
    assert.equal(await page.locator('#inspector').isVisible(),true);
    assert.match(await activeCode(),/return layer\.recurrent_states/);
    await page.locator('#close-source').click();
    await setScope('kv');
    assert.equal(await page.locator('#layer').inputValue(),'3');
    assert.equal(await temporalCarry.count(),0);
    const kv = graphNode(page,'qnext/layer/3/attn/cache');
    assert.equal(await kv.locator('[data-tensor-variant="kv-cache"]').count(),1);
    await verifyProjection(page);
    await kv.press('Enter');
    assert.match(await activeCode(),/self\.keys = torch\.cat/);
    assert.match(await activeCode(),/self\.values = torch\.cat/);
    await page.locator('#close-source').click();
    await page.locator('#theme').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await snapshot(page,'qnext-light-l3-kv');

    await page.goto(url('../outputs/workflow-editor.html') + '#workflow');
    for (const route of ['绑定资产','扩展模板变体','新建 Pattern']) {
      assert.equal(await page.locator('.node b').filter({hasText:route}).count(),1);
    }
    await page.goto(url('patterns/critical-path-swimlane/index.html'));
    await page.waitForFunction(() => window.swimlane?.getState());
    const initialRange = await page.evaluate(() => swimlane.getState().range);
    await page.locator('[data-zoom="in"]').click();
    assert.notDeepEqual(await page.evaluate(() => swimlane.getState().range),initialRange);
    await page.locator('[data-fit]').click();
    assert.deepEqual(await page.evaluate(() => swimlane.getState().range),initialRange);
    const firstEvent=page.locator('[data-event]').first();
    await firstEvent.press('Enter');
    await page.locator('.evidence-panel').waitFor();
    await page.locator('.panel-close').click();
    assert.deepEqual(await page.evaluate(() => swimlane.getState().range),initialRange);
    const negative = path.join(repo,'patterns/pangu-moe-dispatch/pattern.html');
    await page.goto(pathToFileURL(negative).href);
    await page.locator('#result').waitFor();
    assert((await page.locator('#result').innerText()).trim(), 'negative example must render');
    assert.equal(await page.locator('#layer').count(),0);
    assert.equal(await page.evaluate(() => Boolean(window.ModelArchitecturePreview)),false);
    assert.match(await page.locator('#result').innerText(), /_forward_allgather/);
    await page.locator('#hardware').click();
    assert.match(await page.locator('#result').innerText(), /_forward_fused_moe/);
    await page.locator('#source').click();
    assert.match(await page.locator('#code').innerText(), /self.on_ascend950/);
    assert.deepEqual(errors, []);
    console.log('PASS at 1280×720: shared V4.1, PanGu, Qwen3, Gemma 2 and Qwen3-Next architecture runtime, structural projections, glyphs, layers, expansion, source, return, theme, workflow routes, trace workbench and MoE decision-tool task boundary.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {console.error(error); process.exitCode=1;});
