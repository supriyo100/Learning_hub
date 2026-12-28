# Python Interview Prep: Senior AI Architect

> Base document for interview preparation. Sections: study roadmap, Pythonic Python
> (complete idiom list), core/advanced Python, AI-architect topics (GraphQL, FastAPI
> `Depends`, LangGraph, KV cache and memory, ETL), flashcards, and system-design prompts.
> Flowcharts are Mermaid (render in GitHub, VS Code, and Notion code blocks set to *Mermaid*).
>
> Companion flashcard notebook: `interview_flashcards.ipynb` (generated from the
> **Flashcards** sections of this file).

---

## 0. Study roadmap

```mermaid
flowchart TD
    A[Start: Senior AI Architect prep] --> B[1. Pythonic Python<br/>idioms and anti-patterns]
    B --> C[2. Core language depth<br/>data model, generators, decorators, context managers]
    C --> D[3. Typing and API design<br/>Protocol, Generic, Pydantic v2]
    D --> E[4. Concurrency and performance<br/>GIL, asyncio, multiprocessing, profiling]
    E --> F[5. Serving<br/>FastAPI, Depends, GraphQL, streaming]
    F --> G[6. AI stack<br/>LangGraph, RAG, KV cache, inference]
    G --> H[7. Data engineering<br/>ETL/ELT, orchestration, validation]
    H --> I[8. System design rounds<br/>cost, latency, scale, observability]
    I --> J{Mock interview<br/>ready?}
    J -- No --> K[Review flashcards<br/>and weak areas]
    K --> E
    J -- Yes --> L[Interview]
```

| Priority | Area | Why it matters at senior level |
|---|---|---|
| 1 | Concurrency / asyncio | Most common senior gap; LLM apps are I/O-bound fan-out |
| 2 | Typing + Pydantic | Structured outputs, tool schemas, API contracts |
| 3 | Pythonic idioms | Signals fluency in every coding round |
| 4 | AI stack (LangGraph, RAG, KV cache) | Domain depth for the role |
| 5 | ETL + serving | End-to-end ownership |
| 6 | System design | Architect-level judgment and trade-offs |

---

## 1. Pythonic Python: complete idiom list

### 1.1 Iteration

| # | Idiom | Pythonic | Avoid |
|---|---|---|---|
| 1 | Iterate directly | `for item in items:` | `for i in range(len(items)): items[i]` |
| 2 | Index + value | `for i, x in enumerate(items, start=1):` | manual counter `i += 1` |
| 3 | Parallel iteration | `for a, b in zip(xs, ys, strict=True):` | indexing both lists |
| 4 | Reverse | `for x in reversed(items):` | `items[::-1]` when only iterating (copies) |
| 5 | Sorted iteration | `for x in sorted(items, key=len):` | sort then loop with index |
| 6 | Dict items | `for k, v in d.items():` | `for k in d: v = d[k]` |
| 7 | Loop `else` | `for ... else:` runs if no `break` | flag variable `found = False` |
| 8 | Infinite counter | `itertools.count()` | `while True: i += 1` |
| 9 | Chunking | `itertools.batched(it, n)` (3.12+) | manual slicing loops |
| 10 | Pairwise | `itertools.pairwise(xs)` (3.10+) | `zip(xs, xs[1:])` (copies) |
| 11 | Flatten one level | `itertools.chain.from_iterable(lists)` | nested append loops |
| 12 | Group consecutive | `itertools.groupby(sorted_xs, key=f)` | manual state tracking |

```python
for i, (name, score) in enumerate(zip(names, scores, strict=True), start=1):
    print(f"{i}. {name}: {score}")

for user in users:
    if user.is_admin:
        break
else:
    raise LookupError("no admin found")
```

### 1.2 Comprehensions and generator expressions

| # | Idiom | Example |
|---|---|---|
| 13 | List comprehension | `[x * x for x in xs if x % 2 == 0]` |
| 14 | Dict comprehension | `{u.id: u for u in users}` |
| 15 | Set comprehension | `{w.lower() for w in words}` |
| 16 | Generator expression (lazy) | `sum(x * x for x in xs)` (no list built) |
| 17 | Invert a dict | `{v: k for k, v in d.items()}` |
| 18 | Nested (flatten) | `[c for row in grid for c in row]` |
| 19 | Keep it readable | > 2 clauses → use a loop or helper function |
| 20 | Don't use for side effects | `[print(x) for x in xs]` ❌ → plain `for` loop |

### 1.3 Unpacking and assignment

| # | Idiom | Example |
|---|---|---|
| 21 | Tuple unpacking | `x, y = point` |
| 22 | Swap | `a, b = b, a` |
| 23 | Star unpacking | `first, *rest = items`; `*head, last = items` |
| 24 | Ignore values | `_, ext = os.path.splitext(p)`; `for _ in range(3):` |
| 25 | Nested unpacking | `for name, (lat, lon) in places:` |
| 26 | Merge dicts | `merged = a \| b` (3.9+); `a \|= b` |
| 27 | Spread into calls | `f(*args, **kwargs)` |
| 28 | Combine iterables | `[*a, *b]`, `{**d1, **d2}` |
| 29 | Walrus `:=` | `while (chunk := f.read(8192)):` |
| 30 | Chained comparison | `if 0 <= x < 10:` |
| 31 | Conditional expression | `label = "even" if n % 2 == 0 else "odd"` |
| 32 | Multiple targets | `a = b = 0` (only for immutables!) |

### 1.4 Truthiness and comparisons

| # | Idiom | Pythonic | Avoid |
|---|---|---|---|
| 33 | Empty check | `if not items:` | `if len(items) == 0:` |
| 34 | None check | `if x is None:` | `if x == None:` |
| 35 | Bool check | `if flag:` | `if flag == True:` |
| 36 | Membership | `if key in d:` / `if x in {1, 2, 3}:` | `if key in d.keys():` |
| 37 | Any / all | `any(u.active for u in users)` | loop with flag |
| 38 | Type check | `isinstance(x, (int, float))` | `type(x) == int` |
| 39 | Identity vs equality | `is` for singletons (`None`, `True`, sentinels); `==` for values | `is` on ints/strings |

### 1.5 Dictionaries and collections

| # | Idiom | Example |
|---|---|---|
| 40 | Default on missing | `d.get(key, default)` |
| 41 | Insert if missing | `d.setdefault(key, []).append(v)` |
| 42 | Grouping | `groups = defaultdict(list); groups[k].append(v)` |
| 43 | Counting | `Counter(words).most_common(3)` |
| 44 | Queue / sliding window | `deque(maxlen=5)`; `appendleft`, `popleft` O(1) |
| 45 | Lightweight records | `NamedTuple`, `@dataclass(frozen=True, slots=True)` |
| 46 | Layered config | `ChainMap(cli_args, env, defaults)` |
| 47 | Heap / top-k | `heapq.nlargest(k, items, key=f)` |
| 48 | Sorted insert | `bisect.insort(sorted_list, x)` |
| 49 | Dicts keep insertion order | guaranteed since 3.7 (`OrderedDict` only for `move_to_end`) |
| 50 | Sets for dedup/membership | `seen = set()`; O(1) lookups; `a & b`, `a - b` |
| 51 | Sort by multiple keys | `sorted(rows, key=lambda r: (r.dept, -r.salary))` |
| 52 | `operator` helpers | `sorted(rows, key=itemgetter("age"))`, `attrgetter("name")` |

### 1.6 Strings

| # | Idiom | Example |
|---|---|---|
| 53 | f-strings | `f"{name!r} has {score:.2f} ({pct:.1%})"` |
| 54 | Debug f-string | `f"{x=}"` → `x=42` |
| 55 | Join | `", ".join(names)` (never `+=` in a loop) |
| 56 | Prefix/suffix | `s.startswith(("http://", "https://"))`; `s.removeprefix("v")` |
| 57 | Strip/split | `line.strip().split(",", maxsplit=1)` |
| 58 | Multi-line | triple quotes + `textwrap.dedent` |
| 59 | Raw strings for regex | `re.compile(r"\d+")` |
| 60 | Formatting numbers | `f"{n:,}"`, `f"{n:08.3f}"`, `f"{n:>10}"` |

### 1.7 Functions

| # | Idiom | Example / rule |
|---|---|---|
| 61 | Keyword-only args | `def connect(host, *, timeout=5):` |
| 62 | Positional-only args | `def f(x, y, /):` |
| 63 | Mutable default pitfall | `def f(items=None): items = items or []` (never `items=[]`) |
| 64 | `*args, **kwargs` | forward args in wrappers/decorators |
| 65 | Return early (guard clauses) | flatten nested `if`s |
| 66 | Return tuples / dataclasses | `return mean, std` |
| 67 | First-class functions | pass functions as strategies: `sorted(x, key=f)` |
| 68 | `lambda` only for tiny inline | otherwise `def` (named, testable) |
| 69 | `functools.partial` | pre-fill arguments |
| 70 | `functools.lru_cache` / `cache` | memoize pure functions |
| 71 | `functools.singledispatch` | type-based overloading |
| 72 | `functools.wraps` | preserve metadata in decorators |
| 73 | Docstrings + type hints | `def f(x: int) -> str:` + `"""Summary."""` |

### 1.8 Classes and the data model

| # | Idiom | Example / rule |
|---|---|---|
| 74 | `@dataclass` over boilerplate | auto `__init__`, `__repr__`, `__eq__` |
| 75 | `@property` over getters/setters | `obj.area` not `obj.get_area()` |
| 76 | `__repr__` for debugging | unambiguous, ideally `eval`-able |
| 77 | `__str__` for users | human-readable |
| 78 | Dunder protocols | `__len__`, `__iter__`, `__contains__`, `__getitem__`, `__call__`, `__enter__/__exit__` |
| 79 | Duck typing / EAFP | "if it walks like a duck"; use `Protocol` for static checks |
| 80 | `@classmethod` alternate constructors | `Config.from_env()` |
| 81 | `@staticmethod` sparingly | often better as a module-level function |
| 82 | Composition over inheritance | inject collaborators |
| 83 | `__slots__` | memory savings for many instances |
| 84 | `__eq__` + `__hash__` together | hashable only if immutable |
| 85 | `Enum` for constants | `class Status(Enum): OK = "ok"` |
| 86 | ABC / Protocol for interfaces | `class LLM(Protocol): def complete(self, p: str) -> str: ...` |

### 1.9 Error handling

| # | Idiom | Example / rule |
|---|---|---|
| 87 | EAFP over LBYL | `try: v = d[k]` `except KeyError:` vs checking first |
| 88 | Catch specific exceptions | never bare `except:`; avoid `except Exception: pass` |
| 89 | Exception chaining | `raise ConfigError("bad") from err` |
| 90 | `else` / `finally` | `else` runs if no exception; `finally` always |
| 91 | Custom exception hierarchy | `class AppError(Exception)`, `class RetryableError(AppError)` |
| 92 | `contextlib.suppress` | `with suppress(FileNotFoundError): os.remove(p)` |
| 93 | `ExceptionGroup` / `except*` | 3.11+, for `TaskGroup` failures |
| 94 | `add_note()` | enrich exceptions with context (3.11+) |

### 1.10 Resources and context managers

| # | Idiom | Example |
|---|---|---|
| 95 | `with` for resources | `with open(p, encoding="utf-8") as f:` |
| 96 | Multiple managers | `with open(a) as fa, open(b) as fb:` |
| 97 | Custom manager | `@contextlib.contextmanager` + `yield` |
| 98 | Dynamic stack | `contextlib.ExitStack()` |
| 99 | Async manager | `async with session:`; `@asynccontextmanager` |
| 100 | Locks | `with lock:` (never manual acquire/release) |

### 1.11 Generators and iterators

| # | Idiom | Example |
|---|---|---|
| 101 | Generator functions | `yield` for lazy streams (constant memory) |
| 102 | `yield from` | delegate to sub-generator |
| 103 | Pipelines | `load(transform(extract(src)))` with generators |
| 104 | Iterator protocol | `__iter__` returns self, `__next__` raises `StopIteration` |
| 105 | Exhaustion gotcha | generators are single-use |
| 106 | `itertools.islice` | take first n lazily |
| 107 | `iter(callable, sentinel)` | `for block in iter(lambda: f.read(4096), b""):` |

### 1.12 Modern Python (3.8–3.13)

| # | Feature | Version |
|---|---|---|
| 108 | Walrus `:=` | 3.8 |
| 109 | Positional-only `/` | 3.8 |
| 110 | Dict union `\|` | 3.9 |
| 111 | Built-in generics `list[int]` | 3.9 |
| 112 | `X \| Y` union types | 3.10 |
| 113 | Structural pattern matching `match/case` | 3.10 |
| 114 | `zip(strict=True)` | 3.10 |
| 115 | `ExceptionGroup`, `TaskGroup`, `tomllib`, `Self` | 3.11 |
| 116 | `type` alias statement, PEP 695 generics `def f[T](x: T)` | 3.12 |
| 117 | `itertools.batched` | 3.12 |
| 118 | Free-threaded build (no GIL, experimental), new REPL | 3.13 |

```python
match event:
    case {"type": "click", "pos": (x, y)}:
        handle_click(x, y)
    case {"type": "key", "key": str(k)} if k.isalpha():
        handle_key(k)
    case _:
        log.warning("unknown event")
```

### 1.13 Standard library over hand-rolled code

| # | Use | Instead of |
|---|---|---|
| 119 | `pathlib.Path` | `os.path` string juggling |
| 120 | `logging` | `print` debugging in production |
| 121 | `json`, `tomllib`, `csv` | manual parsing |
| 122 | `datetime` with `zoneinfo` (aware datetimes) | naive datetimes |
| 123 | `subprocess.run([...], check=True)` | `os.system` |
| 124 | `argparse` / `typer` | parsing `sys.argv` by hand |
| 125 | `secrets` | `random` for tokens |
| 126 | `statistics` | hand-written mean/median |
| 127 | `concurrent.futures` | manual thread management |
| 128 | `if __name__ == "__main__":` | top-level script side effects |

### 1.14 Anti-patterns checklist

| Anti-pattern | Fix |
|---|---|
| `range(len(x))` | `enumerate` / direct iteration |
| Mutable default args | `None` + create inside |
| Bare `except:` | specific exceptions |
| `type(x) == T` | `isinstance` |
| String `+=` in loops | `"".join(...)` |
| `== None` | `is None` |
| Import `*` | explicit imports |
| Shadowing builtins (`list`, `id`, `type`) | rename |
| Deep nesting | guard clauses, helpers |
| Getters/setters | `@property` |
| Global mutable state | dependency injection |
| `time.sleep` in async code | `await asyncio.sleep` |
| Blocking I/O in `async def` | async client or `asyncio.to_thread` |
| Huge list when you only iterate | generator |
| Catch-and-ignore | log, re-raise, or handle |

### 1.15 Flowcharts: Pythonic decisions

**Which collection?**

```mermaid
flowchart TD
    A[Need a collection] --> B{Key-value lookup?}
    B -- Yes --> C{Missing keys need default?}
    C -- Yes --> D[defaultdict]
    C -- Counting --> E[Counter]
    C -- No --> F[dict]
    B -- No --> G{Need uniqueness or O1 membership?}
    G -- Yes --> H{Mutable?}
    H -- Yes --> I[set]
    H -- No --> J[frozenset]
    G -- No --> K{Add/remove at both ends?}
    K -- Yes --> L[deque]
    K -- No --> M{Fixed record with named fields?}
    M -- Yes --> N[dataclass / NamedTuple]
    M -- No --> O{Immutable sequence?}
    O -- Yes --> P[tuple]
    O -- No --> Q{Need min/max repeatedly?}
    Q -- Yes --> R[heapq on list]
    Q -- No --> S[list]
```

**Error-handling style:**

```mermaid
flowchart TD
    A[Operation may fail] --> B{Failure is common and cheap to check?}
    B -- Yes --> C[LBYL: if key in d]
    B -- No --> D[EAFP: try/except specific error]
    D --> E{Can you handle it here?}
    E -- Yes --> F[Handle + log]
    E -- No --> G{Need more context?}
    G -- Yes --> H[raise NewError from err]
    G -- No --> I[Let it propagate]
```

---

## 2. Core language depth

### 2.1 Data model and object internals
- Everything is an object: identity (`id`), type, value
- Mutable vs immutable: `list/dict/set` vs `int/str/tuple/frozenset`
- Names are references; assignment never copies; `copy.copy` vs `copy.deepcopy`
- Reference counting + cyclic garbage collector (`gc`), `weakref`
- Small-int caching (-5..256) and string interning: why `is` on values is a bug
- Attribute lookup: instance `__dict__` → class → MRO; descriptors (`__get__/__set__`)
- MRO and C3 linearization; `super()` cooperative inheritance
- Metaclasses (`type`), `__init_subclass__`, class decorators (how Pydantic/ORMs work)
- Bytecode (`dis`), CPython compile → bytecode → eval loop

### 2.2 Scope and closures
- LEGB rule (Local, Enclosing, Global, Built-in), `nonlocal`, `global`
- Late-binding closures in loops (`lambda i=i: i` fix)

### 2.3 Decorators
- Function decorators, decorators with arguments (three levels), class decorators
- Real uses: retry/backoff, timing, caching, auth, tracing, rate limiting, registration

```python
import functools, time

def retry(times=3, delay=0.5, exceptions=(Exception,)):
    def decorator(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return fn(*args, **kwargs)
                except exceptions:
                    if attempt == times:
                        raise
                    time.sleep(delay * 2 ** (attempt - 1))
        return wrapper
    return decorator
```

### 2.4 Typing and API design
- `TypeVar`, `Generic`, `Protocol` (structural), `Literal`, `TypedDict`, `Annotated`, `ParamSpec`, `Self`, `overload`
- `mypy` / `pyright` in CI
- `dataclass` vs `attrs` vs Pydantic v2 (validation at boundaries, `model_json_schema()` for LLM tools)
- Protocols for pluggable providers (LLM, vector DB, storage)

---

## 3. Concurrency and performance

### 3.1 Concepts
- GIL: one thread runs Python bytecode at a time; released during I/O and in many C extensions
- Free-threaded CPython (3.13+, PEP 703) and subinterpreters (PEP 734)
- `threading` → I/O-bound with blocking libraries
- `asyncio` → high-concurrency I/O (LLM calls, HTTP, DB)
- `multiprocessing` / `ProcessPoolExecutor` → CPU-bound (pickling overhead)
- asyncio: event loop, coroutines, `gather`, `TaskGroup`, `Semaphore`, `wait_for`/`timeout`, cancellation, `to_thread`
- Profiling: `cProfile`, `py-spy`, `scalene`, `tracemalloc`, `line_profiler`
- Speed: NumPy vectorization, Polars/Arrow, Numba, Cython, Rust/PyO3

### 3.2 Flowchart: choosing a concurrency model

```mermaid
flowchart TD
    A[Slow workload] --> B{Profile first:<br/>where is time spent?}
    B -- Waiting on network/disk --> C{Async-capable libraries?}
    C -- Yes --> D[asyncio + Semaphore<br/>for rate limits]
    C -- No --> E[ThreadPoolExecutor<br/>or asyncio.to_thread]
    B -- CPU in Python code --> F{Vectorizable?}
    F -- Yes --> G[NumPy / Polars / PyTorch]
    F -- No --> H{Free-threaded 3.13t OK?}
    H -- Yes --> I[Threads, no GIL]
    H -- No --> J[ProcessPoolExecutor<br/>or Ray / Numba / Rust]
    B -- GPU --> K[Batching, mixed precision,<br/>torch.compile]
```

### 3.3 Example: bounded async fan-out (LLM calls)

```python
import asyncio

async def run_all(prompts, llm, limit=10):
    sem = asyncio.Semaphore(limit)

    async def one(p):
        async with sem:
            async with asyncio.timeout(30):
                return await llm.complete(p)

    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(one(p)) for p in prompts]
    return [t.result() for t in tasks]
```

---

## 4. GraphQL

### 4.1 Key concepts
- Schema-first typed API: types, queries, mutations, subscriptions, inputs, enums, interfaces, unions
- Resolvers per field; the execution engine walks the query tree
- N+1 problem → DataLoader (per-request batching + caching)
- Security: depth limits, complexity/cost analysis, persisted queries, field-level auth, disable introspection in prod
- Federation (Apollo): subgraphs → supergraph via a gateway
- Python libs: Strawberry (code-first, type hints, FastAPI integration), Graphene, Ariadne (schema-first)
- AI angle: GraphQL as an agent tool; LLM writes queries against an introspected schema with guardrails

### 4.2 Flowchart: request lifecycle

```mermaid
flowchart LR
    A[Client query] --> B[Parse]
    B --> C[Validate vs schema<br/>depth/complexity limits]
    C --> D[Execute: walk fields]
    D --> E[Resolvers]
    E --> F[DataLoader batches<br/>keys per tick]
    F --> G[(DB / services)]
    G --> F --> E --> H[Assemble data + errors]
    H --> I[JSON response]
```

### 4.3 Example

```python
import strawberry
from strawberry.fastapi import GraphQLRouter

@strawberry.type
class Lesson:
    id: int
    title: str

@strawberry.type
class Query:
    @strawberry.field
    def lessons(self, chapter: int) -> list[Lesson]:
        return repo.get_lessons(chapter)

app.include_router(GraphQLRouter(strawberry.Schema(Query)), prefix="/graphql")
```

### 4.4 Flashcards: GraphQL

1. **Q:** GraphQL vs REST: key differences?
   **A:** Single endpoint; client selects fields (no over/under-fetching); strongly typed schema and introspection. Cons: HTTP caching is harder, server complexity is higher, query-cost risk.
2. **Q:** Query vs mutation vs subscription?
   **A:** Read, write, and real-time push (usually over WebSockets).
3. **Q:** What is a resolver?
   **A:** A function that returns the value for one field; the engine calls resolvers while walking the query tree.
4. **Q:** What is the N+1 problem and how do you fix it?
   **A:** Fetching a list then issuing one DB call per child item. Fix with DataLoader: batch keys within a tick and cache per request.
5. **Q:** How do you secure a GraphQL API?
   **A:** Depth and complexity limits, persisted queries, field-level authorization, rate limiting, disable introspection in production.
6. **Q:** How do you cache GraphQL responses?
   **A:** POST breaks HTTP caching, so use persisted queries over GET, response caching keyed by query hash plus variables, client normalized caches (Apollo), and DataLoader per request.
7. **Q:** What is GraphQL federation?
   **A:** Composing multiple subgraphs (owned by different teams) into one supergraph behind a gateway/router.
8. **Q:** How does GraphQL report errors?
   **A:** Usually HTTP 200 with an `errors` array alongside partial `data`.
9. **Q:** Schema-first vs code-first?
   **A:** Schema-first writes SDL then binds resolvers (Ariadne); code-first derives schema from Python types (Strawberry, Graphene).
10. **Q:** When would you NOT use GraphQL?
    **A:** Simple CRUD, file uploads, CDN-heavy caching, or internal service-to-service calls (prefer gRPC).

---

## 5. FastAPI `Depends` (dependency injection)

### 5.1 Key concepts
- `Depends(fn)` declares a dependency; FastAPI resolves it recursively per request and injects the result
- Per-request caching (same dependency runs once per request; `use_cache=False` to disable)
- `yield` dependencies for setup/teardown (DB session, HTTP client, spans)
- Class dependencies, parameterized dependencies (callable instances)
- Router/app-level dependencies for auth
- `Security()` with OAuth2 scopes
- Testing via `app.dependency_overrides`
- `Annotated[T, Depends(f)]` aliases
- Lifespan creates singletons; `Depends` hands them out

### 5.2 Flowchart: dependency resolution

```mermaid
flowchart TD
    A[HTTP request] --> B[Match route]
    B --> C[Build dependency graph<br/>from signature]
    C --> D{Dependency cached<br/>this request?}
    D -- Yes --> E[Reuse value]
    D -- No --> F[Resolve sub-dependencies first]
    F --> G[Call dependency<br/>sync → threadpool, async → loop]
    G --> H{yield dependency?}
    H -- Yes --> I[Run code before yield]
    H -- No --> J[Return value]
    I --> K[Inject into endpoint]
    J --> K
    E --> K
    K --> L[Endpoint runs → response]
    L --> M[Teardown: code after yield]
```

### 5.3 Example

```python
from contextlib import asynccontextmanager
from typing import Annotated
from fastapi import Depends, FastAPI, Request

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.llm = LLMClient()           # singleton created once
    yield
    await app.state.llm.aclose()

app = FastAPI(lifespan=lifespan)

async def get_db():
    session = SessionLocal()
    try:
        yield session
    finally:
        await session.close()

def get_llm(request: Request) -> LLMClient:
    return request.app.state.llm

DB = Annotated[AsyncSession, Depends(get_db)]
LLM = Annotated[LLMClient, Depends(get_llm)]

@app.post("/ask")
async def ask(q: str, db: DB, llm: LLM):
    return await llm.answer(q, await retrieve(db, q))
```

### 5.4 Flashcards: FastAPI Depends

1. **Q:** What does `Depends` do?
   **A:** Declares a dependency that FastAPI resolves recursively per request and injects into the endpoint or another dependency.
2. **Q:** If two parameters use the same dependency, is it called twice?
   **A:** No. Results are cached within a single request; pass `use_cache=False` to force separate calls.
3. **Q:** What are `yield` dependencies for?
   **A:** Setup before `yield`, teardown after (DB sessions, clients, tracing spans); teardown runs after the response.
4. **Q:** How do you mock a dependency in tests?
   **A:** `app.dependency_overrides[get_llm] = fake_llm`, then clear it after the test.
5. **Q:** `Depends` vs lifespan: when to use which?
   **A:** Lifespan creates app-wide singletons once (models, pools); `Depends` provides them (or per-request resources) to endpoints.
6. **Q:** How do you apply auth to every route in a router?
   **A:** `APIRouter(dependencies=[Depends(verify_token)])` or `FastAPI(dependencies=[...])`.
7. **Q:** `Depends` vs `Security`?
   **A:** `Security` is `Depends` plus OAuth2 scopes, documented in OpenAPI.
8. **Q:** Can a class be a dependency?
   **A:** Yes. FastAPI calls `__init__` with resolved params; an instance with `__call__` makes a parameterized dependency.
9. **Q:** Why use `Annotated[T, Depends(f)]`?
   **A:** Reusable type alias, cleaner endpoint signatures, and the type stays correct for editors and type checkers.
10. **Q:** Sync vs async dependencies?
    **A:** Sync ones run in a threadpool; async ones run on the event loop, so never block inside `async def`.

---

## 6. LangGraph

### 6.1 Key concepts
- `StateGraph`: typed state (TypedDict/Pydantic), nodes return partial updates, edges (fixed/conditional), `compile()`
- Reducers (`Annotated[list, add_messages]`) define merge behavior
- Prebuilt `ToolNode`, `create_react_agent`
- Checkpointers (`MemorySaver`, `SqliteSaver`, `PostgresSaver`) + `thread_id` → memory, resume, time travel
- Human-in-the-loop: `interrupt()` + `Command(resume=...)`
- Long-term memory: `Store` (namespaced KV + semantic search, cross-thread)
- Multi-agent: supervisor, swarm/handoff, subgraphs
- Streaming modes: `values`, `updates`, `messages`, `custom`
- Judgment: a plain loop is enough for simple tool use; LangGraph for durable, branching, HITL flows

### 6.2 Flowchart: self-correcting RAG agent

```mermaid
flowchart TD
    S([START]) --> R[retrieve]
    R --> G{grade_docs:<br/>relevant?}
    G -- No --> Q[rewrite_query]
    Q --> R
    G -- Yes --> GEN[generate]
    GEN --> H{hallucination_check:<br/>grounded?}
    H -- No --> GEN
    H -- Yes --> T{needs tool?}
    T -- Yes --> TOOL[ToolNode]
    TOOL --> GEN
    T -- No --> HITL{high-risk action?}
    HITL -- Yes --> I[interrupt: human approval]
    I --> E([END])
    HITL -- No --> E
```

### 6.3 Example

```python
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.memory import MemorySaver

class State(TypedDict):
    messages: Annotated[list, add_messages]
    docs: list[str]

def retrieve(s: State):
    return {"docs": vector_search(s["messages"][-1].content)}

def generate(s: State):
    return {"messages": [llm.invoke(build_prompt(s))]}

g = StateGraph(State)
g.add_node("retrieve", retrieve)
g.add_node("generate", generate)
g.add_edge(START, "retrieve")
g.add_edge("retrieve", "generate")
g.add_edge("generate", END)
app = g.compile(checkpointer=MemorySaver())

app.invoke({"messages": [("user", "What is lesson 3 about?")]},
           config={"configurable": {"thread_id": "u1"}})
```

### 6.4 Flashcards: LangGraph

1. **Q:** Why LangGraph over a plain agent loop?
   **A:** Durable state, branching and cycles, checkpoints, human-in-the-loop, and streaming. A plain loop is fine for simple tool calling.
2. **Q:** What are LangGraph's core building blocks?
   **A:** Typed state, nodes (functions returning partial state updates), edges (fixed or conditional), and `compile()`.
3. **Q:** What is a reducer?
   **A:** A function that defines how a node's update merges into state; `add_messages` appends, default overwrites.
4. **Q:** How do you build a tool-calling loop?
   **A:** LLM node → conditional edge to `ToolNode` if tool calls exist → edge back to LLM; otherwise `END`.
5. **Q:** What does a checkpointer do?
   **A:** Persists state after each step keyed by `thread_id`, enabling conversation memory, crash recovery, and time travel.
6. **Q:** Short-term vs long-term memory in LangGraph?
   **A:** Short-term is per-thread checkpointed state; long-term is the cross-thread `Store` (namespaced KV + semantic search).
7. **Q:** How does human-in-the-loop work?
   **A:** `interrupt()` pauses execution with state persisted; resume later with `Command(resume=value)`.
8. **Q:** Name multi-agent patterns.
   **A:** Supervisor (router agent), swarm/handoff (agents transfer control), hierarchical subgraphs.
9. **Q:** What streaming modes exist?
   **A:** `values` (full state), `updates` (deltas), `messages` (LLM tokens), `custom` (user events).
10. **Q:** How do you prevent infinite loops?
    **A:** `recursion_limit`, step counters in state, and max-retry conditions on conditional edges.
11. **Q:** Describe a self-correcting RAG graph.
    **A:** retrieve → grade docs → (rewrite query → retrieve) or generate → hallucination check → answer.

---

## 7. Memory and the KV cache

### 7.1 LLM inference KV cache
- Stores Key/Value tensors of past tokens so decoding doesn't recompute them (per-token cost O(n) instead of O(n²))
- Size: `2 × layers × kv_heads × head_dim × seq_len × batch × bytes_per_elem`
- Prefill (compute-bound, parallel) vs decode (memory-bandwidth-bound, sequential)
- Optimizations: MQA/GQA, PagedAttention (vLLM), prefix/prompt caching (RadixAttention), KV quantization (FP8/INT8), sliding window, eviction (H2O, attention sinks), continuous batching, disaggregated prefill/decode
- Design rule: put stable content first (system prompt, tools, documents) to maximize prefix-cache hits

### 7.2 Application memory
- Redis: response cache, semantic cache, session state, rate limits, queues, vector search
- Agent memory tiers: working (context window), short-term (thread state), long-term (vector/KV store); summarization and compaction
- Python: `functools.lru_cache`, `cachetools.TTLCache`, `redis.asyncio`, cache key design and invalidation

### 7.3 Flowchart: request path through caches

```mermaid
flowchart TD
    A[User query] --> B{Exact response cache hit?}
    B -- Yes --> Z[Return cached answer]
    B -- No --> C{Semantic cache hit<br/>similarity > threshold?}
    C -- Yes --> Z
    C -- No --> D[Build prompt:<br/>static prefix first]
    D --> E{Prefix KV cache hit<br/>on inference server?}
    E -- Yes --> F[Skip prefill for prefix]
    E -- No --> G[Full prefill]
    F --> H[Decode with KV cache<br/>PagedAttention blocks]
    G --> H
    H --> I[Store answer in caches with TTL]
    I --> Z
```

### 7.4 Flashcards: KV cache and memory

1. **Q:** What is the KV cache?
   **A:** Stored attention Key/Value tensors of previous tokens so each decode step doesn't recompute them; per-token cost becomes linear instead of quadratic.
2. **Q:** How do you estimate KV cache size?
   **A:** `2 × layers × kv_heads × head_dim × seq_len × batch × bytes_per_element`; long contexts on large models reach tens of GB.
3. **Q:** Prefill vs decode?
   **A:** Prefill processes the whole prompt in parallel (compute-bound); decode generates one token per step (memory-bandwidth-bound).
4. **Q:** How do MQA/GQA reduce memory?
   **A:** Multiple query heads share fewer KV heads, shrinking the KV cache several-fold with little quality loss.
5. **Q:** What is PagedAttention?
   **A:** vLLM's technique of storing the KV cache in fixed-size blocks like OS virtual memory pages, eliminating fragmentation and enabling prefix sharing.
6. **Q:** What is prefix/prompt caching and its design implication?
   **A:** Reusing KV cache for an identical prompt prefix to cut cost and time-to-first-token; put static content (system prompt, tools, docs) first and variable content last.
7. **Q:** What is continuous batching?
   **A:** Adding and removing requests from the batch at every decode step instead of waiting for the batch to finish; raises GPU utilization and throughput.
8. **Q:** How do you handle KV memory pressure for long context?
   **A:** KV quantization (FP8/INT8), sliding-window attention, eviction (H2O, attention sinks), CPU offload, disaggregated prefill/decode.
9. **Q:** What is a semantic cache and its risks?
   **A:** Return a stored answer when a new query's embedding is similar enough; risks are wrong or stale hits, mitigated by threshold tuning, TTLs, and scoping keys.
10. **Q:** What are agent memory tiers?
    **A:** Working memory (context window), short-term (thread state/checkpoints), long-term (vector DB or KV store), with summarization/compaction between them.
11. **Q:** How is Redis used in LLM applications?
    **A:** Response and semantic cache, session state, rate limiting, task queues, and vector search (Redis Stack).
12. **Q:** What are `functools.lru_cache` pitfalls?
    **A:** Args must be hashable, cache is per-process, it holds strong references (memory growth), and it doesn't work correctly on coroutines.

---

## 8. ETL / ELT for AI pipelines

### 8.1 Key concepts
- ETL vs ELT (load raw, transform in warehouse/lakehouse with dbt/Spark)
- Idempotency, incremental loads (watermarks, CDC, content hashing), backfills, retries, dead-letter queues
- Schema evolution and data contracts (JSON Schema, schema registry, Delta/Iceberg)
- Medallion architecture: bronze → silver → gold
- Batch vs streaming (Spark Structured Streaming, Kafka, Flink); at-least-once vs exactly-once
- Tools: Polars, DuckDB, PyArrow, PySpark; Airflow, Dagster, Prefect; Pydantic, Pandera, Great Expectations; Parquet, Delta, Iceberg
- Python patterns: generator pipelines, chunking, async fan-out for I/O, process pools for CPU
- RAG ETL: parse/OCR → clean → chunk → embed (batched, rate-limited) → upsert with metadata; hash-based incremental re-embedding; lineage and embedding-model versioning

### 8.2 Flowchart: RAG ingestion pipeline (medallion)

```mermaid
flowchart LR
    subgraph Bronze[Bronze: raw]
        A[Videos / PDFs / HTML] --> B[Raw storage<br/>immutable]
    end
    subgraph Silver[Silver: cleaned]
        B --> C[Parse / OCR / ASR]
        C --> D[Clean + normalize]
        D --> E{Validate<br/>Pydantic/Pandera}
        E -- Bad --> DLQ[(Dead-letter /<br/>quarantine)]
        E -- Good --> F[Chunk with overlap]
    end
    subgraph Gold[Gold: serving]
        F --> G{Content hash<br/>already embedded?}
        G -- Yes --> SKIP[Skip]
        G -- No --> H[Embed in batches<br/>rate-limited]
        H --> I[(Vector DB upsert<br/>+ metadata, model version)]
    end
    O[Orchestrator:<br/>Dagster / Airflow] -.schedules/retries.-> C
    O -.-> H
```

### 8.3 Example: generator-based, idempotent pipeline

```python
from collections.abc import Iterator
import hashlib

def extract(paths) -> Iterator[Doc]:
    for p in paths:
        yield load_doc(p)

def transform(docs: Iterator[Doc]) -> Iterator[Chunk]:
    for d in docs:
        for c in chunk(clean(d.text), size=800, overlap=100):
            yield Chunk(text=c, source=d.id,
                        hash=hashlib.sha256(c.encode()).hexdigest())

def load(chunks: Iterator[Chunk], batch: int = 64) -> None:
    buf: list[Chunk] = []
    for c in chunks:
        if not store.exists(c.hash):       # idempotent + incremental
            buf.append(c)
        if len(buf) == batch:
            store.upsert(embed_batch(buf))
            buf.clear()
    if buf:
        store.upsert(embed_batch(buf))

load(transform(extract(paths)))
```

### 8.4 Flashcards: ETL

1. **Q:** ETL vs ELT?
   **A:** ETL transforms before loading; ELT loads raw data first and transforms inside the warehouse/lakehouse (dbt, Spark). ELT is more flexible and the modern default.
2. **Q:** What is idempotency and why does it matter?
   **A:** Re-running a job yields the same result (upserts, content hashes, deterministic partitions), which makes retries and backfills safe.
3. **Q:** Incremental load strategies?
   **A:** Watermark/timestamp columns, change data capture (Debezium), content hashing, partition overwrite.
4. **Q:** What is the medallion architecture?
   **A:** Bronze (raw, immutable), silver (cleaned, conformed, validated), gold (business- or serving-ready).
5. **Q:** Batch vs streaming trade-offs?
   **A:** Streaming gives low latency at higher cost and complexity; batch is simpler and cheaper. Semantics: at-least-once vs exactly-once.
6. **Q:** How do you handle schema evolution?
   **A:** Data contracts, schema registry, versioned schemas, and table formats that support evolution (Delta, Iceberg).
7. **Q:** How do you handle bad records?
   **A:** Validate (Pydantic/Pandera/Great Expectations), quarantine to a dead-letter table, alert, and never silently drop.
8. **Q:** How do you process data larger than memory in Python?
   **A:** Generators and chunked reads, Polars lazy/streaming, DuckDB out-of-core queries, or PySpark.
9. **Q:** pandas vs Polars vs Spark?
   **A:** pandas: single-node, eager. Polars: single-node, multi-core, lazy, Arrow-based. Spark: distributed cluster.
10. **Q:** Describe a RAG ingestion pipeline.
    **A:** Parse/OCR → clean → chunk → embed in rate-limited batches → upsert with metadata; re-embed only changed chunks via hashing; version embedding models.
11. **Q:** Airflow vs Dagster vs Prefect?
    **A:** Airflow: task-centric DAG scheduler. Dagster: asset-centric with lineage, strong for ML/data. Prefect: Pythonic, dynamic flows.
12. **Q:** How do you make backfills safe?
    **A:** Partitioned, idempotent jobs parameterized by date range, with no side effects outside the target partition.

---

## 9. Flashcards: Pythonic and core Python

1. **Q:** Why is `def f(items=[])` a bug?
   **A:** Defaults are evaluated once at definition time, so the same list is shared across calls. Use `items=None` and create inside.
2. **Q:** EAFP vs LBYL?
   **A:** EAFP (try/except) is Pythonic and race-free; LBYL (check first) is fine when failure is common and checking is cheap.
3. **Q:** `is` vs `==`?
   **A:** `is` checks identity (use for `None`, sentinels); `==` checks value equality via `__eq__`.
4. **Q:** List comprehension vs generator expression?
   **A:** A list comprehension builds the full list in memory; a generator expression is lazy and single-use, which is better for large or streaming data.
5. **Q:** How does `for ... else` work?
   **A:** The `else` block runs only if the loop finished without `break`.
6. **Q:** What does the walrus operator do?
   **A:** `:=` assigns within an expression, e.g. `while (line := f.readline()):`.
7. **Q:** What is the LEGB rule?
   **A:** Name lookup order: Local → Enclosing → Global → Built-in.
8. **Q:** Why use `functools.wraps` in decorators?
   **A:** Preserves the wrapped function's `__name__`, `__doc__`, and signature metadata for debugging and introspection.
9. **Q:** `@classmethod` vs `@staticmethod`?
   **A:** Classmethod receives the class (`cls`), which suits alternate constructors; staticmethod receives nothing and is a namespaced function.
10. **Q:** What does `__slots__` do?
    **A:** Replaces per-instance `__dict__` with fixed slots: less memory, faster attribute access, no dynamic attributes.
11. **Q:** Shallow vs deep copy?
    **A:** Shallow copies the outer container but shares nested objects; deep copy recursively copies everything.
12. **Q:** Why must `__hash__` be consistent with `__eq__`?
    **A:** Equal objects must have equal hashes, or dicts/sets break; mutable objects should generally be unhashable.
13. **Q:** What is the GIL?
    **A:** A CPython lock allowing one thread to execute bytecode at a time; released during blocking I/O and in many C extensions. Optional in free-threaded 3.13+.
14. **Q:** Threads vs processes vs asyncio?
    **A:** Threads: blocking I/O. asyncio: massive concurrent I/O with async libraries. Processes: CPU-bound Python work.
15. **Q:** What happens if you call blocking code in an async function?
    **A:** It blocks the event loop, stalling all tasks. Use async libraries or `await asyncio.to_thread(fn)`.
16. **Q:** `asyncio.gather` vs `TaskGroup`?
    **A:** `TaskGroup` (3.11+) gives structured concurrency: on failure it cancels siblings and raises an `ExceptionGroup`. `gather` doesn't cancel by default.
17. **Q:** How do you rate-limit concurrent async calls?
    **A:** `asyncio.Semaphore(n)` around each call, plus retries with exponential backoff.
18. **Q:** What is a descriptor?
    **A:** An object with `__get__`/`__set__`/`__delete__` controlling attribute access; it powers `property`, methods, and ORM fields.
19. **Q:** What is a `Protocol`?
    **A:** Structural typing: any class with matching methods satisfies it, with no inheritance needed. Ideal for pluggable providers.
20. **Q:** dataclass vs Pydantic?
    **A:** dataclass: lightweight containers, no validation. Pydantic: runtime validation/parsing, JSON schema, best at system boundaries (APIs, LLM outputs).
21. **Q:** Why are generators useful in data pipelines?
    **A:** Lazy evaluation keeps memory constant and composes stages like Unix pipes.
22. **Q:** How do you profile a slow Python service?
    **A:** `py-spy` (sampling, production-safe), `cProfile` for functions, `scalene` for CPU+memory, `tracemalloc` for leaks.
23. **Q:** Why is `pickle` a security risk for model files?
    **A:** Unpickling can execute arbitrary code; use `safetensors` for weights and never unpickle untrusted data.
24. **Q:** What does `if __name__ == "__main__":` do?
    **A:** Runs code only when the file is executed directly, not when imported.
25. **Q:** What is structural pattern matching good for?
    **A:** Destructuring nested data (dicts, sequences, classes) with guards, e.g. routing events or parsing tool calls.

---

## 10. System design prompts

```mermaid
flowchart LR
    U[Client] --> GW[API Gateway<br/>auth, rate limit]
    GW --> API[FastAPI<br/>Depends: DB, LLM, cache]
    API --> GQL[GraphQL layer<br/>lessons/metadata]
    API --> AG[LangGraph agent<br/>checkpointer + Store]
    AG --> SC{Semantic cache}
    SC -- miss --> VDB[(Vector DB)]
    AG --> INF[Inference server<br/>vLLM: PagedAttention,<br/>prefix cache, batching]
    ETL[ETL: Dagster<br/>bronze→silver→gold] --> VDB
    API -.traces/metrics.-> OBS[OpenTelemetry<br/>tokens, cost, latency]
```

1. Design a RAG service over 10K course videos: ingestion ETL, vector DB, FastAPI + `Depends`, LangGraph, caching, evaluation.
2. Cut LLM cost 50% without losing quality: prompt caching, semantic cache, model routing, batching, shorter contexts.
3. Serve a 70B model to 1K concurrent users: vLLM, PagedAttention, GQA, continuous batching, autoscaling, quantization.
4. Expose agent capabilities to a frontend: GraphQL vs REST vs SSE streaming; auth; backpressure.
5. Make an agent reliable in production: checkpoints, idempotent tools, retries, HITL, evals, tracing.

**Answer framework for every design question:**

```mermaid
flowchart LR
    A[Clarify requirements<br/>users, QPS, latency, budget] --> B[High-level components]
    B --> C[Data flow + contracts]
    C --> D[Deep dive: bottleneck]
    D --> E[Trade-offs + alternatives]
    E --> F[Scale, failure modes,<br/>observability, cost]
```
