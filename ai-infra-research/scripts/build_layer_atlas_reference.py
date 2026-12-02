"""Project source-backed layer references without importing runtime observations."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / 'patterns/model-architecture-pangu/model_architecture_graph.json'
OUTPUT = ROOT / 'patterns/pangu-layer-atlas/reference-data.js'


def walk(node):
    yield node
    for child in node.get('children', []):
        yield from walk(child)


def project(raw):
    graph = json.loads(raw)
    metadata = graph['metadata']
    nodes = {n['id']: n for root in graph['roots'] for n in walk(root)}
    layers = {}
    for layer_id in metadata['layerIds']:
        node = nodes[layer_id]
        attrs = node['attrs']
        index = attrs['index']
        edge = next(e for e in graph['edges'] if e['source'] == f'{layer_id}/attn/query'
                    and e['target'] == f'{layer_id}/attn/compute')
        layers[index] = dict(id=layer_id, attention=attrs['attention'], ffn=attrs['ffn'],
                             query=dict(id=edge['id'], name=edge['tensor']['name'],
                                        sourceRef=edge['provenance'][0]))
    return dict(model=metadata['modelId'], revision=metadata['revision'],
                graphSha256=hashlib.sha256(raw).hexdigest(), layers=layers)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = 'globalThis.LayerAtlasReference = ' + json.dumps(project(INPUT.read_bytes()), ensure_ascii=False) + ';\n'
    if args.check:
        if OUTPUT.read_text() != content:
            parser.exit(1, 'Layer Atlas reference differs from the registered model graph.\n')
    else:
        OUTPUT.write_text(content)
    print('Layer Atlas source reference matches the registered model graph.')
