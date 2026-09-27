# 19. Adaptation rules: how the backbone updates for a project

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

The backbone has three layers. Project-specific needs change only the
outer layers, and they change them through defined triggers, so the core
stays reusable and every change leaves a trail.

| Layer | Lives in | Changes when | Who / how |
| --- | --- | --- | --- |
| **Core** (project-agnostic) | this spec → `.claude/`, `tools/`, `templates/`, CI | a gap is found that would affect *any* project | ADR in the project that found it, then upstreamed to the template repo (§19.4) |
| **Profile** (domain/compliance) | `templates/profiles/<name>/` | a regulation or domain class applies | `PROJECT.yaml` `profiles:` + install; new profiles per §13.1 |
| **Project** (this system only) | `PROJECT.yaml`, unit `CLAUDE.md`s, `docs/sdlc/`, `docs/adr/`, `.claude/rules/project-*.md`, project agents `<unit>-<role>.md` | a requirement, decision, incident, or recurring finding arrives | the triggers below, applied by the `/adapt` skill |

### 19.1 Trigger → update table

The `/adapt` skill (and the `pm` skill, whenever it reads a new BR/CR/ADR)
checks this table. It proposes the updates as a diff and never applies a
core change silently.

| When this appears… | …update this (project layer unless noted) |
| --- | --- |
| BRD data inventory lists personal, health, financial, or child data | Propose a profile: `regulated-data` (+ `healthcare` / `fintech`). Human confirms in `PROJECT.yaml` |
| An NFR with a measurable threshold (latency, throughput, cost, availability) | `<unit>/bench/thresholds.yaml`, k6 thresholds in `qa/perf/`, alert rule; link the NFR ID |
| An NFR on model quality, safety, or fairness | `models/<m>/evals/thresholds.yaml` (human edit, ADR), eval cases, model card section |
| A new unit type (e.g. streaming job, mobile app, Go service) | New copier template + builder agent + CI matrix type. If reusable → **core** candidate |
| A new external system or API (EHR vendor, payment provider, LLM provider) | `contracts/` entry, a processor register row (if data leaves), `guard_commands` pattern for its CLI, an integration-test stub |
| A new regulation, standard, or customer security requirement | Profile rule, or `.claude/rules/project-<topic>.md` (path-scoped), a `security-reviewer` checklist item, NFR |
| An ADR is accepted | If it constrains how code is written → a path-scoped rule (≤ 400 tokens) or a unit `CLAUDE.md` bullet. If it constrains *what* is allowed → a deterministic check (semgrep/ast-grep/test) |
| The same gate-agent finding appears 3 times | Convert it to a deterministic rule (semgrep/ast-grep/lint/test) so it blocks next time. Remove the prose reminder |
| The same mistake appears in 2 work-log entries or 1 postmortem | Knowledge pattern (`/promote-pattern`); if it's cheap to check, a hook or CI rule |
| A skill is invoked and fails, or needs manual correction twice | Update the skill and add a failing case to its `evals/` first |
| A rule or `CLAUDE.md` bullet is never relevant in 30 days of sessions | Delete it or path-scope it tighter (budget, §4) |
| The team size or roles change | `PROJECT.yaml` owners/`solo`, `CODEOWNERS`, environment reviewers |
| The phase advances | `PROJECT.yaml` `phase:` (human), and build the next tier (§17) |

### 19.2 Where project-specific content is allowed to go

- **Allowed:** `PROJECT.yaml`; `.claude/rules/project-*.md` (must be
  path-scoped); unit `CLAUDE.md` below the managed marker; project agents
  named `<unit>-<role>.md`; `docs/**`; profile installs.
- **Not allowed:** editing core files (`.claude/hooks/*`, core rules and
  skills, `tools/`, templates' managed blocks) for one project's needs.
  Instead, add a project-layer file, or propose a core change (§19.4).
  Core skills, agents, and hooks arrive through the core **plugin** (§19.4),
  so they are not files in the project tree and can't be edited in place.
  Core files that have to live in the repo (rules, `tools/`, CI snippets,
  templates) are copier-managed. `copier update` shows any local edit as a
  merge conflict. A deliberate override is recorded in `PROJECT.yaml`
  `core_overrides:` with its ADR.

### 19.3 Budget rule for every adaptation

Each proposed addition states its load trigger (L0–L5, §4.1a) and its token
cost. Additions to L0 (root `CLAUDE.md`, unscoped rules) need a matching
removal or a proof that they're needed in every session. The default for new
guidance, in order of preference: a deterministic check, then a script, then
a path-scoped rule, then a unit `CLAUDE.md` bullet, then a skill reference.
Something that has to be present in every session always comes last.

### 19.4 Upstreaming to the core template

When a project-layer change would help any project:

1. Tag the ADR `upstream-candidate`.
2. At phase end (or monthly), the `/adapt upstream` step lists candidates.
3. Genericize the change: strip domain names, move domain specifics into a profile.
4. Apply it to the backbone repo with a semver bump and a changelog entry.
   A major bump means a breaking change to contracts, file layout, or gate
   semantics, and it ships a migration note.
5. Projects pull it in two ways. The **core plugin** (skills, agents, hooks)
   updates through the Claude Code plugin marketplace pinned in
   `.claude/settings.json`. **Repo-resident core** (rules, `tools/`, CI
   snippets, unit templates) updates with `copier update`. The two carry the
   same version and are released together.
6. `/adapt sync` shows the core changelog since `PROJECT.yaml`
   `core_version`, runs `copier update` on a branch, runs the gate canaries
   (§6.6), and opens a PR. It never merges it.

#### The backbone repo (where core lives)

```text
ai-sdlc-backbone/
├── .claude-plugin/plugin.json      # core plugin: skills/, agents/, hooks/
├── skills/ agents/ hooks/
├── copier/                         # repo-resident core: rules, tools/, CI snippets, unit templates
├── profiles/<name>/                # §13.1 layout
├── stacks/<lang>/                  # stack packs (§19.7)
├── spec/                           # this spec (index + parts) = decision records
├── canaries/                       # gate + hook canaries (§6.6)
└── CHANGELOG.md
```

### 19.5 The `/adapt` skill

- **Triggers:** a new or changed BRD/CR/ADR, a postmortem, a gate-agent
  finding repeated 3 times, or a manual `/adapt`.
- **Steps:** read only the changed document by ID → match against §19.1 →
  propose each update as a diff with its layer, load level, and token cost →
  on approval, apply project-layer diffs and open an issue for core
  candidates → run `just config-lint`.
- **Never:** edit core files, sign-offs, thresholds, or `PROJECT.yaml`
  `phase:`/`profiles:`. It proposes these, and a human applies them.

### 19.6 Adaptations are experiments

Every adaptation (project or core) states a hypothesis and a metric from
§22 before it's applied. For example: "path-scoping `security.md` cuts L0 by
300 tokens with no rise in security findings", or "turning finding X into a
semgrep rule removes it from AI review within 2 weeks". The `/adapt` skill
records it in `docs/adr/` and re-checks the metric after 2 weeks or 5 tasks.
It proposes a revert when there's no gain. Changes that don't earn their cost
don't stay.

### 19.7 Stack packs and composition rules

- **Stack packs** (`stacks/python`, `stacks/node`, `stacks/go`,
  `stacks/java`, …) bundle the language-specific rule, formatter hook
  commands, CI job snippet, unit template, and quiet `just` recipes.
  `PROJECT.yaml` `stack:` selects them, the same way profiles are selected.
  A new language is a new pack, not a core edit.
- **Composition.** When profiles or packs conflict, **the stricter setting
  wins** (shorter retention, more reviewers, lower thresholds for leaks). The
  conflict is reported by `CL010`. A deliberate relaxation needs an ADR and
  `core_overrides:`.
- **Ordering.** Core, then stack packs, then profiles, then project. Later
  layers can add or tighten, and can only relax with an ADR.
