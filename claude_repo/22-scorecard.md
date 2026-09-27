# 22. Scorecard: what 10/10 means, as evidence

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

A design can reach about 9.5 on paper. The last half-point on every row
comes from evidence. Each row below scores 10 only when every criterion is
met *and* its evidence exists at the stated location. Re-score after Tier 0,
after the first feature ships, and then each quarter. `/adapt` (§19.6) uses
these same metrics to judge its own changes.

| Dimension | 10/10 criteria (all required) | Evidence (where) |
| --- | --- | --- |
| **Lifecycle coverage** | All lanes (feature, bug, hotfix, upgrade, spike) and phases through Hypercare and Retire have been executed at least once, and the walkthrough has no open gaps | `21-walkthrough.md` gaps section empty; one plan and one work-log entry per lane; one `hypercare.md` |
| **Enforcement** | Every blocking rule has a canary, and 100% of canaries fail as expected, including from inside subagents; zero bypasses; waivers are all unexpired and ≤ 3 per rule; `plan-scope` active | `canary.yml` run history; branch protection audit log; `waivers.yaml` |
| **Token efficiency** | L0 measured ≤ 3k (with MCP schemas); median tokens per task within budget for 4 consecutive weeks; no unexplained rise over 25%; every skill within `CL016` | `/context` snapshot in ADR 0002; OTel dashboard; weekly token job |
| **Adaptability** | Core delivered as a plugin plus copier; at least one project-layer change and one core upstream done end to end; every adaptation has an experiment note, and at least one was reverted or confirmed by its metric; a second project bootstrapped from the backbone without core edits | backbone `CHANGELOG.md`; ADRs tagged `upstream-candidate`; second repo's `PROJECT.yaml` with `core_overrides: []` |
| **Security / compliance** | Threat model ↔ tests at 100%; every control in `controls.md` mapped to a passing check; pen test / red team done with no open critical/high findings; restore drill within RTO; tabletop done; evidence pack complete for the latest release; dev-agent sandbox verified | `docs/security/`; `05-release/<v>/evidence/`; `docs/runbooks/dr.md`; ADR 0002 |
| **AI/ML evaluation** | Risk tier set; slice minimums met; significance-based gate active; judge calibrated (κ ≥ 0.7); held-out set used only at release; shadow → canary executed with guard metrics; at least one production feedback item added to the eval set | model card; eval-report frontmatter; MLflow; eval set version history |

## Process metrics (tracked continuously, feeding `/adapt`)

| Metric | Source | Why |
| --- | --- | --- |
| Lead time: plan approved → prod | git + deploy events | Is the backbone slowing delivery? |
| Change failure rate, time to restore | incidents + deploys | DORA quality signals |
| Gate false-positive rate (waivers ÷ gate failures) | CI + `waivers.yaml` | Friction that isn't paying for itself |
| AI-review finding → accepted rate | PR comments resolved vs dismissed | Is advisory review worth its tokens? |
| Tokens and cost per task, by lane and agent | OTel / ccusage | Token regressions |
| Rework rate (tasks re-dispatched ÷ tasks) | work log | Plan and contract quality |
| Escaped defects (found in UAT/prod ÷ total) | issues by `phase/*` label | Test and gate effectiveness |
