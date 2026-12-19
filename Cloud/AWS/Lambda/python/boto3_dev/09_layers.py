"""Build a layer from pip packages and attach it. Usage: python 09_layers.py requests pydantic"""
import io
import os
import subprocess
import sys
import tempfile
import zipfile

from common import FUNCTION, client

packages = sys.argv[1:] or ["requests"]
lam = client("lambda")

with tempfile.TemporaryDirectory() as tmp:
    target = os.path.join(tmp, "python")                               # layers expose python/ on sys.path
    subprocess.check_call([sys.executable, "-m", "pip", "install", "--quiet", "--target", target,
                           "--platform", "manylinux2014_aarch64", "--only-binary=:all:", "--python-version", "3.12", *packages])
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(target):
            for f in files:
                full = os.path.join(root, f)
                z.write(full, os.path.relpath(full, tmp))

assert buf.tell() < 50 * 1024 * 1024, "over 50 MB: upload the zip to S3 and use Content={'S3Bucket':..., 'S3Key':...}"
layer = lam.publish_layer_version(LayerName=f"{FUNCTION}-deps", Content={"ZipFile": buf.getvalue()},
                                  CompatibleRuntimes=["python3.12"], CompatibleArchitectures=["arm64"])
print("layer version:", layer["LayerVersionArn"])

lam.update_function_configuration(FunctionName=FUNCTION, Layers=[layer["LayerVersionArn"]])
lam.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION)
print("attached to", FUNCTION)
