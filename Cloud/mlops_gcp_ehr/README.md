# EHR readmission model: MLOps on Google Cloud

Interview prep for a healthcare Senior Data Scientist role: one clinical model (30-day readmission)
taken through the whole ML lifecycle on real de-identified EMR data, with each step mapped to GCP.

| File | What it is |
|---|---|
| `ehr_readmission_mlops_gcp.ipynb` | Executed notebook: contract, cohort, features (ICD, labs, text), grouped CV, gate, registry, serving, drift, plus the GCP code (Healthcare API, BigQuery/BQML, KFP pipeline, Model Monitoring, GitHub Actions) and an interview drill |
| `mlops_gcp_ehr_guide.html` | Interactive guide: pipeline trace, five step-by-step production scenarios (FHIR ingest, PR/CI, monthly CT run, drift incident, canary rollback), results, architecture, MLOps levels, CI/CD, code verified against current packages, interview drill |
| `metrics_summary.json` | Aggregate-only metrics exported by the notebook (no patient rows) |
| `guide_template.html`, `build_guide.py` | Source for the guide; the build step injects the JSON |
| `assets/` | Diagrams from Google Cloud docs (CC BY 4.0), listed in `assets/SOURCES.md` |
| `ml-model-cheatsheet.pdf` | BigQuery ML model-selection cheatsheet, linked from the guide |

Open the guide over HTTP so the SVG diagrams render: `uv run python -m http.server -d Cloud/mlops_gcp_ehr`,
then visit `http://localhost:8000/mlops_gcp_ehr_guide.html`.

The code in the guide was checked on 2026-12-14 against `kfp` 2.18.3, `google-cloud-pipeline-components`
2.23.1 and `google-cloud-aiplatform` 2.12.0 (op names, import paths and argument names), plus the current
official `automl_tabular_classification_beans` notebook.

## Data

MIMIC-IV Clinical Database Demo v2.2 (PhysioNet, open access, 100 patients). The notebook looks for it
in this order: `$MIMIC_DEMO_DIR`, then `./datasets/mimic-iv-clinical-database-demo-2.2/` (a local copy,
gitignored via `Cloud/**/datasets/`), then the EHR project's `datasets/` folder. Never commit the data.

## Rebuild

```bash
uv sync                                   # learning group: pandas, scikit-learn, matplotlib, nbclient
cd Cloud/mlops_gcp_ehr
# Run All in VS Code, or headless:
uv run python -c "import nbformat,nbclient as c;f='ehr_readmission_mlops_gcp.ipynb';nb=nbformat.read(f,4);c.NotebookClient(nb,timeout=600).execute();nbformat.write(nb,f)"
uv run python build_guide.py
```

Model artifacts and the local "registry" go to `data/processed/mlops_ehr/`, which is gitignored.

On the demo data the evaluation gate **rejects** the model (test AUROC 0.59, 95% CI 0.34–0.82 on 55
admissions). That outcome is intentional and honest: it shows the gate working. The same pipeline
pointed at full MIMIC-IV or a hospital EMR is the next step.
