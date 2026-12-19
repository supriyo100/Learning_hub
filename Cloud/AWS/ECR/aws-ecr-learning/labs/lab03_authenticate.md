# Lab 3: Authenticate Docker to ECR

## Prerequisites

- Lab 2
- `ecr:GetAuthorizationToken`

## Objective

Exchange IAM credentials for a Docker login.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $REGISTRY
```

## Expected output

```text
Login Succeeded
```

## Explanation

The token lasts 12 hours and carries your IAM permissions, no more. `--password-stdin` keeps it out of shell history.

## Common errors

- `no basic auth credentials` on a later push: the login was for a different Region or account than the image URI.
- `Cannot perform an interactive login from a non TTY device`: the first command in the pipe failed; run it alone to see why.

## Validation

`docker push` and `docker pull` against `$REGISTRY` no longer ask for credentials.

## Cleanup

```bash
docker logout $REGISTRY
```
