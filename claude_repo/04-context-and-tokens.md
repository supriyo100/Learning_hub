# 4. Context budget

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

Claude Code auto-loads the root `CLAUDE.md` and unscoped rules in every
session. That surface is capped. Everything else is loaded through pointers.

| Surface | Budget | Loaded when |
| --- | --- | --- |
| Root `CLAUDE.md` + unscoped root rules | ≤ 3,000 tokens total | every session |
| Path-scoped root rules | ≤ 400 tokens each | editing a matching path |
| `services/<svc>/CLAUDE.md`, `models/<model>/CLAUDE.md` | ≤ 1,500 tokens | working under that unit |
| Skills | each ≤ ~2,000 tokens | invoked |
| `docs/sdlc/**`, ADRs, patterns, work logs, `PROTOCOL.md` | uncapped | read on demand |

Rules:

- The root `CLAUDE.md` has **no `@import`** of long documents. Pointers only.
- The BRD is never auto-loaded. Skills and agents read the specific BR IDs
  they need (`tools/sdlc/trace.py show BR-012`).
- `config_lint.py` measures the always-loaded surface and fails CI when it
  goes over budget.
- User-level config (`~/.claude/CLAUDE.md`, plugins) is outside the repo's
  control, and the repo must not depend on it. Anything the repo needs is
  either vendored into `.claude/skills/` or listed in `README.md` as a setup step.

### 4.1 Token-efficiency practices (built into the backbone)

The budgets above cap what loads automatically. These practices cap what a
session *spends* while it works. Each one is wired into a file, recipe, or
setting, so it doesn't depend on anyone remembering it.

| Practice | Mechanism | Saves |
| --- | --- | --- |
| **Quiet commands by default** | `just` recipes print failures only: `pytest -q --tb=short -x`, `vitest --reporter=dot`, `ruff --output-format=concise`, `eslint --format=unix`, `docker build --quiet`. A `-v` variant exists for humans (`just test-v`) | Test and lint logs are the largest context sink. Passing output is noise |
| **Search before read** | `rg`/`fd` for locating code, `ast-grep` for structural queries, `check_graph.py` for relationships, and Serena (LSP) for symbol-level reads instead of whole files | Reading 30 lines instead of 800 |
| **Delegate wide searches** | Broad exploration goes to a subagent (built-in `Explore`, or a repo agent with `model: haiku`). Only the conclusion comes back to the main thread | Search dumps stay out of the main context |
| **Right model per job** | Agent frontmatter sets `model:`: `haiku` for search, lint triage, and log summarizing; `sonnet` for routine implementation and review; the top model for planning, architecture, and hard debugging. Switch in-session with `/model` | Cost and latency on routine work |
| **Progressive disclosure** | Procedures live in skills (loaded on invoke), and conventions in path-scoped rules (loaded on matching edits). The BRD and ADRs are read by ID (`trace.py show BR-012`), never whole | The always-on surface stays under 3k tokens |
| **Few MCP servers per project** | `.mcp.json` enables only the servers this repo uses. Prefer a CLI (`gh`, `kubectl`, `az`/`aws`) over an MCP server with the same capability, because every enabled server's tool schemas take context in every session | Tool-schema overhead |
| **Session hygiene** | `/clear` between unrelated tasks; `/compact <focus>` at phase boundaries; `/context` to see what is using the window; plan mode for multi-file changes so exploration happens once | Stale context re-sent every turn |
| **Stable prefixes** | The root `CLAUDE.md` and rules change rarely, so prompt caching keeps hitting. Volatile content (dates, status) lives in files read on demand, not in `CLAUDE.md` | Cache misses |
| **Compressed packs** | `repomix --compress` (tree-sitter signatures only) for handing a unit to a reviewer or another model | ~70% smaller packs |
| **Structured output for tools** | `gh ... --json <fields> --jq`, `kubectl -o jsonpath`, `yq`/`jq` filters in skills. Never dump whole API responses | Response bloat |
| **Parallel, isolated work** | Git worktrees (`claude --worktree` / `superpowers:using-git-worktrees`) for parallel agents on independent tasks | Wall-clock time; no cross-task context mixing |
| **Measure it** | `ccusage` reports tokens and cost per day/session/project. A status line shows context used, so `/compact` happens before auto-compaction | Makes regressions visible |
| **Headless automation** | Repetitive jobs (triage drafts, release notes, trace-gap explanations) run as `claude -p "<prompt>" --max-turns N --output-format json` in CI or via `/schedule`, not in an interactive session | Interactive session time |

`config_lint.py` enforces the parts that can be checked (§6.3: `CL011`–`CL013`, `CL016`).

### 4.1a On-demand loading: everything is a triggered part

The backbone is split into small parts, and each part loads only when its
trigger fires. This applies to the spec itself (`claude_repo/NN-*.md`,
loaded via the index's load map) and to the implemented repo:

| Level | What | Trigger | Budget |
| --- | --- | --- | --- |
| L0 always | root `CLAUDE.md`, unscoped rules, tool schemas of enabled MCP servers | session start | ≤ 3,000 tokens |
| L0+ status | `SessionStart` hook prints phase, active plan ID, branch, and open gate failures | session start | ≤ 150 tokens; no file contents |
| L1 path | path-scoped rules, unit `CLAUDE.md`, active profile rules (path-scoped too) | editing or reading a matching path | ≤ 400 / 1,500 tokens |
| L2 invoke | skill `SKILL.md` | `/skill` or description match | ≤ 150 lines |
| L3 step | a skill's `references/<step>.md`, one template | the skill step that needs it | read one file, not the folder |
| L4 execute | `scripts/*.py`, `just` recipes | the skill step runs them | **0 tokens for the code**; only the (quiet) output enters context |
| L5 isolate | subagent | orchestrator dispatch | subagent gets the task excerpt + its contract, not the whole plan; returns the report (§5.7) only |

Rules that make this work:

- **Scripts over prose.** Any deterministic step (render a template, check a
  gate, compute a trace, bump an ID) is a script the skill *runs*. The skill
  never explains the logic in prose. Claude reads the command and the
  output, not the algorithm.
- **Skill anatomy:** `SKILL.md` (≤ 150 lines: when to use, steps, which
  reference to load at which step), `references/` (loaded one at a time),
  `scripts/` (executed), `evals/`. `CL016` enforces the size and checks that
  every referenced file exists.
- **Excerpts, not documents.** `gate.py plan show <file> T3` prints one task
  with its acceptance criteria and gates, and `trace.py show BR-012` prints
  one requirement. Agents are dispatched with these excerpts.
- **Profiles cost nothing until they apply.** Profile rules are path-scoped
  (e.g. `data-protection.md` → `**/models/**`, `**/repositories/**`,
  `contracts/schemas/**`), and profile skills load only when invoked.
- **Parts are reference, not context.** Nothing loads a part from this spec
  wholesale at runtime. At build time, each part becomes the rule, skill,
  script, or template named in its "Becomes" column in the index.

### 4.2 Root `CLAUDE.md` skeleton

```markdown
# <project>
One paragraph: what the system does, who uses it, what it is not.
Current phase: see docs/sdlc/PROJECT.yaml. Active profiles: <profiles>.

## Layout
services/ (APIs, UI, workers) · models/ (AI/ML) · platform/ (shared libs) · contracts/ ·
qa/ · infra/ · templates/ · docs/{sdlc,adr,knowledge,runbooks,work} · tools/

## Commands
just test svc=<name> · just lint · just up · just gate <phase> · just trace · just eval model=<name>
just config-lint · just graph · python tools/claude_support/check_graph.py "<question>"

## Hard rules
- Contract first: interface changes start in contracts/. Units import only platform/ and contracts/.
- Every change links a BR-### / CR-### / issue #. Every bugfix starts with a failing regression test.
- Secrets via env → settings module only. No real sensitive data in code, tests, fixtures, evals, or logs.
- Never write sign-offs, change PROJECT.yaml phase, or approve your own work. Prepare evidence instead.
- New units via /new-service or /new-model. Architecture decisions → /adr.

## Before non-trivial work
Read the BR/CR/issue being worked. `python tools/claude_support/session_signature.py query`.
Skim docs/adr/README.md and docs/knowledge/patterns/ for the area. Advisory protocol: docs/PROTOCOL.md
```

### 4.3 Unit `CLAUDE.md` skeleton (rendered by the template)

```markdown
<!-- managed-by: templates/<type> (header block; edit below the marker) -->
# services/<name>
Purpose (2 lines). Type: http-python | http-node | ui | job-python | model-python.
Owns: <data / topics / endpoints>. Implements: BR-###, BR-###. Depends on: platform/<pkgs>, contracts/<files>.

## Commands (run from this directory)
just test · just lint · just typecheck · just run · just build  (models: just eval · just train)

## Interface
contracts/openapi/<name>.yaml (or asyncapi/<topic>.yaml). Change the contract first, then code.
<!-- /managed-by -->

## Rules specific to this unit
- <added as the unit matures; keep under 10 bullets>

## Known hazards
- <links to docs/knowledge/patterns/ entries that apply here>
```

### 4.4 Token budgets you can measure and enforce

- **Telemetry.** Claude Code's OpenTelemetry export
  (`CLAUDE_CODE_ENABLE_TELEMETRY=1` plus an OTLP exporter, sending to the
  local LGTM stack or a hosted backend) records tokens, cost, and tool use
  per session. `ccusage` covers ad-hoc local reports.
- **Per-task budget.** Each plan task carries `budget_tokens` (default by
  size: S 50k, M 150k, L 400k). The work-log report (§5.7) records the
  actual figure. `/pm` stops and re-plans when a task passes 1.5× its budget,
  instead of pushing on.
- **Baseline regression.** A weekly job compares median tokens per task, per
  lane, with the previous 4 weeks, and opens an issue on a rise over 25%,
  linked to the config commits in that window. Config changes (rules,
  skills, hooks, MCP) get the same scrutiny as code performance regressions.
- **Measure L0 for real.** At Tier 0 and after any `.mcp.json`, plugin, or
  rule change, record `/context` output for a fresh session in
  `docs/adr/0002`. `CL002` estimates, and the recorded snapshot is the
  ground truth, including MCP tool schemas.
- **Caps on the expensive skills.** `/adapt`, `/pm`, and `/change-request`
  read by ID and excerpt only, with a declared read cap (e.g. ≤ 8 files or
  ≤ 20k tokens of input per run). Their evals include a case that fails if
  the cap is exceeded.
- **Hook output caps.** Hooks print at most 5 lines. Details go to a file
  whose path is printed, so Claude reads it only if needed.
- **Cache-friendly order.** Stable content first (the root `CLAUDE.md`,
  then rules), volatile content last and on demand. Timestamps and
  counters never go in auto-loaded files.
