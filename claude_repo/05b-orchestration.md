# 5b. Orchestration: agents, contracts, plans, reports

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 5.4 Agent organization

```text
                         ORCHESTRATOR / PM
               (main session running the /pm skill)
                                │  plan.md = contract
      ┌──────────────┬──────────┴────┬───────────────┬──────────────┐
  ENGINEERING      UI/UX           QA            SECURITY       ALIGNMENT
  (plan section)  (plan section)  (plan section)  (gate)         (gate)
      │              │               │
  backend-dev    frontend-dev    test-author      security-reviewer · alignment-auditor
  data-eng                       qa-reviewer      perf-reviewer · contract-reviewer
  ml-dev · rag-dev                                model-eval-reviewer · ui-reviewer
  infra-dev                                       infra-reviewer · config-auditor
      └──────────── builders (write) ──────────┘   └──── gates (read-only) ────┘
```

The roles are hierarchical. The dispatch is flat, for two reasons:

- **Claude Code subagents cannot spawn subagents.** A "lead" agent that
  dispatches specialists isn't possible. The main session is the only
  dispatcher. The "leads" (Engineering, UI/UX, QA) are sections of the plan
  that group tasks and their acceptance criteria. The orchestrator runs each
  section's tasks through the matching builders and then that section's gates.
- **Separation of duties.** A builder never runs as the gate for its own
  output. Gate agents are read-only, and the deterministic gates in CI (§7.4)
  are the only ones that can hard-block.

#### Builder agents (`.claude/agents/`, write access)

| Agent | Owns (paths it may edit) | Default model |
| --- | --- | --- |
| `backend-dev` | `services/<http-*>/`, `contracts/openapi/` | sonnet |
| `data-eng` | `services/<job-*>/`, `contracts/asyncapi/`, `contracts/schemas/`, `models/*/data/` | sonnet |
| `ml-dev` | `models/<model>/` except `evals/thresholds.yaml` | top model |
| `rag-dev` | `models/<rag-model>/` (retrieval, prompts, tools, guardrails) | top model |
| `frontend-dev` | `services/<ui>/`, `platform/ts/ui-kit/` | sonnet |
| `infra-dev` | `infra/`, `.github/workflows/`, `**/Dockerfile` | sonnet |
| `test-author` | `**/tests/`, `qa/` (writes tests from acceptance criteria, ideally before the builder starts) | sonnet |

Builders are added only when the project has that kind of unit. A project
with no models has no `ml-dev` or `rag-dev`. The orchestrator can run a
builder's task itself when it is too small to be worth a subagent's startup
cost.

### 5.5 Agent contract (every agent file)

Each `.claude/agents/<name>.md` uses supported frontmatter (`name`,
`description`, `tools`, `model`). Its body follows a fixed contract, which
the orchestrator reads to delegate and `config_lint` checks (`CL014`):

```markdown
---
name: data-eng
description: Builds and changes batch/stream jobs and data contracts. Use for tasks in a plan's Engineering section tagged data.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
## Role
Data engineering for pipelines, schemas, transformations, validation.
## Owns
services/<job-*>/ · contracts/asyncapi/ · contracts/schemas/ · models/*/data/
## Inputs
The plan task (ID, acceptance criteria, data contracts), the unit's CLAUDE.md, linked patterns.
## Constraints
- No real sensitive data; synthetic fixtures only. Schema changes must be backward compatible or carry an ADR.
- Never write to shared environments; never edit outside Owns — report instead.
## Outputs
Code + tests + docs updates, then a final message in the agent-report format (§5.7).
## Quality gates it must pass locally
just test · just lint · just typecheck · data-quality tests · just bench (if hot path)
## Escalate when
The plan is ambiguous, a contract outside Owns must change, or a gate fails twice.
```

### 5.6 Where the plan sits

`docs/plans/<ID>-<slug>.md` (template in [templates/plan.md](templates/plan.md)) is the single source
of truth for one change. The BRD says *what* the business needs, and the plan
says *how this change delivers it*. Rules:

- Every task in the plan has an ID, an owner agent, acceptance criteria
  (linked to BR/NFR IDs), and the gates it must pass.
- `status` goes `draft → approved → in-progress → done`. `approved_by` is
  human-only (`protect_paths.py`). After approval, scope changes are logged
  under the plan's `## Changes` section, not edited silently.
- `just gate plan <file>` checks that the required sections are filled in
  and that each task names an owner and its gates.

### 5.7 Agent-report format (the work log entry)

Every subagent ends with this report as its final message. The orchestrator
appends it to `docs/work/DD-MM-YYYY.md` under the task heading. There is one
log per day and one entry per task, not one file per agent. The orchestrator
already receives every report, so writing a separate file per agent would
cost tokens without adding information.

```markdown
### <plan ID>/<task ID> — <agent> — <status: done | blocked | partial>
Input: plan section · BR/NFR IDs
Changes: <files, one line each>
Tests: <command> → <passed/failed counts, verbatim summary line>
Gates: <each local gate and its result>
Decisions: <non-obvious choices; ADR link if architectural>
Issues / next: <blockers, follow-ups>
```

A report without a verbatim test summary line counts as not verified. The
`work-log` skill refuses to mark such a task `done`.
