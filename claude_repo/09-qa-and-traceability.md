# 9. QA strategy and requirement traceability

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

### 9.1 Test pyramid per unit

| Layer | Where | Tool | Runs in |
| --- | --- | --- | --- |
| Unit | `<unit>/tests/unit/` | pytest / vitest | PR |
| Contract | `<unit>/tests/contract/` | schemathesis (OpenAPI), asyncapi validators | PR |
| Integration | `<unit>/tests/integration/` | testcontainers | PR (changed units) |
| Regression | `<unit>/tests/regression/` (+ `golden/` datasets and responses) | pytest / vitest | PR (changed units + dependents) |
| Performance (micro) | `<unit>/bench/` | pytest-benchmark / vitest bench, token and cost counters | PR (changed units) |
| Model eval | `models/<m>/evals/` | eval harness / promptfoo / Ragas / DeepEval | PR (changed models), nightly full |
| E2E | `qa/e2e/` | Playwright | `dev` after merge, `uat` on release |
| Performance (load) | `qa/perf/` | k6 (thresholds from NFRs) | `uat` on release |
| Security | repo-wide | semgrep, trivy, gitleaks, ZAP baseline | PR, weekly, `uat` |
| Accessibility | `qa/e2e/` | axe-core via Playwright | `dev`, `uat` |
| UAT | `docs/sdlc/04-uat/` | humans + automated e2e evidence | `uat` |

### 9.2 Traceability

- Tests declare the BRs they cover: `@pytest.mark.br("BR-012")`,
  `test.describe("BR-012: ...")`, or `covers: [BR-012]` in UAT scenario
  frontmatter.
- `tools/sdlc/trace.py` builds the matrix **BR → units (from unit
  `CLAUDE.md` "Implements") → tests → UAT scenarios → release**, writes
  `trace-matrix.md`, and exits non-zero on gaps. `just gate uat` and
  `just gate release` fail on any uncovered BR.
- Defects found in UAT become issues labelled `phase/uat`, linked in
  `04-uat/defects.md`, and are handled through §10.1.
