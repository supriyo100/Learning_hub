# 10. Issue handling, incidents, and change requests

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 10.1 Bug flow

1. **Report.** `.github/ISSUE_TEMPLATE/bug.yml` asks for environment, steps,
   expected vs actual, affected BR (optional), and severity.
2. **Triage** (`/triage`, or `@claude` on the issue if the GitHub Action is installed):
   reproduce locally or on `dev`, set labels
   `type/bug`, `sev/1-4`, `area/<unit>`, and `phase/<build|uat|prod>`, and link the BR.
3. **Failing test first** (`systematic-debugging` + `test-driven-development`).
   The regression test goes in the owning unit and references the issue number.
4. **Fix PR** on `fix/<#>-slug` with `Fixes #n`. `qa-reviewer` checks that
   the regression test fails before the fix and passes after it.
5. **Close.** When the root cause is reusable, run `/promote-pattern`. When
   the bug came from a model, add the case to the eval set.

| Severity | Meaning | Response |
| --- | --- | --- |
| sev1 | Prod down, data exposure, or safety-critical wrong output | Incident flow (§10.2), hotfix lane (§10.5), postmortem required |
| sev2 | Major BR broken, no workaround | Fix in the current sprint; blocks UAT sign-off |
| sev3 | Workaround exists | Scheduled |
| sev4 | Cosmetic | Backlog |

### 10.2 Incident flow

`/incident` opens an `incident` issue with a timeline. It then follows
`docs/runbooks/incident.md` to decide between rollback and fix-forward
(`just rollback env=prod` is the default mitigation), drafts stakeholder
comms, and after resolution drafts `docs/postmortems/<date>-<slug>.md`
(blameless: impact, timeline, root cause, contributing factors, action
items). Each action item becomes an issue. A data-exposure incident also
follows the active profile's breach procedure (§13).

### 10.3 Change requests

A change after BRD sign-off is a `CR-###` (`.github/ISSUE_TEMPLATE/change-request.yml`
plus `docs/sdlc/change-requests/CR-###.md`). `/change-request` runs impact
analysis using `check_graph.py` and `trace.py`: which BRs, contracts, models,
tests, and UAT scenarios are affected, plus effort and risk. When the owner
accepts it, the BRD version is bumped, affected gates are re-run, and an ADR
is written if the architecture changes.

### 10.4 Issue templates and labels

Templates: `bug.yml`, `change-request.yml`, `incident.yml`,
`model-quality.yml` (input, expected, actual, model version; appended to the
eval set), and `feature.yml` (must cite a BR or propose a CR).
Labels: `type/*`, `sev/*`, `area/<unit>`, `phase/*`, `profile/<profile>`,
`needs-adr`, `needs-signoff`.

### 10.5 Hotfix lane (sev1 only)

A hotfix does not go through the normal loop, because the normal loop is
too slow for a production outage. It never skips security.

```text
sev1 incident → /incident (mitigate: rollback first if possible)
  → root cause (systematic-debugging) → /hotfix
  → branch hotfix/<#> from the prod tag → failing regression test → minimal fix
  → hotfix.yml: security gate + targeted regression (affected unit + its dependents) + smoke
  → uat smoke → prod (same environment approval; one approver may be on-call)
  → merge-back PR to main (full pr.yml) → postmortem → follow-up issue for the permanent fix/refactor
```

"Minimal" means that the diff touches only what the root cause requires. No
refactors or dependency bumps, unless the bump *is* the fix, as with a CVE.
The follow-up issue goes through the full feature lane.

### 10.6 Maintenance and upgrade lane

```text
Dependabot PR / CVE alert / runtime or framework EOL / model-provider deprecation
  → /upgrade: changelog + breaking changes → call sites (graph + ast-grep)
  → compatibility plan (small plan.md) → change
  → security scan → full regression → benchmark before/after → AI eval (if a model/runtime is affected)
  → AI review → human PR
```

- Dependabot groups patch/minor updates per ecosystem weekly. Majors come one
  per PR, each with a plan.
- Heavy upgrades (ML framework, CUDA/runtime, LLM model version) require the
  benchmark and the eval gate, not just tests. A model-provider version bump
  is always an upgrade-lane change with a new eval report.
- A quarterly `/schedule`d agent lists EOL runtimes, stale pins, and
  deprecated model IDs as issues.
