// Run with the source directory of WSE Atlas. The host owns camera and picking.
const fs = require('node:fs')
const path = require('node:path')
const root = process.argv[2] || path.join(require('node:os').homedir(), 'wse-ide/Design/wse-atlas-ui')
const read = name => fs.readFileSync(path.join(root,name),'utf8')
const src = read('atlas-views.js')
function part(begin, end) {
 const start = src.indexOf(begin), stop = src.indexOf(end,start+1)
 if(start < 0 || stop < 0) throw Error('Atlas renderer changed at '+begin)
 return src.slice(start,stop)
}
// Keep only hardware stages and their SVG primitives. Reuse the same faces,
// ports and text on all three axes. Delegate hit handling to the shared camera.
// Keep the native sites, reticle picking surfaces and SU links. The
// exploded view uses the shared primitives, without standalone backplates.
function deployment(){
 return part('  function buildDeployDieScene','  function buildChipScene')
  .replace(/^      blockMarkup\(P, mode, 0, 0, 0, (?:dieW|totalW),.*\n/gm,'')
  .replace(/^      wireframeMarkup\(P, mode, 0, 0, 0, dieW,.*\n/m,'')
  .replace(/        blockMarkup\(P, mode, rx, ry, 14,[\s\S]*?        \}\) \+/,
    "        blockMarkup(P, mode, rx, ry, 26, retW, retD, 0, pal.reticle, {opacity:0}) +")
  .replace('const zTop = 26 + h;', 'h = 5;\n          $&\n          callbacks.onSite(coreId, reticle.id, cx, cy, cell, zTop);')
}
// Reuse Atlas' Core package, PE positions, buses and front section. L2 is
// already present in the parent die. Only replace the unlabeled PE caps
// with the selectable L0 / Cube / Vector / Scalar faces.
function corePackage(){
 const core=part('  function buildCoreIsoScene','  function buildPeIsoScene')
  .replace('D = 250','D = 310').replace('peGapY = 20','peGapY = 80')
  .replace('22, graphite.body, { lit }','22, lit ? graphite.lit : graphite.body')
  .replace(/        graphiteBlock\(P, px \+ uPad,[\s\S]*?(?=        line3D\(P, )/,
    '        callbacks.privateUnits(P, pos.id, px, py, peW, peD) +\n')
  .replaceAll('peD * 0.5, 74]', 'peD * 0.5, 41]')
  .replace('graphite.body, { opacity: 0.22 }',"{top:'#343342',left:'#595576',right:'#282638'}, { opacity: 0.9 }")
  .replace('graphiteBlock(P, 18, 18, 166', "'<g data-shared-tile=\"\">' + graphiteBlock(P, 18, 18, 166")
  .replace(/ShareTileReg<\/text>` \+\n      graphiteBlock\(P, 12, 12, 216,[\s\S]*?(?=    \)\);)/,
    'ShareTileReg</text></g>`\n')
  .replace('yL2 = 76, hL2 = 54, ', '')
  .replace(/      `<text x="\$\{x0\}" y="28"[\s\S]*?      `<rect x="\$\{x0 \+ 10\}" y="\$\{yL1\}"/,
    '      `<rect data-shared-tile="" x="${x0 + 10}" y="${yL1}"')
  .replace(/    let tsv = [\s\S]*?(?=    const peGap = )/,'')
  .replace(/    const segs = [\s\S]*?(?=    world.append)/,'')
  .replace(/(Logic Die · .*?<\/text>`) \+\n.*?segHtml/,'$1')
 if(!core.includes('callbacks.privateUnits')||core.match(/data-shared-tile/g)?.length!==2||core.includes('SRAM Die'))
  throw Error('Check Atlas Core adapter against atlas-views.js')
 return core
}
const renderer = [
 part('  const NS =','  function makeProjector'),
 part('  function ptsStr','  function isoTextTransform'),
 part('  function blockMarkup','  function attachPanZoom')
  .replace('    if (!P.materials) return surface;',
   '    if (P.volume && h > 0) return P.volume(P(x,y,z),w,d,h,surface);\n    if (!P.materials) return surface;'),
 part('  const graphite =','  function buildHardwareStage'),
 deployment(),corePackage()
].join('\n')
 // Avoid rounding individual projected vertices to tenths of a unit.
 // On small PE tiles that visibly changes the edge angle at high zoom.
 .replaceAll('.map(n => n.toFixed(1))', '.map(n => n.toFixed(4))')
const output = '// Generated from WSE Atlas by sync-atlas.cjs.\n'+
 read('atlas-engine.js')+'\nconst atlasHardware = (makeInteractive,isoTextTransform) => {\n'+renderer+
 '\n return {palette, installChipLighting, buildSupernodeScene, buildServerScene, buildDeployDieScene, buildCoreIsoScene, buildCoreFrontScene, blockMarkup}\n}\n'
const data = name=>JSON.parse(read('data/'+name+'.json'))
const deploy=data('dsv41-deploy')
// Deduplicate the repeated physical core groups across layers.
const groups=[], ids=new Map()
const map=Object.fromEntries(Object.entries(deploy.operators).map(([key,cores])=>{
 const list=cores.join(',')
 if(!ids.has(list)){ids.set(list,groups.length);groups.push(cores)}
 return [key,ids.get(list)]
}))
const bundle={model:data('dsv41-flash'),die:data('dsv41-die'),pkg:data('wse-lite-package'),map,groups}
const content=output+'const atlasSource = '+JSON.stringify(bundle)+'\n'
const target=path.join(__dirname,'atlas-hardware.js')
if(process.argv.includes('--check')){
 if(fs.readFileSync(target,'utf8')!==content)throw Error('Atlas snapshot needs updating')
}else fs.writeFileSync(target,content)

