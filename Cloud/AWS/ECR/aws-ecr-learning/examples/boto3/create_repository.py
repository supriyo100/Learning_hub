"""Create a repository (changes AWS). Usage: AWS_REGION=ap-south-1 python create_repository.py"""

import logging
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from backend import ecr_manager as ecr

logging.basicConfig(level=logging.INFO, format="%(message)s")
client = ecr.get_client()
name = os.environ.get("REPOSITORY", "ai-inference-api")
try:
    repo = ecr.create_repository(client, name)
except ecr.EcrError as err:
    if err.code != "RepositoryAlreadyExistsException":
        raise
    repo = ecr.describe_repository(client, name)
print(repo["repositoryUri"])
