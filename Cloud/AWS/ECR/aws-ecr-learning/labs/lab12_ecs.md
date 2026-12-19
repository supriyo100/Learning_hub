# Lab 12: Deploy an image to ECS

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- Lab 4
- `ecsTaskExecutionRole` with `AmazonECSTaskExecutionRolePolicy`
- Subnet and security group IDs in `$SUBNET` and `$SG`

## Objective

Run the image as a Fargate service.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
# Put your account ID and image digest into examples/ecs/taskdef.json first.
aws ecs create-cluster --cluster-name demo --region $AWS_REGION
aws ecs register-task-definition --cli-input-json file://examples/ecs/taskdef.json --region $AWS_REGION
aws ecs create-service --cluster demo --service-name api --task-definition ai-inference-api --desired-count 1 --launch-type FARGATE --network-configuration "awsvpcConfiguration={subnets=[$SUBNET],securityGroups=[$SG],assignPublicIp=ENABLED}" --region $AWS_REGION
aws ecs wait services-stable --cluster demo --services api --region $AWS_REGION
# Release: register a new revision with the new digest, then point the service at it.
aws ecs update-service --cluster demo --service api --task-definition ai-inference-api --region $AWS_REGION
```

## Expected output

```text
"runningCount": 1, "desiredCount": 1
```

## Explanation

The task execution role pulls the image and writes logs. The task role (not needed here) is what your code uses.

## Common errors

- `CannotPullContainerError`: missing execution role permissions, or no route to ECR (public IP, NAT, or VPC endpoints for `ecr.api`, `ecr.dkr` and S3).
- `exec format error`: image architecture differs from the task's.

## Validation

`curl http://<task public IP>:8000/health` returns healthy, if the security group allows it.

## Cleanup

⚠ Destructive.

```bash
aws ecs update-service --cluster demo --service api --desired-count 0 --region $AWS_REGION
aws ecs delete-service --cluster demo --service api --region $AWS_REGION
aws ecs delete-cluster --cluster demo --region $AWS_REGION
```
