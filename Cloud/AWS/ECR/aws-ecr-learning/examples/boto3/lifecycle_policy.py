"""Preview a lifecycle policy. Applying it needs APPLY=<repository name> (can delete images)."""

import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from backend import ecr_manager as ecr
from backend.lifecycle_simulator import validate

repository = os.environ.get("REPOSITORY", "ai-inference-api")
policy = json.loads((Path(__file__).parent / "lifecycle-policy.json").read_text("utf-8"))
if errors := validate(policy):
    sys.exit("\n".join(errors))
client = ecr.get_client()
print("preview:", ecr.start_lifecycle_preview(client, repository, policy))
print(f"Review: aws ecr get-lifecycle-policy-preview --repository-name {repository}")
if apply := os.environ.get("APPLY"):
    ecr.put_lifecycle_policy(client, repository, policy, confirm=apply)
    print("applied")
