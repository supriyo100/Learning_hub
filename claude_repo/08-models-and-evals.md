# 8. Model (AI/ML/LLM) lifecycle

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

A model package moves through the same phases as the rest of the system,
with extra artifacts at each step.

| Phase | Model artifact |
| --- | --- |
| Scoping | Model task framing, success metric tied to a business metric, risks (bias, safety, hallucination, drift) |
| BRD | NFRs for the model: quality thresholds, latency, cost per call, explainability, human-in-the-loop points; data inventory with lineage and consent |
| POC | `03-poc/eval-report.md`: baseline vs candidate(s) on a frozen eval set; go/no-go per hypothesis |
| Build | `models/<model>/` package: data contracts, versioned prompts/features, `evals/thresholds.yaml`, model card, guardrails, registry entry |
| UAT | Human evaluation on UAT scenarios; red-team pass; fairness slice report |
| Deploy | Registry version pinned in serving config; shadow or canary rollout; monitoring dashboards |
| Operate | Drift and quality monitoring; `model-quality` issues feed back into the eval set |

Rules the template enforces:

- **Eval set is frozen and versioned.** New failure cases from issues are
  appended as a new version. The CI gate compares against the registered
  baseline, never against the previous run alone.
- **Thresholds live in `evals/thresholds.yaml`** and change only through an
  ADR, since `protect_paths.py` blocks Claude from editing them.
- **LLM-specific:** prompts and tool schemas are files under `prompts/`, and
  each prompt change runs the eval suite, which includes injection, jailbreak,
  and sensitive-data-leak cases. Guardrails such as input/output filters and
  a grounding check are unit-tested. Model IDs are pinned in settings.
- **Classical ML:** data validated against a schema before training
  (pandera), experiments tracked (MLflow), large data versioned outside git
  (DVC or object storage), seeds fixed, training reproducible from a commit.
- **Model card** (`model-card.md`) is updated in the same PR as any change to
  behaviour. `model-eval-reviewer` checks that it is.
- **Monitoring:** input drift, output distribution, quality proxy, latency,
  and cost, with alerts that open a `model-quality` issue automatically.

### 8.1 AI evaluation gate: metrics by system type

Conventional tests check that code does what it says. The AI eval gate
checks that model behaviour is good enough, and it scores against thresholds
instead of asserting exact outputs. `evals/thresholds.yaml` holds one block
per metric that applies to the model package:

| System type | Metrics (each with a threshold and a baseline) | Tooling |
| --- | --- | --- |
| Classical ML | task metric (AUC, F1, MAE, …), calibration, fairness per slice, latency, drift vs training data | pytest harness, MLflow, Evidently |
| LLM (generation) | task accuracy on golden set, format/schema validity, refusal correctness, toxicity, sensitive-data leakage, prompt-injection resistance, tokens and cost per request, latency | promptfoo or a pytest harness |
| RAG | retrieval recall@k and precision@k, context relevance, faithfulness/groundedness, answer relevance, answerability (correctly says "not found"), hallucination rate, citation correctness, tokens, cost, latency | Ragas or DeepEval, plus a golden Q/A set with gold passages |
| Agent / tool-use | tool-selection accuracy, tool-argument correctness, task success rate, steps to completion, recovery from tool failure, grounding of final answer, policy/permission adherence (never calls a forbidden tool), tokens, cost | scripted scenarios with mocked tools, trajectory assertions, DeepEval or a pytest harness |

LLM-as-judge metrics use a pinned judge model and a fixed rubric. They are
calibrated against a small human-labelled set and recorded in the model
card. A judge change is an ADR, because it moves every baseline.

### 8.2 Model risk tier (rigor scales with risk)

Each model package declares `risk_tier` in `model-card.md`, set in the
BRD/threat model and approved by a human.

| Tier | Example | Required |
| --- | --- | --- |
| Low | internal summarization, search ranking | offline eval gate, monitoring |
| Medium | user-facing generation, recommendations | + slice/fairness metrics, red-team set, shadow before release |
| High | decisions affecting health, money, access, or safety | + human-in-the-loop on every output that acts, clinician/domain-expert review set, canary with guard metrics, quarterly re-validation, documented fallback when the model is down or unsure |

### 8.3 Statistical rigor

- **Size and coverage.** The eval set declares slices (user group, input
  type, language, edge cases). Each slice has a minimum sample size set so
  the confidence interval is tight enough to tell apart the threshold and
  baseline (e.g. ≥ 100 cases per slice for proportion metrics at ±10%).
  `datasheet.md` documents source, collection, labeling, and known gaps.
- **Significance, not noise.** The gate compares candidate and baseline with
  a paired test or bootstrap confidence interval, and blocks only on a
  regression that is statistically significant *or* past an absolute floor.
  This prevents both false alarms and silent slides.
- **Non-determinism.** Temperature and seed are pinned where the API allows
  it. Generative metrics run k times (default 3) and report the mean and
  variance. A flaky case (disagreeing across runs) is flagged and reviewed,
  never silently dropped.
- **Reproducibility record.** Every eval run stores the model ID and
  version, prompt hash, tool schema hash, retriever index version, dataset
  version, seed, judge model, and code commit (MLflow run or `eval-report`
  frontmatter). A result without this record doesn't count.
- **Judge calibration.** An LLM judge must agree with human labels
  (Cohen's κ ≥ 0.7, or ≥ 85% agreement) on a held-out calibration set before
  its scores can gate anything. It is re-checked when the judge or rubric changes.
- **Held-out set.** Part of the eval set (e.g. 20%) is never used during
  prompt or feature iteration, and is run only at release, to catch
  overfitting to the eval set.

### 8.4 Online evaluation and the feedback loop

- **Rollout.** Shadow (the new version runs silently on live traffic), then
  canary (small share with guard metrics: quality proxy, error rate, latency,
  cost, safety flags), then full. Automatic rollback when a guard metric
  crosses its limit.
- **Production feedback.** Explicit (ratings, corrections, expert review
  queue for high-tier models) and implicit (edits, retries, escalations)
  signals are sampled into a labeling queue. The labeling protocol defines
  who labels, the guidelines, and the agreement check. Labeled failures are
  appended to the eval set as a new version.
- **Scheduled re-validation.** Medium tier re-validates every 6 months and
  high tier every quarter, plus whenever monitoring shows drift or a provider
  changes a model version.
