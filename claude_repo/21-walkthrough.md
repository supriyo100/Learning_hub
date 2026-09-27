# 21. Worked walkthrough: one feature, end to end

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

This is the acceptance test for the design. The example is generic:
**BR-014, "A user can ask a question about a document and get an answer with
citations."** It touches backend, model (RAG), UI, and QA. The project is in
the Build phase with the `regulated-data` profile active. Each step lists
what runs and what it produces. A step that can't be performed with what the
spec defines is logged under *Gaps found* at the end.

| # | Step | Who / what runs | Reads (excerpts only) | Produces | Gate / check |
| --- | --- | --- | --- | --- | --- |
| 1 | Intake | human opens `feature.yml` issue citing BR-014 | — | issue #42, labels `type/feature`, `area/doc-qa` | `issue-triage.yml` |
| 2 | Orchestrate | `/pm` in the main session (top model) | `trace.py show BR-014`, `check_graph.py "doc storage"`, patterns index | lane = feature | SessionStart status line shows phase `build` |
| 3 | Plan | `/pm` from `templates/plan.md` | BR-014 AC1–AC4, NFR-003 (p95 < 3s), NFR-009 (no sensitive data to unlisted processors), threat model rows TM-A01/A02 | `docs/plans/BR-014-doc-qa.md`: tasks T1 contract, T2 retrieval + prompt (`rag-dev`), T3 API (`backend-dev`), T4 UI (`frontend-dev`), T5 tests from ACs (`test-author`), T6 eval set v1, each with `paths`, `budget_tokens`, gates | `just gate plan …` (CL015). `requirements-reviewer` + `alignment-auditor` advisory pass |
| 4 | Approve | human | the plan | `approved_by:` set (hook-protected) | — |
| 5 | Architecture | `/adr` + `/contract-change` | plan §Architecture | ADR 0007 (retriever choice); `contracts/openapi/doc-qa.yaml` v1 | spectral, oasdiff |
| 6 | Scaffold | `/new-model doc-qa` (no new service: the API goes in the existing unit) | template answers | `models/doc-qa/` with `evals/thresholds.yaml` stub (human fills the numbers), model card, `risk_tier: medium` | CL004, render test |
| 7 | Tests first | `test-author` subagent (sonnet) | T5 excerpt + contract | failing tests tagged `br("BR-014")`, e2e spec, golden Q/A set v1 with gold passages (synthetic docs) | tests fail for the right reason |
| 8 | Build | `rag-dev`, `backend-dev`, `frontend-dev` in parallel worktrees | their task excerpt + agent contract + unit `CLAUDE.md` | code; each returns a §5.7 report with the verbatim test line and tokens used | local gates per contract; `protect_paths`; `format_on_edit` |
| 9 | Record | `/work-log` | the reports | `docs/work/DD-MM-YYYY.md` entries per task | report without a test line → not done |
| 10 | PR | `/pm` opens a draft PR | PR template | `Refs: BR-014 · Plan: …` | — |
| 11 | Deterministic gates | `pr.yml` | — | static → security (incl. processor-register check on the LLM SDK call, Presidio on fixtures) → tests + regression → bench (p95) → AI eval (Ragas faithfulness, recall@5, answerability, tokens and cost, with 3 runs and CIs) → trace + `plan-scope` | required checks |
| 12 | AI review | `ai-review.yml` headless: `security-reviewer`, `model-eval-reviewer`, `perf-reviewer`, `alignment-auditor` | diff + plan | PR comments (advisory) | not required |
| 13 | Human review | CODEOWNERS (+ security owner, since the profile is active) | PR | approval | branch protection |
| 14 | Deploy dev | `main.yml` | — | signed image, SBOM, provenance, deploy, smoke, e2e | auto-rollback on smoke fail |
| 15 | UAT | `/uat-plan` → testers | BR-014 ACs | `UAT-021` passed, linked to the e2e spec | `just gate uat` |
| 16 | Release | `/release` → `release.yml` | — | evidence pack, `prod` approval, shadow → canary → full for the model | guard metrics |
| 17 | Hypercare | `/release hypercare` | dashboards | `hypercare.md`; feedback sampled into the labeling queue | exit criteria §2.1 |
| 18 | Learn | `/adapt` | work log, review comments | e.g. a repeated review finding becomes a semgrep rule, with an experiment note (§19.6) | CL checks |

## Gaps found (resolve at Tier 0, then delete this section)

- **Who fills `thresholds.yaml` on first creation?** It's hook-protected,
  and the human needs numbers from POC. The resolution to confirm:
  `/new-model` writes `thresholds.proposed.yaml` from the POC eval report,
  and a human copies it into place.
- **Parallel worktrees and one shared contract.** T1 has to merge (or at
  least commit) before T3 and T4 start, and the plan's `Depends on` column
  must express that. `/pm` must dispatch in dependency waves, not all at once.
- **The token actuals in the report (§5.7).** A subagent can't directly see
  its own usage. The resolution to confirm in §6.4: take it from the
  telemetry (§4.4) per subagent, or have `/pm` record the figure after each
  dispatch.
