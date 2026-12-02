"""Capture public GitHub repository and community records for coverage review."""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

root = Path(__file__).resolve().parent
started = datetime.now(timezone.utc).isoformat()
pinned = {row["repo"]: row["revision"] for row in json.loads((root / "research-manifest.json").read_text())["repositories"]}

def api(endpoint):
    result = subprocess.run(
        ["rtk", "gh", "api", "--paginate", "--slurp", endpoint],
        check=True, text=True, capture_output=True,
    )
    return json.loads(result.stdout)

def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")
    temp.replace(path)

def capture(repo):
    full = repo["full_name"]
    head = f"repos/{full}"
    item = {key: repo[key] for key in (
        "full_name", "default_branch", "archived", "fork", "html_url", "description"
    )}
    item.update(coverage={}, gaps={})
    for name, endpoint in {
        "revision": f"{head}/commits/{pinned.get(full, repo['default_branch'])}",
        "tree": f"{head}/git/trees/{repo['default_branch']}?recursive=1",
        "issues": f"{head}/issues?state=all&per_page=100",
        "pulls": f"{head}/pulls?state=all&per_page=100",
        "comments": f"{head}/issues/comments?per_page=100",
        "inline-review-comments": f"{head}/pulls/comments?per_page=100",
    }.items():
        if name == "tree" and item.get("revision"):
            endpoint = f"{head}/git/trees/{item['revision']}?recursive=1"
        try:
            pages = api(endpoint)
        except subprocess.CalledProcessError as exc:
            item["gaps"][name] = exc.stderr.strip()
            continue
        save(root / "source" / repo["name"] / f"{name}.json", pages)
        counts = [len(page) if isinstance(page, list) else 1 for page in pages]
        item["coverage"][name] = dict(endpoint=endpoint, page_counts=counts, count=sum(counts))
        if name == "revision":
            item["revision"] = pages[0]["sha"]
        if name == "tree" and pages[0].get("truncated"):
            item["gaps"]["tree"] = "Recursive tree truncated by GitHub"
    save(root / "source" / repo["name"] / "capture.json", item)
    return item

repos = [repo for page in api("orgs/hw-native-sys/repos?type=public&per_page=100") for repo in page]
save(root / "repository-index.json", {"started_at": started, "repositories": repos})
with ThreadPoolExecutor(max_workers=4) as pool:
    captures = list(pool.map(capture, repos))
save(root / "community-capture-manifest.json", {
    "started_at": started,
    "finished_at": datetime.now(timezone.utc).isoformat(),
    "repositories": captures,
    "scope": "Public organization repositories as listed by GitHub at capture start",
})
