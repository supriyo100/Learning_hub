# Lab 8: Create a lifecycle policy

> ⚠ Destructive: this lab includes commands that permanently delete AWS resources or images.

## Prerequisites

- Lab 2
- `ecr:PutLifecyclePolicy`
- You have run lab 9 first on any repository that matters

## Objective

Apply automatic retention rules.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr put-lifecycle-policy --repository-name $REPO --lifecycle-policy-text file://examples/boto3/lifecycle-policy.json --region $AWS_REGION
aws ecr get-lifecycle-policy --repository-name $REPO --region $AWS_REGION
```

## Expected output

```text
The stored lifecyclePolicyText, with registryId and repositoryName.
```

## Explanation

Rules run automatically; images are expired or archived within 24 hours of qualifying. Rule 1 claims release tags so that no later rule can touch them.

## Common errors

- `InvalidParameterException`: duplicate priority, or a `tagStatus: any` rule that is not last.

## Validation

`get-lifecycle-policy` returns your rules. Later, CloudTrail shows the expiry events.

## Cleanup

⚠ Destructive: the commands below delete the policy, then the repository and every image in it.

```bash
aws ecr delete-lifecycle-policy --repository-name $REPO --region $AWS_REGION
aws ecr delete-repository --repository-name $REPO --force --region $AWS_REGION
```
