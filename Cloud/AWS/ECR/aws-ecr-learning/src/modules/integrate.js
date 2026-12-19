/* Modules 11 to 18 */
M({
  id: "lambda", level: "Intermediate", title: "Lambda integration",
  lead: "Lambda can run a function packaged as a container image. It is a different path from ECS and EKS.",
  body: `
${FLOW("Developer", "docker build", "ECR repository", "CreateFunction or UpdateFunctionCode", "Execution environment", "Handler")}
<h2>ZIP or container image?</h2>
${T(["", "ZIP archive", "Container image"], [
  ["Size limit (uncompressed)", "250 MB including layers", "10 GB"],
  ["Tooling", "No Docker needed", "Docker and ECR"],
  ["Base OS", "AWS managed runtime", "AWS base, OS-only or your own"],
  ["Runtime patching", "AWS applies it", "You rebuild and redeploy"],
  ["Prefer when", "Small code, standard runtime, fastest iteration", "Large or native dependencies, models, one container toolchain"],
])}
<p>A function's package type cannot be changed later; create a new function.</p>
<h2>Image requirements</h2>
<ul>
<li>Implements the Lambda runtime API (AWS base images include it; other bases need a runtime interface client). A plain web server such as the FastAPI demo does not.</li>
<li>Linux, a single architecture: multi-architecture images are not supported.</li>
<li>Works on a read-only filesystem; write only to <code>/tmp</code>.</li>
<li>Repository in the <b>same Region</b> as the function.</li>
<li>Docker schema 2 or OCI manifest. Build with <code>--provenance=false</code> so Buildx does not wrap it in an index.</li>
</ul>
<h2>Permissions</h2>
<p>The repository policy must let the Lambda service pull with <code>ecr:BatchGetImage</code> and <code>ecr:GetDownloadUrlForLayer</code>. Lambda adds it for you when your identity may set repository policies.</p>
<h2>Deploy and update (changes AWS)</h2>
${C("bash", `
docker buildx build --platform linux/amd64 --provenance=false -t $REGISTRY/lambda-demo:v1 --push examples/lambda-container
aws lambda create-function --function-name ecr-demo --package-type Image --code ImageUri=$REGISTRY/lambda-demo:v1 --role $ROLE_ARN --architectures x86_64
aws lambda update-function-code --function-name ecr-demo --image-uri $REGISTRY/lambda-demo:v2 --publish
aws lambda get-function --function-name ecr-demo`)}
${T(["Parameter", "Meaning"], [
  ["<code>--package-type Image</code>", "Declares a container image function"],
  ["<code>--code ImageUri=</code>", "Tag or digest URI in ECR"],
  ["<code>--role</code>", "Execution role the code runs as (not used to pull)"],
  ["<code>--publish</code>", "Creates an immutable function version to point an alias at"],
])}
<p>Lambda resolves a tag to a digest when you deploy. Pushing to the same tag does nothing until you update the function. <code>get-function</code> shows the resolved digest.</p>`,
  diagrams: ["lambda_integration"],
  facts: {
    what: "Container image as a Lambda deployment package.",
    why: "Large dependencies and one build pipeline for functions and services.",
    how: "Build for one architecture, push, create or update the function, publish a version, move an alias.",
    when: "Dependencies exceed ZIP limits, or you already build containers. Otherwise ZIP is simpler.",
    where: "Function and repository in one Region; the repository may be in another account.",
    trade: "Flexibility against owning base image patching and larger artifacts.",
    prod: "Versions plus a weighted alias shift traffic gradually; rollback repoints the alias.",
  },
  iq: [
    ["How does Lambda retrieve container images?", "At create or update the service pulls from ECR using the repository policy, resolves the digest and keeps an optimised copy. It does not pull per invocation."],
    ["ZIP or image?", "ZIP for small functions on managed runtimes; image for large or custom dependencies."],
    ["Why did a new push not change behaviour?", "The function still points at the old digest until update-function-code."],
  ],
});

M({
  id: "ecs", level: "Intermediate", title: "ECS integration",
  lead: "A task definition names the image; a service keeps tasks of it running on Fargate or EC2.",
  body: `
${FLOW("Developer", "ECR", "Task definition", "ECS service", "Fargate or EC2", "Running container")}
<h2>Two roles, often confused</h2>
<div class="cols">
<div class="panel"><h3>Task execution role</h3><p>Used by ECS to pull from ECR and write logs, before your code starts.</p></div>
<div class="panel"><h3>Task role</h3><p>Used by your code at run time, for S3, Bedrock and so on.</p></div>
</div>
<h2>Task definition</h2>
${C("json", `
{
  "family": "ai-inference-api",
  "requiresCompatibilities": ["FARGATE"],
  "networkMode": "awsvpc",
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::123456789012:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    { "name": "api",
      "image": "123456789012.dkr.ecr.ap-south-1.amazonaws.com/ai-inference-api@sha256:<digest>",
      "portMappings": [{ "containerPort": 8000 }] }
  ]
}`)}
<h2>Release</h2>
${FLOW("Push image", "Register new revision", "update-service", "New tasks pull and pass health checks", "Old tasks stop")}
${C("bash", `
aws ecs register-task-definition --cli-input-json file://examples/ecs/taskdef.json
aws ecs update-service --cluster demo --service api --task-definition ai-inference-api
aws ecs wait services-stable --cluster demo --services api`)}
<p>Turn on the deployment circuit breaker so a release that cannot start rolls back.</p>`,
  diagrams: ["ecs_integration"],
  facts: {
    what: "ECS pulls the image in the task definition and runs it as tasks.",
    why: "AWS-native orchestration with less to operate than Kubernetes.",
    how: "New image → new task definition revision → service deployment.",
    when: "Long-running services and batch jobs on AWS where you do not need the Kubernetes API.",
    where: "Fargate (no hosts) or your EC2 capacity.",
    trade: "Simplicity against Kubernetes portability and ecosystem.",
    prod: "The inference API runs on Fargate behind a load balancer and API Gateway, with CloudWatch logs and alarms.",
  },
  iq: [
    ["How does ECS authenticate to ECR?", "With the task execution role (on EC2 capacity, the container instance role can also serve). No docker login needed."],
    ["How do you roll back?", "Update the service to the previous task definition revision."],
    ["CannotPullContainerError causes?", "Permissions, network route, wrong URI or tag, or architecture mismatch at start."],
  ],
});

M({
  id: "eks", level: "Advanced", title: "EKS integration",
  lead: "In Kubernetes the node pulls the image. Know which identity does what.",
  body: `
${FLOW("Developer", "ECR", "Deployment", "Pods", "Nodes", "Running containers")}
<h2>What happens when a pod needs an image</h2>
${FLOW("Scheduler picks a node", "Kubelet checks cache and pull policy", "Credential provider gets a token with the node role", "containerd pulls layers", "Container starts")}
<h2>Identities</h2>
${T(["Identity", "Used for"], [
  ["Node IAM role", "Image pulls on EC2 nodes (policy <code>AmazonEC2ContainerRegistryPullOnly</code>)"],
  ["Fargate pod execution role", "Image pulls for Fargate pods"],
  ["EKS Pod Identity or IRSA", "AWS permissions of your <b>application</b>; not the normal image pull"],
])}
<p>No <code>imagePullSecrets</code> are needed for ECR in an account the node role can access. Cross-account needs a repository policy too.</p>
<h2>imagePullPolicy</h2>
${T(["Value", "Behaviour"], [
  ["IfNotPresent", "Use the cached image if the node has it (default for tags other than latest)"],
  ["Always", "Ask the registry to resolve the reference on every start; unchanged layers are not downloaded (default for latest)"],
  ["Never", "Use only what is on the node"],
])}
${C("yaml", `
containers:
  - name: api
    image: 123456789012.dkr.ecr.ap-south-1.amazonaws.com/ai-inference-api@sha256:<digest>
    imagePullPolicy: IfNotPresent`)}
${C("bash", `
kubectl apply -f examples/eks/deployment.yaml
kubectl rollout status deployment/ai-inference-api
kubectl describe pod -l app=ai-inference-api   # events show pull errors`)}`,
  diagrams: ["eks_integration"],
  facts: {
    what: "Kubernetes workloads whose images come from ECR.",
    why: "Portability and the Kubernetes ecosystem, with ECR as the trusted source.",
    how: "Manifest references the image; kubelet pulls with node or pod execution role credentials.",
    when: "Teams standardised on Kubernetes or needing its scheduling and tooling.",
    where: "Managed node groups, self-managed nodes or Fargate profiles.",
    trade: "Power and portability against cluster operation and upgrades.",
    prod: "Admission policy allows only your ECR registry and signed, digest-pinned images.",
  },
  iq: [
    ["How do ECS and EKS authenticate to ECR?", "ECS: task execution role. EKS: node role or Fargate pod execution role, via the kubelet credential provider."],
    ["What does ImagePullBackOff mean?", "The pull failed and Kubernetes is waiting longer between retries. Read the pod events."],
    ["Does IRSA let a pod pull its image?", "No. The pull happens before the pod runs, using the node's identity."],
  ],
});

M({
  id: "cicd", level: "Advanced", title: "CI/CD",
  lead: "Build once, test it, scan it, push an immutable version, and move that same digest through environments.",
  body: `
${FLOW("GitHub or Bitbucket", "CI", "Test", "Docker build", "Security scan", "ECR push", "Deploy", "Health check")}
<h2>Gates that make it production grade</h2>
${T(["Gate", "Fails the release when"], [
  ["Tests", "Unit or container smoke tests fail"], ["Scan", "Findings above your threshold"],
  ["Immutable push", "The version already exists"], ["Deploy by digest", "The digest is missing"],
  ["Health check", "New tasks do not become healthy: roll back"],
])}
<h2>GitHub Actions with OIDC</h2>
<p>The workflow assumes an IAM role with a short-lived token, so no access keys are stored. Full file: <code>examples/cicd/ecr-release.yml</code>. It gates on ECR's own scan, after push and before deploy. A pre-push scanner is another option: pin any third-party action to a commit SHA.</p>
${C("yaml", `
permissions:
  id-token: write
  contents: read
steps:
  - uses: aws-actions/configure-aws-credentials@v4
    with:
      role-to-assume: \${{ secrets.ECR_PUSH_ROLE_ARN }}
      aws-region: ap-south-1
  - uses: aws-actions/amazon-ecr-login@v2`)}
<h2>AI/ML service, end to end</h2>
${FLOW("Research", "Development", "Containerise", "ECR", "ECS Fargate", "FastAPI inference", "API Gateway", "Frontend")}
<p>CloudWatch collects logs and metrics from every stage that runs in AWS. Keep large model weights outside the image (S3 or EFS) when they change on a different schedule from the code.</p>`,
  diagrams: ["cicd", "production", "x:production_architecture"],
  facts: {
    what: "The automated path from commit to running container.",
    why: "Manual pushes are unrepeatable and unaudited.",
    how: "OIDC role → test → build → scan → push → deploy digest → verify.",
    when: "As soon as more than one person deploys.",
    where: "GitHub Actions, Bitbucket Pipelines, CodeBuild or CodePipeline.",
    trade: "More gates mean safer and slower releases; run slow checks in parallel.",
    prod: "Staging and production deploy the identical digest; only configuration differs.",
  },
  iq: [
    ["How would you implement secure CI/CD?", "Short-lived OIDC credentials, least-privilege push role, pinned actions and base images, scan and sign, immutable tags, digest deploys, approvals for production."],
    ["Why build only once?", "A rebuild can produce different bytes, so what you tested is not what you ship."],
    ["How do you roll back?", "Redeploy the previous digest, which your lifecycle policy must have retained."],
  ],
});

M({
  id: "boto3", level: "Advanced", title: "boto3 automation",
  lead: "Manage repositories, images and policies from Python. boto3 does not push layers; Docker does, with the token boto3 fetches.",
  body: `
<p>Module: <code>backend/ecr_manager.py</code>. Every function takes the client first, turns <code>ClientError</code> into <code>EcrError</code> with the AWS code, and logs one JSON line. Credentials come from the standard chain; Region from <code>AWS_REGION</code>.</p>
${T(["Function", "Parameters", "AWS API", "IAM action (ecr:)"], [
  ["<code>create_repository</code>", "client, name, immutable, scan_on_push", "CreateRepository", "CreateRepository"],
  ["<code>describe_repository</code>", "client, name", "DescribeRepositories", "DescribeRepositories"],
  ["<code>list_repositories</code>", "client", "DescribeRepositories, paged", "DescribeRepositories"],
  ["<code>authenticate_ecr</code>", "client", "GetAuthorizationToken", "GetAuthorizationToken"],
  ["<code>list_images</code>", "client, repository", "ListImages", "ListImages"],
  ["<code>describe_images</code>", "client, repository", "DescribeImages", "DescribeImages"],
  ["<code>tag_image</code>", "client, repository, source, new_tag", "BatchGetImage, PutImage", "BatchGetImage, PutImage"],
  ["<code>put_lifecycle_policy</code>", "client, repository, policy, confirm", "PutLifecyclePolicy", "PutLifecyclePolicy"],
  ["<code>get_lifecycle_policy</code>", "client, repository", "GetLifecyclePolicy", "GetLifecyclePolicy"],
  ["<code>start_lifecycle_preview</code>", "client, repository, policy", "StartLifecyclePolicyPreview", "StartLifecyclePolicyPreview"],
  ["<code>delete_image</code>", "client, repository, digest, confirm", "BatchDeleteImage", "BatchDeleteImage"],
])}
<div class="warn">Deleting an image and applying a policy need an exact <code>confirm</code> string, so a stray call cannot do damage.</div>
${C("python", `
from backend import ecr_manager as ecr

client = ecr.get_client("ap-south-1")
for image in ecr.describe_images(client, "ai-inference-api"):
    print(image["imageDigest"], image.get("imageTags"))

# destructive: requires the exact "repository@digest"
ecr.delete_image(client, "ai-inference-api", digest, confirm=f"ai-inference-api@{digest}")`)}
<h2>Runnable examples</h2>
${T(["Script in examples/boto3", "Does", "Changes AWS?"], [
  ["create_repository.py", "Creates or describes the repository", "Yes"],
  ["push_workflow.py", "Logs Docker in, tags, pushes when CONFIRM_PUSH=yes", "Yes"],
  ["image_versioning.py", "Lists digests; with two tags, promotes", "Only when promoting"],
  ["lifecycle_policy.py", "Validates and previews; applies when APPLY=repository", "Only with APPLY"],
])}
<p>Tests with a stubbed client (no credentials, no network): <code>tests/test_ecr_manager.py</code>.</p>`,
  facts: {
    what: "Python automation over the ECR API.",
    why: "Repeatable setup, audits and clean-up across many repositories.",
    how: "Client injected into small functions; paginate lists; handle error codes.",
    when: "For operational tasks. Use Terraform or CDK for declared infrastructure.",
    where: "CI jobs, operator tools, Lambda functions reacting to ECR events.",
    trade: "Full control against code you now own; IaC is better for standing configuration.",
    prod: "A nightly job reports repositories without a lifecycle policy or with mutable tags.",
  },
  iq: [
    ["Can boto3 push an image?", "Not practically. It exposes the low-level upload calls, but you push with the Docker client using the token from get_authorization_token."],
    ["How do you test boto3 code?", "Inject the client and use botocore Stubber, which also validates parameters against the API model."],
    ["How do you handle errors?", "Catch ClientError and branch on the error code, not on the message."],
  ],
});

const ADVANCED = [
  ["Cross-Region replication", "Copies pushed images to other Regions.", "Lower pull latency and disaster recovery.", "Multi-Region workloads.", "Registry setting in the source Region.", "Rule: replicate prefix prod/ to ap-southeast-1.", "Extra storage and transfer; applies to images pushed after it is configured.", "Monitor replication status before deploying in the destination."],
  ["Cross-account replication", "Copies images into another account's registry.", "Each account pulls its own copy.", "Separate build and production accounts.", "Source rule plus destination registry policy.", "Destination allows ecr:ReplicateImage and ecr:CreateRepository.", "More copies to govern, less cross-account pulling.", "Use a repository creation template so replicas get immutability and lifecycle rules."],
  ["Pull through cache", "A rule that caches an upstream registry inside yours.", "Fewer outside dependencies and rate limits.", "Base images and third-party images.", "Registry setting; repositories are created on first pull.", "Pull registry/ecr-public/nginx/nginx.", "Upstream is re-checked at most every 24 hours; Lambda cannot pull through it.", "Upstreams such as Docker Hub need a Secrets Manager secret named ecr-pullthroughcache/…"],
  ["Repository creation templates", "Default settings for repositories ECR creates for you.", "Auto-created repositories otherwise get mutable tags and no lifecycle rule.", "With replication, pull through cache or create on push.", "Registry level, matched by name prefix (or ROOT).", "Prefix prod: immutable, KMS, lifecycle policy.", "Applies only at creation, not to existing repositories.", "Add a ROOT template as the safety net."],
  ["Image tag immutability", "Rejects a push to an existing tag.", "A version always means the same bytes.", "All release repositories.", "Repository setting or template.", "IMMUTABLE_WITH_EXCLUSION with filter dev*.", "Retries of a failed release need a new version.", "Leave pull through cache repositories mutable so they can refresh."],
  ["Multi-architecture images", "One tag serving amd64 and arm64.", "Run on Graviton and x86 with one reference.", "Mixed fleets or a migration to arm64.", "Built by Buildx, stored as an index.", "docker buildx build --platform linux/amd64,linux/arm64 --push", "Longer builds; Lambda does not accept it.", "Test each architecture, not just the one CI runs on."],
  ["OCI artifacts", "Non-image content such as Helm charts, signatures and SBOMs.", "One access model for everything you ship.", "Charts, signatures, attestations.", "Ordinary repositories.", "helm push chart.tgz oci://registry/", "Tooling support varies.", "Reference artifacts are removed or archived after their subject image."],
  ["Manifest lists", "The Docker form of an image index: a list of manifests by platform.", "The client picks the right one.", "Multi-architecture distribution.", "Under the tag you push.", "docker buildx imagetools inspect IMAGE", "Child images cannot be expired while a list references them.", "Scan the platform images, not only the list."],
  ["Image layers", "Compressed filesystem changes, shared between images.", "Faster pulls and less duplicate storage.", "Always.", "Blobs in a repository.", "A code-only change uploads one small layer.", "A deleted file in a later layer still exists in the earlier one.", "Never add a secret and remove it afterwards: rebuild and rotate."],
  ["Content-addressable storage", "Objects named by the hash of their bytes.", "Deduplication and integrity.", "Underlies every push and pull.", "Layers, configs, manifests.", "sha256:4f1c… names one exact blob.", "Any change means a new object.", "It is why digests are safe to pin."],
  ["Image digest verification", "Comparing the hash of what arrived with the reference.", "Detects corruption and substitution.", "Every pull; also release checks.", "In the runtime and your pipeline.", "Deploy image@sha256:…", "Proves identity, not safety or author.", "Add signature verification for authorship."],
  ["Registry authentication", "Exchanging IAM credentials for a registry token.", "No long-lived registry passwords.", "Every Docker client outside AWS-managed pulls.", "Client side.", "amazon-ecr-credential-helper refreshes automatically.", "Regional tokens last 12 hours.", "Prefer roles over user keys."],
  ["Repository policies", "Resource-based permissions on a repository.", "Grant other accounts and services access.", "Sharing images or Lambda pulls.", "On the repository.", "Allow account 222233334444 to pull.", "Easy to over-grant with wildcards.", "Set them from templates and review with IAM Access Analyzer."],
  ["CloudTrail auditing", "Records ECR API calls and lifecycle actions.", "Answer who pushed, pulled or deleted.", "Always, and in incident response.", "Account trail.", "Alert on DeleteRepository or PutLifecyclePolicy.", "Volume and retention cost.", "Ship events to a separate log account."],
];

M({
  id: "production", level: "Architect", title: "Production architecture",
  lead: "Multi-account layout, promotion, recovery, and fourteen advanced features with their trade-offs.",
  body: `
<h2>Reference layout</h2>
${T(["Account", "Holds", "May"], [
  ["Tooling", "Source repositories, pull through cache, CI roles", "Push, replicate"],
  ["Development", "Short-lived images", "Pull, push dev"],
  ["Production", "Replicated release images", "Pull only"],
  ["Security and logging", "CloudTrail, findings", "Read and alert"],
])}
<h2>Disaster recovery for images</h2>
<p>Replicate release repositories to a second Region, keep the infrastructure code that recreates settings, retain source and lock files so an image can be rebuilt, and rehearse a deploy from the replica. Deletions replicate only when the replication rule enables it; decide deliberately.</p>
<h2>Useful default limits</h2>
${T(["Quota", "Default", "Adjustable"], [
  ["Repositories per registry", "100,000", "Check Service Quotas"], ["Images per repository", "100,000", "Yes"],
  ["Tags per image", "1,000", "No"], ["Rules per lifecycle policy", "50", "No"],
  ["Lifecycle policy length", "30,720 characters", "No"], ["Rules per replication configuration", "25", "No"],
  ["Pull through cache rules per registry", "50", "Check Service Quotas"],
])}
<p>Quotas change. Check <a href="https://docs.aws.amazon.com/AmazonECR/latest/userguide/service-quotas.html">the current table</a>.</p>
<h2>Advanced features</h2>
${ADVANCED.map((a) => `<details><summary>${a[0]}</summary><dl>${["What", "Why", "When", "Where", "Example", "Trade-offs", "In production"].map((k, i) => `<dt>${k}</dt><dd>${esc(a[i + 1])}</dd>`).join("")}</dl></details>`).join("")}`,
  diagrams: ["production", "replication", "pull_through_cache"],
  facts: {
    what: "The registry as shared infrastructure across accounts and Regions.",
    why: "Blast radius, compliance, latency and recovery.",
    how: "Central build, replicate to consumers, templates for settings, policies for access, CloudTrail for audit.",
    when: "Several teams, accounts or Regions.",
    where: "A tooling account plus replicas near each workload.",
    trade: "Central control and simple governance against replication cost and more moving parts.",
    prod: "Production accounts have no push permission at all; images arrive only by replication.",
  },
  iq: [
    ["How would you design a multi-account container registry?", "Tooling account builds and owns repositories, replicates releases to workload accounts, registry policies allow it, templates enforce immutability and lifecycle, production is pull only."],
    ["How do you replicate images across accounts?", "A replication rule in the source registry and a registry permissions policy in the destination allowing ReplicateImage and CreateRepository."],
    ["How would you design disaster recovery for container images?", "Cross-Region replication of releases, infrastructure as code, rebuildable sources, and a rehearsed failover deploy."],
    ["When would you use pull through cache?", "To depend on upstream images without depending on upstream availability or rate limits."],
  ],
  diagramsNote: "",
});

const SCENARIOS = [
  ["A production rollback fails with “manifest unknown”.", "The previous image was expired. Find the CloudTrail event, rebuild from the tagged commit, then protect releases with a first-priority rule or archive instead of expire."],
  ["Two ECS tasks of one service behave differently.", "A mutable tag moved between task starts. Compare the image digests in the task details, pin the digest, make the repository immutable."],
  ["EKS pods in a new private subnet show ImagePullBackOff.", "Read the events. A timeout means no route: add ecr.api and ecr.dkr interface endpoints and an S3 gateway endpoint. A 403 means permissions."],
  ["The ECR bill tripled in a quarter.", "Find the largest repositories, check for missing lifecycle policies and untagged images, preview rules, and archive what compliance requires."],
  ["A critical CVE is published for your base image.", "Use enhanced scanning findings to list affected images and where they run, rebuild on the patched base, release through the pipeline, then expire the bad images once nothing uses them."],
  ["A partner account must pull one repository.", "Repository policy with the three pull actions for that account, and their role needs the same actions plus GetAuthorizationToken."],
];

M({
  id: "interview", level: "All levels", title: "Interview preparation",
  lead: "Answer aloud first, then open. Scenario questions come last.",
  body: [["Beginner", ["overview", "fundamentals"]], ["Intermediate", ["push", "pull"]], ["Advanced", ["lifecycle", "versioning", "lambda", "eks"]], ["Architect", ["production", "security", "cicd"]]]
    .map(([level, ids]) => `<h2>${level}</h2>` + ids.flatMap((id) => MODULES.find((m) => m.id === id).iq)
      .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")).join("") +
    `<h2>Scenarios</h2>${SCENARIOS.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}`,
  facts: {
    what: "Questions from “what is a registry” to multi-account design.",
    why: "Explaining a trade-off aloud shows whether you understand it.",
    how: "State the mechanism, then a trade-off, then what you would do in production.",
    when: "After each module, and again a few days later.",
    where: "Each module also has its own questions tab.",
    trade: "Short answers are easy to remember; interviewers probe the details behind them.",
    prod: "Anchor answers in one system you built, such as the FastAPI inference service.",
  },
  iq: [["What would you ask back in a design interview?", "Accounts and Regions, release frequency, compliance retention, recovery objectives and who may push."]],
});

M({
  id: "labs", level: "Hands on", title: "Labs and exercises",
  lead: "Fifteen labs, from a local build to a release pipeline. Nothing runs automatically: you copy and run each command.",
  body: `
<div class="warn">Labs marked ⚠ change or delete AWS resources and may cost money. Use a sandbox account and finish the cleanup steps.</div>
<div data-labs></div>
<h2>Official documentation</h2>
<ul>
${[["What is Amazon ECR", "userguide/what-is-ecr.html"], ["Pushing images", "userguide/image-push.html"], ["Lifecycle policies", "userguide/LifecyclePolicies.html"], ["Lifecycle policy properties", "userguide/lifecycle_policy_parameters.html"], ["Image scanning", "userguide/image-scanning.html"], ["Replication", "userguide/replication.html"], ["Pull through cache", "userguide/pull-through-cache.html"], ["Service quotas", "userguide/service-quotas.html"], ["ECR Public", "public/public-registries.html"]]
  .map(([n, p]) => `<li><a href="https://docs.aws.amazon.com/AmazonECR/latest/${p}">${n}</a></li>`).join("")}
<li><a href="https://docs.aws.amazon.com/lambda/latest/dg/images-create.html">Lambda container images</a></li>
<li><a href="https://gallery.ecr.aws/">ECR Public Gallery</a></li>
</ul>`,
  facts: {
    what: "Step-by-step exercises with expected output, errors, validation and cleanup.",
    why: "Commands you have run are commands you can debug.",
    how: "Do them in order; later labs reuse the repository from lab 2.",
    when: "After the matching module.",
    where: "Your machine and a sandbox AWS account.",
    trade: "Real AWS gives real behaviour and a small bill; the simulators are free and approximate.",
    prod: "Turn lab 15 into the pipeline for your own service.",
  },
  iq: [["Which lab would catch a moved tag?", "Lab 6 resolves tags to digests; lab 7 stops the move."]],
});
