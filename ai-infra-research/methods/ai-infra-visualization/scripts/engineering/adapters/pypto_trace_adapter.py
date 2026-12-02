from __future__ import annotations
from math import isfinite
from typing import Any

def valid_number(value: Any) -> bool:
    return type(value) is int or (type(value) is float and isfinite(value))

def valid_id(value: Any) -> bool:
    return type(value) is int or (isinstance(value, str) and bool(value.strip()))

def normalize_event(event: dict[str, Any], source_ref: str = "input", *, index: int | None = None) -> dict[str, Any]:
    """Normalize a trace-like event without inventing missing fields."""
    if not isinstance(event, dict):
        location = f" at index {index}" if index is not None else ""
        raise ValueError(f"Invalid trace record{location}: expected an object, got {type(event).__name__}")
    name = event.get("name") or event.get("op") or event.get("kernel") or "unknown"
    layer = event.get("layer") or ("instruction" if event.get("instruction") else "operator")
    allowed = {"model","operator","compiler","instruction","memory","hardware","runtime"}
    if not isinstance(layer, str) or layer not in allowed:
        layer = "runtime"
    identity = next(
        (event[key] for key in ("object_id", "id", "event_id") if valid_id(event.get(key))),
        f"unresolved:record:{index}" if index is not None else "unresolved:record",
    )
    observed = (
        valid_number(event.get("timestamp"))
        or (valid_number(event.get("duration")) and event["duration"] >= 0)
        or valid_id(event.get("event_id"))
        or valid_id(event.get("instruction"))
    )
    return {
        "object_id": str(identity), "object_type": event.get("object_type", "execution_event"),
        "layer": layer, "name": str(name),
        "evidence_level": "observed" if observed else "unknown",
        "source_ref": source_ref,
        "metadata": {k:v for k,v in event.items() if k not in {"id","object_id","name","op","kernel","layer","object_type"}}
    }

def trace_time(value: Any) -> int | float | None:
    """Chrome Trace timestamps and durations are in microseconds."""
    if isinstance(value, str):
        try:
            value = float(value)
        except ValueError:
            return None
    return value if valid_number(value) else None


def normalize_trace(
    events: list[dict[str, Any]] | dict[str, Any], source_ref: str = "input"
) -> list[dict[str, Any]]:
    """Normalize native Chrome Trace or an existing list of projected events."""
    native = isinstance(events, dict)
    if native:
        if "traceEvents" not in events:
            raise ValueError("Unsupported trace input: expected a traceEvents array")
        events = events["traceEvents"]
    if not isinstance(events, list):
        raise ValueError("Invalid trace input: expected an event array")
    native = native or any(
        isinstance(event, dict) and isinstance(event.get("ph"), str) for event in events
    )
    records = []
    indices_by_id = {}
    for index, event in enumerate(events):
        record = normalize_event(event, source_ref, index=index)
        if native:
            timestamp = trace_time(event.get("ts"))
            duration = trace_time(event.get("dur"))
            record["object_id"] = f"raw-{index}"
            record["layer"] = "runtime"
            record["evidence_level"] = "observed" if timestamp is not None else "unknown"
            record["metadata"] = {
                "record_index": index,
                "record": event,
                "time_unit": "us",
                "timestamp": timestamp,
                "duration": duration if duration is not None and duration >= 0 else None,
            }
        object_id = record["object_id"]
        if object_id in indices_by_id:
            first_index = indices_by_id[object_id]
            raise ValueError(f"Duplicate event ID {object_id!r} at index {index} (first at index {first_index})")
        indices_by_id[object_id] = index
        records.append(record)
    return records
