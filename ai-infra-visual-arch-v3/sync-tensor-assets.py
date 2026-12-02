"""Refresh Tensor consumers already packaged with the presentation's Pattern gallery."""
from pathlib import Path
import shutil

DECK = Path(__file__).resolve().parent
LIBRARY = DECK.parent / "ai-infra-research"
PATTERN_ASSETS = (
    "patterns/npu-memory-atlas/variants/index_comm.html",
    "patterns/npu-memory-atlas/variants/index_comm/approved-glyphs.js",
    "patterns/npu-memory-atlas/variants/index_training.html",
    "patterns/npu-memory-atlas/variants/index_training/full-graph-source.js",
    "patterns/npu-memory-atlas/variants/index_training/stack-face-source.js",
    "patterns/npu-memory-atlas/variants/index_training/stack-face-source.css",
    "patterns/reduction-memory-inspector/index.html",
    "patterns/rmsnorm-residency-reuse/index.html",
    "patterns/rmsnorm-residency-reuse/fused-add.html",
    "patterns/rmsnorm-residency-reuse/layer-norm-v4.html",
    "patterns/rmsnorm-residency-reuse/manifest.json",
    "patterns/paged-attention-graph/Design/Toolkit Studio/graph-style-preview.html",
    "patterns/paged-attention-graph/Design/Toolkit Studio/js/studio-graph-legend-skin.js",
    "patterns/paged-attention-graph/Design/Toolkit Studio/styles/graph-style-preview.css",
)
GLYPH_ROOT = "reports/llm-compute/diagram-legend-library"


def copy_asset(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, target)


def sync():
    assets = DECK / "assets"
    pattern_pack = assets / "pattern-library"
    for name in PATTERN_ASSETS:
        # The deck has its own curated subset. Match the entries it ships.
        if (pattern_pack / name).is_file():
            copy_asset(LIBRARY / name, pattern_pack / name)
    glyph_library = assets / "glyph-library"
    for name in ("index.html", "tensor-role-glyph.js", "filled-tensor-preview.html"):
        copy_asset(LIBRARY / GLYPH_ROOT / name, glyph_library / name)
    copy_asset(LIBRARY / GLYPH_ROOT / "tensor-role-glyph.js",
               pattern_pack / GLYPH_ROOT / "tensor-role-glyph.js")

    distribution = DECK / "ppt" / "assets"
    live = assets / "layer-live"
    if (distribution / "layer-live").is_dir():
        for source in live.rglob("*"):
            if source.is_file():
                copy_asset(source, distribution / "layer-live" / source.relative_to(live))
    if (distribution / "glyph-library").is_dir():
        for name in ("index.html", "tensor-role-glyph.js", "filled-tensor-preview.html"):
            copy_asset(glyph_library / name, distribution / "glyph-library" / name)
    faces = assets / "layer-faces"
    if (distribution / "layer-faces").is_dir():
        for source in sorted(faces.glob("layer-*.svg")):
            copy_asset(source, distribution / "layer-faces" / source.name)
    # Keep the deployable Slidev entry on its current release and update its inline face.
    current_release = DECK / "ppt"
    face = (faces / "layer-18.svg").read_text().strip()
    # The checked-in production runtime still locates the Query panel by this class.
    face = face.replace('class="ai-role-outline"', 'class="ai-role-outline tensor-outline"')
    for scene in (current_release / "scenes/layers.html",
                  distribution / "fixture-B9F_Xgv_.js"):
        if scene.is_file():
            content = scene.read_text()
            start = content.index("<svg ", content.index('class="layer-plane selected-plane"'))
            end = content.index("</div>", start)
            scene.write_text(content[:start] + face + content[end:])
    bundled_patterns = distribution / "pattern-library"
    if bundled_patterns.is_dir():
        for name in PATTERN_ASSETS:
            if (bundled_patterns / name).is_file():
                copy_asset(LIBRARY / name, bundled_patterns / name)
        copy_asset(LIBRARY / GLYPH_ROOT / "tensor-role-glyph.js",
                   bundled_patterns / GLYPH_ROOT / "tensor-role-glyph.js")


if __name__ == "__main__":
    sync()
