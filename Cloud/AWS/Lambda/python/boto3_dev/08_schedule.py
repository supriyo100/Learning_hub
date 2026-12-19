"""EventBridge Scheduler: run the function every day at 07:00 London time, with retries."""
import json

from common import FUNCTION, account_id, client, function_arn

iam, sch = client("iam"), client("scheduler")
role_name = f"{FUNCTION}-scheduler-role"
trust = {"Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Principal": {"Service": "scheduler.amazonaws.com"},
         "Action": "sts:AssumeRole", "Condition": {"StringEquals": {"aws:SourceAccount": account_id()}}}]}
try:
    role = iam.create_role(RoleName=role_name, AssumeRolePolicyDocument=json.dumps(trust))["Role"]["Arn"]
except iam.exceptions.EntityAlreadyExistsException:
    role = iam.get_role(RoleName=role_name)["Role"]["Arn"]
iam.put_role_policy(RoleName=role_name, PolicyName="invoke", PolicyDocument=json.dumps({
    "Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Action": "lambda:InvokeFunction", "Resource": function_arn()}]}))

import time; time.sleep(10)  # let the new role propagate
sch.create_schedule(
    Name=f"{FUNCTION}-daily", ScheduleExpression="cron(0 7 * * ? *)", ScheduleExpressionTimezone="Europe/London",
    FlexibleTimeWindow={"Mode": "OFF"},
    Target={"Arn": function_arn(), "RoleArn": role, "Input": json.dumps({"job": "daily-report"}),
            "RetryPolicy": {"MaximumRetryAttempts": 2, "MaximumEventAgeInSeconds": 3600}})
print("schedule created: every day 07:00 Europe/London")
