"""The Python and JavaScript lifecycle simulators must agree."""

import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest
from backend.lifecycle_simulator import evaluate, validate

ROOT = Path(__file__).resolve().parents[1]


def _cases() -> list[dict]:
    rng = random.Random(7)
    cases = []
    for _ in range(60):
        images = [
            {
                "id": f"i{n}",
                "tags": rng.sample(["dev-1", "prod-1", "web", "test-2"], rng.randint(0, 2)),
                "pushed": rng.randint(0, 60),
                "pulled": rng.choice([None, rng.randint(0, 30)]),
            }
            for n in range(8)
        ]
        rules = []
        for priority in rng.sample([1, 2, 3], 3):
            selection = {
                "tagStatus": "tagged",
                "tagPatternList": [rng.choice(["dev*", "prod*", "*", "w*b"])],
                "countType": rng.choice(
                    ["imageCountMoreThan", "sinceImagePushed", "sinceImagePulled"]
                ),
                "countNumber": rng.randint(1, 30),
            }
            if selection["countType"] != "imageCountMoreThan":
                selection["countUnit"] = "days"
            rules.append(
                {"rulePriority": priority, "selection": selection, "action": {"type": "expire"}}
            )
        cases.append({"images": images, "policy": {"rules": rules}})
    return cases


@pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")
def test_python_matches_javascript():
    cases = _cases()
    script = (
        "import('./src/components/lifecycle-engine.ts').then(E=>{"
        "const c=JSON.parse(require('fs').readFileSync(0,'utf8'));"
        "console.log(JSON.stringify(c.map(x=>E.evaluate(x.images,x.policy))))})"
    )
    out = subprocess.run(
        ["node", "--experimental-strip-types", "--no-warnings", "-e", script],
        cwd=ROOT,
        input=json.dumps(cases),
        capture_output=True,
        text=True,
        check=True,
    )
    for case, js in zip(cases, json.loads(out.stdout), strict=True):
        py = evaluate(case["images"], case["policy"])
        assert {k: (v["outcome"], v["rule"]) for k, v in py.items()} == {
            k: (v["outcome"], v["rule"]) for k, v in js.items()
        }


def test_python_validation():
    rule = {"rulePriority": 1, "selection": {"tagStatus": "tagged"}, "action": {"type": "expire"}}
    assert any("tagPatternList" in e for e in validate({"rules": [rule]}))
