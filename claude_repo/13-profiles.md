# 13. Compliance and domain profiles

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

A profile is an opt-in overlay listed in `PROJECT.yaml` `profiles:`.
Installing a profile copies `templates/profiles/<profile>/` into the repo.
It can add rule files, hook patterns, CI jobs, reviewer checklists, SDLC
template sections, and platform packages. `CL010` fails when a listed profile
is not installed.

| Profile | Adds |
| --- | --- |
| `regulated-data` (base for any PII/sensitive data) | `.claude/rules/data-protection.md`; data classification column required in `data-inventory.md`; synthetic-data generators in `qa/fixtures/`; PII scanner (Presidio) over fixtures, logs, and eval sets in pre-commit and CI; `platform/*/audit` (append-only audit log of who accessed what) and field-level encryption helpers; log redaction in `platform/*/obs`; RBAC/ABAC policy tests (OPA/conftest); retention and deletion requirements as NFR stubs; breach-notification runbook; `security-reviewer` checklist; `owners.security` as a required prod approver; **external processors** (AI/LLM APIs included) receive sensitive data only under a signed data-processing agreement with retention and region stated, listed in `docs/compliance/processors.md`, and a CI check fails on calls to unlisted providers; **tamper-evident audit log** (hash-chained entries or write-once storage) with a retention period set as an NFR; threat model required per plan touching sensitive data (`templates/threat-model.md`) |
| `healthcare` (extends `regulated-data`) | **No PHI to any processor without a BAA** (LLM/AI APIs, cloud, logging, error tracking, email): the processor is listed in `docs/compliance/processors.md` with BAA status, retention, and region, and a CI check fails when code calls a provider not on the list; **Claude Code never sees real PHI** (prod data reads denied in `permissions`, debugging uses de-identified extracts); de-identification method for UAT data (e.g. HIPAA Safe Harbor or Expert Determination) recorded in the BRD; PHI rules (minimum necessary, access logging, consent); HL7 FHIR contracts in `contracts/schemas/fhir/` with validation; synthetic patient data (e.g. Synthea); clinical-safety review section in POC and UAT templates; human-in-the-loop requirement for AI outputs that affect care; mapping of controls to the applicable regulation (e.g. HIPAA, GDPR, or local equivalents) in `docs/compliance/controls.md` |
| `fintech` (extends `regulated-data`) | PCI scope isolation, tokenization, transaction audit trails, model explainability requirements |
| `public-web` | WCAG AA gate, CSP/security headers test, rate limiting, ZAP full scan on `uat` |

The profile model keeps the backbone general. A secure EHR system
activates `[regulated-data, healthcare]`. An internal analytics tool
activates none.

### 13.1 Writing a new profile

A profile is a folder `templates/profiles/<name>/` with `profile.yaml`
(name, extends, description), `rules/` (path-scoped only), `hooks.yaml`
(extra patterns for `protect_paths`/`guard_commands`), `ci/` (job snippets),
`checklists/security-reviewer.md`, `sdlc/` (sections appended to the
templates), and `platform/` (optional packages). Everything a profile adds
must be triggered by a path, a skill, or a CI job, so a profile costs no
tokens on the always-loaded surface.
