"""Package a handler file, then create the function or update it if it already exists.

    python 02_create_function.py                       # deploys hello_handler.py
    python 02_create_function.py ../handlers/app_rest_api.py
"""
import os
import sys

from common import FUNCTION, client, retry, role_arn, zip_files

lam = client("lambda")
path = sys.argv[1] if len(sys.argv) > 1 else "hello_handler.py"
module = os.path.basename(path).removesuffix(".py")
code = zip_files(path)

config = dict(
    Runtime="python3.12", Handler=f"{module}.lambda_handler", Role=role_arn(),
    Timeout=15, MemorySize=256, Architectures=["arm64"],
    Environment={"Variables": {"LOG_LEVEL": "INFO"}},
    TracingConfig={"Mode": "Active"},
)

try:
    retry(lambda: lam.create_function(FunctionName=FUNCTION, Code={"ZipFile": code}, **config))
    print("created", FUNCTION)
except lam.exceptions.ResourceConflictException:
    lam.update_function_code(FunctionName=FUNCTION, ZipFile=code)
    lam.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION)     # config calls fail while code is updating
    lam.update_function_configuration(FunctionName=FUNCTION, **config)
    print("updated", FUNCTION)

lam.get_waiter("function_active_v2").wait(FunctionName=FUNCTION)
lam.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION)
print("ready:", lam.get_function(FunctionName=FUNCTION)["Configuration"]["FunctionArn"])
