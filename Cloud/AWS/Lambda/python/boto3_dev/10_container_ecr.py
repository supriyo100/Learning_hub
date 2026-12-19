"""Create an ECR repo, build and push an image, create a container-image function.
Needs the docker CLI. Usage: python 10_container_ecr.py <folder with a Dockerfile> [tag]"""
import base64
import subprocess
import sys

from common import FUNCTION, REGION, account_id, client, retry, role_arn

folder = sys.argv[1]
tag = sys.argv[2] if len(sys.argv) > 2 else "v1"
ecr, lam = client("ecr"), client("lambda")
repo = FUNCTION

try:
    ecr.create_repository(repositoryName=repo, imageScanningConfiguration={"scanOnPush": True}, imageTagMutability="IMMUTABLE")
except ecr.exceptions.RepositoryAlreadyExistsException:
    pass

registry = f"{account_id()}.dkr.ecr.{REGION}.amazonaws.com"
uri = f"{registry}/{repo}:{tag}"

token = ecr.get_authorization_token()["authorizationData"][0]["authorizationToken"]
user, password = base64.b64decode(token).decode().split(":", 1)
subprocess.run(["docker", "login", "--username", user, "--password-stdin", registry], input=password.encode(), check=True)
subprocess.run(["docker", "buildx", "build", "--platform", "linux/arm64", "--provenance=false", "-t", uri, "--push", folder], check=True)

cfg = dict(PackageType="Image", Code={"ImageUri": uri}, Architectures=["arm64"], MemorySize=2048, Timeout=30, Role=role_arn())
try:
    retry(lambda: lam.create_function(FunctionName=FUNCTION, **cfg))
    print("created", FUNCTION)
except lam.exceptions.ResourceConflictException:
    lam.update_function_code(FunctionName=FUNCTION, ImageUri=uri)    # picks up the new digest
    print("updated", FUNCTION)
lam.get_waiter("function_active_v2").wait(FunctionName=FUNCTION)
lam.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION)
print("image:", uri)
