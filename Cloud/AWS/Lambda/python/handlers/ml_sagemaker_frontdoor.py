"""HTTP API -> SageMaker endpoint + Firehose log. Env: ENDPOINT, STREAM. Wire with boto3_dev/05_http_api.py"""
import json, os, boto3

smr = boto3.client("sagemaker-runtime")
fh  = boto3.client("firehose")
EP  = os.environ["ENDPOINT"]

def lambda_handler(event, ctx):
    req = json.loads(event["body"])
    if not isinstance(req.get("user_id"), str) or not 1 <= len(req.get("candidates", [])) <= 100:
        return {"statusCode": 422, "body": json.dumps({"error": "need user_id and 1..100 candidates"})}
    payload = {"user": req["user_id"], "items": req["candidates"]}      # + features from DynamoDB
    r = smr.invoke_endpoint(EndpointName=EP, ContentType="application/json", Body=json.dumps(payload))
    scores = json.loads(r["Body"].read())
    fh.put_record(DeliveryStreamName=os.environ["STREAM"],
                  Record={"Data": (json.dumps({"in": payload, "out": scores}) + "\n").encode()})
    return {"statusCode": 200, "body": json.dumps(scores)}
