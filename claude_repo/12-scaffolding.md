# 12. Service templates and scaffolding

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

Each `templates/<type>/` is a copier template. `copier.yml` asks for the
name, owner, port, contract type, the BRs implemented, and the active
profiles.

| Template | Renders |
| --- | --- |
| `service-python` | FastAPI-style HTTP unit: settings (pydantic-settings), logger + OpenTelemetry from `platform`, `/healthz` + `/readyz`, auth middleware hook, audit-log hook, smoke test, Dockerfile (multi-stage, non-root uid 10001, pinned base), justfile |
| `service-node` | Node/TS HTTP unit or `type: ui` (UI adds a component test setup, Playwright stub, axe check, api-client wiring) |
| `job-python` | Batch/stream worker: run loop with graceful SIGTERM, AsyncAPI contract stub, no HTTP surface |
| `model-python` | `data/` schemas, `src/` train/predict or prompt+tool code, `prompts/`, `evals/` harness with `thresholds.yaml`, `model-card.md`, registry client, optional `serving/` inference API |

All templates render `CLAUDE.md` with the `managed-by` block,
`.copier-answers.yml`, `tests/`, `justfile` (`test lint typecheck run build`,
plus `eval train` for models), and `docs/README.md`. `/new-service` and
`/new-model` also add the contract stub, compose entry, kustomize base and
overlays, CI matrix entry, runbook stub, and boundary ADR stub.

**Why copier:** it records which template version generated a unit and can
apply later template changes as a three-way merge (`copier update`), so
template drift gets a mechanical fix (`/update-services`, `CL005`).
