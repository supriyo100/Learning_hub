# AI-SDLC Repo Backbone — Index

**Version:** 3.1 · **Date:** 2026-09-26 · **Status:** reusable, project-agnostic template (not yet implemented)

This is a Claude Code setup for an AI-assisted delivery lifecycle:
**Scoping → BRD → POC → Build (Backend · Model · UI · QA) → UAT → Deployment → Hypercare → Operate (issues, incidents, hotfix, upgrades, spikes) → Retire**,
with CI/CD, deterministic gates, and requirement traceability.

**How to read it:** this index is the only file you read up front. It is
small on purpose. The spec is split into parts in [claude_repo/](claude_repo/).
Load a part only when its trigger in the load map applies. Section `§N`
lives in `claude_repo/NN-*.md`. The same split carries into the implemented
repo, where each part becomes the rule, skill, script, or template in the
**Becomes** column, and that too loads only on its trigger (§4.1a).

---

## Three layers (what stays generic, what gets tailored)

| Layer | Contains | Changes via |
| --- | --- | --- |
| **Core** | Everything in `claude_repo/`; project-agnostic | ADR, then upstream to the template (§19.4) |
| **Profile** | Domain/compliance overlays (`regulated-data`, `healthcare`, `fintech`, `public-web`) | `PROJECT.yaml` `profiles:` (§13) |
| **Project** | `PROJECT.yaml`, BRD/plans/ADRs, unit `CLAUDE.md`s, `project-*.md` rules, `<unit>-<role>` agents | The adaptation trigger table, applied by `/adapt` (§19) |

A project never edits core files for its own needs. It adds project-layer
files, or it proposes a core change.

## Load map

| When you are… | Load | Becomes (in the implemented repo) |
| --- | --- | --- |
| Deciding whether this backbone fits / reviewing its choices | [01-decisions](claude_repo/01-decisions.md) | ADR 0001 |
| Starting a project, advancing a phase, running a gate, planning any change | [02-lifecycle](claude_repo/02-lifecycle.md) | `PROJECT.yaml`, `gate.py`, `/pm`, phase skills |
| Creating the repo or a new unit; checking import/contract boundaries | [03-layout](claude_repo/03-layout.md) | directory tree, import-linter/eslint config |
| Writing `CLAUDE.md`, a rule, or a skill; tuning token use | [04-context-and-tokens](claude_repo/04-context-and-tokens.md) | root/unit `CLAUDE.md`, budgets, `SessionStart` hook |
| Writing a rule or skill; choosing a gate agent | [05-rules-skills-agents](claude_repo/05-rules-skills-agents.md) | `.claude/{rules,skills}`, gate agents |
| Running `/pm`, dispatching builders, writing an agent file or a plan, logging work | [05b-orchestration](claude_repo/05b-orchestration.md) | `/pm`, builder agents, agent contracts, work-log format |
| Writing hooks, pre-commit, or config lint; verifying Claude Code behaviour | [06-enforcement](claude_repo/06-enforcement.md) | `.claude/hooks/`, `config_lint.py`, ADR 0002 |
| Writing workflows, environments, promotion, gate order | [07-cicd](claude_repo/07-cicd.md) | `.github/workflows/*` |
| Any model / LLM / RAG / agent work, or eval thresholds | [08-models-and-evals](claude_repo/08-models-and-evals.md) | `models/<m>/evals/`, `model-train.yml` |
| Test strategy, UAT, trace matrix | [09-qa-and-traceability](claude_repo/09-qa-and-traceability.md) | `trace.py`, `qa/` |
| Bugs, incidents, change requests, hotfixes, upgrades | [10-operate](claude_repo/10-operate.md) | `/triage`, `/incident`, `/hotfix`, `/upgrade`, issue templates |
| ADRs, patterns, work logs, graph, packs | [11-knowledge](claude_repo/11-knowledge.md) | `docs/adr`, `docs/knowledge`, graphify, repomix |
| Scaffolding or updating units | [12-scaffolding](claude_repo/12-scaffolding.md) | `templates/*` (copier) |
| Sensitive data, regulation, domain rules | [13-profiles](claude_repo/13-profiles.md) | `templates/profiles/*` |
| Extracting a unit to its own repo | [14-split-out](claude_repo/14-split-out.md) | split procedure ADR |
| Testing the backbone itself | [15-testing-the-backbone](claude_repo/15-testing-the-backbone.md) | tests for hooks, lint, templates, gates |
| Choosing or adding a tool | [16-tooling](claude_repo/16-tooling.md) | `justfile`, CI setup, dev-tool README |
| Deciding what to build next | [17-build-order](claude_repo/17-build-order.md) | tier checklist |
| Kicking off a new project | [18-kickoff-checklist](claude_repo/18-kickoff-checklist.md) | `PROJECT.yaml` |
| A new requirement, ADR, incident, or repeated finding needs the setup to change | [19-adaptation-rules](claude_repo/19-adaptation-rules.md) | `/adapt` skill |
| Threat model, secrets, access, audit, backup/DR, processors, agent safety | [20-security-baseline](claude_repo/20-security-baseline.md) | `docs/security/`, runbooks, CI checks |
| Checking the design is complete, or onboarding someone to how it works | [21-walkthrough](claude_repo/21-walkthrough.md) | acceptance test for Tier 0 |
| Rating the setup, or judging whether an adaptation helped | [22-scorecard](claude_repo/22-scorecard.md) | dashboards, quarterly review |
| Writing a file-level config (gitignore, deny list, repomix, lint contracts, justfile) | [B-file-reference](claude_repo/B-file-reference.md) | those files |
| Producing a scope, BRD, POC, UAT, sign-off, release, postmortem, plan, or threat model | the one file in [templates/](claude_repo/templates/) | `docs/sdlc/templates/` |

## Build in tiers (§17)

| Tier | Triggered by | Builds |
| --- | --- | --- |
| **0** | repo creation (day 1–2) | root `CLAUDE.md`, `settings.json` + 4 hooks, Claude Code assumption checks, `PROJECT.yaml` + templates, `/pm` `/scope` `/brd` `/adr` `/work-log`, 3 gate agents, minimal `pr.yml` |
| **1** | BRD sign-off / POC go | config lint, gate + trace scripts, copier templates actually needed, contracts + boundaries, builder agents, full PR gates, `dev` deploy, profiles, graph |
| **2** | entering UAT | `uat` deploy, e2e/perf/DAST, UAT + trace skills, model eval stack (if models) |
| **3** | before prod | `prod` approvals, supply chain, security baseline complete, operate skills, monitoring |
| **4** | each item's own trigger | everything marked *Later* |

## Non-negotiables (full reasoning in the parts)

1. **Plan before scaffold.** Every change has a `docs/plans/<ID>.md` that
   serves as the agents' contract (§2.5, [templates/plan.md](claude_repo/templates/plan.md)).
2. **AI recommends, deterministic gates block.** Only reproducible CI checks
   are required; AI review only advises (§7.4).
3. **Separation of duties.** The main session orchestrates, builders write,
   gate agents review read-only, and only humans sign (§5.4, §2.4). Solo
   mode is made explicit, not hidden.
4. **Contract first.** Units talk only through `contracts/` and import only
   `platform/` (§3.1).
5. **No real sensitive data reaches Claude or the repo.** External
   processors are registered (§20, §13).
6. **Token discipline.** L0 ≤ 3k tokens; everything else loads on a trigger;
   scripts over prose; excerpts over documents (§4, §4.1a).
7. **Everything recurring becomes a check.** A finding seen 3 times turns
   into a deterministic rule (§19.1).
8. **Scores are evidence.** A dimension is 10/10 only when its evidence
   exists (§22). Gates prove themselves with canaries (§6.6).

## Changelog

- **3.1**: 10/10 criteria as evidence (§22); worked walkthrough (§21);
  Hypercare and Retire phases; spike lane; gate strictness by phase;
  waivers, gate canaries, plan-scope enforcement, single source of truth
  (§6.5–6.8); measurable token budgets (§4.4); core delivered as plugin +
  copier, adaptation experiments, stack packs, composition rules
  (§19.4–19.7); standards mapping, verified security, dev-agent isolation
  (§20.1–20.3); model risk tiers, statistical rigor, online eval (§8.2–8.4).
- **3.0**: split into triggered parts; added adaptation rules (§19),
  security baseline (§20), threat-model template, build tiers, solo mode,
  on-demand loading levels (§4.1a), Claude Code assumption checks (§6.4),
  `CL016`, and the `/adapt` skill.
- **2.x**: per-change workflow, agent organization and contracts, gate
  order, AI eval metrics, hotfix and upgrade lanes, token-efficiency tooling.
- **2.0**: generalized from a single-project spec into an AI-SDLC template.
