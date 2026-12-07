# Python Learning: Layer 1 (Core Python)

Two notebooks per topic: **read the example, then solve the practice set.**

| # | Topic | Examples (basics → production) | Practice | Questions |
|---|---|---|---|---|
| 01 | Imports and modules | [examples](Examples_notebooks/01_imports_modules.ipynb) | [practice](Practice_notebooks/01_imports_modules.ipynb) | 12 |
| 02 | `from __future__ import annotations` | [examples](Examples_notebooks/02_future_annotations.ipynb) | [practice](Practice_notebooks/02_future_annotations.ipynb) | 11 |
| 03 | Functions, arguments, return values | [examples](Examples_notebooks/03_functions.ipynb) | [practice](Practice_notebooks/03_functions.ipynb) | 14 |
| 04 | `*args`, `**kwargs` | [examples](Examples_notebooks/04_args_kwargs.ipynb) | [practice](Practice_notebooks/04_args_kwargs.ipynb) | 14 |
| 05 | Scope: local, global, nonlocal | [examples](Examples_notebooks/05_scope.ipynb) | [practice](Practice_notebooks/05_scope.ipynb) | 14 |
| 06 | Lists, dicts, tuples, sets | [examples](Examples_notebooks/06_collections.ipynb) | [practice](Practice_notebooks/06_collections.ipynb) | 19 |
| 07 | Comprehensions and lambda | [examples](Examples_notebooks/07_comprehensions_lambda.ipynb) | [practice](Practice_notebooks/07_comprehensions_lambda.ipynb) | 16 |
| 08 | Iterators and generators | [examples](Examples_notebooks/08_iterators_generators.ipynb) | [practice](Practice_notebooks/08_iterators_generators.ipynb) | 18 |

**118 questions** across four levels: 🟢 Basic, 🟡 Intermediate, 🔴 Advanced and 🏭 Production.

## How the practice notebooks work
- Run the **Setup** cell first.
- Write your code **above** the `# ---- tests (don't edit below) ----` line, then run the cell.
  `✅ Qn passed` means you're done.
- **Predict** questions: work out the result in your head, then put it in `answer`. The
  expected value is stored as a hash, so the notebook can't spoil it.
- Reference answers are in [`Practice_notebooks/solutions/`](Practice_notebooks/solutions/).
  Try first! Running a solutions notebook top to bottom passes every test.

Use a Python 3.11+ kernel (`uv run jupyter lab`, or VS Code with the project's `.venv`).
