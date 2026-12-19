"""The Lambda behind POST /endpoint in the sketch. Deploy: python boto3_dev/02_create_function.py handlers/sketch_lambda_function.py"""
import json, logging

log = logging.getLogger()
log.setLevel(logging.INFO)

def lambda_handler(event, context):
    # event is the HTTP API v2 payload. The JSON the client sent is a *string* in event["body"].
    try:
        payload = json.loads(event.get("body") or "{}")
        key, data = payload["key"], payload["data"]
    except (KeyError, json.JSONDecodeError):
        return _resp(400, {"error": "send JSON with 'key' and 'data'"})

    log.info("request key=%s size=%d", key, len(data))     # appears in CloudWatch Logs
    result = {"key": key, "chars": len(data), "words": len(data.split())}   # <- your processing
    return _resp(200, result)

def _resp(code, obj):
    return {"statusCode": code,
            "headers": {"Content-Type": "application/json"},
            "body": json.dumps(obj)}                        # must be a string
