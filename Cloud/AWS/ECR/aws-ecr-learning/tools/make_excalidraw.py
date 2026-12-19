"""Write the three .excalidraw sources from a compact box-and-arrow description."""

import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "diagrams" / "excalidraw"
W, H = 200, 70
ORANGE, TEAL, BLUE, GREY = "#ffd8a8", "#96f2d7", "#a5d8ff", "#e9ecef"


def base(kind: str, ident: str, x: float, y: float, width: float, height: float, **extra) -> dict:
    return {
        "type": kind,
        "id": ident,
        "x": x,
        "y": y,
        "width": width,
        "height": height,
        "angle": 0,
        "strokeColor": "#1e1e1e",
        "backgroundColor": "transparent",
        "fillStyle": "solid",
        "strokeWidth": 2,
        "strokeStyle": "solid",
        "roughness": 1,
        "opacity": 100,
        "groupIds": [],
        "frameId": None,
        "roundness": None,
        "seed": 1,
        "version": 1,
        "versionNonce": 1,
        "isDeleted": False,
        "boundElements": [],
        "updated": 1,
        "link": None,
        "locked": False,
        **extra,
    }


def diagram(boxes: dict, arrows: list) -> dict:
    elements, rects = [], {}
    for key, (x, y, label, color) in boxes.items():
        rect = base("rectangle", key, x, y, W, H, backgroundColor=color)
        rect["boundElements"].append({"type": "text", "id": f"{key}-t"})
        lines = label.count("\n") + 1
        text = base(
            "text",
            f"{key}-t",
            x + 8,
            y + (H - 20 * lines) / 2,
            W - 16,
            20 * lines,
            text=label,
            originalText=label,
            fontSize=16,
            fontFamily=1,
            textAlign="center",
            verticalAlign="middle",
            containerId=key,
            lineHeight=1.25,
            autoResize=True,
        )
        rects[key] = rect
        elements += [rect, text]
    for n, (a, b) in enumerate(arrows):
        ra, rb = rects[a], rects[b]
        ax, ay, bx, by = ra["x"] + W / 2, ra["y"] + H / 2, rb["x"] + W / 2, rb["y"] + H / 2
        if abs(bx - ax) >= W:
            sign = 1 if bx > ax else -1
            start, end = (ax + sign * W / 2, ay), (bx - sign * W / 2, by)
        else:
            sign = 1 if by > ay else -1
            start, end = (ax, ay + sign * H / 2), (bx, by - sign * H / 2)
        dx, dy = end[0] - start[0], end[1] - start[1]
        arrow = base(
            "arrow",
            f"arrow{n}",
            *start,
            abs(dx),
            abs(dy),
            points=[[0, 0], [dx, dy]],
            startBinding={"elementId": a, "focus": 0, "gap": 1},
            endBinding={"elementId": b, "focus": 0, "gap": 1},
            startArrowhead=None,
            endArrowhead="arrow",
        )
        ra["boundElements"].append({"type": "arrow", "id": arrow["id"]})
        rb["boundElements"].append({"type": "arrow", "id": arrow["id"]})
        elements.append(arrow)
    return {
        "type": "excalidraw",
        "version": 2,
        "source": "ecr-learning",
        "elements": elements,
        "appState": {"viewBackgroundColor": "#ffffff"},
        "files": {},
    }


DIAGRAMS = {
    "ecr_architecture": diagram(
        {
            "dev": (0, 130, "Developer / CI", GREY),
            "reg": (280, 130, "ECR private registry\n(per account + Region)", ORANGE),
            "ecs": (580, 0, "ECS / Fargate", TEAL),
            "eks": (580, 130, "EKS pods", TEAL),
            "lam": (580, 260, "Lambda\n(same Region)", TEAL),
            "iam": (280, 0, "IAM + repo policy", BLUE),
            "ins": (280, 260, "Scanning", BLUE),
        },
        [
            ("dev", "reg"),
            ("reg", "ecs"),
            ("reg", "eks"),
            ("reg", "lam"),
            ("iam", "reg"),
            ("ins", "reg"),
        ],
    ),
    "image_lifecycle": diagram(
        {
            "src": (0, 0, "Source + Dockerfile", GREY),
            "bld": (260, 0, "docker build\nlayers + config", GREY),
            "tag": (520, 0, "docker tag\nregistry/repo:tag", GREY),
            "psh": (520, 140, "docker push", ORANGE),
            "ecr": (260, 140, "ECR stores blobs\n+ manifest (digest)", ORANGE),
            "scn": (0, 140, "Scan", BLUE),
            "dep": (0, 280, "Deploy by digest", TEAL),
            "rtn": (260, 280, "Lifecycle: keep,\narchive or expire", BLUE),
        },
        [
            ("src", "bld"),
            ("bld", "tag"),
            ("tag", "psh"),
            ("psh", "ecr"),
            ("ecr", "scn"),
            ("scn", "dep"),
            ("ecr", "rtn"),
        ],
    ),
    "production_architecture": diagram(
        {
            "git": (0, 0, "GitHub", GREY),
            "ci": (260, 0, "CI pipeline\ntest, build, scan", GREY),
            "ecr": (520, 0, "Amazon ECR", ORANGE),
            "ecs": (520, 140, "ECS / Fargate\nFastAPI inference", TEAL),
            "api": (260, 140, "API Gateway", BLUE),
            "web": (0, 140, "Frontend", GREY),
            "cw": (520, 280, "CloudWatch", BLUE),
            "dr": (780, 0, "Replica Region", ORANGE),
        },
        [
            ("git", "ci"),
            ("ci", "ecr"),
            ("ecr", "ecs"),
            ("web", "api"),
            ("api", "ecs"),
            ("ecs", "cw"),
            ("ecr", "dr"),
        ],
    ),
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in DIAGRAMS.items():
        (OUT / f"{name}.excalidraw").write_text(json.dumps(data, indent=1) + "\n", "utf-8")
