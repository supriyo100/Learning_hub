# EHR readmission model: MLOps on Google Cloud

Interview prep for a healthcare Senior Data Scientist role: one clinical model (30-day readmission)
taken through the whole ML lifecycle on real de-identified EMR data, with each step mapped to GCP.

| File | What it is |
|---|---|
| `ehr_readmission_mlops_gcp.ipynb` | Executed notebook: contract, cohort, features (ICD, labs, text), grouped CV, gate, registry, serving, drift, plus the GCP code (Healthcare API, BigQuery/BQML, KFP pipeline, Model Monitoring, GitHub Actions) and an interview drill |
| `mlops_gcp_ehr_guide.html` | Interactive guide. Open it in a browser. |
| `metrics_summary.json` | Aggregate-only metrics exported by the notebook (no patient rows) |
| `guide_template.html`, `build_guide.py` | Source for the guide; the build step injects the JSON |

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
