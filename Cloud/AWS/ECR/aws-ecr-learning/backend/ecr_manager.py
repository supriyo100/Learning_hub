"""Amazon ECR management with boto3.

Credentials come from the standard AWS chain (SSO, profile, role); none are accepted here.
Every function takes the client as its first argument, so business logic is testable offline.

boto3 manages repositories and metadata. It does not push layers for you: `authenticate_ecr`
returns a token and the Docker client does the push.
"""

import base64
import json
import logging
import os
from dataclasses import dataclass, field
from typing import Any

from botocore.exceptions import ClientError

log = logging.getLogger("ecr_manager")


class EcrError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(f"{code}: {message}")
        self.code = code


class ConfirmationError(Exception):
    """A destructive call was made without the exact confirmation string."""


@dataclass(frozen=True)
class RegistryAuth:
    username: str
    password: str = field(repr=False)
    registry: str


def get_client(region: str | None = None) -> Any:
    import boto3

    region = region or os.environ.get("AWS_REGION")
    if not region:
        raise EcrError("NoRegion", "Set AWS_REGION or pass region=.")
    return boto3.client("ecr", region_name=region)


def _call(client: Any, operation: str, **params: Any) -> dict:
    extra = {"operation": operation, "repository": params.get("repositoryName")}
    try:
        response = getattr(client, operation)(**params)
    except ClientError as exc:
        error = exc.response["Error"]
        log.error(json.dumps({**extra, "ok": False, "code": error["Code"]}))
        raise EcrError(error["Code"], error.get("Message", "")) from exc
    log.info(json.dumps({**extra, "ok": True}))
    return response


def _paginate(client: Any, operation: str, key: str, **params: Any) -> list:
    items: list = []
    while True:
        page = _call(client, operation, **params)
        items += page.get(key, [])
        if not page.get("nextToken"):
            return items
        params["nextToken"] = page["nextToken"]


def _require(confirm: str, expected: str) -> None:
    if confirm != expected:
        raise ConfirmationError(f"Pass confirm={expected!r} to proceed.")


def create_repository(
    client: Any, name: str, *, immutable: bool = True, scan_on_push: bool = True
) -> dict:
    """IAM: ecr:CreateRepository."""
    return _call(
        client,
        "create_repository",
        repositoryName=name,
        imageTagMutability="IMMUTABLE" if immutable else "MUTABLE",
        imageScanningConfiguration={"scanOnPush": scan_on_push},
    )["repository"]


def describe_repository(client: Any, name: str) -> dict:
    """IAM: ecr:DescribeRepositories."""
    return _call(client, "describe_repositories", repositoryNames=[name])["repositories"][0]


def list_repositories(client: Any) -> list[dict]:
    """IAM: ecr:DescribeRepositories."""
    return _paginate(client, "describe_repositories", "repositories")


def authenticate_ecr(client: Any) -> RegistryAuth:
    """IAM: ecr:GetAuthorizationToken. The token lasts 12 hours."""
    data = _call(client, "get_authorization_token")["authorizationData"][0]
    username, password = base64.b64decode(data["authorizationToken"]).decode().split(":", 1)
    return RegistryAuth(username, password, data["proxyEndpoint"].removeprefix("https://"))


def list_images(client: Any, repository: str) -> list[dict]:
    """IAM: ecr:ListImages."""
    return _paginate(client, "list_images", "imageIds", repositoryName=repository)


def describe_images(client: Any, repository: str) -> list[dict]:
    """IAM: ecr:DescribeImages."""
    return _paginate(client, "describe_images", "imageDetails", repositoryName=repository)


def tag_image(client: Any, repository: str, source: str, new_tag: str) -> dict:
    """Add a tag to an existing image without pulling it. `source` is a tag or a sha256 digest.

    IAM: ecr:BatchGetImage, ecr:PutImage.
    """
    key = "imageDigest" if source.startswith("sha256:") else "imageTag"
    found = _call(client, "batch_get_image", repositoryName=repository, imageIds=[{key: source}])
    if not found.get("images"):
        raise EcrError("ImageNotFoundException", f"{repository}:{source}")
    image = found["images"][0]
    params = {
        "repositoryName": repository,
        "imageManifest": image["imageManifest"],
        "imageTag": new_tag,
    }
    if media_type := image.get("imageManifestMediaType"):
        params["imageManifestMediaType"] = media_type
    return _call(client, "put_image", **params)["image"]["imageId"]


def put_lifecycle_policy(client: Any, repository: str, policy: dict, *, confirm: str) -> None:
    """Applying a policy can delete images. Preview first. IAM: ecr:PutLifecyclePolicy."""
    _require(confirm, repository)
    _call(
        client,
        "put_lifecycle_policy",
        repositoryName=repository,
        lifecyclePolicyText=json.dumps(policy),
    )


def get_lifecycle_policy(client: Any, repository: str) -> dict:
    """IAM: ecr:GetLifecyclePolicy."""
    response = _call(client, "get_lifecycle_policy", repositoryName=repository)
    return json.loads(response["lifecyclePolicyText"])


def start_lifecycle_preview(client: Any, repository: str, policy: dict) -> str:
    """Dry run; deletes nothing. IAM: ecr:StartLifecyclePolicyPreview."""
    return _call(
        client,
        "start_lifecycle_policy_preview",
        repositoryName=repository,
        lifecyclePolicyText=json.dumps(policy),
    )["status"]


def delete_image(client: Any, repository: str, digest: str, *, confirm: str) -> None:
    """Permanently delete an image and all its tags. IAM: ecr:BatchDeleteImage."""
    _require(confirm, f"{repository}@{digest}")
    response = _call(
        client, "batch_delete_image", repositoryName=repository, imageIds=[{"imageDigest": digest}]
    )
    if failures := response.get("failures"):
        raise EcrError(failures[0]["failureCode"], failures[0].get("failureReason", ""))
