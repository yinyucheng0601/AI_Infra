"""Refresh the Tensor renderer within the current offline architecture report."""
import base64
import json
from pathlib import Path
import re

REPORT = Path(__file__).resolve().parent
COMPUTE = REPORT.parent
LIBRARY = COMPUTE.parents[1]
BUNDLE = REPORT / "pattern-bundle.json"
PATTERN = LIBRARY / "patterns/model-architecture-v41/vendor/patterns/model-architecture-v41"


def main():
    previous = json.loads(BUNDLE.read_text())
    html = base64.b64decode(previous).decode()
    renderer = (COMPUTE / "diagram-legend-library/tensor-role-glyph.js").read_text()
    decorate = (PATTERN / "decorate.js").read_text()

    def replace(match):
        if "function decorateReportGraph" not in match[1]:
            return match[0]
        return "<script>\n" + renderer + "\n" + decorate + "\n</script>"

    refreshed = re.sub(r"<script[^>]*>(.*?)</script>", replace, html, flags=re.S)
    if refreshed.count("function decorateReportGraph") != 1 or refreshed.count("PtoTensorRoleGlyph=Object.freeze") != 1:
        raise ValueError("Expected exactly one offline graph decorator and Tensor renderer")
    encoded = base64.b64encode(refreshed.encode()).decode()
    outputs = {}
    for name in ("index.html", "DeepSeek-V4.1-Architecture-Report-v4.html"):
        path = REPORT / name
        report = path.read_text()
        if report.count(previous) != 1:
            raise ValueError(f"{name} does not contain the current architecture bundle")
        outputs[path] = report.replace(previous, encoded, 1)
    for path, report in outputs.items():
        path.write_text(report)
    BUNDLE.write_text(json.dumps(encoded) + "\n")


if __name__ == "__main__":
    main()
