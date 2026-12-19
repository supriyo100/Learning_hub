"""Asynchronous invoke plus retry and failure-destination settings."""
import json
import os

from common import FUNCTION, client

lam = client("lambda")

r = lam.invoke(FunctionName=FUNCTION, InvocationType="Event", Payload=json.dumps({"name": "async"}).encode())
print("accepted with status", r["StatusCode"])                   # 202: queued, no result is returned

config = {"MaximumRetryAttempts": 1, "MaximumEventAgeInSeconds": 3600}
if os.environ.get("DLQ_ARN"):                                    # SQS or SNS ARN. The role needs sqs:SendMessage or sns:Publish.
    config["DestinationConfig"] = {"OnFailure": {"Destination": os.environ["DLQ_ARN"]}}
lam.put_function_event_invoke_config(FunctionName=FUNCTION, **config)
print("event invoke config:", config)
