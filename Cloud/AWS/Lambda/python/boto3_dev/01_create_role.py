"""Create the execution role a function assumes. Least privilege starts here."""
import json
import os
import time

from common import ROLE_NAME, client

iam = client("iam")
trust = {"Version": "2012-10-17", "Statement": [
    {"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"}, "Action": "sts:AssumeRole"}]}

try:
    arn = iam.create_role(RoleName=ROLE_NAME, AssumeRolePolicyDocument=json.dumps(trust),
                          Description="Execution role for the demo Lambda")["Role"]["Arn"]
    created = True
except iam.exceptions.EntityAlreadyExistsException:
    arn, created = iam.get_role(RoleName=ROLE_NAME)["Role"]["Arn"], False

# CloudWatch Logs only. Add more managed policies or inline statements per trigger (see 07_sqs_trigger.py).
iam.attach_role_policy(RoleName=ROLE_NAME, PolicyArn="arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole")

# Example of a scoped inline policy: one table, only the actions the code uses.
if os.environ.get("TABLE_ARN"):
    iam.put_role_policy(RoleName=ROLE_NAME, PolicyName="table-access", PolicyDocument=json.dumps({
        "Version": "2012-10-17", "Statement": [{"Effect": "Allow",
        "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"], "Resource": [os.environ["TABLE_ARN"]]}]}))

print(("created " if created else "exists  ") + arn)
if created:
    time.sleep(10)  # a new role takes a few seconds to become assumable
