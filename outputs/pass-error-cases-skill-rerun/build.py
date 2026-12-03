"""Build the CP-01 trial from the pinned offline snapshot and formal Tensor renderer."""
from hashlib import sha256
from pathlib import Path
from subprocess import check_output

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1] / "ai-infra-research"
SOURCE = ROOT / "patterns/pass-error-cases/index.html"
BASELINE_REVISION = "dd19acd9392387c188ba47f162b18aca289de3d9"
GLYPH = ROOT / "reports/llm-compute/diagram-legend-library/tensor-role-glyph.js"
EXPECTED_SNAPSHOT = "088db958199061fe31781c68a5c15905e1d88272a9e101399b5d8433466dcdf3"

raw = check_output(
    ["git", "show", f"{BASELINE_REVISION}:{SOURCE.relative_to(ROOT.parent).as_posix()}"],
    cwd=ROOT.parent,
)
if sha256(raw).hexdigest() != EXPECTED_SNAPSHOT:
    raise RuntimeError("CP-01 artifact changed. Verify Tensor call site before rebinding.")
html = raw.decode("utf-8")
start = html.index('h.jsxs("svg",{className:"tile-plate",viewBox:')
end = html.index(',e.semanticKind==="tensor_value"', start)
html = html[:start] + (
    'h.jsx("div",{className:"cp01-formal-tensor",'
    'dangerouslySetInnerHTML:{__html:window.PtoTensorRoleGlyph.render({'
    'variant:"tensor",id:e.id,label:e.label,metadata:r,color:n,width:a,height:p'
    '})}})'
) + html[end:]

styles = """
@media (min-width: 1000px) {
  .focus-heading { width:min(600px, 54vw); }
  .focus-title h1 { max-width:none; font-size:clamp(28px, 2.5vw, 40px); }
}
.cp01-formal-tensor { width:100%; height:100%; pointer-events:none; }
.cp01-formal-tensor .ai-role-tensor { display:block; width:100%; height:100%; }
.tensor-glyph.is-selected:has(.cp01-formal-tensor) {
  border:0 !important; box-shadow:none !important;
}
.tensor-glyph.is-selected > .cp01-formal-tensor .ai-role-outline {
  fill:#fff; fill-opacity:1; stroke:none;
}
.tensor-glyph.is-selected > .cp01-formal-tensor .data-tile { fill:#e5e5e5; }
"""
renderer = GLYPH.read_text(encoding="utf-8")
html = html.replace("</head>", f"<style>{styles}</style><script>{renderer}</script></head>", 1)
(HERE / "index.html").write_bytes(html.encode("utf-8"))
print(f"Formal Tensor renderer SHA256: {sha256(GLYPH.read_bytes()).hexdigest()}")
