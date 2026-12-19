# Lab 9: Preview a lifecycle policy

## Prerequisites

- Lab 5
- `ecr:StartLifecyclePolicyPreview`, `ecr:GetLifecyclePolicyPreview`

## Objective

See what a policy would remove, without removing anything.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr start-lifecycle-policy-preview --repository-name $REPO --lifecycle-policy-text file://examples/boto3/lifecycle-policy.json --region $AWS_REGION
aws ecr get-lifecycle-policy-preview --repository-name $REPO --region $AWS_REGION
```

## Expected output

```text
{ "status": "COMPLETE", "previewResults": [ ... ], "summary": { "expiringImageTotalCount": 0 } }
```

## Explanation

A preview is a dry run. Applying the policy is a separate call (lab 8). Fresh images are too young for age rules, so zero is expected here.

## Common errors

- `status` is `IN_PROGRESS`: run the get command again.

## Validation

Every image listed for expiry is one you are willing to lose.

## Cleanup

A preview creates no persistent resource.
