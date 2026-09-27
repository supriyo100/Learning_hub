# AI-Enabled Video RAG

Course videos → text documents (OCR + VLM) → RAG. The repo is split by pipeline phase:

| Phase | Folder | Status |
| --- | --- | --- |
| P1 Ingest: download course videos | [pipelines/p1-ingest-download](pipelines/p1-ingest-download/) | built |
| P2 Video → text (OCR + VLM) | [pipelines/p2-video-to-text](pipelines/p2-video-to-text/) | not started |
| P3 RAG | [pipelines/p3-rag](pipelines/p3-rag/) | not started |

Phases exchange data only through files described in [contracts/schemas](contracts/schemas/).

## Setup

```bash
uv sync                  # creates .venv with every workspace package + dev tools
uv run pytest            # offline test suite
uv run p1-download --help
```

Engineering backbone (process, gates, layout rationale): [claude_repo.md](claude_repo.md).
