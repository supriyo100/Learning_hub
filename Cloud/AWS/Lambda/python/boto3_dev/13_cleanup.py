"""Delete what the other scripts created, in reverse order. Missing resources are skipped."""
from botocore.exceptions import ClientError

from common import FUNCTION, ROLE_NAME, client

lam, iam, apigw, logs = client("lambda"), client("iam"), client("apigatewayv2"), client("logs")

def attempt(label, fn):
    try:
        fn(); print("deleted", label)
    except ClientError as e:
        print("skip   ", label, "-", e.response["Error"]["Code"])

for m in lam.list_event_source_mappings(FunctionName=FUNCTION)["EventSourceMappings"]:
    attempt(f"mapping {m['UUID']}", lambda m=m: lam.delete_event_source_mapping(UUID=m["UUID"]))
for api in apigw.get_apis()["Items"]:
    if api["Name"] == f"{FUNCTION}-api":
        attempt(f"api {api['ApiId']}", lambda api=api: apigw.delete_api(ApiId=api["ApiId"]))
attempt("function", lambda: lam.delete_function(FunctionName=FUNCTION))
attempt("log group", lambda: logs.delete_log_group(logGroupName=f"/aws/lambda/{FUNCTION}"))
for p in iam.list_attached_role_policies(RoleName=ROLE_NAME).get("AttachedPolicies", []):
    attempt(p["PolicyName"], lambda p=p: iam.detach_role_policy(RoleName=ROLE_NAME, PolicyArn=p["PolicyArn"]))
for name in iam.list_role_policies(RoleName=ROLE_NAME).get("PolicyNames", []):
    attempt(f"inline {name}", lambda name=name: iam.delete_role_policy(RoleName=ROLE_NAME, PolicyName=name))
attempt("role", lambda: iam.delete_role(RoleName=ROLE_NAME))
