"""Shared helpers for the boto3 Lambda examples. Run every script from this folder.

Configuration comes from environment variables so nothing is hard-coded:
    AWS_REGION  (default us-east-1)   FUNCTION  (default demo-fn)   ROLE_NAME  (default demo-fn-role)
Credentials come from the normal boto3 chain (AWS_PROFILE, SSO, env vars, instance role).
"""
import io
import os
import time
import zipfile

import boto3
from botocore.config import Config

REGION = os.environ.get("AWS_REGION", "us-east-1")
FUNCTION = os.environ.get("FUNCTION", "demo-fn")
ROLE_NAME = os.environ.get("ROLE_NAME", "demo-fn-role")

# Adaptive retries absorb throttling; a long read timeout lets sync invokes run up to 15 minutes.
_CFG = Config(region_name=REGION, retries={"max_attempts": 5, "mode": "adaptive"}, read_timeout=910, connect_timeout=10)


def client(service: str):
    return boto3.client(service, config=_CFG)


def account_id() -> str:
    return client("sts").get_caller_identity()["Account"]


def role_arn(name: str = ROLE_NAME) -> str:
    return f"arn:aws:iam::{account_id()}:role/{name}"


def function_arn(name: str = FUNCTION) -> str:
    return client("lambda").get_function(FunctionName=name)["Configuration"]["FunctionArn"]


def zip_files(*paths: str) -> bytes:
    """Zip files into memory. Each file lands at the root of the archive, which is what Lambda expects."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in paths:
            z.write(p, arcname=os.path.basename(p))
    return buf.getvalue()


def retry(fn, *, attempts: int = 8, delay: float = 4.0, on=("InvalidParameterValueException",)):
    """IAM is eventually consistent: a brand-new role is rejected for a few seconds. Retry those errors."""
    for i in range(attempts):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            code = getattr(e, "response", {}).get("Error", {}).get("Code", "")
            if code not in on or i == attempts - 1:
                raise
            print(f"  waiting for IAM to propagate ({code}), retry {i + 1}/{attempts - 1}")
            time.sleep(delay)
