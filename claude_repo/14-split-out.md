# 14. Splitting a unit out later

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

1. `git subtree split -P services/<name> -b split/<name>` (or `models/<name>`) and push to the new repo.
2. `platform/` packages become version-pinned dependencies from the package registry.
3. The unit's contracts move with it. Consumers point at the published copies.
4. Install the cross-cutting agent config: first copy `.claude/{rules,hooks,agents}`,
   the relevant skills, and the active profiles. Once two repos exist, promote
   that set to a local Claude Code plugin (`tools/claude-kit/`).
5. `config_lint.py` must pass in the new repo with no root-level dependencies.

Because §3.1 forbids cross-unit imports and load-bearing root config, steps
1–3 need no code changes. The `isolation` CI job protects that property on
every PR.
