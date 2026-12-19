# Lab 14: Inspect vulnerability scan results

## Prerequisites

- Lab 4
- `ecr:DescribeImageScanFindings`

## Objective

Read what the scanner found and decide what to do.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws ecr start-image-scan --repository-name $REPO --image-id imageTag=v1.0.0 --region $AWS_REGION
aws ecr wait image-scan-complete --repository-name $REPO --image-id imageTag=v1.0.0 --region $AWS_REGION
aws ecr describe-image-scan-findings --repository-name $REPO --image-id imageTag=v1.0.0 --region $AWS_REGION
```

## Expected output

```text
Illustrative shape only: { "imageScanStatus": {"status": "COMPLETE"}, "imageScanFindings": {"findingSeverityCounts": {"HIGH": 1, "MEDIUM": 3}} }
```

## Explanation

Basic scanning covers operating-system packages. Enhanced scanning (Amazon Inspector) adds language packages and continuous rescans. Your counts depend on the day you run it.

## Common errors

- `ScanNotFoundException`: no scan has run.
- `LimitExceededException`: the image was already scanned in the last 24 hours (scan on push counts).

## Validation

For each high or critical finding you can name a fix, or why it is accepted.

## Cleanup

Nothing to remove.
