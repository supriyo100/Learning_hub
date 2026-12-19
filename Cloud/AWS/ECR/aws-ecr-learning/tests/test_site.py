"""Integrity of the site, diagrams, labs and the AWS commands they show."""

import json
import re
import subprocess
import sys
from pathlib import Path

import boto3
from botocore import xform_name

ROOT = Path(__file__).resolve().parents[1]
MMD = ROOT / "diagrams" / "mermaid"
DRAW = ROOT / "diagrams" / "excalidraw"


def _read(*globs: str) -> str:
    return "\n".join(p.read_text("utf-8") for g in globs for p in sorted(ROOT.glob(g)))


def test_every_script_and_stylesheet_exists():
    html = (ROOT / "index.html").read_text("utf-8")
    refs = re.findall(r'(?:src|href)="((?!https?:|data:|#)[^"]+)"', html)
    assert refs
    assert not [r for r in refs if not (ROOT / r).is_file()]


def test_bundle_is_current():
    result = subprocess.run([sys.executable, str(ROOT / "tools" / "build.py"), "--check"])
    assert result.returncode == 0, "run: python tools/build.py"


def test_diagrams_exist_and_are_all_referenced():
    mmd = {p.stem for p in MMD.glob("*.mmd")}
    draw = {p.stem for p in DRAW.glob("*.excalidraw")}
    assert len(mmd) >= 14 and len(draw) >= 3
    modules = _read("src/modules/*.js")
    assert not [n for n in mmd if f'"{n}"' not in modules], "unreferenced mermaid diagram"
    assert not [n for n in draw if f'"x:{n}"' not in modules], "unreferenced excalidraw diagram"


def test_excalidraw_files_are_valid():
    for path in DRAW.glob("*.excalidraw"):
        data = json.loads(path.read_text("utf-8"))
        assert data["type"] == "excalidraw" and data["elements"]
        ids = [e["id"] for e in data["elements"]]
        assert len(ids) == len(set(ids))
        for e in data["elements"]:
            for end in ("startBinding", "endBinding"):
                if e.get(end):
                    assert e[end]["elementId"] in ids


def test_fifteen_labs_with_required_sections():
    labs = sorted((ROOT / "labs").glob("lab*.md"))
    assert len(labs) == 15
    sections = [
        "Prerequisites",
        "Objective",
        "Commands",
        "Expected output",
        "Explanation",
        "Common errors",
        "Validation",
        "Cleanup",
    ]
    for lab in labs:
        text = lab.read_text("utf-8")
        assert not [s for s in sections if f"## {s}" not in text], lab.name


def test_aws_commands_use_real_operations_and_parameters():
    session = boto3.Session()
    custom = {
        ("ecr", "get-login-password"),
        ("ecr-public", "get-login-password"),
        ("eks", "update-kubeconfig"),
        ("sts", "get-caller-identity"),
    }
    text = _read("labs/*.md", "src/modules/*.js", "README.md", "diagrams/mermaid/*.mmd")
    # join shell and JS-string line continuations
    text = re.sub(r"\\+\r?\n\s*", " ", text)
    found, errors = 0, []
    for service, op, rest in re.findall(
        r"\baws (ecr-public|ecr|lambda|ecs|eks|iam|sts) ([a-z-]+)([^\n`|&<\"]*)", text
    ):
        if (service, op) in custom or op == "wait" or "-" not in op:
            continue
        model = session.client(service, region_name="us-east-1").meta.service_model
        operations = {xform_name(n, "-"): n for n in model.operation_names}
        if op not in operations:
            errors.append(f"{service} {op}: unknown operation")
            continue
        found += 1
        shape = model.operation_model(operations[op]).input_shape
        allowed = {xform_name(m, "-") for m in shape.members} if shape else set()
        allowed |= {"region", "query", "output", "profile", "no-cli-pager", "cli-input-json"}
        for flag in re.findall(r"--([a-z0-9-]+)", rest):
            if flag.removeprefix("no-") not in allowed and flag not in allowed:
                errors.append(f"{service} {op}: unknown --{flag}")
    assert not errors, sorted(set(errors))
    assert found >= 30, f"only {found} commands checked"


def test_every_asset_image_is_shown_once_and_copied():
    figures = json.loads((ROOT / "tools" / "figures.json").read_text("utf-8"))
    assert len({f["slug"] for f in figures}) == len(figures)
    assets = list((ROOT.parent / "assets").glob("*.jpg"))
    assert sorted(f["source"] for f in figures) == sorted(p.name for p in assets)
    assert not [f for f in figures if not (ROOT / "src" / "figures" / f"{f['slug']}.jpg").is_file()]
