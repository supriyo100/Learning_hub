"""HTTP API -> Comprehend + Bedrock -> response. Env: MODEL_ID. Wire with boto3_dev/05_http_api.py"""
import json, os, boto3

cp  = boto3.client("comprehend")
brt = boto3.client("bedrock-runtime")
MODEL = os.environ["MODEL_ID"]
CATS = ["billing", "bug", "how_to", "cancellation", "other"]

def redact(text):
    spans = cp.detect_pii_entities(Text=text, LanguageCode="en")["Entities"]
    for s in sorted(spans, key=lambda s: s["BeginOffset"], reverse=True):
        text = text[:s["BeginOffset"]] + f"[{s['Type']}]" + text[s["EndOffset"]:]
    return text

def lambda_handler(event, ctx):
    text = redact(json.loads(event["body"])["text"])
    mood = cp.detect_sentiment(Text=text, LanguageCode="en")["Sentiment"]
    prompt = f"Classify this ticket into one of {CATS}. Reply as JSON: category, urgent (bool), summary (max 20 words).\n\n{text}"
    r = brt.converse(modelId=MODEL, messages=[{"role": "user", "content": [{"text": prompt}]}],
                     inferenceConfig={"maxTokens": 300, "temperature": 0})
    out = json.loads(r["output"]["message"]["content"][0]["text"])
    if out.get("category") not in CATS:
        out["category"] = "other"
    out["sentiment"] = mood
    return {"statusCode": 200, "body": json.dumps(out)}
