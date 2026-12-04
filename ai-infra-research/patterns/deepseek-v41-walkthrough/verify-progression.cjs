const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.QA_BROWSER});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href);
    await page.waitForFunction(()=>window.V41Preview);
    const steps=page.locator('#stage-labels button');
    const ids=()=>page.evaluate(()=>[...document.querySelectorAll('#canvas [data-node]')].map(el=>el.dataset.node).sort());
    const first=await ids();
    const chain=['input','attention/pre','attention/norm','attn','attention/post','middle','ffn/pre','ffn/norm','moe','ffn/post','output'];
    const boxes=await page.evaluate(keys=>keys.map(key=>{
      const rect=document.querySelector('[data-node-id="v41/layer/24/'+key+'"] > rect').getBoundingClientRect();
      return {x:rect.x+rect.width/2,top:rect.top,bottom:rect.bottom};
    }),chain);
    boxes.forEach((b,i)=>{
      assert(Math.abs(b.x-boxes[0].x)<1);
      if(i) assert(b.top>boxes[i-1].bottom);
    });
    const residuals=await page.evaluate(()=> {
      const g=V41Preview.getGraph(), nodes=new Map(g.nodes.map(n=>[n.id,n]));
      return g.edges.filter(e=>e.semanticEdgeType==='residual').map(e=>{
        const a=nodes.get(e.source), b=nodes.get(e.target);
        return [a.id,b.id,e.sourcePoint.x===a.x-a.width/2,e.targetPoint.x===b.x-b.width/2,
          e.waypoints[0].x<Math.min(e.sourcePoint.x,e.targetPoint.x),e.waypoints[0].x===e.waypoints[1].x];
      });
    });
    assert.deepEqual(residuals,[
      ['v41/layer/24/input','v41/layer/24/attention/post',true,true,true,true],
      ['v41/layer/24/middle','v41/layer/24/ffn/post',true,true,true,true],
    ]);
    assert.equal(await page.locator('.pto-dv4-mhc-bundle-line[data-report-residual="true"]').count(),8);
    assert.equal(await page.locator('[data-residual-variant="hc-merge"]').count(),2);
    for(const name of ['input','middle','output']) {
      const value=page.locator('[data-node-id="v41/layer/24/'+name+'"]');
      const tensor=value.locator('[data-inference-value="tensor"]');
      assert.equal(await tensor.locator('text').count(),1);
      assert.match(await tensor.textContent(),/4,5120/);
      assert.equal(await tensor.locator('.data-tile').first().evaluate(cell=>getComputedStyle(cell).fill),'rgb(139, 215, 252)');
    }
    let previous=first;
    const counts=[first.length];
    for(let i=1;i<7;i++) {
      await page.evaluate(()=>{window.kept=new Map([...document.querySelectorAll('#canvas [data-node]')].map(el=>[el.dataset.node,el]));});
      await steps.nth(i).click();
      const next=await ids();
      assert(next.length>previous.length,'stage '+(i+1)+' must introduce model objects');
      assert(previous.every(id=>next.includes(id)),'previous object missing from stage '+(i+1));
      assert(await page.evaluate(()=>[...kept].every(([id,el])=>el===document.querySelector('[data-node="'+CSS.escape(id)+'"]'))));
      assert(await page.evaluate(()=>document.querySelector('#canvas').getAnimations({subtree:true}).length>0));
      assert.deepEqual(await page.evaluate(()=>V41Preview.getGraph().metadata.routingFailures),[]);
      if(i===6) {
        const labelErrors=await page.locator('#canvas [data-node-id]').evaluateAll(nodes=>{
          const errors=[];
          for(const node of nodes) {
            const label=node.querySelector(':scope > .pto-model-graphviz-node-label, .v41-formal-glyph [data-kind="op"] > text, [data-inference-value] text');
            if(!label || !label.getClientRects().length) continue;
            const badge=node.querySelector('[data-op-surface="badge"]');
            const surface=node.querySelector('[data-op-surface="capsule"], .ai-role-outline, .cache-body') || node.querySelector(':scope > rect');
            const text=label.getBoundingClientRect(), bounds=surface.getBoundingClientRect();
            const left=badge ? badge.getBoundingClientRect().right : bounds.left;
            if(getComputedStyle(label).fontSize!=='15px' || text.left<left || text.right>bounds.right || /\p{Script=Han}/u.test(label.textContent)) {
              errors.push([node.dataset.nodeId,label.textContent,getComputedStyle(label).fontSize]);
            }
          }
          return errors;
        });
        assert.deepEqual(labelErrors,[]);
        assert.equal(await page.locator('#viewport').evaluate(el=>getComputedStyle(el).clipPath),'none');
      }
      if(i===1) {
        for(const sub of ['attention','ffn']) {
          const prefix='v41/layer/24/'+sub+'/';
          const geometry=await page.evaluate(prefix=>{
            const nodes=V41Preview.getGraph().nodes;
            return ['mixes','pre','norm'].map(key=>{
              const n=nodes.find(n=>n.id===prefix+key);
              const el=document.querySelector('[data-node-id="'+n.id+'"]');
              return {x:n.x,y:n.y,label:n.label,fill:getComputedStyle(el.querySelector('[data-op-surface="capsule"]')).fill};
            });
          },prefix);
          assert.equal(geometry[0].label,'HC Mixes / Sinkhorn');
          assert(geometry.every(n=>n.x===geometry[0].x && n.fill===geometry[2].fill));
          assert(geometry[0].y<geometry[1].y && geometry[1].y<geometry[2].y);
        }
        const rails=await page.locator('.pto-dv4-mhc-bundle-line[data-report-residual="true"]').evaluateAll(lines=>
          lines.slice(0,4).map(line=>({y:line.getPointAtLength(0).y,color:getComputedStyle(line).stroke})));
        assert(rails.every(line=>line.color==='rgb(86, 86, 86)'));
        assert(Math.abs(Math.abs(rails[3].y-rails[0].y)-8.4)<.01);
        const mixTargets=await page.evaluate(()=>V41Preview.getGraph().edges.filter(e=>e.mixOutput)
          .map(e=>[e.source,e.mixOutput,e.target].join(' ')).sort());
        assert.deepEqual(mixTargets,[
          'v41/layer/24/attention/mixes post / comb v41/layer/24/attention/post',
          'v41/layer/24/attention/mixes pre_mix v41/layer/24/ffn/pre',
          'v41/layer/24/ffn/mixes post / comb v41/layer/24/ffn/post',
          'v41/layer/24/ffn/mixes pre_mix v41/layer/25/attention/pre',
        ]);
        assert.equal(await page.locator('.guide-mix-output').count(),4);
        assert.equal(await page.locator('.guide-mix-caption').count(),4);
        await page.locator('[data-node-id="v41/layer/24/ffn/mixes"]').click();
        assert.match(await page.locator('#details').innerText(),/Sinkhorn.*comb.*L25 Attention/);
        await page.getByRole('button',{name:'关闭源码'}).click();
      }
      previous=next;counts.push(next.length);
    }
    await steps.nth(4).click();
    const bank=page.locator('.atlas-moe'), picker=page.locator('summary[data-key=experts]');
    assert.equal(await bank.locator('.module-frame').count(),8);
    assert.equal(await bank.locator('.is-route').count(),6);
    assert.equal(await bank.locator('path[data-atlas-edge^="moe-dispatch-"]').count(),6);
    assert.equal(await bank.locator('path[data-atlas-edge^="moe-return-"]').count(),6);
    const all=new Set();
    for(let i=0;i<6;i++) {
      await picker.click();await page.locator('button[data-key=experts]').nth(i).click();
      const visible=await bank.locator('[data-expert-id]').evaluateAll(els=>els.map(el=>+el.dataset.expertId));
      assert.equal(visible.length,64);visible.forEach(id=>all.add(id));
    }
    assert.equal(all.size,384);
    await bank.locator('[data-expert-id="383"]').click();
    assert.match(await page.locator('#inspector-title').innerText(),/E383/);
    await page.getByRole('button',{name:'关闭源码'}).click();
    await steps.first().click();
    await page.waitForFunction(()=>document.querySelector('#canvas').getAnimations({subtree:true}).length===0);
    assert.deepEqual(await ids(),first);
    await page.emulateMedia({reducedMotion:'reduce'});
    await steps.nth(3).click();
    assert.equal(await page.evaluate(()=>document.querySelector('#canvas').getAnimations({subtree:true}).length),0);
    for(const suffix of ['cache','index/cache']){
      const reference=page.locator('[data-node-id="view/reference/v41/layer/20/attn/'+suffix+'"] [data-inference-value="kv-cache"]');
      assert.equal(await reference.locator('.cache-body').evaluate(el=>getComputedStyle(el).fill),'rgb(148, 174, 204)');
      assert.equal(await reference.locator('.cache-dot').evaluateAll(dots=>new Set(dots.map(dot=>dot.getAttribute('cy'))).size),1);
    }
    await page.locator('.kv-context summary').click();
    await page.getByRole('button',{name:'主 KV ↗'}).click();
    await page.locator('#details button').filter({hasText:'来自 L20'}).click();
    assert.match(await page.locator('#inspector-title').innerText(),/L20/);
    await steps.first().click();
    await page.locator('.deepseek-guide-options').getByRole('button',{name:'整网',exact:true}).click();
    const slots=page.locator('[data-layer-slot]');
    assert.equal(await slots.count(),40);
    const sources=()=>page.locator('[data-dependency]').evaluateAll(rows=>rows.map(row=>
      [row.dataset.dependency,Number(row.dataset.producer),Number(row.dataset.consumer)]));
    assert.deepEqual(await sources(),[['Main KV',20,24],['Top-K',24,24],['Main KV',20,25],['Top-K',24,25]]);
    await slots.nth(25).focus();await page.keyboard.press('Enter');
    assert.deepEqual(await sources(),[['Main KV',20,25],['Top-K',24,25]]);
    await page.getByRole('button',{name:/KV 共享 · L20/}).click();
    assert.equal(await page.locator('.deepseek-step-number').textContent(),'04');
    await steps.last().click();
    const result=page.locator('[data-node-id="v41/dspark/result"]');
    assert.equal(await result.locator('[data-draft-position]').count(),5);
    const target=await result.locator('[data-draft-verify]').boundingBox();
    assert(target.y>0 && target.y+target.height<720);
    assert.deepEqual(errors,[]);
    console.log('PASS · vertical ports, cumulative object counts',counts,'· keyed SVG, motion, reverse, reduced motion and KV source');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
