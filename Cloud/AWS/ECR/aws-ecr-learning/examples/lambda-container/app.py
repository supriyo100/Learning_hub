import os


def handler(event, context):
    return {"statusCode": 200, "body": f"version={os.environ.get('APP_VERSION', 'dev')}"}
