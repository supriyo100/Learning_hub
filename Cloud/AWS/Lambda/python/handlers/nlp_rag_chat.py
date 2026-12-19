"""HTTP API -> Bedrock Knowledge Base. Env: KB_ID, MODEL_ARN. Wire with boto3_dev/05_http_api.py"""
import json, os, boto3

agent = boto3.client("bedrock-agent-runtime")

def lambda_handler(event, ctx):
    body = json.loads(event["body"])
    args = {
        "input": {"text": body["question"]},
        "retrieveAndGenerateConfiguration": {
            "type": "KNOWLEDGE_BASE",
            "knowledgeBaseConfiguration": {
                "knowledgeBaseId": os.environ["KB_ID"],
                "modelArn": os.environ["MODEL_ARN"],
            },
        },
    }
    if body.get("session_id"):
        args["sessionId"] = body["session_id"]
    r = agent.retrieve_and_generate(**args)
    sources = {ref["location"]["s3Location"]["uri"]
               for c in r.get("citations", []) for ref in c["retrievedReferences"]
               if "s3Location" in ref.get("location", {})}
    return {"statusCode": 200, "body": json.dumps(
        {"answer": r["output"]["text"], "sources": sorted(sources), "session_id": r["sessionId"]})}
