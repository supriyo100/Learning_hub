"""Log Docker in with a boto3 token, then tag and push (changes AWS).

Usage: AWS_REGION=ap-south-1 python push_workflow.py ai-inference-api:v1.0.0
"""

import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from backend import ecr_manager as ecr

local = sys.argv[1]
auth = ecr.authenticate_ecr(ecr.get_client())
remote = f"{auth.registry}/{local if ':' in local else local + ':latest'}"
# The password goes over stdin so it never shows up in the process list or shell history.
subprocess.run(
    ["docker", "login", "--username", auth.username, "--password-stdin", auth.registry],
    input=auth.password,
    text=True,
    check=True,
)
subprocess.run(["docker", "tag", local, remote], check=True)
if os.environ.get("CONFIRM_PUSH") != "yes":
    sys.exit(f"Set CONFIRM_PUSH=yes to push {remote}")
subprocess.run(["docker", "push", remote], check=True)
