const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const base=process.env.RANK_PATTERN_URL||'http://127.0.0.1:8916/ai-infra-research/patterns/npu-memory-atlas/variants/';
const url=base+'rank-material-3d.html';
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1680,height:1050}});
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('favicon.ico'))errors.push(m.text().slice(0,300))});
 const capture=()=>[rankRatio,worldSize,atlasConfig,ranks.map(r=>{
  const group=document.querySelector('#world > [data-rank="'+r.id+'"]');
  return [r.id,r.tp,r.pp,r.dp,[...group.querySelectorAll('polygon')].map(n=>n.getAttribute('points'))];
 })];
 const links=()=>{
  const paths=[...document.querySelectorAll('#world [data-relation][data-from]')];
  return paths.length>0&&paths.every(node=>{
   const {from,to,relation}=node.dataset;
   return node.getAttribute('d')===relationPath(...relationAnchor(+from,relation),...relationAnchor(+to,relation));
  });
 };
 try{
  await p.goto(base+'index_comm.html');
  assert.equal(await p.evaluate(()=>worldSize),128);
  await p.evaluate(()=>{
   RankWorkbench.applyConfig({tp:2,pp:2,dp:4,ep:4,layers:12});
   playing=false;simTime=0;selectedRank=relationRank=5;render();
  });
  const official=await p.evaluate(capture);
  const positions=await p.evaluate(()=>ranks.map(r=>rankPosition(r)));
  // Simulate a cold Three.js download and inspect the scene before it resolves.
  let resume;
  const gate=new Promise(resolve=>{resume=resolve});
  await p.route('**/three.module.js*',async route=>{await gate;await route.continue()},{times:1});
  const pending=p.waitForRequest('**/three.module.js*');
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await pending;
  const f=p.frames().at(-1);
  try{
   assert(await p.locator('iframe').isHidden());
   assert.deepEqual(await f.evaluate(()=>[worldSize,selectedRank,relationRank,playing,simTime]),[16,5,5,false,0]);
   assert.equal(await f.locator('#world > [data-rank]').count(),16);
  }finally{resume()}
  await p.locator('iframe').waitFor({state:'visible'});
  await f.waitForSelector('#scene.lit');
  assert.deepEqual(await f.evaluate(()=>[worldSize,selectedRank,relationRank,playing,simTime]),[16,5,5,false,0]);
  console.log('PASS first visible scene is 16 ranks with Rank 05 selected');
  await f.evaluate(()=>{simTime=0;render()});
  const geometry=await f.evaluate(capture);
  assert.deepEqual(geometry,official);
  assert.deepEqual(geometry[0],[3,3,4]);
  assert.equal(geometry[1],16);
  assert(await f.evaluate(links));
  const checkGrid=async()=>{
   assert.deepEqual(await f.evaluate(()=>ranks.map(r=>rankPosition(r))),positions);
   return f.evaluate(()=>ranks.map(r=>{
    const node=document.querySelector('#world > [data-rank="'+r.id+'"]');
    const m=node.getScreenCTM();
    return [m.a,m.d,m.e,m.f];
   }));
  };
  const grid=await checkGrid();
  console.log('PASS native geometry and coordinates for all 16 ranks');
  // Read the actual WebGL output at native HBM coordinates immediately after
  // drawing. Avoid the SVG text and relationship marks above the canvas.
  const lighting=()=>f.evaluate(()=>{
   render();
   const canvas=document.getElementById('rank-material');
   const copy=document.createElement('canvas');
   copy.width=canvas.width;copy.height=canvas.height;
   const ctx=copy.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='#0a0b0c';ctx.fillRect(0,0,copy.width,copy.height);ctx.drawImage(canvas,0,0);
   function sample(id,x,y,z,dy=0){
    const node=document.querySelector('#world > [data-rank="'+id+'"]');
    const pt=new DOMPoint(...P(x,y,HBM*6.7*z)).matrixTransform(node.getScreenCTM());
    const u=Math.round(pt.x*canvas.width/canvas.clientWidth),v=Math.round((pt.y+dy)*canvas.height/canvas.clientHeight);
    const pixels=ctx.getImageData(u-1,v-1,3,3).data;
    return [0,1,2].map(i=>{
     let total=0;for(let j=i;j<pixels.length;j+=4)total+=pixels[j];return Math.round(total/9);
    });
   }
   return Object.fromEntries(ranks.map(({id})=>[id,{
    glow:sample(id,245,80,0,2),halo:sample(id,245,80,0,10),top:sample(id,122.5,77.5,.86),
    lid:[-.6,-.3,0,.3,.6].map(t=>sample(id,122.5*(1+t),77.5*(1-t),.86)),
    right:sample(id,239,78,.5),left:sample(id,120,149,.5),
    capLeft:sample(id,120,149,.745),capRight:sample(id,239,78,.745),
    weights:sample(id,120,149,.059),violet:sample(id,35,155,0,2),
    cyan:sample(id,245,155,0,2),lime:sample(id,245,20,0,2)
   }]));
  });

  const first=await lighting();
  // Sample the visible cap and both walls away from seams and SVG text.
  const luma=([r,g,b])=>.2126*r+.7152*g+.0722*b;
  const checkFaces=({top,left,right,lid},label)=>{
   const levels=[left,top,right].map(rgb=>Math.round(luma(rgb)));
   const roof=lid.map(luma);
   console.log('Matte',label,'left / top / right',levels,'lid',roof.map(Math.round));
   // Keep three distinct tones without allowing the old specular strip.
   assert(levels[0]-levels[1]>12&&levels[1]-levels[2]>12,label+' '+levels);
   assert(levels[0]-levels[2]<90,label+' excessive contrast');
   assert(Math.max(...roof)<150&&Math.max(...roof)-Math.min(...roof)<20,label+' bright lid');
  };
  checkFaces(first[6],'R06');
  // On the selected rank compare three faces of the same neutral material.
  const selected=first[5];
  checkFaces({...selected,left:selected.capLeft,right:selected.capRight},'selected R05');
  console.log('Illumination',selected.halo,first[3].right,first[4].left);
  const frames=await f.evaluate(()=>Array.from(document.querySelectorAll('#world > [data-rank]'),node=>{
   const path=node.querySelector('.rank-outline,.rank-neutral-edges');
   const style=getComputedStyle(path);
   return style.stroke==='rgb(194, 197, 202)'&&style.vectorEffect==='non-scaling-stroke'&&+style.strokeOpacity>=.4&&+style.strokeOpacity<=.9;
  }));
  assert(frames.length===16&&frames.every(Boolean),'capacity frames');
  const axes=await f.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-parallel-group]')].map(tag=>{
   const dim=tag.dataset.parallelGroup;
   const line=getComputedStyle(document.querySelector('[data-relation="'+dim+'"]'));
   const rect=getComputedStyle(tag.querySelector('rect')),text=getComputedStyle(tag.querySelector('text'));
   const leader=getComputedStyle(document.querySelector('[data-relation-leader="'+dim+'"]'));
   return [dim,[rect.fill,rect.stroke,text.fill,line.stroke,leader.stroke,line.strokeWidth,line.vectorEffect]];
  })));
  for(const [dim,color] of Object.entries({dp:'rgb(141, 137, 238)',tp:'rgb(177, 239, 107)',pp:'rgb(209, 133, 230)'})){
   assert.deepEqual(axes[dim],[color,'none','rgb(0, 0, 0)',color,color,'2.6px','non-scaling-stroke']);
  }
  const litAxis=axis=>f.waitForFunction(active=>[...document.querySelectorAll('[data-axis-ink]')].every(el=>{
   const style=getComputedStyle(el);
   return +style.opacity===(el.dataset.axisInk===active?1:.5)
    &&(el.localName!=='path'||(style.strokeLinecap==='round'&&style.strokeDasharray==='0px, 6px'));
  }),axis);
  await litAxis(null);
  for(const dim of ['dp','tp','pp']){
   const path=f.locator('[data-relation="'+dim+'"]').first();
   const point=await path.evaluate(line=>{
    const pt=line.getPointAtLength(line.getTotalLength()*.5).matrixTransform(line.getScreenCTM());
    return [pt.x,pt.y];
   });
   await p.mouse.move(...point);
   await litAxis(dim);
   const tag=await f.locator('[data-parallel-group="'+dim+'"]').boundingBox();
   await p.mouse.move(tag.x+tag.width/2,tag.y+tag.height/2);
   await litAxis(dim);
   await p.mouse.move(10,10);
   await litAxis(null);
  }
  console.log('PASS dotted axes, line and tag hover, opacity reset');
  const checkTags=async expected=>{
   const tags=await f.evaluate(()=>{
    const inverse=document.getElementById('world').getScreenCTM().inverse();
    return Object.fromEntries([...document.querySelectorAll('[data-parallel-group]')].map(tag=>{
     const dim=tag.dataset.parallelGroup;
     const rect=tag.querySelector('rect'),box=rect.getBBox();
     const m=inverse.multiply(rect.getScreenCTM());
     const corners=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{
      const pt=new DOMPoint(box.x+u*box.width,box.y+v*box.height).matrixTransform(m);
      return [pt.x,pt.y];
     });
     const clear=ranks.every(r=>!silhouettesOverlap(corners,rankSilhouette(r)));
     const aligned=dim!=='pp'||(Math.abs(m.a)<1e-5&&m.b<0&&Math.abs(m.d/m.c+1/Math.sqrt(3))<1e-5);
     return [dim,[tag.querySelector('text').textContent,clear,aligned]];
    }));
   });
   for(const [dim,label] of Object.entries(expected))assert.deepEqual(tags[dim],[label,true,true]);
  };
  await checkTags({tp:'Y · TP 3',dp:'X · DP 2',pp:'Z · PP 6'});
  const palette=await f.evaluate(()=>cats.map(c=>c.color.match(/[0-9a-f]{2}/gi).map(v=>parseInt(v,16))));
  for(const [actual,target] of [[selected.weights,palette[0]],[selected.left,palette[2]]]){
   assert(actual.every((v,i)=>Math.abs(v-target[i])<25),'HBM '+actual+' vs '+target);
  }
  const {violet,cyan,lime}=selected;
  assert(violet[2]>violet[0]&&violet[0]>violet[1]+15,'violet');
  assert(cyan[1]>cyan[0]+45&&cyan[2]>cyan[0]+45,'cyan');
  assert(lime[1]>lime[2]+45&&lime[0]>lime[2]+45,'lime');
  const brightBases=frame=>Object.keys(frame).filter(k=>frame[k].glow[1]>60);
  assert.deepEqual(brightBases(first),['5']);
  // One side of Rank 03 faces Rank 05. Rank 01 is further along the same axis.
  const purple=rgb=>rgb[2]-rgb[1];
  assert(purple(first[3].right)>purple(first[3].left)+35);
  assert(purple(first[3].right)>purple(first[1].right)+35);
  assert(first[4].left[1]>first[4].right[1]+20);
  const xy=async id=>f.evaluate(id=>{
   const g=document.querySelector('#world > [data-rank="'+id+'"]');
   const [a,b]=P(150,155,HBM*6.7*.45);
   const {x,y}=new DOMPoint(a,b).matrixTransform(g.getScreenCTM());
   return [x,y,document.elementFromPoint(x,y)?.closest('[data-rank]')?.dataset.rank];
  },id);
  const [x,y,id]=await xy(11);assert.equal(id,'11');
  await p.mouse.click(x,y);
  await f.waitForFunction(()=>relationRank===11);
  await checkTags({tp:'Y · TP 6',dp:'X · DP 4',pp:'Z · PP 4'});
  assert.deepEqual(await checkGrid(),grid);
  assert(await f.evaluate(links));
  await p.waitForTimeout(330);
  assert.deepEqual(await checkGrid(),grid);
  const finish=await xy(11);
  assert.deepEqual(finish,[x,y,'11']);
  assert(await f.evaluate(links));
  const second=await lighting();
  assert.deepEqual(brightBases(second),['11']);
  assert(purple(second[9].right)>purple(second[3].right)+35);
  assert(purple(second[3].right)<20);
  await p.keyboard.press('Escape');
  await f.waitForFunction(()=>relationRank===null);
  assert.deepEqual(await checkGrid(),grid);
  const off=await lighting();
  checkFaces(off[6],'R06 without emitter');
  assert.deepEqual(brightBases(off),[]);
  const levels=[0,6,14,15].map(i=>luma(off[i].top));
  console.log('Far to near lid luminance',levels);
  assert(levels.every((v,i)=>!i||v>levels[i-1]));
  assert(levels[0]/levels[3]>.42&&levels[0]/levels[3]<.55);
  assert(luma(off[1].top)>luma(off[2].top),'spatial depth, not numeric order');
  assert(selected.halo[1]>off[5].halo[1]+35,'extended glow');
  const depth=()=>f.evaluate(()=>Array.from(document.querySelectorAll('#world > [data-rank]'),n=>n.style.getPropertyValue('--rank-tone')));
  const tones=await depth();
  await f.evaluate(()=>{changeZoom(1.5);pan[0]+=50;pan[1]-=35;transform()});
  assert.deepEqual(await depth(),tones);
  await f.evaluate(()=>{pan[0]-=50;pan[1]+=35;changeZoom(1/1.5)});
  assert.deepEqual(await checkGrid(),grid);
  for(const {left,right} of Object.values(off)){
   for(const rgb of [left,right])assert(Math.max(...rgb)-Math.min(...rgb)<12);
  }
  console.log('PASS single emitter, facing and distance, transfer R05 to R11 and Escape');
  await f.evaluate(()=>pickRelationRank(11));
  assert.deepEqual(await checkGrid(),grid);
  await f.click('#play');await p.waitForTimeout(330);await f.click('#play');
  assert(await f.evaluate(()=>simTime>0&&!playing));
  await f.click('#single');assert(await f.locator('#rank-material').isHidden());
  await f.click('#all');await f.waitForSelector('#scene.lit');
  await f.click('#cycle-view');assert(await f.locator('#rank-material').isHidden());
  await f.click('#cycle-view');await f.waitForSelector('#scene.lit');
  console.log('PASS pointer, PP/TP/DP anchors, playback, single rank and 2D round trip');
  for(const [view,slot] of [['Top',1],['Front',2],['Side',3],['2.5D',0]]){
   await f.locator('.dial-port').nth(slot).click();
   assert.equal(await f.evaluate(()=>viewMode),view);
   assert.equal(await f.locator('#rank-material').isVisible(),view==='2.5D');
   if(view==='Top')continue;
   await f.evaluate(()=>changeZoom(4/zoom));
   const rank=f.locator('#world > [data-rank="11"]');
   const rect=await rank.boundingBox();
   const move=async(x,y,dx,dy)=>{
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:4});await p.mouse.up();
   };
   await move(825,433,37,-28);
   const r=await rank.boundingBox();
   assert(Math.abs(r.x-rect.x-37)<1&&Math.abs(r.y-rect.y+28)<1);
   for(const [tx,ty] of [[428,20],[1667,530],[790,1036],[12,495],[842,508]]){
    await f.evaluate(([tx,ty])=>{
     const g=document.querySelector('#world > [data-rank="11"]');
     // The perimeter is display:none in the dark theme. Probe a painted HBM face.
     const v=[...g.querySelectorAll('polygon:not(.rank-outer-border):not(.rank-neutral-perimeter)')]
      .filter(n=>!n.closest('.rank-back-faces')).map(n=>n.getBoundingClientRect())
      .sort((a,b)=>b.width*b.height-a.width*a.height)[0];
     const s=document.getElementById('scene').getScreenCTM().a;
     pan=[pan[0]+(tx-v.x-v.width/2)/s,pan[1]+(ty-v.y-v.height/2)/s];
     transform();
    },[tx,ty]);
    assert(await f.evaluate(([x,y])=>document.elementsFromPoint(x,y).some(n=>n.closest('[data-rank="11"]')),[tx,ty]),view+' edge '+tx+','+ty);
   }
   await f.evaluate(()=>fitCanvas());
   assert.equal(await f.evaluate(()=>zoom),1);
   console.log('PASS',view,'400% pan, four edges and reset');
  }
  await f.click('[data-mode="shard"]');assert(await f.locator('#rank-material').isHidden());
  await f.click('[data-mode="explode"]');await f.waitForSelector('#scene.lit');
  const waitRanks=n=>f.waitForFunction(count=>
   document.querySelectorAll('#world > [data-rank]').length===count,n);
  const tp=f.locator('#cfg-tp');
  await f.click('#rank-settings-toggle');
  assert.equal(await tp.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(57, 58, 60)');
  await tp.fill('4');
  await waitRanks(32);
  assert(await tp.evaluate(el=>el===document.activeElement));
  assert.equal(await f.getAttribute('#world > [data-rank="0"]','mask'),'url(#rank-cover-0)');
  assert.equal(await f.evaluate(()=>{
   const g=document.querySelector('#world > [data-rank="30"]');
   const point=new DOMPoint(...P(122.5,77.5,HBM*6.7*.75)).matrixTransform(g.getScreenCTM());
   return document.elementFromPoint(point.x,point.y)?.closest('[data-rank]')?.dataset.rank;
  }),'30','nearest rank owns the overlap');
  await tp.fill('3');
  await f.waitForSelector('#cfg-tp[aria-invalid=true]');
  await waitRanks(32);
  await f.click('#config-cancel');
  await waitRanks(16);
  assert.equal(await tp.inputValue(),'2');
  await f.fill('#cfg-pp','4');
  await waitRanks(32);
  assert(!/--/.test(await f.getAttribute('#world','transform')));
  await f.click('#config-cancel');
  await waitRanks(16);
  await tp.fill('1');
  await f.waitForSelector('#config-allow-oom');
  await waitRanks(16);
  await f.click('#config-cancel');
  await f.click('#apply-config');
  assert(await f.locator('#rank-settings-panel').isHidden());
  console.log('PASS live TP/PP, focus, validation, capacity and undo');
  await f.evaluate(()=>{RankWorkbench.applyConfig({tp:8});selectedRank=relationRank=43;render()});
  await checkTags({tp:'Y · TP 6',dp:'X · DP 12',pp:'Z · PP 12'});
  await f.evaluate(()=>pickRelationRank(40));
  await checkTags({tp:'Y · TP 6',dp:'X · DP 9',pp:'Z · PP 9'});
  console.log('PASS group numbering, outer clearance and Z projection');
  assert.deepEqual(errors,[]);
  const fallback=await b.newPage({viewport:{width:1680,height:1050},reducedMotion:'reduce'});
  await fallback.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return type.includes('webgl')?null:get.call(this,type,...args);
   };
  });
  await fallback.goto(url);
  const plain=fallback.frames().at(-1);
  await plain.waitForSelector('#rank-material[hidden]',{state:'attached',timeout:5000});
  assert.equal(await plain.locator('#world > [data-rank]').count(),16);
  assert.equal(await plain.locator('#scene.lit').count(),0);
  console.log('PASS native SVG when WebGL is unavailable');
 }catch(e){
  console.log(errors.slice(0,3));
  if(process.env.RANK_DEBUG)await p.screenshot({path:process.env.RANK_DEBUG});
  throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
