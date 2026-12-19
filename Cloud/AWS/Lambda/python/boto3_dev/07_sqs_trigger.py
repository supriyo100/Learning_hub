"""Queue + dead-letter queue + event source mapping with partial batch responses."""
import json

from common import FUNCTION, ROLE_NAME, client

sqs, lam, iam = client("sqs"), client("lambda"), client("iam")
fn_timeout = lam.get_function_configuration(FunctionName=FUNCTION)["Timeout"]

dlq_url = sqs.create_queue(QueueName=f"{FUNCTION}-dlq", Attributes={"MessageRetentionPeriod": "1209600"})["QueueUrl"]
dlq_arn = sqs.get_queue_attributes(QueueUrl=dlq_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]

q_url = sqs.create_queue(QueueName=f"{FUNCTION}-queue", Attributes={
    "VisibilityTimeout": str(max(30, fn_timeout * 6)),               # at least 6x the function timeout
    "RedrivePolicy": json.dumps({"deadLetterTargetArn": dlq_arn, "maxReceiveCount": "5"})})["QueueUrl"]
q_arn = sqs.get_queue_attributes(QueueUrl=q_url, AttributeNames=["QueueArn"])["Attributes"]["QueueArn"]

# The role needs sqs:ReceiveMessage, DeleteMessage, GetQueueAttributes on the queue.
iam.attach_role_policy(RoleName=ROLE_NAME, PolicyArn="arn:aws:iam::aws:policy/service-role/AWSLambdaSQSQueueExecutionRole")

m = lam.create_event_source_mapping(
    EventSourceArn=q_arn, FunctionName=FUNCTION,
    BatchSize=10, MaximumBatchingWindowInSeconds=5,
    FunctionResponseTypes=["ReportBatchItemFailures"],               # handler returns {"batchItemFailures": [...]}
    ScalingConfig={"MaximumConcurrency": 5})                         # protects a fragile downstream
print("queue   :", q_url)
print("mapping :", m["UUID"], m["State"])
