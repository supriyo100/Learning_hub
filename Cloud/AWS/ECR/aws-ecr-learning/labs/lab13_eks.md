# Lab 13: Deploy an image to EKS

> ⚠ Changes AWS: creates or modifies resources in your account and may cost money.

## Prerequisites

- An existing EKS cluster named in `$CLUSTER` and `kubectl`
- Node role with `AmazonEC2ContainerRegistryPullOnly`

## Objective

Run the image as a Deployment and watch the pull.

## Commands

```bash
export AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
export REGISTRY=$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com
export REPO=ai-inference-api
aws eks describe-cluster --name $CLUSTER --region $AWS_REGION
aws eks update-kubeconfig --name $CLUSTER --region $AWS_REGION
# Put your account ID and image digest into examples/eks/deployment.yaml first.
kubectl apply -f examples/eks/deployment.yaml
kubectl rollout status deployment/ai-inference-api
kubectl describe pod -l app=ai-inference-api
```

## Expected output

```text
Events: Pulling image ... Successfully pulled image ... Started container api
```

## Explanation

The kubelet on the node pulls, using the node IAM role. IRSA and EKS Pod Identity give permissions to your application code, not to the image pull. On Fargate, the pod execution role pulls.

## Common errors

- `ImagePullBackOff` / `ErrImagePull`: read the event text in `kubectl describe pod`: permissions, wrong URI, or no network route.

## Validation

`kubectl port-forward deploy/ai-inference-api 8000:8000`, then `curl localhost:8000/health`.

## Cleanup

⚠ Destructive.

```bash
kubectl delete -f examples/eks/deployment.yaml
```
