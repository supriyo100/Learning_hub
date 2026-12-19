"""Publish an immutable version, shift 10 percent of traffic to it, then promote or roll back.

    python 11_versions_aliases.py canary      # new version gets 10% on alias 'live'
    python 11_versions_aliases.py promote     # 100% to the newest version
    python 11_versions_aliases.py rollback    # back to the previous version
"""
import sys

from common import FUNCTION, client

lam = client("lambda")
action = sys.argv[1] if len(sys.argv) > 1 else "canary"
ALIAS = "live"

def versions():
    out = [v["Version"] for p in lam.get_paginator("list_versions_by_function").paginate(FunctionName=FUNCTION)
           for v in p["Versions"] if v["Version"] != "$LATEST"]
    return sorted(out, key=int)

try:
    alias = lam.get_alias(FunctionName=FUNCTION, Name=ALIAS)
except lam.exceptions.ResourceNotFoundException:
    v = lam.publish_version(FunctionName=FUNCTION, Description="first release")["Version"]
    lam.create_alias(FunctionName=FUNCTION, Name=ALIAS, FunctionVersion=v)
    print(f"created alias {ALIAS} -> {v}"); sys.exit()

if action == "canary":
    new = lam.publish_version(FunctionName=FUNCTION, Description="canary")["Version"]
    lam.update_alias(FunctionName=FUNCTION, Name=ALIAS, RoutingConfig={"AdditionalVersionWeights": {new: 0.10}})
    print(f"{ALIAS}: {alias['FunctionVersion']} gets 90%, {new} gets 10%")
elif action == "promote":
    cfg = alias.get("RoutingConfig", {}).get("AdditionalVersionWeights", {})
    new = next(iter(cfg), versions()[-1])
    lam.update_alias(FunctionName=FUNCTION, Name=ALIAS, FunctionVersion=new, RoutingConfig={"AdditionalVersionWeights": {}})
    print(f"{ALIAS} -> {new} (100%)")
elif action == "rollback":
    prev = versions()[-2]
    lam.update_alias(FunctionName=FUNCTION, Name=ALIAS, FunctionVersion=prev, RoutingConfig={"AdditionalVersionWeights": {}})
    print(f"{ALIAS} -> {prev}")

# Optional: keep environments warm for latency-critical aliases (billed while configured).
# lam.put_provisioned_concurrency_config(FunctionName=FUNCTION, Qualifier=ALIAS, ProvisionedConcurrentExecutions=2)
