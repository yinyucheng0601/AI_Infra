from pathlib import Path
import hashlib
import json
import sys
R=Path(__file__).resolve().parent
sys.path.insert(0,str(R.parent/'_shared'))
from demo_ui import enhance

manifest = json.loads((R/'source-manifest.json').read_text())
raw = (R/'source/ablation_raw_data.json').read_bytes()
if hashlib.sha256(raw).hexdigest() != manifest['files']['ablation_raw_data.json']:
    raise ValueError('The benchmark input differs from its source manifest.')
data = json.loads(raw)
rows = [
    dict(record, id=f'{mode}/{variant}/{case}', mode=mode, variant=variant, case=case)
    for mode, variants in data.items() if mode != 'timestamp'
    for variant, cases in variants.items()
    for case, record in cases.items()
]
revision = manifest['revision']
model = dict(revision=revision, timestamp=data['timestamp'], rows=rows,
             source=f'https://github.com/asdfghjkl509/ascend-rsfa/blob/{revision}/benchmarks/ablation_raw_data.json')
(R/'model.js').write_text('window.MODEL = ' + json.dumps(model, ensure_ascii=False) + ';\n')
(R/'index.html').write_text(enhance((R/'page.html').read_text(),'rsfa'))
print('Built RSFA performance page')
