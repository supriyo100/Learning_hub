# 20. Security and resilience baseline (core, every project)

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

These apply with or without a compliance profile. Profiles (§13) tighten
them.

| Area | Baseline | Evidence / check |
| --- | --- | --- |
| **Threat model** | One per system at BRD exit, updated by any plan that adds a trust boundary, external integration, or sensitive data flow. STRIDE per data flow, including AI-specific threats: prompt injection, data exfiltration via tools, model/eval poisoning, over-privileged agent tools | `docs/security/threat-model.md` from `templates/threat-model.md`; the plan's "Security & privacy" section links the threats it touches; `gate.py brd` requires the file |
| **Secrets** | One secrets manager per environment (cloud KMS-backed secret store, Vault, or SOPS-encrypted files for small setups); injected as env at runtime; rotated on a schedule and on staff change; never in images, manifests, CI logs, or Claude context | gitleaks; `permissions.deny` on secret paths; `guard_commands` blocks printing env; rotation dates in `docs/runbooks/secrets.md` |
| **Identity and access** | SSO/OIDC for humans; least-privilege service identities; no shared accounts; prod access is break-glass and logged; CI uses OIDC federation to the cloud, never long-lived keys | IaC policy tests (conftest); access review each release |
| **Audit logging** | Security-relevant events (auth, permission change, sensitive-data access, admin actions, deploys) go to an append-only store, kept apart from app logs. Profiles add tamper evidence and retention | `platform/*/audit` tests; a log-integrity check in the release checklist |
| **Backup and DR** | RPO and RTO set as NFRs; automated backups encrypted and stored off-site/cross-region; **a restore drill before prod and each quarter**; infrastructure reproducible from IaC | Drill record in `docs/runbooks/dr.md` (date, restored-to, duration vs RTO) |
| **Dependencies and supply chain** | Lockfiles; pinned actions and images; SBOM per image; signed images verified at deploy; Dependabot plus the upgrade lane (§10.6) | trivy, syft, cosign verify in `release.yml` |
| **External processors** | Every third-party service that receives data (including LLM/AI APIs, telemetry, error tracking) is listed with data classes, retention, region, and contract status | `docs/compliance/processors.md`; CI check on outbound SDK/endpoint usage vs the register |
| **AI agent safety (product)** | Tools given to the product's agents are least-privilege and allow-listed; tool outputs are treated as untrusted input; a human confirms irreversible actions; injection cases are in the eval set (§8.1) | Agent eval suite; `security-reviewer` checklist |
| **AI agent safety (dev: Claude Code)** | Claude Code never gets prod credentials or real sensitive data; deploys to shared environments go only through CI; hooks and permissions enforce this (§6.1) | Hook tests; `guard_commands` patterns |
| **Vulnerability response** | Critical: fix or mitigate within 7 days, high within 30 (tune per profile); tracked as `type/security` issues via the upgrade or hotfix lane | `security.yml` weekly; issue SLA report |

### 20.1 Standards mapping (controls → checks)

`docs/security/controls.md` maps each control to the check that proves it,
so "compliant" means a list of passing checks rather than an opinion.

| Standard | Scope | Used for |
| --- | --- | --- |
| OWASP ASVS (Level 2 default; Level 3 with a regulated profile) | app security requirements | NFR stubs, `security-reviewer` checklist, test cases |
| OWASP Top 10 for LLM Applications | prompt injection, insecure output handling, data leakage, excessive agency, … | AI threat rows in the threat model, eval cases (§8.1) |
| NIST AI RMF (map, measure, manage, govern) | AI risk management | model risk tier (§8.2), model card sections |
| SLSA (target Build L2 → L3) | supply chain | provenance attestation in `main.yml`, verified at deploy |
| Profile-specific (e.g. HIPAA Security Rule, PCI DSS, GDPR) | regulation | profile `controls.md` rows |

### 20.2 Security is verified, not asserted

- **Threat model ↔ tests.** Every threat-model row has a "Verified by"
  check that exists. `gate.py` fails when a referenced test or rule is
  missing, and when a mitigated threat's test is skipped.
- **Gate canaries** (§6.6) prove weekly that the security gates still block.
- **Before prod:** an authenticated DAST scan (full, not baseline); an
  independent penetration test or structured peer red-team on the top threat
  rows; an AI red-team pass on the injection, leakage, and excessive-agency
  sets.
- **Every 6 months:** an incident tabletop using `docs/runbooks/incident.md`
  and a restore drill (§20). Results go in `docs/security/exercises.md`.
- **Evidence pack per release.** `release.yml` collects into
  `05-release/<version>/evidence/`: SBOM, scan reports, signature and
  provenance verification, gate results, waivers in force, threat-model
  version, DR drill date, and access-review date. Audits read this folder.

### 20.3 Isolating the development agent

- Claude Code runs in a **devcontainer** or with Claude Code's sandboxing
  enabled. Filesystem access is limited to the repo, and network egress is
  allow-listed (package registries, git host, model API, docs). This is
  verified in §6.4.
- No cloud credentials in the dev environment beyond `dev`-scoped,
  short-lived ones. `uat`/`prod` credentials exist only in CI environments.
- MCP servers are pinned by version, reviewed before being added, and
  scanned in `security.yml`. Tool output from MCP and the web is untrusted
  input.
