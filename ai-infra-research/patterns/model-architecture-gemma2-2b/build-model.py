"""Build the Gemma 2 2B graph and offline source bundle from the pinned Google snapshot."""
import argparse
import ast
from hashlib import sha256
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REVISION = "014acb7ac4563a5f77c76d7ff98f31b568c16508"
UPSTREAM = "https://github.com/google/gemma_pytorch/blob/" + REVISION
MODEL = "model.py"
CONFIG = "config.py"
SNAPSHOT = {
    CONFIG: ("gemma/config.py", "43bcc8e024815e18e41045fd168509669ffc2af506061fa598db795e021dafd1"),
    MODEL: ("gemma/model.py", "0a8d3617867caad99adf5428b3e68242b5c067c9666e5efa578837d34db9b089"),
    "LICENSE": ("LICENSE", "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4"),
}


def read_config(source):
    definitions = ast.parse(source).body
    defaults = next(item for item in definitions if isinstance(item, ast.ClassDef) and item.name == "GemmaConfig")
    variant = next(item for item in definitions if isinstance(item, ast.FunctionDef) and item.name == "get_config_for_2b_v2")
    fields = {item.target.id: item.value for item in defaults.body if isinstance(item, ast.AnnAssign)}
    fields["dtype"] = variant.args.defaults[0]
    call = variant.body[0].value
    fields.update({item.arg: item.value for item in call.keywords if item.arg != "dtype"})
    keys = (
        "vocab_size", "max_position_embeddings", "num_hidden_layers", "num_attention_heads",
        "num_key_value_heads", "hidden_size", "intermediate_size", "head_dim", "rms_norm_eps",
        "dtype", "quant", "sliding_window_size", "final_logit_softcapping", "attn_logit_softcapping",
        "query_pre_attn_scalar", "use_pre_ffw_norm", "use_post_ffw_norm", "use_qk_norm",
    )
    config = {key: ast.literal_eval(fields[key]) for key in keys}
    config["architecture"] = fields["architecture"].attr
    attention = fields["attn_types"]
    config["attn_types"] = [item.attr for item in attention.left.elts] * ast.literal_eval(attention.right)
    return config


def build():
    raw = {name: (ROOT / "sources" / name).read_bytes() for name in SNAPSHOT}
    sources = []
    texts = {}
    for name, (upstream_path, digest) in SNAPSHOT.items():
        assert sha256(raw[name]).hexdigest() == digest, f"Review {name} and its anchors after a source change"
        texts[name] = raw[name].decode("utf-8")
        sources.append(dict(path=name, upstreamPath=upstream_path, sha256=digest, bytes=len(raw[name]),
                            revision=REVISION, url=f"{UPSTREAM}/{upstream_path}",
                            kind={CONFIG: "config", MODEL: "source", "LICENSE": "documentation"}[name],
                            role="supporting_evidence" if name == "LICENSE" else "source_of_truth"))
    config = read_config(texts[CONFIG])
    assert config["architecture"] == "GEMMA_2" and not config["quant"] and not config["use_qk_norm"]
    assert config["use_pre_ffw_norm"] and config["use_post_ffw_norm"]
    assert len(config["attn_types"]) == config["num_hidden_layers"]
    assert config["attn_types"] == ["LOCAL_SLIDING", "GLOBAL"] * (config["num_hidden_layers"] // 2)
    hidden, intermediate, vocab = (config[k] for k in ("hidden_size", "intermediate_size", "vocab_size"))
    hq, hkv, d = (config[k] for k in ("num_attention_heads", "num_key_value_heads", "head_dim"))
    scale = config["query_pre_attn_scalar"] or d
    window = config["sliding_window_size"]
    attention_cap = config["attn_logit_softcapping"]
    final_cap = config["final_logit_softcapping"]
    hidden_shape = f"[B,T,{hidden}]"
    ffn_shape = f"[B,T,{intermediate}]"
    logits_shape = f"[B,{vocab}]"
    score_shape = f"[B,{hq},T,S]"
    edges = []

    def ref(start, end, symbol, path=MODEL):
        assert 0 < start <= end <= len(texts[path].splitlines())
        return dict(source_id=path, path="sources/" + path, line_start=start, line_end=end,
                    symbol=symbol, evidence="source")

    variant = ref(119, 135, "get_config_for_2b_v2", CONFIG)
    defaults = ref(45, 95, "GemmaConfig defaults", CONFIG)
    forward = ref(559, 620, "GemmaForCausalLM.forward")
    layer_sequence = ref(468, 506, "GemmaModel · layer schedule / cache indexing")
    rms = ref(166, 190, "RMSNorm · FP32 normalization and unit-offset gain")

    def node(id, label, kind, references, *, attrs=None, children=(), state=None, rows=(), **presentation):
        result = dict(id=id, label=label, kind=kind, origin="source", dataState="verified",
                      attrs=attrs or {}, children=list(children), sourceRefs=references)
        if rows:
            result["layout"] = {"rows": [[child["id"] for child in row] for row in rows]}
        if state:
            result["stateType"] = state
        if presentation:
            result["presentation"] = presentation
        return result

    def op(id, label, category, references, **kwargs):
        return node(id, label, "op", references, opCategory=category, **kwargs)

    def edge(source, target, name, evidence, shape=None, *, semantic="activation", scope=None, cross_layer=False):
        tensor = {"name": name}
        if shape:
            tensor["shape"] = shape
        item = dict(id=f"{source['id']}->{target['id']}:{name}", source=source["id"], target=target["id"],
                    tensor=tensor, semanticEdgeType=semantic, provenance=[evidence])
        if scope:
            item["residualScope"] = scope
        if cross_layer:
            item["crossLayer"] = True
        edges.append(item)

    def attention(id, local):
        split_ref = ref(277, 283, "GemmaAttention.forward · packed QKV and head view")
        rope_ref = ref(289, 291, "GemmaAttention.forward · RoPE")
        write_ref = ref(293, 297, "GemmaAttention.forward · indexed K/V cache write")
        repeat_ref = ref(299, 312, "GemmaAttention.forward · repeat K/V heads and transpose")
        score_ref = ref(233, 239, "GemmaAttention.__init__ · query scaling")
        qk_ref = ref(309, 316, "GemmaAttention.forward · scaled QKᵀ")
        mask_ref = ref(317, 322, "GemmaAttention.forward · mask selection")
        mask_build = ref(669, 679, "GemmaForCausalLM.generate · causal and local masks")
        cap_ref = ref(324, 327, "GemmaAttention.forward · attention logit soft-cap")
        softmax_ref = ref(329, 330, "GemmaAttention.forward · mask then FP32 softmax")
        value_ref = ref(332, 338, "GemmaAttention.forward · PV and output projection")

        qkv = op(id + "/qkv", "Packed QKV Projection", "linear", [split_ref, variant],
                 attrs={"packed_width": (hq + 2 * hkv) * d, "query_heads": hq, "key_value_heads": hkv})
        rotate_q = op(id + "/rope_q", "Q RoPE", "rope", [rope_ref, ref(582, 588, "Gemma 2 · shared RoPE table")])
        rotate_k = op(id + "/rope_k", "K RoPE", "rope", [rope_ref])
        cache = node(id + "/cache", "Layer KV Cache", "state", [write_ref, layer_sequence],
                     attrs={"shape": f"2 × [B,S,{hkv},{d}]", "update": "index_copy_(dim=1, input_positions)"},
                     state="cache", glyph="kv-cache")
        repeat = op(id + "/repeat", f"Expand K/V Heads · {hkv} → {hq}", "expand", [repeat_ref, variant])
        qk = op(id + "/scores", "Scaled QKᵀ", "matmul", [qk_ref, score_ref, defaults],
                attrs={"query_scale": f"1/√{scale}", "shape": score_shape})
        cap = op(id + "/softcap", f"Attention Soft-cap · {attention_cap:g}", "activation", [cap_ref, variant],
                 attrs={"formula": f"{attention_cap:g} × tanh(scores / {attention_cap:g})"})
        mask = node(id + "/mask", f"Local Causal Mask · {window}" if local else "Global Causal Mask", "input",
                    [mask_ref, mask_build, variant],
                    attrs={"condition": f"0 ≤ query_pos − key_pos < {window} when local_mask is provided"
                           if local else "key_pos ≤ query_pos; uses the full causal context", "shape": "[1,1,T,S]"})
        softmax = op(id + "/softmax", "Add Mask → FP32 Softmax", "softmax", [softmax_ref, mask_ref],
                     attrs={"output_dtype": "cast back to query dtype"})
        value = op(id + "/values", "Attention × V", "matmul", [value_ref])
        output = op(id + "/output", "Attention Output Projection", "linear", [value_ref])

        edge(qkv, rotate_q, "Q", split_ref, f"[B,T,{hq},{d}]")
        edge(qkv, rotate_k, "K", split_ref, f"[B,T,{hkv},{d}]")
        edge(qkv, cache, "V write", write_ref, f"[B,T,{hkv},{d}]", semantic="state")
        edge(rotate_k, cache, "K write", write_ref, f"[B,T,{hkv},{d}]", semantic="state")
        edge(cache, repeat, "K/V read", repeat_ref, f"2 × [B,S,{hkv},{d}]", semantic="state")
        edge(rotate_q, qk, "rotated Q", qk_ref, f"[B,T,{hq},{d}]")
        edge(repeat, qk, "K", qk_ref, f"[B,S,{hq},{d}]")
        edge(qk, cap, "scaled scores", cap_ref, score_shape)
        edge(cap, softmax, "capped scores", softmax_ref, score_shape)
        edge(mask, softmax, "additive mask", softmax_ref, "[1,1,T,S]")
        edge(softmax, value, "attention probability", value_ref, score_shape)
        edge(repeat, value, "V", value_ref, f"[B,S,{hq},{d}]")
        edge(value, output, "concatenated heads", value_ref, f"[B,T,{hq*d}]")

        return node(id, "GQA · Local Sliding" if local else "GQA · Global Causal", "module",
                    [mask_ref, variant], attrs={"query_heads": hq, "kv_heads": hkv, "head_dim": d},
                    children=[qkv, rotate_q, rotate_k, cache, repeat, qk, cap, mask, softmax, value, output],
                    rows=[(qkv,), (rotate_q, rotate_k), (cache,), (repeat,), (qk,), (cap, mask),
                          (softmax,), (value,), (output,)], centerRows=True), [qkv], output

    def ffn(id):
        ffn_ref = ref(193, 212, "GemmaMLP · tanh-GeGLU")
        gate = op(id + "/gate", "Gate Projection", "linear", [ref(202, 207, "GemmaMLP · gate_proj")])
        up = op(id + "/up", "Up Projection", "linear", [ref(203, 209, "GemmaMLP · up_proj")])
        gelu = op(id + "/gelu", "GELU · tanh approximation", "activation", [ref(207, 208, "GemmaMLP · GELU")])
        multiply = op(id + "/multiply", "GeGLU · Gate × Up", "gate",
                      [ref(208, 211, "GemmaMLP · gate × up")])
        down = op(id + "/down", "Down Projection", "linear", [ref(204, 211, "GemmaMLP · down_proj")])
        edge(gate, gelu, "gate projection", ffn_ref, ffn_shape)
        edge(gelu, multiply, "activated gate", ffn_ref, ffn_shape)
        edge(up, multiply, "up projection", ffn_ref, ffn_shape)
        edge(multiply, down, "gated features", ffn_ref, ffn_shape)
        return node(id, "Dense GeGLU", "module", [ffn_ref, variant], attrs={"intermediate_size": intermediate},
                    children=[gate, up, gelu, multiply, down], rows=[(gate, up), (gelu,), (multiply,), (down,)],
                    centerRows=True), [gate, up], down

    def sublayer(id, role, entry_ref, pre_ref, post_ref, add_ref, branch):
        compute, inputs, result = branch
        entry = node(id + "/residual", "Residual Input", "state", [entry_ref],
                     attrs={"shape": hidden_shape}, state="input")
        pre = op(id + "/pre_norm", f"{role} Pre RMSNorm", "norm", [pre_ref, rms])
        post = op(id + "/post_norm", f"{role} Post RMSNorm", "norm", [post_ref, rms])
        add = node(id + "/add", "Residual Add", "op", [add_ref], residualVariant="add")
        edge(entry, pre, "hidden_states", pre_ref, hidden_shape)
        for consumer in inputs:
            edge(pre, consumer, "normalized hidden", pre_ref, hidden_shape)
        edge(result, post, "block result", post_ref, hidden_shape)
        edge(post, add, "post-norm result", add_ref, hidden_shape)
        edge(entry, add, "residual bypass", add_ref, hidden_shape, semantic="residual", scope=id)
        return node(id, role, "module", [entry_ref, add_ref, variant],
                    children=[entry, pre, compute, post, add]), entry, add

    layers, layer_kinds, entries, exits = [], [], [], []
    for index, attention_type in enumerate(config["attn_types"]):
        id = f"gemma2/layer/{index}"
        local = attention_type == "LOCAL_SLIDING"
        attn, entry, attention_exit = sublayer(id + "/attention", "Attention",
            ref(435, 437, "Gemma2DecoderLayer · Attention residual"),
            ref(436, 439, "Gemma2DecoderLayer · input_layernorm"),
            ref(445, 446, "Gemma2DecoderLayer · post_attention_layernorm"),
            ref(446, 447, "Gemma2DecoderLayer · Attention add"), attention(id + "/attn", local))
        mlp, ffn_entry, exit_node = sublayer(id + "/ffn", "FFN",
            ref(449, 452, "Gemma2DecoderLayer · FFN residual"),
            ref(451, 453, "Gemma2DecoderLayer · pre_feedforward_layernorm"),
            ref(453, 455, "Gemma2DecoderLayer · post_feedforward_layernorm"),
            ref(454, 458, "Gemma2DecoderLayer · FFN add"), ffn(id + "/mlp"))
        edge(attention_exit, ffn_entry, "Attention residual result", ref(447, 453, "Attention → FFN"), hidden_shape)
        if exits:
            edge(exits[-1], entry, "previous layer output", layer_sequence, hidden_shape, cross_layer=True)
        kind = "Local · SWA" if local else "Global · Causal"
        layer = node(id, f"Decoder Layer · L{index} · {kind}", "module", [variant, layer_sequence, attn["sourceRefs"][0]],
                     attrs={"index": index, "attention_type": attention_type, "feedforward": "Dense GeGLU",
                            "sliding_window_size": window if local else None}, children=[attn, mlp])
        layers.append(layer)
        layer_kinds.append(kind)
        entries.append(entry)
        exits.append(exit_node)

    embedding_ref = ref(590, 598, "GemmaForCausalLM · lookup and √h scaling")
    tied_ref = ref(608, 620, "GemmaForCausalLM · reuse embedder.weight")
    embedding_impl = ref(143, 163, "Embedding · parameter and lookup")
    sampler_project = ref(46, 50, "Sampler · positions and tied projection")
    sampler_cap = ref(53, 56, "Sampler · final logit soft-capping")
    sampler_choice = ref(58, 88, "Sampler · greedy or temperature / top-p / top-k")
    token = node("gemma2/tokens", "Token IDs", "input", [forward], attrs={"shape": "[B,T]"})
    embed = op("gemma2/embed", "Token Embedding", "embedding", [embedding_ref, embedding_impl])
    weight = node("gemma2/embed_weight", "Shared Embedding / LM Weight", "state",
                  [tied_ref, embedding_impl, variant, defaults], attrs={"shape": f"[{vocab},{hidden}]",
                  "storage": "embedder.weight", "configured_dtype": config["dtype"]}, state="parameter")
    scaled = op("gemma2/scale", f"Embedding × √{hidden}", "activation", [embedding_ref, variant],
                attrs={"scale_dtype": "hidden_states.dtype"})
    body = node("gemma2/backbone", "Decoder Backbone", "module", [variant, layer_sequence],
                children=layers, attrs={"layers": len(layers), "schedule": "Local / Global alternation"})
    body["repeatCount"] = len(layers)
    norm = op("gemma2/norm", "Final RMSNorm", "norm", [ref(495, 506, "GemmaModel · final normalization"), rms])
    positions = op("gemma2/positions", "Select Output Positions", "split", [sampler_project],
                   attrs={"axis": 1, "generate_output_positions": "one output position per step"})
    head = op("gemma2/head", "Tied Vocabulary Projection", "linear", [sampler_project, tied_ref])
    cap = op("gemma2/final_cap", f"Final Logit Soft-cap · {final_cap:g}", "activation", [sampler_cap, variant],
             attrs={"formula": f"{final_cap:g} × tanh(logits / {final_cap:g})"})
    sample = op("gemma2/sample", "Select Next Token", "sample", [sampler_choice], attrs={
        "greedy": "temperatures is None → argmax",
        "sampling": "temperature scales logits in place → FP32 probabilities → top-p, top-k → multinomial",
    })
    logits = node("gemma2/logits", "Returned Logits", "output", [sampler_choice, tied_ref],
                  attrs={"shape": logits_shape, "greedy": "soft-capped", "sampling": "soft-capped and temperature-scaled"})
    next_token = node("gemma2/output", "Next Token IDs", "output", [sampler_choice, tied_ref], attrs={"shape": "[B]"})
    edge(token, embed, "input_token_ids", embedding_ref, "[B,T]")
    edge(weight, embed, "embedding table", embedding_impl, f"[{vocab},{hidden}]", semantic="parameter")
    edge(embed, scaled, "token embeddings", embedding_ref, hidden_shape)
    edge(scaled, entries[0], "scaled embeddings", forward, hidden_shape)
    edge(exits[-1], norm, "last decoder hidden", layer_sequence, hidden_shape)
    edge(norm, positions, "normalized sequence", sampler_project, hidden_shape)
    edge(positions, head, "selected hidden state", sampler_project, f"[B,{hidden}]")
    edge(weight, head, "tied weight transpose", tied_ref, f"[{vocab},{hidden}]", semantic="parameter")
    edge(head, cap, "vocab logits", sampler_cap, logits_shape)
    edge(cap, sample, "capped logits", sampler_choice, logits_shape)
    edge(sample, logits, "returned logits", sampler_choice, logits_shape)
    edge(sample, next_token, "next token", sampler_choice, "[B]")
    root = node("gemma2/model", "Gemma 2 2B", "module", [variant, forward],
                children=[token, embed, weight, scaled, body, norm, positions, head, cap, sample, logits, next_token])
    graph = dict(schema_version="model_architecture_graph.v1", metadata=dict(
        modelId="gemma-2-2b", revision=REVISION, defaultLayer=0, config=config,
        sourceScope="Official PyTorch 2b-v2 static inference graph; generate() supplies one output position",
        layerIds=[layer["id"] for layer in layers], layerKinds=layer_kinds,
        unknowns=["Deployment precision and kernels", "Runtime measurements", "Actual prompt, batch and cache lengths"]),
        roots=[root], edges=edges, sources=sources)

    def walk(item):
        yield item["id"]
        for child in item["children"]:
            yield from walk(child)

    ids = list(walk(root))
    assert len(ids) == len(set(ids))
    assert len(edges) == len({item["id"] for item in edges})
    assert all(item[end] in ids for item in edges for end in ("source", "target"))
    return graph, texts


def outputs():
    graph, sources = build()
    compact = dict(ensure_ascii=False, separators=(",", ":"))
    return {
        "model_architecture_graph.json": json.dumps(graph, **compact) + "\n",
        "offline-data.js": "// Generated by build-model.py.\nwindow.PtoGemma2OfflineData = "
                           + json.dumps({"graph": graph, "sources": sources}, **compact) + ";\n",
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for name, content in outputs().items():
        file = ROOT / name
        if args.check:
            if not file.is_file() or file.read_text(encoding="utf-8") != content:
                parser.exit(1, f"Stale model asset {name}. Run build-model.py.\n")
        else:
            file.write_text(content, encoding="utf-8")
