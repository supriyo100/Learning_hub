/* Modules 1 to 6 */
M({
  id: "overview", level: "Beginner", title: "What is Amazon ECR?",
  lead: "A managed registry: the place where container images are stored, protected and handed out. Something else runs them.",
  body: `
<h2>Move a tag, see what would run</h2>
<p>An image is identified by its content (the digest, drawn here as stripes). A tag is a label you can move.</p>
<div data-sim="versioning" class="panel"></div>
<h2>Who does what</h2>
${T(["Tool", "Job", "Runs your code?"], [
  ["<b>Docker</b>", "Builds and runs container images on a machine", "Yes, locally"],
  ["<b>Amazon ECR</b>", "Stores and distributes images", "No"],
  ["<b>Amazon ECS</b>", "AWS container orchestrator", "Yes, on Fargate or EC2"],
  ["<b>Amazon EKS</b>", "Managed Kubernetes orchestration", "Yes, as pods"],
  ["<b>AWS Lambda</b>", "Runs functions; a container image is one packaging format", "Yes, per event"],
  ["<b>Docker Hub</b>", "A different company's registry, not part of AWS", "No"],
])}
<h2>Three names that sound alike</h2>
<div class="cols">
<div class="panel"><h3>ECR private registry</h3><p>One per account per Region. IAM controls every push and pull. For your own applications.</p></div>
<div class="panel"><h3>ECR Public</h3><p>A registry service for images anyone may pull, under <code>public.ecr.aws</code>. Publishing still needs permission.</p></div>
<div class="panel"><h3>ECR Public Gallery</h3><p>The website <a href="https://gallery.ecr.aws/">gallery.ecr.aws</a> for browsing what ECR Public lists. A catalogue, not a registry.</p></div>
</div>`,
  diagrams: ["x:ecr_architecture"],
  facts: {
    what: "A fully managed container image and OCI artifact registry with IAM-based access, scanning, lifecycle policies and replication.",
    why: "Running your own registry means running storage, auth, TLS, availability and cleanup. ECR does those and integrates with AWS identity and audit.",
    how: "Create a repository, authenticate Docker, tag, push. Consumers pull by tag or digest.",
    when: "Any time AWS compute runs your containers, or you need private, audited image distribution.",
    where: "Between the build (laptop or CI) and the runtime (ECS, EKS, Lambda, or anything that speaks the registry API).",
    trade: "Very little to operate and native IAM, against per-GB storage and transfer cost and a regional, AWS-specific auth step.",
    prod: "A tooling account holds the repositories; dev and prod accounts pull by digest; lifecycle policies and scanning are applied by template.",
  },
  iq: [
    ["What is ECR?", "AWS's managed container registry. It stores images and serves them to whatever runs them; it does not run containers."],
    ["What is a registry?", "A service that stores images in repositories and answers push and pull requests over the registry HTTP API."],
    ["What is the difference between ECR and Docker Hub?", "Both are registries. ECR private uses IAM, lives in your account and Region, and audits to CloudTrail. Docker Hub is Docker's hosted registry with its own accounts and pull limits."],
  ],
});

M({
  id: "fundamentals", level: "Beginner", title: "Container fundamentals",
  lead: "Twelve words you need before the first push, then the layer model that explains most of them.",
  body: `
<h2>Layers, images and containers</h2>
<div data-sim="layers" class="panel"></div>
<h2>Vocabulary</h2>
${T(["Term", "Meaning"], [
  ["Container", "A normal process, isolated with its own filesystem view, network and resource limits."],
  ["Container image", "The read-only template a container starts from: layers plus configuration."],
  ["Dockerfile", "The text recipe that builds an image."],
  ["Layer", "A compressed filesystem change set, named by the SHA-256 of its bytes."],
  ["Image manifest", "JSON listing the config digest and layer digests of one image."],
  ["Image index / manifest list", "A manifest that points to several manifests, one per platform."],
  ["OCI image specification", "The open standard for manifest, config and layer formats, so tools interoperate."],
  ["Registry", "The server holding repositories."],
  ["Repository", "A named collection of related images."],
  ["Tag", "A human-readable pointer to a manifest."],
  ["Digest", "<code>sha256:…</code> of the manifest. Same content, same digest."],
  ["Private / public registry", "Pull needs authorisation / anyone may pull."],
])}`,
  facts: {
    what: "Containers package an app with its dependencies; images are the portable form of that package.",
    why: "The same bytes run on a laptop, in CI and in production, which removes “works on my machine” drift.",
    how: "Each filesystem-changing instruction adds a layer. Layers are cached locally and deduplicated in the registry.",
    when: "Services with OS or native dependencies, or anything that must behave identically across environments.",
    where: "Images live in registries and local stores; containers live on a host with a runtime such as containerd.",
    trade: "Portability and isolation, against image size, start-up time and a base image you now have to patch.",
    prod: "Order the Dockerfile from rarely to often changing, so a code change pushes kilobytes rather than the whole image.",
  },
  iq: [
    ["What is an image?", "An immutable set of layers plus configuration and a manifest."],
    ["What is a tag?", "A movable, readable pointer to a manifest."],
    ["Image versus container?", "The image is read-only; a container is a running instance with an extra writable layer."],
  ],
});

M({
  id: "architecture", level: "Beginner to intermediate", title: "ECR architecture",
  lead: "Where the registry sits, how it is organised and what an image URI is made of.",
  body: `
<h2>Click through the path from developer to runtime</h2>
<div data-sim="arch"></div>
<h2>Read an image URI</h2>
<div data-sim="uri"></div>
<h2>Repository settings</h2>
${T(["Setting", "Choices", "Note"], [
  ["Tag mutability", "MUTABLE, IMMUTABLE, or either with exclusion filters", "Immutable for releases"],
  ["Encryption", "AES-256 (default) or AWS KMS", "Fixed at creation"],
  ["Scanning", "Basic or enhanced, set at registry level", "Scan on push for every release repository"],
  ["Repository permissions", "Resource policy", "Cross-account and service access"],
  ["Lifecycle policy", "Expire or archive rules", "Preview first"],
  ["Resource tags", "Key and value", "Ownership and cost allocation"],
])}
<h2>Create a repository four ways</h2>
<details open><summary>AWS Console</summary><p>Amazon ECR → Private registry → Repositories → Create repository. Choose the Region first, enter the name, set tag immutability and encryption.</p></details>
<details><summary>AWS CLI (changes AWS)</summary>${C("bash", String.raw`
aws ecr create-repository \
  --repository-name ai-inference-api \
  --image-tag-mutability IMMUTABLE \
  --image-scanning-configuration scanOnPush=true \
  --region ap-south-1`)}</details>
<details><summary>Python with boto3 (changes AWS)</summary>${C("python", `
import boto3

ecr = boto3.client("ecr", region_name="ap-south-1")
repo = ecr.create_repository(
    repositoryName="ai-inference-api",
    imageTagMutability="IMMUTABLE",
    imageScanningConfiguration={"scanOnPush": True},
)["repository"]
print(repo["repositoryUri"])`)}</details>
<details><summary>Terraform (changes AWS on apply)</summary>${C("hcl", `
resource "aws_ecr_repository" "app" {
  name                 = "ai-inference-api"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}`)}<p>Full module with a lifecycle and repository policy: <code>examples/terraform/</code>.</p></details>`,
  diagrams: ["registry_architecture"],
  facts: {
    what: "Account → Region → private registry → repositories → images, each image reachable by digest and by tags.",
    why: "The hierarchy decides where permissions, replication, scanning and cost apply.",
    how: "Registry settings (replication, scanning, pull through cache, templates) apply per Region; repository settings apply per repository.",
    when: "Design it before the second team starts pushing: naming and account layout are hard to change later.",
    where: "In each Region that builds or runs images.",
    trade: "One central registry is easy to govern; per-account registries isolate blast radius but need replication.",
    prod: "Names like <code>platform/base-python</code> and <code>payments/api</code> let templates and policies target a namespace.",
  },
  iq: [
    ["What is the registry ID?", "The AWS account ID that owns the registry."],
    ["What is the difference between registry URI and repository URI?", "The registry URI is the host. The repository URI adds the repository name."],
    ["Can two Regions share a repository?", "No. Each Region has its own registry; replication copies images between them."],
  ],
});

M({
  id: "build", level: "Beginner", title: "Build an image",
  lead: "A FastAPI service, a Dockerfile that runs it as a non-root user, and the commands to inspect the result.",
  body: `
<h2>The demo project</h2>
${C("text", `
examples/fastapi-app/
  main.py            GET /  /health  /version  /metrics
  requirements.txt
  Dockerfile
  .dockerignore      sends only main.py and requirements.txt to the build`)}
<h2>Dockerfile</h2>
${C("dockerfile", String.raw`
FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8000
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --uid 10001 --no-create-home app
COPY main.py .
USER 10001
EXPOSE 8000
ENTRYPOINT ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port \"$PORT\""]`)}
${T(["Instruction", "What it does", "Why here"], [
  ["<code>FROM</code>", "Chooses the base image", "Slim keeps size and attack surface down. Pin a digest for reproducible builds"],
  ["<code>WORKDIR</code>", "Sets and creates the working directory", "Avoids relative-path surprises"],
  ["<code>ENV</code>", "Variables available at build and run time", "Configuration without rebuilding; never secrets"],
  ["<code>ARG</code>", "Build-time variable", "Stamps the version into the image"],
  ["<code>COPY</code>", "Adds files from the build context", "Requirements before code, for caching"],
  ["<code>RUN</code>", "Executes a command and keeps the result as a layer", "One RUN avoids leftover intermediate files"],
  ["<code>USER</code>", "Drops root", "Limits damage if the app is compromised"],
  ["<code>EXPOSE</code>", "Documents the port", "Does not publish it; <code>-p</code> does"],
  ["<code>ENTRYPOINT</code>", "The program the container always runs", "<code>exec</code> lets uvicorn receive SIGTERM"],
  ["<code>CMD</code>", "Default command or default arguments, replaced by <code>docker run</code> arguments", "Use it alone when callers should be able to swap the command"],
])}
<h2>Build, run, inspect, clean up</h2>
${C("bash", `
docker build --build-arg APP_VERSION=1.0.0 -t ai-inference-api:v1 .
docker images                          # what is stored locally
docker inspect ai-inference-api:v1     # config: user, env, entrypoint
docker history ai-inference-api:v1     # one row per instruction, with size
docker run -d --name api -p 8000:8000 ai-inference-api:v1
docker ps                              # running containers
docker logs api                        # stdout and stderr
docker stop api
docker rm api                          # removes the container layer, not the image`)}`,
  diagrams: ["image_lifecycle", "x:image_lifecycle"],
  facts: {
    what: "A build turns a Dockerfile and a build context into layers, a config and a local tag.",
    why: "A reproducible artifact is what you can scan, sign, promote and roll back.",
    how: "BuildKit runs each instruction, reusing cached steps whose inputs have not changed.",
    when: "Once per commit. Promote the same image; do not rebuild per environment.",
    where: "On a laptop for development, in CI for anything that gets deployed.",
    trade: "Slim images are small but may lack build tools; multi-stage builds add complexity and remove the tools from the result.",
    prod: "CI builds with the commit SHA as <code>APP_VERSION</code>, runs tests against the container, then pushes.",
  },
  iq: [
    ["Why copy requirements.txt before the source?", "So the dependency layer stays cached when only code changes."],
    ["ENTRYPOINT versus CMD?", "ENTRYPOINT is the fixed executable; CMD supplies defaults that run arguments replace."],
    ["Why not put credentials in ENV or ARG?", "They are stored in the image config or history and travel with every copy."],
  ],
});

M({
  id: "push", level: "Intermediate", title: "Push an image",
  lead: "Authenticate, tag, push, verify. Then the failures you are most likely to meet, each with a diagnosis.",
  body: `
${FLOW("Local image", "AWS authentication", "ECR login", "Tag", "docker push", "Repository", "Digest and tag")}
<h2>The exact commands</h2>
<div class="warn">These change your AWS account and may cost money. Read the variables before you run them.</div>
<h3>1. Variables</h3>
${C("bash", `
export AWS_REGION=ap-south-1
export AWS_ACCOUNT_ID=123456789012
export REPOSITORY=ai-inference-api
export REGISTRY=$AWS_ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com`)}
<h3>2. Create the repository, once</h3>
${C("bash", `aws ecr create-repository --repository-name $REPOSITORY --region $AWS_REGION`)}
<h3>3. Log Docker in</h3>
${C("bash", `
aws ecr get-login-password --region $AWS_REGION \\
  | docker login --username AWS --password-stdin $REGISTRY`)}
<p>The CLI asks ECR for a token using your IAM identity; Docker stores it for that host. It lasts 12 hours. The user name is literally <code>AWS</code>.</p>
<h3>4. Build, tag, push</h3>
${C("bash", `
docker build -t ai-inference-api:v1 .
docker tag ai-inference-api:v1 $REGISTRY/ai-inference-api:v1
docker push $REGISTRY/ai-inference-api:v1`)}
<h3>5. Verify</h3>
${C("bash", `aws ecr describe-images --repository-name ai-inference-api --region $AWS_REGION`)}
${T(["Command", "Effect", "Network"], [
  ["<code>docker build</code>", "Creates an image from a Dockerfile", "Pulls base image if missing"],
  ["<code>docker tag</code>", "Adds another name to a local image", "None"],
  ["<code>docker push</code>", "Uploads missing layers and the manifest", "To the registry"],
  ["<code>docker pull</code>", "Downloads manifest and missing layers", "From the registry"],
])}
<h2>IAM permissions for a push</h2>
${C("json", `
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": "ecr:GetAuthorizationToken", "Resource": "*" },
    {
      "Effect": "Allow",
      "Action": [
        "ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload",
        "ecr:UploadLayerPart", "ecr:CompleteLayerUpload",
        "ecr:PutImage", "ecr:BatchGetImage"
      ],
      "Resource": "arn:aws:ecr:ap-south-1:123456789012:repository/ai-inference-api"
    }
  ]
}`)}
<h2>Troubleshooter</h2>
<div data-sim="errors"></div>`,
  diagrams: ["docker_auth", "docker_push"],
  facts: {
    what: "A push uploads layers the repository does not have, then writes a manifest under a tag.",
    why: "Content addressing makes pushes incremental and verifiable.",
    how: "Token from IAM → docker login → upload API calls → PutImage.",
    when: "At the end of a successful CI build.",
    where: "From the builder to the repository in the Region closest to it or to the runtime.",
    trade: "A 12-hour token is safer than a permanent password but must be refreshed; the ECR credential helper automates that.",
    prod: "CI assumes a role through OIDC with push rights on one repository. No stored access keys.",
  },
  iq: [
    ["How do you push an image?", "Log Docker in with get-login-password, tag the image with the repository URI, docker push."],
    ["How does authentication work?", "IAM authorises GetAuthorizationToken; the token becomes the Docker password for 12 hours and grants only what the IAM identity already has."],
    ["A push fails with “no basic auth credentials”. Why?", "No valid login for that exact host: wrong Region or account, or an expired token."],
  ],
});

M({
  id: "pull", level: "Intermediate", title: "Pull an image",
  lead: "Pulling is the other half: resolve a name to a manifest, fetch only the layers you lack.",
  body: `
${FLOW("Reference: tag or digest", "Authorise", "Get manifest", "Get missing layers", "Verify digests", "Start container")}
${C("bash", `
docker pull $REGISTRY/ai-inference-api:v1                    # whatever v1 points to now
docker pull $REGISTRY/ai-inference-api@sha256:<digest>       # exactly these bytes`)}
<h2>Permissions to pull</h2>
${T(["Action", "Used for"], [
  ["<code>ecr:GetAuthorizationToken</code>", "Logging in"],
  ["<code>ecr:BatchGetImage</code>", "Fetching the manifest"],
  ["<code>ecr:GetDownloadUrlForLayer</code>", "Fetching layers"],
  ["<code>ecr:BatchCheckLayerAvailability</code>", "Checking which layers exist"],
])}
<h2>Pulling from a private subnet</h2>
<p>Without internet access a host needs interface endpoints for <code>ecr.api</code> and <code>ecr.dkr</code>, plus an S3 gateway endpoint, because layer downloads come from S3. A missing route shows up as a timeout, not an access error.</p>`,
  facts: {
    what: "A download of one manifest and the layers missing from the local cache.",
    why: "Every deployment and scale-out event pulls, so pull speed and reliability affect availability.",
    how: "The runtime authorises, resolves the reference, downloads layers in parallel and checks each digest.",
    when: "At deploy, scale-out and node replacement.",
    where: "From the registry in the same Region where possible.",
    trade: "Caching speeds starts, but a cached mutable tag can leave two hosts running different code.",
    prod: "Private EKS nodes pull through VPC endpoints from a replica in their own Region, with images pinned by digest.",
  },
  iq: [
    ["What is an image digest?", "The SHA-256 of the manifest: an immutable identifier that also verifies integrity."],
    ["Why does a pull time out in a private subnet?", "No route to the ECR API, registry or S3 endpoints."],
    ["Is a pull by digest affected if the tag moves?", "No."],
  ],
});
