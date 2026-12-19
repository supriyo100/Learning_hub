"""HTTP API (payload 2.0) + JWT authorizer -> DynamoDB. Env: TABLE. Handler: app_rest_api.lambda_handler. Wire with boto3_dev/05_http_api.py"""
import json, os, boto3
from boto3.dynamodb.conditions import Key

table = boto3.resource("dynamodb").Table(os.environ["TABLE"])   # created once per environment

def lambda_handler(event, ctx):
    user = event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"]
    route = event["routeKey"]
    if route == "GET /orders":
        r = table.query(KeyConditionExpression=Key("pk").eq(f"USER#{user}") & Key("sk").begins_with("ORDER#"))
        return ok(r["Items"])
    if route == "POST /orders":
        body = json.loads(event["body"])
        item = {"pk": f"USER#{user}", "sk": f"ORDER#{body['id']}", **body}
        table.put_item(Item=item, ConditionExpression="attribute_not_exists(pk)")
        return ok(item, 201)
    return ok({"error": "not found"}, 404)

def ok(o, code=200):
    return {"statusCode": code, "body": json.dumps(o, default=str)}
