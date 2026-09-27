# 7. CI/CD pipeline

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 7.1 Workflows

| Workflow | Trigger | Jobs |
| --- | --- | --- |
| `pr.yml` | pull request | Jobs run in the gate order of §7.4. **Per changed unit** (path-filtered matrix; changes to `platform/` or `contracts/` fan out to their dependents): lint → typecheck → unit tests → contract tests → regression suite → `just bench` vs baseline → `docker build` (no push) → hadolint. **Per changed model**: data-schema validation → `just eval` vs baseline (quality, RAG/agent metrics, tokens, cost) → threshold gate. **Repo-wide**: boundaries (import-linter, eslint), contracts (spectral, asyncapi, oasdiff breaking check), contract-coverage, config-lint, `sdlc-gates` for the current phase, trace (a new BR-tagged code path needs a test), commitlint, isolation (sparse-checkout test per unit), security (gitleaks, semgrep, trivy fs), profile checks (§13) |
| `main.yml` | push to `main` | Rebuild changed units → SBOM (syft) → image scan (trivy) → sign (cosign) → push to registry with tag `sha-<short>` → **deploy `dev`** (kustomize overlay) → smoke tests → e2e on `dev` |
| `release.yml` | push to `release/*` or tag `v*` | Promote the same signed digest (no rebuild) → **deploy `uat`** (requires `phase ≥ uat`) → e2e + perf (k6 vs NFR thresholds) + DAST (ZAP baseline) → publish results to `docs/sdlc/04-uat/results.md` via PR → **deploy `prod`** (GitHub Environment `prod` with required reviewers = `owners.product` + `owners.tech`, plus `owners.security` when a profile is active; requires UAT sign-off on the tagged commit and `phase ≥ release`) → post-deploy smoke tests → auto-rollback on failure |
| `model-train.yml` | manual / schedule | Train or fine-tune in a CI runner or remote job → register a candidate in the model registry → full eval suite → a candidate is promoted to `staging` only if it beats the baseline on all thresholds → a human approves promotion to `production` through the `prod` environment |
| `security.yml` | weekly + on PR | gitleaks, trivy (images + deps), semgrep, dependency review, OpenSSF Scorecard |
| `config-lint.yml` | changes to `.claude/**`, `CLAUDE.md`, `templates/**` | `config_lint.py` + hook tests + skill evals (quick subset) |
| `ai-review.yml` | PR marked ready for review | Runs the gate agents headless (`claude -p` or `anthropics/claude-code-action`) against the diff and the plan, and posts findings as PR review comments. **Not a required check** (§7.4) |
| `hotfix.yml` | push to `hotfix/*` | Security + targeted regression + smoke gates only → deploy `uat` (smoke) → `prod` with the same environment approval → opens the merge-back PR to `main` (§10.5) |
| `issue-triage.yml` | issue opened / labelled | Applies labels from the template, adds the issue to the project board, and pings `CODEOWNERS` for the unit label. With the Claude Code GitHub Action installed, an `@claude` mention can draft a reproduction and a failing test on a branch (the triage skill, §10.1) |

### 7.2 Environments and promotion

| Env | Deployed by | Data | Gate to enter |
| --- | --- | --- | --- |
| `local` | `just up` | synthetic | none |
| `dev` | `main.yml`, automatically | synthetic | PR CI green |
| `uat` | `release.yml` | synthetic or approved de-identified | `phase ≥ uat`, release branch, e2e green on `dev` |
| `prod` | `release.yml` + human approval | real | UAT signed off, prod reviewers approve, change ticket linked |

- **Build once, promote the digest.** The image that passed UAT is exactly
  the image that runs in prod.
- **Rollback.** Every release records the previous digest in
  `05-release/<version>/rollback.md`. `just rollback env=prod` re-applies it.
  The deploy job runs the rollback automatically when post-deploy smoke tests
  fail. Database migrations must be backward compatible for one release
  (expand, then contract).
- **Models promote separately.** A model version is promoted in the registry
  on its own schedule, but a prod model promotion goes through the same `prod`
  environment approval. The serving config pins a registry version, never
  `latest`.
- **Later (GitOps):** replace the push-based deploy with Argo CD watching
  `infra/k8s/overlays/*` once there is more than one cluster.

### 7.3 Pull request template (`.github/pull_request_template.md`)

```markdown
## What / why
Refs: BR-### | CR-### | Fixes # · Plan: docs/plans/<ID>-<slug>.md
## Evidence
- [ ] Tests added/updated (list) · [ ] Eval report (models) · [ ] Screenshots (UI)
## Risk and rollback
Blast radius: · Migration: none | expand | contract · Rollback: <how>
## Checklist
- [ ] Contract changed first (if interface) · [ ] ADR (if architectural) · [ ] Runbook updated (if ops-visible)
```

### 7.4 Gate order and authority

**Principle: AI recommends, and deterministic policy gates block.** Only CI
jobs with reproducible pass/fail results are GitHub required status checks.
No AI reviewer, including Claude acting as orchestrator, can override one.
Branch protection disallows bypass for everyone except an audited
break-glass admin.

| # | Gate | Type | Hard-blocks on |
| --- | --- | --- | --- |
| 1 | Static | deterministic | lint, typecheck, boundary violation, contract invalid or breaking without an ADR label |
| 2 | Security | deterministic | secret detected (gitleaks), critical/high CVE with a fix available (trivy), SAST high finding: SQL injection, unsafe deserialization, etc. (semgrep), PII/PHI in code/fixtures/logs (Presidio, with a profile active), policy violation (conftest), unpinned action or image |
| 3 | Tests + regression | deterministic | any unit/contract/integration failure; any existing regression test, golden dataset, or golden response changed without an ADR; API or schema backward-compatibility broken |
| 4 | Performance | deterministic | a benchmark exceeds baseline by more than the tolerance in `<unit>/bench/thresholds.yaml` (latency p95, memory, query count, throughput, tokens per request, cost per request) |
| 5 | AI eval | deterministic (scored) | a model/RAG/agent metric below `evals/thresholds.yaml` (§8.1) |
| 6 | Alignment | deterministic part: trace + gate | a BR/NFR without a test, a plan task without its evidence, a phase gate not met |
| 7 | AI review | advisory | never blocks. Findings become PR comments. A recurring finding becomes a new deterministic rule (semgrep/ast-grep/test), so it can block next time |
| 8 | Human review | required approval | CODEOWNERS approval; `owners.security` too when a profile is active and security-scoped paths changed |

Regression (gate 3) and performance (gate 4) are separate on purpose.
Regression asks whether existing behaviour still works. Performance asks
whether it got slower or more expensive. Each has its own baseline and
tolerance.
