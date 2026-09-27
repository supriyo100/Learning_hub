# 1. Decisions baked into the template

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

| Decision | Choice | Why |
| --- | --- | --- |
| Source control shape | Monorepo, built so any `services/<svc>/` or `models/<model>/` can be split out later without code changes | One place to maintain agent config while the project is small. Boundaries are strict enough that extraction is a `git subtree split`, not a refactor |
| Default stack | Python (backend, models, jobs) and TypeScript/Node (UI, optional backend) | Common AI-product stack. Swap in `PROJECT.yaml` and the matching template (§12) |
| Enforcement | Hard: hooks and CI, not instructions | Instruction-only protocols drift silently, and nothing catches the drift |
| SDLC artifacts | Versioned markdown in `docs/sdlc/`, with IDs, traceability, and gate checks | Requirements, evals, and UAT evidence live next to the code, and CI can check them |
| Agent-config backbone | Thin root `CLAUDE.md` plus a nested `CLAUDE.md` per service/model, generated from templates | Each unit is born with a correct agent config instead of inheriting drift |
| Agent model | Main session orchestrates with `/pm`; builder subagents write; read-only gate agents review; deterministic CI gates block, AI review only advises | Separation of duties, plus a hard floor no model can talk its way past (§5.4, §7.4) |
| Human sign-off | Gate sign-offs are written by humans only. A hook blocks Claude from writing them | Claude can prepare evidence, but it cannot approve its own work |
| Task runner | `just` | Cross-platform (Windows included). Hooks, pre-commit, and CI share one command definition |
| Scaffolding engine | `copier` | Can *update* already-generated services when a template changes, so template drift is fixed mechanically (§12) |
| CI/CD | GitHub Actions + GitHub Environments (`dev` → `uat` → `prod`) with required reviewers | Path-filtered CI, environment-gated promotion, and a rollback path for every deploy |

### 1.1 Approaches considered

1. **Nested-`CLAUDE.md` monorepo, service/model templates, and SDLC docs with gates (chosen).**
2. **The same, with cross-cutting config packaged as a local Claude Code
   plugin** (`tools/claude-kit/` + `.claude-plugin/plugin.json`). This is right
   once a second repo exists. The chosen layout keeps the files grouped, so
   promoting them to a plugin is a move, not a redesign.
3. **A full `.claude/` copy in each service (rejected).** The rules drift once
   per service copy.
