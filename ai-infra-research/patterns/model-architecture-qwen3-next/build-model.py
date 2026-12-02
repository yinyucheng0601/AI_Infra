"""Build source-bound Qwen3-Next projections for the two-token cached decode journey."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG = "config.json"
CONFIG_IMPL = "configuration_qwen3_next.py"
MODEL = "modeling_qwen3_next.py"
CACHE = "cache_utils.py"
MODEL_REV = "9c7f2fbe84465e40164a94cc16cd30b6999b0cc7"
IMPLEMENTATION_REV = "a7ed3bdcb2ae0ac614efcfc84360a7591bca99a7"
TRANSFORMERS = f"https://github.com/huggingface/transformers/blob/{IMPLEMENTATION_REV}"
SNAPSHOTS = {
    CONFIG: (MODEL_REV, f"https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct/blob/{MODEL_REV}/config.json",
             "2d483c7cabad7c8704478ed4038fa7e7b2eff840bc00a118eccbe38e2b488303"),
    CONFIG_IMPL: (IMPLEMENTATION_REV, f"{TRANSFORMERS}/src/transformers/models/qwen3_next/{CONFIG_IMPL}",
                  "ade88e12552545a416581f165ef82f9ae5e0c6dfaed917bff9f9c16aaa26ddac"),
    MODEL: (IMPLEMENTATION_REV, f"{TRANSFORMERS}/src/transformers/models/qwen3_next/{MODEL}",
            "f3c7488720c002ca2e8236487c809478d2958165c10fe05dfeb504d064aa403a"),
    CACHE: (IMPLEMENTATION_REV, f"{TRANSFORMERS}/src/transformers/{CACHE}",
            "784a4113bf59b5708899c6dddb562a64c3e8a7ba0877ac80d888687096765bc1"),
    "LICENSE": (IMPLEMENTATION_REV, f"{TRANSFORMERS}/LICENSE",
                "77fd4710def9ec3c0f6225800e0235f15a425abd4a8b03559127fcd782612049"),
}


def build():
    sources, texts = [], {}
    for name, (revision, url, expected_digest) in SNAPSHOTS.items():
        raw = (ROOT / "sources" / name).read_bytes()
        assert sha256(raw).hexdigest() == expected_digest, f"Review source and anchors for {name}"
        texts[name] = raw.decode()
        sources.append(dict(path=name, revision=revision, url=url, sha256=expected_digest, bytes=len(raw),
                            kind="config" if name == CONFIG else "documentation" if name == "LICENSE" else "source"))
    config = json.loads(texts[CONFIG])
    layer_types = config.get("layer_types") or [
        "linear_attention" if (i + 1) % config["full_attention_interval"] else "full_attention"
        for i in range(config["num_hidden_layers"])
    ]
    linear_rep, full_rep = 2, 3
    assert layer_types[linear_rep:full_rep + 1] == ["linear_attention", "full_attention"]
    width = config["hidden_size"]
    k_heads, v_heads = config["linear_num_key_heads"], config["linear_num_value_heads"]
    k_dim, v_dim = config["linear_key_head_dim"], config["linear_value_head_dim"]
    channels = 2 * k_heads * k_dim + v_heads * v_dim
    window = config["linear_conv_kernel_dim"]
    hidden = f"[B,1,{width}]"
    window_shape = f"[B,{channels},{window}]"
    matrix_shape = f"[B,{v_heads},{k_dim},{v_dim}]"
    output_shape = f"[B,1,{v_heads},{v_dim}]"
    gate_shape = f"[B,1,{v_heads}]"
    edges = []
    nodes = {}

    def ref(start, end, symbol, path=MODEL):
        assert 0 < start <= end <= len(texts[path].splitlines())
        return dict(source_id=path, path="sources/" + path, line_start=start, line_end=end, symbol=symbol, evidence="source")

    def node(id, label, kind, refs, *, attrs=None, children=(), rows=(), **presentation):
        assert id not in nodes, id
        result = dict(id=id, label=label, kind=kind, sourceRefs=refs, origin="source", dataState="verified",
                      attrs=attrs or {}, children=list(children))
        if rows:
            result["layout"] = {"rows": [[n["id"] for n in row] for row in rows]}
            presentation["centerRows"] = True
        if presentation:
            result["presentation"] = presentation
        nodes[id] = result
        return result

    def op(id, label, category, refs, **kwargs):
        return node(id, label, "op", refs, opCategory=category, **kwargs)

    def edge(source, target, name, evidence, shape=None, *, semantic="activation", carry=None, scope=None, cross=False):
        tensor = {"name": name}
        if shape:
            tensor["shape"] = shape
        item = dict(id=f"{source['id']}->{target['id']}:{name}", source=source["id"], target=target["id"],
                    tensor=tensor, semanticEdgeType=semantic, provenance=[evidence])
        if carry:
            item["temporalCarry"] = carry
        if scope:
            item["residualScope"] = scope
        if cross:
            item["crossLayer"] = True
        edges.append(item)

    schedule = ref(123, 133, "Qwen3NextConfig · layer type schedule", CONFIG_IMPL)
    cfg = ref(7, 36, "Qwen3-Next-80B-A3B-Instruct · architecture config", CONFIG)
    loop = ref(1092, 1135, "Qwen3NextModel.forward · layers and cache")
    layer_init = ref(957, 977, "Qwen3NextDecoderLayer · mixer and FFN")
    layer_attn = ref(989, 1012, "Qwen3NextDecoderLayer · Token Mixer + residual")
    layer_ffn = ref(1014, 1025, "Qwen3NextDecoderLayer · MoE + residual")
    gdn = ref(729, 782, "Qwen3NextGatedDeltaNet.forward · cached single-token route")
    conv_decode = ref(396, 406, "causal_conv1d_forward · single-token branch")
    conv_update = ref(321, 336, "torch_causal_conv1d_update · copy_ last window")
    conv_read = ref(1646, 1659, "Cache.get_conv_state · same layer and slot", CACHE)
    recurrent_read = ref(1683, 1694, "Cache.get_recurrent_state · same layer and slot", CACHE)
    recurrent_update = ref(842, 844, "Qwen3NextGatedDeltaNet · update_recurrent_state")
    recurrent_storage = ref(1299, 1317, "LinearAttentionLayer · persist recurrent state", CACHE)
    rule = ref(603, 630, "torch_recurrent_gated_delta_rule · decay, delta update and output")
    kv_update = ref(124, 138, "DynamicLayer.update · append key/value on sequence axis", CACHE)
    kv_dispatch = ref(1637, 1644, "Cache.update · dispatch for this layer", CACHE)

    def step(prefix, time, index):
        title = "t" if time == 0 else "t+1"
        token = dict(token_step=time)
        input_node = node(prefix + "/input", f"Hidden · {title}", "input", [gdn], attrs={**token, "shape": hidden})
        pack = op(prefix + "/pack", "QKVZ Projection", "linear", [ref(693, 715, "QKVZ / b,a unpack"), gdn],
                  attrs={**token, "z_bypass": "z bypasses convolution and gates the output"})
        gates = op(prefix + "/gates", "b,a Projection → β,g", "gate", [ref(736, 738, "b/a projections"),
                   ref(767, 769, "β = sigmoid(b), g = −exp(A_log) × softplus(a + dt_bias)")], attrs=token)
        conv = op(prefix + "/conv", "Causal Conv1D · SiLU", "conv", [conv_decode, conv_update], attrs=token)
        recurrent = op(prefix + "/recurrent", "Decay → Delta Update", "mix", [rule, gdn], attrs=token)
        readout = op(prefix + "/readout", "Read Updated Matrix with Q", "matmul", [rule], attrs=token)
        out = op(prefix + "/output", "Z-Gated RMSNorm → Output", "norm",
                 [ref(846, 855, "Gated RMSNorm and output projection")], attrs=token)

        def state(key, phase, label, shape, refs, update):
            return node(prefix + f"/{key}_{phase}", label, "state", refs,
                        attrs={**token, "shape": shape, "state_key": key, "state_phase": phase,
                               "storage_slot": f"layers[{index}].{key}_states[0]", "update": update})

        previous = "t−1" if time == 0 else "t"
        conv_in = state("conv", "read", f"Conv Window · {previous}", window_shape, [conv_read, conv_decode],
                        "same cached Q/K/V projected activation window")
        conv_out = state("conv", "write", f"Conv Window · {title}", window_shape, [conv_update, conv_decode],
                         "append the new projected QKV, in-place keep the last four positions")
        recur_in = state("recurrent", "read", f"Recurrent Matrix · {previous}", matrix_shape,
                         [recurrent_read, gdn], "previous token's per-value-head K×V state")
        recur_out = state("recurrent", "write", f"Recurrent Matrix · {title}", matrix_shape,
                          [recurrent_update, recurrent_storage, rule], "store last_recurrent_state")
        edge(input_node, pack, "hidden_states", gdn, hidden)
        edge(input_node, gates, "hidden_states", gdn, hidden)
        edge(pack, conv, "packed Q,K,V", gdn, f"[B,{channels},1]")
        edge(conv_in, conv, "previous conv window", conv_decode, window_shape, semantic="state")
        edge(conv, conv_out, "updated window · copy_", conv_update, window_shape, semantic="state")
        edge(conv, recurrent, "convolved K,V; K heads aligned to V heads", gdn)
        edge(conv, readout, "convolved Q", gdn)
        edge(gates, recurrent, "β and g", gdn, gate_shape)
        edge(recur_in, recurrent, "initial_state", gdn, matrix_shape, semantic="state")
        edge(recurrent, recur_out, "last_recurrent_state", recurrent_update, matrix_shape, semantic="state")
        edge(recurrent, readout, "updated matrix", rule, matrix_shape)
        edge(readout, out, "core_attn_out", rule, output_shape)
        edge(pack, out, "z gate", gdn, output_shape)
        rows = [(input_node,), (pack, gates), (conv_in, conv), (conv_out,), (recur_in, recurrent),
                (recur_out, readout), (out,)]
        return (node(prefix, f"Decode token {title}", "module", [gdn, conv_decode],
                     attrs={**token, "sequence_length": 1, "cache": "initialized; ordinary decode without past-state recording"},
                     children=[child for row in rows for child in row], rows=rows),
                input_node, out, conv_in, conv_out, recur_in, recur_out)

    def mixer(id, index, kind):
        if index == linear_rep:
            t = step(id + "/t", 0, index)
            t1 = step(id + "/t1", 1, index)
            edge(t[4], t1[3], "same conv slot · t to t+1", conv_read, window_shape, semantic="state", carry="conv")
            edge(t[6], t1[5], "same recurrent slot · t to t+1", recurrent_read, matrix_shape,
                 semantic="state", carry="recurrent")
            return (node(id, "Gated DeltaNet · Cached Decode", "module", [gdn, conv_decode, cfg],
                         children=[t[0], t1[0]], rows=[(t[0], t1[0])]), t[1], t[2])
        if index == full_rep:
            full_src = ref(259, 304, "Qwen3NextAttention.forward · QKVG, RoPE, cache")
            kv_heads = config["num_key_value_heads"]
            dim = config["head_dim"]
            qkv = op(id + "/qkv", "Q/K/V Projections + RoPE", "rope", [full_src, cfg])
            cache = node(id + "/cache", "L3 K/V Cache", "state", [kv_update, kv_dispatch, full_src],
                         attrs={"shape": f"2 × [B,{kv_heads},S,{dim}]", "growth": "append each token on the sequence axis",
                                "storage_slot": "layers[3].keys / values"}, glyph="kv-cache")
            cache["stateType"] = "cache"
            attn = op(id + "/output", "Causal GQA → σ Gate → Output", "attention", [full_src])
            edge(qkv, cache, "new K/V", full_src, f"2 × [B,{kv_heads},1,{dim}]", semantic="state")
            edge(cache, attn, "appended K/V", kv_update, f"2 × [B,{kv_heads},S,{dim}]", semantic="state")
            edge(qkv, attn, "Q, output gate", full_src)
            return node(id, "Full Attention · GQA", "module", [full_src, cfg], children=[qkv, cache, attn]), qkv, attn
        label = "Gated DeltaNet" if kind == "linear_attention" else "Full Attention · GQA"
        summary = op(id, label, "attention", [gdn if kind == "linear_attention" else ref(259, 304, "Full Attention"), cfg])
        return summary, summary, summary

    layer_nodes, previous_layer_output = [], None
    for index, kind in enumerate(layer_types):
        id = f"qnext/layer/{index}"
        name = "Gated DeltaNet" if kind == "linear_attention" else "Full Attention"
        residual = node(id + "/residual", "Decoder Input", "state", [layer_attn], attrs={"shape": hidden})
        pre = op(id + "/norm1", "Input RMSNorm", "norm", [layer_attn])
        attn, attn_entry, attn_output = mixer(id + "/attn", index, kind)
        add1 = node(id + "/add1", "Residual Add", "op", [layer_attn], residualVariant="add")
        pre_moe = op(id + "/norm2", "Post-Attention RMSNorm", "norm", [layer_ffn])
        moe = op(id + "/moe", "Sparse MoE · top-10 + Shared", "router", [layer_init, layer_ffn, cfg],
                 attrs={"routed_experts": config["num_experts"], "active_routed_experts": config["num_experts_per_tok"],
                        "shared_expert_width": config["shared_expert_intermediate_size"]})
        add2 = node(id + "/add2", "Residual Add", "op", [layer_ffn], residualVariant="add")
        edge(residual, pre, "hidden_states", layer_attn, hidden)
        edge(pre, attn_entry, "normalized hidden", layer_attn, hidden)
        edge(attn_output, add1, "token mix output", layer_attn, hidden)
        edge(residual, add1, "residual bypass", layer_attn, hidden, semantic="residual", scope=id)
        edge(add1, pre_moe, "token mixer residual", layer_ffn, hidden)
        edge(pre_moe, moe, "normalized hidden", layer_ffn, hidden)
        edge(moe, add2, "expert output", layer_ffn, hidden)
        edge(add1, add2, "residual bypass", layer_ffn, hidden, semantic="residual", scope=id)
        if previous_layer_output:
            edge(previous_layer_output, residual, "previous layer", loop, hidden, cross=True)
        previous_layer_output = add2
        layer_nodes.append(node(id, f"Decoder Layer · L{index} · {name}", "module", [cfg, schedule, layer_init],
                                attrs={"index": index, "mixer_type": kind},
                                children=[residual, pre, attn, add1, pre_moe, moe, add2]))

    tokens = node("qnext/tokens", "Token IDs", "input", [loop], attrs={"shape": "[B,1]"})
    embed = op("qnext/embed", "Token Embedding", "embedding", [ref(1060, 1092, "Qwen3NextModel · embeddings"), cfg])
    backbone = node("qnext/backbone", "Hybrid Decoder Backbone", "module", [cfg, schedule, loop],
                    children=layer_nodes, attrs={"layers": len(layer_types), "pattern": "3 Gated DeltaNet / 1 Full Attention"})
    backbone["repeatCount"] = len(layer_types)
    norm = op("qnext/norm", "Final RMSNorm", "norm", [loop])
    head = op("qnext/head", "LM Head", "linear", [ref(1279, 1286, "Qwen3NextForCausalLM · logits"), cfg])
    logits = node("qnext/logits", "Logits", "output", head["sourceRefs"], attrs={"shape": f"[B,1,{config['vocab_size']}]"})
    edge(tokens, embed, "input IDs", loop, "[B,1]")
    edge(embed, nodes["qnext/layer/0/residual"], "embeddings", loop, hidden)
    edge(previous_layer_output, norm, "last layer", loop, hidden)
    edge(norm, head, "normalized hidden", head["sourceRefs"][0], hidden)
    edge(head, logits, "logits", head["sourceRefs"][0], logits["attrs"]["shape"])
    root = node("qnext/model", "Qwen3-Next-80B-A3B-Instruct", "module", [cfg, loop],
                children=[tokens, embed, backbone, norm, head, logits])

    carries = [e for e in edges if "temporalCarry" in e]
    assert {e["temporalCarry"] for e in carries} == {"conv", "recurrent"} and len(carries) == 2
    for item in carries:
        source, target = (nodes[item[end]]["attrs"] for end in ("source", "target"))
        assert source["storage_slot"] == target["storage_slot"]
        assert source["shape"] == target["shape"] == item["tensor"]["shape"]
        assert [source["token_step"], target["token_step"]] == [0, 1]
        assert [source["state_phase"], target["state_phase"]] == ["write", "read"]
    assert len(edges) == len({e["id"] for e in edges})
    graph = dict(schema_version="model_architecture_graph.v1", metadata=dict(
        modelId="qwen3-next-80b-a3b-instruct", revision=MODEL_REV, implementationRevision=IMPLEMENTATION_REV,
        config=config, defaultLayer=linear_rep, layerIds=[n["id"] for n in layer_nodes], layerKinds=layer_types,
        sourceScope="Static dependency graph for initialized single-token Transformers Decode",
        unknowns=["Actual prompt, request, cache backend, device, precision and kernel runtime"],
    ), roots=[root], edges=edges, sources=sources)
    return graph, texts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    graph, sources = build()
    compact = dict(ensure_ascii=False, separators=(",", ":"))
    artifacts = {
        "model_architecture_graph.json": json.dumps(graph, **compact) + "\n",
        "offline-data.js": "// Generated by build-model.py.\nwindow.PtoQwenNextOfflineData = "
                           + json.dumps({"graph": graph, "sources": sources}, **compact) + ";\n",
    }
    for name, content in artifacts.items():
        path = ROOT / name
        if args.check:
            if not path.is_file() or path.read_text() != content:
                parser.exit(1, f"Stale asset {name}. Run build-model.py.\n")
        else:
            path.write_text(content)
