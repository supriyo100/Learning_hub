# 17. Build order: tiers

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

Build only the tier you are entering. Each tier is triggered by a project
event, not by the calendar. Anything not yet triggered stays unbuilt, and
the spec part that describes it stays unread. Each step ends with
`just config-lint` green, once `config_lint` exists.

### Tier 0: minimum viable backbone (day 1–2, before Scoping)

Goal: safe Claude Code sessions, a plan-driven workflow, and one green CI run.

1. Repo skeleton, root `CLAUDE.md` (§4.2), `.gitignore`, `.editorconfig`, root `justfile` with quiet recipes.
2. `.claude/settings.json`: permissions, `protect_paths.py`, `guard_commands.py`, `format_on_edit.py`, `SessionStart` status hook (§4.1a), plus hook tests built from real payload fixtures.
3. Run the §6.4 "verify before relying" checks, and write ADR 0002.
4. `docs/sdlc/PROJECT.yaml` and the templates in `claude_repo/templates/`.
5. Skills: `pm`, `scope`, `brd`, `adr`, `work-log` (small `SKILL.md` + `references/` + `scripts/`).
6. Gate agents: `requirements-reviewer`, `security-reviewer`, `alignment-auditor`.
7. `pr.yml`, minimal: lint, test, gitleaks, commitlint. Branch protection with required checks.
8. `docs/adr/0001-repo-backbone.md` (the index plus links to these parts).

### Tier 1: before the first unit is built (after BRD sign-off / POC go)

1. `config_lint.py` (CL001–CL016) and `tools/sdlc/{gate,trace}.py` with tests.
2. Copier templates for the unit types the plan actually needs, with render tests.
3. `platform/` minimal packages the first unit imports.
4. `contracts/` + spectral + oasdiff; boundary checks (import-linter / eslint).
5. The builder agents for those unit types, and `test-author`, `contract-reviewer`.
6. The full `pr.yml` gate order (§7.4) for the gates that apply. `main.yml` deploys to `dev`.
7. Install the active profiles (§13).
8. `check_graph.py`, the first graphify build, and repomix config. `.mcp.json` with Serena and Context7 only.

### Tier 2: before UAT

1. `release.yml` to `uat`; Playwright e2e; k6 perf; ZAP baseline.
2. The `uat-plan` and `trace` skills; `qa-reviewer`, `ui-reviewer`, `perf-reviewer`.
3. When a model exists: the `model-python` template, the eval harness (§8.1), `model-eval-reviewer`, `model-train.yml`.
4. Runbooks for each unit, and `docs/runbooks/incident.md`.

### Tier 3: before production

1. The `prod` environment with required reviewers; SBOM, signing, and trivy image scan; rollback recipe tested once.
2. The security baseline (§20) complete: secrets manager, backup/restore drill, audit-log verification, processor register.
3. The `release`, `incident`, `hotfix`, `upgrade` skills; `hotfix.yml`, `ai-review.yml`, `security.yml`, `issue-triage.yml`; issue templates.
4. Monitoring and alerts wired to open issues.

### Tier 4: triggered only

Everything marked **Later** in §16 is built when its stated trigger appears.
So are the `compress-work-log` skill (more than 30 work logs), the plugin
extraction (a second repo, §14), and GitOps (more than one cluster).
