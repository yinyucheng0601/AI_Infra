const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=pathToFileURL(path.join(__dirname,'index.html')).href;
(async()=>{
  // Compare the drawing with the local Explorer V2 layout at build review time.
  const source=require('node:fs').readFileSync(path.join(__dirname,'../atlas-950-explorer-v2/src/models/silicon.js'),'utf8');
  const functions=source.slice(source.indexOf('function coreLayout()'),source.indexOf('// Plate and bank tones'));
  const reference=require('node:vm').runInNewContext(functions+';[coreLayout(),dieLayout(1)]',
    {bilateral:[-1,1],serial:i=>String(i).padStart(2,'0')},{timeout:500});
  const {coreRows,coreAt,sites}=await import('./silicon.mjs');
  assert.equal(coreRows.length,reference[0].length);
  reference[0].forEach(([,,name,,...dims],i)=>{
    assert.equal(coreRows[i][0],name);
    dims.forEach((value,j)=>assert(Math.abs(value*100-coreRows[i][j+2])<.001,name));
  });
  assert.equal(JSON.stringify(coreAt.slice(0,2)),JSON.stringify(reference[1].find(r=>r[1]==='29').slice(4,6).map(x=>x*100)));
  const refSites=reference[1].filter(r=>r[0]==='coreSite');
  assert.equal(sites.length,refSites.length);
  sites.forEach(([name,...xyz],i)=>{
    const [,id,,,x,y,,,z]=refSites[i];
    assert.equal(name,id);
    xyz.forEach((value,j)=>assert(Math.abs([x,y,z][j]*100-value)<.001,id));
  });
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const count=async(sel,n)=>assert.equal(await p.locator(sel).count(),n,sel);
    const step=async i=>p.locator('[data-step="'+i+'"]').click({timeout:3000});
    for(const [theme,w,h] of [['light',1440,1000],['dark',1440,1000],['light',390,844],['dark',390,844]]){
      await p.setViewportSize({width:w,height:h});
      await p.goto(theme==='dark'?url.replace('index.html','index-dark.html'):url);
      assert.deepEqual(errors,[]);
      assert.equal(await p.getAttribute('body','data-theme'),theme);
      await count('.routes .view-toggles[data-liquid-glass] [aria-pressed=true]',1);
      await count('#view-dial .dial-btn .dial-cube path',3);
      await count('.training-progress.tensor-transport [data-ts-rate]',1);
      await count('button.ui-icon-button',3);
      await p.waitForFunction(()=>['.view-toggles','#theme'].every(s=>document.querySelector(s+' .liquid-b-shine')?.style.backgroundImage));
      await count('select.ui-select',2);
      for (const selector of ['#choose-lane','#choose-port']) {
        const styles=await p.locator(selector).evaluate(el=>{
          const s=getComputedStyle(el);
          return [s.appearance,s.backgroundPosition,s.backgroundImage!=='none'];
        });
        assert.equal(styles[0],'none');
        assert.match(styles[1],/10px/);
        assert(styles[2]);
      }
      for(const [s,n] of Object.entries({'[data-cabinet^="R"]':16,'[data-cabinet^="U"]':4,'[data-slot]':18,
        '[data-unit]':15,'[data-core-site]':18,'[data-step]':6,'[data-lane]':4,'[data-port]':128,'[data-psu]':18,'[data-link]':4,'[data-plate]':4,'[data-base]':8,'[data-lid]':8,
        '[data-die]':4,'[data-memory]':4,'[data-layer]':7,'[data-group]':5,'[data-loop]':0,'.tb':0,'[data-tip*=管路],[data-tip*=接头],[data-tip*=供液],[data-tip*=回液]':0}))await count(s,n);
      for(const id of ['compute','fabric']){
        await count('#'+id+' .overview-plinth',1);
        const front=p.locator('#'+id+' .overview-interior');
        assert.equal(await front.evaluate(el=>getComputedStyle(el).opacity),'1');
        assert(await front.locator('rect').first().evaluate(el=>Number(el.getAttribute('height'))>=2100));
      }
      let packageAxes;
      for(let i=0;i<=8;i++){
        if(i<3)await step(i);
        else if(i===3){await p.click('#blade-toggle');await p.waitForFunction(()=>time===11)}
        else if(i===4){
          await p.click('#blade-toggle');await p.waitForFunction(()=>time===7);
          await step(3);
        }
        else if(i===5){await p.click('#separate');await p.waitForFunction(()=>apart===1)}
        else if(i===6){
          await p.click('#separate');await p.waitForFunction(()=>apart===0);
          await step(4);
          assert(await p.locator('#die-map').isVisible());
          assert(!await p.locator('#core-map').isVisible());
        }else if(i===7){
          await step(5);
          assert(await p.locator('[data-unit="CUBE"]').isVisible());
          await count('[data-unit] .banks',15);
          assert(await p.locator('#unit-seats').isVisible());
          assert(await p.evaluate(()=>moves.every(([x,y])=>y < -90)));
          assert(!await p.locator('#package-parts').isVisible());
          if(theme==='light'){
            const colors=await p.evaluate(()=>['.iso-top','[data-shade="0"]','[data-shade="3"]'].map(s=>getComputedStyle(document.querySelector('#core-map '+s)).fill));
            assert.deepEqual(colors,['rgb(255, 255, 255)','rgb(201, 201, 204)','rgb(242, 242, 243)']);
          }
        }else{await p.click('#assemble');await p.waitForFunction(()=>folded===1)}
        if(i===8){
          assert(!await p.locator('#unit-seats').isVisible());
          assert(await p.evaluate(()=>units.every(el=>el.getAttribute('transform')==='translate(0 0)')));
        }
        // Compare both projected axes after removing translation and zoom.
        if(i>=4){
          const face=i<=5?'[data-die="AI DIE 1"]':i===6?'[data-core-site="29"]':'[data-unit="CUBE"]';
          const axes=await p.locator(face+' .engraved').first().evaluate(el=>{
            const {a,b,c,d}=el.getScreenCTM();
            return [a,b,c,d].map(v=>v/Math.hypot(a,b));
          });
          if(i===4)packageAxes=axes;
          assert(axes.every((v,j)=>Math.abs(v-packageAxes[j])<1e-5),'Projection changed at pose '+i);
        }
        const rect=await p.evaluate(()=>{
          const main=document.querySelector('main').getBoundingClientRect();
          const nodes=[...document.querySelectorAll('#annotations text,.steps button')].filter(e=>e.getBoundingClientRect().width);
          const bounds=nodes.map(el=>el.getBoundingClientRect());
          return {time:svg.dataset.time,active:document.querySelector('[aria-current=step]').dataset.step,
            overflow:bounds.filter(r=>r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight).length,
            overlap:bounds.filter((r,j)=>bounds.slice(j+1).some(b=>b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top)).length,
            height:main.height};
        });
        console.log(theme,w,i,rect);
        if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,theme+w+'-'+i+'.jpg'),quality:90});
        assert.equal(+rect.active,[0,1,2,2,3,3,4,5,5][i]);assert.equal(rect.overflow+rect.overlap,0);
      }
      await p.click('#assemble');await p.waitForFunction(()=>folded===0);
      await step(1);await p.click('#rear');
      assert(await p.locator('#rear-face').isVisible());
      assert(!await p.locator('#drawer').isVisible());
      if(process.env.SHOTS&&w===1440&&theme==='light')await p.screenshot({path:path.join(process.env.SHOTS,'back.jpg')});
      await p.click('#rear');assert(await p.locator('#drawer').isVisible());
      await step(4);
      await p.locator('[data-core-site="18"] .engraved').click();
      assert.match(await p.textContent('h1'),/AI Core 18$/);
      assert(await p.locator('#core-map').isVisible());
      const cube=await p.locator('[data-unit="CUBE"] .engraved').first().boundingBox();
      assert(cube.x>w*.2&&cube.x<w*.7,'Selected core did not follow the camera');
      await p.click('[data-view="lingqu"]');
      assert(await p.locator('#rear-face').isVisible());
      assert.equal(await p.getAttribute('[aria-current=step]','data-step'),'1');
      await count('[data-step]:visible',6);
      assert.equal(await p.evaluate(()=>duration),22);
      assert(!await p.locator('#front-face').isVisible());
      await count('[data-horizontal]',18);
      await count('[data-mate]',72);
      await count('[data-switch]',4);
      await count('[data-uplink]',128);
      await count('[data-panel="0"]',32);
      await count('[data-jack]',288);
      await count('[data-strand]',4);
      await count('[data-cable]',4);
      await p.selectOption('#choose-lane','4');
      await p.selectOption('#choose-port','32');
      assert.equal(await p.textContent('#receiver'),'→ U04 · S04 · P128');
      await step(2);
      assert(await p.locator('#horizontal').isVisible());
      assert(await p.locator('[data-join="4"].picked').isVisible());
      await step(3);
      assert(await p.locator('[data-switch="4"] [data-uplink="32"].linked').isVisible());
      assert(!await p.locator('[data-switch="1"]').isVisible());
      const handoff=await p.evaluate(()=>{
        const bounds=svg.getBoundingClientRect();
        const fill=sel=>getComputedStyle(document.querySelector(sel)).backgroundColor;
        const corners=[1,16,17,32];
        const center=node=>{
          const r=node.getBoundingClientRect();
          return [r.x+r.width/2,r.y+r.height/2];
        };
        const blade=corners.map(j=>center(portArt(4,j)));
        const samples=[12.001,12.62,12.9,13.25,14.5,13.1].map(t=>{
          anatomySeek(t);
          const {a,b,c,d}=sourcePanel.getCTM();
          return {uniform:Math.abs(a-d)+Math.abs(b)+Math.abs(c)<1e-6,
            ports:corners.map(j=>center(jack(0,j))),
            oldGrid:portArt(4,32).getBoundingClientRect().width};
        });
        anatomySeek(11.5);
        return {full:bounds.top===0&&bounds.bottom===innerHeight&&bounds.width===innerWidth,
          clear:['header','.routes'].every(s=>fill(s)==='rgba(0, 0, 0, 0)'),blade,samples};
      });
      assert(handoff.full&&handoff.clear);
      assert(handoff.samples.every(s=>s.uniform&&!s.oldGrid),'Warped or duplicated port grid');
      assert(handoff.blade.flat().every((x,j)=>Math.abs(x-handoff.samples[0].ports.flat()[j])<.1),'Port grid jumped');
      await p.locator('[data-switch="4"] [data-uplink="32"]').click({timeout:3000});
      assert(await p.locator('[data-panel="2"][data-jack="128"].linked').isVisible());
      await count('[data-strand]:visible',1);
      await count('[data-owner]:visible',2);
      if(theme==='light'){
        // Pan through the header, hit the socket there and verify that picking
        // does not move the drawing on a narrow viewport.
        const jack16=p.locator('[data-panel="0"][data-jack="16"]');
        const pos=await jack16.boundingBox();
        await p.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);
        await p.mouse.wheel(0,-693.147);
        await p.waitForFunction(()=>camera.zoom>3.99,null,{timeout:3000});
        const x=w*(w<520?.39:.73);
        const enlarged=await jack16.boundingBox();
        await p.mouse.move(enlarged.x+enlarged.width/2,enlarged.y+enlarged.height/2);
        await p.mouse.down();await p.mouse.move(x,31,{steps:6});await p.mouse.up();
        await p.mouse.click(x,31);
        assert.equal(await p.inputValue('#choose-port'),'16');
        const now=await jack16.boundingBox();
        assert(Math.abs(now.y+now.height/2-31)<2,JSON.stringify({pos,enlarged,now}));
        await p.mouse.dblclick(10,h/2);
        assert.equal(await p.evaluate(()=>camera.zoom),1);
        await p.selectOption('#choose-port','32');
      }
      await p.click('#group-ports');
      await count('[data-strand]:visible',4);
      await p.click('#group-ports');
      await count('[data-strand]:visible',1);
      // Verify the strand lands on the same two cabinets throughout the pullback.
      for(const t of [19.5,20.4,21.35,19.5]){
        const ok=await p.evaluate(t=>{
          anatomySeek(t);
          const path=trace.el.querySelector('.fiber'),bounds=path.getBoundingClientRect();
          const stage=svg.getBoundingClientRect();
          return bounds.top>=stage.top&&bounds.bottom<=stage.bottom&&owners.every(({cab},i)=>{
            const p=path.getPointAtLength(i*path.getTotalLength()).matrixTransform(path.getScreenCTM());
            const q=new DOMPoint(...project([0,0,2250])).matrixTransform(cab.getScreenCTM());
            return Math.hypot(p.x-q.x,p.y-q.y)<.5;
          });
        },t);
        assert(ok,'Detached or clipped fiber at '+t);
      }
      await step(4);
      await p.locator('[data-panel="0"][data-jack="1"]').click({timeout:3000});
      assert.equal(await p.textContent('#receiver'),'→ U04 · S01 · P121');
      await p.locator('#timeline').press('End');
      assert(await p.locator('[data-cable="4"].picked').isVisible());
      assert.match(await p.textContent('#bundle-label'),/L1.04 · 32 路/);
      await p.locator('[data-badge="2"]').click({timeout:3000});
      assert.equal(await p.inputValue('#choose-lane'),'2');
      assert.equal(await p.textContent('#receiver'),'→ U02 · S01 · P121');
      await p.click('#reset');
      assert.equal(await p.getAttribute('[data-view="lingqu"]','aria-pressed'),'true');
      await step(1);
      await p.click('[data-view="compute"]');
      await count('[data-step]:visible',6);
      assert.equal(await p.evaluate(()=>duration),23);
      assert(await p.locator('#front-face').isVisible());
      await step(2);
      assert(await p.locator('[data-plate]').first().isVisible());
      assert(!await p.locator('#interconnect').isVisible());
      assert(!await p.locator('#route-tools').isVisible());
      await p.click('#reset');assert.equal(await p.inputValue('#timeline'),'0');
      await p.click('#play');await p.waitForFunction(()=>time>.1);await p.click('#play');
      assert.equal(await p.getAttribute('#play','aria-pressed'),'false');
      await p.locator('#timeline').press('End');assert.equal(await p.evaluate(()=>time),23);
    }
    await p.setViewportSize({width:1440,height:1000});
    if(process.env.SHOTS){
      await p.goto(url);
      for(const t of [17.85,20.5]){
        await p.evaluate(t=>anatomySeek(t),t);
        await p.screenshot({path:path.join(process.env.SHOTS,'time'+t+'.jpg')});
      }
      for(const t of [15,18.5,23]){
        await p.evaluate(t=>{
          anatomySeek(t);
          const {x,y,width:w,height:h}=svg.viewBox.baseVal;
          svg.setAttribute('viewBox',[x+w*.375,y+h*.375,w/4,h/4].join(' '));
        },t);
        await p.screenshot({clip:{x:310,y:180,width:830,height:626},path:path.join(process.env.SHOTS,'detail'+t+'.jpg')});
      }
    }
    for(const [part,i] of [['cluster',0],['compute-cabinet',1],['compute-drawer',2],['950dt-package',3],['ai-die',4],['ai-core',5],['lingqu',1],['orthogonal',2],['l1',3],['optical',4],['fabric',5]]){
      await p.goto(url+'?part='+part);
      assert.equal(await p.getAttribute('[aria-current=step]','data-step'),i+'');
    }
    await p.goto(url+'?part=ai-die&view=top&theme=dark');
    assert.equal(await p.getAttribute('body','data-theme'),'dark');
    await p.click('#theme');
    assert.equal(await p.getAttribute('html','data-theme'),'light');
    await p.click('[data-core-site="24"]');
    for(const mode of ['iso','top']){
      await p.click('#dial-btn');
      assert.equal(await p.getAttribute('#view-dial','data-projection'),mode);
      assert.equal(await p.innerText('.dial-caption'),mode==='top'?'Top':'2.5D');
      assert.match(await p.textContent('h1'),/Core 24/);
      await count('[data-unit]:visible',15);
    }
    assert(await p.evaluate(()=>units.every(el=>el.getAttribute('transform')==='translate(0 0)')));
    await count('#unit-seats:visible',0);
    await p.click('#assemble');await p.waitForFunction(()=>folded===0);
    await count('#core-substrate:visible',0);
    await step(1);
    assert.equal(await p.innerText('.dial-caption'),'Front');
    await count('#front-face [data-slot]:visible',18);
    await count('#front-face [data-psu]:visible',18);
    await count('#drawer:visible',0);
    await p.click('#rear');
    assert.equal(await p.innerText('.dial-caption'),'Back');
    await count('#rear-face [data-port]:visible',128);
    await step(2);
    assert.equal(await p.innerText('.dial-caption'),'Top');
    await p.click('#blade-toggle');await p.waitForFunction(()=>time===11);
    await count('.plan-caption:visible',5);
    await step(3);
    await p.click('#separate');
    await p.waitForFunction(()=>apart===1);
    await count('.plan-caption:visible',7);
    await p.click('[data-view=lingqu]');
    await step(4);
    await p.selectOption('#choose-lane','4');
    await p.selectOption('#choose-port','32');
    for(const mode of ['iso','top','iso','top']){
      await p.click('#dial-btn');
      assert.equal(await p.getAttribute('#view-dial','data-projection'),mode);
      assert.equal(await p.innerText('.dial-caption'),mode==='top'?'Top':'2.5D');
      assert.equal(await p.textContent('#receiver'),'→ U04 · S04 · P128');
      assert.equal(await p.getAttribute('[aria-current=step]','data-step'),'4');
      assert(await p.evaluate(()=>{
        const path=trace.el.querySelector('.fiber');
        return [jack(0,32),jack(2,128)].every((node,i)=>{
          const q=path.getPointAtLength(i*path.getTotalLength()).matrixTransform(path.getScreenCTM());
          const r=node.getBoundingClientRect();
          return q.x>=r.left-1&&q.x<=r.right+1&&q.y>=r.top-1&&q.y<=r.bottom+1;
        });
      }));
    }
    assert.deepEqual(errors,[]);
    console.log('Anatomy smoke passed');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
