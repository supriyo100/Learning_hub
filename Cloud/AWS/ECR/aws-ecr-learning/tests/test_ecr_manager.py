"""boto3 calls are checked with Stubber, which validates parameters against the real API model."""

import base64
import datetime as dt
import json

import boto3
import pytest
from backend import ecr_manager as m
from botocore.stub import Stubber

REPO = "ai-inference-api"
DIGEST = "sha256:" + "a" * 64


@pytest.fixture
def ecr():
    client = boto3.client(
        "ecr", region_name="ap-south-1", aws_access_key_id="x", aws_secret_access_key="x"
    )
    with Stubber(client) as stub:
        yield client, stub
        stub.assert_no_pending_responses()


def test_create_repository_is_immutable_and_scans_by_default(ecr):
    client, stub = ecr
    stub.add_response(
        "create_repository",
        {"repository": {"repositoryName": REPO}},
        {
            "repositoryName": REPO,
            "imageTagMutability": "IMMUTABLE",
            "imageScanningConfiguration": {"scanOnPush": True},
        },
    )
    assert m.create_repository(client, REPO)["repositoryName"] == REPO


def test_client_error_becomes_ecr_error_with_code(ecr):
    client, stub = ecr
    stub.add_client_error("describe_repositories", "RepositoryNotFoundException", "nope")
    with pytest.raises(m.EcrError) as err:
        m.describe_repository(client, REPO)
    assert err.value.code == "RepositoryNotFoundException"


def test_list_repositories_follows_pages(ecr):
    client, stub = ecr
    stub.add_response(
        "describe_repositories",
        {"repositories": [{"repositoryName": "aa"}], "nextToken": "t"},
        {},
    )
    stub.add_response(
        "describe_repositories", {"repositories": [{"repositoryName": "bb"}]}, {"nextToken": "t"}
    )
    assert [r["repositoryName"] for r in m.list_repositories(client)] == ["aa", "bb"]


def test_authenticate_decodes_token(ecr):
    client, stub = ecr
    token = base64.b64encode(b"AWS:secret").decode()
    stub.add_response(
        "get_authorization_token",
        {
            "authorizationData": [
                {
                    "authorizationToken": token,
                    "expiresAt": dt.datetime(2030, 1, 1),
                    "proxyEndpoint": "https://123456789012.dkr.ecr.ap-south-1.amazonaws.com",
                }
            ]
        },
        {},
    )
    auth = m.authenticate_ecr(client)
    assert (auth.username, auth.password) == ("AWS", "secret")
    assert auth.registry == "123456789012.dkr.ecr.ap-south-1.amazonaws.com"
    assert "secret" not in repr(auth)


def test_list_and_describe_images(ecr):
    client, stub = ecr
    stub.add_response("list_images", {"imageIds": [{"imageTag": "v1"}]}, {"repositoryName": REPO})
    stub.add_response(
        "describe_images", {"imageDetails": [{"imageDigest": DIGEST}]}, {"repositoryName": REPO}
    )
    assert m.list_images(client, REPO) == [{"imageTag": "v1"}]
    assert m.describe_images(client, REPO)[0]["imageDigest"] == DIGEST


def test_tag_image_reuses_the_manifest(ecr):
    client, stub = ecr
    stub.add_response(
        "batch_get_image",
        {
            "images": [
                {
                    "imageId": {"imageDigest": DIGEST},
                    "imageManifest": "{}",
                    "imageManifestMediaType": "application/vnd.oci.image.manifest.v1+json",
                }
            ]
        },
        {"repositoryName": REPO, "imageIds": [{"imageTag": "v1"}]},
    )
    stub.add_response(
        "put_image",
        {"image": {"imageId": {"imageDigest": DIGEST, "imageTag": "prod"}}},
        {
            "repositoryName": REPO,
            "imageManifest": "{}",
            "imageManifestMediaType": "application/vnd.oci.image.manifest.v1+json",
            "imageTag": "prod",
        },
    )
    assert m.tag_image(client, REPO, "v1", "prod")["imageDigest"] == DIGEST


def test_lifecycle_calls(ecr):
    client, stub = ecr
    policy = {
        "rules": [
            {
                "rulePriority": 1,
                "selection": {
                    "tagStatus": "untagged",
                    "countType": "sinceImagePushed",
                    "countUnit": "days",
                    "countNumber": 14,
                },
                "action": {"type": "expire"},
            }
        ]
    }
    text = json.dumps(policy)
    params = {"repositoryName": REPO, "lifecyclePolicyText": text}
    stub.add_response("put_lifecycle_policy", params, params)
    stub.add_response("get_lifecycle_policy", params, {"repositoryName": REPO})
    stub.add_response("start_lifecycle_policy_preview", {"status": "IN_PROGRESS"}, params)
    m.put_lifecycle_policy(client, REPO, policy, confirm=REPO)
    assert m.get_lifecycle_policy(client, REPO) == policy
    assert m.start_lifecycle_preview(client, REPO, policy) == "IN_PROGRESS"


@pytest.mark.parametrize("confirm", ["", "yes", "other-repo"])
def test_destructive_calls_need_exact_confirmation(ecr, confirm):
    client, _ = ecr
    with pytest.raises(m.ConfirmationError):
        m.delete_image(client, REPO, DIGEST, confirm=confirm)
    with pytest.raises(m.ConfirmationError):
        m.put_lifecycle_policy(client, REPO, {"rules": []}, confirm=confirm)


def test_delete_image_reports_partial_failure(ecr):
    client, stub = ecr
    stub.add_response(
        "batch_delete_image",
        {"failures": [{"failureCode": "ImageNotFound", "failureReason": "x"}]},
        {"repositoryName": REPO, "imageIds": [{"imageDigest": DIGEST}]},
    )
    with pytest.raises(m.EcrError):
        m.delete_image(client, REPO, DIGEST, confirm=f"{REPO}@{DIGEST}")
