"""EventBridge Scheduler -> Aurora via RDS Proxy -> S3 -> SES. Env: SECRET, PROXY_HOST, BUCKET, FROM, TO. Wire with boto3_dev/08_schedule.py"""
import csv, io, os, boto3, pymysql, json, datetime as dt

s3, ses = boto3.client("s3"), boto3.client("ses")
secret = json.loads(boto3.client("secretsmanager").get_secret_value(SecretId=os.environ["SECRET"])["SecretString"])
db = pymysql.connect(host=os.environ["PROXY_HOST"], user=secret["username"], password=secret["password"], database="sales")

def lambda_handler(event, ctx):
    day = dt.date.today() - dt.timedelta(days=1)
    with db.cursor() as c:
        c.execute("SELECT id, sku, qty, total FROM orders WHERE order_date = %s", (day,))
        rows = c.fetchall()
    buf = io.StringIO(); w = csv.writer(buf); w.writerow(["id", "sku", "qty", "total"]); w.writerows(rows)
    key = f"reports/{day}.csv"
    s3.put_object(Bucket=os.environ["BUCKET"], Key=key, Body=buf.getvalue())
    url = s3.generate_presigned_url("get_object", Params={"Bucket": os.environ["BUCKET"], "Key": key}, ExpiresIn=86400)
    ses.send_email(Source=os.environ["FROM"], Destination={"ToAddresses": [os.environ["TO"]]},
                   Message={"Subject": {"Data": f"Sales {day}"}, "Body": {"Text": {"Data": url}}})
