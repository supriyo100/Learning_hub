# P2: Video → text (OCR + VLM)

Not started. Requirements: [docs/project/ocr-vlm.md](../../docs/project/ocr-vlm.md).

**Input:** `data/raw/<course>/manifest.json` (schema: `contracts/schemas/lesson-manifest.schema.json`).
Process only records with `status == "downloaded"`; each `path` is relative to the manifest file.

**Output (to define with this phase's spec):** structured documents under `data/processed/`,
described by a new schema in `contracts/schemas/`.
