# Lab 4: Push an image

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- Labs 1 to 3
- Push permissions on the repository

## Objective

Get the local image into ECR and read back its digest.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
docker tag ai-inference-api:v1 $REGISTRY/$REPO:v1.0.0
docker push $REGISTRY/$REPO:v1.0.0
aws ecr describe-images --repository-name $REPO --region $AWS_REGION
```

## Expected output

```text
v1.0.0: digest: sha256:<64 hex characters> size: <bytes>
```

## Explanation

`docker tag` only adds a local name. `docker push` uploads missing layers, then the manifest.

## Common errors

- `RepositoryNotFoundException`: wrong name or Region.
- `no basic auth credentials`: repeat lab 3.
- `An image does not exist locally with the tag`: check `docker images`.

## Validation

`describe-images` shows the tag `v1.0.0` beside a digest.

## Cleanup

Keep the image for later labs.
