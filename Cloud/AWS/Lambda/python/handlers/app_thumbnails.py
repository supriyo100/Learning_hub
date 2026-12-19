"""S3 ObjectCreated on uploads/ -> thumbs/. Needs Pillow (layer or image). Handler: app_thumbnails.lambda_handler. Wire with boto3_dev/06_s3_trigger.py"""
import io, urllib.parse, boto3
from PIL import Image                       # ship Pillow as a layer or in a container image

s3 = boto3.client("s3")

def lambda_handler(event, ctx):
    for rec in event["Records"]:
        bucket = rec["s3"]["bucket"]["name"]
        key = urllib.parse.unquote_plus(rec["s3"]["object"]["key"])   # keys arrive URL-encoded
        if not key.startswith("uploads/"):
            continue                                                   # guard against loops
        img = Image.open(io.BytesIO(s3.get_object(Bucket=bucket, Key=key)["Body"].read()))
        img.thumbnail((200, 200))
        buf = io.BytesIO(); img.convert("RGB").save(buf, "JPEG", quality=82)
        s3.put_object(Bucket=bucket, Key=key.replace("uploads/", "thumbs/", 1),
                      Body=buf.getvalue(), ContentType="image/jpeg")
