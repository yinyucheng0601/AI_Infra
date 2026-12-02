"""Audit completed REST enumerations and build a reviewable community index."""
import json
from collections import Counter
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def read(path):
    return json.loads(path.read_text())

def read_snapshot():
    complete = ROOT / "community-capture-manifest.json"
    if complete.exists():
        return read(complete)
    organization = read(ROOT / "repository-index.json")
    repositories = []
    for repo in organization["repositories"]:
        folder = ROOT / "source" / repo["name"]
        capture = folder / "capture.json"
        if capture.exists():
            repositories.append(read(capture))
            continue
        entry = {"full_name": repo["full_name"], "coverage": {}, "gaps": {}}
        revision = folder / "revision.json"
        if revision.exists():
            entry["revision"] = read(revision)[0]["sha"]
        for kind in ("issues", "pulls", "tree"):
            path = folder / (kind + ".json")
            if not path.exists():
                entry["gaps"][kind] = "Capture not yet written"
                continue
            pages = read(path)
            entry["coverage"][kind] = {"page_counts": [len(p) if isinstance(p, list) else 1 for p in pages]}
            if kind == "tree" and pages[0].get("truncated"):
                entry["gaps"][kind] = "Recursive tree truncated by GitHub"
        repositories.append(entry)
    return {
        "started_at": organization["started_at"],
        "finished_at": None,
        "repositories": repositories,
    }

def index():
    snapshot = read_snapshot()
    cutoff = datetime.fromisoformat(snapshot["started_at"])
    repositories, records = [], []
    for repo in snapshot["repositories"]:
        directory = ROOT / "source" / repo["full_name"].split("/")[-1]
        counts = Counter()
        pages = {}
        for name in ("issues", "pulls"):
            if name in repo["gaps"]:
                continue
            path = directory / (name + ".json")
            batches = read(path)
            sizes = [len(batch) for batch in batches]
            assert sizes == repo["coverage"][name]["page_counts"], path
            seen = set()
            for page_no, batch in enumerate(batches, 1):
                for row_no, row in enumerate(batch):
                    number = row["number"]
                    assert number not in seen, (path, number)
                    seen.add(number)
                    if name == "issues" and "pull_request" in row:
                        counts["pr_aliases_in_issues_endpoint"] += 1
                        continue
                    if datetime.fromisoformat(row["created_at"].replace("Z", "+00:00")) > cutoff:
                        counts["created_after_cutoff"] += 1
                        continue
                    kind = "issue" if name == "issues" else "pull"
                    state = "merged" if kind == "pull" and row.get("merged_at") else row["state"]
                    counts[kind + "_" + state] += 1
                    records.append({
                        "repository": repo["full_name"],
                        "number": number,
                        "kind": kind,
                        "state": state,
                        "title": row["title"],
                        "url": row["html_url"],
                        "source": str(path.relative_to(ROOT)),
                        "page": page_no,
                        "row": row_no,
                        "relevance": "pending",
                    })
            pages[name] = sizes
        tree_count = None
        if "tree" in repo["coverage"]:
            tree = read(directory / "tree.json")[0]
            tree_count = len(tree["tree"])
        repositories.append({
            "repository": repo["full_name"],
            "revision": repo.get("revision"),
            "pages": pages,
            "counts": counts,
            "tree_entries": tree_count,
            "gaps": repo["gaps"],
        })
    totals = Counter()
    for repo in repositories:
        totals.update(repo["counts"])
    result = {
        "created_at_cutoff": snapshot["started_at"],
        "capture_finished_at": snapshot["finished_at"],
        "cutoff_note": "Created date cutoff; item state and edits observed during capture.",
        "repositories": repositories,
        "totals": totals,
        "records": records,
    }
    assert len(records) == sum(totals[f"{kind}_{state}"] for kind in ("issue", "pull") for state in ("open", "closed", "merged"))
    (ROOT / "community-index.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(dict(repositories=len(repositories), records=len(records), totals=totals), indent=2))

if __name__ == "__main__":
    index()
