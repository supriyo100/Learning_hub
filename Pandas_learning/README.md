# Pandas + SQL for supply-chain optimization

Interview prep for a senior Pharma Supply Chain & Enterprise AI role. Pandas and SQL are taught as the data layer
of a decision system: **enterprise tables → clean, validated data → solver parameters → MILP.**

All lessons use one pharma dataset: `demand` (sku × market × month), `inventory` (sku × plant × batch),
`production_capacity` (plant × month) and `sku_master` (sku). SQL runs on Python's built-in `sqlite3`, so no server is needed.

## Lessons

| # | Topic | Examples | Practice | Questions |
|---|---|---|---|---|
| 01 | Pandas and SQL fundamentals: Series/DataFrame, filtering, vectorization, `GROUP BY`/`HAVING`, fan-out, solver dicts | [examples](Examples_notebooks/01_pandas_sql_fundamentals.ipynb) | [practice](Practice_notebooks/01_pandas_sql_fundamentals.ipynb) | 19 |

## Roadmap

1. **Data fundamentals**: Series, DataFrames, `SELECT`/`WHERE`/`GROUP BY`/`HAVING` ✅ · indexing with `.loc`, `.iloc`, `.at`, `.iat` *(next)*
2. **Intermediate data engineering**: joins and merge strategies, NULLs, duplicates, data quality, CTEs and subqueries, vectorization
3. **Advanced SQL and Pandas**: window functions (`ROW_NUMBER`, `RANK`, `LAG`, `LEAD`), rolling aggregations, MultiIndex and reshaping, time series, query optimization
4. **Production pipelines**: SAP ECC/S4-style data, BOM, capacity, ETL/ELT, schema validation, incremental ingestion, reconciliation, logging and testing
5. **Feeding solvers**: DataFrame → sets and parameters, sparse data, Pyomo/PuLP, constraint generation, input validation, solution extraction
6. **Senior scenarios**: shortage allocation, demand prioritization, SLED/expiry, scheduling, capacity bottlenecks, incident debugging

## How the practice notebooks work

- Run the **Setup** cell first.
- Write your code **above** the `# ---- tests (don't edit below) ----` line, then run the cell. `✅ Qn passed` means done.
- **Predict** and **Interview** questions: decide before running, then set `answer`. The expected value is hashed, so the notebook can't spoil it.
- 🎤 For interview questions, post your answer and reasoning in the chat to have it graded as an interviewer would.
- Reference answers are in [`Practice_notebooks/solutions/`](Practice_notebooks/solutions/). Running a solutions notebook top to bottom passes every test.

Use the project's `.venv` (`uv sync` installs pandas through the `learning` dependency group).
