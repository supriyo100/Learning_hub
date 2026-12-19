import json
import logging

log = logging.getLogger()
log.setLevel(logging.INFO)


def lambda_handler(event, context):
    log.info("event=%s", json.dumps(event)[:500])
    name = event.get("name", "world") if isinstance(event, dict) else "world"
    return {"message": f"hello {name}", "request_id": context.aws_request_id,
            "remaining_ms": context.get_remaining_time_in_millis()}
