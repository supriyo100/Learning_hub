# Lab 2: Create a private ECR repository

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- AWS CLI v2 signed in (`aws sts get-caller-identity` works)
- `ecr:CreateRepository`

## Objective

Create a repository with immutable tags and scan on push.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr create-repository --repository-name $REPO --image-tag-mutability IMMUTABLE --image-scanning-configuration scanOnPush=true --region $AWS_REGION
```

## Expected output

```text
{ "repository": { "repositoryUri": "123456789012.dkr.ecr.ap-south-1.amazonaws.com/ai-inference-api",
                  "imageTagMutability": "IMMUTABLE" } }
```

## Explanation

The repository is a namespace inside your account's regional registry. Encryption is chosen now and cannot be changed later.

## Common errors

- `RepositoryAlreadyExistsException`: it is already there; describe it.
- `AccessDeniedException`: your principal lacks `ecr:CreateRepository`.

## Validation

```bash
aws ecr describe-repositories --repository-names $REPO --region $AWS_REGION
```

## Cleanup

Keep it for the next labs. Lab 8 shows how to delete it.
