import json
from pathlib import Path
from typing import Any

CASES = json.loads(
    (Path(__file__).resolve().parents[1] / "fixtures" / "profile-cases.json").read_text(
        encoding="utf-8"
    )
)


def expand(value: Any) -> Any:
    """Long values are written as {repeat, times, suffix} in the shared case file."""
    if isinstance(value, dict):
        return value["repeat"] * value["times"] + value.get("suffix", "")
    return value


def expand_input(raw: dict[str, Any]) -> dict[str, Any]:
    return {field: expand(value) for field, value in raw.items()}


VALID = [(case["id"], expand_input(case["input"])) for case in CASES["valid"]]
INVALID = [
    (case["id"], expand_input(case["input"]), case["errors"])
    for case in CASES["invalid"]
]
