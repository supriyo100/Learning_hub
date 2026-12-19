# Lab 11: Deploy an image to Lambda

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- A repository in the same Region as the function
- A Lambda execution role ARN in `$ROLE_ARN`

## Objective

Run a container image as a function. The FastAPI image will not do: Lambda needs an image that speaks its runtime API, which the AWS base image provides.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr create-repository --repository-name lambda-demo --region $AWS_REGION
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $REGISTRY
docker buildx build --platform linux/amd64 --provenance=false -t $REGISTRY/lambda-demo:v1 --push examples/lambda-container
aws lambda create-function --function-name ecr-demo --package-type Image --code ImageUri=$REGISTRY/lambda-demo:v1 --role $ROLE_ARN --architectures x86_64 --region $AWS_REGION
aws lambda wait function-active-v2 --function-name ecr-demo --region $AWS_REGION
aws lambda invoke --function-name ecr-demo --region $AWS_REGION out.json
aws lambda update-function-code --function-name ecr-demo --image-uri $REGISTRY/lambda-demo:v2 --publish --region $AWS_REGION
aws lambda get-function --function-name ecr-demo --region $AWS_REGION
```

## Expected output

```text
{"statusCode": 200, "body": "version=dev"}
```

## Explanation

Lambda resolves the tag to a digest at create or update time. Pushing a new image under the same tag changes nothing until you call `update-function-code` (build and push `v2` first). `--provenance=false` stops Buildx adding an index that Lambda cannot use.

## Common errors

- `The image manifest, config or layer media type ... is not supported`: rebuild with `--provenance=false` for one platform.
- `Source image ... does not exist` or cross-Region error: repository and function must share a Region.
- `AccessDeniedException` on the repository: the repository policy must let `lambda.amazonaws.com` pull.

## Validation

`get-function` shows `Code.ResolvedImageUri` ending in `@sha256:`.

## Cleanup

⚠ Destructive.

```bash
aws lambda delete-function --function-name ecr-demo --region $AWS_REGION
aws ecr delete-repository --repository-name lambda-demo --force --region $AWS_REGION
```
