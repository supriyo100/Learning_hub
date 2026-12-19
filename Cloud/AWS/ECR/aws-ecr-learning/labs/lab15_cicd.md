# Lab 15: Create a CI/CD pipeline

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- A GitHub repository
- An IAM role trusting GitHub's OIDC provider, limited to push on one repository

## Objective

Release an image from a git tag without long-lived AWS keys.

## Commands

```bash
mkdir -p .github/workflows
cp examples/cicd/ecr-release.yml .github/workflows/
# Set the repository secret ECR_PUSH_ROLE_ARN in GitHub.
git add .github/workflows/ecr-release.yml
git commit -m "ci: release image to ECR"
git tag v1.0.2
git push origin HEAD v1.0.2
```

## Expected output

```text
The Push step prints sha256:<digest>; the scan gate then passes
```

## Explanation

Build once, push an immutable tag, block on critical scan findings, and only then deploy that digest. The role needs `ecr:DescribeImages` and `ecr:DescribeImageScanFindings` as well as push.

## Common errors

- `Not authorized to perform sts:AssumeRoleWithWebIdentity`: the role's trust condition does not match your repository or ref.
- `ImageTagAlreadyExistsException`: that version was already released.

## Validation

`aws ecr describe-images --repository-name ai-inference-api` shows the new tag.

## Cleanup

Delete the workflow file and the IAM role if this was only practice.
