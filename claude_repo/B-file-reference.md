# Appendix B — File-level reference

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### B.1 `.gitignore` (backbone-relevant lines)

```
.env
.env.*
!.env.example
.claude/settings.local.json
.venv/ node_modules/ dist/ build/ __pycache__/ .pytest_cache/ .mypy_cache/ .ruff_cache/
graphify-out/*
!graphify-out/graph.json
.repomix/
mlruns/ .dvc/cache/ **/data/raw/ **/data/processed/
tools/claude_support/session_log.json
*.log
```

### B.2 Read exclusions (in `settings.json` `permissions.deny`, not `.claudeignore`)

```
Read(.env) Read(.env.*) Read(**/secrets/**) Read(**/*.pem) Read(**/*.key)
Read(**/data/raw/**) Read(**/node_modules/**) Read(**/.venv/**)
```

### B.3 `tools/repomix.config.json` (shape)

```json
{
  "output": { "filePath": ".repomix/pack.md", "style": "markdown", "removeComments": false },
  "include": ["${UNIT}/**", "contracts/**", "platform/**"],
  "ignore": { "useGitignore": true, "customPatterns": ["**/tests/**", "**/*.lock", "**/data/**"] }
}
```

Invoked as `just pack unit=services/<name>`.

### B.4 import-linter contract (root `pyproject.toml`)

```toml
[tool.importlinter]
root_packages = ["services", "models", "platform"]

[[tool.importlinter.contracts]]
name = "units are independent"
type = "independence"
modules = ["services.*", "models.*"]

[[tool.importlinter.contracts]]
name = "platform never imports units"
type = "forbidden"
source_modules = ["platform"]
forbidden_modules = ["services", "models"]
```

### B.5 eslint boundary rule (`platform/ts/eslint-config`)

```js
"no-restricted-imports": ["error", {
  patterns: [{ group: ["**/services/*/src/**", "**/models/*/src/**"],
               message: "Import from platform/ or contracts/, not another unit." }]
}]
```

### B.6 Knowledge pattern frontmatter

```yaml
---
type: pattern
title: <short human title>
status: observed | proposed | validated | established | deprecated
confidence: 0.0–1.0
derived_from: <commit / session / issue / measurement>
confirmed_by: [<additional evidence>]
related: [<other pattern filenames>]
---
```

### B.7 `justfile` (root, core recipes)

```make
test svc="":     # quiet: pytest -q --tb=short -x / vitest --reporter=dot (failures only)
test-v svc="":   # verbose variant for humans
lint:            # ruff --output-format=concise · eslint --format=unix
typecheck:
up:              # docker compose -f infra/local/compose.yaml up --watch
gate phase *args: # python tools/sdlc/gate.py {{phase}} {{args}}   (also: just gate plan docs/plans/<file>)
trace:           # python tools/sdlc/trace.py --write
eval model:      # cd models/{{model}} && just eval
bench svc="":    # micro-benchmarks vs <unit>/bench/baseline.json; fails over thresholds.yaml tolerance
config-lint:     # python tools/claude_support/config_lint.py
graph:           # graphify update .
pack unit:       # repomix with UNIT={{unit}}
rollback env:    # re-apply previous digest from latest 05-release/*/rollback.md (CI-only for uat/prod)
```
