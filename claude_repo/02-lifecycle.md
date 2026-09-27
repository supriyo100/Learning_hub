# 2. The lifecycle: phases, tracks, and gates

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 2.1 Delivery phases

| # | Phase | Goal | Artifact(s) in `docs/sdlc/` | Skill | Reviewer agent | Exit gate (checked by `just gate <phase>`) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Scoping** | Agree on the problem, users, success metrics, constraints, and risks | `01-scoping/scope.md`, `risks.md`, `stakeholders.md` | `/scope` | `requirements-reviewer` | Every template section is filled in, metrics are measurable, profiles are chosen in `PROJECT.yaml`, and `signoff.md` is signed |
| 2 | **BRD** | Testable business and non-functional requirements | `02-brd/brd.md` (BR-###, NFR-###), `glossary.md`, `data-inventory.md` | `/brd` | `requirements-reviewer` | Every BR has acceptance criteria, every NFR has a measurable threshold, data sources and classifications are listed, and `signoff.md` is signed |
| 3 | **POC** | Prove the riskiest assumptions, especially model feasibility | `03-poc/poc-plan.md`, `eval-report.md`, `go-no-go.md` | `/poc` | `model-eval-reviewer` | Eval results meet the thresholds set in the plan, the architecture ADRs are accepted, and the go/no-go is signed |
| — | **Build** | Backend → Model → UI → QA tracks (§2.2) | code, contracts, model cards, tests | per-track skills | per-track agents | CI green on `main`, trace matrix has no uncovered BR, security scan clean |
| 4 | **UAT** | Business users validate against the BRD in the `uat` environment | `04-uat/uat-plan.md`, `scenarios/*.md`, `results.md`, `defects.md` | `/uat-plan` | `qa-reviewer` | Every BR is traced to a passed scenario, no open sev1/sev2 defects, and `signoff.md` is signed |
| 5 | **Deployment** | Ship to production with a tested rollback | `05-release/<version>/release-notes.md`, `runbook.md`, `rollback.md`, `checklist.md` | `/release` | `infra-reviewer`, `security-reviewer` | UAT signed off, prod environment approval given, smoke tests pass after deploy, monitoring alerts wired |
| 6 | **Operate** | Issue handling, incidents, change requests (§10) | `docs/postmortems/`, `docs/sdlc/change-requests/` | `/triage`, `/incident`, `/change-request` | `qa-reviewer` | — (continuous) |

| 7 | **Hypercare** | Stabilize after each prod release | `05-release/<version>/hypercare.md` (issues, metrics vs NFRs, handover) | `/release hypercare` | `qa-reviewer` | Fixed window (default 2 weeks) with no open sev1/sev2, NFR dashboards green, runbooks handed to operators, users trained, and support contacts published |
| 8 | **Retire** | Decommission a unit, model, or the system | `docs/sdlc/retire/<unit>.md`: data retention and deletion, consumer migration, contract deprecation, access revocation, archive | `/retire` | `security-reviewer`, `contract-reviewer` | No live consumers (contract usage = 0), data deleted or archived per retention NFR with evidence, credentials revoked, infra destroyed via IaC |

Phases can loop. A change request after BRD sign-off reopens the BRD as a
new version (`brd.md` carries a `version:` field) and re-runs the gates it
affects.

### 2.2 Engineering tracks (inside Build, and repeated per change)

| Track | Where | Skills | Agents | Done when |
| --- | --- | --- | --- | --- |
| **Backend** | `services/<svc>/` (http-python / http-node / job-python) | `/new-service`, `/contract-change` | `contract-reviewer` | contract first, then code; unit and contract tests green; BR IDs referenced in tests |
| **Model** | `models/<model>/` | `/new-model`, `/model-eval` | `model-eval-reviewer` | data validated, eval suite passes thresholds vs baseline, model card updated, registered in the model registry |
| **UI** | `services/<ui-svc>/` (node template, `type: ui`) | `/new-service`, `/contract-change` | `contract-reviewer`, `ui-reviewer` | component tests plus e2e for each BR user flow; accessibility check passes |
| **QA** | `tests/` in each unit, `qa/e2e/`, `qa/perf/`, `docs/sdlc/04-uat/` | `/uat-plan`, `/trace` | `qa-reviewer` | trace matrix complete; e2e, perf, and security suites green in `uat` |
| **Deployment** | `infra/`, `.github/workflows/` | `/release`, `/run-service` | `infra-reviewer`, `security-reviewer` | promoted through `dev` → `uat` → `prod` with gates (§7) |
| **Issue handling** | GitHub Issues, `docs/postmortems/` | `/triage`, `/incident`, `/change-request` | `qa-reviewer` | regression test merged, root cause recorded, pattern promoted if reusable |

Recommended process skills (user-level `superpowers` plugin, not a repo
dependency): `brainstorming` in Scoping/POC, `writing-plans` before a track
starts, `test-driven-development` and `systematic-debugging` in Build and
Issue handling, `requesting-code-review` and `verification-before-completion`
before every PR.

### 2.3 `docs/sdlc/PROJECT.yaml`

```yaml
project: <project>
summary: <one line: what the system does>
phase: scoping            # scoping | brd | poc | build | uat | release | operate
profiles: []              # e.g. [regulated-data, healthcare]; see §13
core_version: 2.0         # backbone version this repo was built from (§19.4)
core_overrides: []        # ADR ids that justify a changed core file (§19.2)
solo: false               # true when one person holds several owner roles (§2.4)
stack:
  backend: python         # python | node
  ui: node                # node | none
  models: [python]        # model packages present
environments: [dev, uat, prod]
owners:
  product: <name>         # signs scope, BRD, UAT
  tech: <name>            # signs POC go/no-go, release
  security: <name>        # required reviewer when a profile is active
```

`phase` is advanced only by a human commit. `just gate <phase>` reads this
file. CI blocks deploys to `uat` unless `phase` is at least `uat`, and blocks
deploys to `prod` unless it is at least `release`.

### 2.4 Gate mechanics

- `tools/sdlc/gate.py <phase>` checks the gate for that phase: required
  files exist, the template's required headings are non-empty, the IDs are
  well-formed and unique, the trace matrix covers the BRs, and `signoff.md`
  contains an approver, a date, and a commit SHA.
- **Sign-offs are human-only.** `protect_paths.py` (§6.1) blocks any Claude
  edit to `docs/sdlc/**/signoff.md`, `go-no-go.md`, and the `phase:` line of
  `PROJECT.yaml`. Claude can prepare the evidence and draft a sign-off
  request. It cannot sign.
- Gates run in CI as the `sdlc-gates` job (§7.1) and locally via `just gate <phase>`.
- **Solo or small-team mode.** When one person holds several owner roles
  in `PROJECT.yaml`, separation of duties is weaker, and the gates say so
  instead of pretending otherwise. `PROJECT.yaml` sets `solo: true`, which
  (a) adds a cooling-off period: a sign-off commit must be at least 12h after
  the evidence commit it approves, (b) requires the sign-off to list which
  gate-agent findings were accepted or dismissed and why, and (c) for prod
  with an active compliance profile, requires one external reviewer (mentor,
  client, or peer) recorded by name. `gate.py` enforces (a) and (b).

### 2.5 Per-change workflow (every feature, bug, hotfix, upgrade)

The phases in §2.1 run once per project or release. This loop runs once per
change. Planning always comes before scaffolding: no unit is generated until
a plan names its interfaces, data contracts, acceptance criteria, security
needs, and test strategy.

```text
 INTAKE ─ BR/CR feature · bug issue · incident · dependency update
   │
   ▼
 ORCHESTRATOR  (main Claude session running /pm)
   │  classifies the lane, reads the BR/CR/issue, queries graph + trace
   ▼
 PLAN  docs/plans/<ID>-<slug>.md   ← contract for every agent ([templates/plan.md](templates/plan.md))
   │  human approves non-trivial plans (approved_by is human-only)
   ▼
 ARCHITECTURE  ADR if needed · contracts/ changed first
   ▼
 SCAFFOLD  /new-service · /new-model  (only if the plan needs a new unit)
   ▼
 BUILD  builder subagents per plan task; parallel tasks in worktrees
   │    tests written from acceptance criteria before or with code (TDD)
   ▼
 DETERMINISTIC GATES (CI required checks; these can hard-block, §7.4)
   static → security → tests + regression → performance → AI eval → trace/alignment
   ▼
 AI REVIEW  read-only gate agents (advisory; findings → PR comments)
   ▼
 HUMAN PR REVIEW  (CODEOWNERS) → merge
   ▼
 DEPLOY  dev → uat → prod (§7.2)
   ▼
 OBSERVE  logs · traces · model monitors · alerts
   │
   └─► regressions, incidents, drift, upgrade needs → new INTAKE (loop)
```

| Lane | Starts from | What differs from the feature lane |
| --- | --- | --- |
| **Feature** | BR or accepted CR | Full loop above |
| **Bug** | `type/bug` issue | Plan can be the triage note; a failing regression test is the first commit (§10.1) |
| **Hotfix** | sev1 incident | Shortened lane (§10.5): minimal fix, security and targeted regression still mandatory, full loop runs afterwards as a follow-up |
| **Upgrade** | Dependabot PR, CVE, EOL notice | Compatibility analysis and benchmark before and after (§10.6) |

### 2.6 Gate strictness by phase (friction matches risk)

Gates scale with the phase, so exploration stays cheap and production stays strict.

| Gate (§7.4) | Scoping / BRD | POC | Build | UAT / Release / Operate |
| --- | --- | --- | --- | --- |
| Static, secrets, security (1–2) | secrets only | **block** | **block** | **block** |
| Tests + regression (3) | — | warn | **block** | **block** |
| Performance (4) | — | report | **block** on hot paths | **block** |
| AI eval (5) | — | report vs POC thresholds | **block** | **block** |
| Alignment / trace (6) | doc completeness | hypotheses ↔ evals | **block** | **block** |
| Human sign-off | scope, BRD | go/no-go | PR review | UAT, release |
| Solo cooling-off (§2.4) | off | off | off | **on** |

POC code lives in `poc/` and never ships. Promoting any of it means a plan in the Build phase.

### 2.7 Spike lane

A **spike** is a time-boxed exploration (≤ 2 days) that answers one
question, such as whether a library works or how fast an approach is. It runs
on `spike/<slug>`, follows POC-level gates, is never merged, and ends with a
half-page note in `docs/knowledge/spikes/` that says whether to move to a plan.
It gives exploration a sanctioned path, so nobody is tempted to bypass the
feature lane.

### 2.8 Worked walkthrough

[21-walkthrough.md](21-walkthrough.md) traces one feature through every
step, with the exact files, commands, agents, and gates. Treat it as the
acceptance test for the lifecycle design. If any step in it can't be
performed with what the spec defines, the spec has a gap.
