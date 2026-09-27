# 5. Rules, skills, agents

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 5.1 Root `.claude/rules/` (cross-cutting only)

| File | `paths:` | Content |
| --- | --- | --- |
| `git.md` | (global) | Conventional commits whose scope is the unit name; the footer carries `Refs: BR-###` or `Fixes #n`; small diffs; never commit `.env*` or generated outputs; lockfiles change only alongside a dependency change |
| `security.md` | (global) | Secrets via env only; parameterized queries; external input is untrusted; authn/authz through `platform/*/auth`; no secrets or sensitive data in logs, tests, or fixtures; gitleaks runs in pre-commit and CI |
| `sdlc.md` | `docs/sdlc/**` | Use the templates in `docs/sdlc/templates/`; IDs are never reused; every BR has acceptance criteria; never edit sign-offs or `trace-matrix.md` |
| `contracts.md` | `contracts/**`, `services/*/src/**`, `models/*/serving/**` | Interface changes start in `contracts/`; a breaking change needs an ADR and a version bump; run `just contracts-lint` |
| `models.md` | `models/**` | Every model change runs `just eval`; thresholds live in `evals/thresholds.yaml` and may only move with an ADR; prompts are versioned files, never inline strings; update `model-card.md`; seeds fixed; no training on eval data |
| `infra.md` | `infra/**`, `**/Dockerfile`, `.github/workflows/**` | Non-root containers; liveness ≠ readiness; resource limits set; pinned images and pinned action SHAs; every deploy has a rollback |
| `python.md` | `**/*.py` | Type hints on public functions; logging via `platform/python/obs`; `ruff` + `mypy --strict`; pydantic-settings; pytest fixtures |
| `typescript.md` | `**/*.{ts,tsx}` | `strict: true`; no `any` at module boundaries; API calls via `platform/ts/api-client`; vitest; accessible components |
| `testing.md` | `services/**`, `models/**`, `qa/**` | Regression test first for every bug; tests reference BR IDs (`@pytest.mark.br("BR-012")` / `test.describe("BR-012 ...")`); no live infra, use testcontainers; synthetic fixtures only |

Unit-specific rules go in the unit's `CLAUDE.md` so they travel with a split.
Profiles (§13) add further rule files.

### 5.2 Root `.claude/skills/`

#### Phase skills

| Skill | Purpose |
| --- | --- |
| `scope` | Interviews the user one question at a time, fills `01-scoping/*.md` from the template, proposes profiles for `PROJECT.yaml`, and ends by drafting a sign-off request (it does not sign) |
| `brd` | Turns the scope into `02-brd/brd.md`: BR/NFR IDs, acceptance criteria in Given/When/Then, data inventory with classifications, and out-of-scope items. Runs `requirements-reviewer` and `just gate brd` |
| `poc` | Writes `03-poc/poc-plan.md` (hypotheses, eval metrics, thresholds, time box), scaffolds throwaway code under `poc/` (gitignored from CI builds), records `eval-report.md`, and drafts the go/no-go |
| `uat-plan` | Generates `04-uat/scenarios/UAT-###.md` from BR acceptance criteria and maps each scenario to e2e specs where they can be automated. Keeps `results.md` and `defects.md` in sync with issues |
| `release` | Cuts `release/<semver>`, generates release notes from conventional commits and the BR/CR list, fills in `runbook.md`, `rollback.md`, and `checklist.md`, and opens the prod deployment PR |
| `trace` | Runs `tools/sdlc/trace.py`, regenerates `trace-matrix.md` (BR → code → tests → UAT → release), and explains the gaps |

#### Engineering skills

| Skill | Purpose |
| --- | --- |
| `pm` | The orchestrator playbook (§5.4). Classifies the intake lane, writes or updates `docs/plans/<ID>-<slug>.md`, asks for human approval on non-trivial plans, dispatches builder subagents per task, runs gate agents on the result, and records each agent's report in the work log. Never implements code itself beyond glue |
| `new-service` | `copier copy templates/<type> services/<name>`, then adds the contract stub, CI matrix entry, compose service, kustomize base and overlays, runbook stub, and boundary ADR stub. Ends with `just config-lint` |
| `new-model` | `copier copy templates/model-python models/<name>`, then adds `evals/thresholds.yaml`, the model card, the serving contract, a CI eval job entry, and a model ADR stub |
| `model-eval` | Runs `just eval model=<name>`, compares against the registered baseline, writes a dated eval report, and flags any threshold regression |
| `contract-change` | Edit contract → spectral lint → oasdiff breaking check → regenerate clients → update consumers → ADR if breaking |
| `update-services` | `copier update` on every unit behind its template version; shows the diff; never auto-commits |
| `run-service` | Starts one unit or `just up`, waits for health checks, and knows the startup order and port table |

#### Operate and knowledge skills

| Skill | Purpose |
| --- | --- |
| `triage` | Takes an issue: reproduce → classify severity → label unit and BR → write a failing regression test → hand off to a fix branch (§10.1) |
| `incident` | Runs the incident runbook: timeline, mitigation or rollback commands, comms template. Afterwards it drafts `docs/postmortems/<date>-<slug>.md` |
| `hotfix` | The shortened lane (§10.5): branch from the prod tag, minimal fix with a regression test, targeted regression and security gates, deploy PR, merge back to `main`, and a follow-up issue for the permanent fix |
| `upgrade` | The maintenance lane (§10.6): reads the changelog and breaking changes, finds call sites with the graph and `ast-grep`, runs the benchmark before and after, and prepares the PR with a compatibility note |
| `change-request` | Creates `CR-###.md`, runs impact analysis (BRs, contracts, models, and tests affected, via graph and trace), and bumps the BRD version when accepted |
| `retire` | Runs the Retire phase (§2.1): finds consumers via contract usage and the graph, drafts the deprecation and migration notices, the data retention and deletion plan, and the access revocation list, then the IaC destroy plan. Destructive steps run only through CI with approval |
| `adapt` | Applies the adaptation rules (§19): matches a new BR/CR/ADR/postmortem or a repeated finding against the trigger table, then proposes project-layer diffs with load level and token cost, plus core-upstream candidates. Never edits core, thresholds, sign-offs, or `PROJECT.yaml` phase/profiles |
| `adr` | Creates `docs/adr/NNNN-<slug>.md` from the template and updates the index |
| `work-log` | Appends `docs/work/DD-MM-YYYY.md` from the session, with one entry per task in the agent-report format (§5.7). Refuses to invent verification results. Runs `session_signature.py record` |
| `promote-pattern` | Writes a validated finding to `docs/knowledge/patterns/` with provenance (§11) |
| `config-lint` | Runs `config_lint.py`, explains failing rule IDs, and offers the fix |

Each skill ships an `evals/` folder with 2–3 prompt/expected-behaviour cases,
run via `skill-creator`, so a skill edit can be checked rather than eyeballed.

### 5.3 Root `.claude/agents/`: gate agents (read-only)

Gate agents review. They never write code, and they never review work they
produced. Their findings are advisory (§7.4): they post PR comments and can
propose a deterministic check, but they cannot block a merge on their own.

| Agent | Tools | Trigger |
| --- | --- | --- |
| `alignment-auditor` | Read, Grep, Glob, Bash(`python tools/sdlc/trace.py*`), Bash(`python tools/claude_support/check_graph.py*`) | Before a PR leaves draft, and on every plan update. Checks BR/NFR ↔ plan ↔ contracts ↔ code ↔ tests ↔ docs ↔ deploy config. Example: an NFR says data is encrypted at rest, but a repository writes plaintext. It reports each violation with the requirement, the evidence, and a proposed deterministic check (§7.4) |
| `perf-reviewer` | Read, Grep, Glob, Bash(`just bench*`) | After changes on a hot path, a query, a model, or a prompt. Compares benchmark output with the baseline (latency, memory, query count, tokens, cost) and flags N+1 queries, unbounded loads, and missing pagination or caching |
| `requirements-reviewer` | Read, Grep, Glob | After changes in `docs/sdlc/01-scoping/` or `02-brd/` or a CR. Flags untestable or ambiguous requirements, missing acceptance criteria, unmeasurable NFRs, conflicting BRs, and unclassified data |
| `contract-reviewer` | Read, Grep, Glob | After changes under `contracts/` or an API/event layer. Flags breaking changes, missing versions, and undeclared cross-unit calls |
| `model-eval-reviewer` | Read, Grep, Glob, Bash(`just eval*`) | After changes under `models/`. Flags threshold regressions, eval-data leakage, missing model-card updates, unversioned prompts, and missing guardrail tests |
| `qa-reviewer` | Read, Grep, Glob, Bash(`python tools/sdlc/trace.py*`) | Before UAT and release, and after triage. Flags BRs without tests, flaky or skipped tests, and bugs without regression tests |
| `ui-reviewer` | Read, Grep, Glob | After UI changes. Checks accessibility, that API calls go through the api-client, that error/loading/empty states exist, and that no sensitive data is kept in browser storage |
| `security-reviewer` | Read, Grep, Glob | After changes to auth, data handling, `infra/`, or profile-scoped paths. Runs the active profile's checklist (§13) |
| `infra-reviewer` | Read, Grep, Glob | After changes under `infra/` or workflows. Checks probes, limits, secrets, image and action pinning, and that a rollback path exists |
| `config-auditor` | Read, Grep, Glob, Bash(`python tools/claude_support/config_lint.py`) | After changes to `.claude/**`, any `CLAUDE.md`, or `templates/**`. Checks dead references, budgets, and template drift |

Domain-specific auditors are added per unit once the domain exists, named `<unit>-<role>.md`.

Every agent declares `model:` in its frontmatter (`CL013`). By default,
`config-auditor` and `qa-reviewer` use `haiku` because their work is
mechanical checks. `requirements-reviewer`, `contract-reviewer`,
`ui-reviewer`, `infra-reviewer`, and `perf-reviewer` use `sonnet`.
`security-reviewer`, `model-eval-reviewer`, and `alignment-auditor` use the
top model, because a missed finding there costs more than the tokens.

Orchestration (agent organization, builder agents, agent contract, plan rules, report format) is §5.4–5.7 in [05b-orchestration.md](05b-orchestration.md).
