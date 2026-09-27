---
id: <BR/CR/issue id>-<slug>
lane: feature | bug | hotfix | upgrade
status: draft | approved | in-progress | done
approved_by: <human only>        # hook-protected
refs: [BR-###, NFR-###, CR-###, "#issue"]
---
# <title>
## Objective                      <!-- one paragraph; the business outcome -->
## Requirements in scope          <!-- BR/NFR IDs + the acceptance criteria copied verbatim -->
## Architecture                   <!-- units touched, data flow; ADR link if new decision -->
## Contracts                      <!-- API / event / data contracts changed first, with versions -->
## Security & privacy             <!-- data classes touched, authz, audit, profile checklist items -->
## Performance & cost             <!-- budgets: latency, memory, queries, tokens, cost per request -->
## AI evaluation                  <!-- models affected, metrics + thresholds (§8.1), eval set version -->
## Test strategy                  <!-- unit / integration / regression / e2e / bench, mapped to criteria -->
## Dependencies & sequencing      <!-- other plans, migrations (expand/contract), feature flags -->
## Risks                          <!-- each with mitigation -->
## Tasks
| ID | Section (Eng / UI / QA / Sec) | Owner agent | paths (globs it may change) | budget_tokens | Depends on | Acceptance criteria | Gates |
| T1 | Eng | backend-dev | services/patient-api/** | 150k | — | BR-012 AC1–AC3 | test, bench, security |
## Definition of done             <!-- all task gates green, trace covers refs, docs/runbook updated, work-log entries present -->
## Changes                        <!-- dated log of scope changes after approval -->

<!-- Template: docs/plans/<ID>-<slug>.md (the agents' contract) · copy to docs/sdlc/templates/ (plans → docs/plans/) -->
