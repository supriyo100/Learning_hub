"""Expose the function as POST /endpoint on an API Gateway HTTP API (the design from the sketch)."""
from common import FUNCTION, REGION, account_id, client, function_arn

apigw, lam = client("apigatewayv2"), client("lambda")
fn_arn = function_arn()

api = apigw.create_api(Name=f"{FUNCTION}-api", ProtocolType="HTTP",
                       CorsConfiguration={"AllowOrigins": ["*"], "AllowMethods": ["POST", "OPTIONS"], "AllowHeaders": ["content-type"]})
api_id = api["ApiId"]

integration = apigw.create_integration(ApiId=api_id, IntegrationType="AWS_PROXY", IntegrationUri=fn_arn,
                                       PayloadFormatVersion="2.0", TimeoutInMillis=29000)
apigw.create_route(ApiId=api_id, RouteKey="POST /endpoint", Target=f"integrations/{integration['IntegrationId']}")
apigw.create_stage(ApiId=api_id, StageName="$default", AutoDeploy=True)

# Without this resource policy the gateway gets AccessDenied when it tries to invoke the function.
lam.add_permission(FunctionName=FUNCTION, StatementId=f"apigw-{api_id}", Action="lambda:InvokeFunction",
                   Principal="apigateway.amazonaws.com",
                   SourceArn=f"arn:aws:execute-api:{REGION}:{account_id()}:{api_id}/*/POST/endpoint")

print("api id  :", api_id)
print("URL     :", api["ApiEndpoint"] + "/endpoint")
print('try it  : curl -X POST -H "content-type: application/json" -d \'{"key":"k","data":"hi"}\' ' + api["ApiEndpoint"] + "/endpoint")
