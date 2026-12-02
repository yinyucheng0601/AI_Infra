from hashlib import sha256
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
CAPTURE = HERE.parent / "source/pypto-serving"


def main():
    graph = json.loads((HERE / "evidence-graph.json").read_text())
    issue = next(item for page in json.loads((CAPTURE / "issues.json").read_text()) for item in page if item["number"] == 161)
    comments = {item["id"]: item for page in json.loads((CAPTURE / "comments.json").read_text()) for item in page}
    report = issue["body"]
    retest = comments[5391624964]["body"]
    original, corrected = graph["history"]
    indices = re.search(r"moves the first visible divergence from index\s+(\d+) to index (\d+)", report)
    assert [original["firstDiff"], corrected["firstDiff"]] == list(map(int, indices.groups()))
    assert original["top"] is None
    for record in (original, corrected, graph["retest"]):
        assert record["task"] in report + retest
    for key in ("ar", "target"):
        label = {"ar": "AR row0:", "target": "MTP target row0:"}[key]
        field = re.search(re.escape(label) + r"\s+top_ids\s+= (\[.*?\])\s+top_values = (\[.*?\])", report)
        rows = zip(json.loads(field.group(1)), json.loads(field.group(2)), strict=True)
        assert corrected["top"][key] == [list(row) for row in rows]
        assert len({token for token, _ in corrected["top"][key]}) == 4
        assert all(a[1] > b[1] for a, b in zip(corrected["top"][key], corrected["top"][key][1:]))
    assert corrected["top"]["ar"][0][0] != corrected["top"]["target"][0][0]
    for record in (original, corrected):
        assert all(record[key] is None for key in ("draft", "acceptedCount", "windowId", "committedSuffix"))
    for component in ("serving", "lib"):
        assert graph["scope"][component] in report
        assert graph["retest"][component] in retest
        assert graph["scope"][component] != graph["retest"][component]
    assert graph["source"]["issue"] == issue["html_url"]
    assert graph["source"]["retest"] == comments[5391624964]["html_url"]
    assert graph["source"]["correction"] == comments[5302373081]["html_url"]
    assert [check["tokens"] for check in graph["retest"]["checks"]] == ["equal"] + ["different"] * 4
    for fragment in ("24 个生成 token 完全一致", "正确答案 `5`", "正确返回 `CEDAR-4821`", "AR 自身的两次相同请求也不完全一致"):
        assert fragment in retest
    manifest = json.loads((HERE / "manifest.json").read_text())
    assert manifest["sourceFiles"]["EVIDENCE"]["sha256"] == sha256((HERE / "evidence-graph.json").read_bytes()).hexdigest()
    page = (HERE / "index.html").read_text()
    assert not re.search(r"(?:/\*|<!--)__[A-Z_]+__", page)
    assert json.loads(re.search(r'<script type="application/json" id="evidence">(.*?)</script>', page, re.S).group(1)) == graph
    print("PASS: historical indices, 8 logits, 5 baseline comparisons, gaps, source revisions, built evidence")


if __name__ == "__main__":
    main()
