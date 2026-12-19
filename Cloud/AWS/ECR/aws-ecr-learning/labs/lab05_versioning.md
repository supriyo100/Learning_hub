# Lab 5: Push multiple versions

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- Lab 4

## Objective

See how one digest can carry several tags and a new build gets a new digest.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
docker tag ai-inference-api:v1 $REGISTRY/$REPO:git-a1b2c3d
docker push $REGISTRY/$REPO:git-a1b2c3d
docker build --build-arg APP_VERSION=1.0.1 -t ai-inference-api:v1.0.1 examples/fastapi-app
docker tag ai-inference-api:v1.0.1 $REGISTRY/$REPO:v1.0.1
docker push $REGISTRY/$REPO:v1.0.1
aws ecr list-images --repository-name $REPO --region $AWS_REGION
```

## Expected output

```text
git-a1b2c3d and v1.0.0 share one digest; v1.0.1 has another.
```

## Explanation

Tags are references; the digest is computed from the manifest content. The second push of the same image uploads no layers.

## Common errors

- `ImageTagAlreadyExistsException`: immutability is doing its job; choose a new version.

## Validation

Count the distinct `imageDigest` values: two.

## Cleanup

Keep the images.
