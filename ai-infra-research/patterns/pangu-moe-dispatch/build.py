"""Extract the ordered MoE dispatch rules and package their source evidence."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
SOURCE_PATH = "components/omni-npu/src/omni_npu/v1/models/pangu/pangu_v2_moe.py"
DEFAULT = Path("/Users/yin/pto/model-architecture/sources/openPangu-2.0-Infer") / SOURCE_PATH


def method(owner, name):
    return next(node for node in owner.body if getattr(node, "name", None) == name)


def extract(source):
    raw = source.read_bytes()
    code = raw.decode("utf-8")
    lines = code.splitlines()
    tree = ast.parse(code)
    moe = method(tree, "OpenPanguV2MOE")
    dispatch = method(moe, "_forward_single")
    spans = {}

    def evidence(key, start, end):
        spans[key] = {"start": start, "end": end, "lines": lines[start - 1:end]}

    ctor = method(method(tree, "OpenPanguV2DecoderLayer"), "__init__")
    use_moe = next(node for node in ctor.body if isinstance(node, ast.If)
                   and any(isinstance(call, ast.Call) and isinstance(call.func, ast.Name)
                           and call.func.id == "OpenPanguV2MOE" for call in ast.walk(node)))
    evidence("decoder", use_moe.lineno, use_moe.end_lineno)
    forward = method(moe, "forward")
    evidence("entry", forward.lineno, forward.end_lineno)
    evidence("dispatch", dispatch.lineno, dispatch.end_lineno)

    rules = []
    statement = dispatch.body[-1]
    anchor = statement.lineno
    while True:
        condition = statement.test if isinstance(statement, ast.If) else None
        call = statement.body[0].value if condition else statement.value
        target = call.func.attr
        flag = next((ast.literal_eval(kw.value) for kw in call.keywords
                     if kw.arg == "use_allreduce"), None)
        if not condition:
            key, kind, strategy = "fallback", "fallback", None
        elif isinstance(condition, ast.Attribute) and ast.unparse(condition) == "self.on_ascend950":
            key, kind, strategy = "ascend950", "ascend950", None
        else:
            varying = condition.values[-1] if isinstance(condition, ast.BoolOp) else condition
            strategy = ast.literal_eval(varying.comparators[0])
            assert ast.unparse(varying) == f"self.moe_comm_strategy == {strategy!r}"
            kind = "tp_strategy" if isinstance(condition, ast.BoolOp) else "strategy"
            if kind == "tp_strategy":
                assert ast.unparse(condition) == f"self.tp_size > 1 and {ast.unparse(varying)}"
            key = strategy
        assert ast.unparse(call.args[0]) == "hidden_states"
        evidence(key, anchor, call.end_lineno)
        impl = method(moe, target)
        evidence(target, impl.lineno, min(impl.end_lineno, impl.lineno + 24))
        rules.append({"id": key, "kind": kind, "strategy": strategy, "target": target, "useAllreduce": flag})
        if not condition:
            break
        assert len(statement.orelse) == 1
        statement = statement.orelse[0]
        anchor = statement.lineno if isinstance(statement, ast.If) else statement.lineno - 1

    # Run the isolated source dispatcher against stubs. No model dependencies are imported.
    namespace = {"torch": type("Torch", (), {"Tensor": object})}
    module = ast.Module(body=[dispatch], type_ignores=[])
    exec(compile(module, str(source), "exec"), namespace)
    cases = []
    for on950 in (False, True):
        for tp in (1, 2):
            for strategy in ["allreduce", "all2allv", "dispatch_combine", "allgather_reducescatter", "other"]:
                state = {"on_ascend950": on950, "tp_size": tp, "moe_comm_strategy": strategy}
                for target in {rule["target"] for rule in rules}:
                    state[target] = lambda _, use_allreduce=None, name=target: [name, use_allreduce]
                stub = type("Stub", (), {})()
                stub.__dict__.update(state)
                result = namespace["_forward_single"](stub, None)
                cases.append({"on950": on950, "tp": tp, "strategy": strategy, "result": result})
    revision = subprocess.check_output(["rtk", "git", "-C", str(source.parent), "rev-parse", "HEAD"], text=True).strip()
    return {"source": SOURCE_PATH, "revision": revision, "sha256": hashlib.sha256(raw).hexdigest(),
            "rules": rules, "evidence": spans, "cases": cases}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", nargs="?", default=DEFAULT, type=Path)
    args = parser.parse_args()
    data = extract(args.source)
    (HERE / "evidence-graph.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    (HERE / "offline-data.js").write_text("window.PanguDispatchData = " + payload + "\n")
