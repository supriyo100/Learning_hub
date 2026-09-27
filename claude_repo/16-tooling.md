# 16. Tooling catalog

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

**Adopt** means it's part of the initial build. **Later** means adopt when
the trigger appears. **Skip** means it was considered and rejected.

### 16.1 Build, deps, tasks

| Tool | Role | Verdict | Notes |
| --- | --- | --- | --- |
| `casey/just` | task runner | **Adopt** | One command definition for hooks, pre-commit, and CI |
| `astral-sh/uv` | Python deps + workspaces | **Adopt** | `platform/python/*` as workspace members |
| `pnpm/pnpm` | Node deps + workspaces | **Adopt** | Strict `node_modules` prevents phantom imports |
| `copier-org/copier` | templating with update | **Adopt** | §12 |
| `vercel/turborepo` | TS task graph + cache | Later | Trigger: more than 3 Node packages, or TS CI over 5 min |
| `nrwl/nx`, Bazel, Pants | monorepo build systems | Skip | Heavier than the problem |

### 16.2 Code quality

| Tool | Role | Verdict |
| --- | --- | --- |
| `astral-sh/ruff`, `python/mypy` (or pyright, not both) | Python lint/format/types | **Adopt** |
| `seddonym/import-linter` | Python boundaries | **Adopt** |
| `pydantic/pydantic-settings`, `colinhacks/zod` | env-driven config | **Adopt** |
| `eslint` + `typescript-eslint`, `prettier` | TS lint/format + boundaries | **Adopt** |
| `pytest` (+cov, xdist), `vitest` | unit tests | **Adopt** |
| `ionelmc/pytest-benchmark`, `vitest bench` | micro-benchmarks vs baseline (gate 4) | **Adopt** |
| `testcontainers` | real deps in integration tests | **Adopt** once the first DB exists |
| `ast-grep/ast-grep` | structural rules | Later: a rule regex can't express |

### 16.3 Contracts

| Tool | Role | Verdict |
| --- | --- | --- |
| `stoplightio/spectral`, `asyncapi/cli` | contract lint | **Adopt** |
| `oasdiff/oasdiff` | breaking-change detection | **Adopt** |
| `schemathesis/schemathesis` | property-based API tests from OpenAPI | **Adopt** |
| `openapi-python-client`, `hey-api/openapi-ts` | client generation | Later: the second consumer of an API |
| `bufbuild/buf` | protobuf | Skip unless gRPC |

### 16.4 Models and AI

| Tool | Role | Verdict | Notes |
| --- | --- | --- | --- |
| `mlflow/mlflow` | experiment tracking + model registry | **Adopt** (when a trained model exists) | Registry stages drive §7.2 model promotion |
| `promptfoo/promptfoo` or a pytest eval harness | LLM evals, red-team cases | **Adopt** (when an LLM model exists) | Runs in `pr.yml` for changed prompts |
| `unionai-oss/pandera` | dataframe schema validation | **Adopt** | Data contracts in `models/*/data/` |
| `explodinggradients/ragas` | RAG metrics (context precision/recall, faithfulness, answer relevance) | **Adopt** (when a RAG model exists) | Feeds §8.1 thresholds |
| `confident-ai/deepeval` | LLM/RAG/agent metrics as pytest tests (incl. tool-correctness) | **Adopt** (when an agent model exists) | Pick one of Ragas/DeepEval per metric; don't double-score |
| `iterative/dvc` | large data/model versioning | Later | Trigger: datasets too large for the registry or object storage conventions |
| `evidentlyai/evidently` | drift + quality monitoring | Later | Trigger: first model in prod |
| `microsoft/presidio` | PII/PHI detection + redaction | **Adopt** with `regulated-data` | Scans fixtures, logs, eval sets |
| `NVIDIA/NeMo-Guardrails` or custom filters | LLM guardrails | Later | Trigger: user-facing generative output |

### 16.5 Containers, deploy, infra

| Tool | Role | Verdict |
| --- | --- | --- |
| `docker/compose` (`compose watch`) | local dev loop | **Adopt** |
| `kubernetes-sigs/kustomize`, `kubernetes-sigs/kind` | per-unit manifests; local k8s | **Adopt** |
| `hadolint`, `kube-linter` | Dockerfile + manifest lint | **Adopt** |
| `aquasecurity/trivy`, `anchore/syft`, `sigstore/cosign` | scan, SBOM, sign | **Adopt** |
| `opentofu/opentofu` (or Terraform) | cloud resources | **Adopt** when cloud resources exist |
| `open-policy-agent/conftest` | policy tests on manifests/IaC | **Adopt** with `regulated-data` |
| `argoproj/argo-cd` | GitOps deploy | Later: more than one cluster |
| `helm/helm` | charts | Skip: kustomize is enough |
| `GoogleContainerTools/distroless` | minimal base images | Later: hardening pass before the first internet-facing deploy |

### 16.6 QA and security testing

| Tool | Role | Verdict |
| --- | --- | --- |
| `microsoft/playwright` + `axe-core` | e2e + accessibility | **Adopt** |
| `grafana/k6` | performance vs NFRs | **Adopt** |
| `zaproxy/zaproxy` (baseline action) | DAST on `uat` | **Adopt** |
| `semgrep/semgrep`, `gitleaks/gitleaks` | SAST, secrets | **Adopt** |

### 16.7 Observability

| Tool | Role | Verdict |
| --- | --- | --- |
| OpenTelemetry (python, js) | traces/metrics/logs | **Adopt** (init stub in templates) |
| `hynek/structlog`, `pinojs/pino` | structured logs (with redaction) | **Adopt** |
| `grafana/docker-otel-lgtm` | local all-in-one backend | Later: first multi-unit bug that one log can't explain |

### 16.8 Git, CI, releases

| Tool | Role | Verdict |
| --- | --- | --- |
| `pre-commit`, `commitlint`, `editorconfig` | local hygiene | **Adopt** |
| `dorny/paths-filter`, `astral-sh/setup-uv`, `pnpm/action-setup`, `actions/cache` | CI matrix + setup | **Adopt** |
| `googleapis/release-please` | changelog + version bumps | **Adopt** at first release |
| Dependabot (or Renovate) | dependency updates | **Adopt** |
| `nektos/act` | run Actions locally | Adopt (dev tool) |
| `anthropics/claude-code-action` | `@claude` in issues/PRs for triage and review | Later: after the triage skill has evals |

### 16.9 Agent tooling

| Tool | Role | Verdict | Notes |
| --- | --- | --- | --- |
| Claude Code docs (hooks, settings, skills, subagents, plugins) | reference for `.claude/` | **Adopt** as reference | Check hook payload shapes against current docs |
| `anthropics/skills` (skill-creator) | authoring + evaluating skills | **Adopt** | `CL008` requires `evals/` |
| `obra/superpowers` | process skills | **Adopt** (user-level, not vendored) | Listed in `README.md` setup |
| graphify | knowledge graph + query | **Adopt** | Only `graph.json` is tracked; `just graph` |
| `yamadashy/repomix` | pack a unit | **Adopt** | Outputs gitignored |
| `openai/tiktoken` | token budget proxy | **Adopt** | For `CL002`/`CL003` |
| `oraios/serena` (MCP) | LSP symbol navigation: find symbol, references, edit by symbol | **Adopt** | Reads one function instead of a whole file; complements graphify (graph = relationships, LSP = definitions) |
| `upstash/context7` (MCP) | current, version-specific library docs on demand | **Adopt** | Fetches only the relevant doc section; prevents hallucinated APIs and retry loops |

### 16.10 Productivity and token efficiency

These tools make Claude and humans faster while keeping each session's
context small. §4.1 explains how each one is wired in.

| Tool | Role | Verdict | Why it saves tokens / time |
| --- | --- | --- | --- |
| `BurntSushi/ripgrep` (`rg`), `sharkdp/fd` | fast search / file find | **Adopt** | Precise hits instead of directory dumps; respects `.gitignore` |
| `ast-grep/ast-grep` | structural search and rewrite | **Adopt** | Matches code by shape across languages; one query replaces many greps and reads |
| `jqlang/jq`, `mikefarah/yq` | JSON/YAML filtering | **Adopt** | Skills pull only the needed fields from API, k8s, and CI output |
| `cli/cli` (`gh`) | GitHub from the shell | **Adopt** | `--json --jq` output is compact, with no MCP schema overhead. Preferred over the GitHub MCP server |
| `yamadashy/repomix` (`--compress`) | compressed unit packs | **Adopt** | Signatures-only packs for review and hand-off |
| graphify + `check_graph.py` | relationship queries | **Adopt** | Answers "what depends on X" without reading the dependents |
| `oraios/serena`, `upstash/context7` | symbol reads, library docs | **Adopt** | See §16.9 |
| `ryoppippi/ccusage` | token/cost reporting from local Claude Code logs | **Adopt** (dev tool) | Makes spend visible per project/session; spot regressions after config changes |
| Claude Code status line (`/statusline`, or a community status line such as `sirmalloc/ccstatusline`) | shows model, context %, branch | **Adopt** (dev tool) | Signals when to `/compact` or `/clear` before auto-compaction |
| `/fewer-permission-prompts` (built-in skill) | allowlists common read-only commands | **Adopt** | Fewer interruptions; run once after the first week |
| Claude Code subagents (`Explore`, repo agents with `model: haiku`) | isolated exploration | **Adopt** | Search output never enters the main thread |
| Git worktrees (`superpowers:using-git-worktrees`) | parallel isolated tasks | **Adopt** | Parallel agents without context or file collisions |
| `claude -p` headless + `anthropics/claude-code-action` | automation in CI | **Adopt** at Build | Triage drafts, release notes, and PR review run unattended with `--max-turns` caps |
| `/schedule`, `/loop` (built-in) | recurring agents | Later | Trigger: a recurring manual check (nightly eval summary, dependency review) |
| `superpowers` process skills | plans, TDD, verification | **Adopt** (user-level) | Plans written once and executed task-by-task avoid re-exploration; verification avoids rework loops |
| `astral-sh/uv`, `pnpm` | fast installs | **Adopt** | Shorter feedback loops in hooks and CI |
| `pytest-xdist`, `pytest-testmon` | parallel / affected-only tests | **Adopt** xdist; Later testmon | testmon runs only tests touched by the change. Trigger: suite over 2 min |
| `watchexec/watchexec` | re-run on change | Adopt (dev tool) | Humans get instant feedback without asking Claude to re-run |
| `tokei` / `boyter/scc` | code size overview | Adopt (dev tool) | One-line repo sizing instead of listing directories |
| `dandavison/delta`, `Wilfred/difftastic` | readable diffs | Adopt (dev tool, human-facing) | Faster human review of Claude's changes |
| Pre-commit + `format_on_edit` hook | auto-format | **Adopt** | Claude never spends turns fixing formatting by hand |

### 16.11 Deliberately left out

- **Monorepo build systems** (Nx, Bazel, Pants): solve a scale problem most projects won't hit.
- **Helm**: kustomize + kube-linter gives per-unit independence with less machinery.
- **A docs site**: `docs/` is read in-repo. Add mkdocs-material at the end if stakeholders need a rendered view.
- **Parallel agent-config trees** (`.cursor/`, `.agent/`, ...): `.claude/` is the single source of truth. Generate other tools' config from it if they are ever needed.
- **LangGraph / CrewAI / a custom multi-agent framework for the SDLC itself**: Claude Code (the main session plus subagents, skills, hooks, and headless `claude -p` in CI) is already the orchestrator, so a second framework would duplicate it. LangGraph remains a reasonable choice *inside the product*, for example for the application's own RAG/agent runtime, decided by an ADR in that model package.
- **Nested agent hierarchies (leads that dispatch specialists)**: subagents cannot spawn subagents. The hierarchy lives in the plan's sections, and the main session dispatches (§5.4).
- **One log file per agent per day**: the orchestrator already receives every report, so one daily log with per-task entries (§5.7) carries the same evidence for fewer tokens.
- **External project-management tools as the source of truth**: GitHub Issues/Projects hold the work, `docs/sdlc/` holds the requirements, and both are linked by ID.
