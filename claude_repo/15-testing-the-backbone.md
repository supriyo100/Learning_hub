# 15. Testing the backbone itself

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

- `tools/claude_support/tests/test_config_lint.py`: one fixture per rule ID. Each must fail with the expected ID and pass once fixed.
- `tools/sdlc/tests/`: gate fixtures (missing section, unsigned, bad ID, uncovered BR) and trace fixtures.
- `templates/tests/test_render.py`: renders each template with copier and runs that unit's `just test`, so a fresh unit starts green.
- `.claude/hooks/tests/`: sample stdin payloads per hook (allow; block lockfile; block sign-off edit; block thresholds; block cross-unit edit; block prod deploy command; remind).
- Skill evals under `.claude/skills/<skill>/evals/`.
- **Acceptance for the initial scaffold:** `just up` brings up one
  http-python, one ui, one job-python, and one model-python unit; `pr.yml`
  and `main.yml` are green on the first push and deploy to `dev`; `just gate
  scoping` fails with a clear message on the empty template; `config_lint`
  passes; the root surface measures under 3k tokens.
