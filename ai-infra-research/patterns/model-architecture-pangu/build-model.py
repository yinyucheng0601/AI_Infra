"""Project the checked-in OpenPanGu source/config snapshot into model_architecture_graph.v1."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL = "pangu_v2_moe.py"
ATTENTION = "npu_pangu.py"
MTP = "pangu_v2_moe_mtp.py"
REVISION = "5c79ac6a9f83a10ea8ead912f2a7ff293a940c3f"
CONFIG = "config.json"
DRAFTER = "patch_eagle.py"
SNAPSHOT = {
    MODEL: "components/omni-npu/src/omni_npu/v1/models/pangu/pangu_v2_moe.py",
    ATTENTION: "components/omni-npu/src/omni_npu/v1/layers/attention/npu_pangu.py",
    MTP: "components/omni-npu/src/omni_npu/v1/models/pangu/pangu_v2_moe_mtp.py",
    DRAFTER: "components/omni-npu/src/omni_npu/vllm_patches/patches/common/patch_eagle.py",
    CONFIG: "tools/quant/jointfix/tests/fixtures/pangu_92B/config.json",
    "LICENSE": "LICENSE",
}


def build():
    raw = {name: (ROOT / "sources" / name).read_bytes() for name in SNAPSHOT}
    texts = {name: content.decode("utf-8") for name, content in raw.items()}
    source_lines = {name: text.splitlines() for name, text in texts.items()}
    config = json.loads(texts[CONFIG])
    edges = []
    layer_count = config["num_hidden_layers"]
    dense_count = config["first_k_dense_replace"]
    hidden = config["hidden_size"]
    streams = config["mhc_num_stream"]
    main_shape = f"[T,{hidden}]"
    hc_shape = f"[T,{streams},{hidden}]"
    block_norms = config["block_post_layernorm_idx"]
    windows = dict(zip(config["swa_layers"], config["sliding_window_list"], strict=True))
    assert set(range(layer_count)) - windows.keys() == set(config["dsa_layers"])
    assert streams > 1 and config["sandwich_norm"]
    assert {key: source_lines[key][line - 1].strip().split("(")[0] for key, line in
            [(MODEL, 1263), (ATTENTION, 615), (MTP, 138)]} == {
        MODEL: "class OpenPanguV2DecoderLayer",
        ATTENTION: "class NPUPanguSparseAttention",
        MTP: "class OpenPanguV2MultiTokenPredictor",
    }, "Source revision changed. Review cited ranges and remap the graph."

    def ref(path, start, end, symbol):
        lines = source_lines[path]
        assert 0 < start <= end <= len(lines), (path, start, end)
        while start < end and not lines[start - 1].strip():
            start += 1
        while end > start and not lines[end - 1].strip():
            end -= 1
        assert lines[start - 1].strip(), (path, start, end)
        return dict(source_id=path, path="sources/" + path, line_start=start, line_end=end,
                    symbol=symbol, evidence="source")

    def cfg(key):
        line = next(i for i, text in enumerate(source_lines[CONFIG], 1)
                    if text.lstrip().startswith(f'"{key}":'))
        return ref(CONFIG, line, line, key)

    def node(id, label, kind, refs, *, children=(), attrs=None, state=None, **presentation):
        item = dict(id=id, label=label, kind=kind, children=list(children), origin="source",
                    dataState="verified", attrs=attrs or {}, sourceRefs=refs)
        if state:
            item["stateType"] = state
        if presentation:
            item["presentation"] = presentation
        return item

    def connect(source, target, name, refs, *, shape=None, semantic="activation", scope=None,
                cross_layer=False):
        tensor = {"name": name}
        if shape:
            tensor["shape"] = shape
        item = dict(id=f"{source['id']}->{target['id']}:{name}", source=source["id"],
                    target=target["id"], semanticEdgeType=semantic, tensor=tensor, provenance=refs)
        if scope:
            item["residualScope"] = scope
        if cross_layer:
            item["crossLayer"] = True
        edges.append(item)

    model_forward = ref(MODEL, 2069, 2119, "OpenPanguV2Model.forward")
    layer_init = ref(MODEL, 1277, 1366, "OpenPanguV2DecoderLayer.__init__")
    layer_attn = ref(MODEL, 1731, 1740, "OpenPanguV2DecoderLayer.forward · self_attn")
    layer_ffn = ref(MODEL, 1758, 1794, "OpenPanguV2DecoderLayer.forward · Attention / FFN transitions")
    sandwich = ref(MODEL, 1514, 1653, "mhc_sandwich_norm_post_pre")
    tail = ref(MODEL, 2041, 2056, "OpenPanguV2Model.__init__ · _tail_refs")
    dense = ref(MODEL, 174, 196, "OpenPanguV2MLP.forward")
    attention_config = ref(ATTENTION, 639, 657, "NPUPanguSparseAttention.__init__ · SWA / DSA")
    attention_forward = ref(ATTENTION, 1296, 1337, "NPUPanguSparseAttention._forward_decode")
    prolog = ref(ATTENTION, 2720, 2742, "NPUPanguSparseAttention._mla_prolog")
    kv_update = ref(ATTENTION, 2849, 2887, "NPUPanguSparseAttention · KV update")
    mtp_dispatch = ref(MTP, 138, 198, "OpenPanguV2MultiTokenPredictor · spec_step_idx")

    def build_attention(id, is_swa):
        refs = [attention_forward, attention_config]
        query = node(id + "/query", "Q Projection / RoPE", "op", [prolog, ref(ATTENTION, 2814, 2849, "Q projection and rotary transform")], opCategory="rope")
        kv = node(id + "/kv", "KV Projection / Cache Update", "op", [kv_update], opCategory="linear")
        cache = node(id + "/cache", "MLA KV Cache", "state", [kv_update, attention_forward],
                     state="cache", glyph="kv-cache")
        compute = node(id + "/compute", "Sliding Window Attention" if is_swa else "Dynamic Sparse Attention", "op",
                       refs, opCategory="attention")
        epilog = node(id + "/output", "MLA Output Projection", "op",
                      [ref(ATTENTION, 3369, 3416, "NPUPanguSparseAttention._mla_epilog")], opCategory="linear")
        children = [query, kv, cache]
        inputs = [query, kv]
        rows = [[query["id"], kv["id"]], [cache["id"]]]
        connect(kv, cache, "KV write", [kv_update], semantic="state")
        connect(cache, compute, "KV read", refs, semantic="state")
        connect(query, compute, "q_nope, q_pe", refs)
        if not is_swa:
            select = node(id + "/index", "Indexer · Candidate Selection", "op",
                          [ref(ATTENTION, 2679, 2699, "NPUPanguSparseAttention · DSA indexer"), cfg("index_topk")],
                          attrs={"index_topk":config["index_topk"]}, opCategory="topk")
            inputs.append(select)
            children.append(select)
            connect(query, select, "q_lora", [prolog, select["sourceRefs"][0]])
            rows[-1].append(select["id"])
            connect(select, compute, "topk_indices", refs)
        children.extend([compute, epilog])
        rows.extend([[compute["id"]], [epilog["id"]]])
        module = node(id, "Attention · " + ("SWA" if is_swa else "DSA"), "module", refs,
                      children=children, centerRows=True)
        module["layout"] = {"rows": rows}
        return module, inputs, epilog

    def build_ffn(id, is_dense):
        if is_dense:
            gate = node(id + "/gate", "Gate / Up Projection", "op", [dense], opCategory="linear")
            act = node(id + "/act", "SwiGLU", "op", [dense], opCategory="activation")
            down = node(id + "/down", "Down Projection", "op", [dense], opCategory="linear")
            connect(gate, act, "gate_up", [dense])
            connect(act, down, "act", [dense])
            return node(id, "Dense MLP", "module", [dense, cfg("first_k_dense_replace")], children=[gate, act, down]), (gate,), down
        init = ref(MODEL, 224, 291, "OpenPanguV2MOE.__init__")
        dispatch = ref(MODEL, 318, 374, "OpenPanguV2MOE.forward / _forward_single")
        router = node(id + "/router", "Router Projection", "op", [init], opCategory="gate")
        top = node(id + "/topk", "Top-K Experts", "op", [init, cfg("num_experts_per_tok")],
                   attrs={"active_experts":config["num_experts_per_tok"]}, opCategory="topk")
        routed = node(id + "/routed", "Routed Expert MLP", "op", [init, dispatch],
                      attrs={"routed_experts":config["n_routed_experts"]}, opCategory="linear")
        shared = node(id + "/shared", "Shared Expert MLP", "op", [init, dense],
                      attrs={"shared_experts":config["n_shared_experts"]}, opCategory="linear")
        shared_add = ref(MODEL, 396, 406, "OpenPanguV2MOE · routed plus shared output")
        combine = node(id + "/combine", "Add Shared Expert", "op", [shared_add, init],
                       residualVariant="add")
        connect(router, top, "router logits", [init])
        connect(top, routed, "expert selection", [init, dispatch], semantic="control")
        connect(routed, combine, "routed result", [shared_add])
        connect(shared, combine, "shared result", [shared_add])
        module = node(id, "MoE", "module", [init, dispatch, cfg("first_k_dense_replace")],
                      children=[router, top, routed, shared, combine], centerRows=True)
        module["layout"] = {"rows": [[router["id"], shared["id"]], [top["id"]], [routed["id"]], [combine["id"]]]}
        return module, (router, routed, shared), combine

    def build_sublayer(id, role, compute, inputs, result, forward_ref):
        is_attention = role == "attention"
        previous = tail if is_attention else layer_ffn
        pre_norm_label = "Attention Pre RMSNorm" if is_attention else "FFN Pre RMSNorm"
        post_norm_label = "Attention Post RMSNorm" if is_attention else "FFN Post RMSNorm"
        pre = node(id + "/pre", "HC Pre / Sinkhorn", "op", [previous, sandwich], opCategory="mix")
        pre_norm = node(id + "/pre_norm", pre_norm_label, "op", [previous, sandwich], opCategory="norm")
        post_norm = node(id + "/post_norm", post_norm_label, "op", [forward_ref, sandwich], opCategory="norm")
        entry = node(id + "/residual", "Residual Streams", "state", [previous, sandwich],
                     attrs={"shape":hc_shape}, state="input")
        merge = node(id + "/merge", "HC Post", "op", [forward_ref, sandwich], residualVariant="add")
        connect(entry, pre, "residual", [previous, sandwich], shape=hc_shape)
        connect(pre, pre_norm, "mixed hidden", [previous, sandwich], shape=main_shape)
        for op in inputs:
            connect(pre_norm, op, "hidden_states", [forward_ref], shape=main_shape)
        connect(result, post_norm, "block output", [forward_ref, sandwich], shape=main_shape)
        connect(post_norm, merge, "normalized block output", [forward_ref, sandwich], shape=main_shape)
        connect(pre, merge, "h_post, h_res", [previous, sandwich], semantic="state")
        connect(entry, merge, "residual bypass", [previous, sandwich], shape=hc_shape,
                semantic="residual", scope=id)
        name = "Attention" if is_attention else "FFN"
        return node(id, f"mHC {name} · Sandwich Norm", "module", [forward_ref, sandwich, cfg("sandwich_norm")],
                    children=[entry, pre, pre_norm, compute, post_norm, merge], role=role), entry, merge

    layers = []
    layer_kinds = []
    entries, exits = [], []
    for i in range(layer_count):
        id = "pangu/layer/" + str(i)
        is_swa, is_dense = i in windows, i < dense_count
        attn, attn_inputs, attn_result = build_attention(id + "/attn", is_swa)
        ffn, ffn_inputs, ffn_result = build_ffn(id + ("/mlp" if is_dense else "/moe"), is_dense)
        attn_group, entry, attn_exit = build_sublayer(id + "/attention", "attention", attn, attn_inputs, attn_result, layer_attn)
        ffn_group, ffn_entry, output = build_sublayer(id + "/ffn", "ffn", ffn, ffn_inputs, ffn_result, layer_ffn)
        # Keep compute inside its semantic sublayer, preserving stable object IDs.
        connect(attn_exit, ffn_entry, "attention residual result", [layer_ffn, sandwich], shape=hc_shape)
        children = [attn_group, ffn_group]
        if i in block_norms:
            block = node(id + "/block_norm", "Block Post RMSNorm", "op",
                         [ref(MODEL, 1389, 1396, "block_post_layernorm_idx"), layer_ffn, cfg("block_post_layernorm_idx")],
                         attrs={"normalized_features":streams * hidden}, opCategory="norm")
            children.append(block)
            connect(output, block, "merged residuals", [layer_ffn, sandwich], shape=hc_shape)
            output = block
        tags = ["SWA" if is_swa else "DSA", "Dense" if is_dense else "MoE"]
        layer_kinds.append(tags)
        attrs = dict(index=i, attention=tags[0], ffn=tags[1], block_post_norm=i in block_norms, mhc_streams=streams)
        if is_swa:
            attrs["window_tokens"] = windows[i]
        layers.append(node(id, f"Decoder Layer · L{i}", "module", [layer_init, layer_attn, layer_ffn, attention_config],
                           attrs=attrs, children=children))
        entries.append(entry)
        exits.append(output)
    for output, entry in zip(exits[:-1], entries[1:], strict=True):
        connect(output, entry, "next layer residual", [tail, model_forward], shape=hc_shape, cross_layer=True)

    embedding = ref(MODEL, 1989, 2008, "OpenPanguV2Model.__init__ · embedding and make_layers")
    head_src = ref(MODEL, 2255, 2264, "OpenPanguV2ForCausalLM.compute_logits")
    token = node("pangu/tokens", "Token IDs", "input", [model_forward], attrs={"shape":"[T]"})
    embed = node("pangu/embed", "Token Embedding", "op", [embedding, model_forward], opCategory="embedding")
    embed_weight = node("pangu/embed_weight", "Embedding Weight", "state", [embedding, cfg("vocab_size"), cfg("hidden_size")],
                        attrs={"shape":f"[{config['vocab_size']},{hidden}]"}, state="parameter")
    expand = node("pangu/expand", "Expand mHC Streams", "op", [model_forward, cfg("mhc_num_stream")], opCategory="expand")
    body = node("pangu/backbone", "Decoder Backbone", "module", [embedding, model_forward, cfg("num_hidden_layers")],
                children=layers, attrs={"layers":layer_count, "dense_layers":dense_count, "moe_layers":layer_count-dense_count})
    body["repeatCount"] = layer_count
    collapse = node("pangu/collapse", "Final HC Pre", "op", [tail, sandwich], opCategory="mix")
    norm = node("pangu/norm", "Final RMSNorm", "op", [tail, sandwich], opCategory="norm")
    head = node("pangu/head", "LM Head", "op", [head_src], opCategory="linear")
    head_weight = node("pangu/head_weight", "LM Head Weight", "state",
                       [ref(MODEL, 2194, 2207, "OpenPanguV2ForCausalLM.__init__ · lm_head"), cfg("tie_word_embeddings")],
                       attrs={"shape":f"[{config['vocab_size']},{hidden}]"}, state="parameter")
    logits = node("pangu/logits", "Logits", "output", [head_src], attrs={"shape":f"[T,{config['vocab_size']}]"})
    connect(token, embed, "input_ids", [model_forward])
    connect(embed_weight, embed, "weight", [embedding], semantic="parameter")
    connect(embed, expand, "embeddings", [model_forward], shape=main_shape)
    connect(expand, entries[0], "initial streams", [model_forward], shape=hc_shape)
    connect(exits[-1], collapse, "final streams", [tail, sandwich], shape=hc_shape)
    connect(collapse, norm, "mixed hidden", [tail, sandwich], shape=main_shape)
    connect(norm, head, "hidden_states", [head_src], shape=main_shape)
    connect(head_weight, head, "weight", [head_src], semantic="parameter")
    connect(head, logits, "logits", [head_src], shape=f"[T,{config['vocab_size']}]")

    proposer = ref(DRAFTER, 960, 1030, "draft proposer · target context and previous step state")
    draft_token = node("pangu/mtp/draft_tokens", "Draft Token IDs", "input", [mtp_dispatch])
    mtp_children = [draft_token]
    for index in range(config["num_nextn_predict_layers"]):
        number = layer_count + index
        child = node(f"pangu/mtp/{number}", f"MTP Predictor · L{number}", "module",
                     [mtp_dispatch, ref(MTP, 105, 136, "OpenPanguV2MultiTokenPredictorLayer.forward"), cfg("num_nextn_predict_layers")],
                     attrs={"spec_step_modulo": index, "inputs":"draft token embeddings, previous_hidden_states",
                            "decoder_mhc":"disabled for layer_idx >= num_hidden_layers"})
        mtp_children.append(child)
        connect(norm, child, "target context → initial predictor input", [model_forward, proposer, mtp_dispatch], shape=main_shape)
        connect(draft_token, child, "draft token input", [mtp_dispatch])
    mtp = node("pangu/mtp", "MTP · Speculative Decode", "module", [mtp_dispatch, cfg("num_nextn_predict_layers")],
               children=mtp_children, attrs={"routing":"spec_step_idx % num_mtp_layers"})
    root = node("pangu/model", "OpenPanGu V2", "module", [model_forward, head_src],
                children=[token, embed, embed_weight, expand, body, collapse, norm, head, head_weight, logits, mtp])
    sources = [dict(path=name, upstreamPath=original, bytes=len(raw[name]),
                    sha256=hashlib.sha256(raw[name]).hexdigest(), revision=REVISION, url=None,
                    kind="config" if name == CONFIG else "documentation" if name == "LICENSE" else "source",
                    role="supporting_evidence" if name == "LICENSE" else "source_of_truth")
               for name, original in SNAPSHOT.items()]
    graph = dict(schema_version="model_architecture_graph.v1",
                 metadata=dict(modelId="openpangu-v2-92b-fixture", sourceScope="source and repository 92B test fixture",
                               revision=REVISION, defaultLayer=2, config=config,
                               layerIds=[layer["id"] for layer in layers], layerKinds=layer_kinds,
                               unknowns=["Production checkpoint identity and deployment configuration",
                                         "Actual kernel fusion, TP/EP communication, and event timelines",
                                         "MTP runtime traversal and draft model configuration"]),
                 roots=[root], edges=edges, sources=sources)
    return graph, texts


def outputs():
    graph, sources = build()
    compact = dict(ensure_ascii=False, separators=(",", ":"))
    return {
        "model_architecture_graph.json": json.dumps(graph, **compact) + "\n",
        "offline-data.js": "// Generated by build-model.py.\nwindow.PtoPanGuOfflineData = "
                           + json.dumps({"graph":graph, "sources":sources}, **compact) + ";\n",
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
