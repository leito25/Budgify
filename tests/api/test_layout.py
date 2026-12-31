import ast
from pathlib import Path

API = Path(__file__).resolve().parents[2] / "api"
SHARED = API / "shared"
FEATURE_MODULES = (
    "api.routes",
    "api.search",
    "api.challenges",
    "api.sample_data",
    "api.personal_sample",
    "api.maintenance",
    "api.app",
)


def imported_modules(path: Path) -> list[str]:
    modules: list[str] = []
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.ImportFrom) and node.module:
            modules.append(node.module)
        elif isinstance(node, ast.Import):
            modules.extend(alias.name for alias in node.names)
    return modules


def is_module(name: str, package: str) -> bool:
    return name == package or name.startswith(package + ".")


def test_shared_code_does_not_import_feature_modules():
    offenders = [
        f"{path.name} -> {name}"
        for path in SHARED.glob("*.py")
        for name in imported_modules(path)
        if any(is_module(name, feature) for feature in FEATURE_MODULES)
    ]
    assert offenders == []


def test_routes_use_shared_modules_and_not_each_other():
    offenders = [
        f"{path.name} -> {name}"
        for path in (API / "routes").glob("*.py")
        for name in imported_modules(path)
        if is_module(name, "api")
        and not is_module(name, "api.shared")
        and not is_module(name, "api.search")
        and not is_module(name, "api.challenges")
        and not is_module(name, "api.personal_sample")
    ]
    assert offenders == []


def test_reusable_modules_live_in_shared_only():
    moved = ["auth", "db", "queries", "schemas", "settings", "tables"]
    assert [name for name in moved if (API / f"{name}.py").exists()] == []
    assert [name for name in moved if not (SHARED / f"{name}.py").exists()] == []
