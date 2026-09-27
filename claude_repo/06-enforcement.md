# 6. Enforcement

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 6.1 Hooks (`.claude/settings.json`)

Hook scripts are Python, so they run cross-platform. Each reads the hook JSON
from stdin, exits 0 to allow, or exits 2 with a message on stderr to block.

```json
{
  "permissions": {
    "allow": [
      "Bash(pytest*)", "Bash(ruff*)", "Bash(mypy*)", "Bash(uv *)",
      "Bash(pnpm test*)", "Bash(pnpm lint*)", "Bash(pnpm typecheck*)",
      "Bash(just *)", "Bash(python tools/claude_support/*)", "Bash(python tools/sdlc/*)",
      "Bash(git status)", "Bash(git diff*)", "Bash(git log*)",
      "PowerShell(pytest*)", "PowerShell(ruff*)", "PowerShell(just *)",
      "PowerShell(python tools/claude_support/*)", "PowerShell(python tools/sdlc/*)",
      "PowerShell(git status)", "PowerShell(git diff*)", "PowerShell(git log*)"
    ],
    "deny": [
      "Read(.env)", "Read(.env.*)", "Read(**/secrets/**)", "Read(**/*.pem)", "Read(**/*.key)",
      "Read(**/data/raw/**)",
      "Bash(git push --force*)", "Bash(rm -rf*)", "Bash(kubectl * --context*prod*)",
      "PowerShell(Remove-Item -Recurse*)", "PowerShell(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "python .claude/hooks/protect_paths.py" }] },
      { "matcher": "Bash|PowerShell",
        "hooks": [{ "type": "command", "command": "python .claude/hooks/guard_commands.py" }] }
    ],
    "PostToolUse": [
      { "matcher": "Edit|Write",
        "hooks": [{ "type": "command", "command": "python .claude/hooks/format_on_edit.py" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "python .claude/hooks/stop_reminder.py" }] }
    ]
  }
}
```

Claude Code does not read a `.claudeignore` file. Paths Claude should never
read go in `permissions.deny` as `Read(...)` rules, as shown above.

| Hook | Behaviour |
| --- | --- |
| `protect_paths.py` (PreToolUse) | Blocks edits to lockfiles, `graphify-out/**`, `.env*`, `infra/**/secret*`, `.copier-answers.yml`, the `managed-by` block of any `CLAUDE.md`, `docs/sdlc/**/signoff.md`, `go-no-go.md`, the `phase:` line of `PROJECT.yaml`, `trace-matrix.md` (generated), `models/*/evals/thresholds.yaml` and `*/bench/thresholds.yaml` (changes need an ADR, so a human edits them), golden datasets under `*/tests/regression/golden/`, and the `approved_by:` line of any `docs/plans/*.md`. Also blocks an edit under unit B's `src/` when unit A's `src/` was edited in the same session and no `contracts/` file changed. The message names the rule that fired |
| `guard_commands.py` (PreToolUse) | Blocks deploy, migration, or registry-promotion commands aimed at `uat`/`prod` (those go through CI only), `git push` to `main`/`release/*`, and commands that print environment secrets. Profiles add patterns |
| `format_on_edit.py` (PostToolUse) | `ruff format` + `ruff check --fix` on `.py`; `prettier` + `eslint --fix` on `.ts/.tsx/.json/.md/.yaml`, run from the edited unit so the right config applies. Non-blocking |
| `stop_reminder.py` (Stop) | Never blocks. Prints one-line reminders: uncommitted work and no log for today → `/work-log`; code changed without a BR/CR/issue reference in the branch name → link one; a model changed without a fresh eval report → `/model-eval` |

Shared payload handling lives in `hooks/_common.py`. It parses stdin JSON,
resolves `tool_input.file_path` to a repo-relative path, and finds the
enclosing unit by walking up to a directory that contains `CLAUDE.md` and a
`justfile`. Check the payload shape against the current Claude Code hooks docs.

### 6.2 pre-commit

`.pre-commit-config.yaml` runs the same formatters and linters as
`format_on_edit`, plus gitleaks, hadolint, commitlint (`commit-msg`),
`config_lint`, and the active profile's data scanner. Hooks, pre-commit, and
CI all call the same `just` recipes, so there is one definition of "clean".

### 6.3 `config_lint.py` (agent-config drift detector)

| Id | Fails when |
| --- | --- |
| `CL001 dead-path` | A path referenced in any `CLAUDE.md`, rule, skill, or agent does not exist (`<!-- nolint-path -->` exempts a line) |
| `CL002 root-budget` | The always-loaded surface is over 3,000 tokens (tiktoken `cl100k_base` as a proxy) |
| `CL003 unit-budget` | Any unit `CLAUDE.md` is over 1,500 tokens |
| `CL004 incomplete-unit` | A unit lacks `CLAUDE.md`, `tests/`, `Dockerfile` (if deployable), `justfile`, `.copier-answers.yml`, a contract, a CI matrix entry, a compose entry, or a runbook. Models also need `model-card.md` and `evals/thresholds.yaml` |
| `CL005 template-drift` | A unit's `.copier-answers.yml` `_commit` is behind the template version |
| `CL006 managed-block` | A unit's `managed-by` block differs from the template's rendering |
| `CL007 hook-missing` | `settings.json` references a hook script that does not exist |
| `CL008 skill-shape` | A skill lacks frontmatter `name`/`description` or an `evals/` folder |
| `CL009 import-leak` | The root `CLAUDE.md` contains an `@import` |
| `CL010 profile-missing` | A profile listed in `PROJECT.yaml` has no installed rule, hook, or CI files (§13) |
| `CL011 noisy-recipe` | A `just` recipe used by hooks, skills, or agents (`test`, `lint`, `typecheck`, `eval`) lacks its quiet flags (§4.1) |
| `CL012 mcp-sprawl` | `.mcp.json` enables more than 5 servers, or enables a server whose capability is listed as CLI-preferred (e.g. GitHub → `gh`) without an ADR |
| `CL013 agent-model` | A `.claude/agents/*.md` lacks a `model:` field in its frontmatter |
| `CL014 agent-contract` | An agent body lacks a contract section (Role, Owns, Inputs, Constraints, Outputs, Quality gates, Escalate when), or a gate agent's `tools` include Edit/Write |
| `CL016 skill-size` | A `SKILL.md` exceeds 150 lines, references a `references/`/`scripts/` file that does not exist, or inlines a template longer than 20 lines (move it to `references/`) |
| `CL017 dual-source` | A spec part and an implemented file both define the same rule, skill, or gate table (§6.8) |
| `CL015 plan-shape` | A plan in `docs/plans/` with status `approved` or later lacks a required section, or has a task without an owner agent, acceptance criteria, or gates |

### 6.4 Verify before relying (Claude Code behaviour to test at Tier 0)

These are assumptions the design depends on. Each gets a hook test or a
one-off check against the current Claude Code docs before anything builds on it:

| Assumption | Check |
| --- | --- |
| Hook stdin payload shape (`tool_name`, `tool_input.file_path`, `tool_input.command`) | Log one real payload per tool into a fixture; hook tests use those fixtures |
| `PreToolUse` hooks also fire for tool calls made **inside subagents** | Dispatch a builder that tries to edit a lockfile; expect a block |
| Exit code 2 blocks and returns stderr to Claude | Hook test |
| `.claude/rules/*.md` `paths:` frontmatter scopes loading as expected | Edit a matching and a non-matching file; confirm with `/context` |
| Agent frontmatter fields honoured (`tools`, `model`) | A gate agent attempting `Edit` must be refused |
| `permissions.deny` `Read(...)` patterns cover glob forms used | Attempt a denied read in a test session |
| Hook payload identifies the calling subagent (for §6.7 edit-time scope) | Log a payload from inside a builder; if absent, rely on the CI `plan-scope` job |
| Plugin-delivered skills, agents, and hooks load and fire (§19.4) | Install the core plugin in a scratch repo; run the hook canaries |
| Devcontainer / sandbox confines filesystem and network (§20.3) | Attempt a read outside the repo and a request to a non-allow-listed host; expect both to fail |
| Headless `claude -p` flags used in CI (`--max-turns`, `--output-format json`) | Dry run in `act` |

Results go in `docs/adr/0002-claude-code-assumptions.md`. When one fails,
the design gets patched there, not worked around silently.

### 6.5 Waivers (false positives without bypass)

A blocking gate that fires wrongly is waived, never bypassed.
`.github/waivers.yaml` entries have: `gate`, `rule id`, `path/glob`,
`reason`, `approved_by` (human, hook-protected), and `expires` (≤ 30 days).
CI honours only unexpired waivers, fails when one expires without being
renewed, and reports the waiver count per release. A rule with more than 3
active waivers is reviewed: either the rule is fixed or the code is.

### 6.6 Gate canaries (proving the gates work)

`tools/gates/canaries/` holds one seeded violation per blocking rule: a
fake secret, a cross-unit import, a breaking contract change, a PII string in
a fixture, a threshold edit, a regression-golden edit, a benchmark
slowdown, and an eval drop. A weekly `canary.yml` job applies each canary on
a throwaway branch and **expects the gate to fail**. A canary that passes
is a broken gate, and it opens a `sev2` issue. Hook canaries do the same
for `protect_paths` and `guard_commands`, including calls made from inside
a subagent.

### 6.7 Scope enforcement for builders

Each plan task declares `paths:`, the globs it may change. The
`plan-scope` CI job diffs the PR against the union of `paths:` for its
tasks and fails on files outside them, unless the plan's `## Changes`
section records the expansion. If §6.4 confirms that hook payloads identify
the calling subagent, `protect_paths.py` also blocks a builder's edit
outside its agent contract's `Owns` at edit time. Otherwise, the CI check
is the backstop.

### 6.8 One source of truth after implementation

Once a part is implemented, the **implemented files are canonical**. The
spec part shrinks to a decision record: the "why", plus links to the files.
`config_lint` `CL017` fails when a spec part and an implemented file both
define the same rule table, which is what causes drift between them.
