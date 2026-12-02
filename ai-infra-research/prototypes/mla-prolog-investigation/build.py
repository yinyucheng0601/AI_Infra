"""Embed pinned evidence and approved local assets into one offline HTML."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SHARED = HERE.parent / "_shared"
GLASS = REPO / "methods/design-spatial-systems-ui/assets/liquid-glass-controls"
GLYPH = REPO / "reports/llm-compute/diagram-legend-library"
ROUTER = REPO / "patterns/paged-attention-graph/Design/Toolkit Studio/graph-preview-assets/architecture-routing.js"


def read_json(name):
    return json.loads((HERE / name).read_text())


def write_json(name, value):
    (HERE / name).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def make_graph(spec, source):
    scope = f"{spec['case']}@{spec['revision']}"
    root = f"{spec['repository']}/blob/{spec['revision']}/{spec['directory']}"
    evidence = {}
    for key, (file, start, end, label) in spec["evidence"].items():
        path = source / f"aiinfra-mla-{Path(file).name}"
        lines = path.read_text().splitlines()
        assert 0 < start <= end <= len(lines), key
        evidence[key] = dict(file=file, start=start, end=end, label=label,
                             url=f"{root}/{quote(file)}#L{start}-L{end}",
                             sourceSha256=digest(path), lines=lines[start - 1:end])
    return {
        **spec, "scope": scope, "schema": "mla-source-evidence.v1", "evidence": evidence,
        "objects": [dict(id=key, scope=scope, kind=kind, label=label, subtitle=subtitle,
                         detail=detail, evidence=ids)
                    for key, kind, label, subtitle, detail, ids in spec["objects"]],
        "edges": [{"from": {"scope": scope, "id": start}, "to": {"scope": scope, "id": end},
                   "type": kind, "evidence": evidence_id, "status": "confirmed-source"}
                  for start, end, kind, evidence_id in spec["edges"]],
    }


def validate(graph, spec):
    assert graph["revision"] == spec["revision"]
    object_ids = {obj["id"] for obj in graph["objects"]}
    assert len(object_ids) == len(graph["objects"])
    assert len(graph["objects"]) == len(spec["objects"])
    assert len(graph["edges"]) == len(spec["edges"])
    evidence = graph["evidence"]
    assert set(evidence) == set(spec["evidence"])
    for key, item in evidence.items():
        assert len(item["lines"]) == item["end"] - item["start"] + 1, key
        assert graph["revision"] in item["url"], key
        assert [item[x] for x in ("file", "start", "end", "label")] == spec["evidence"][key], key
    for obj, row in zip(graph["objects"], spec["objects"]):
        assert [obj[x] for x in ("id", "kind", "label", "subtitle", "detail", "evidence")] == row
        assert obj["scope"] == graph["scope"]
        assert set(obj["evidence"]) <= set(evidence)
    for edge, row in zip(graph["edges"], spec["edges"]):
        assert [edge["from"]["id"], edge["to"]["id"], edge["type"], edge["evidence"]] == row
        assert edge["evidence"] in evidence
        for side in ("from", "to"):
            assert edge[side]["scope"] == graph["scope"]
            assert edge[side]["id"] in object_ids


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="refresh excerpt registry from pinned local inputs")
    args = parser.parse_args()
    spec = read_json("domain.json")
    graph = make_graph(spec, args.source) if args.source else read_json("evidence-graph.json")
    validate(graph, spec)
    if args.source:
        write_json("evidence-graph.json", graph)

    sources = {
        "GLASS_CSS": [GLASS / "liquid-glass.css"],
        "GLASS_JS": [GLASS / "LICENSE", GLASS / "liquid-glass.js"],
        "GLYPH_CSS": [GLYPH / "logic-glyphs.css"],
        "GLYPH_JS": [GLYPH / "op-icons.js", GLYPH / "logic-glyphs.js"],
        "SHARED_JS": [SHARED / "demo-ui.js"],
        "SHARED_CSS": [SHARED / "demo-ui.css"],
        "ROUTING_JS": [ROUTER],
        "MODEL_JS": [HERE / "model.js"],
        "APP_JS": [HERE / "app.js"],
        "PAGE_CSS": [HERE / "style.css"],
        "DOMAIN": [HERE / "evidence-graph.json"],
    }
    page = (HERE / "page.html").read_text()
    for marker, paths in sources.items():
        parts = [path.read_text() for path in paths]
        if marker == "GLASS_JS":
            parts[0] = "/*\n" + parts[0] + "\n*/"
        payload = "\n".join(parts).replace("</script", "<\\/script").replace("</style", "<\\/style")
        page = page.replace(f"/*__{marker}__*/", payload)
    output = HERE / "index.html"
    output.write_text(page)
    output_sha = digest(output)
    previous = read_json("manifest.json") if (HERE / "manifest.json").exists() else {}
    generated_at = previous.get("generatedAt") if previous.get("artifactSha256") == output_sha else None
    write_json("manifest.json", {
        "case": graph["case"], "revision": graph["revision"], "fixture": "model.js",
        "model": "evidence-graph.json", "artifact": "index.html", "artifactSha256": output_sha,
        "generatedAt": generated_at or datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "assets": {str(path.relative_to(REPO)): digest(path)
                   for paths in sources.values() for path in paths},
        "glyphBindings": {
            "tensor": "LogicGlyphs.dataObject · gm / scalar",
            "weight": "LogicGlyphs.dataObject · mat",
            "matmul": "LogicGlyphs.op · matmul",
            "rmsNorm": "LogicGlyphs.op · reduce",
            "rope": "LogicGlyphs.op · elementwise",
            "cache/workspace": "LogicGlyphs.memory",
            "barrier/parameter": "named neutral/amber host nodes"
        },
        "patterns": {
            "paged-attention-graph": "shared architecture router for obstructed routes and staged graph navigation",
            "scale-broadcast-inspector": "cache-cell fill and stable selection interaction adapted to cache layout",
            "critical-path-swimlane": "source evidence panel interaction reference"
        }
    })
    print(f"Validated {len(graph['objects'])} objects, {len(graph['edges'])} edges, {len(graph['evidence'])} source anchors")


if __name__ == "__main__":
    main()
