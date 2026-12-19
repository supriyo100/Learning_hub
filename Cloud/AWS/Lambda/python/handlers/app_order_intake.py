"""SQS event source mapping with ReportBatchItemFailures. Env: TABLE. Wire with boto3_dev/07_sqs_trigger.py"""
import json, os, boto3
from botocore.exceptions import ClientError

table = boto3.resource("dynamodb").Table(os.environ["TABLE"])

def lambda_handler(event, ctx):
    failures = []
    for rec in event["Records"]:
        try:
            order = json.loads(rec["body"])
            table.put_item(Item=order, ConditionExpression="attribute_not_exists(order_id)")
        except ClientError as e:
            if e.response["Error"]["Code"] != "ConditionalCheckFailedException":   # duplicate = already done
                failures.append({"itemIdentifier": rec["messageId"]})
        except Exception:
            failures.append({"itemIdentifier": rec["messageId"]})
    return {"batchItemFailures": failures}       # needs ReportBatchItemFailures on the mapping
