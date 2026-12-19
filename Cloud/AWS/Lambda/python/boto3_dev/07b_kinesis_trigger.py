"""Kinesis event source mapping that isolates poison records instead of blocking the shard."""
import sys

from common import FUNCTION, client

stream_arn = sys.argv[1]
lam = client("lambda")
dlq_arn = sys.argv[2] if len(sys.argv) > 2 else None

kwargs = dict(
    EventSourceArn=stream_arn, FunctionName=FUNCTION, StartingPosition="LATEST",
    BatchSize=100, MaximumBatchingWindowInSeconds=1, ParallelizationFactor=4,
    BisectBatchOnFunctionError=True,        # split a failing batch to find the bad record
    MaximumRetryAttempts=3,                 # never retry forever
    MaximumRecordAgeInSeconds=3600,
    FunctionResponseTypes=["ReportBatchItemFailures"],
)
if dlq_arn:                                 # SQS or SNS ARN for records that still fail
    kwargs["DestinationConfig"] = {"OnFailure": {"Destination": dlq_arn}}
m = lam.create_event_source_mapping(**kwargs)
print("mapping:", m["UUID"], m["State"])
