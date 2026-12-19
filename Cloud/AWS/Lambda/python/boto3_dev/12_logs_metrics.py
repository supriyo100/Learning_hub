"""Read recent errors, pull metrics, and create an alarm."""
import time
from datetime import datetime, timedelta, timezone

from common import FUNCTION, client

logs, cw = client("logs"), client("cloudwatch")
group = f"/aws/lambda/{FUNCTION}"
now = datetime.now(timezone.utc)

print("--- ERROR lines, last 30 minutes ---")
start_ms = int((time.time() - 1800) * 1000)
for page in logs.get_paginator("filter_log_events").paginate(logGroupName=group, startTime=start_ms, filterPattern='?ERROR ?Traceback'):
    for e in page["events"]:
        print(e["message"].rstrip())

print("--- metrics, last hour ---")
for metric, stat in [("Invocations", "Sum"), ("Errors", "Sum"), ("Throttles", "Sum"), ("Duration", "p99")]:
    kw = {"ExtendedStatistics": [stat]} if stat.startswith("p") else {"Statistics": [stat]}
    pts = cw.get_metric_statistics(Namespace="AWS/Lambda", MetricName=metric, Dimensions=[{"Name": "FunctionName", "Value": FUNCTION}],
                                   StartTime=now - timedelta(hours=1), EndTime=now, Period=3600, **kw)["Datapoints"]
    val = (pts[0].get(stat) or pts[0].get("ExtendedStatistics", {}).get(stat)) if pts else None
    print(f"{metric:12s} {stat:4s} {val}")

cw.put_metric_alarm(AlarmName=f"{FUNCTION}-errors", Namespace="AWS/Lambda", MetricName="Errors",
                    Dimensions=[{"Name": "FunctionName", "Value": FUNCTION}], Statistic="Sum", Period=60,
                    EvaluationPeriods=1, Threshold=1, ComparisonOperator="GreaterThanOrEqualToThreshold",
                    TreatMissingData="notBreaching")      # add AlarmActions=[sns_topic_arn] to get paged
print("alarm created")

logs.put_retention_policy(logGroupName=group, retentionInDays=30)      # default is never expire
