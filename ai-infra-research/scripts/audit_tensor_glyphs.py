"""List candidate Tensor renderers and CSS overrides for migration review."""
import argparse
from functools import cache
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
RULES = {
    "renderer": re.compile(r"\bfunction\s+(?:[\w$]*(?:tensor|cache)Glyph|tensor|tensorNode|dataTiles|appendCacheGlyph)\b", re.I),
    "shared call": re.compile(r"\bPtoTensorRoleGlyph\b|data-tensor-variant"),
    "style": re.compile(r"\.(?:ai-role-tensor|ai-role-outline|tensor-outline|data-tile|tensor-node|legend-matrix|cache-dot)\b"),
    "canvas candidate": re.compile(r"\b(?:draw|paint|render)(?:Tensor|KVCache|TensorGrid)\b"),
}


MIGRATED = (
    "layer_stack/layer-front.js",
    "ai-infra-research/patterns/model-architecture-qwen3-14b/decorate.js",
    "ai-infra-research/patterns/model-architecture-v4/vendor/patterns/model-architecture-v4/pattern.js",
    "ai-infra-research/patterns/model-architecture-v41/vendor/patterns/model-architecture-v41/decorate.js",
    "ai-infra-research/reports/deepinfer-system-20261021/v2-visuals.js",
    "ai-infra-research/reports/llm-compute/deepinfer-performance-atlas-v2.html",
    "ai-infra-research/patterns/training-graph/canonical.js",
    "ai-infra-research/patterns/npu-memory-atlas/variants/index_training/full-graph-source.js",
    "ai-infra-research/patterns/npu-memory-atlas/variants/index_comm/approved-glyphs.js",
    "layer_stack/layer-stack-face.js",
    "ai-infra-research/patterns/paged-attention-graph/Design/Toolkit Studio/js/studio-graph-legend-skin.js",
    "ai-infra-research/patterns/npu-memory-atlas/variants/index_training/stack-face-source.js",
    "ai-infra-research/reports/llm-compute/training-parallel-communication-v1.html",
    "ai-infra-research/prototypes/logsumexp-case5/index.html",
    "ai-infra-research/patterns/reduction-memory-inspector/index.html",
    "ai-infra-research/patterns/rmsnorm-residency-reuse/index.html",
    "ai-infra-research/patterns/rmsnorm-residency-reuse/fused-add.html",
    "ai-infra-research/patterns/rmsnorm-residency-reuse/layer-norm-v4.html",
)
LEGACY = re.compile(r"function matrix\(x,y,w,h,color,seed|opacity=\$\{(?:strong\?\.32|opacity)\}|\bfunction dataTiles\(x,y,w,h,color")
CALL = re.compile(r"(?:(?:PtoTensorRoleGlyph|roleGlyph)\.render|renderTensor)\(\{\s*variant:\s*([^,\n]+)")
VARIANT = re.compile(r"""['"]([^'"]+)['"]""")
STYLE_OVERRIDE = re.compile(
    r"(?P<selector>[^{}]*\.(?:data-tile|ai-role-outline)[^{}]*)\{"
    r"(?P<rules>[^{}]*(?:fill|opacity|stroke|width|height)\s*:[^{}]*)\}"
)
STYLE_HOSTS = (
    "layer_stack/canvas-layout.css",
    "layer_stack/layer-stack-face.css",
    "ai-infra-research/prototypes/layernorm-v4-950/page.html",
    "ai-infra-research/patterns/paged-attention-graph/Design/Toolkit Studio/styles/graph-style-preview.css",
)


def check_migrated():
    failures = []
    for name in MIGRATED:
        source = (ROOT / name).read_text()
        legacy = LEGACY.search(source)
        if legacy:
            failures.append(f"{name}:{source.count(chr(10), 0, legacy.start()) + 1}: legacy Tensor renderer returned")
        calls = list(CALL.finditer(source))
        if not calls:
            failures.append(f"{name}: missing explicit canonical Tensor call")
        for match in calls:
            variants = VARIANT.findall(match[1])
            if not variants or set(variants) - {"tensor", "kv-cache"}:
                failures.append(f"{name}:{source.count(chr(10), 0, match.start()) + 1}: invalid variant {match[1]}")
    for name in STYLE_HOSTS:
        source = (ROOT / name).read_text()
        for match in STYLE_OVERRIDE.finditer(source):
            selector = match["selector"].strip()
            if '.is-selected' not in selector and '[aria-pressed="true"]' not in selector:
                failures.append(f"{name}:{source.count(chr(10), 0, match.start('rules')) + 1}: host overrides Tensor geometry or color")
    for name in sorted(release_modules()):
        if not Path(name).name.startswith("fixture-"):
            continue
        source = (ROOT / name).read_text()
        if '<rect class="tensor-outline"' in source:
            failures.append(f"{name}: reachable release fixture contains an old Tensor outline")
    return failures


def require_migrated():
    failures = check_migrated()
    if failures:
        raise SystemExit("\n".join(failures))


GENERATED_FROM = {
    "ai-infra-research/patterns/training-graph/training-demo.html": "ai-infra-research/patterns/training-graph/build-offline.py",
    "ai-infra-research/skills.html": "ai-infra-research/scripts/build.py",
    "ai-infra-visual-arch-v3/index.html": "ai-infra-visual-arch-v3/build.py",
    "ai-infra-research/reports/llm-compute/deepinfer-performance-atlas-v2.html": "ai-infra-research/reports/deepinfer-system-20261021/build_v2.py",
    "ai-infra-research/reports/llm-compute/diagram-legend-library/index.html": "ai-infra-research/reports/llm-compute/diagram-legend-library/build.cjs",
    "ai-infra-research/prototypes/logsumexp-case5/index.html": "ai-infra-research/prototypes/logsumexp-case5/build.py",
}
for prototype, entry in (
    ("rmsnorm-performance-investigation", "index.html"),
    ("fused-add-rmsnorm-independent", "fused-add.html"),
    ("layernorm-v4-950", "layer-norm-v4.html"),
):
    base = f"ai-infra-research/prototypes/{prototype}/"
    GENERATED_FROM[base + "index.html"] = base + "build.py"
    GENERATED_FROM["ai-infra-research/patterns/rmsnorm-residency-reuse/" + entry] = base + "index.html"


REVIEWED_CONSUMERS = {
    "ai-infra-research/methods/llm-compute-diagrams/assets/approved-legend-library.html": "Bundled source-reference snapshot; new Tensor calls use the renderer in the same Skill package.",
    "ai-infra-research/methods/llm-compute-diagrams/assets/keynote-light/legend-library.html": "Approved Keynote snapshot with its own palette and source manifest.",
    "ai-infra-research/patterns/npu-memory-atlas/variants/index_comm/compute-graph.js": "Delegates ordinary Tensor and explicit partition rendering to approved-glyphs.js.",
    "ai-infra-research/patterns/npu-memory-atlas/variants/index_comm/rank-workbench.css": "Style hook for explicit tensor partitions, separate from the shared role glyph.",
    "ai-infra-research/reports/llm-compute/llm-inference-dense-to-clusters-v1.html": "Uses canonical renderer through an explicit tensor/cache dispatcher, verified in Chromium.",
    "ai-infra-visual-arch-v3/launch.js": "Anchors Query links to the canonical panel; does not paint the Tensor.",
    "ai-infra-visual-arch-v3/presentation/scene-runtime.js": "Anchors Query links to the canonical panel; does not paint the Tensor.",
    "ai-infra-visual-arch-v3/presentation/scenes/layers.html": "Contains generated L18 SVG and references the updated layer-faces assets.",
}
LIBRARY = "ai-infra-research/reports/llm-compute/diagram-legend-library/"
for name in ("build.cjs", "filled-tensor-preview.html", "logic-refined.cjs", "tensor-role-glyph.js", "validate.cjs"):
    REVIEWED_CONSUMERS[LIBRARY + name] = "Formal renderer, generated reference, or its validation."
PPT = "ai-infra-visual-arch-v3/ppt"
RELEASE_PREFIX = "/AI_Infra/" + PPT + "/"
RELEASE_MODULE = re.compile(r"""['"`]((?:\.\./|\./|assets/|/AI_Infra/)[^'"`\s]+?\.js)(?:\?[^'"`]*)?['"`]""")


@cache
def release_modules():
    distribution = (ROOT / PPT).resolve()
    pending = [distribution / "index.html"]
    seen = set()
    while pending:
        file = pending.pop().resolve()
        if file in seen or not file.is_relative_to(distribution) or not file.is_file():
            continue
        seen.add(file)
        for ref in RELEASE_MODULE.findall(file.read_text()):
            if ref.startswith(RELEASE_PREFIX):
                pending.append(distribution / ref.removeprefix(RELEASE_PREFIX))
            elif ref.startswith("assets/"):
                pending.append(distribution / ref)
            elif ref.startswith(("./", "../")):
                pending.append(file.parent / ref)
    return {file.relative_to(ROOT).as_posix() for file in seen}



def disposition(name):
    if name in GENERATED_FROM:
        return {"status": "generated", "source": GENERATED_FROM[name]}
    if name in MIGRATED:
        return {"status": "migrated"}
    if name in {
        "ai-infra-research/methods/llm-compute-diagrams/assets/filled-tensor-preview.html",
        "ai-infra-research/methods/llm-compute-diagrams/assets/tensor-role-glyph.js",
    }:
        source = LIBRARY + Path(name).name
        if (ROOT / source).read_bytes() == (ROOT / name).read_bytes():
            return {"status": "generated", "source": source}
    if name in {
        "ai-infra-visual-arch-v3/ppt/scenes/layers.html",
        "ai-infra-visual-arch-v3/ppt/assets/fixture-B9F_Xgv_.js",
    } and 'class="ai-role-outline tensor-outline"' in (ROOT / name).read_text():
        return {"status": "generated", "source": "ai-infra-visual-arch-v3/sync-tensor-assets.py",
                "note": "Current release uses a compatibility selector for the canonical Query panel."}
    if name in REVIEWED_CONSUMERS:
        return {"status": "reviewed", "note": REVIEWED_CONSUMERS[name]}
    if Path(name).name.startswith(("verify", "audit")) and Path(name).suffix == ".cjs":
        return {"status": "verification helper"}
    if name in STYLE_HOSTS:
        return {"status": "guarded host styles"}
    if "/history/" in name or name.endswith("inference-layer-stack-before-ablation.html"):
        return {"status": "historical comparison"}
    if name.startswith("ai-infra-visual-arch-v3/assets/layer-live/"):
        original = Path(name).relative_to("ai-infra-visual-arch-v3/assets/layer-live")
        return {"status": "generated", "source": "ai-infra-visual-arch-v3/sync-layer-live.py", "asset": str(original)}
    if name.startswith("ai-infra-research/methods/ai-infra-glyphs/assets/"):
        return {"status": "generated", "source": "ai-infra-research/scripts/package_investigation.py"}
    for pack, original in (
        ("ai-infra-visual-arch-v3/assets/pattern-library/", "ai-infra-research/"),
        ("ai-infra-visual-arch-v3/assets/glyph-library/", "ai-infra-research/reports/llm-compute/diagram-legend-library/"),
    ):
        if name.startswith(pack):
            candidate = original + name[len(pack):]
            source = ROOT / candidate
            if source.is_file() and source.read_bytes() == (ROOT / name).read_bytes():
                return {"status": "generated", "source": candidate}
            return {"status": "distribution copy to verify", "source": candidate}
    if name in {
        "ai-infra-research/reports/llm-compute/deepinfer-performance-atlas-v1.html",
        "ai-infra-visual-arch-v3/ablation.html",
        "ai-infra-visual-arch-v3/launch-ablation.js",
    } or re.search(r"DeepSeek-V4\.1-Architecture-Report-v[123]\.html$", name):
        return {"status": "historical comparison"}
    if name.startswith(PPT + "/"):
        candidate = name.replace("/ppt/", "/", 1)
        source = ROOT / candidate
        if source.is_file() and source.read_bytes() == (ROOT / name).read_bytes():
            return {"status": "generated", "source": candidate}
        is_chunk = Path(name).parent.as_posix() == PPT + "/assets" and Path(name).name.startswith(("fixture-", "scene-runtime-"))
        if is_chunk and name not in release_modules():
            return {"status": "unreferenced release module", "entry": PPT + "/index.html"}
        if is_chunk and Path(name).name.startswith("scene-runtime-") and "tensor-outline" in (ROOT / name).read_text():
            return {"status": "reviewed", "note": "Retained release selector, verified against the canonical Query panel in Chromium."}
        return {"status": "distribution copy to verify"}
    if name == "layer_stack/inference-layer-stack.html" or name == "layer_stack/inference-layer-stack.css":
        return {"status": "user-approved visual reference"}
    return {"status": "needs review"}


def scan():
    paths = subprocess.check_output(
        ["rtk", "git", "ls-files", "-z", "-c", "-o", "--exclude-standard"], cwd=ROOT
    ).decode().split("\0")
    for name in sorted(set(paths)):
        path = ROOT / name
        if path.suffix not in {".html", ".js", ".cjs", ".mjs", ".ts", ".css", ".vue", ".tsx", ".jsx"} or not path.is_file():
            continue
        source = path.read_text(errors="replace")
        findings = {}
        for kind, regex in RULES.items():
            matches = list(regex.finditer(source))
            if matches:
                findings[kind] = {
                    "count": len(matches),
                    "first_lines": sorted({source.count("\n", 0, match.start()) + 1 for match in matches[:8]}),
                }
        if findings:
            yield {"path": name, "candidates": findings, **disposition(name)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify-inventory", type=Path, metavar="JSON")
    args = parser.parse_args()
    if not any((args.check, args.output, args.verify_inventory)):
        parser.error("provide --output, --check, or --verify-inventory")
    if args.output or args.verify_inventory:
        records = list(scan())
        if args.output:
            args.output.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n")
            print(f"{len(records)} candidate files")
        if args.verify_inventory:
            recorded = json.loads(args.verify_inventory.read_text())
            old = {row["path"]: row for row in recorded}
            current = {row["path"]: row for row in records}
            changed = sorted(path for path in old.keys() | current.keys() if old.get(path) != current.get(path))
            if changed:
                raise SystemExit("Stale Tensor inventory entries:\n" + "\n".join(changed))
            pending = [row["path"] for row in records if row["status"] in {"needs review", "distribution copy to verify"}]
            if pending:
                raise SystemExit("Unresolved Tensor inventory entries:\n" + "\n".join(pending))
            print(f"PASS: {len(records)} current Tensor inventory entries have dispositions")
    if args.check:
        require_migrated()
        print(f"PASS: {len(MIGRATED)} migrated Tensor callers")
