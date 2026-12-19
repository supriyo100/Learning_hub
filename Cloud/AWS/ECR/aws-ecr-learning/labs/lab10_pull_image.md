# Lab 10: Pull an image from ECR

## Prerequisites

- Lab 4
- `ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`

## Objective

Pull by tag and by digest on a clean cache.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
docker rmi $REGISTRY/$REPO:v1.0.0
docker pull $REGISTRY/$REPO:v1.0.0
docker inspect $REGISTRY/$REPO:v1.0.0 --format '{{index .RepoDigests 0}}'
```

## Expected output

```text
Status: Downloaded newer image for .../ai-inference-api:v1.0.0
```

## Explanation

Only layers that are not already on disk are downloaded.

## Common errors

- `manifest unknown`: the tag is not in the repository.
- `no basic auth credentials`: the token expired; log in again.
- `no space left on device`: `docker system df`, then prune what you do not need.

## Validation

The reported digest matches `describe-images`.

## Cleanup

```bash
docker rmi $REGISTRY/$REPO:v1.0.0
```
