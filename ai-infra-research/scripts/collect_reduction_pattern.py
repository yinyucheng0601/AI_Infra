"""Collect the two offline LogSumExp investigation instances."""
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'prototypes/logsumexp-case5'
TARGET = ROOT / 'patterns/reduction-memory-inspector'


def collect():
    files = ('index.html', 'case6.html', 'validation.json')
    for name in files:
        shutil.copyfile(SOURCE / name, TARGET / name)
    hashes = {name: hashlib.sha256((TARGET / name).read_bytes()).hexdigest() for name in files}
    manifest_path = TARGET / 'manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest.update(sha256=hashes['index.html'], files=hashes,
                    scope='Fixed LogSumExp Case 05 and 06, conditional source mapping and no NPU execution')
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    catalog_path = ROOT / 'catalog/assets.json'
    catalog = json.loads(catalog_path.read_text())
    asset = next(item for item in catalog['assets'] if item['id'] == 'reduction-memory-inspector')
    for source in asset['sources']:
        if source['repository'] == 'ai-infra':
            source['sha256'] = hashlib.sha256((ROOT.parent / source['path']).read_bytes()).hexdigest()
    catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n')
    print('Collected LogSumExp Cases 05 and 06')
