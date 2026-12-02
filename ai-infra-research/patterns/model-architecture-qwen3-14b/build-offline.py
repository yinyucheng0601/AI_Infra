"""Validate the local Qwen3 snapshots and bind the CausalLM graph for offline use."""
import argparse
import hashlib
import json
from pathlib import Path


HERE = Path(__file__).resolve().parent
SOURCE = "modeling_qwen3.py"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def ref(symbol, start, end=None, path=SOURCE):
    return dict(path=path, symbol=symbol, line_start=start, line_end=end or start)


def walk(node):
    yield node
    for child in node.get("children", []):
        yield from walk(child)


def bind_attention(layer, config, edges):
    prefix = layer["id"] + "/attn"
    attention = next(node for node in layer["children"] if node["id"] == prefix)
    nodes = {node["id"][len(prefix) + 1:]: node for node in walk(attention)}
    q, kv, d = (config[key] for key in ("num_attention_heads", "num_key_value_heads", "head_dim"))
    ratio = q // kv
    cache = nodes["kv"]
    cache.update(stateType="cache", state_type="cache", presentation={"glyph": "kv-cache"})
    cache["attrs"].update(
        condition="past_key_value 存在时按 layer_idx 更新，否则传递当前 K/V",
        shape=f"2 × [B,{kv},S,{d}]",
    )
    cache["sourceRefs"] = [ref("Cache.update", 224, 227)]
    core = nodes["core"]
    repeat_ids = []
    for name, target, line in (("K", "qk", 154), ("V", "pv", 155)):
        node_id = prefix + "/core/repeat_" + name.lower()
        anchor = ref("eager_attention_forward · repeat_kv", line)
        repeat_ids.append(node_id)
        core["children"].insert(len(repeat_ids) - 1, {
            "id": node_id, "kind": "op", "label": f"Repeat {name} Heads ×{ratio}",
            "children": [], "attrs": {"kv_groups": ratio}, "sourceRefs": [anchor, ref("repeat_kv", 132, 141)],
            "presentation": {"opCategory": "expand"},
        })
        edge = next(edge for edge in edges if edge["source"] == cache["id"]
                    and edge["target"] == f"{prefix}/core/{target}")
        old_target = edge["target"]
        edge.update(target=node_id, semanticEdgeType="state", sourceRefs=[anchor])
        edges.append({
            **edge, "id": edge["id"] + "/repeat", "source": node_id, "target": old_target,
            "semanticEdgeType": "activation",
            "tensor": {**edge["tensor"], "shape": f"[B,{q},S,{d}]"},
        })
    core["layout"] = {"rows": [repeat_ids] + [[node["id"]] for node in core["children"][2:]]}
    core["presentation"] = {"centerRows": True}
    nodes["core/qk"].update(label="QK Matmul · Scale", presentation={"opCategory": "matmul"})
    nodes["core/qk"]["attrs"]["scale"] = f"1 / √{d}"
    nodes["core/mask"].update(label="Apply Causal Mask", presentation={"opCategory": "attention"})
    nodes["core/mask"]["attrs"]["condition"] = "attention_mask 存在时切片并加到分数"
    nodes["core/sm"]["attrs"]["precision"] = "softmax 使用 FP32，结果转回 query.dtype"
    attention["attrs"]["backend"] = "内部按 eager 路径展开，forward 按运行配置分派"
    nodes["q"]["attrs"]["view"] = f"[B,T,{q},{d}]，按 head_dim 归一化后转置"
    nodes["k"]["attrs"]["view"] = f"[B,T,{kv},{d}]，按 head_dim 归一化后转置"
    nodes["v"]["attrs"]["view"] = f"投影后直接 reshape + transpose → [B,{kv},T,{d}]"
    nodes["out"]["attrs"]["input"] = f"[B,T,{q * d}]，合并 Q head 与 head_dim"
    for edge in edges:
        if edge["source"] == prefix + "/q" and edge["target"] == prefix + "/qn":
            edge["tensor"].update(name="q_proj.view", shape=f"[B,T,{q},{d}]")
        elif edge["source"] == prefix + "/k" and edge["target"] == prefix + "/kn":
            edge["tensor"].update(name="k_proj.view", shape=f"[B,T,{kv},{d}]")
    nodes["qr"]["sourceRefs"].append(ref("共享 position_embeddings", 552, 553))
    nodes["kr"]["sourceRefs"].append(ref("共享 position_embeddings", 552, 553))
    nodes["core/mask"]["sourceRefs"].append(ref("模型级 causal_mask", 546, 548))


def render_bundle():
    graph = json.loads((HERE / "model_architecture_graph.json").read_text())
    require(graph["schema_version"] == "model_architecture_graph.v1", "Unexpected graph schema")
    graph["roots"] = [root for root in graph["roots"] if root["id"] == "qwen"]
    graph["edges"] = edges = [
        edge for edge in graph["edges"] if edge["source"].startswith("qwen/")
        and edge["target"].startswith("qwen/")
    ]
    graph["sources"] = [item for item in graph["sources"] if item["role"] == "source_of_truth"]
    sources = {}
    for item in graph["sources"]:
        raw = (HERE / "sources" / item["path"]).read_bytes()
        require(hashlib.sha256(raw).hexdigest() == item["sha256"], f"Changed snapshot: {item['path']}")
        sources[item["path"]] = raw.decode("utf-8")
    config = json.loads(sources["config.json"])
    metadata = graph["metadata"]
    require(config == metadata["config"], "Snapshot and graph config disagree")
    require(config["architectures"] == ["Qwen3ForCausalLM"] and not config["tie_word_embeddings"],
            "Expected the Qwen3 CausalLM configuration with separate embedding and head weights")
    metadata.pop("implementation_mapping", None)
    nodes = {node["id"]: node for node in walk(graph["roots"][0])}
    backbone = nodes["qwen/backbone"]
    layers = backbone["children"]
    layer_ids = [layer["id"] for layer in layers]
    require(layer_ids == [f"qwen/layer/{i}" for i in range(config["num_hidden_layers"])], "Incorrect layer sequence")
    metadata.update(layerIds=layer_ids, defaultLayer=0)
    backbone["repeatCount"] = len(layers)
    config_lines = sources["config.json"].splitlines()
    line = next(i for i, line in enumerate(config_lines, 1) if '"num_hidden_layers"' in line)
    backbone["sourceRefs"].extend([ref("Decoder loop", 559, 588),
                                   ref("num_hidden_layers", line, path="config.json")])
    nodes["qwen/tokens"]["sourceRefs"] = [ref("input_ids", 501), ref("Embedding lookup", 531, 532)]
    nodes["qwen/embed"]["attrs"].update(input="[B,T]", output=f"[B,T,{config['hidden_size']}]")
    nodes["qwen/embed"]["attrs"]["condition"] = "传入 inputs_embeds 时跳过 token embedding"
    nodes["qwen/embed"]["sourceRefs"].append(ref("二选一输入与可选 Embedding lookup", 515, 532))
    nodes["qwen/norm"]["sourceRefs"].append(ref("Final norm call", 593))
    nodes["qwen/head"]["sourceRefs"].append(ref("logits_to_keep and lm_head", 863, 866))
    nodes["qwen/logits"]["attrs"]["shape"] = f"[B,U,{config['vocab_size']}]"
    nodes["qwen/logits"]["attrs"]["U"] = "logits_to_keep 决定保留的位置数，默认 U = T"
    for edge in edges:
        if edge["target"] == "qwen/logits":
            edge["tensor"].update(name="logits", shape=nodes["qwen/logits"]["attrs"]["shape"])
        elif edge["source"] == "qwen/tokens":
            edge["tensor"].update(name="input_ids", shape="[B,T]", dtype="int64")
        elif edge["semanticEdgeType"] == "parameter":
            edge["tensor"]["name"] = "embed_tokens.weight" if edge["target"] == "qwen/embed" else "lm_head.weight"

    for index, layer in enumerate(layers):
        layer["attrs"]["index"] = index
        bind_attention(layer, config, edges)
        layer_nodes = {node["id"]: node for node in walk(layer)}
        mlp = layer_nodes[layer["id"] + "/mlp"]
        mlp["layout"] = {"rows": [[mlp["id"] + "/gate", mlp["id"] + "/up"]] +
                        [[mlp["id"] + "/" + suffix] for suffix in ("act", "mul", "down")]}
        mlp["presentation"] = {"opCategory": "activation", "centerRows": True}
        for node in layer_nodes.values():
            label = node["label"]
            for key, category in (("RMSNorm", "norm"), ("RoPE", "rope"), ("Projection", "linear"),
                                  ("Attention", "attention"), ("Matmul", "matmul"), ("Softmax", "softmax"),
                                  ("SiLU", "activation"), ("Multiply", "gate")):
                if key in label and "opCategory" not in node.get("presentation", {}):
                    node.setdefault("presentation", {})["opCategory"] = category
    all_nodes = list(walk(graph["roots"][0]))
    ids = {node["id"] for node in all_nodes}
    require(len(ids) == len(all_nodes), "Duplicate node ID")
    require(len({edge["id"] for edge in edges}) == len(edges), "Duplicate edge ID")
    require(all(edge["source"] in ids and edge["target"] in ids for edge in edges), "Dangling graph edge")
    for item in all_nodes + edges:
        for anchor in item.get("sourceRefs", []):
            require(1 <= anchor["line_start"] <= anchor["line_end"] <= len(sources[anchor["path"]].splitlines()),
                    f"Invalid source reference: {item['id']} {anchor}")
    print(f"Validated {len(ids)} nodes, {len(edges)} edges, {len(layers)} layers and {len(sources)} source snapshots.")
    data = json.dumps({"graph": graph, "sources": sources}, separators=(",", ":"), ensure_ascii=False)
    return f"// Generated by build-offline.py.\nwindow.PtoQwenOfflineData = {data};\n".encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = HERE / "offline-data.js"
    content = render_bundle()
    if args.check:
        require(output.read_bytes() == content, "Offline bundle is stale. Run build-offline.py.")
    else:
        output.write_bytes(content)
