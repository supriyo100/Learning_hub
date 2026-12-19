"""List tags and digests, optionally promoting one image to a new tag.

Usage: python image_versioning.py [SOURCE_TAG NEW_TAG]   (promotion changes AWS)
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from backend import ecr_manager as ecr

client = ecr.get_client()
repository = os.environ.get("REPOSITORY", "ai-inference-api")
if len(sys.argv) == 3:
    print(ecr.tag_image(client, repository, sys.argv[1], sys.argv[2]))
for image in sorted(ecr.describe_images(client, repository), key=lambda i: i["imagePushedAt"]):
    print(image["imageDigest"][:19], ",".join(image.get("imageTags", [])) or "<untagged>")
