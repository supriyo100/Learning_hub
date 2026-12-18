# Python Learning: Core Python, DSA, async and pandas

Two notebooks per topic: **read the example, then solve the practice set.**

| # | Topic | Examples (basics → production) | Practice | Questions |
|---|---|---|---|---|
| 00 | Variables, mutability, identity (`==` vs `is`) | [examples](Examples_notebooks/00_variables_mutability.ipynb) | [practice](Practice_notebooks/00_variables_mutability.ipynb) | 14 |
| 01 | Imports and modules | [examples](Examples_notebooks/01_imports_modules.ipynb) | [practice](Practice_notebooks/01_imports_modules.ipynb) | 12 |
| 02 | `from __future__ import annotations` | [examples](Examples_notebooks/02_future_annotations.ipynb) | [practice](Practice_notebooks/02_future_annotations.ipynb) | 11 |
| 03 | Functions, arguments, return values | [examples](Examples_notebooks/03_functions.ipynb) | [practice](Practice_notebooks/03_functions.ipynb) | 14 |
| 04 | `*args`, `**kwargs` | [examples](Examples_notebooks/04_args_kwargs.ipynb) | [practice](Practice_notebooks/04_args_kwargs.ipynb) | 14 |
| 05 | Scope: local, global, nonlocal | [examples](Examples_notebooks/05_scope.ipynb) | [practice](Practice_notebooks/05_scope.ipynb) | 14 |
| 06 | Lists, dicts, tuples, sets (+ list vs tuple, hashing, STADA Exercise 1 lookups) | [examples](Examples_notebooks/06_collections.ipynb) | [practice](Practice_notebooks/06_collections.ipynb) | 29 |
| 07 | Comprehensions and lambda | [examples](Examples_notebooks/07_comprehensions_lambda.ipynb) | [practice](Practice_notebooks/07_comprehensions_lambda.ipynb) | 16 |
| 08 | Iterators and generators | [examples](Examples_notebooks/08_iterators_generators.ipynb) | [practice](Practice_notebooks/08_iterators_generators.ipynb) | 18 |
| 09 | 🎤 Interview drill: Layer 1 Top-30 questions | [model answers](Examples_notebooks/09_interview_drill.ipynb) | [practice](Practice_notebooks/09_interview_drill.ipynb) | 14 |
| 10 | 🧮 DSA: hash maps, two pointers, sliding window, binary search, stacks, heaps, linked lists, trees, graphs, DP, backtracking, LRU, union-find, trie (+ BOM order, knapsack, k-way merge) | [examples](Examples_notebooks/10_dsa.ipynb) | [practice](Practice_notebooks/10_dsa.ipynb) | 46 |
| 11 | ⚡ Async: `gather`, tasks, `TaskGroup`, timeouts, semaphores, queues, cancellation, locks, `to_thread` (+ retry/backoff, hedged requests, single-flight, solver subprocesses) | [examples](Examples_notebooks/11_async.ipynb) | [practice](Practice_notebooks/11_async.ipynb) | 29 |
| 12 | 🐼 pandas DataFrames: selection, groupby, merge, reshape, cleaning, dates, vectorization, copy-on-write (+ FEFO, validation, reconciliation, solver inputs) | [examples](Examples_notebooks/12_pandas_dataframes.ipynb) | [practice](Practice_notebooks/12_pandas_dataframes.ipynb) | 42 |
| 13 | 📦 Lists, arrays (`array.array` + NumPy), dicts, tuples: 34 worked examples, then practice | examples are inside the practice notebook | [practice](Practice_notebooks/13_list_array_dict_tuple.ipynb) | 45 |

**318 questions** across four levels: 🟢 Basic, 🟡 Intermediate, 🔴 Advanced and 🏭 Production.

## How the practice notebooks work
- Run the **Setup** cell first.
- Write your code **above** the `# ---- tests (don't edit below) ----` line, then run the cell.
  `✅ Qn passed` means you're done.
- **Predict** questions: work out the result in your head, then put it in `answer`. The
  expected value is stored as a hash, so the notebook can't spoil it.
- Reference answers are in [`Practice_notebooks/solutions/`](Practice_notebooks/solutions/).
  Try first! Running a solutions notebook top to bottom passes every test.

Use a Python 3.11+ kernel (`uv run jupyter lab`, or VS Code with the project's `.venv`). Topic 12 needs pandas
(installed by `uv sync` through the `learning` group). Topic 11 uses top-level `await`, which works in Jupyter cells.
For pandas with SQL, see [`../Pandas_learning`](../Pandas_learning/).

## Roadmap (Python for production AI and optimization systems)
1. **Layer 1: Core Python** ✅ (00–09), plus drills: DSA (10), async (11), pandas (12)
2. Layer 2: Advanced Python: decorators (`@cache`, `@property`), `functools`/`itertools`, context managers, exceptions, generics
3. Layer 3: OOP: classes, composition vs inheritance, ABCs, dependency injection, SOLID, MRO, classmethod vs staticmethod
4. Layer 4: Data engineering: pandas/NumPy, SQL, DataFrame → dict lookups, validation, `itertuples` vs `iterrows`
5. Layer 5: Production Python: asyncio, multiprocessing/subprocess, the GIL, logging, pytest, argparse, config
6. Layer 6: Optimization engineering: Pyomo/PuLP, indexed sets and variables, constraint rules, solution post-processing
