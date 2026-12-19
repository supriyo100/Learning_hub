"""S3 ObjectCreated -> Rekognition. Env: TABLE, QUARANTINE, REVIEW. Wire with boto3_dev/06_s3_trigger.py"""
import os, urllib.parse, boto3

rk, s3, ddb, sns = (boto3.client("rekognition"), boto3.client("s3"),
                    boto3.resource("dynamodb").Table(os.environ["TABLE"]), boto3.client("sns"))

def lambda_handler(event, ctx):
    for rec in event["Records"]:
        bucket = rec["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(rec["s3"]["object"]["key"])
        img = {"S3Object": {"Bucket": bucket, "Name": key}}
        mod = rk.detect_moderation_labels(Image=img, MinConfidence=60)["ModerationLabels"]
        worst = max((m["Confidence"] for m in mod), default=0)
        if worst >= 90:
            s3.copy_object(Bucket=os.environ["QUARANTINE"], Key=key, CopySource={"Bucket": bucket, "Key": key})
            s3.delete_object(Bucket=bucket, Key=key)
            continue
        if worst >= 60:
            sns.publish(TopicArn=os.environ["REVIEW"], Message=f"review {key}: {[m['Name'] for m in mod]}")
        labels = [l["Name"] for l in rk.detect_labels(Image=img, MaxLabels=10, MinConfidence=80)["Labels"]]
        ddb.put_item(Item={"key": key, "labels": labels, "status": "review" if worst >= 60 else "public"})
