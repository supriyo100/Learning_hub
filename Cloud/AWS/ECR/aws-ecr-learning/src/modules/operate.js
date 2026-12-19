/* Modules 7 to 10 */
M({
  id: "versioning", level: "Intermediate", title: "Image versioning",
  lead: "A tag is a readable reference. A digest is the content's identity. Deploy the second.",
  body: `
<div data-sim="versioning" class="panel"></div>
<p>Try it: push the newest build as <code>latest</code> with mutability on, then switch on digest pinning and push again.</p>
<h2>Ten ways to refer to an image</h2>
${T(["Reference", "Moves?", "Use it for"], [
  ["<code>latest</code>", "Yes. It is only the default tag name, not “newest”", "Local experiments"],
  ["<code>v1</code>", "Usually, to the newest 1.x", "Consumers who accept minor updates"],
  ["<code>v1.0.0</code>", "Never, by policy", "Releases"],
  ["<code>v1.0.1</code>", "Never", "A patch is a new tag, not an overwrite"],
  ["<code>dev</code>", "Yes", "Pointer to the current dev build"],
  ["<code>staging</code>", "Yes", "Pointer to what staging should run"],
  ["<code>production</code>", "Yes", "A human signpost only; do not deploy from it"],
  ["<code>git-a1b2c3d</code>", "Never", "Tracing an image to source"],
  ["<code>build-842</code>", "Never", "Tracing to a CI run"],
  ["<code>@sha256:…</code>", "Cannot", "Deployment manifests"],
])}
<h2>A production tagging strategy</h2>
${T(["Stage", "Tag"], [
  ["Development", "<code>dev-&lt;commit-sha&gt;</code>"], ["Testing", "<code>test-&lt;build-number&gt;</code>"],
  ["Staging", "<code>staging-&lt;version&gt;</code>"], ["Production", "<code>v&lt;major&gt;.&lt;minor&gt;.&lt;patch&gt;</code>"],
])}
<p>Promotion adds a tag to the same digest. Nothing is rebuilt. With <code>IMMUTABLE_WITH_EXCLUSION</code> you can exclude <code>dev*</code> so only those tags may move.</p>
<h2>Commands</h2>
${C("bash", `
docker tag ai-inference-api:v1 $REGISTRY/ai-inference-api:v1.0.0
docker push $REGISTRY/ai-inference-api:v1.0.0
docker pull $REGISTRY/ai-inference-api:v1.0.0

aws ecr describe-images --repository-name ai-inference-api --image-ids imageTag=v1.0.0
aws ecr batch-get-image --repository-name ai-inference-api --image-ids imageTag=v1.0.0 --query "images[0].imageManifest" --output text`)}
<p>Add a tag without pulling (changes AWS): read the manifest, put it under a new tag.</p>
${C("bash", `
MANIFEST=$(aws ecr batch-get-image --repository-name ai-inference-api --image-ids imageTag=v1.0.0 --query "images[0].imageManifest" --output text)
aws ecr put-image --repository-name ai-inference-api --image-tag production --image-manifest "$MANIFEST"`)}`,
  diagrams: ["versioning"],
  facts: {
    what: "Tags are pointers held by the registry; digests are computed from content.",
    why: "Without fixed identifiers you cannot say what is running or roll back to it.",
    how: "Enable immutability, tag with version and commit, record the digest at release time.",
    when: "From the first shared build.",
    where: "Tags in CI; digests in task definitions, Kubernetes manifests and Lambda configuration.",
    trade: "Immutability and digests are exact but verbose; moving tags are convenient and ambiguous.",
    prod: "The release job writes <code>repo@sha256:…</code> into the manifest in Git; rollback is reverting that commit.",
  },
  iq: [
    ["Why is latest unreliable in production?", "It is a mutable name with no version meaning. Two tasks started at different times can run different code, and you cannot tell which."],
    ["How do you handle immutable tags?", "Every build gets a new tag; promotion adds tags to an existing digest; exclusion filters cover the few tags that must move."],
    ["What happens to the old image when a tag moves?", "It stays, untagged if no other tag points at it, until deleted or expired. It can still be pulled by digest."],
  ],
});

M({
  id: "lifecycle", level: "Intermediate to advanced", title: "Lifecycle policies",
  lead: "Every build adds an image. Rules decide which ones are archived or deleted, so storage does not grow without limit.",
  body: `
${FLOW("v1.0", "v1.1", "v1.2", "…", "v100", "storage bill and clutter")}
<h2>Simulator</h2>
<p>Nothing here calls AWS. It follows the documented evaluation rules; for a real repository run a preview.</p>
<div data-sim="lifecycle" class="panel"></div>
<div class="warn">Expiry is permanent. Keep the images production runs and the ones you would roll back to. An age rule cannot know that an old image is still deployed.</div>
<h2>Behaviour you must remember</h2>
<ul>
<li>All rules are evaluated together, then applied from the lowest priority number.</li>
<li>An image is expired or archived by at most one rule.</li>
<li>An image whose tags match a rule cannot be expired by a later rule. This is how you protect production: an early <code>prod*</code> rule with a high keep count.</li>
<li>A <code>tagStatus: any</code> rule must have the highest priority number.</li>
<li>Images are expired or archived within 24 hours of qualifying.</li>
<li>An image referenced by a manifest list stays until the list goes.</li>
<li>A policy holds up to 50 rules.</li>
</ul>
<h2>Rule properties</h2>
${T(["Property", "Values", "Meaning"], [
  ["<code>rulePriority</code>", "Unique positive integer", "Lower is applied first"],
  ["<code>description</code>", "Text", "Optional, say why"],
  ["<code>tagStatus</code>", "tagged, untagged, any", "Which images"],
  ["<code>tagPrefixList</code>", "Prefixes", "Tag starts with each value"],
  ["<code>tagPatternList</code>", "Patterns with <code>*</code>, four at most per pattern", "Wildcard match; preferred"],
  ["<code>storageClass</code>", "standard (default), archive", "Which storage class to select"],
  ["<code>countType</code>", "imageCountMoreThan, sinceImagePushed, sinceImagePulled, sinceImageTransitioned", "What is measured"],
  ["<code>countNumber</code>", "Positive integer", "Images to keep, or days"],
  ["<code>countUnit</code>", "days", "Only for the since… types"],
  ["<code>action</code>", "expire, or transition with targetStorageClass archive", "Delete or archive"],
])}
<h2>Prefix or pattern?</h2>
${T(["Filter", "prod-7", "production-1", "my-prod"], [
  ["prefix <code>prod</code>", "match", "match", "no"], ["pattern <code>prod*</code>", "match", "match", "no"],
  ["pattern <code>*prod*</code>", "match", "match", "match"], ["pattern <code>dev*</code> or <code>test*</code>", "no", "no", "no"],
])}
<p>When a list has several entries, an image must match <b>all</b> of them. To cover <code>dev*</code> and <code>test*</code>, write two rules.</p>
<h2>Archive instead of delete</h2>
<p>Archive storage is a cheaper class for images you must keep but rarely use. A restore is expected within 20 minutes. Archived images cannot be scanned until restored, and must stay at least 90 days before a rule deletes them.</p>
${C("json", `
{
  "rules": [
    {
      "rulePriority": 1,
      "description": "Archive images not pulled in 90 days",
      "selection": { "tagStatus": "any", "countType": "sinceImagePulled", "countUnit": "days", "countNumber": 90 },
      "action": { "type": "transition", "targetStorageClass": "archive" }
    }
  ]
}`)}
<h2>Preview, then apply</h2>
<p>A preview reports what would happen and changes nothing. Applying makes it happen. The full policy is <code>examples/boto3/lifecycle-policy.json</code>.</p>
${C("bash", `
# Safe: dry run
aws ecr start-lifecycle-policy-preview --repository-name ai-inference-api --lifecycle-policy-text file://examples/boto3/lifecycle-policy.json
aws ecr get-lifecycle-policy-preview --repository-name ai-inference-api

# Destructive: images that match will be deleted
aws ecr put-lifecycle-policy --repository-name ai-inference-api --lifecycle-policy-text file://examples/boto3/lifecycle-policy.json
aws ecr get-lifecycle-policy --repository-name ai-inference-api`)}`,
  diagrams: ["lifecycle_policy"],
  facts: {
    what: "A JSON document on a repository with prioritised rules that expire or archive images.",
    why: "Storage is billed, and thousands of stale images hide the ones that matter.",
    how: "Write rules, preview, review the list, apply, watch CloudTrail.",
    when: "Set one when the repository is created, ideally through a repository creation template.",
    where: "Per repository.",
    trade: "Aggressive rules save money and risk deleting a rollback target; lenient rules are safe and cost more.",
    prod: "Rule 1 claims <code>v*</code> releases, dev builds expire after 7 days, untagged after 14, and release images move to archive when unpulled.",
  },
  iq: [
    ["How do lifecycle policies work?", "Rules are evaluated together and applied by priority; each image is affected by at most one rule, within 24 hours of qualifying."],
    ["How would you guarantee production images are never expired?", "Give them a distinct tag pattern and claim it with the first rule using a very high keep count; preview every change."],
    ["An expected image was not expired. Why?", "An earlier rule's tags matched it, a manifest list references it, or 24 hours have not passed."],
    ["How would you handle image retention?", "Classify images (release, candidate, throwaway), give each a tag namespace and rule, archive releases for audit, and apply the policy by template."],
  ],
});

M({
  id: "security", level: "Advanced", title: "Security and scanning",
  lead: "Who can read and write images, how they are encrypted, and what a scan does and does not tell you.",
  body: `
${FLOW("Build", "Scan", "Evaluate", "Fix dependencies", "Rebuild", "Push new image", "Deploy verified digest")}
<h2>A vulnerability report</h2>
<div data-sim="scan" class="panel"></div>
<div class="note"><b>A clean scan is not a secure application.</b> Scanners match known CVEs in packages they can identify. They do not find your logic flaws, injection bugs, leaked secrets, unsafe configuration or vulnerabilities not yet published.</div>
<h2>Basic or enhanced</h2>
${T(["", "Basic", "Enhanced (Amazon Inspector)"], [
  ["Looks at", "Operating system packages", "OS and programming language packages"],
  ["Runs", "On push or manually", "On push or continuously"],
  ["New CVE after push", "Scan again yourself", "Findings update; EventBridge event"],
])}
<p>A CVE is a public identifier for one vulnerability. Severity runs critical, high, medium, low. Severity is not exposure: ask whether the code path is reachable.</p>
<h2>Access layers</h2>
${T(["Control", "Answers"], [
  ["IAM identity policy", "What may this user or role do?"],
  ["Repository policy", "Who else may use this repository, including other accounts and services?"],
  ["Registry policy", "Who may replicate into or use pull through cache in this registry?"],
  ["Encryption", "AES-256 by default, or a KMS key you control"],
  ["Private versus public", "Private needs authorisation to pull. Public lets anyone pull; push is still restricted"],
])}
<h2>Cross-account pull policy</h2>
${C("json", `
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ProdAccountPull",
      "Effect": "Allow",
      "Principal": { "AWS": "arn:aws:iam::222233334444:root" },
      "Action": ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
    }
  ]
}`)}
<p>The pulling identity also needs these permissions in its own IAM policy.</p>
<h2>Signing</h2>
<p>Managed signing uses AWS Signer to sign images as they are pushed. Verification must be enforced where you deploy, for example by an admission controller.</p>`,
  diagrams: ["scanning"],
  facts: {
    what: "Access control, encryption, scanning, signing and audit around your images.",
    why: "An image runs with your workload's identity. A poisoned or vulnerable one is a production incident.",
    how: "Least-privilege roles, immutable tags, scan gate, signed releases, digest deployment.",
    when: "Before anything reaches a shared environment.",
    where: "In CI, in the registry and at deploy admission.",
    trade: "Strict gates stop releases on findings you cannot fix; you need a time-limited exception process.",
    prod: "Only the CI role can push to release repositories; deploy admission rejects unsigned images or other registries.",
  },
  iq: [
    ["How would you prevent untrusted images from reaching production?", "Push only from CI, immutable tags, scan gate, sign, verify signature and registry at admission, deploy by digest."],
    ["Basic versus enhanced scanning?", "Basic covers OS packages on push or on demand; enhanced uses Inspector, adds language packages and rescans continuously."],
    ["Does a clean scan mean safe?", "No. It covers known package vulnerabilities only."],
  ],
});

M({
  id: "public", level: "Intermediate", title: "Public ECR and the Gallery",
  lead: "Share images with the world, or use what others publish, with your eyes open.",
  body: `
<h2>Private and public</h2>
<div class="cols">
<div class="panel"><h3>Private ECR</h3><ul><li>Restricted access</li><li>Internal workloads</li><li>Your application images</li><li><code>account.dkr.ecr.region.amazonaws.com</code></li><li>API: <code>aws ecr</code></li></ul></div>
<div class="panel"><h3>ECR Public</h3><ul><li>Anyone can pull</li><li>Open source distribution</li><li>Listed in the Gallery</li><li><code>public.ecr.aws/alias/repository</code></li><li>API: <code>aws ecr-public</code>, in us-east-1</li></ul></div>
</div>
<div class="note">Public visibility lets anyone <b>pull</b>. Pushing still needs your IAM permissions.</div>
<h2>Using the Gallery</h2>
${FLOW("Search at gallery.ecr.aws", "Read the description", "Check the publisher", "Image tags tab", "Check OS and architecture", "Copy the URI")}
<ul>
<li><b>Provenance:</b> prefer verified publishers and official images; check when it was last updated and who maintains it.</li>
<li><b>Architecture:</b> a manifest list serves the right platform automatically; a single-architecture image may not run on your host.</li>
<li><b>Licence:</b> read the licence of the software inside before redistributing it.</li>
<li><b>Trust:</b> scan it, pin its digest, and copy it into your private registry or use pull through cache so upstream changes cannot surprise you.</li>
</ul>
<h2>Pull</h2>
${C("bash", `
docker pull public.ecr.aws/nginx/nginx:latest
docker pull public.ecr.aws/docker/library/python:3.13-slim
docker pull public.ecr.aws/lambda/python:3.13`)}
<h2>Publish your own (changes AWS; the image becomes public)</h2>
${C("bash", `
aws ecr-public create-repository --repository-name my-open-tool --region us-east-1
aws ecr-public get-login-password --region us-east-1 | docker login --username AWS --password-stdin public.ecr.aws
docker tag my-open-tool:v1 public.ecr.aws/<your-alias>/my-open-tool:v1
docker push public.ecr.aws/<your-alias>/my-open-tool:v1`)}
<div class="warn">Anyone can download what you push. Check the image for secrets, internal code and licences first.</div>`,
  facts: {
    what: "A public registry service plus a searchable gallery website.",
    why: "Distribute open source without running a registry, and fetch common base images from AWS infrastructure.",
    how: "Create a public repository, log in to public.ecr.aws, tag with your alias, push.",
    when: "For genuinely public artifacts. Never for application images with private code.",
    where: "The API is in us-east-1; images are pulled from public.ecr.aws.",
    trade: "Easy reach against zero control over who downloads, and a licence obligation for what you ship.",
    prod: "Base images come from a pull through cache of ECR Public, so builds do not depend on an outside registry being reachable.",
  },
  iq: [
    ["What is the ECR Public Gallery?", "The website listing public repositories in ECR Public."],
    ["Can anyone push to a public repository?", "No. Pull is public, push needs permission."],
    ["How do you use third-party images safely?", "Verified publisher, scan, pin the digest, mirror into your registry, check licence and maintenance."],
  ],
});
