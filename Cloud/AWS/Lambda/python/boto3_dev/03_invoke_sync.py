"""Synchronous invoke: wait for the result, read the logs, detect handler errors."""
import base64
import json
import sys

from common import FUNCTION, client

lam = client("lambda")
event = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {"name": "boto3"}

r = lam.invoke(FunctionName=FUNCTION, InvocationType="RequestResponse",
               LogType="Tail",                                   # last 4 KB of logs, base64 encoded
               Payload=json.dumps(event).encode())

body = json.loads(r["Payload"].read())                           # Payload is a StreamingBody, read it once
print("HTTP status :", r["StatusCode"])                          # 200 even when the handler raised!
print("Function err:", r.get("FunctionError"))                   # 'Unhandled' or 'Handled' when it failed
print("Response    :", json.dumps(body, indent=2))
print("--- logs ---")
print(base64.b64decode(r["LogResult"]).decode())

if "FunctionError" in r:
    sys.exit(1)
