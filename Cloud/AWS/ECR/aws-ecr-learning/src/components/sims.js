/* Interactive widgets. A module places <div data-sim="name"></div>; app.js calls SIMS[name](el). */
(function () {
  const $ = (el, s) => el.querySelector(s);
  const on = (el, type, fn) => el.addEventListener(type, fn);
  const fp = (digest) => {
    let h = 2166136261;
    const bars = Array.from({ length: 12 }, (_, i) => {
      h = Math.imul(h ^ digest.charCodeAt(i % digest.length) ^ i, 16777619) >>> 0;
      return `<i style="background:hsl(${h % 360} 62% ${36 + (h % 28)}%)"></i>`;
    });
    return `<span class="fp" role="img" aria-label="fingerprint of ${digest}">${bars.join("")}</span>`;
  };

  /* one list of named items with a detail card: used by several sims */
  function picker(el, items, render, listClass = "flow") {
    el.innerHTML = `<ol class="${listClass}">${items.map((it, i) => `<li><button type="button" data-i="${i}">${it.name}</button></li>`).join("")}</ol><div class="panel" aria-live="polite"></div>`;
    let at = 0;
    const show = (i) => {
      at = (i + items.length) % items.length;
      el.querySelectorAll("[data-i]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.i === at)));
      $(el, ".panel").innerHTML = render(items[at]);
    };
    on(el, "click", (e) => {
      const b = e.target.closest("[data-i]");
      if (b) show(+b.dataset.i);
    });
    show(0);
    return { show, next: () => show(at + 1), prev: () => show(at - 1) };
  }
  const dl = (pairs) => `<dl>${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;

  const ARCH = [
    ["Developer", "Writes code and the Dockerfile, or lets CI do the build.", "Git commit"],
    ["Source code", "The FastAPI service and its requirements.txt.", "A commit SHA worth using as a tag"],
    ["Dockerfile", "The recipe: base image, dependencies, user, start command.", "Text file in Git"],
    ["docker build", "BuildKit executes the recipe and caches unchanged steps.", "Layers plus an image config"],
    ["Container image", "Read-only layers and metadata, so far only on this machine.", "Local tag name:version"],
    ["Amazon ECR", "Stores blobs and manifests, checks IAM, scans, replicates, expires. <b>It never runs your container.</b>", "registry/repository@sha256:digest"],
    ["ECS", "Reads a task definition, pulls the image, keeps the desired number of tasks running.", "Containers on Fargate or EC2"],
    ["EKS", "Kubernetes schedules pods; each node's kubelet pulls the image.", "Pods on nodes"],
    ["Lambda", "A separate path: Lambda copies the image when you create or update the function, then runs it per event.", "Execution environments"],
  ].map(([name, what, artifact]) => ({ name, what, artifact }));

  const STAGES = [
    ["Write source", "Create the app.", "You", "git commit -m \"add health endpoint\"", "Source tree", "A commit to build from", "Secrets committed to Git"],
    ["Write Dockerfile", "Describe how to assemble the image.", "You", "code Dockerfile", "Dockerfile and .dockerignore", "A build context", "No .dockerignore, so .env and .git are copied in"],
    ["Build", "Execute each instruction.", "Docker BuildKit", "docker build -t ai-inference-api:v1 .", "Image in the local store", "Layers to identify and tag", "Daemon not running; dependency install fails"],
    ["Create layers", "Each filesystem change becomes a content-addressed layer.", "BuildKit", "docker history ai-inference-api:v1", "Layer digests and a config", "Stable order for cache reuse", "COPY . . before pip install defeats the cache"],
    ["Tag locally", "Add the registry name to the image.", "Docker", "docker tag ai-inference-api:v1 $REGISTRY/ai-inference-api:v1", "A second name, same image ID", "A tag that starts with the registry host", "Typo in account ID or Region"],
    ["Authenticate", "Turn IAM credentials into a 12-hour Docker login.", "AWS CLI and Docker", "aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $REGISTRY", "Stored Docker credential", "Login for this exact registry", "no basic auth credentials; AccessDeniedException"],
    ["Push", "Upload missing layers, then the manifest.", "Docker client and ECR API", "docker push $REGISTRY/ai-inference-api:v1", "Manifest and tag in ECR", "An existing repository", "RepositoryNotFoundException; tag already exists"],
    ["Store", "ECR keeps blobs encrypted at rest.", "ECR", "aws ecr list-images --repository-name ai-inference-api", "Repository entry", "A digest to refer to", "Looking in the wrong Region"],
    ["Get the digest", "SHA-256 of the manifest names the image permanently.", "ECR", "aws ecr describe-images --repository-name ai-inference-api --image-ids imageTag=v1", "sha256:…", "Deployments that pin it", "Confusing the local image ID with the manifest digest"],
    ["Scan", "Compare packages with known CVEs.", "ECR basic scanning or Amazon Inspector", "aws ecr describe-image-scan-findings --repository-name ai-inference-api --image-id imageTag=v1", "Findings by severity", "A gate decision", "Treating zero findings as proof of safety"],
    ["Pull", "Resolve the reference and download missing layers.", "Docker or containerd", "docker pull $REGISTRY/ai-inference-api@sha256:<digest>", "Image on the host", "Permission and a network route", "manifest unknown; timeout from a private subnet"],
    ["Deploy", "Point the runtime at the image.", "ECS, EKS or Lambda", "aws ecs update-service --cluster demo --service api --task-definition ai-inference-api", "Running containers", "Health checks that can fail the rollout", "CannotPullContainerError; ImagePullBackOff"],
  ].map(([name, what, who, cmd, artifact, next, fail]) => ({ name, what, who, cmd, artifact, next, fail }));

  const ERRORS = [
    ["AccessDeniedException", "The principal lacks an ECR action, or a repository policy or SCP denies it.", "aws sts get-caller-identity", "Grant the named action on the repository ARN; GetAuthorizationToken needs Resource \"*\"."],
    ["RepositoryNotFoundException", "The repository does not exist in the registry and Region you are addressing.", "aws ecr describe-repositories --region $AWS_REGION", "Create it, or fix the name or Region. A repository creation template can create it on push."],
    ["no basic auth credentials", "Docker has no valid login for the host in the image name, or the 12-hour token expired.", "docker logout $REGISTRY", "Log in again with exactly the same account and Region as the image URI."],
    ["Image tag does not exist", "No local image has that tag (push), or manifest unknown (pull).", "docker images\naws ecr list-images --repository-name ai-inference-api", "Run docker tag first, or use a tag or digest that exists."],
    ["Wrong AWS region", "The login, URI and CLI calls point at different Regions.", "aws configure get region", "Set AWS_REGION once and build the URI from it."],
    ["Wrong account ID", "The URI names another account's registry, so the request is denied or finds nothing.", "aws sts get-caller-identity --query Account --output text", "Derive the registry host from this command."],
    ["Docker daemon unavailable", "Cannot connect to the Docker daemon.", "docker version", "Start Docker Desktop or the docker service."],
    ["Insufficient disk space", "no space left on device during build or pull.", "docker system df", "Run docker builder prune, then remove unused images. Read what prune will delete before confirming."],
    ["ImageTagAlreadyExistsException", "Tag immutability is on and the tag is taken.", "aws ecr describe-images --repository-name ai-inference-api", "Push a new version. Do not turn immutability off to force it."],
  ].map(([name, cause, check, fix]) => ({ name, cause, check, fix }));

  const URI = [
    ["123456789012", "Account ID", "Also the registry ID: each account has one private registry per Region."],
    [".dkr.ecr.", "Service endpoint", "The Docker Registry API endpoint of ECR."],
    ["ap-south-1", "Region", "Repositories and get-login-password tokens are regional."],
    [".amazonaws.com", "AWS domain", "Everything up to here is the registry URI, the host you log in to."],
    ["/ai-inference-api", "Repository name", "May contain slashes, such as team/service. Host plus name is the repository URI."],
    [":v1.0", "Tag", "A readable pointer. Replace with @sha256:… to name exact content."],
  ].map(([name, part, why]) => ({ name, part, why }));

  const FINDINGS = [
    ["CRITICAL", "OS package: example-tls 1.0.0", "1.0.1", "Rebuild on a patched base image"],
    ["HIGH", "Python package: examplelib 2.3.0", "2.3.4", "Pin the fixed version (enhanced scanning only)"],
    ["MEDIUM", "OS package: example-xml 4.1", "4.2", "Update the base image"],
    ["LOW", "OS package: example-utils 8.0", "none yet", "Record and watch"],
  ];

  window.SIMS = {
    arch: (el) => picker(el, ARCH, (s) => `<h3>${s.name}</h3><p>${s.what}</p>${dl([["Produces", s.artifact]])}`),

    timeline(el) {
      const p = picker(el, STAGES, (s) => `<h3>${s.name}</h3><p>${s.what}</p>${dl([["Performed by", s.who], ["Artifact", s.artifact], ["Next stage expects", s.next], ["Common failure", s.fail]])}${C("bash", s.cmd)}`, "stages");
      const bar = document.createElement("div");
      bar.className = "row";
      bar.innerHTML = `<button type="button" data-a="prev">Previous</button><button type="button" data-a="play">Play</button><button type="button" data-a="next">Next</button>`;
      el.prepend(bar);
      let timer = null, ticks = 0;
      const stop = () => { clearInterval(timer); timer = null; $(bar, '[data-a="play"]').textContent = "Play"; };
      on(bar, "click", (e) => {
        const a = e.target.dataset.a;
        if (a === "prev") { stop(); p.prev(); }
        if (a === "next") { stop(); p.next(); }
        if (a !== "play") return;
        if (timer) return stop();
        p.show(0); ticks = 0; e.target.textContent = "Pause";
        timer = setInterval(() => { if (!el.isConnected || ++ticks >= STAGES.length) return stop(); p.next(); }, 2200);
      });
    },

    errors: (el) => picker(el, ERRORS, (s) => `<h3>${s.name}</h3>${dl([["Cause", s.cause], ["Fix", s.fix]])}<p>Diagnose with:</p>${C("bash", s.check)}`),

    uri: (el) => picker(el, URI, (s) => `<h3>${s.part}</h3><p>${s.why}</p>`, "uri"),

    layers(el) {
      const layers = [
        ["FROM python:3.13-slim", "Base OS and Python. Shared by every image built on it."],
        ["WORKDIR /app", "Sets the working directory."],
        ["COPY requirements.txt .", "Changes only when dependencies change."],
        ["RUN pip install -r requirements.txt", "The big layer. Cached while requirements are unchanged."],
        ["COPY main.py .", "Your code. Changes on almost every build."],
      ];
      let change = 0, writable = false;
      const draw = () => {
        const first = change === 0 ? 99 : change === 1 ? 4 : 2;
        el.innerHTML = `<div class="row"><button type="button" data-c="1" aria-pressed="${change === 1}">Edit main.py</button><button type="button" data-c="2" aria-pressed="${change === 2}">Edit requirements.txt</button><button type="button" data-run>${writable ? "docker rm" : "docker run"}</button></div>
        ${writable ? `<div class="panel layer rw"><b>Container layer (writable)</b>: logs, temp files. Gone after docker rm.</div>` : ""}
        ${layers.map((l, i) => `<div class="panel layer ${i >= first ? "rebuilt" : ""}" style="margin:3px 0;padding:8px 12px"><code>${l[0]}</code><br><small>${i >= first ? "rebuilt and pushed again" : change ? "reused from cache" : l[1]}</small></div>`).reverse().join("")}
        <p>The <b>image</b> is the read-only stack. A <b>container</b> is that stack plus one writable layer and a running process.</p>`;
      };
      on(el, "click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.c) change = change === +b.dataset.c ? 0 : +b.dataset.c;
        if ("run" in b.dataset) writable = !writable;
        draw();
      });
      draw();
    },

    versioning(el) {
      let state, immutable, pinned, deployed, running, n, log;
      const names = ["sha256:4f1c9a", "sha256:9ab27d", "sha256:c03e51", "sha256:7de8b2", "sha256:12af04", "sha256:e55c90"];
      const reset = () => {
        state = { tags: {}, digests: [] }; immutable = false; pinned = false; n = 1; log = "";
        for (const t of ["v1.0.0", "latest", "staging"]) state = Engine.pushTag(state, t, names[0], false).state;
        deployed = "latest"; running = names[0];
      };
      const push = (tag, digest) => {
        const out = Engine.pushTag(state, tag, digest, immutable);
        state = out.state;
        log = out.error ? `push ${tag}: ${out.error}. The tag stays where it was.` : `push ${tag} → ${digest}`;
        return !out.error;
      };
      const draw = () => {
        const resolved = pinned ? running : state.tags[deployed];
        el.innerHTML = `<div class="row"><label><input type="checkbox" data-imm ${immutable ? "checked" : ""}> Immutable repository</label>
          <button type="button" class="primary" data-build>Build and push a new version</button>
          <button type="button" data-latest>Push newest build as latest</button><button type="button" data-reset>Reset</button></div>
          <div>${[...state.digests].reverse().map((d) => {
            const tags = Object.keys(state.tags).filter((t) => state.tags[t] === d);
            return `<div class="digest ${d === resolved ? "live" : ""}">${fp(d)}<code>${d}</code>${tags.map((t) => `<span class="tag">${t}</span>`).join("") || `<span class="tag none">untagged</span>`}${d === resolved ? "<b>new tasks start this</b>" : ""}</div>`;
          }).join("")}</div>
          <div class="row"><label>Deploy <select data-dep>${Object.keys(state.tags).map((t) => `<option ${t === deployed ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label><input type="checkbox" data-pin ${pinned ? "checked" : ""}> Pin the digest in the manifest</label></div>
          <p aria-live="polite">${log}</p>
          <p>${pinned ? `The manifest says <code>@${resolved}</code>. Pushes cannot change what runs.` : `The manifest says <code>:${deployed}</code>, which resolves to <code>${resolved}</code> at the moment a task starts.`}</p>`;
      };
      on(el, "click", (e) => {
        const d = e.target.dataset;
        if ("build" in d) {
          if (n >= names.length) log = "That is every build in this demo. Press Reset.";
          else { push(`v1.0.${n}`, names[n]); n += 1; }
        } else if ("latest" in d) push("latest", names[n - 1]);
        else if ("reset" in d) reset();
        else return;
        draw();
      });
      on(el, "change", (e) => {
        const t = e.target;
        if ("imm" in t.dataset) immutable = t.checked;
        if ("dep" in t.dataset) { deployed = t.value; running = state.tags[deployed]; }
        if ("pin" in t.dataset) { pinned = t.checked; running = state.tags[deployed]; }
        draw();
      });
      reset(); draw();
    },

    lifecycle(el) {
      const img = (id, pushed, tags = [id]) => ({ id, tags, pushed, pulled: null });
      const base = [img("dev-001", 20), img("dev-002", 9), img("dev-003", 2), img("test-001", 30), img("test-002", 12),
        img("staging-001", 40), img("prod-001", 400), img("prod-002", 45), img("untagged-image", 21, [])];
      const extra = [3, 4, 5, 6, 7].map((i) => img(`test-00${i}`, 12 - i)).concat([2, 3, 4].map((i) => img(`staging-00${i}`, 30 - i * 6)));
      const RULES = [
        { on: true, p: 1, label: "Retain production: prod*, keep newest", kind: "count", n: 100, sel: { tagStatus: "tagged", tagPatternList: ["prod*"] } },
        { on: true, p: 2, label: "Expire dev* older than (days)", kind: "age", n: 7, sel: { tagStatus: "tagged", tagPatternList: ["dev*"] } },
        { on: true, p: 3, label: "test*: keep newest", kind: "count", n: 5, sel: { tagStatus: "tagged", tagPatternList: ["test*"] } },
        { on: true, p: 4, label: "staging*: keep newest", kind: "count", n: 3, sel: { tagStatus: "tagged", tagPatternList: ["staging*"] } },
        { on: true, p: 5, label: "Expire untagged older than (days)", kind: "age", n: 14, sel: { tagStatus: "untagged" } },
        { on: false, p: 6, label: "Broad cleanup: * older than (days)", kind: "age", n: 30, sel: { tagStatus: "tagged", tagPatternList: ["*"] } },
      ];
      let rules, more;
      const reset = () => { rules = RULES.map((r) => ({ ...r })); more = false; };
      const policy = () => ({
        rules: rules.filter((r) => r.on).sort((a, b) => a.p - b.p).map((r) => ({
          rulePriority: r.p, description: r.label,
          selection: { ...r.sel, countType: r.kind === "age" ? "sinceImagePushed" : "imageCountMoreThan", ...(r.kind === "age" ? { countUnit: "days" } : {}), countNumber: r.n },
          action: { type: "expire" },
        })),
      });
      const draw = () => {
        const images = more ? base.concat(extra) : base, pol = policy(), errors = Engine.validate(pol);
        const res = errors.length ? null : Engine.evaluate(images, pol);
        const gone = res ? Object.values(res).filter((v) => v.outcome === "expired").length : 0;
        el.innerHTML = `${T(["On", "Rule", "Priority", "Number"], rules.map((r, i) => [
          `<input type="checkbox" aria-label="enable ${r.label}" data-i="${i}" data-k="on" ${r.on ? "checked" : ""}>`, r.label,
          `<input type="number" min="1" aria-label="priority of ${r.label}" data-i="${i}" data-k="p" value="${r.p}">`,
          `<input type="number" min="1" aria-label="number for ${r.label}" data-i="${i}" data-k="n" value="${r.n}">`]))}
          <div class="row"><button type="button" data-more aria-pressed="${more}">Add a month of builds</button>
          <button type="button" data-danger>Mistake: broad rule first</button><button type="button" data-reset>Reset</button></div>
          ${errors.length ? `<div class="warn" role="alert"><b>ECR would reject this policy.</b><br>${errors.map(esc).join("<br>")}</div>` :
            `<p aria-live="polite"><b>${gone} of ${images.length}</b> images would expire. Nothing is deleted: this runs in your browser.</p>` +
            T(["Image", "Age in days", "Result", "Why"], images.map((i) => [`<code>${i.id}</code>`, i.pushed, `<span class="${res[i.id].outcome}">${res[i.id].outcome}</span>`, res[i.id].reason]))}
          <details><summary>Policy JSON for these settings</summary>${C("json", JSON.stringify(pol, null, 2))}</details>`;
      };
      on(el, "click", (e) => {
        const d = e.target.dataset;
        if ("more" in d) more = !more;
        else if ("reset" in d) reset();
        else if ("danger" in d) { rules[5].on = true; rules.forEach((r, i) => { r.p = i === 5 ? 1 : i + 2; }); }
        else return;
        draw();
      });
      on(el, "change", (e) => {
        const d = e.target.dataset;
        if (!d.k) return;
        rules[+d.i][d.k] = d.k === "on" ? e.target.checked : parseInt(e.target.value, 10) || 0;
        const open = $(el, "details")?.open;
        draw();
        if (open && $(el, "details")) $(el, "details").open = true;
      });
      reset(); draw();
    },

    scan(el) {
      const order = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
      let gate = 1;
      const draw = () => {
        const blocking = FINDINGS.filter((f) => order.indexOf(f[0]) <= gate).length;
        el.innerHTML = `<div class="note">Illustrative findings. These packages and versions are made up.</div>
          <label>Block the release at <select data-gate>${order.map((s, i) => `<option value="${i}" ${i === gate ? "selected" : ""}>${s} and above</option>`).join("")}</select></label>
          ${T(["Severity", "Finding", "Fixed in", "Action"], FINDINGS.map((f) => [`<span class="sev ${f[0]}">${f[0]}</span>`, f[1], f[2], f[3]]))}
          <p aria-live="polite"><b class="${blocking ? "expired" : "retained"}">${blocking ? `Release blocked: ${blocking} finding(s)` : "Release allowed"}</b></p>`;
      };
      on(el, "change", (e) => { gate = +e.target.value; draw(); });
      draw();
    },
  };
})();
