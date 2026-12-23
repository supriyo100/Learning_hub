# Python Dictionary (`dict`) — Complete Deep Dive with Hand-Drawn-Style Diagrams

Python dictionaries are among the most important data structures in Python. If you understand how dictionaries work internally, you will understand an important part of:

- Python memory management.
- Hash tables.
- Caching systems.
- Database indexing.
- LLM token lookup.
- Frequency counting.
- Data engineering.
- Backend API development.
- System design and interview problems.

Let's understand dictionaries from **first principles → internal implementation → practical patterns → interview questions**.

---

# 1. What is a Python Dictionary?

A dictionary is a built-in Python data structure that stores information as **key-value pairs**.

Think of a dictionary as a physical filing cabinet.

You have:

- A label (key).
- Information stored under that label (value).

### Visual representation

```text
             PYTHON DICTIONARY
       ┌───────────────────────────┐
       │                           │
       │   KEY          VALUE      │
       │                           │
       │  "name"  ───► "Supriyo"   │
       │  "age"   ───► 38          │
       │  "city"  ───► "Hyderabad" │
       │  "skill"  ──► "AI/ML"     │
       │                           │
       └───────────────────────────┘
```

### Creating a dictionary

```python
employee = {
    "name": "Supriyo",
    "age": 38,
    "city": "Hyderabad",
    "role": "Senior Data Scientist"
}
```

Accessing values:

```python
print(employee["name"])
# Supriyo

print(employee["role"])
# Senior Data Scientist
```

The important concept:

**A dictionary maps a unique key to a value.**

Keys must be hashable. Values can be almost any Python object.

---

# 2. How is a Dictionary Different from a List?

Let's compare them.

### List

A list uses integer-based indexing.

```python
employees = ["Amit", "Rahul", "Supriyo"]
```

Visual representation:

```text
        LIST
    ┌─────┬─────────┐
    │  0  │  Amit   │
    ├─────┼─────────┤
    │  1  │  Rahul  │
    ├─────┼─────────┤
    │  2  │ Supriyo │
    └─────┴─────────┘

Access:
employees[2]
       │
       └────► Supriyo
```

### Dictionary

A dictionary uses keys instead of positional indexes.

```python
employees = {
    "E101": "Amit",
    "E102": "Rahul",
    "E103": "Supriyo"
}
```

Visual representation:

```text
        DICTIONARY
    ┌─────────┬─────────┐
    │   KEY   │  VALUE  │
    ├─────────┼─────────┤
    │  E101   │  Amit   │
    ├─────────┼─────────┤
    │  E102   │  Rahul  │
    ├─────────┼─────────┤
    │  E103   │ Supriyo │
    └─────────┴─────────┘

Access:
employees["E103"]
         │
         └────► Supriyo
```

| Feature            | List     | Dictionary                 |
| ------------------ | -------- | -------------------------- |
| Storage            | Elements | Key-value pairs            |
| Access             | Index    | Key                        |
| Lookup             | O(n)     | Average O(1)               |
| Mutable            | Yes      | Yes                        |
| Duplicate elements | Allowed  | Duplicate keys not allowed |
| Ordered            | Yes      | Yes (insertion order)      |

---

# 3. Most Important Concept: How Does a Dictionary Work Internally?

This is where things get interesting.

Python dictionaries are implemented using a **Hash Table**.

A hash table is a data structure that allows us to retrieve information efficiently using a key.

Let's understand this step by step.

## Step 1: Hash Function

Whenever you insert a key into a dictionary, Python calculates a hash value for that key.

Python provides a built-in function:

```python
hash("name")
hash("age")
hash("city")
```

The hash function converts a hashable object into an integer.

Conceptually:

```text
          KEY
           │
           ▼
     ┌───────────┐
     │   HASH    │
     │ FUNCTION  │
     └───────────┘
           │
           ▼
       HASH VALUE
           │
           ▼
      TABLE INDEX
```

For illustration, imagine:

```python
hash("name") = 12345
hash("age")  = 67890
hash("city") = 45678
```

These numbers are illustrative, not actual guaranteed Python hash values.

## Step 2: Finding the Index

Python uses the hash to determine where to store the key-value entry in its internal hash table.

Simplified conceptual model:

```python
index = hash(key) % table_size
```

Suppose the table size is 8.

```text
hash("name") = 12345

index = 12345 % 8
      = 1
```

Therefore, the entry is associated with slot 1.

### Hand-drawn-style representation

```text
           DICTIONARY INSERTION

                  "name"
                     |
                     ▼
              ┌───────────┐
              │   HASH    │
              │ FUNCTION  │
              └───────────┘
                     |
                     ▼
                 12345
                     |
                     ▼
              MODULO TABLE SIZE
                     |
                     ▼
                 INDEX 1

       HASH TABLE
    ┌──────────────────┐
  0 │                  │
    ├──────────────────┤
  1 │ "name":"Supriyo" │ ◄──
    ├──────────────────┤
  2 │                  │
    ├──────────────────┤
  3 │                  │
    ├──────────────────┤
  4 │                  │
    ├──────────────────┤
  5 │                  │
    ├──────────────────┤
  6 │                  │
    ├──────────────────┤
  7 │                  │
    └──────────────────┘
```

This is a simplified illustration. Modern CPython uses a more sophisticated indexing algorithm.

## Step 3: Retrieving a Value

Consider:

```python
employee = {
    "name": "Supriyo",
    "age": 38,
    "city": "Hyderabad"
}

print(employee["name"])
```

What happens internally?

```text
             employee["name"]
                    |
                    ▼
             Calculate hash
                    |
                    ▼
              Find index
                    |
                    ▼
           Locate hash-table slot
                    |
                    ▼
          Verify key equality
                    |
                    ▼
              Return value
                    |
                    ▼
                Supriyo
```

This is why dictionary lookup is generally O(1).

Instead of checking every element, Python calculates where the key should be located.

---

# 4. What Happens When Two Keys Have the Same Hash?

This is an extremely important interview concept.

It is called a **Hash Collision**.

Suppose:

```python
hash("apple") = 100
hash("orange") = 100
```

Two different keys produce the same hash value.

What happens?

Python cannot simply overwrite one key with another.

It must resolve the collision.

### Visual representation

```text
           HASH FUNCTION
             /       \
            /         \
        "apple"     "orange"
            \         /
             \       /
                |
                ▼
             HASH 100
                |
                ▼
          SAME HASH LOCATION

        ┌─────────────────┐
      0 │                 │
        ├─────────────────┤
      1 │ "apple"         │
        │                 │
        │ "orange"        │
        ├─────────────────┤
      2 │                 │
        └─────────────────┘
```

The drawing is conceptual. CPython does not store collided entries as a simple linked list.

### Python's collision resolution

CPython uses **Open Addressing with a probing strategy**.

In simplified terms:

1. Calculate the hash.
2. Determine the initial table position.
3. If the slot is occupied, inspect another candidate slot.
4. Continue until an appropriate slot is found.
5. When looking up a key, follow the same probing process and verify equality.

Important distinction:

- Hash collision: Two keys produce the same hash.
- Equality collision: Two keys compare equal.

Dictionary keys that compare equal and have the same hash represent the same logical key.

Example:

```python
data = {
    1: "Integer",
    1.0: "Float"
}

print(data)
```

Output:

```python
{1: 'Float'}
```

Why?

```python
print(1 == 1.0)
# True

print(hash(1) == hash(1.0))
# True
```

Python considers these keys equivalent.

---

# 5. Which Objects Can Be Dictionary Keys?

This is another frequently asked interview question.

Dictionary keys must be **hashable**.

A hashable object must have a hash value that remains stable during its lifetime and must support equality comparisons consistently.

### Immutable types (generally hashable)

```python
data = {
    "name": "Supriyo",
    100: "Employee ID",
    3.14: "Pi",
    True: "Boolean",
    (10, 20): "Coordinates"
}
```

### Mutable types (generally unhashable)

```python
data = {
    [1, 2, 3]: "List"
}
```

Output:

```text
TypeError: unhashable type: 'list'
```

Other examples:

| Data type  | Can be a key?                     |
| ---------- | --------------------------------- |
| String     | Yes                               |
| Integer    | Yes                               |
| Float      | Yes                               |
| Boolean    | Yes                               |
| Tuple      | Yes, if all elements are hashable |
| Frozen set | Yes                               |
| List       | No                                |
| Dictionary | No                                |
| Set        | No                                |

### Why can't a list be a key?

Imagine:

```python
my_list = [1, 2, 3]
```

Suppose we use it as a dictionary key.

Later:

```python
my_list.append(4)
```

Its contents have changed.

If its hash also changed, Python would no longer know where the original key was stored.

That would break dictionary lookup.

Therefore, mutable lists cannot be dictionary keys.

---

# 6. Important Dictionary Operations

Let's explore the methods you should know.

## A. Creating a dictionary

```python
student = {
    "name": "Rahul",
    "marks": 90
}
```

Alternative:

```python
student = dict(name="Rahul", marks=90)
```

## B. Accessing values

```python
student["name"]
```

But what if the key doesn't exist?

```python
student["age"]
```

Output:

```text
KeyError: 'age'
```

A safer approach:

```python
student.get("age")
```

Output:

```python
None
```

You can also specify a default:

```python
student.get("age", 0)
```

Output:

```python
0
```

**Interview tip:** Know when to use `[]` and `.get()`.

- `[]`: When the key must exist.
- `.get()`: When the key may not exist.

## C. Adding and updating

```python
student["age"] = 25
```

Update:

```python
student["marks"] = 95
```

Visual:

```text
BEFORE

┌────────┬────────┐
│  name  │ Rahul  │
│ marks  │  90    │
└────────┴────────┘

             |
             | student["marks"] = 95
             ▼

AFTER

┌────────┬────────┐
│  name  │ Rahul  │
│ marks  │  95    │
│  age   │  25    │
└────────┴────────┘
```

## D. Deleting elements

```python
del student["age"]
```

Using `pop()`:

```python
marks = student.pop("marks")
```

Using `clear()`:

```python
student.clear()
```

## E. Dictionary iteration

```python
employee = {
    "name": "Supriyo",
    "age": 38,
    "city": "Hyderabad"
}
```

Iterate through keys:

```python
for key in employee:
    print(key)
```

Iterate through values:

```python
for value in employee.values():
    print(value)
```

Iterate through both:

```python
for key, value in employee.items():
    print(key, value)
```

Visual:

```text
           employee.items()
                  |
                  ▼
       ┌─────────────────────┐
       │ ("name", "Supriyo") │
       │ ("age", 38)         │
       │ ("city", "Hyderabad")│
       └─────────────────────┘
                  |
                  ▼
            for k, v
                  |
             ┌────┴────┐
             ▼         ▼
            KEY      VALUE
```

---

# 7. Time Complexity of Dictionary

This is particularly important for senior Python developer and AI/ML engineering interviews.

| Operation           | Average | Worst case |
| ------------------- | ------: | ---------: |
| Insert              |    O(1) |       O(n) |
| Lookup              |    O(1) |       O(n) |
| Delete              |    O(1) |       O(n) |
| Update              |    O(1) |       O(n) |
| Iteration           |    O(n) |       O(n) |
| Membership (`in`) |    O(1) |       O(n) |

Why is the worst case O(n)?

Because multiple keys can collide, potentially requiring many probing operations.

In practice, Python's hash-table implementation is designed to keep operations efficient.

### Example

```python
employee = {
    "name": "Supriyo",
    "age": 38,
    "city": "Hyderabad"
}

print("name" in employee)
```

Output:

```python
True
```

This checks whether the key exists, not whether the value exists.

For value membership:

```python
"Supriyo" in employee.values()
```

This is O(n).

---

# 8. Dictionary Resizing

What happens when a dictionary becomes larger?

Imagine starting with a small hash table.

```text
INITIAL TABLE

┌───────┐
│   0   │
├───────┤
│   1   │
├───────┤
│   2   │
├───────┤
│   3   │
└───────┘
```

You keep inserting elements.

Eventually, the table needs more capacity.

Python allocates a larger internal table and redistributes the entries.

```text
          BEFORE
      ┌─────────────┐
      │     0       │
      │     1       │
      │     2       │
      │     3       │
      └─────────────┘
             |
             |
          RESIZE
             |
             ▼
          AFTER
      ┌─────────────┐
      │     0       │
      │     1       │
      │     2       │
      │     3       │
      │     4       │
      │     5       │
      │     6       │
      │     7       │
      │     8       │
      └─────────────┘
```

Note: This is conceptual, not an exact representation of CPython's allocation strategy.

Resizing requires some additional work.

However, dictionary insertion has **amortized O(1) complexity**.

This means that although occasional insertions may take longer, the average cost across many insertions remains constant.

---

# 9. Advanced Dictionary Patterns

Now let's move from basic Python to real-world engineering.

These patterns are useful in data engineering, machine learning, backend systems and interviews.

## Pattern 1: Frequency Counting

Problem: Count the frequency of elements in a list.

```python
numbers = [1, 2, 3, 2, 1, 1, 4, 2]

frequency = {}

for num in numbers:

    frequency[num] = frequency.get(num, 0) + 1

print(frequency)
```

Output:

```python
{
    1: 3,
    2: 3,
    3: 1,
    4: 1
}
```

Visual:

```text
       INPUT ARRAY
    ┌────────────────────┐
    │ 1  2  3  2  1  1  4  2
    └────────────────────┘
                 |
                 ▼
          FREQUENCY MAP
                 |
                 ▼
        ┌────────┬───────┐
        │  KEY   │ COUNT │
        ├────────┼───────┤
        │   1    │   3   │
        │   2    │   3   │
        │   3    │   1   │
        │   4    │   1   │
        └────────┴───────┘
```

An alternative:

```python
from collections import Counter

frequency = Counter(numbers)
```

Complexity: O(n) average.

Applications:

- NLP token frequency.
- Word counting.
- Log analysis.
- Customer event frequency.
- Feature statistics.

## Pattern 2: Duplicate Detection

Problem: Find duplicate customer IDs.

```python
customer_ids = [
    101, 102, 103, 101, 104, 102, 105
]

seen = {}
duplicates = []

for customer_id in customer_ids:

    if customer_id in seen:
        duplicates.append(customer_id)

    else:
        seen[customer_id] = True

print(duplicates)
```

Output:

```python
[101, 102]
```

Visual:

```text
        CUSTOMER STREAM
               |
               ▼
          CHECK DICT
               |
          ┌────┴────┐
          │         │
       EXISTS?    NEW?
          │         │
          ▼         ▼
       DUPLICATE  INSERT
          │         │
          ▼         ▼
       RECORD     CONTINUE
```

This is particularly important for large-scale duplicate detection.

For 100 million IDs, a Python dictionary or set can become memory-intensive. You would need to estimate memory and consider partitioning, sorting, databases, or distributed processing.

## Pattern 3: Grouping Data

Suppose you have employees belonging to different departments.

```python
employees = [
    ("Amit", "AI"),
    ("Rahul", "Data"),
    ("Supriyo", "AI"),
    ("Priya", "Data"),
    ("Raj", "Engineering")
]
```

Group employees by department.

```python
groups = {}

for name, department in employees:

    if department not in groups:
        groups[department] = []

    groups[department].append(name)

print(groups)
```

Output:

```python
{
    "AI": ["Amit", "Supriyo"],
    "Data": ["Rahul", "Priya"],
    "Engineering": ["Raj"]
}
```

Visual:

```text
           EMPLOYEE DATA
                 |
                 ▼
           GROUP BY DEPT
                 |
       ┌─────────┼──────────┐
       ▼         ▼          ▼
      AI        DATA    ENGINEERING
       |         |          |
       ▼         ▼          ▼
    Amit       Rahul       Raj
    Supriyo    Priya
```

Alternative using `defaultdict`:

```python
from collections import defaultdict

groups = defaultdict(list)

for name, department in employees:
    groups[department].append(name)
```

## Pattern 4: Two Sum

A very popular interview problem.

**Problem:** Find two numbers whose sum equals a target.

```python
numbers = [2, 7, 11, 15]

target = 9
```

Brute force:

```python
for i in range(len(numbers)):

    for j in range(i + 1, len(numbers)):

        if numbers[i] + numbers[j] == target:
            print(i, j)
```

Complexity: O(n²).

Optimized using a dictionary:

```python
def two_sum(nums, target):

    seen = {}

    for i, num in enumerate(nums):

        complement = target - num

        if complement in seen:
            return [seen[complement], i]

        seen[num] = i

    return []
```

Output:

```python
[0, 1]
```

### Visual explanation

```text
          TARGET = 9

          ARRAY
       [2, 7, 11, 15]

              |
              ▼

       ITERATION 1
       Current = 2

       Complement = 9 - 2 = 7

       Dictionary:
       ┌───────┬───────┐
       │ Value │ Index │
       ├───────┼───────┤
       │   2   │   0   │
       └───────┴───────┘

              |
              ▼

       ITERATION 2
       Current = 7

       Complement = 9 - 7 = 2

       Is 2 present in dictionary?
                 |
                 ▼
                YES

       Return [0, 1]
```

Complexity:

- Time: O(n) average.
- Space: O(n).

This is an excellent example of using a hash table to optimize an algorithm.

---

# 10. Advanced Dictionary Features

## A. Dictionary Comprehension

Create dictionaries in one line.

```python
numbers = [1, 2, 3, 4, 5]

squares = {
    num: num ** 2
    for num in numbers
}
```

Output:

```python
{
    1: 1,
    2: 4,
    3: 9,
    4: 16,
    5: 25
}
```

With conditions:

```python
even_squares = {
    num: num ** 2
    for num in numbers
    if num % 2 == 0
}
```

## B. Nested Dictionaries

Useful for structured information.

```python
company = {

    "employee_1": {
        "name": "Amit",
        "department": "AI",
        "salary": 150000
    },

    "employee_2": {
        "name": "Supriyo",
        "department": "Data Science",
        "salary": 200000
    }
}
```

Visual:

```text
                COMPANY
                   |
          ┌────────┴────────┐
          ▼                 ▼
      EMPLOYEE_1        EMPLOYEE_2
          |                 |
     ┌────┼────┐       ┌────┼────┐
     ▼    ▼    ▼       ▼    ▼    ▼
    Name Dept Salary  Name Dept Salary
```

Access:

```python
company["employee_2"]["department"]
```

Output:

```python
"Data Science"
```

## C. Merging Dictionaries

```python
dict1 = {
    "name": "Supriyo",
    "age": 38
}

dict2 = {
    "city": "Hyderabad",
    "role": "AI Engineer"
}
```

Using `|`:

```python
result = dict1 | dict2
```

Using unpacking:

```python
result = {**dict1, **dict2}
```

Both produce:

```python
{
    "name": "Supriyo",
    "age": 38,
    "city": "Hyderabad",
    "role": "AI Engineer"
}
```

If the same key exists in both dictionaries, the right-hand dictionary's value takes precedence.

---

# 11. Dictionary vs Set vs List vs Tuple

Understand the differences clearly.

| Feature    | List | Tuple | Set                 | Dictionary |
| ---------- | ---- | ----- | ------------------- | ---------- |
| Ordered    | Yes  | Yes   | No guaranteed order | Yes        |
| Mutable    | Yes  | No    | Yes                 | Yes        |
| Duplicates | Yes  | Yes   | No                  | Keys: No   |
| Indexed    | Yes  | Yes   | No                  | By key     |
| Hash table | No   | No    | Yes                 | Yes        |
| Lookup     | O(n) | O(n)  | O(1) avg            | O(1) avg   |

An important observation:

**Python sets and dictionaries both use hash-table-based implementations.**

A set stores unique elements.

A dictionary stores key-value mappings.

```text
              HASH TABLE

           ┌───────────────┐
           │               │
           │     SET       │
           │               │
           │  Key only     │
           │               │
           └───────────────┘


           ┌───────────────┐
           │               │
           │  DICTIONARY   │
           │               │
           │  Key + Value  │
           │               │
           └───────────────┘
```

---

# 12. How Python Dictionaries Are Implemented in CPython

Now let's go one level deeper.

CPython does not implement dictionaries as a simple array of key-value pairs.

Modern CPython uses a compact hash-table design.

Two important internal structures are:

1. `PyDictKeysObject`
2. `PyDictObject`

Conceptually:

```text
              PYTHON DICT OBJECT
                      |
             ┌────────┴────────┐
             ▼                 ▼
        DICT KEYS           DICT VALUES
             |                 |
             ▼                 ▼
       HASH INDICES       KEY-VALUE DATA
             |
             ▼
       ENTRY INFORMATION
             |
       ┌─────┼─────┐
       ▼     ▼     ▼
      KEY   HASH  VALUE
```

A simplified conceptual representation:

```text
       DICTIONARY INTERNAL STRUCTURE

       INDEX ARRAY
    ┌────┬────┬────┬────┬────┐
    │ -1 │  0 │ -1 │  2 │  1 │
    └────┴────┴────┴────┴────┘
              |
              ▼
        ENTRY ARRAY
    ┌──────────────────────┐
    │ Key   Hash   Value   │
    ├──────────────────────┤
    │ name  ...    Supriyo │
    │ age   ...    38      │
    │ city  ...    Hyd     │
    └──────────────────────┘
```

This is an illustrative representation, not an exact memory layout.

### Why is this design important?

It provides:

- Efficient lookup.
- Compact storage.
- Better memory efficiency.
- Preservation of insertion order.
- Efficient iteration.

### Combined and split dictionaries

CPython supports two important dictionary layouts:

**Combined table:**

- Keys and values are stored together in the entry structure.
- Common for ordinary dictionaries.

**Split table:**

- Keys are shared separately from values.
- Useful in certain object attribute dictionaries, where many instances have the same attribute names.

This is one of the optimizations that makes Python dictionaries efficient.

---

# 13. Real-World Applications in AI/ML and LLM Systems

Let's connect dictionary concepts with production engineering.

### A. Tokenizer vocabulary

A tokenizer needs to map tokens to token IDs.

```python
vocab = {
    "hello": 101,
    "world": 102,
    "python": 103
}
```

Visual:

```text
          TOKENIZER

          "hello"
              |
              ▼
          VOCAB DICT
              |
              ▼
          TOKEN ID
              |
              ▼
             101
```

Token lookup can be O(1) on average.

### B. LLM semantic cache metadata

Imagine a semantic cache backed by Redis.

You might maintain metadata:

```python
cache_metadata = {

    "query_001": {
        "model": "qwen",
        "embedding_key": "emb_001",
        "response_key": "resp_001",
        "ttl": 3600
    }
}
```

The dictionary provides efficient in-process metadata lookup.

Note that actual semantic similarity search requires vector operations; a Python dictionary alone cannot perform semantic matching.

### C. API response transformation

```python
response = {
    "status": "success",
    "data": {
        "customer_id": 101,
        "name": "Supriyo"
    }
}
```

FastAPI commonly uses dictionary-like structures to represent JSON responses.

### D. Configuration management

```python
config = {
    "model": "qwen",
    "temperature": 0.2,
    "max_tokens": 2048,
    "timeout": 30
}
```

### E. Graph representation

Dictionaries are frequently used to represent adjacency lists.

```python
graph = {

    "A": ["B", "C"],
    "B": ["A", "D"],
    "C": ["A", "D"],
    "D": ["B", "C"]
}
```

Visual:

```text
           A
          / \
         B   C
          \ /
           D
```

Here:

```python
graph["A"]
```

Returns:

```python
["B", "C"]
```

This is useful in graph algorithms, recommendation systems and knowledge graphs.

---

# 14. Important Interview Questions

These are worth preparing for senior Python developer and AI/ML engineer interviews.

| Question                                             | What the interviewer is testing          |
| ---------------------------------------------------- | ---------------------------------------- |
| Why are dictionary lookups O(1)?                     | Hash tables                              |
| What is a hash collision?                            | Collision resolution                     |
| How does Python resolve collisions?                  | Open addressing                          |
| Why can't lists be dictionary keys?                  | Hashability and mutability               |
| What happens during dictionary resizing?             | Memory and amortized complexity          |
| Are dictionaries ordered?                            | Insertion-order preservation             |
| What happens if two keys have the same hash?         | Equality and collision handling          |
| What is the difference between `get()` and `[]`? | Error handling                           |
| What is dictionary comprehension?                    | Python language features                 |
| What is `defaultdict`?                             | Automatic default values                 |
| What is `Counter`?                                 | Frequency counting                       |
| How do you merge two dictionaries?                   | Dictionary operators                     |
| How do you find duplicates efficiently?              | Hash-based algorithms                    |
| How would you handle 100 million keys?               | Memory estimation and distributed design |

## Five tricky interview examples

**Question 1:**

```python
d = {
    1: "A",
    True: "B",
    1.0: "C"
}

print(d)
```

Answer:

```python
{1: 'C'}
```

Because:

```python
1 == True == 1.0
```

And their hashes are equal.

**Question 2:**

```python
d = {"a": 10}

print(d.get("b", 20))
print(d)
```

Answer:

```text
20
{'a': 10}
```

`get()` does not insert a missing key.

**Question 3:**

```python
d = {"a": 10}

d.setdefault("b", 20)

print(d)
```

Answer:

```python
{'a': 10, 'b': 20}
```

`setdefault()` inserts the key if it does not exist.

**Question 4:**

```python
d = {
    "a": 1,
    "b": 2,
    "c": 3
}

d["a"] = 100

print(list(d.keys()))
```

Answer:

```python
['a', 'b', 'c']
```

Updating a value does not change the key's insertion position.

**Question 5:**

```python
d = {
    "a": 1,
    "b": 2,
    "c": 3
}

del d["b"]

d["b"] = 20

print(list(d.keys()))
```

Answer:

```python
['a', 'c', 'b']
```

Deleting and reinserting a key places it at the end.

---

# 15. Hands-on Practice: Master Dictionary Patterns

Try implementing these without looking at the solutions.

| Level        | Problem                       | Concept                             |
| ------------ | ----------------------------- | ----------------------------------- |
| Beginner     | Count character frequency     | Frequency map                       |
| Beginner     | Find duplicate numbers        | Membership                          |
| Beginner     | Merge two dictionaries        | Dictionary operators                |
| Intermediate | Two Sum                       | Complement lookup                   |
| Intermediate | Group anagrams                | Hashable tuple keys                 |
| Intermediate | First non-repeating character | Frequency map                       |
| Intermediate | Find common elements          | Dictionary/set                      |
| Advanced     | LRU Cache                     | OrderedDict / hash map              |
| Advanced     | Implement a basic cache       | Hash map                            |
| Advanced     | Top K frequent elements       | Counter + heap                      |
| Senior       | Deduplicate 100M customer IDs | Memory and distributed systems      |
| Senior       | Design an in-memory cache     | Hash table + eviction + concurrency |

### My recommended learning sequence

```text
              PYTHON DICTIONARY
                     |
                     ▼
             BASIC OPERATIONS
                     |
                     ▼
                HASHING
                     |
                     ▼
              HASH COLLISION
                     |
                     ▼
             HASH TABLE INTERNALS
                     |
                     ▼
              TIME COMPLEXITY
                     |
                     ▼
             DICTIONARY PATTERNS
                     |
            ┌────────┼────────┐
            ▼        ▼        ▼
        COUNTING   GROUPING  LOOKUP
            |        |        |
            └────────┼────────┘
                     |
                     ▼
              INTERVIEW PROBLEMS
                     |
                     ▼
              SYSTEM DESIGN
                     |
            ┌────────┼────────┐
            ▼        ▼        ▼
           CACHE   DATABASE   LLM
```

**My recommendation:** Don't just memorize dictionary methods. Understand the hash-table mechanism, collision resolution, memory overhead, and amortized complexity. These concepts connect directly to your work with Redis, semantic caching, LLM gateways, RAG pipelines and large-scale data processing.

That is the difference between knowing Python syntax and understanding Python as an engineer.
