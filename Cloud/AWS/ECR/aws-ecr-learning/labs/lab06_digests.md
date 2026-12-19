# Lab 6: Inspect image digests

## Prerequisites

- Lab 5

## Objective

Resolve a tag to its digest and read the manifest.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr describe-images --repository-name $REPO --image-ids imageTag=v1.0.0 --query "imageDetails[0].imageDigest" --output text --region $AWS_REGION
aws ecr batch-get-image --repository-name $REPO --image-ids imageTag=v1.0.0 --query "images[0].imageManifest" --output text --region $AWS_REGION
docker buildx imagetools inspect $REGISTRY/$REPO:v1.0.0
```

## Expected output

```text
{ "schemaVersion": 2, "mediaType": "...manifest...", "config": {"digest": "sha256:..."}, "layers": [ ... ] }
```

## Explanation

The manifest lists the config and layer digests. Change one byte anywhere and the manifest digest changes. A multi-architecture or attested build shows an index that points to several manifests.

## Common errors

- `ImageNotFoundException`: the tag does not exist in this repository and Region.

## Validation

Pulling `$REGISTRY/$REPO@sha256:...` returns the same image.

## Cleanup

Nothing was created.
