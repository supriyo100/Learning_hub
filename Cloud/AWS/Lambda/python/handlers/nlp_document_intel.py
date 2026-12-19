"""Two functions: start (S3 trigger) and finish (SNS trigger). Env: TOPIC, TEXTRACT_ROLE. Handlers: nlp_document_intel.start / .finish"""
import json, os, boto3

tx = boto3.client("textract")

def start(event, ctx):                                   # trigger: S3 ObjectCreated
    rec = event["Records"][0]["s3"]
    job = tx.start_document_analysis(
        DocumentLocation={"S3Object": {"Bucket": rec["bucket"]["name"], "Name": rec["object"]["key"]}},
        FeatureTypes=["TABLES", "FORMS"],
        NotificationChannel={"SNSTopicArn": os.environ["TOPIC"], "RoleArn": os.environ["TEXTRACT_ROLE"]},
    )
    return job["JobId"]

def finish(event, ctx):                                  # trigger: SNS
    msg = json.loads(event["Records"][0]["Sns"]["Message"])
    if msg["Status"] != "SUCCEEDED":
        raise RuntimeError(f"textract {msg['JobId']} {msg['Status']}")
    blocks, token = [], None
    while True:
        r = tx.get_document_analysis(JobId=msg["JobId"], **({"NextToken": token} if token else {}))
        blocks += r["Blocks"]; token = r.get("NextToken")
        if not token: break
    lines = [b["Text"] for b in blocks if b["BlockType"] == "LINE"]
    # ...redact PII with Comprehend, then write fields to DynamoDB
    return len(lines)
