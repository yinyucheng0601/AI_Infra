import hashlib
import json
from pathlib import Path

out = Path(__file__).resolve().parent
repo = out.parents[2] / 'ai-infra-research'
assets = [
    ('DeepSeek V4.1','L24','CSA2 · Reindex','model-architecture-v41/vendor/patterns/model-architecture-v41'),
    ('OpenPanGu V2','L2','SWA · 92B 测试配置','model-architecture-pangu'),
]
pp = 'pangu/layer/2/'
entries = [
    ('bypass','Attention 残差旁路','同角色 · 多流残差合并', 'e1362', pp+'attention/residual->'+pp+'attention/merge:residual bypass'),
    ('write','窗口 KV 写入','同角色 · 生成并写入当前层窗口缓存', 'e1318', pp+'attn/kv->'+pp+'attn/cache:KV write'),
    ('read','窗口 KV 读取','同角色 · 缓存值进入注意力计算', 'e1324', pp+'attn/cache->'+pp+'attn/compute:KV read'),
    ('compress','跨层压缩 KV 复用','DeepSeek L24 从 L20 读取', 'e1326', None),
    ('index','跨层索引 K 复用','DeepSeek L24 从 L20 读取', 'e1327', None),
    ('candidate','跨层候选掩码复用','DeepSeek L24 从 L20 读取', 'e1333', None),
    ('postnorm','Attention 输出归一化','PanGu L2 的 Sandwich Norm', None, pp+'attn/output->'+pp+'attention/post_norm:block output'),
]

def indexed_graph(root, name, layer, variant):
    graph = json.loads((root/'model_architecture_graph.json').read_text())
    sources = {s['path']: s for s in graph['sources']}
    nodes = {}
    def visit(node):
        nodes[node['id']] = node
        for child in node['children']:
            visit(child)
    for node in graph['roots']:
        visit(node)
    return {'name':name,'layer':layer,'variant':variant}, nodes, {e['id']:e for e in graph['edges']}, sources

sides = []
relations = [{'id':id,'name':name,'description':description,'sides':[]} for id,name,description,_,_ in entries]
fingerprints = []
for i,(name,layer,variant,subdir) in enumerate(assets):
    root = repo/'patterns'/subdir
    info,nodes,edges,sources = indexed_graph(root,name,layer,variant)
    sides.append(info)
    for comparison,entry in zip(relations,entries,strict=True):
        edge_id = entry[i+3]
        if edge_id is None:
            comparison['sides'].append(None)
            continue
        edge = edges[edge_id]
        refs = []
        for ref in edge['provenance']:
            path = ref['path'].removeprefix('sources/')
            raw = (root/'sources'/path).read_bytes()
            assert hashlib.sha256(raw).hexdigest() == sources[path]['sha256']
            lines = raw.decode().splitlines()
            start,end = ref['line_start'],ref['line_end']
            assert 1 <= start <= end <= len(lines)
            refs.append({'path':path,'symbol':ref['symbol'],'start':start,'end':end,'lines':lines[start-1:end]})
            fp = {'model':name,'path':path,'sha256':sources[path]['sha256']}
            if fp not in fingerprints:
                fingerprints.append(fp)
        endpoints = []
        for field in ('source','target'):
            node = nodes[edge[field]]
            presentation = node.get('presentation',{})
            residual = presentation.get('residualVariant')
            label = node['label']
            if edge_id == 'e1362' and field == 'target':
                source = '\n'.join(refs[0]['lines'])
                assert 'comb.unsqueeze' in source and 'post.unsqueeze' in source
                residual = 'hc-merge'
                label = 'HC Post / Residual Merge'
            kv_cache = presentation.get('glyph') == 'kv-cache' or label in ('Window KV Cache', 'Shared Compressed KV')
            endpoints.append({'id':node['id'],'label':label,'cache':kv_cache,'residual':residual})
        assert all(f'/layer/{layer[1:]}/' in ep['id'] or (i==0 and ep['id'].startswith('v41/layer/20/')) for ep in endpoints)
        comparison['sides'].append({'id':edge_id,'kind':edge['semanticEdgeType'],'tensor':edge['tensor'],'endpoints':endpoints,'refs':refs})
for relation in relations:
    left,right = relation['sides']
    if left and right:
        assert left['kind'] == right['kind']
payload = {'sides':sides,'relations':relations,'sources':fingerprints}
(out/'comparison-data.js').write_text('window.comparisonData = '+json.dumps(payload,ensure_ascii=False)+';\n')
(out/'evidence-graph.json').write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n')
print(f'{len(relations)} corresponding roles, {len(fingerprints)} SHA-256 verified snapshot files.')
