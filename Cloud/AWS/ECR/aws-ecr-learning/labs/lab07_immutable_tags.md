# Lab 7: Configure immutable tags

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- Lab 4
- `ecr:PutImageTagMutability`

## Objective

Prove that an existing tag cannot be overwritten, with an exception for one moving tag.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr put-image-tag-mutability --repository-name $REPO --image-tag-mutability IMMUTABLE_WITH_EXCLUSION --image-tag-mutability-exclusion-filters filterType=WILDCARD,filter=dev* --region $AWS_REGION
docker tag ai-inference-api:v1.0.1 $REGISTRY/$REPO:v1.0.0
docker push $REGISTRY/$REPO:v1.0.0
```

## Expected output

```text
tag invalid: The image tag 'v1.0.0' already exists ... and cannot be overwritten because the tag is immutable.
```

## Explanation

Releases stay fixed, while tags matching `dev*` may move.

## Common errors

- The push succeeds: the repository is still `MUTABLE`; describe it and check.

## Validation

`describe-images --image-ids imageTag=v1.0.0` returns the original digest.

## Cleanup

Leave immutability on.
