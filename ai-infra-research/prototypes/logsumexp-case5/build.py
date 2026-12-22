"""Build offline HTML; no remote dependencies or catalog mutations."""
from pathlib import Path
import json
import hashlib
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / '_shared'))
from demo_ui import enhance
from range_ui import with_range
ROOT = Path(__file__).resolve().parent
page = (ROOT / 'page.html').read_text()
assets = ROOT.parents[1] / 'reports/llm-compute'
tensor_path = assets / 'diagram-legend-library/tensor-role-glyph.js'
op_path = assets / 'diagram-legend-library/build.cjs'
icons_path = assets / 'diagram-legend-library/op-icons.js'
op_lines = op_path.read_text().splitlines()
functions = [next(line for line in op_lines if line.startswith('const '+name+'=')) for name in ['opGlyph', 'opNode']]
adapter = icons_path.read_text() + '\n' + tensor_path.read_text() + """
const ScopeGlyphs=(()=>{
function tensor(x,y,width,id,label,color){
 const glyph=window.PtoTensorRoleGlyph.render({variant:'tensor',id,label,color,width,height:35});
 return `<g transform="translate(${x} ${y})">${glyph}</g>`;
}
""" + '\n'.join(functions) + """
return {tensor,op:(id,x,y,label)=>{const i=window.PtoOpIcons.find(i=>i.id===id);if(!i)throw Error('Unknown OP category: '+id);return opNode({...i,name:label},x,y)}}})();
"""
page = page.replace('/* GLYPHS_INLINE */', adapter)
fingerprints = {str(f.relative_to(ROOT.parents[2])): hashlib.sha256(f.read_bytes()).hexdigest() for f in [tensor_path,op_path,icons_path]}
contract = json.loads((ROOT / 'visual-contract.json').read_text())
if fingerprints != contract['assets']:
    raise SystemExit('Glyph source changed: review the approved variants before updating visual-contract.json')
(ROOT / 'glyph-provenance.json').write_text(json.dumps(fingerprints,indent=2)+'\n')
model = (ROOT.parent / '_shared/reduction-mapping.js').read_text() + (ROOT / 'model.js').read_text()
sources = json.loads((ROOT / 'sources.json').read_text())
page = page.replace('/* MODEL_INLINE */', model).replace('/* SOURCES_INLINE */', json.dumps(sources, ensure_ascii=False).replace('</', '<\\/'))
page = page.replace('/* GLASS_CSS_INLINE */', (ROOT / 'liquid-glass.css').read_text()).replace('/* GLASS_JS_INLINE */', (ROOT / 'liquid-glass.js').read_text())
page=with_range(enhance(page,'case5'),'case5')
(ROOT / 'index.html').write_text(page)
case6 = json.loads((ROOT / 'case6.json').read_text())
case6['sources']['kernel'] = sources['kernel']
case6_page = (ROOT / 'case6-page.html').read_text()
case6_page = case6_page.replace('/* MAPPING_INLINE */', (ROOT.parent / '_shared/reduction-mapping.js').read_text())
case6_page = case6_page.replace('/* CASE_INLINE */', json.dumps(case6, ensure_ascii=False).replace('</', '<\\/'))
(ROOT / 'case6.html').write_text(case6_page)
print('Built index.html:', len(page.encode()), 'bytes')
