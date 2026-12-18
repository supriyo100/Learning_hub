/* Scenario lab data. Loaded by s3_architect_guide.html.
   Code uses String.raw; "§{" stands for "${" (CloudFormation / Terraform interpolation) and is restored at render time. */
const R=String.raw;
const TOOLS={console:'Console',cli:'AWS CLI',cfn:'CloudFormation',tf:'Terraform',py:'Boto3'};
const CATS=['Setup','Security','Data protection','Cost','Ingestion','Operations','IaC'];
const SCEN=[

/* ------------------------------------------------------------------ */
{id:'console',cat:'Setup',lvl:'b',title:'Run a bucket from the console',
 ticket:'You have just been given console access to an S3 bucket. Where is everything, and what do you check first?',
 goal:'Know the console well enough to inspect and change a bucket safely, and know when to stop clicking and use code.',
 flow:{label:'Console tabs of a bucket',w:150,gx:34,cols:[
  [{id:'b',t:'Bucket page',s:'one bucket',k:'s3',r:1.5}],
  [{id:'o',t:'Objects',s:'browse · upload',k:'client'},{id:'p',t:'Properties',s:'versioning · encryption · events',k:'client'},{id:'pm',t:'Permissions',s:'BPA · policy · CORS',k:'sec'}],
  [{id:'m',t:'Metrics',s:'size · requests',k:'compute'},{id:'mg',t:'Management',s:'lifecycle · replication · inventory',k:'warm'},{id:'ap',t:'Access Points',s:'per-team entry',k:'mute'}]],
  edges:[['b','o'],['b','p'],['b','pm'],['b','m'],['b','mg'],['b','ap']]},
 imgs:[['console-sidebar.jpg','The S3 console sidebar: general purpose buckets, access points, storage lens and block public access settings.'],['console-management-tab.jpg','Bucket, Management tab: lifecycle rules, replication, inventory.']],
 impl:{console:[
  '<b>Find the bucket.</b> S3 console, General purpose buckets. The Region column matters: the list is global, the bucket is not.',
  '<b>Objects tab.</b> Browse, upload, download, copy S3 URI. Toggle <em>Show versions</em> to see delete markers and old versions.',
  '<b>Properties tab.</b> Versioning, default encryption, Object Lock, server access logging, event notifications, Transfer Acceleration, EventBridge.',
  '<b>Permissions tab.</b> Block Public Access (leave all four on unless you can justify one), bucket policy, ownership controls (ACLs), CORS.',
  '<b>Metrics tab.</b> Daily size and object count by storage class. Not real time.',
  '<b>Management tab.</b> Lifecycle rules, replication rules, inventory, Intelligent-Tiering configs.',
  '<b>Before you click Delete:</b> the console cannot delete a non-empty bucket; it offers "Empty" first. Both confirmations make you type the bucket name. That is the last guard rail.'],
  cli:R`# The same inspection from a terminal
aws s3api get-bucket-versioning --bucket acme-sentinel-prod
aws s3api get-bucket-encryption --bucket acme-sentinel-prod
aws s3api get-public-access-block --bucket acme-sentinel-prod
aws s3api get-bucket-lifecycle-configuration --bucket acme-sentinel-prod
aws s3api get-bucket-policy --bucket acme-sentinel-prod --query Policy --output text`},
 verify:'Every console tab maps to a get-* call. If a tab says "no configuration", the matching get-* returns an error such as NoSuchLifecycleConfiguration, which is normal.',
 pit:['Console changes are not recorded in code. Two weeks later nobody knows who turned logging off. CloudTrail does, but only if you look.','The console "folder" you create is a zero-byte object ending in /.','Metrics are daily. Do not wait for them after an upload.'],
 quiz:[
  {q:'You open a bucket and the Objects tab shows no file you know was deleted yesterday. What is the quickest way to see if it is recoverable?',o:['Check the Metrics tab','Turn on Show versions and look for a delete marker','Open Management, then lifecycle','Restart the console session'],a:1,w:'In a versioned bucket a plain delete only adds a delete marker. Show versions reveals the marker and the older versions.'},
  {q:'Which tab holds Block Public Access?',o:['Properties','Permissions','Management','Access Points'],a:1,w:'Block Public Access, bucket policy, ACL ownership and CORS all live on Permissions. Properties holds features such as versioning and encryption.'}]},

/* ------------------------------------------------------------------ */
{id:'baseline',cat:'Setup',lvl:'b',title:'Create a private, encrypted, versioned bucket',
 ticket:'A new project needs a bucket for production data. Security wants it private, encrypted and recoverable from mistakes.',
 goal:'Produce the same safe baseline from the console, the CLI, CloudFormation, Terraform and Boto3.',
 flow:{label:'Baseline bucket settings',w:160,gx:34,cols:[
  [{id:'c',t:'Create bucket',s:'unique name · Region',k:'s3',r:2}],
  [{id:'a',t:'Block Public Access',s:'all four on',k:'sec'},{id:'o',t:'Ownership',s:'ACLs disabled',k:'sec'},{id:'v',t:'Versioning',s:'enabled',k:'warm'},{id:'e',t:'Default encryption',s:'SSE-S3 or SSE-KMS',k:'warm'}],
  [{id:'d',t:'Safe baseline',s:'private · recoverable',k:'ice',r:2}]],
  edges:[['c','a'],['c','o'],['c','v'],['c','e'],['a','d'],['o','d'],['v','d'],['e','d']]},
 imgs:[['create-bucket.jpg','The create-bucket page: name, Region, ownership, Block Public Access, versioning, encryption.']],
 impl:{
  console:['S3, <b>Create bucket</b>. Type: General purpose. Name: globally unique, lowercase, 3 to 63 characters.','AWS Region: where your compute lives.','Object Ownership: <b>ACLs disabled (Bucket owner enforced)</b>.','Block all public access: leave <b>on</b>.','Bucket Versioning: <b>Enable</b>.','Default encryption: SSE-S3 (or SSE-KMS if you need key-level audit and control). Bucket Key: enable when using KMS.','Create bucket, then confirm on the Permissions and Properties tabs.'],
  cli:R`B=acme-sentinel-prod-001
aws s3api create-bucket --bucket $B --region ap-south-1 \
  --create-bucket-configuration LocationConstraint=ap-south-1
# in us-east-1 leave out --create-bucket-configuration entirely

aws s3api put-public-access-block --bucket $B --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

aws s3api put-bucket-ownership-controls --bucket $B \
  --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'

aws s3api put-bucket-versioning --bucket $B --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption --bucket $B --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'`,
  cfn:R`AWSTemplateFormatVersion: "2010-09-09"
Parameters:
  BucketName: {Type: String}
Resources:
  DataBucket:
    Type: AWS::S3::Bucket
    DeletionPolicy: Retain          # a stack delete must not delete data
    UpdateReplacePolicy: Retain
    Properties:
      BucketName: !Ref BucketName
      OwnershipControls:
        Rules: [{ObjectOwnership: BucketOwnerEnforced}]
      PublicAccessBlockConfiguration:
        BlockPublicAcls: true
        BlockPublicPolicy: true
        IgnorePublicAcls: true
        RestrictPublicBuckets: true
      VersioningConfiguration: {Status: Enabled}
      BucketEncryption:
        ServerSideEncryptionConfiguration:
          - BucketKeyEnabled: true
            ServerSideEncryptionByDefault: {SSEAlgorithm: AES256}
Outputs:
  BucketArn: {Value: !GetAtt DataBucket.Arn}`,
  tf:R`resource "aws_s3_bucket" "data" {
  bucket = var.bucket_name
}

resource "aws_s3_bucket_ownership_controls" "data" {
  bucket = aws_s3_bucket.data.id
  rule { object_ownership = "BucketOwnerEnforced" }
}

resource "aws_s3_bucket_public_access_block" "data" {
  bucket                  = aws_s3_bucket.data.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "data" {
  bucket = aws_s3_bucket.data.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "data" {
  bucket = aws_s3_bucket.data.id
  rule {
    bucket_key_enabled = true
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}`,
  py:R`import boto3
s3 = boto3.client("s3", region_name="ap-south-1")
B = "acme-sentinel-prod-001"

s3.create_bucket(Bucket=B, CreateBucketConfiguration={"LocationConstraint": "ap-south-1"})
s3.put_public_access_block(Bucket=B, PublicAccessBlockConfiguration={
    "BlockPublicAcls": True, "IgnorePublicAcls": True,
    "BlockPublicPolicy": True, "RestrictPublicBuckets": True})
s3.put_bucket_ownership_controls(Bucket=B, OwnershipControls={"Rules": [{"ObjectOwnership": "BucketOwnerEnforced"}]})
s3.put_bucket_versioning(Bucket=B, VersioningConfiguration={"Status": "Enabled"})
s3.put_bucket_encryption(Bucket=B, ServerSideEncryptionConfiguration={"Rules": [
    {"ApplyServerSideEncryptionByDefault": {"SSEAlgorithm": "AES256"}, "BucketKeyEnabled": True}]})`},
 verify:R`aws s3api get-public-access-block --bucket acme-sentinel-prod-001
aws s3api get-bucket-versioning --bucket acme-sentinel-prod-001   # Status: Enabled`,
 pit:['Outside us-east-1 you must pass LocationConstraint. Inside us-east-1 you must not.','Bucket names are global across all accounts. Add an account or environment suffix.','Terraform and CloudFormation: set DeletionPolicy or prevent_destroy so a refactor cannot delete production data.','Versioning can be suspended but never turned back to "never enabled".'],
 quiz:[
  {q:'create-bucket in us-east-1 fails with InvalidLocationConstraint. Most likely cause?',o:['The bucket name has a hyphen','You passed LocationConstraint=us-east-1','Versioning is not enabled','Block Public Access is on'],a:1,w:'us-east-1 is the default Region and rejects an explicit LocationConstraint. Every other Region requires one.'},
  {q:'Which setting disables ACLs so only policies control access?',o:['Block Public Access','Object Ownership: Bucket owner enforced','Default encryption','Versioning'],a:1,w:'BucketOwnerEnforced turns ACLs off and makes the bucket owner own every object. It is the modern default.'},
  {q:'Why add DeletionPolicy: Retain to a CloudFormation bucket?',o:['It makes the bucket faster','Deleting the stack will not delete the bucket and its data','It enables versioning','It blocks public access'],a:1,w:'Without it, deleting the stack tries to delete the bucket (and fails if it is not empty, or loses data after someone empties it).'}]},

/* ------------------------------------------------------------------ */
{id:'lifecycle',cat:'Cost',lvl:'i',title:'Tier logs to cold storage and expire them',
 ticket:'Application logs grow 2 TB a month. Nobody reads them after a month. Compliance wants one year. Finance wants a smaller bill.',
 goal:'Automate: Standard for 30 days, Standard-IA to day 90, Glacier Flexible to day 365, then delete. Also clean up the invisible waste.',
 flow:{label:'Lifecycle for logs/',w:140,gx:70,cols:[
  [{id:'s',t:'Standard',s:'day 0',k:'hot'}],[{id:'i',t:'Standard-IA',s:'day 30',k:'warm'}],[{id:'g',t:'Glacier Flexible',s:'day 90',k:'ind'}],[{id:'x',t:'Expired',s:'day 365',k:'sec'}]],
  edges:[['s','i','30d'],['i','g','90d'],['g','x','365d']]},
 imgs:[['console-lifecycle-rules.jpg','Console: Management, Lifecycle rules, with transition and expiration actions.'],['console-mpu-cleanup.jpg','The hygiene action: delete incomplete multipart uploads.']],
 impl:{
  console:['Bucket, <b>Management</b> tab, <b>Create lifecycle rule</b>.','Name it <code>logs-tiering</code>. Scope: <em>Limit the scope</em>, prefix <code>logs/</code>.','Actions: tick <b>Move current versions between storage classes</b> and <b>Expire current versions</b>.','Add transitions: Standard-IA at 30 days, Glacier Flexible Retrieval at 90 days. Expire at 365 days.','Acknowledge the warning about small objects and minimum durations.','Create a second rule <code>hygiene</code> for the whole bucket: delete incomplete multipart uploads after 7 days, expire noncurrent versions after 30 days, delete expired delete markers.'],
  cli:R`# put-bucket-lifecycle-configuration REPLACES all rules: fetch first, merge, then put.
aws s3api get-bucket-lifecycle-configuration --bucket acme-sentinel-prod > current.json

cat > lifecycle.json <<'EOF'
{"Rules":[
 {"ID":"logs-tiering","Status":"Enabled","Filter":{"Prefix":"logs/"},
  "Transitions":[{"Days":30,"StorageClass":"STANDARD_IA"},{"Days":90,"StorageClass":"GLACIER"}],
  "Expiration":{"Days":365}},
 {"ID":"hygiene","Status":"Enabled","Filter":{},
  "AbortIncompleteMultipartUpload":{"DaysAfterInitiation":7},
  "NoncurrentVersionExpiration":{"NoncurrentDays":30},
  "Expiration":{"ExpiredObjectDeleteMarker":true}}
]}
EOF
aws s3api put-bucket-lifecycle-configuration --bucket acme-sentinel-prod --lifecycle-configuration file://lifecycle.json`,
  cfn:R`Resources:
  LogBucket:
    Type: AWS::S3::Bucket
    Properties:
      LifecycleConfiguration:
        Rules:
          - Id: logs-tiering
            Status: Enabled
            Prefix: logs/
            Transitions:
              - {TransitionInDays: 30, StorageClass: STANDARD_IA}
              - {TransitionInDays: 90, StorageClass: GLACIER}
            ExpirationInDays: 365
          - Id: hygiene
            Status: Enabled
            AbortIncompleteMultipartUpload: {DaysAfterInitiation: 7}
            NoncurrentVersionExpiration: {NoncurrentDays: 30}
            ExpiredObjectDeleteMarker: true`,
  tf:R`resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  bucket = aws_s3_bucket.data.id

  rule {
    id     = "logs-tiering"
    status = "Enabled"
    filter { prefix = "logs/" }
    transition { days = 30  storage_class = "STANDARD_IA" }
    transition { days = 90  storage_class = "GLACIER" }
    expiration { days = 365 }
  }

  rule {
    id     = "hygiene"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload { days_after_initiation = 7 }
    noncurrent_version_expiration { noncurrent_days = 30 }
    expiration { expired_object_delete_marker = true }
  }
}`},
 verify:R`aws s3api get-bucket-lifecycle-configuration --bucket acme-sentinel-prod
aws s3api head-object --bucket acme-sentinel-prod --key logs/2026/01/app.log   # StorageClass / Expiration header`,
 pit:['Days count from creation, rules run about once a day, and actions are asynchronous. "Nothing moved yet" is normal on day one.','Lifecycle cannot move an object to Standard-IA before 30 days from creation.','Objects under 128 KB are not transitioned by default. Millions of tiny logs get no benefit: compact them first.','Glacier classes bill a 90 or 180 day minimum. Expiring earlier still bills the remainder.'],
 quiz:[
  {q:'You run put-bucket-lifecycle-configuration with one new rule. What happens to your existing rules?',o:['They are merged automatically','They are replaced: only your new rule remains','Only matching IDs are updated','The call fails'],a:1,w:'The call replaces the whole configuration. Always get, edit, then put.'},
  {q:'A rule transitions to Standard-IA at 10 days. What happens?',o:['It works','It is rejected: IA transitions need at least 30 days','It transitions at 30 days automatically','It transitions to Glacier instead'],a:1,w:'S3 requires objects to be at least 30 days old before moving to Standard-IA or One Zone-IA through lifecycle.'},
  {q:'Which rule element stops you paying for abandoned half-finished uploads?',o:['Expiration','NoncurrentVersionExpiration','AbortIncompleteMultipartUpload','Transition to Glacier'],a:2,w:'Incomplete multipart parts are invisible in listings but billed. Abort them after a few days.'}]},

/* ------------------------------------------------------------------ */
{id:'recover',cat:'Data protection',lvl:'b',title:'Undelete an object someone removed',
 ticket:'"reports/q3.csv is gone. I think I deleted it." The bucket has versioning on.',
 goal:'Bring the file back in under a minute, and know the difference between removing a marker and restoring a version.',
 flow:{label:'Versioned delete and undelete',w:170,gx:76,cols:[
  [{id:'a',t:'Plain DELETE',s:'no version id',k:'client',r:0},{id:'b',t:'Restore',s:'delete the marker',k:'client',r:1}],
  [{id:'m',t:'Delete marker',s:'current · GET gives 404',k:'warm',r:0},{id:'v',t:'Old version',s:'still stored',k:'s3',r:1}],
  [{id:'r',t:'Visible again',s:'previous version is current',k:'ice',r:1}]],
  edges:[['a','m'],['b','m','remove it','d'],['m','v','hides'],['v','r']]},
 impl:{
  console:['Open the bucket, Objects tab, and turn on <b>Show versions</b>.','Find <code>q3.csv</code>: you will see a <em>Delete marker</em> on top and the older version(s) underneath.','Tick the <b>delete marker</b> only, click <b>Delete</b>, and type <code>permanently delete</code> to confirm.','Untick Show versions: the file is back.'],
  cli:R`aws s3api list-object-versions --bucket acme-sentinel-prod --prefix reports/q3.csv \
  --query '{Markers:DeleteMarkers[].{Key:Key,Id:VersionId,Latest:IsLatest},Versions:Versions[].{Key:Key,Id:VersionId,Latest:IsLatest}}'

# Option 1: remove the delete marker (the previous version becomes current again)
aws s3api delete-object --bucket acme-sentinel-prod --key reports/q3.csv --version-id <MARKER_VERSION_ID>

# Option 2: restore an older version as a NEW current version (keeps history)
aws s3api copy-object --bucket acme-sentinel-prod --key reports/q3.csv \
  --copy-source "acme-sentinel-prod/reports/q3.csv?versionId=<OLD_VERSION_ID>"`,
  py:R`import boto3
s3 = boto3.client("s3")
B, K = "acme-sentinel-prod", "reports/q3.csv"

resp = s3.list_object_versions(Bucket=B, Prefix=K)
for m in resp.get("DeleteMarkers", []):
    if m["Key"] == K and m["IsLatest"]:
        s3.delete_object(Bucket=B, Key=K, VersionId=m["VersionId"])   # removes the marker only
        print("undeleted", K)`},
 verify:'aws s3api head-object --bucket acme-sentinel-prod --key reports/q3.csv  # returns metadata instead of 404',
 pit:['Deleting with a version id is permanent. Double check you picked the marker, not the data.','Every old version is billed. Pair versioning with a noncurrent-version expiry rule.','If Object Lock is on, locked versions cannot be removed at all.'],
 quiz:[
  {q:'A GET on a versioned key returns 404 but you know it was never purged. What is on top of the version stack?',o:['An expired lifecycle rule','A delete marker','A replication conflict','A missing KMS key'],a:1,w:'A delete marker is a zero-byte current version that makes the key look deleted.'},
  {q:'Which command makes the previous version current again without creating a new version?',o:['delete-object with the marker version id','put-object with the same key','delete-object without a version id','restore-object'],a:0,w:'Deleting the marker by its version id removes it, exposing the earlier version. A plain delete would just stack another marker. restore-object is for Glacier.'}]},

/* ------------------------------------------------------------------ */
{id:'share',cat:'Security',lvl:'i',title:'Share one prefix with another AWS account',
 ticket:'A partner in a different AWS account needs read-only access to shared/ in your bucket, and nothing else.',
 goal:'Grant least-privilege cross-account read with a bucket policy, and know what the partner must do on their side.',
 flow:{label:'Cross-account read',w:170,gx:40,cols:[
  [{id:'p',t:'Partner role',s:'account 2222…',k:'client',r:.5}],
  [{id:'i',t:'Their identity policy',s:'allows s3:GetObject',k:'sec',r:0},{id:'b',t:'Your bucket policy',s:'allows that role · shared/*',k:'sec',r:1}],
  [{id:'s',t:'Bucket · shared/',s:'both must allow',k:'s3',r:.5}]],
  edges:[['p','i'],['p','b'],['i','s'],['b','s']]},
 impl:{
  console:['Bucket, <b>Permissions</b>, <b>Bucket policy</b>, Edit.','Paste the JSON policy (see CLI tab) with the partner role ARN as Principal.','Check <b>Block Public Access</b>: the policy names a specific principal, so it is not public and is allowed.','Tell the partner to add an identity policy on their role allowing the same actions on your bucket ARN.'],
  cli:R`cat > share.json <<'EOF'
{"Version":"2012-10-17","Statement":[
 {"Sid":"PartnerRead","Effect":"Allow",
  "Principal":{"AWS":"arn:aws:iam::222233334444:role/partner-reader"},
  "Action":"s3:GetObject","Resource":"arn:aws:s3:::acme-sentinel-prod/shared/*"},
 {"Sid":"PartnerList","Effect":"Allow",
  "Principal":{"AWS":"arn:aws:iam::222233334444:role/partner-reader"},
  "Action":"s3:ListBucket","Resource":"arn:aws:s3:::acme-sentinel-prod",
  "Condition":{"StringLike":{"s3:prefix":["shared/*"]}}}
]}
EOF
aws s3api put-bucket-policy --bucket acme-sentinel-prod --policy file://share.json`,
  cfn:R`  SharePolicy:
    Type: AWS::S3::BucketPolicy
    Properties:
      Bucket: !Ref DataBucket
      PolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Sid: PartnerRead
            Effect: Allow
            Principal: {AWS: "arn:aws:iam::222233334444:role/partner-reader"}
            Action: s3:GetObject
            Resource: !Sub "§{DataBucket.Arn}/shared/*"
          - Sid: PartnerList
            Effect: Allow
            Principal: {AWS: "arn:aws:iam::222233334444:role/partner-reader"}
            Action: s3:ListBucket
            Resource: !GetAtt DataBucket.Arn
            Condition: {StringLike: {"s3:prefix": ["shared/*"]}}`,
  tf:R`data "aws_iam_policy_document" "share" {
  statement {
    sid       = "PartnerRead"
    actions   = ["s3:GetObject"]
    resources = ["§{aws_s3_bucket.data.arn}/shared/*"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::222233334444:role/partner-reader"]
    }
  }
  statement {
    sid       = "PartnerList"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.data.arn]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::222233334444:role/partner-reader"]
    }
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["shared/*"]
    }
  }
}

resource "aws_s3_bucket_policy" "share" {
  bucket = aws_s3_bucket.data.id
  policy = data.aws_iam_policy_document.share.json
}`},
 verify:R`# run as the partner role
aws s3 ls s3://acme-sentinel-prod/shared/
aws s3 ls s3://acme-sentinel-prod/                # should be AccessDenied`,
 pit:['s3:ListBucket applies to the bucket ARN, not bucket/*. s3:GetObject applies to objects, bucket/*. Mixing them is the commonest policy bug.','Cross-account needs an Allow on both sides. The bucket policy alone is not enough.','If the objects use SSE-KMS the partner also needs kms:Decrypt, and your key policy must trust their account.','Objects uploaded by the partner into your bucket belong to them unless ACLs are disabled (Bucket owner enforced).'],
 quiz:[
  {q:'The partner role has an identity policy allowing s3:GetObject and your bucket policy allows it too, yet they get AccessDenied on one file. The file is SSE-KMS. What is missing?',o:['A Block Public Access exception','kms:Decrypt on the key, through the key policy and their role','A longer presigned URL','Versioning'],a:1,w:'For SSE-KMS objects the caller needs permission on the key as well as on the object.'},
  {q:'Which Resource goes with s3:ListBucket?',o:['arn:aws:s3:::bucket/*','arn:aws:s3:::bucket','arn:aws:s3:::*','The access point alias only'],a:1,w:'ListBucket is a bucket-level action, so the resource is the bucket ARN. Use the s3:prefix condition to narrow it.'},
  {q:'For cross-account access, where must an Allow exist?',o:['Either account','Both: the caller identity policy and the bucket resource policy','Only the bucket policy','Only the SCP'],a:1,w:'Same account: either is enough. Cross account: both sides must allow.'}]},

/* ------------------------------------------------------------------ */
{id:'tls',cat:'Security',lvl:'i',title:'Force HTTPS and refuse unencrypted uploads',
 ticket:'An audit finding says some clients still use plain HTTP, and uploads should always carry an encryption header.',
 goal:'Add deny statements that cannot be bypassed by an allow, and understand why they can break clients.',
 flow:{label:'Deny wins',w:160,gx:40,cols:[
  [{id:'r',t:'Request',s:'any principal',k:'client'}],
  [{id:'t',t:'HTTPS?',s:'aws:SecureTransport',k:'sec'}],
  [{id:'e',t:'Encryption header?',s:'on PutObject',k:'sec'}],
  [{id:'ok',t:'Normal evaluation',s:'IAM + policies',k:'ice'}]],
  edges:[['r','t'],['t','e','yes'],['e','ok','yes']]},
 impl:{
  console:['Bucket, Permissions, Bucket policy, Edit.','Add the deny statements from the CLI tab (replace the bucket name).','Test with the console (HTTPS) and then with <code>curl http://...</code>: only HTTPS works.'],
  cli:R`cat > deny.json <<'EOF'
{"Version":"2012-10-17","Statement":[
 {"Sid":"DenyInsecureTransport","Effect":"Deny","Principal":"*","Action":"s3:*",
  "Resource":["arn:aws:s3:::acme-sentinel-prod","arn:aws:s3:::acme-sentinel-prod/*"],
  "Condition":{"Bool":{"aws:SecureTransport":"false"}}},
 {"Sid":"DenyPutWithoutKms","Effect":"Deny","Principal":"*","Action":"s3:PutObject",
  "Resource":"arn:aws:s3:::acme-sentinel-prod/*",
  "Condition":{"StringNotEquals":{"s3:x-amz-server-side-encryption":"aws:kms"}}}
]}
EOF
aws s3api put-bucket-policy --bucket acme-sentinel-prod --policy file://deny.json`,
  tf:R`statement {
  sid       = "DenyInsecureTransport"
  effect    = "Deny"
  actions   = ["s3:*"]
  resources = [aws_s3_bucket.data.arn, "§{aws_s3_bucket.data.arn}/*"]
  principals { type = "*" identifiers = ["*"] }
  condition {
    test     = "Bool"
    variable = "aws:SecureTransport"
    values   = ["false"]
  }
}`},
 verify:'curl -sI http://acme-sentinel-prod.s3.ap-south-1.amazonaws.com/x   # 403 with a policy deny',
 pit:['The encryption-header deny also blocks requests that rely on default bucket encryption, because the header is absent in the request. Test every writer (CLI, SDK, replication, Glue) before rolling out.','Putting the policy on the bucket with put-bucket-policy replaces the whole policy. Merge statements.','A Deny on s3:* with Principal * can lock out you too. Keep a break-glass role in a condition exception.'],
 quiz:[
  {q:'You add the DenyPutWithoutKms policy. A Glue job that never sends the SSE header starts failing though the bucket has default KMS encryption. Why?',o:['Glue lost its role','The deny evaluates the request, which lacks the header, so it denies before default encryption applies','KMS is down','Versioning conflicts'],a:1,w:'Policy conditions look at what the request carries. Default encryption is applied after authorization.'},
  {q:'Which condition key detects plain HTTP?',o:['aws:SourceIp','aws:SecureTransport','s3:prefix','aws:MultiFactorAuthPresent'],a:1,w:'aws:SecureTransport is false for HTTP requests.'}]},

/* ------------------------------------------------------------------ */
{id:'events',cat:'Ingestion',lvl:'i',title:'Run code when a file lands (S3 to SQS)',
 ticket:'Partners drop CSV files in incoming/. A worker fleet must process each file exactly once in effect.',
 goal:'Wire an event notification safely, and design the consumer for at-least-once delivery.',
 flow:{label:'Upload to processing',w:160,gx:40,cols:[
  [{id:'u',t:'Partner upload',s:'incoming/*.csv',k:'client',r:.5}],
  [{id:'s',t:'S3 bucket',s:'ObjectCreated event',k:'s3',r:.5}],
  [{id:'q',t:'SQS queue',s:'buffer · retries',k:'warm',r:0},{id:'d',t:'Dead-letter queue',s:'poison messages',k:'hot',r:1}],
  [{id:'w',t:'Worker',s:'idempotent',k:'compute',r:0}]],
  edges:[['u','s'],['s','q'],['q','w'],['q','d','fails','d']]},
 impl:{
  console:['Bucket, <b>Properties</b>, Event notifications, <b>Create event notification</b>.','Name, prefix <code>incoming/</code>, suffix <code>.csv</code>.','Event types: All object create events.','Destination: SQS queue (choose or paste ARN). The queue policy must allow s3.amazonaws.com to SendMessage from this bucket.'],
  cli:R`# 1) queue policy: let this bucket send messages
aws sqs set-queue-attributes --queue-url $QURL --attributes Policy='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"s3.amazonaws.com"},"Action":"sqs:SendMessage","Resource":"arn:aws:sqs:ap-south-1:111122223333:ingest","Condition":{"ArnEquals":{"aws:SourceArn":"arn:aws:s3:::acme-sentinel-prod"},"StringEquals":{"aws:SourceAccount":"111122223333"}}}]}'

# 2) notification (replaces ALL notification config on the bucket)
cat > notif.json <<'EOF'
{"QueueConfigurations":[{"QueueArn":"arn:aws:sqs:ap-south-1:111122223333:ingest",
 "Events":["s3:ObjectCreated:*"],
 "Filter":{"Key":{"FilterRules":[{"Name":"prefix","Value":"incoming/"},{"Name":"suffix","Value":".csv"}]}}}]}
EOF
aws s3api put-bucket-notification-configuration --bucket acme-sentinel-prod --notification-configuration file://notif.json`,
  cfn:R`Parameters:
  BucketName: {Type: String}
Resources:
  IngestQueue:
    Type: AWS::SQS::Queue
  QueuePolicy:
    Type: AWS::SQS::QueuePolicy
    Properties:
      Queues: [!Ref IngestQueue]
      PolicyDocument:
        Statement:
          - Effect: Allow
            Principal: {Service: s3.amazonaws.com}
            Action: sqs:SendMessage
            Resource: !GetAtt IngestQueue.Arn
            Condition:
              ArnEquals: {"aws:SourceArn": !Sub "arn:aws:s3:::§{BucketName}"}   # constructed ARN avoids a circular dependency
  DataBucket:
    Type: AWS::S3::Bucket
    DependsOn: QueuePolicy
    Properties:
      BucketName: !Ref BucketName
      NotificationConfiguration:
        QueueConfigurations:
          - Event: s3:ObjectCreated:*
            Queue: !GetAtt IngestQueue.Arn
            Filter:
              S3Key:
                Rules:
                  - {Name: prefix, Value: incoming/}
                  - {Name: suffix, Value: .csv}`,
  tf:R`resource "aws_s3_bucket_notification" "ingest" {
  bucket     = aws_s3_bucket.data.id
  depends_on = [aws_sqs_queue_policy.allow_s3]

  queue {
    queue_arn     = aws_sqs_queue.ingest.arn
    events        = ["s3:ObjectCreated:*"]
    filter_prefix = "incoming/"
    filter_suffix = ".csv"
  }
}`,
  py:R`# Consumer: idempotent, because S3 events are delivered at least once
import json, boto3
sqs, s3 = boto3.client("sqs"), boto3.client("s3")
seen = set()   # in production: DynamoDB conditional put on bucket+key+etag

for m in sqs.receive_message(QueueUrl=QURL, MaxNumberOfMessages=10, WaitTimeSeconds=20).get("Messages", []):
    for rec in json.loads(m["Body"]).get("Records", []):
        key = (rec["s3"]["bucket"]["name"], rec["s3"]["object"]["key"], rec["s3"]["object"].get("eTag"))
        if key not in seen:
            seen.add(key)
            body = s3.get_object(Bucket=key[0], Key=key[1])["Body"].read()
            # ... process ...
    sqs.delete_message(QueueUrl=QURL, ReceiptHandle=m["ReceiptHandle"])`},
 verify:R`aws s3 cp test.csv s3://acme-sentinel-prod/incoming/test.csv
aws sqs receive-message --queue-url $QURL --wait-time-seconds 10`,
 pit:['Two notification rules with overlapping prefixes and the same event type are rejected.','The notification API replaces the whole configuration. Read, merge, write.','Delivery is at least once and not ordered. Make workers idempotent and use a dead-letter queue.','Object keys arrive URL-encoded (spaces as +). Decode before calling get_object.','Need many targets or filtering on metadata? Turn on EventBridge for the bucket instead.'],
 quiz:[
  {q:'Your worker occasionally processes the same file twice. Is that an S3 bug?',o:['Yes, open a support case','No: events are at-least-once, so consumers must be idempotent','Only if versioning is off','Only if the bucket is replicated'],a:1,w:'At-least-once delivery means duplicates happen. Use a de-duplication key (bucket, key, etag or version id).'},
  {q:'put-bucket-notification-configuration with only a Lambda rule removes the SQS rule you had. Why?',o:['SQS is deprecated','The call replaces the whole notification configuration','The prefix overlapped','S3 supports one target'],a:1,w:'Notification configuration is replaced as a unit, like lifecycle and policy.'},
  {q:'In CloudFormation the queue policy needs the bucket ARN and the bucket needs the queue ARN. How do you avoid the circular dependency?',o:['Use two stacks always','Build the bucket ARN from the bucket-name parameter in the queue policy and use DependsOn','Disable the policy','Use a Lambda custom resource only'],a:1,w:'A constructed ARN string does not create a reference to the bucket resource, so the cycle disappears.'}]},

/* ------------------------------------------------------------------ */
{id:'crr',cat:'Data protection',lvl:'a',title:'Replicate to another Region for disaster recovery',
 ticket:'The business needs a second copy of critical data in another Region with a 15 minute recovery point.',
 goal:'Set up cross-Region replication correctly and know exactly what it does not copy.',
 flow:{label:'Cross-Region replication',w:176,gx:96,cols:[
  [{id:'s',t:'Source bucket',s:'ap-south-1 · versioning',k:'s3',r:.5}],
  [{id:'ro',t:'Replication role',s:'IAM trust: s3.amazonaws.com',k:'sec',r:0},{id:'ru',t:'Rule',s:'filter · priority · RTC',k:'warm',r:1}],
  [{id:'d',t:'Destination bucket',s:'ap-southeast-1 · versioning',k:'ice',r:.5}]],
  edges:[['s','ru'],['ru','ro','assume','d'],['ru','d','new objects']]},
 impl:{
  console:['Create the destination bucket in the other Region and <b>enable versioning</b> on both buckets.','Source bucket, Management, <b>Replication rules, Create replication rule</b>.','Scope: entire bucket or a prefix/tag. Destination: choose the bucket (same or other account).','IAM role: <em>Create new role</em>. Optional: Replication Time Control (15 minute target, extra cost) and delete marker replication.','If asked "replicate existing objects?" choose it only if you want a one-time Batch Replication job.'],
  cli:R`cat > repl.json <<'EOF'
{"Role":"arn:aws:iam::111122223333:role/s3-replication",
 "Rules":[{"ID":"dr","Status":"Enabled","Priority":1,"Filter":{"Prefix":""},
  "DeleteMarkerReplication":{"Status":"Disabled"},
  "Destination":{"Bucket":"arn:aws:s3:::acme-sentinel-dr","StorageClass":"STANDARD_IA",
   "ReplicationTime":{"Status":"Enabled","Time":{"Minutes":15}},
   "Metrics":{"Status":"Enabled","EventThreshold":{"Minutes":15}}}}]}
EOF
aws s3api put-bucket-replication --bucket acme-sentinel-prod --replication-configuration file://repl.json`,
  cfn:R`  SourceBucket:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration: {Status: Enabled}
      ReplicationConfiguration:
        Role: !GetAtt ReplicationRole.Arn
        Rules:
          - Id: dr
            Status: Enabled
            Priority: 1
            Filter: {Prefix: ""}
            DeleteMarkerReplication: {Status: Disabled}
            Destination:
              Bucket: !Sub "arn:aws:s3:::§{DestBucketName}"
              StorageClass: STANDARD_IA`,
  tf:R`resource "aws_s3_bucket_replication_configuration" "dr" {
  depends_on = [aws_s3_bucket_versioning.src, aws_s3_bucket_versioning.dst]
  bucket     = aws_s3_bucket.src.id
  role       = aws_iam_role.replication.arn

  rule {
    id       = "dr"
    status   = "Enabled"
    priority = 1
    filter {}
    delete_marker_replication { status = "Disabled" }
    destination {
      bucket        = aws_s3_bucket.dst.arn
      storage_class = "STANDARD_IA"
    }
  }
}`},
 verify:R`aws s3api put-object --bucket acme-sentinel-prod --key dr-test.txt --body test.txt
aws s3api head-object --bucket acme-sentinel-prod --key dr-test.txt --query ReplicationStatus   # PENDING then COMPLETED`,
 pit:['Both buckets must have versioning enabled before the rule is created.','Replication is for NEW objects only. Existing data needs S3 Batch Replication.','The destination KMS key must be given in the rule when objects are SSE-KMS encrypted, and the role needs permission on both keys.','Deletes of specific versions are not replicated. Delete markers are optional. This protects against operator error spreading to the copy.','Replication is not failover: your applications still need to be able to run in the other Region.'],
 quiz:[
  {q:'You enable replication on a bucket that already holds 4 TB. After a day the destination is empty. Why?',o:['Replication is slow','Replication only copies objects written after the rule exists; existing objects need Batch Replication','Versioning was off on the destination only','Glacier objects cannot replicate'],a:1,w:'Existing objects are not replicated by a normal rule. Use S3 Batch Replication for the backlog.'},
  {q:'What does Replication Time Control add?',o:['Faster uploads','A 15 minute replication target with metrics and alarms','Encryption','Cheaper storage'],a:1,w:'RTC gives an SLA-backed target for 99.99% of new objects within 15 minutes, with replication metrics, for an extra fee.'}]},

/* ------------------------------------------------------------------ */
{id:'vpce',cat:'Security',lvl:'a',title:'Keep traffic private with a VPC endpoint',
 ticket:'Workloads in private subnets reach S3 through a NAT gateway and the bill is huge. Security also wants proof that the data never touches the internet.',
 goal:'Add a gateway endpoint, optionally restrict the bucket to it, and know what breaks.',
 flow:{label:'Gateway endpoint path',w:160,gx:70,cols:[
  [{id:'a',t:'App in private subnet',s:'no public IP',k:'compute',r:.5}],
  [{id:'rt',t:'Route table',s:'S3 prefix list → endpoint',k:'sec',r:0},{id:'nat',t:'NAT gateway',s:'per-GB cost',k:'mute',r:1}],
  [{id:'ep',t:'Gateway endpoint',s:'free',k:'ice',r:0}],
  [{id:'s3',t:'S3',s:'bucket policy: aws:SourceVpce',k:'s3',r:.5}]],
  edges:[['a','rt'],['rt','ep'],['ep','s3'],['a','nat','old path','d'],['nat','s3','d']]},
 impl:{
  console:['VPC console, <b>Endpoints, Create endpoint</b>.','Service category AWS services, service <code>com.amazonaws.&lt;region&gt;.s3</code>, type <b>Gateway</b>.','Select the VPC and the route tables of the private subnets.','Optional: endpoint policy to limit buckets. Create.','Then on the bucket add a policy with <code>aws:SourceVpce</code> if you need to force this path.'],
  cli:R`aws ec2 create-vpc-endpoint --vpc-id vpc-0abc123 \
  --service-name com.amazonaws.ap-south-1.s3 --vpc-endpoint-type Gateway \
  --route-table-ids rtb-0aaa111 rtb-0bbb222

# Restrict the bucket to the endpoint (keep an admin exception!)
cat > vpce-policy.json <<'EOF'
{"Version":"2012-10-17","Statement":[{"Sid":"OnlyViaVpce","Effect":"Deny","Principal":"*","Action":"s3:*",
 "Resource":["arn:aws:s3:::acme-sentinel-prod","arn:aws:s3:::acme-sentinel-prod/*"],
 "Condition":{"StringNotEquals":{"aws:SourceVpce":"vpce-0abc123def"},
              "ArnNotLike":{"aws:PrincipalArn":"arn:aws:iam::111122223333:role/break-glass-admin"}}}]}
EOF
aws s3api put-bucket-policy --bucket acme-sentinel-prod --policy file://vpce-policy.json`,
  cfn:R`  S3Endpoint:
    Type: AWS::EC2::VPCEndpoint
    Properties:
      VpcId: !Ref VpcId
      ServiceName: !Sub "com.amazonaws.§{AWS::Region}.s3"
      VpcEndpointType: Gateway
      RouteTableIds: !Ref PrivateRouteTableIds`,
  tf:R`resource "aws_vpc_endpoint" "s3" {
  vpc_id            = var.vpc_id
  service_name      = "com.amazonaws.§{var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = var.private_route_table_ids
}`},
 verify:R`aws ec2 describe-vpc-endpoints --filters Name=service-name,Values=com.amazonaws.ap-south-1.s3
# from an instance: traceroute / flow logs show no NAT gateway for S3 traffic`,
 pit:['A gateway endpoint works only inside the VPC. On-premises networks over VPN or Direct Connect need an interface endpoint (PrivateLink) or a proxy.','The aws:SourceVpce deny also blocks the console and anyone off the VPC, including you. Always include a break-glass exception.','Gateway endpoints are regional: the bucket should be in the same Region as the VPC.','Gateway endpoints are free; NAT data processing is charged per GB. This is a cost fix as much as a security fix.'],
 quiz:[
  {q:'On-premises servers over Direct Connect must reach S3 privately. Which endpoint?',o:['Gateway endpoint','Interface endpoint (PrivateLink)','Internet gateway','Transit gateway only'],a:1,w:'Gateway endpoints are route-table based and not reachable from on-premises. Interface endpoints have private IPs reachable over VPN or Direct Connect.'},
  {q:'After the aws:SourceVpce deny, the console stops working for admins. Fix?',o:['Remove versioning','Exempt an admin principal or role in the policy condition','Turn off HTTPS','Move the bucket'],a:1,w:'Console traffic does not come from your VPC endpoint. Provide an exception or use the console from within the VPC.'}]},

/* ------------------------------------------------------------------ */
{id:'denied',cat:'Operations',lvl:'a',title:'Debug an AccessDenied (403)',
 ticket:'"The job fails with AccessDenied on s3:GetObject. The IAM policy allows it." You have 15 minutes.',
 goal:'Walk a fixed order of checks instead of guessing, using the CLI to prove each layer.',
 flow:{label:'AccessDenied checklist',w:150,gx:30,cols:[
  [{id:'w',t:'Who am I?',s:'sts get-caller-identity',k:'client'}],
  [{id:'dn',t:'Explicit deny?',s:'bucket policy · SCP · VPCE',k:'sec'}],
  [{id:'al',t:'Allow present?',s:'identity or bucket policy',k:'sec'}],
  [{id:'kms',t:'KMS allows?',s:'key policy · grants',k:'warm'}],
  [{id:'oth',t:'Other layers',s:'BPA · ownership · ACL · access point',k:'mute'}]],
  edges:[['w','dn'],['dn','al'],['al','kms'],['kms','oth']]},
 impl:{
  console:['Read the exact error text. "with an explicit deny in a service control policy" or "...in a resource-based policy" tells you which layer.','IAM console, <b>Policy simulator</b> (or Access Analyzer) with the role, action s3:GetObject and the object ARN.','Bucket, Permissions: read the bucket policy for Deny statements and conditions (SourceVpce, SourceIp, SecureTransport, MFA).','CloudTrail, Event history: find the failed call and its <code>errorMessage</code>.','If the object is SSE-KMS: open the KMS key policy and check the role.'],
  cli:R`aws sts get-caller-identity                                   # am I the role I think I am?
aws s3api get-bucket-policy --bucket B --query Policy --output text | jq .
aws s3api get-public-access-block --bucket B
aws s3api get-bucket-ownership-controls --bucket B
aws s3api head-object --bucket B --key K                          # 403 vs 404; shows SSE and KMS key id
aws iam simulate-principal-policy --policy-source-arn arn:aws:iam::111122223333:role/job \
  --action-names s3:GetObject --resource-arns arn:aws:s3:::B/K
aws kms get-key-policy --key-id <KEY_ID> --policy-name default`,
  py:R`import boto3
from botocore.exceptions import ClientError
s3 = boto3.client("s3")
try:
    s3.head_object(Bucket="B", Key="K")
except ClientError as e:
    err = e.response["Error"]
    print(err["Code"], e.response["ResponseMetadata"]["HTTPStatusCode"], err.get("Message"))
    # 403 + AccessDenied: permission or policy.  404 + NoSuchKey: key is absent AND you can list.`},
 verify:'Re-run the failing call from the same principal after each change. Change one thing at a time.',
 pit:['A missing key returns 403 instead of 404 when the caller lacks s3:ListBucket. A 403 can mean "does not exist".','The principal in CloudTrail may be an assumed role session, not the IAM user you expected.','Role chaining, an unexpected AWS_PROFILE and a stale environment variable are the commonest "wrong identity" causes.','SCPs and permission boundaries cap everything and are invisible from the bucket page.'],
 quiz:[
  {q:'HeadObject on a key that does not exist returns 403 for one role and 404 for another. Why?',o:['Different Regions','The 404 role has s3:ListBucket; without it S3 hides whether the key exists','One role is root','Caching'],a:1,w:'To avoid leaking key existence, S3 returns 403 when the caller cannot list the bucket.'},
  {q:'IAM allows s3:GetObject, the bucket policy has no deny, the object is SSE-KMS, and the call fails. First thing to check?',o:['Route 53','kms:Decrypt on the key policy and the role','Versioning','Lifecycle'],a:1,w:'KMS permission is evaluated separately and is a very common hidden denier.'},
  {q:'Which is the FIRST check in a fixed troubleshooting order?',o:['Edit the bucket policy','Confirm which identity is actually calling (sts get-caller-identity)','Disable Block Public Access','Add AdministratorAccess'],a:1,w:'Many 403s are the wrong identity. Prove who the caller is before changing any policy.'}]},

/* ------------------------------------------------------------------ */
{id:'bulk',cat:'Ingestion',lvl:'i',title:'Move 5 TB from on-premises to S3',
 ticket:'A file server holds 5 TB of project data. Get it into S3 reliably over a 500 Mbps link, then keep it in sync until cutover.',
 goal:'Choose the tool (CLI sync, DataSync, Snowball), tune the CLI, and verify integrity.',
 flow:{label:'Choosing a transfer tool',w:170,gx:36,cols:[
  [{id:'q',t:'How much, how fast?',s:'size · link · deadline',k:'client',r:1}],
  [{id:'c',t:'aws s3 sync',s:'up to a few TB · scriptable',k:'warm',r:0},{id:'d',t:'AWS DataSync',s:'scheduled · verified · many files',k:'compute',r:1},{id:'sn',t:'Snowball',s:'tens of TB · weak link',k:'ind',r:2}],
  [{id:'s3',t:'S3 bucket',s:'',k:'s3',r:1}]],
  edges:[['q','c'],['q','d'],['q','sn'],['c','s3'],['d','s3'],['sn','s3']]},
 impl:{
  console:['Console upload is fine for a handful of files, not for terabytes (browser limits, no resume).','For bulk: use the CLI or DataSync.','DataSync console: Create task, Source location (NFS/SMB agent), Destination S3, schedule, verify mode "only the data transferred".'],
  cli:R`# tune once
aws configure set default.s3.max_concurrent_requests 20
aws configure set default.s3.multipart_threshold 64MB
aws configure set default.s3.multipart_chunksize 64MB

aws s3 sync /data/projects s3://acme-sentinel-prod/projects/ --dryrun          # preview
aws s3 sync /data/projects s3://acme-sentinel-prod/projects/ \
  --storage-class STANDARD_IA --exclude "*.tmp" --exclude "~$*"

# repeat until cutover: sync only transfers differences
# --delete removes remote files missing locally. Use it deliberately.`,
  py:R`import boto3
from boto3.s3.transfer import TransferConfig
cfg = TransferConfig(multipart_threshold=64*1024**2, multipart_chunksize=64*1024**2, max_concurrency=16)
boto3.client("s3").upload_file("/data/big.iso", "acme-sentinel-prod", "projects/big.iso", Config=cfg,
                               ExtraArgs={"ChecksumAlgorithm": "SHA256"})`},
 verify:R`aws s3 ls s3://acme-sentinel-prod/projects/ --recursive --summarize --human-readable | tail -3
# compare object count and total size with the source`,
 pit:['5 TB at 500 Mbps is about 22 hours at full line rate. Real throughput is lower: plan days, and run during quiet hours.','sync compares size and modified time. A changed file with the same size and time is skipped.','--delete is destructive. Test with --dryrun first.','Millions of tiny files are slow because each is a request. Archive small files first, or use DataSync.'],
 quiz:[
  {q:'You need a scheduled, verified, repeatable copy of millions of small files from an NFS server. Best fit?',o:['Console drag and drop','AWS DataSync','Presigned URLs','Snowball'],a:1,w:'DataSync handles many small files, verification, bandwidth limits and scheduling.'},
  {q:'What does aws s3 sync do by default when a file exists remotely but not locally?',o:['Deletes it remotely','Leaves it (only --delete removes it)','Downloads it','Fails'],a:1,w:'sync is not a mirror unless you pass --delete.'}]},

/* ------------------------------------------------------------------ */
{id:'presign',cat:'Ingestion',lvl:'i',title:'Let browsers upload straight to S3',
 ticket:'Users upload 200 MB videos through your API and the servers keep running out of memory and bandwidth.',
 goal:'Move the bytes off your servers with presigned PUT or POST, with a CORS rule and size limits.',
 flow:{label:'Direct upload',w:176,gx:96,cols:[
  [{id:'b',t:'Browser',s:'no AWS keys',k:'client',r:.6}],
  [{id:'a',t:'Your API',s:'authz · signs URL',k:'compute',r:0}],
  [{id:'s',t:'S3',s:'CORS allows PUT',k:'s3',r:1.2}],
  [{id:'e',t:'Event → worker',s:'verify · scan',k:'data',r:1.2}]],
  edges:[['b','a','1 request URL'],['a','b','2 signed URL','d'],['b','s','3 PUT bytes'],['s','e','4 event']]},
 impl:{
  console:['Bucket, Permissions, <b>Cross-origin resource sharing (CORS)</b>, Edit: allow your site origin for PUT/POST.','For a one-off share: Objects, select file, <b>Object actions, Share with a presigned URL</b>.','Everything else is done in code (see CLI and Boto3 tabs).'],
  cli:R`cat > cors.json <<'EOF'
{"CORSRules":[{"AllowedOrigins":["https://app.example.com"],"AllowedMethods":["PUT","POST"],
 "AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3000}]}
EOF
aws s3api put-bucket-cors --bucket acme-sentinel-prod --cors-configuration file://cors.json

aws s3 presign s3://acme-sentinel-prod/reports/q3.csv --expires-in 600   # download link (GET)`,
  py:R`import boto3
s3 = boto3.client("s3", region_name="ap-south-1")

# simple: presigned PUT
put_url = s3.generate_presigned_url("put_object",
    Params={"Bucket": "acme-sentinel-prod", "Key": "uploads/u123/video.mp4", "ContentType": "video/mp4"},
    ExpiresIn=300)

# better: presigned POST can enforce a size range
post = s3.generate_presigned_post("acme-sentinel-prod", "uploads/u123/video.mp4",
    Fields={"Content-Type": "video/mp4"},
    Conditions=[["content-length-range", 1, 500_000_000], {"Content-Type": "video/mp4"}],
    ExpiresIn=300)`},
 verify:'curl -X PUT -H "Content-Type: video/mp4" --upload-file video.mp4 "<PRESIGNED_URL>"   # 200 OK',
 pit:['Whoever holds the URL has the access until it expires. Keep it short and bind Key and ContentType.','A presigned PUT cannot limit file size. Use presigned POST with content-length-range, or validate afterwards.','The URL is signed by a credential. If that role session expires first, the URL dies early.','Browser errors that mention CORS usually mean a missing AllowedMethods or ExposeHeaders, not an S3 outage.','Never log full presigned URLs: they contain the signature.'],
 quiz:[
  {q:'How do you cap the upload size of a browser upload?',o:['ExpiresIn','Presigned POST with content-length-range','A lifecycle rule','CORS MaxAgeSeconds'],a:1,w:'Only presigned POST policies can enforce a size range at upload time.'},
  {q:'The browser says "blocked by CORS policy" on the PUT. Where is the fix?',o:['The API server','The S3 bucket CORS configuration','IAM policy','KMS'],a:1,w:'The browser talks to S3 directly, so S3 must send the CORS headers.'}]},

/* ------------------------------------------------------------------ */
{id:'lock',cat:'Data protection',lvl:'a',title:'Make records undeletable for seven years',
 ticket:'Compliance: financial records must be immutable for 7 years. Even admins must not be able to remove them.',
 goal:'Enable Object Lock, choose the mode, and understand why this cannot be undone.',
 flow:{label:'Retention modes',w:170,gx:36,cols:[
  [{id:'o',t:'Object Lock bucket',s:'enabled at creation or later',k:'s3',r:1}],
  [{id:'g',t:'Governance',s:'bypass with permission',k:'warm',r:0},{id:'c',t:'Compliance',s:'nobody, even root',k:'hot',r:1},{id:'l',t:'Legal hold',s:'no expiry · toggle',k:'ind',r:2}],
  [{id:'r',t:'Version cannot be deleted',s:'until retention ends',k:'ice',r:1}]],
  edges:[['o','g'],['o','c'],['o','l'],['g','r'],['c','r'],['l','r']]},
 impl:{
  console:['Create bucket, Advanced settings: <b>Object Lock: Enable</b> (this also requires versioning).','Bucket, Properties, Object Lock, <b>Edit</b>: default retention, mode, period.','Start with <b>Governance</b>. Move to <b>Compliance</b> only when you are sure of the period.','Legal hold: select object, Properties, Object Lock legal hold, Edit.'],
  cli:R`aws s3api create-bucket --bucket acme-records-001 --region ap-south-1 \
  --create-bucket-configuration LocationConstraint=ap-south-1 --object-lock-enabled-for-bucket

aws s3api put-object-lock-configuration --bucket acme-records-001 --object-lock-configuration \
  '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"GOVERNANCE","Days":2555}}}'

aws s3api put-object-legal-hold --bucket acme-records-001 --key invoices/2026/001.pdf --legal-hold Status=ON`,
  cfn:R`  RecordsBucket:
    Type: AWS::S3::Bucket
    DeletionPolicy: Retain
    Properties:
      ObjectLockEnabled: true
      VersioningConfiguration: {Status: Enabled}
      ObjectLockConfiguration:
        ObjectLockEnabled: Enabled
        Rule:
          DefaultRetention: {Mode: GOVERNANCE, Days: 2555}`,
  tf:R`resource "aws_s3_bucket" "records" {
  bucket              = "acme-records-001"
  object_lock_enabled = true
}

resource "aws_s3_bucket_object_lock_configuration" "records" {
  bucket = aws_s3_bucket.records.id
  rule {
    default_retention {
      mode = "GOVERNANCE"
      days = 2555
    }
  }
}`},
 verify:R`aws s3api put-object --bucket acme-records-001 --key t.txt --body t.txt
aws s3api delete-object --bucket acme-records-001 --key t.txt --version-id <ID>   # AccessDenied while locked`,
 pit:['Compliance mode cannot be shortened or removed by anyone, including root. Test in Governance first, and think about the cost of 7 years of storage.','Retention applies to a version, not a key. A plain delete still adds a delete marker.','Governance bypass needs the s3:BypassGovernanceRetention permission and the bypass header on the request.','Legal hold is independent of retention and has no expiry. Remove it explicitly.','Closing the AWS account does not release locked data: the bill continues.'],
 quiz:[
  {q:'Which mode can the root user NOT override?',o:['Governance','Compliance','Legal hold','None'],a:1,w:'Compliance retention cannot be shortened or removed by anyone until it expires.'},
  {q:'An object is locked in Governance mode. What does an authorized admin need to delete it early?',o:['Nothing','s3:BypassGovernanceRetention and the bypass header','To disable versioning','To empty the bucket'],a:1,w:'Governance protects against accidents and normal users but allows explicitly permitted bypass.'},
  {q:'You overwrite a locked object. Result?',o:['Error','A new version is created; the locked version is untouched','The lock moves','The old version is deleted'],a:1,w:'Locks protect specific versions; overwriting just creates another version.'}]},

/* ------------------------------------------------------------------ */
{id:'site',cat:'Setup',lvl:'a',title:'Host a static site privately behind CloudFront',
 ticket:'Publish a single-page app on your domain over HTTPS, fast worldwide, without making the bucket public.',
 goal:'Private bucket + CloudFront Origin Access Control + cache strategy + invalidation.',
 flow:{label:'Static site',w:160,gx:40,cols:[
  [{id:'u',t:'Visitors',s:'HTTPS · custom domain',k:'client',r:.5}],
  [{id:'cf',t:'CloudFront',s:'cache · TLS cert (ACM)',k:'compute',r:.5}],
  [{id:'oac',t:'Origin Access Control',s:'SigV4 to S3',k:'sec',r:.5}],
  [{id:'b',t:'Private bucket',s:'policy trusts distribution',k:'s3',r:.5}]],
  edges:[['u','cf'],['cf','oac'],['oac','b']]},
 impl:{
  console:['Create a normal private bucket (Block Public Access on). Do NOT turn on "static website hosting".','CloudFront, Create distribution, origin: the S3 bucket, <b>Origin access: Origin access control settings</b>, create new OAC.','Default root object <code>index.html</code>. Viewer protocol: redirect HTTP to HTTPS.','CloudFront shows a policy to copy: paste it into the bucket policy.','For SPAs add custom error responses: 403 and 404 to /index.html with status 200.'],
  cli:R`# deploy: hashed assets cached for a year, index.html never cached
aws s3 sync ./dist s3://acme-site --delete --exclude index.html \
  --cache-control "public,max-age=31536000,immutable"
aws s3 cp ./dist/index.html s3://acme-site/index.html --cache-control "no-cache"

# only needed for files that keep the same name
aws cloudfront create-invalidation --distribution-id E123ABC456 --paths "/index.html"`,
  cfn:R`Resources:
  Site: {Type: AWS::S3::Bucket}
  OAC:
    Type: AWS::CloudFront::OriginAccessControl
    Properties:
      OriginAccessControlConfig:
        Name: site-oac
        OriginAccessControlOriginType: s3
        SigningBehavior: always
        SigningProtocol: sigv4
  Dist:
    Type: AWS::CloudFront::Distribution
    Properties:
      DistributionConfig:
        Enabled: true
        DefaultRootObject: index.html
        Origins:
          - Id: s3
            DomainName: !GetAtt Site.RegionalDomainName
            OriginAccessControlId: !GetAtt OAC.Id
            S3OriginConfig: {OriginAccessIdentity: ""}
        DefaultCacheBehavior:
          TargetOriginId: s3
          ViewerProtocolPolicy: redirect-to-https
          CachePolicyId: 658327ea-f89d-4fab-a63d-7e88639e58f6   # Managed-CachingOptimized
  SitePolicy:
    Type: AWS::S3::BucketPolicy
    Properties:
      Bucket: !Ref Site
      PolicyDocument:
        Statement:
          - Effect: Allow
            Principal: {Service: cloudfront.amazonaws.com}
            Action: s3:GetObject
            Resource: !Sub "§{Site.Arn}/*"
            Condition:
              StringEquals:
                "AWS:SourceArn": !Sub "arn:aws:cloudfront::§{AWS::AccountId}:distribution/§{Dist}"`,
  tf:R`resource "aws_cloudfront_origin_access_control" "oac" {
  name                              = "site-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "cdn" {
  enabled             = true
  default_root_object = "index.html"
  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = "s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.oac.id
  }
  default_cache_behavior {
    target_origin_id       = "s3"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    cache_policy_id        = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  }
  restrictions { geo_restriction { restriction_type = "none" } }
  viewer_certificate { cloudfront_default_certificate = true }
}`},
 verify:R`curl -sI https://<distribution>.cloudfront.net/ | head -5
curl -sI https://acme-site.s3.ap-south-1.amazonaws.com/index.html   # 403: bucket is not public`,
 pit:['"Static website hosting" is a different, older feature that needs a public bucket and only speaks HTTP. With OAC you do not enable it.','Invalidations beyond the free monthly allowance cost money. Prefer content-hashed filenames and a short cache for index.html.','For a custom domain the certificate must be in us-east-1 (ACM) to attach to CloudFront.','Missing keys come back as 403 (not 404) unless the policy also allows s3:ListBucket for the distribution.'],
 quiz:[
  {q:'You want the bucket private but visible through a website. Which combination?',o:['Static website hosting + public bucket','CloudFront with Origin Access Control and a bucket policy trusting the distribution','Presigned URLs for every visitor','An ACL with public-read'],a:1,w:'OAC lets CloudFront sign requests to a private bucket; the bucket policy limits access to that distribution.'},
  {q:'index.html changed but visitors still see the old one. Best long-term fix?',o:['Invalidate everything on every deploy','Serve index.html with no-cache and hash asset filenames','Disable CloudFront','Lower the TTL of the whole site to 1 second'],a:1,w:'Cache assets forever by content hash and revalidate only the entry file.'}]},

/* ------------------------------------------------------------------ */
{id:'bill',cat:'Cost',lvl:'i',title:'Find the surprise S3 bill',
 ticket:'The S3 line item doubled. Nobody remembers changing anything.',
 goal:'Find where the money goes using a fixed order: storage by class, versions, multipart leftovers, requests, transfer.',
 flow:{label:'Cost investigation',w:160,gx:34,cols:[
  [{id:'b',t:'Cost Explorer',s:'group by usage type',k:'client',r:1.5}],
  [{id:'a',t:'Storage grew',s:'which bucket · class',k:'mute',r:0},{id:'b2',t:'Requests spiked',s:'PUT · LIST · GET',k:'mute',r:1},{id:'c',t:'Transfer / NAT',s:'out · cross-Region',k:'mute',r:2},{id:'d',t:'Hidden storage',s:'versions · MPU parts',k:'mute',r:3}],
  [{id:'f',t:'Storage Lens · metrics',s:'prefix level detail',k:'compute',r:.5},{id:'g',t:'Fix: lifecycle · compaction',s:'',k:'sec',r:2.5}]],
  edges:[['b','a'],['b','b2'],['b','c'],['b','d'],['a','f'],['b2','f'],['c','g'],['d','g']]},
 imgs:[['auto-delete.jpg','Auto-deletion with lifecycle rules: the cheapest way to cut the bill is to stop storing the data.']],
 impl:{
  console:['Billing, <b>Cost Explorer</b>: filter Service = S3, group by <b>Usage type</b> (TimedStorage-*, Requests-Tier1, DataTransfer-*).','S3, <b>Storage Lens</b> dashboard (default free metrics): top buckets and prefixes, noncurrent version share, incomplete multipart bytes.','Bucket, <b>Metrics</b>: size by storage class over time.','Create the lifecycle rules from the lifecycle scenario for each growing prefix.'],
  cli:R`# incomplete multipart uploads (billed, invisible in normal listings)
aws s3api list-multipart-uploads --bucket acme-sentinel-prod --query 'Uploads[].[Key,Initiated]' --output table

# noncurrent versions
aws s3api list-object-versions --bucket acme-sentinel-prod --query 'length(Versions[?IsLatest==false])'

# daily bucket size by class (CloudWatch)
aws cloudwatch get-metric-statistics --namespace AWS/S3 --metric-name BucketSizeBytes \
  --dimensions Name=BucketName,Value=acme-sentinel-prod Name=StorageType,Value=StandardStorage \
  --start-time 2026-12-01T00:00:00Z --end-time 2026-12-18T00:00:00Z --period 86400 --statistics Average`},
 verify:'A week after adding lifecycle rules, TimedStorage usage for the prefix should fall. Set a Budget alert on the S3 service.',
 pit:['Versioned buckets that overwrite often keep every old copy. Expire noncurrent versions.','Small-object workloads pay mostly for requests, not storage. Compact files.','S3 to the internet and cross-Region transfer are charged per GB. Put CloudFront in front of public reads.','NAT gateway data processing for S3 traffic is avoidable with a gateway endpoint.','Moving small or short-lived objects to IA or Glacier can cost more, not less.'],
 quiz:[
  {q:'Storage is flat but the bill rose. Request charges are up 10x. Likely cause?',o:['Versioning','Many tiny objects or a LIST-heavy job','Replication','Glacier restores'],a:1,w:'Millions of small PUT/GET/LIST calls make request charges dominate.'},
  {q:'Which hidden item appears in billing but not in a normal object listing?',o:['Delete markers (not billed)','Incomplete multipart upload parts','Tags','Bucket policy'],a:1,w:'Parts of abandoned multipart uploads are billed until aborted.'}]},

/* ------------------------------------------------------------------ */
{id:'bigfile',cat:'Ingestion',lvl:'a',title:'A 40 GB upload keeps failing or crawling',
 ticket:'A single 40 GB backup file fails at 70% over a flaky link, and restarts from zero.',
 goal:'Use multipart correctly, resume failed parts, and accelerate long-distance uploads.',
 flow:{label:'Multipart with resume',w:160,gx:56,cols:[
  [{id:'f',t:'40 GB file',s:'split into parts',k:'client',r:1}],
  [{id:'i',t:'Initiate',s:'UploadId',k:'sec',r:1}],
  [{id:'p1',t:'Part 1..N parallel',s:'retry only failed',k:'s3',r:0},{id:'ab',t:'Abort (cleanup)',s:'or lifecycle rule',k:'hot',r:2}],
  [{id:'c',t:'Complete',s:'one object',k:'data',r:1}]],
  edges:[['f','i'],['i','p1'],['p1','c'],['i','ab','stale','d']]},
 imgs:[],
 impl:{
  console:['The console can upload large files but runs in the browser: no reliable resume, and a closed tab ends the upload.','Prefer the CLI or SDK. To clean up: Management tab, lifecycle rule, <b>Delete incomplete multipart uploads</b>.','To use Transfer Acceleration: bucket Properties, Transfer acceleration, Enable.'],
  cli:R`# automatic multipart with sensible sizes
aws configure set default.s3.multipart_chunksize 256MB
aws configure set default.s3.max_concurrent_requests 16
aws s3 cp backup.tar s3://acme-sentinel-prod/backups/backup.tar

# long-distance: Transfer Acceleration (bucket name must not contain dots)
aws s3api put-bucket-accelerate-configuration --bucket acme-sentinel-prod --accelerate-configuration Status=Enabled
aws configure set default.s3.use_accelerate_endpoint true

# inspect and clean stuck uploads
aws s3api list-multipart-uploads --bucket acme-sentinel-prod
aws s3api list-parts --bucket acme-sentinel-prod --key backups/backup.tar --upload-id <ID>
aws s3api abort-multipart-upload --bucket acme-sentinel-prod --key backups/backup.tar --upload-id <ID>`,
  py:R`import boto3
from boto3.s3.transfer import TransferConfig
from botocore.config import Config

s3 = boto3.client("s3", config=Config(s3={"use_accelerate_endpoint": True}, retries={"max_attempts": 10, "mode": "adaptive"}))
cfg = TransferConfig(multipart_chunksize=256*1024**2, max_concurrency=16, use_threads=True)
s3.upload_file("backup.tar", "acme-sentinel-prod", "backups/backup.tar", Config=cfg)
# a failed part is retried; the upload does not restart from byte 0`},
 verify:'aws s3api head-object --bucket acme-sentinel-prod --key backups/backup.tar --query ContentLength',
 pit:['Parts are 5 MiB to 5 GiB, at most 10,000 parts. For a 5 TiB object the part size must be at least ~525 MiB.','A failed upload leaves billed parts. Add an abort rule.','Acceleration only helps long distances to the bucket Region. Test with the speed comparison tool before paying for it.','Use checksums (CRC32C or SHA-256) for large transfers so corruption is detected.'],
 quiz:[
  {q:'Why not just use a 5 MiB part size for a 40 GB file?',o:['It is not allowed','It would need 8,192 parts and hit overhead; use bigger parts and stay under 10,000 parts','Parts cannot be parallel','It disables versioning'],a:1,w:'40 GB / 5 MiB is about 8,200 parts: legal but slow and request heavy. Larger parts are better; the hard cap is 10,000 parts.'},
  {q:'What is the maximum size of a single S3 object?',o:['5 GiB','5 TiB','48.8 TiB','Unlimited'],a:1,w:'5 TiB. A single PUT is limited to 5 GiB, so larger objects need multipart.'}]},

/* ------------------------------------------------------------------ */
{id:'adopt',cat:'IaC',lvl:'a',title:'Bring a console-built bucket under IaC',
 ticket:'A production bucket was created by hand two years ago. Management wants it in code without downtime or data loss.',
 goal:'Import the existing bucket into Terraform and CloudFormation, then use drift detection to keep it honest.',
 flow:{label:'Adopt an existing bucket',w:160,gx:34,cols:[
  [{id:'e',t:'Existing bucket',s:'built in the console',k:'s3',r:1}],
  [{id:'tf',t:'Terraform import',s:'resource + state',k:'compute',r:0},{id:'cf',t:'CFN resource import',s:'change set type IMPORT',k:'compute',r:2}],
  [{id:'pl',t:'Plan / change set',s:'must show no changes',k:'warm',r:1}],
  [{id:'dr',t:'Drift detection',s:'schedule it',k:'ice',r:1}]],
  edges:[['e','tf'],['e','cf'],['tf','pl'],['cf','pl'],['pl','dr']]},
 impl:{
  console:['Inventory first: for each tab (Properties, Permissions, Management) note the current settings. Screenshots are fine.','CloudFormation console: Stacks, <b>Create stack, With existing resources (import resources)</b>.','Upload a template that includes the bucket with <code>DeletionPolicy: Retain</code> and enter the bucket name as identifier.','Review the change set, execute, then run <b>Detect drift</b>.'],
  cli:R`# Terraform 1.5+: declare it, then import
cat > import.tf <<'EOF'
import {
  to = aws_s3_bucket.data
  id = "acme-sentinel-prod"
}
EOF
terraform plan -generate-config-out=generated.tf     # writes the HCL for you to review
terraform apply
# sub-resources import separately, e.g. versioning:
terraform import aws_s3_bucket_versioning.data acme-sentinel-prod

# CloudFormation: import into a stack
aws cloudformation create-change-set --stack-name s3-prod --change-set-name import-bucket \
  --change-set-type IMPORT --template-body file://template.yaml \
  --resources-to-import '[{"ResourceType":"AWS::S3::Bucket","LogicalResourceId":"DataBucket","ResourceIdentifier":{"BucketName":"acme-sentinel-prod"}}]'
aws cloudformation execute-change-set --stack-name s3-prod --change-set-name import-bucket

# keep it honest
aws cloudformation detect-stack-drift --stack-name s3-prod`,
  tf:R`terraform {
  backend "s3" {
    bucket       = "acme-tfstate"          # versioned, encrypted, private
    key          = "prod/s3.tfstate"
    region       = "ap-south-1"
    use_lockfile = true                    # state locking (newer Terraform); older versions use a DynamoDB table
  }
}

resource "aws_s3_bucket" "data" {
  bucket = "acme-sentinel-prod"
  lifecycle { prevent_destroy = true }
}`},
 verify:'terraform plan shows "No changes" and the CloudFormation stack reports IN_SYNC after drift detection.',
 pit:['Import adopts the bucket but the new template must describe it exactly. A plan that wants to change settings means your code differs from reality: fix the code first.','CloudFormation imports require DeletionPolicy on every imported resource.','Terraform state holds identifiers and sometimes secrets. Keep it in a private, versioned, encrypted bucket with locking.','Do not manage the same bucket with both tools. Pick one owner.'],
 quiz:[
  {q:'You import a bucket and terraform plan wants to disable versioning. What does that mean?',o:['Terraform is broken','Your code does not yet match the real bucket; add versioning to the code','The state is encrypted','Import failed'],a:1,w:'A plan after import must be empty. Align the code with reality before applying anything.'},
  {q:'What is required on a resource for a CloudFormation import?',o:['A Lambda','DeletionPolicy set on the imported resource','A VPC','A second stack'],a:1,w:'Imported resources must have a DeletionPolicy in the template.'}]}
];
