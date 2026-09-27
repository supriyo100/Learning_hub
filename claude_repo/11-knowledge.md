# 11. Knowledge layer

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

| Kind | Where | Lifecycle |
| --- | --- | --- |
| SDLC artifacts | `docs/sdlc/**` | versioned; signed sections immutable, changed only via CR |
| Architecture decisions | `docs/adr/NNNN-*.md` | immutable once accepted; superseded by a new ADR |
| Validated reusable patterns | `docs/knowledge/patterns/*.md` with frontmatter (`B-file-reference.md` §B.6) | `observed → proposed → validated → established → deprecated`; only `proposed` and later enter the repo |
| Runbooks, postmortems | `docs/runbooks/`, `docs/postmortems/` | runbooks are living documents; postmortems are append-only |
| Session evidence | `docs/work/DD-MM-YYYY.md` via `/work-log`; `session_signature.py` log | append-only |
| Relationship graph | `graphify-out/graph.json` (tracked), queried by `check_graph.py`, rebuilt by `just graph` | regenerated, never hand-edited |
| Flat context packs | `tools/repomix.config.json`; outputs under `.repomix/` (gitignored) | on demand |

**graphify and repomix do different jobs.** graphify answers relationship
questions (what depends on X, the path from A to B, impact of a CR) and is
the first stop for architecture questions. repomix packs one unit into a
single file, for review outside Claude Code or to attach to an ADR or CR.
Neither is on the always-loaded surface.

**Compression:** when `docs/work/` passes ~30 files, a `compress-work-log`
skill folds each month into a summary. This is deferred until the volume exists.

### 11.1 ADR template (`docs/adr/template.md`)

```markdown
# NNNN — <title>
Date: YYYY-MM-DD · Status: proposed | accepted | superseded by NNNN · Refs: BR-### / CR-###
## Context
## Decision
## Consequences (positive, negative, neutral)
## Alternatives considered
## Related: patterns, contracts, units, profiles
```
