"""Attach captured discussion to the audited community rows without duplicating bodies."""
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent
capture = json.loads((ROOT / 'community-capture-manifest.json').read_text())
index = json.loads((ROOT / 'community-index.json').read_text())
keys = {(row['repository'], row['number']): row['kind'] for row in index['records']}
discussions = defaultdict(list)
totals = Counter()
sources = []
for repo in capture['repositories']:
    name = repo['full_name']
    for channel, parent_key in [('comments', 'issue_url'), ('inline-review-comments', 'pull_request_url')]:
        if channel in repo['gaps']:
            sources.append({'repository': name, 'channel': channel, 'gap': repo['gaps'][channel]})
            continue
        path = ROOT / 'source' / name.split('/')[-1] / (channel + '.json')
        if path.with_suffix(".json.gz").exists():
            path = path.with_suffix(".json.gz")
            with gzip.open(path, "rt", encoding="utf-8") as capture_file:
                batches = json.load(capture_file)
        else:
            batches = json.loads(path.read_text())
        expected = repo['coverage'][channel]['page_counts']
        assert [len(page) for page in batches] == expected, path
        path_ref = str(path.relative_to(ROOT))
        seen = set()
        for page_number, rows in enumerate(batches, 1):
            for offset, row in enumerate(rows):
                assert row['id'] not in seen, (path, row['id'])
                seen.add(row['id'])
                key = (name, int(row[parent_key].rsplit('/', 1)[1]))
                totals[channel + '_captured'] += 1
                if key not in keys:
                    totals[channel + '_outside_index'] += 1
                    continue
                if channel == 'inline-review-comments':
                    assert keys[key] == 'pull', key
                discussions[key].append({'channel': channel, 'id': row['id'], 'url': row['html_url'],
                                         'source': path_ref, 'page': page_number, 'row': offset})
                totals[channel + '_linked'] += 1
        sources.append({'repository': name, 'channel': channel, 'source': path_ref, 'page_sizes': expected})
result = {
    'scope': 'Repository-wide paginated top-level comments and PR inline comments attached to indexed entries; review submissions are tracked separately.',
    'entry_cutoff': index['created_at_cutoff'],
    'capture_finished_at': capture['finished_at'],
    'totals': totals,
    'sources': sources,
    'entries': [{'repository': repo, 'number': number, 'comments': rows}
                for (repo, number), rows in sorted(discussions.items())],
}
(ROOT / 'discussion-index.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
print(dict(totals), 'entries_with_discussion', len(discussions))
