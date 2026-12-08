// Extract the QK-PV graph projection, glyphs and routing, without starting the inspector app.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const atlas = path.resolve(__dirname,'..');
const fields = process.env.CSA_SOURCE_ROOT || path.resolve(atlas,'../../PyPTO3-main/Design/csa-pass-field');
const design = path.dirname(fields);
const source = path.join(design,'pass-object-inspector');
const read = (dir,file) => fs.readFileSync(path.join(dir,file),'utf8');
const renderer = read(source,'unified-canvas-optimized.js');
function section(start,end){
 const a=renderer.indexOf(start), b=renderer.indexOf(end,a+start.length);
 if(a<0 || b<0)throw Error('Missing inspector source section: '+start);
 return renderer.slice(a,b);
}
const model=JSON.parse(read(path.join(fields,'data/csa-qk-pv'),'manifest.json'));
const evidence=require(path.join(atlas,'../ai-infra-research/patterns/csa-pass-field/pass-evidence.json'));
const {bindPass}=require(path.join(atlas,'../ai-infra-research/patterns/csa-pass-field/pass-binding.js'));
const graph=JSON.parse(read(path.join(fields,'data/csa-qk-pv'),'graph.json'));
const passes=JSON.parse(read(path.join(fields,'data/csa-qk-pv'),'passes.json')).passes.map(p=>{
 const {stage,runId,scenarioId}=bindPass(evidence,{callable:'qk_pv',pass:p.index});
 if(model.buildIdentity.runId!==runId||model.scenarioId!==scenarioId||p.name!==stage.name)throw Error('QK-PV snapshot mismatch at '+p.index);
 return {index:p.index,name:p.name,delta:p.delta,affectedObjectIds:stage.affectedObjectIds,after:stage.after.file};
});
const assets={};
vm.runInNewContext(read(source,'flow-data.js'),{window:assets});
const styles=['unified-canvas.css','unified-canvas-optimized.css'].map(f=>read(source,f)).join('\n')
 .replace(/@import[^;]+;/g,'').replaceAll(':root',':host');
const output=[
 'const atlasAssets={PASS_FLOW_SCENES:{csa_qk_pv:{liveness:'+JSON.stringify(assets.PASS_FLOW_SCENES.csa_qk_pv.liveness)+'}}};',
 '(function(window){'+read(design,'PyPTO-Compute-Explorer-UI/assets/ai-infra/op-icons.js')+'\n'+read(source,'assets/tensor-role-glyph.js')+'})(atlasAssets);',
 'const graph='+JSON.stringify(graph)+', passes='+JSON.stringify(passes)+';',
 'const styles='+JSON.stringify(styles)+';',
 'const FX_ICON_URL='+JSON.stringify('data:image/svg+xml;base64,'+Buffer.from(read(fields,'src/vendor/fx.svg')).toString('base64'))+';',
 section('  const PIPELINE_EVENT_HEIGHT','  const FX_ICON_URL'),
 section('  const pad2','  // ── 6.5').replaceAll('window.','atlasAssets.'),
 section('  function reconcileNodesLayer','  function reconcileMorphOverlay'),
 section('  function isaPassIndex','  function syncIsaProjection'),
 'function drawEdges(domain,layout,focusId){const activeEdges=domain.edges;const morphData=null;'+
 section('    const leafBoxes = domain.nodes','    // 4.5 Render mutually')+'edgesSvg.innerHTML=defs+edgePaths;}',
 read(atlas,'pass-view/subject.js')
].join('\n');
const {transformSync}=require(path.join(fields,'node_modules/esbuild'));
fs.writeFileSync(path.join(atlas,'pass-view/subject.min.js'),transformSync(output,{format:'iife',minify:true}).code);
