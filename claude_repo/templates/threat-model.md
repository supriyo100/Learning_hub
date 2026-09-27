---
version: 1
system: <project>
updated_by_plan: <plan id>
---
# Threat Model — <project>

## Scope and assets        <!-- data classes (from data-inventory), models, credentials, availability -->
## Trust boundaries and data flows   <!-- diagram or list: actor → component → store / external processor -->
## Threats (STRIDE per flow)
| ID | Flow | Category (S/T/R/I/D/E) | Threat | Likelihood | Impact | Mitigation | Verified by (test/check) | Status |
| TM-001 | UI → API | Spoofing | … | M | H | OIDC + MFA | e2e auth test | open |
## AI-specific threats
| ID | Threat | Mitigation | Eval / test |
| TM-A01 | Prompt injection via retrieved documents | input isolation, tool allow-list, output filter | eval: injection set v1 |
| TM-A02 | Sensitive-data leakage in model output | redaction, grounding check | eval: leakage set |
| TM-A03 | Over-privileged agent tools | least-privilege tools, confirmation step | agent eval: policy adherence |
| TM-A04 | Eval / training data poisoning | data provenance, schema + anomaly checks | data validation |
## Residual risks and acceptance   <!-- accepted by (human), date -->

<!-- Template: threat-model.md · copy to docs/sdlc/templates/; instance lives at docs/security/threat-model.md -->
