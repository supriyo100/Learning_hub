"""Container-image function; model at /opt/model/model.onnx. Env: FEATURE_TABLE, MODEL_VERSION. Deploy with boto3_dev/10_container_ecr.py"""
import json, os, time
import numpy as np, onnxruntime as ort, boto3

# ---- init: runs once per execution environment ----
t0 = time.time()
SESSION = ort.InferenceSession("/opt/model/model.onnx", providers=["CPUExecutionProvider"])
INPUT = SESSION.get_inputs()[0].name
VERSION = os.environ.get("MODEL_VERSION", "dev")
FEATURES = boto3.resource("dynamodb").Table(os.environ["FEATURE_TABLE"])
print(json.dumps({"event": "model_loaded", "seconds": round(time.time() - t0, 2), "version": VERSION}))

def lambda_handler(event, ctx):
    req = json.loads(event["body"])
    stored = FEATURES.get_item(Key={"user_id": req["user_id"]}).get("Item", {})
    x = np.array([[float(req["amount"]), float(stored.get("avg_amount", 0)), float(stored.get("n_orders", 0))]], dtype=np.float32)
    score = float(SESSION.run(None, {INPUT: x})[0].ravel()[0])
    return {"statusCode": 200, "body": json.dumps({"score": score, "model": VERSION})}
