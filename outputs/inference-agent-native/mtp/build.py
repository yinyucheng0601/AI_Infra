from hashlib import sha256
from pathlib import Path
import json
import re


HERE = Path(__file__).resolve().parent
WORKSPACE = HERE.parents[2]
RESEARCH = WORKSPACE / "ai-infra-research"
SPATIAL = RESEARCH / "methods/design-spatial-systems-ui/assets"
SHARED_GLASS = SPATIAL / "liquid-glass-controls"
NAV = RESEARCH / "patterns/sequence-navigation"
GLYPHS = RESEARCH / "reports/llm-compute/diagram-legend-library/visual-system.js"
REFERENCE = RESEARCH / "prototypes/compute-investigation-trial/spatial.html"


def main():
    impl = {
        "TOKENS": SPATIAL / "design-tokens.css",
        "GLASS_CSS": SHARED_GLASS / "liquid-glass.css",
        "GLASS_JS": SHARED_GLASS / "liquid-glass.js",
        "NAV_CSS": NAV / "navigation.css",
        "NAV_JS": NAV / "navigation.js",
        "GLYPHS": GLYPHS,
        "PAGE_CSS": HERE / "workbench.css",
        "APP": HERE / "workbench.js",
        "EVIDENCE": HERE / "evidence-graph.json",
    }
    source = REFERENCE.read_text()
    top_actions = "".join(
        re.search(r'<button[^>]*id="' + name + r'"[^>]*>.*?</button>', source).group()
        for name in ("evidenceToggle", "infoToggle")
    )
    page = (HERE / "page.html").read_text().replace("<!--__REFERENCE_TOP_ACTIONS__-->", top_actions)
    for key, path in impl.items():
        page = page.replace("/*__" + key + "__*/", path.read_text().replace("</script", r"<\/script") if key == "EVIDENCE" else path.read_text())
    (HERE / "index.html").write_text(page)
    assets = {
        key: {"path": str(path.relative_to(WORKSPACE)),
              "sha256": sha256(path.read_bytes()).hexdigest()}
        for key, path in {**impl, "REFERENCE_TOP_ACTIONS": REFERENCE}.items()
    }
    manifest = {
        "artifact": "index.html",
        "axis": "generated token index (zero-based) and top-k rank",
        "pattern": "sequence-navigation stage variant",
        "officialGlyph": "relation-mapping marker from VisualSystem.wrap",
        "license": "THIRD-PARTY-LICENSE.txt",
        "fixture": "authorization_code_255",
        "sourceRevisions": json.loads(impl["EVIDENCE"].read_text())["scope"],
        "sourceFiles": assets
    }
    (HERE / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (HERE / "THIRD-PARTY-LICENSE.txt").write_text((SHARED_GLASS / "LICENSE").read_text())


if __name__ == "__main__":
    main()
