"""Sync the Layer Stack dock to standalone HTML and existing deck bundles."""
import argparse
from pathlib import Path
import re

LAYER_STACK = Path(__file__).resolve().parents[1]
REPO = LAYER_STACK.parent
SOURCE = LAYER_STACK / "layer-neighbor-dock.js"
DECK = REPO / "ai-infra-visual-arch-v3"
POSITION = re.compile(r"function position\(l[^\n]*\{\n.*?\n\}", re.S)
PREVIEW = re.compile(r"^function previewLayer\(l\).*?$", re.M)
DOCK_BLOCK = re.compile(r"(?<=// BEGIN GENERATED NEIGHBOR DOCK\n).*?(?=// END GENERATED NEIGHBOR DOCK)", re.S)


def replace_once(pattern, text, replacement):
    result, count = pattern.subn(lambda _: replacement, text)
    if count != 1:
        raise ValueError(f"Expected one matching block for {pattern.pattern!r}, got {count}")
    return result


def sync(check):
    dock = SOURCE.read_text()
    standalone = LAYER_STACK / "pangu-layer-stack-standalone.html"
    outputs = {standalone: replace_once(DOCK_BLOCK, standalone.read_text(), dock)}
    canonical = LAYER_STACK / "pangu-layer-stack_2.html"
    canonical_html = canonical.read_text()
    position = POSITION.search(canonical_html).group()
    preview = PREVIEW.search(canonical_html).group()
    for folder in (DECK / "assets/layer-live", DECK / "ppt/assets/layer-live"):
        page = folder / canonical.name
        text = replace_once(POSITION, page.read_text(), position)
        text = replace_once(PREVIEW, text, preview)
        script = '<script src="layer-neighbor-dock.js"></script>'
        if script not in text:
            text = text.replace('<script src="layer-data.js">', script + '\n<script src="layer-data.js">', 1)
        if script not in text:
            raise ValueError(f"Missing layer script anchor: {page}")
        outputs[page] = text
        outputs[folder / SOURCE.name] = dock
    stale = [path for path, content in outputs.items() if not path.exists() or path.read_text() != content]
    if check and stale:
        raise SystemExit("Stale dock assets:\n" + "\n".join(str(path.relative_to(REPO)) for path in stale))
    for path in stale:
        path.write_text(outputs[path])
    print(f"Layer Stack dock synchronized across {len(outputs)} offline files")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    sync(parser.parse_args().check)
