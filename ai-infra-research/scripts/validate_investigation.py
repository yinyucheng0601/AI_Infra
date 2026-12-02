"""Validate workflow distribution and local references, not model behavior or browser layout."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json
import re
import posixpath
from runpy import run_path
import subprocess
import sys
from package_investigation import (
    ENGINEERING, ROOT, SKILLS, distribution_files, is_sibling_skill_entry, standalone_references,
)


def validate_archive_links(archive, *, standalone_skill=None):
    files = set(archive.namelist())
    assert len(files) == len(archive.namelist()), "duplicate archive entries"
    if standalone_skill:
        assert {name for name in files if name.endswith("/SKILL.md")} == {
            f"{standalone_skill}/SKILL.md"
        }, standalone_skill
    for name in files:
        if not (name.endswith("/SKILL.md") or "/references/" in name and name.endswith(".md")):
            continue
        for target in re.findall(r"\]\(([^)]+)\)", archive.read(name).decode()):
            target = target.split("#")[0]
            if target and "://" not in target:
                resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
                if standalone_skill and is_sibling_skill_entry(Path(resolved), standalone_skill):
                    assert (ROOT / "methods" / resolved).is_file(), (name, target)
                else:
                    assert resolved in files, (name, target)

for name in SKILLS:
    folder = ROOT / "methods" / name
    entry = (folder / "SKILL.md").read_text()
    assert entry.startswith("---\nname: " + name + "\n"), name
    for doc in [folder / "SKILL.md", *sorted((folder / "references").glob("*.md"))]:
        for target in re.findall(r"\]\(([^)]+)\)", doc.read_text()):
            target = target.split("#")[0]
            if target and "://" not in target:
                assert (doc.parent / target).exists(), (doc, target)
    with ZipFile(ROOT / "methods" / (name + ".zip")) as archive:
        validate_archive_links(archive, standalone_skill=name)
        assert name + "/SKILL.md" in archive.namelist(), name
        expected = set()
        for file in distribution_files(folder):
            target = str(Path(name) / file.relative_to(folder))
            expected.add(target)
            assert archive.read(target) == file.read_bytes(), file
        for source, target in standalone_references(folder):
            expected.add(str(target))
            assert archive.read(str(target)) == source.read_bytes(), target
        assert set(archive.namelist()) == expected, name
with ZipFile(ROOT / "methods/ai-infra-visualization-workflow.zip") as archive:
    validate_archive_links(archive)
    assert {n.split("/")[0] for n in archive.namelist()} == set(SKILLS)
    expected = set()
    for name in SKILLS:
        folder = ROOT / "methods" / name
        for file in distribution_files(folder):
            target = str(Path(name) / file.relative_to(folder))
            expected.add(target)
            assert archive.read(target) == file.read_bytes(), file
    assert set(archive.namelist()) == expected
subprocess.run([
    sys.executable, str(ROOT / "methods/ai-infra-visualization" / ENGINEERING / "scripts/validate_package.py"),
], check=True)
catalog = json.loads((ROOT / "catalog/assets.json").read_text())
skill = ROOT / "methods/ai-infra-visualization"
resolver = run_path(str(skill / "scripts/resolve_template.py"))
templates = resolver["registrations"](ROOT, catalog)
route_doc = (skill / "references/pattern-routing.md").read_text()
routed = re.findall(r"^\| `([a-z0-9-]+)` \|", route_doc, re.MULTILINE)
assert len(routed) == len(set(routed)), "Duplicate Skill template route"
assert set(routed) == set(templates), {"missing": set(templates) - set(routed), "stale": set(routed) - set(templates)}
for asset in catalog["assets"]:
    if "templateManifest" not in asset and "templateRef" not in asset:
        continue
    resolved = resolver["resolve_asset"](templates, asset["id"])
    selected = resolved["selectedInstance"]
    if "templateRef" in asset:
        assert resolved["id"] == asset["templateRef"], asset["id"]
    else:
        assert resolved["familyAssetId"] == asset["id"], asset["id"]
    assert selected["assetId"] == asset["id"], asset["id"]
    assert resolved["assetId"] == selected["assetId"], asset["id"]
    assert Path(selected["entry"]) == (ROOT / asset.get("templateEntry", asset["content"])).resolve(), asset["id"]
    assert resolved["entry"] == selected["entry"], asset["id"]
    assert resolved["familyEntry"] == templates[resolved["id"]]["entry"], asset["id"]
    assert resolved["familyAssetId"] == templates[resolved["id"]]["assetId"], asset["id"]
    assert Path(selected["data"]).is_file(), asset["id"]
base = ROOT / "methods/ai-infra-glyphs/assets"
for item in json.loads((base / "source-manifest.json").read_text())["files"]:
    raw = (base / item["file"]).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == item["sha256"]
    assert raw == (ROOT / item["source"]).read_bytes(), item["source"]
for asset in catalog["assets"]:
    if asset.get("type") != "method":
        continue
    for source in asset.get("sources", []):
        if source.get("repository") == "ai-infra":
            target = ROOT.parent / source["path"]
            assert target.is_file(), source["path"]
            assert hashlib.sha256(target.read_bytes()).hexdigest() == source["sha256"], (asset["id"], source["path"])
print(f"PASS: six Skill references, standalone/bundle byte equality, {len(routed)} Skill template routes, exact Pattern entry lookup, formal glyph & catalog method hashes")
print("Not covered: skill routing in a new agent task, rendered UI, cross-operator mapping")
