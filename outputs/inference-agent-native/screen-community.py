"""Route captured community records to investigation topics using title and body."""
import json
import re
from collections import Counter
from itertools import groupby
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RULES = {
    "request-placement": r"\b(?:DPLB|admission|load balanc\w*|preempt\w*)\b|负载均衡|抢占",
    "cache-state": r"\b(?:kv[-_ ]?cache|prefix[-_ ]?cache|cache tiering)\b|前缀缓存",
    "speculative-decoding": r"\b(?:MTP|DSpark|speculative decod\w*)\b|投机解码",
    "precision-validation": r"\b(?:golden(?: reference)?|precision gate|accuracy regression|outlier budget|numerical drift|tolerance)\b|精度|正确性",
    "profiling": r"\b(?:TTFT|TPOT|DFX|profiling|traceview|swimlane|critical path)\b|性能分析|泳道",
    "compiler-runtime": r"\b(?:TWAIT|TaskGraph|scheduler|IR trace|allocate memory|insert[-_ ]sync)\b|调度|同步",
    "deployment-communication": r"\b(?:prefill[-/ ]decode|all[-_ ]to[-_ ]all|collective|DP[0-9]+|TP rank)\b|集群|部署",
    "model-operator-layout": r"\b(?:deepseek|Qwen|tiling|tensor layout|tile_shape|MoE)\b|算子|张量布局",
}
RULES = {label: re.compile(pattern, re.IGNORECASE) for label, pattern in RULES.items()}
# Exclude narrowly specified documentation/metadata maintenance titles with an empty body.
ADMIN_TITLE = re.compile(r"(?:chore[:(] *)?(?:bump (?:actions/\S+|dependabot)|fix (?:a )?typos?|update copyright|update license)\b", re.I)

def route(row, record):
    body = record.get("body")
    title = record["title"]
    matches = {}
    for name, rule in RULES.items():
        match = rule.search(title)
        if match:
            matches[name] = {"field": "title", "start": match.start(), "end": match.end(), "text": match.group()}
        elif body and (match := rule.search(body)):
            matches[name] = {"field": "body", "start": match.start(), "end": match.end(), "text": match.group()}
    if matches:
        status, reason = "candidate", "Matched investigation vocabulary"
    elif not (body or "").strip() and ADMIN_TITLE.fullmatch(title.strip()):
        status, reason = "excluded", "Explicit administrative title and no body"
    else:
        status, reason = "unresolved", "No routing term identified; requires contextual review"
    return {**row, "body_present": bool((body or "").strip()), "screening_status": status,
            "screening_reason": reason, "matches": matches}

def main():
    index = json.loads((ROOT / "community-index.json").read_text())
    records = []
    for source, group in groupby(index["records"], key=lambda row: row["source"]):
        pages = json.loads((ROOT / source).read_text())
        for row in group:
            original = pages[row["page"] - 1][row["row"]]
            assert original["number"] == row["number"] and original["html_url"] == row["url"]
            records.append(route(row, original))
    assert len(records) == len(index["records"])
    totals = Counter(row["screening_status"] for row in records)
    result = {
        "scope": "First-pass lexical screening of captured titles and bodies; relevance adjudication and case deep reading remain separate.",
        "created_at_cutoff": index["created_at_cutoff"],
        "records_read": len(records),
        "records_with_body": sum(row["body_present"] for row in records),
        "body_only_candidates": sum(bool(row["matches"]) and all(m["field"] == "body" for m in row["matches"].values()) for row in records),
        "counts": totals,
        "records": records,
    }
    (ROOT / "community-content-screening.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print({key:value for key,value in result.items() if key!="records"})

if __name__ == "__main__":
    main()
