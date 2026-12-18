"""Inject the notebook's aggregate metrics into the HTML guide.

Run after executing the notebook:  uv run python Cloud/mlops_gcp_ehr/build_guide.py
"""

import json
from pathlib import Path

HERE = Path(__file__).parent
data = json.loads((HERE / "metrics_summary.json").read_text(encoding="utf-8"))
template = (HERE / "guide_template.html").read_text(encoding="utf-8")
assert "/*__DATA__*/null" in template, "placeholder missing from template"
html = template.replace("/*__DATA__*/null", json.dumps(data, separators=(",", ":")))
(HERE / "mlops_gcp_ehr_guide.html").write_text(html, encoding="utf-8")
print("wrote mlops_gcp_ehr_guide.html", len(html), "bytes")
