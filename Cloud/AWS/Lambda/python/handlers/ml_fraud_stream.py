"""Kinesis event source mapping. Env: ENDPOINT, ALERTS. Wire with boto3_dev/07b_kinesis_trigger.py"""
import base64, json, os, boto3

sm = boto3.client("sagemaker-runtime")
sns = boto3.client("sns")

def lambda_handler(event, ctx):
    failures = []
    for rec in event["Records"]:
        seq = rec["kinesis"]["sequenceNumber"]
        try:
            tx = json.loads(base64.b64decode(rec["kinesis"]["data"]))        # data is base64
            r = sm.invoke_endpoint(EndpointName=os.environ["ENDPOINT"], ContentType="application/json", Body=json.dumps(tx))
            score = float(json.loads(r["Body"].read())["score"])
            if score > 0.9:
                sns.publish(TopicArn=os.environ["ALERTS"], Message=json.dumps({"tx": tx["id"], "score": score}))
        except Exception as e:
            print(json.dumps({"event": "score_failed", "seq": seq, "err": str(e)}))
            failures.append({"itemIdentifier": seq})
            break                       # keep order: report this and everything after it as failed
    return {"batchItemFailures": failures}
