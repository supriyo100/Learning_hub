# 18. Project kickoff checklist

> Part of the AI-SDLC backbone. Index and load map: [../claude_repo.md](../claude_repo.md). Load this part only when its trigger applies.

Answer these in `PROJECT.yaml` or Scoping. They are the only project-specific inputs the backbone needs.

- [ ] Project name, one-line summary, primary users
- [ ] Profiles (§13): what data is handled, and which regulations apply
- [ ] Stack deviations from the default (Python backend / Node UI)
- [ ] Model type(s): none, classical ML, LLM (hosted/self-hosted), or fine-tuned
- [ ] Environments and hosting target (the cloud decision goes in its own ADR)
- [ ] Owners for product, tech, and security sign-off
- [ ] Streaming substrate, if any (affects only the `job-python` client stub)
- [ ] Whether the UI is one unit or several
