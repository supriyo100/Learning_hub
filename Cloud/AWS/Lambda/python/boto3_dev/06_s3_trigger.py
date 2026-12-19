"""Invoke the function when objects land under a prefix. Usage: python 06_s3_trigger.py my-bucket uploads/ .jpg"""
import sys

from common import FUNCTION, account_id, client, function_arn

bucket = sys.argv[1]
prefix = sys.argv[2] if len(sys.argv) > 2 else "uploads/"
suffix = sys.argv[3] if len(sys.argv) > 3 else ""
lam, s3 = client("lambda"), client("s3")

lam.add_permission(FunctionName=FUNCTION, StatementId=f"s3-{bucket}", Action="lambda:InvokeFunction",
                   Principal="s3.amazonaws.com", SourceArn=f"arn:aws:s3:::{bucket}", SourceAccount=account_id())

# put_bucket_notification_configuration REPLACES everything, so read the current config and merge.
current = s3.get_bucket_notification_configuration(Bucket=bucket)
current.pop("ResponseMetadata", None)
rules = [{"Name": "prefix", "Value": prefix}] + ([{"Name": "suffix", "Value": suffix}] if suffix else [])
current.setdefault("LambdaFunctionConfigurations", []).append({
    "Id": f"{FUNCTION}-{prefix.strip('/')}", "LambdaFunctionArn": function_arn(),
    "Events": ["s3:ObjectCreated:*"], "Filter": {"Key": {"FilterRules": rules}}})
s3.put_bucket_notification_configuration(Bucket=bucket, NotificationConfiguration=current)
print(f"s3://{bucket}/{prefix}*{suffix} now invokes {FUNCTION}")
