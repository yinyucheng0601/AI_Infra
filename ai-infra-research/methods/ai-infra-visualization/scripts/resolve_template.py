"""Resolve templates whose instances appear in the active AI Infra Pattern catalog."""
import argparse
import json
from pathlib import Path


def resolve_file(library, base, relative):
    if not isinstance(relative, str) or not relative or Path(relative).is_absolute():
        raise ValueError(f"Expected a relative file path: {relative!r}")
    file = (base / relative).resolve()
    if not file.is_relative_to(library) or not file.is_file():
        raise ValueError(f"Missing or out-of-library file: {relative}")
    return file


def catalog_instance(library, asset, examples):
    catalog_entry = resolve_file(library, library, asset["content"])
    entry = catalog_entry
    if "templateEntry" in asset:
        if catalog_entry.suffix != ".md":
            raise ValueError(f"Only a Markdown catalog entry can declare templateEntry: {asset['id']}")
        entry = resolve_file(library, library, asset["templateEntry"])
    if not any(example["entry"] == str(entry) for example in examples):
        raise ValueError(f"Catalog entry missing from registered examples: {asset['id']}")
    return {"assetId": asset["id"], "catalogEntry": str(catalog_entry), "entry": str(entry)}


def catalog_entries(library, assets):
    """Map exact runnable paths to their cards, including grouped entries and Markdown redirects."""
    entries = {}
    for asset in assets:
        primary = resolve_file(library, library, asset.get("templateEntry", asset["content"]))
        entries[primary] = {"assetId": asset["id"], "label": asset["title"]}
        for item in asset.get("entries", []):
            path = resolve_file(library, library, item["content"])
            entries[path] = {
                "assetId": asset["id"], "label": item["label"],
                "description": item["description"], "params": item.get("params", {}),
            }
    return entries


def registrations(library, catalog=None, *, include_unlisted=False):
    """The catalog validator also checks archived metadata and non-catalog test fixtures."""
    if catalog is None:
        catalog = json.loads((library / "catalog/assets.json").read_text())
    assets = [asset for asset in catalog["assets"]
              if include_unlisted or asset.get("status") in ("reviewed", "validated")]
    aliases = {}
    for asset in assets:
        if "templateRef" in asset:
            aliases.setdefault(asset["templateRef"], []).append(asset)
    templates = {}
    for asset in assets:
        if "templateManifest" not in asset:
            continue
        manifest_path = resolve_file(library, library, asset["templateManifest"])
        manifest = json.loads(manifest_path.read_text())
        template = manifest["template"]
        template_id = template["id"]
        if asset["type"] != "pattern" or manifest["id"] != asset["id"] or template_id in templates:
            raise ValueError(f"Invalid or duplicate template registration: {asset['id']}")
        base = manifest_path.parent
        contract = resolve_file(library, base, manifest["usageContract"])
        catalog_contracts = asset["integrationResources"]["usageContract"]
        if contract.relative_to(library).as_posix() not in catalog_contracts:
            raise ValueError(f"Contract differs from catalog: {template_id}")
        entry = resolve_file(library, base, template.get("entry") or manifest["entry"])
        binding = resolve_file(library, base, template["binding"])
        listed = catalog_entries(library, [asset, *aliases.get(template_id, [])])
        examples = []
        for instance in template["instances"]:
            # A manifest may include experiments absent from a checkout of the curated demos.
            card = listed.get((base / instance["entry"]).resolve())
            if not card and not include_unlisted:
                continue
            examples.append({
                **(card or {}),
                "entry": str(resolve_file(library, base, instance["entry"])),
                "data": str(resolve_file(library, base, instance["data"])),
            })
        for instance in examples:
            if not Path(instance["entry"]).suffix == ".html":
                raise ValueError(f"Expected a browser entry: {instance['entry']}")
        if entry.suffix != ".html" or not examples or not template["input"]:
            raise ValueError(f"Missing browser entry, input or runnable example: {template_id}")
        bound = {example["entry"] for example in examples}
        templates[template_id] = {
            "id": template_id,
            "assetId": asset["id"],
            "contract": str(contract),
            "manifest": str(manifest_path),
            "entry": str(entry),
            "input": template["input"],
            "binding": str(binding),
            "instances": examples,
            # Some cards also link to independent demos with their own launch parameters.
            "referencePages": [dict(card, entry=str(path)) for path, card in listed.items()
                               if str(path) not in bound],
            "catalogInstances": [catalog_instance(library, asset, examples)],
        }
    for asset in assets:
        if "templateRef" not in asset:
            if "templateEntry" in asset and "templateManifest" not in asset:
                raise ValueError(f"templateEntry requires a template registration: {asset['id']}")
            continue
        template = templates.get(asset["templateRef"])
        if asset["type"] != "pattern" or "templateManifest" in asset or template is None:
            raise ValueError(f"Invalid template reference: {asset['id']}")
        template["catalogInstances"].append(catalog_instance(library, asset, template["instances"]))
    return templates


def resolve_asset(templates, asset_id):
    for template in templates.values():
        for instance in template["catalogInstances"]:
            if instance["assetId"] == asset_id:
                entry = instance["entry"]
                example = next(example for example in template["instances"] if example["entry"] == entry)
                return {
                    **template,
                    "familyAssetId": template["assetId"],
                    "familyEntry": template["entry"],
                    "assetId": asset_id,
                    "entry": entry,
                    "selectedInstance": {**example, **instance},
                }
    raise ValueError(f"No active catalog template for asset: {asset_id}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    lookup = parser.add_mutually_exclusive_group()
    lookup.add_argument("template_id", nargs="?", help="template family ID; omit to list registrations")
    lookup.add_argument("--asset", help="catalog Pattern ID; includes the exact registered instance")
    parser.add_argument("--library", type=Path, default=Path.cwd(),
                        help="AI_Infra or ai-infra-research checkout")
    args = parser.parse_args()
    library = args.library.resolve()
    if not (library / "catalog/assets.json").is_file():
        library = library / "ai-infra-research"
    try:
        templates = registrations(library)
        if args.asset:
            result = resolve_asset(templates, args.asset)
        elif args.template_id:
            result = templates[args.template_id]
        else:
            result = list(templates.values())
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.exit(1, f"Template lookup failed: {error}. Check the library checkout and registration.\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
