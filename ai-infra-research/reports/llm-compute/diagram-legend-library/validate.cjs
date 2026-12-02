const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const root=path.resolve(__dirname,'../../..'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const data=JSON.parse(html.match(/<script id="legendData" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const listed=JSON.parse(fs.readFileSync(path.join(root,'catalog/assets.json'))).assets.filter(a=>a.form==='交互图解').map(a=>a.id).sort();
assert(data.sources.filter(s=>!['demo','renderer'].includes(s.kind)).every(s=>listed.includes(s.id)));
assert.equal(new Set(data.items.map(e=>e.id)).size,data.items.length);
for(const source of data.sources){const bytes=fs.readFileSync(path.join(root,source.file));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),source.sha256);assert(data.items.some(e=>e.refs.some(r=>r.id===source.id)));}
for(const item of data.items){assert(item.svg.includes('viewBox='));assert(!/undefined|NaN/.test(item.svg));for(const ref of item.refs){const s=data.sources.find(s=>s.id===ref.id);assert(s);if(ref.anchor){const text=fs.readFileSync(path.join(root,s.file),'utf8');assert(ref.anchor.startsWith('step-')||text.includes(ref.anchor),`${item.id}: ${ref.anchor}`)}}}
class El{constructor(){this.value='';this.dataset={};this.hidden=false;this.open=false;this.listeners={};this.innerHTML='';this.textContent=''}addEventListener(k,f){this.listeners[k]=f}showModal(){this.open=true}close(){this.open=false;this.listeners.close?.()} }
const els={};const get=id=>els[id]??=new El();get('legendData').textContent=JSON.stringify(data);get('source').value='all';const handlers={};
const context=vm.createContext({Blob,URL,atob,btoa,TextDecoder,TextEncoder,document:{documentElement:{dataset:{}},getElementById:get,addEventListener(k,f){handlers[k]=f}},location:{href:'http://localhost/index.html',hash:'',pathname:'/index.html',search:''},history:{replaceState(){}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'visual-system.js'),'utf8'),context);
const js=html.match(/<script>\s*'use strict';([\s\S]*?)<\/script>/)[1];vm.runInContext(js,context);
const run=s=>vm.runInContext(s,context);assert.equal(run('shown.length'),data.items.filter(e=>e.layer==='system').length);

for(const source of data.sources){get('source').value=source.id;run('layer='+JSON.stringify(data.items.find(e=>e.refs.some(r=>r.id===source.id)).layer));run('render()');assert(run('shown.length')>0);assert(run('shown.every(e=>e.refs.some(r=>r.id===$("source").value))'));}
run("layer='system'");get('source').value='all';get('search').value='MemRef';run('render()');assert(run('shown.some(e=>e.id==="system-memref")'));
get('search').value='不存在的测试字符串';run('render()');assert.equal(run('shown.length'),0);assert.equal(get('empty').hidden,false);
run("category='全部';$('search').value='';$('source').value='all';render()");assert.equal(run('shown.length'),data.items.filter(e=>e.layer==='system').length);
for(const cat of ['对象','关系']){run(`category=${JSON.stringify(cat)};render()`);assert(run('shown.length')>0);assert(run('shown.every(e=>e.cat===category)'));}
run("category='全部';$('search').value='';$('source').value='all';render()");run('show(shown[0].id)');assert(get('detail').open);assert(get('previous').disabled);for(let i=1;i<data.items.filter(e=>e.layer==='system').length;i++)handlers.keydown({key:'ArrowRight',preventDefault(){}});assert(get('next').disabled);assert.equal(run('selected'),data.items.filter(e=>e.layer==='system').length-1);handlers.keydown({key:'ArrowRight',preventDefault(){}});assert.equal(run('selected'),data.items.filter(e=>e.layer==='system').length-1);get('close').onclick();assert(!get('detail').open);
console.log(`PASS: ${data.sources.length} sources, ${data.items.length} unique legends, source hashes/links, search, filters, empty/reset, dialog keyboard boundaries. Static and simulated DOM only.`);

run("layer='system';category='全部';render();show('pattern-compute')");assert(get('variantControls').innerHTML.includes('data-option="expanded"'));
get('variantControls').listeners.change({target:{dataset:{option:'expanded'},value:'true'}});assert(run('currentOptions.expanded'));assert.equal(get('download').href,get('detailImg').src);
const before=run('selected');handlers.keydown({key:'ArrowRight',target:{tagName:'SELECT'},preventDefault(){throw Error('native control intercepted')}});assert.equal(run('selected'),before);
run("show('system-value')");assert.equal(get('variantControls').innerHTML,'');
const V=require('./visual-system.js');
const cells=s=>(s.match(/data-element="true"/g)||[]).length;
assert.equal(cells(V.data({id:'a',label:'a',shape:[2,4]},0,0,{expanded:true})),8);
assert.equal(cells(V.data({id:'v',label:'v',shape:[6],values:[1,2,3,4,5,6]},0,0,{expanded:true})),6);
const combined=V.render('system-value',{expanded:true,parallel:'TP',role:'gradient',state:'complete',selected:true});
for(const token of ['data-decoration="distribution"','#79D4F2','#B58AF7','data-object="value-0"'])assert(combined.includes(token));
assert.equal(cells(V.render('pattern-compute',{expanded:true})),8+12+6);
for(const mode of ['shard','replica','partial'])for(const expanded of [false,true]){const svg=V.render('pattern-distribution',{mode,expanded});assert.equal(cells(svg),expanded?({shard:16,replica:32,partial:16}[mode]):0);assert(!/NaN|undefined/.test(svg));}
assert(V.render('pattern-storage').includes('data-kind="view"'));
assert(V.render('pattern-storage').includes('data-object="B0"'));
assert(V.data({id:'v',label:'v',shape:[6]},0,0,{expanded:true}).includes('x="122"'));
assert(V.data({id:'v',label:'v',shape:[3]},0,0,{expanded:true}).includes('x="50"'));
assert(!combined.includes('data-decoration="state"'));assert(!combined.includes('data-decoration="selection"'));
assert(!html.includes('<section class="principles"'));assert(!html.includes('<p class="desc"'));
run("show('system-value')");assert.equal(get('variantControls').innerHTML,'');
run("show('system-op')");assert.equal(get('variantControls').innerHTML,'');
assert.equal(Object.keys(data.coverage).length,46);for(const ids of Object.values(data.coverage))assert(ids.length>0);assert(html.includes('id="layers"'));assert.equal(data.items.filter(e=>e.layer==='pattern').length,8); 
assert(data.items.find(e=>e.id==='system-op').variants.some(v=>v.id==='ir-op')); 
console.log('PASS: pattern dimensions, stable IDs, local colors, removed state/selection decorations; original OP/communication SVGs, view identity, exact cell counts/vector lengths, live export, native keyboard guard.');

assert(!data.items.some(e=>['system-multiply','system-communication','system-function'].includes(e.id)));
assert.deepEqual(data.items.find(e=>e.id==='system-add').legacy,['add','multiply']);
assert(data.items.find(e=>e.id==='system-op').legacy.includes('communication'));
assert(data.items.find(e=>e.id==='system-kernel').svg.includes('fill-opacity=".1"'));
assert(data.items.find(e=>e.id==='system-task').svg.includes('fill="#9EF04B"'));
const instruction=data.items.find(e=>e.id==='system-instruction').svg;
assert(instruction.includes('data-icon="instruction"'));assert(instruction.includes('DataCopy'));assert(instruction.includes('fill="#9EF04B"'));assert(data.items.find(e=>e.id==='system-task').svg.includes('data-icon="task"')); 
run("layer='pattern';category='全部';render()");assert.equal(run('shown.length'),data.items.filter(e=>e.layer==='pattern').length);assert(run("shown.every(e=>e.cat==='组合模式')"));
run("show('system-value')");assert.equal(run('layer'),'system');
console.log('PASS: merged cards, kernel fill, green task/instruction glyphs, pattern tab and cross-tab detail navigation.');

const rankCard=data.items.find(e=>e.id==='system-rank');
const rankSvgs=[...rankCard.svg.matchAll(/href="data:image\/svg\+xml;base64,([^"]+)"/g)].map(m=>Buffer.from(m[1],'base64').toString());
const board=s=>(()=>{const tag=s.match(/<rect class="rank-outline(?: outline)?"[^>]*>/)[0];return Object.fromEntries(['x','y','width','height','rx','fill'].map(k=>[k,tag.match(new RegExp(k+'="([^" ]+)"'))?.[1]]));})();
const pins=s=>s.match(/<circle class="rank-pin"[^>]*>/g);
assert.equal(rankSvgs.length,2);assert.deepEqual(board(rankSvgs[0]),board(rankSvgs[1]));assert.deepEqual(pins(rankSvgs[0]),pins(rankSvgs[1]));
console.log('PASS: Rank representations share identical board geometry, fill, corner radius and four pins.');

assert(!data.items.some(e=>e.id==='container'));assert(data.excluded.container);assert(!data.coverage.container);

for(const id of ['categories','count','reset'])assert(!html.includes('id=\"'+id+'\"'));

const decodeVariants=id=>[...data.items.find(e=>e.id===id).svg.matchAll(/href="data:image\/svg\+xml;base64,([^"]+)"/g)].map(m=>Buffer.from(m[1],'base64').toString());
const arithmeticSvg=data.items.find(e=>e.id==='system-add').svg.replace(/<defs>[\s\S]*?<\/defs>/,'');
assert.equal((arithmeticSvg.match(/<circle[^>]*r="24"/g)||[]).length,3);
assert.match(arithmeticSvg,/data-residual-variant="add"/);
assert.match(arithmeticSvg,/data-residual-variant="hc-merge"/);
const runtimeGlyphs=['system-task','system-instruction'].map(id=>data.items.find(e=>e.id===id).svg);
assert.equal(runtimeGlyphs[0].match(/<rect[^>]*>/)[0],runtimeGlyphs[1].match(/<rect[^>]*>/)[0]);
for(const svg of runtimeGlyphs)assert(svg.includes('font-size="20"'));
console.log('PASS: arithmetic diameter/symbol strokes and task/instruction dimensions/type match.');

assert.deepEqual(data.items.slice(0,5).map(e=>e.id),['system-value','token','system-op','system-add','expert']);
assert(!data.items.some(e=>['data-roles','tile-cache','block-progress'].includes(e.id)));
for(const id of ['weight','aggregate','gradient','optimizer','tile','kv','completed-block','pending-block'])assert(data.coverage[id].includes('system-value'));
const tensorCard=data.items.find(e=>e.id==='system-value');
assert.equal(tensorCard.tiles.length,7);
assert.equal(tensorCard.tiles[0].title,'数据角色');
const filledTensor=tensorCard.tiles[0].svg;
const filledCache=tensorCard.tiles.find(tile=>tile.title==='KV cache').svg;
assert.match(filledTensor,/data-tensor-variant="tensor"/);
assert.match(filledTensor,/fill-opacity="\.75"/);
assert.match(filledTensor,/width="12" height="12"/);
assert.match(filledCache,/data-tensor-variant="kv-cache"/);
assert.match(filledCache,/<circle[^>]+r="6"/);
assert(!filledCache.includes('class="data-tile"'));

assert.equal(tensorCard.svg,tensorCard.tiles[0].svg);
assert(!tensorCard.tiles.some(t=>t.title==='折叠值 / Tile'));

const approval=JSON.parse(fs.readFileSync(path.join(__dirname,'style-approval.json'),'utf8'));
assert.equal(approval.items.filter(e=>e.decision==='approved').length,13);
assert.equal(approval.items.filter(e=>e.decision==='revise').length,3);
for(const e of approval.items.filter(e=>!['system-memref','system-storage','system-op','system-value','system-add'].includes(e.id)))assert.equal(data.items.find(x=>x.id===e.id).svg,e.decision==='approved'?e.candidate:e.before);
for(const [id,color,label] of [['system-memref','#2d2d2d','15 addressed'],['system-storage','#087CFA','16/64KB']]){const svg=data.items.find(e=>e.id===id).svg;assert(svg.includes(color));assert(svg.includes(label));assert.equal((svg.match(/<rect /g)||[]).length,86);}
console.log('PASS: prior snapshots preserved except user-requested memory replacements; both memory cards have 85 texture cells and explicit metadata.');

const extraction=JSON.parse(fs.readFileSync(path.join(__dirname,'layer-extract.json'),'utf8'));
for(const e of extraction.extracts){if(['sample','sample-gray'].includes(e.id)){assert.equal(data.items.find(x=>x.id==='system-value').incorporated.find(x=>x.id==='layer-'+e.id).svg,e.svg);continue;}const item=data.items.find(x=>x.id==='layer-'+e.id);assert(item);assert.equal(item.svg,e.svg);run('show('+JSON.stringify(item.id)+')');assert.equal(get('variantControls').innerHTML,'');assert.equal(get('detailImg').src,get('download').href);}
assert.equal(data.items.length,46);
for(const id of ['valid-region','scalar','array','barrier','pipe','static','carry','index','xcore'])assert(data.items.some(e=>e.id==='logic-'+id));
const passPattern=data.items.find(e=>e.id==='pattern-pass-observation-facets');assert(passPattern&&passPattern.layer==='pattern');assert.equal((passPattern.svg.match(/class="micro"/g)||[]).length,12);
assert.equal(run("href('layer-stack-demo')"),'../../../../layer_stack/pangu-layer-stack_2.html');
console.log('PASS: all 9 approved Layer Stack snapshots, pattern grouping, source link and exact SVG export.');

assert.equal(data.items.find(e=>e.id==='system-op').icons.length,23);
const layerOp = data.items.find(item => item.id === 'system-op').variants.find(variant => variant.id === 'layer-op');
const opSources = ['op-icons.js', 'op-glyph.js'].map(file => fs.readFileSync(path.join(__dirname, file)));
assert.equal(layerOp.renderer.export, 'PtoOpGlyph.render');
assert.equal(layerOp.renderer.sha256, crypto.createHash('sha256').update(opSources[1]).digest('hex'));
const opContext = vm.createContext({window: {}});
for (const source of opSources) vm.runInContext(source.toString(), opContext);
const op = {id: 'norm', category: 'norm', label: 'RMSNorm <x>', width: 200, height: 48};
const renderOp = opContext.window.PtoOpGlyph.render;
const norm = renderOp(op);
assert.match(norm, /data-op-surface="capsule"[^>]*stroke="none"/);
assert.match(norm, /data-op-surface="badge"[^>]*stroke="none"/);
assert.match(norm, /<path[^>]*stroke="#eee"/);
const compactOp = renderOp({...op, compact: true});
assert.match(compactOp, /data-op-surface="capsule"[^>]*stroke="none"/);
assert.doesNotMatch(compactOp, /data-op-surface="badge"|<path/);
assert.match(norm, /RMSNorm &lt;x&gt;/);
assert.throws(() => renderOp({...op, category: 'unknown'}), /unsupported capsule category/);
assert.throws(() => renderOp({...op, category: 'add'}), /unsupported capsule category/);
assert.throws(() => renderOp({...op, width: 30}), /width > height/);
const residual = variant => opContext.window.PtoOpGlyph.renderResidual({variant, cx: 0, cy: 0, diameter: 38});
const add = residual('add');
const hc = residual('hc-merge');
assert.equal(add.match(/<circle[^>]+>/)[0], hc.match(/<circle[^>]+>/)[0]);
assert.match(add, /<circle[^>]*fill="var\(--residual-fill, #111\)"[^>]*stroke="var\(--residual-ring, #ddd\)"/);
assert.match(add, /M4 12h16M12 4v16/);
assert.match(hc, /M4 6h3l10 12h3/);
for(const [id,variants,entry] of [
 ['system-op',['layer-op'],'PtoOpGlyph.render'],
 ['system-value',['tensor','kv-cache'],'PtoTensorRoleGlyph.render'],
 ['system-add',['add','hc-merge'],'PtoOpGlyph.renderResidual'],
]){
 const card=data.items.find(item=>item.id===id);
 for(const id of variants){
  const {renderer}=card.variants.find(variant=>variant.id===id);
  assert.equal(renderer.export,entry);
  assert.equal(renderer.sha256,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,renderer.file))).digest('hex'));
 }
}
const residualPreview=data.items.find(item=>item.id==='system-add').svg;
for(const [variant,cx,cy] of [['add',200,145],['hc-merge',320,242]]){
 assert(residualPreview.includes(opContext.window.PtoOpGlyph.renderResidual({variant,cx,cy,diameter:48})));
}
const layerRoot = path.join(root, '../layer_stack');
for(const file of ['layer-front.js','layer-stack-face.js','inference-layer-stack.html']){
 const source=fs.readFileSync(path.join(layerRoot,file),'utf8');
 assert.match(source,/PtoOpGlyph\.renderResidual\(\{variant:/,file);
 assert.match(source,/PtoOpGlyph\.render\(\{/,file);
}
for (const file of ['pangu-layer-stack_2.html', 'pangu-layer-stack_副本.html', 'inference-layer-stack.html']) {
  const page = fs.readFileSync(path.join(layerRoot, file), 'utf8');
  const dependencies = ['op-icons.js', 'op-glyph.js'].map(name => {
    const ref = page.match(new RegExp('<script src="([^"]+/' + name.replace('.', '\\.') + ')"'));
    assert(ref && fs.existsSync(path.resolve(layerRoot, ref[1])), `${file}: missing ${name}`);
    return ref.index;
  });
  assert(dependencies[0] < dependencies[1], `${file}: OP icon script must load before OP glyph script`);
}
for (const file of ['layer-front.js', 'inference-layer-stack.html']) {
  const source = fs.readFileSync(path.join(layerRoot, file), 'utf8');
  assert.match(source, /PtoOpGlyph\.render\(\{[^}]*\bcategory[:,]/s, file);
}
assert(!data.items.some(e=>e.id==='system-op-icons'));
assert(!data.items.find(e=>e.id==='system-op').tiles);
assert(data.items.some(e=>e.id==='pattern-op-icons'));

assert(!data.items.find(e=>e.id==='system-op').icons.some(i=>i.id==='add'));

// Source-faithful Tensor geometry and distinct channel directions.
const refined=require('./logic-refined.cjs');
for(const [id,color] of [['carry','#ffbd1a'],['index','#AED3F8'],['xcore','#72d7af']]){
 const svg=refined(id);assert(svg.includes('data-tensor-variant="'+(id==='index'?'kv-cache':'tensor')+'"'));assert(svg.includes(color));assert(svg.includes('fill:#080b0b'));
}
assert(!refined('scalar').includes('#9EF04B'));assert(!refined('array').includes('#9EF04B'));
const pipe=refined('pipe');assert(pipe.includes('C2V'));assert(pipe.includes('V2C'));assert.equal((pipe.match(/fill="#79D4F2"/g)||[]).length,4);
console.log('PASS: source Tensor renderer/colors, neutral scalars/arrays, C2V/V2C two-slot rows.');
