Exactly. The solution is **not page-level routing**. For cost-efficient RAG, you want **region-level routing + context preservation**.

The key is:

> **Process the page cheaply first, identify which regions require visual understanding, then send only those regions to the vision model — while retaining the surrounding text as context.**

### Recommended architecture

```text
PDF PAGE
   │
   ▼
Render / Native extraction
   │
   ├─────────────── Text blocks ────────────────┐
   │                                            │
   └─────────────── Visual blocks ──────────────┤
                                                │
                                                ▼
                                     Cheap region classifier
                                                │
                        ┌───────────────────────┼───────────────────┐
                        │                       │                   │
                     Logo/photo              Chart             Diagram
                        │                       │                   │
                    Usually skip              VISION              VISION
                        │                       │                   │
                        └───────────────────────┴───────────────────┘
                                                │
                                                ▼
                                     Multimodal page representation
                                                │
                                                ▼
                                           Chunking
                                                │
                                                ▼
                                      Hybrid retrieval
```

## 1. Don't throw away the page context

Suppose a page contains:

```text
──────────────────────────────────────────

Production Planning Architecture

The following architecture describes the
flow from SAP IBP to the optimization engine.

             ┌─────────┐
             │ SAP IBP │
             └────┬────┘
                  ↓
             ┌─────────┐
             │ Planner │
             └────┬────┘
                  ↓
             ┌─────────┐
             │ LROP    │
             └─────────┘

The optimizer generates production schedules...
```

The vision model should **not** receive only the diagram blindly.

Instead create:

```text
Page
│
├── Text region 1
│   "Production Planning Architecture"
│
├── Text region 2
│   "The following architecture describes..."
│
├── Diagram region
│   └── Vision extraction
│
└── Text region 3
    "The optimizer generates..."
```

Then produce:

```text
SECTION: Production Planning Architecture

CONTEXT:
The following architecture describes the flow
from SAP IBP to the optimization engine.

VISUAL:
SAP IBP → Planner → LROP

CONTEXT:
The optimizer generates production schedules.

SOURCE:
document.pdf
page 17
```

Now you've preserved the context **without sending the whole page to the expensive model**.

---

# 2. Use a "visual relevance score"

For every image/region, calculate:

```text
Visual relevance =
    semantic complexity
  + diagram probability
  + chart probability
  + OCR insufficiency
  + relationship density
```

For example:

| Region                    |   Text | Visual structure | Route                     |
| ------------------------- | -----: | ---------------: | ------------------------- |
| Paragraph                 |   High |              Low | OCR/native                |
| Company logo              |    Low |              Low | Skip                      |
| Photograph                |    Low |           Medium | Usually skip              |
| Screenshot of application | Medium |             High | Vision                    |
| Table                     |   High |           Medium | Parser → Vision if needed |
| Chart                     | Medium |             High | Vision                    |
| Architecture diagram      | Medium |        Very high | Vision                    |
| Flowchart                 | Medium |        Very high | Vision                    |

The important variable is **semantic information encoded visually**.

---

# 3. Use the cheap model as a gate

Don't make your expensive VLM decide whether it needs to run.

Have a cheap first-stage classifier:

```text
                PAGE
                  │
                  ▼
        ┌──────────────────┐
        │ Cheap layout      │
        │ / object detector │
        └────────┬─────────┘
                 │
       ┌─────────┴─────────┐
       │                   │
    TEXT/LOW             VISUAL
       │                   │
       ▼                   ▼
    Cheap path       Visual classifier
                           │
                 ┌─────────┴──────────┐
                 │                    │
              irrelevant           relevant
                 │                    │
                 ▼                    ▼
               SKIP                 VISION
```

This is where you save most of your cost.

---

# 4. But don't use one crop only

This is the important part for **context preservation**.

If a diagram is detected:

```text
                 FULL PAGE
                     │
             ┌───────┴───────┐
             │               │
       surrounding text    diagram
             │               │
             └───────┬───────┘
                     ▼
              VISION INPUT
```

Give Vision:

### Primary crop

```text
diagram bbox
```

### Optional context margin

```text
diagram bbox + 10–20% surrounding area
```

### Extracted text separately

```text
heading
caption
paragraph immediately before
paragraph immediately after
```

So the VLM gets:

```text
[IMAGE]
diagram crop

[TEXT CONTEXT]
Section: Production Planning
Before: "The following architecture..."
After: "The optimizer generates..."
```

This is much better than simply sending the entire page.

---

# 5. Three levels of Vision processing

I would actually implement **three modes**.

### Level 0 — no Vision

```text
paragraph
simple scanned text
simple table
logo
decorative image
```

Cost:

```text
$
```

---

### Level 1 — Vision crop

```text
chart
diagram
flowchart
complex table
application screenshot
```

Send:

```text
cropped region + nearby text
```

Cost:

```text
$$
```

---

### Level 2 — Full-page Vision

Only when:

```text
multiple interacting visual regions
+
layout itself conveys meaning
+
cropping would destroy relationships
```

For example:

```text
             PAGE
 ┌────────────────────────────┐
 │       Architecture         │
 │                            │
 │ ┌───┐       ┌────┐         │
 │ │ A │──────►│ B  │         │
 │ └───┘       └────┘         │
 │    │          │             │
 │    ▼          ▼             │
 │ ┌─────┐    ┌─────┐          │
 │ │ C   │───►│ D   │          │
 │ └─────┘    └─────┘          │
 │                            │
 │ explanation...             │
 └────────────────────────────┘
```

Cropping individual boxes would lose the graph.

So:

```text
diagram detected
        ↓
relationship density HIGH
        ↓
full-page / large-region Vision
```

---

# 6. Relationship density is a very useful trigger

This is probably the metric you're looking for.

A logo:

```text
objects = 1
relationships = 0
```

No Vision.

A chart:

```text
objects = bars + axis + labels
relationships = high
```

Vision.

A flowchart:

```text
nodes = 15
arrows = 18
relationships = 18
```

Definitely Vision.

You can define:

```text
relationship_density =
    connectors / visual_objects
```

For example:

```text
< 0.1     → probably decorative
0.1–0.3   → inspect
> 0.3     → visual semantics likely important
```

Again, calibrate these values on your corpus.

---

# 7. The most important thing: create a page representation

Don't make RAG choose between:

```text
TEXT
```

and

```text
IMAGE
```

Make one unified representation:

```json
{
  "page": 17,

  "text": [
    {
      "text": "Production Planning Architecture",
      "bbox": [100, 100, 800, 160],
      "type": "heading"
    },
    {
      "text": "The architecture describes...",
      "bbox": [100, 180, 900, 300],
      "type": "paragraph"
    }
  ],

  "visual": [
    {
      "type": "diagram",
      "bbox": [250, 350, 1800, 1300],
      "vision_summary": "SAP IBP → Planner → LROP",
      "relations": [
        ["SAP IBP", "feeds", "Planner"],
        ["Planner", "feeds", "LROP"]
      ]
    }
  ]
}
```

Then your chunker can combine them.

---

# 8. Chunk by semantic region, not page

Instead of:

```text
PAGE 17 = one chunk
```

use:

```text
Document
 └── Section
      ├── paragraph chunk
      ├── diagram chunk
      ├── diagram + surrounding explanation
      └── following paragraph
```

For example:

```text
Chunk 17A

Title:
Production Planning Architecture

Text:
The architecture describes the flow...


Visual:
SAP IBP → Planner → LROP


Explanation:
The optimizer generates production schedules...
```

This chunk is what goes into your embedding/index.

---

# 9. Retrieval then becomes much better

User asks:

> "How does SAP IBP feed the LROP optimizer?"

Retriever can find:

```text
Chunk 17A
```

because it contains:

```text
SAP IBP
Planner
LROP
feeds
architecture
```

The answer generator gets:

```text
text + diagram representation + original image crop
```

rather than just:

```text
OCR text
```

---

# 10. Your cost optimization strategy

I would use this priority:

```text
                 CHEAPEST
                    │
                    ▼
             Native extraction
                    │
                    ▼
               Layout model
                    │
                    ▼
               Cheap OCR
                    │
                    ▼
            Small visual model
                    │
                    ▼
              Granite Vision
                    │
                    ▼
              Large VLM
                 EXPENSIVE
```

And **most pages should terminate near the top**.

For a typical enterprise document collection, you want something like:

```text
100 pages
│
├── 60 pages → native/OCR only
├── 25 pages → OCR + small visual processing
├── 12 pages → Vision crop
└── 3 pages  → full-page Vision
```

Those percentages are just an architectural target, **not a universal benchmark**.

---

## The rule I would put into your system

```text
                 Does visual structure
                 contain information?
                         │
                    ┌────┴────┐
                   NO         YES
                   │           │
                   ▼           ▼
              Cheap path   Isolated region?
                               │
                          ┌────┴────┐
                         YES        NO
                          │          │
                          ▼          ▼
                    Vision crop   Full-page
                    + context      Vision
```

And the **context is not the entire image**.

It's:

> **visual region + nearby extracted text + section heading + caption + document metadata**

That gives you the best balance between **cost, latency, and contextual accuracy**.

For your use case, I'd make the next layer a concrete **"Vision Gate" design** with the exact models/features, thresholds, and pseudocode for `should_use_vision(page/region)`—including how to detect **logo vs chart vs architecture diagram** cheaply.
Exactly — **you should not decide based on the whole PDF**. Decide **per page and ideally per region/bounding box**.

And **pixel/window size alone is not a good trigger**. Use a cheap **layout/content detector** first.

### The production flow

```text
PDF
 │
 ├── Page 1 ──► text only ───────────────► cheap parser/OCR
 │
 ├── Page 2 ──► text + logo ─────────────► cheap parser
 │
 ├── Page 3 ──► text + architecture ─────► Vision on diagram region
 │
 ├── Page 4 ──► scanned text ────────────► OCR
 │
 └── Page 5 ──► chart + text ────────────► Vision on chart region
```

The key is:

> **Detect regions first; route regions independently.**

---

# 1. Don't use pixel size as the primary trigger

Suppose a PDF page is rendered at:

```text
2480 × 3508 px
```

A 500 × 500 region could be:

* a company logo
* a flowchart
* a photograph
* a chart
* a table

So:

```text
500 × 500 pixels ≠ Vision required
```

Pixel size is useful for **quality/resolution checks**, not semantic routing.

Instead, detect:

```text
WHAT is inside the region?
```

---

# 2. First stage: cheap page layout detection

For every page:

```text
PDF page
   ↓
render page
   ↓
layout detector
   ↓
┌───────────────┐
│ text          │
│ title         │
│ table         │
│ picture       │
│ chart         │
│ diagram       │
│ logo          │
│ formula       │
└───────────────┘
```

You can use a lightweight document-layout model rather than a large VLM.

For example, the Docling ecosystem already has layout/table/picture-related processing and picture classification capabilities. ([GitHub](https://github.com/docling-project/docling))

---

# 3. Then classify each detected region

Suppose page 10 gives:

```text
Page 10
┌──────────────────────────────────────────┐
│ LOGO                                     │
│                                          │
│ Production Architecture                 │
│                                          │
│ ┌─────────┐      ┌─────────┐             │
│ │ SAP IBP │ ───► │ Planner │             │
│ └─────────┘      └────┬────┘             │
│                       │                  │
│                       ▼                  │
│                  ┌─────────┐             │
│                  │ LROP    │             │
│                  └─────────┘             │
│                                          │
│ Explanation text...                      │
└──────────────────────────────────────────┘
```

Your detector might return:

```json
{
  "regions": [
    {"type": "logo", "bbox": [...]},
    {"type": "text", "bbox": [...]},
    {"type": "diagram", "bbox": [...]},
    {"type": "text", "bbox": [...]}
  ]
}
```

Now routing becomes easy.

---

# 4. Logo → don't send to expensive Vision

A logo is usually irrelevant to RAG.

```text
logo
 ↓
ignore / store as asset
```

You don't need:

```text
Granite Vision
```

just because an image exists.

This is why:

```text
"page contains image"
```

should **NOT** be your trigger.

Instead:

```text
"page contains semantically relevant visual content"
```

is the trigger.

---

# 5. Diagram → Vision

If detector says:

```text
diagram
```

then:

```text
diagram region
      ↓
Vision
```

Not necessarily the entire page.

For example:

```text
PAGE
│
├── text ────────────► normal text pipeline
│
├── logo ────────────► ignore
│
└── diagram ─────────► Vision
```

This dramatically reduces VLM cost.

---

# 6. But how does the cheap detector know it's a diagram?

This is where you use **visual/layout features**.

You can create a cheap classifier using features such as:

### A. Text density

```text
text pixels / total region pixels
```

A paragraph:

```text
high text density
```

A diagram:

```text
lower text density
+
shapes
+
lines
+
arrows
```

---

### B. Connected components

A diagram typically contains:

```text
┌───────┐     ┌───────┐
│       │────►│       │
└───────┘     └───────┘
```

So image processing can detect:

* rectangles
* lines
* arrows
* connected components
* repeated boxes

That's a very cheap signal.

---

### C. Text boxes + geometry

This is particularly useful.

Suppose OCR/layout extraction gives:

```text
Text A: bbox(100,100,300,150)
Text B: bbox(600,100,800,150)
```

and between them:

```text
──────────────►
```

That's strong evidence of a diagram.

You can detect:

```text
text blocks
+
geometric objects
+
connectors
```

without a large VLM.

---

# 7. The most useful trigger: visual complexity score

I would create:

```text
Visual Complexity Score
```

For each region/page:

```text
V =
    w1 × image_ratio
  + w2 × shape_density
  + w3 × connector_density
  + w4 × text_box_fragmentation
  + w5 × layout_complexity
  + w6 × chart/diagram probability
```

Example:

```text
V < 0.30
    → normal OCR/parser

0.30 ≤ V < 0.60
    → cheap specialized processing

V ≥ 0.60
    → Vision
```

The exact thresholds should be **calibrated using your evaluation set**, not hard-coded from theory.

---

# 8. But there's an even better trigger

Use **two-stage detection**.

### Stage 1 — cheap

```text
Layout detector
```

returns:

```text
TEXT       0.97
TABLE      0.01
DIAGRAM    0.01
LOGO       0.01
```

Then:

```text
TEXT → OCR/parser
```

---

### Another page:

```text
TEXT       0.20
TABLE      0.05
DIAGRAM    0.72
LOGO       0.03
```

Then:

```text
DIAGRAM → Vision
```

---

# 9. What about a page with 90% text and a tiny architecture diagram?

This is exactly why **page-level routing is insufficient**.

Don't do:

```python
if page_has_diagram:
    vision(page)
```

Instead:

```python
if page_has_diagram:
    vision(diagram_bbox)
```

So:

```text
┌────────────────────────────────────────────┐
│ Text Text Text Text Text Text              │
│ Text Text Text Text Text Text              │
│                                            │
│       ┌──────┐       ┌──────┐             │
│       │ API  │ ────► │ DB   │             │
│       └──────┘       └──────┘             │
│                                            │
│ Text Text Text Text Text Text              │
└────────────────────────────────────────────┘
                         ↑
                    Vision only here
```

That is the architecture I recommend.

---

# 10. What about a logo next to a diagram?

The detector can return:

```text
Region 1 → LOGO
Region 2 → DIAGRAM
Region 3 → TEXT
```

Then:

```text
LOGO      → discard/store
TEXT      → parser/OCR
DIAGRAM   → Vision
```

You don't even need to give the logo to Vision.

---

# 11. What about charts?

Use a separate class:

```text
TEXT
TABLE
CHART
DIAGRAM
FLOWCHART
IMAGE
LOGO
FORMULA
```

Routing:

```text
             ┌── TEXT ──────► OCR/parser
             │
             ├── TABLE ─────► table parser
             │
REGION ──────┼── LOGO ───────► ignore
             │
             ├── CHART ──────► Vision
             │
             ├── DIAGRAM ────► Vision
             │
             ├── FLOWCHART ──► Vision
             │
             └── IMAGE ──────► Vision if semantically relevant
```

---

# 12. Resolution/pixel size DOES matter — but later

There is one place where pixel size matters.

Suppose the diagram region is:

```text
300 × 200 px
```

That may be too small for the VLM.

So your pipeline can say:

```python
if width < MIN_WIDTH or height < MIN_HEIGHT:
    render_pdf_at_higher_dpi()
```

For example:

```text
Original PDF
      ↓
detect diagram
      ↓
bbox = 300 × 200
      ↓
crop from PDF
      ↓
render at 200–300 DPI
      ↓
Vision
```

So resolution is an **input-quality trigger**, not a **semantic routing trigger**.

---

# 13. The complete trigger system

I'd build this:

```text
                     PDF PAGE
                        │
                        ▼
                Native extraction
                        │
                        ▼
               Layout detection
                        │
            ┌───────────┴───────────┐
            │                       │
       text regions            visual regions
            │                       │
            ▼                       ▼
      OCR/parser              classify region
                                    │
                 ┌──────────────────┼───────────────┐
                 │                  │               │
                logo              table          chart/diagram
                 │                  │               │
               ignore         table parser         Vision
                                    │
                                    ▼
                             quality validation
                                    │
                             ┌──────┴──────┐
                            GOOD           BAD
                             │              │
                            DONE           Vision
```

---

# 14. Add a confidence/validation loop

This makes it production-grade.

For example:

```text
OCR
 ↓
confidence = 94%
 ↓
reading order = valid
 ↓
no diagram
 ↓
DONE
```

But:

```text
OCR
 ↓
confidence = 94%
 ↓
diagram detected
 ↓
OCR alone insufficient
 ↓
VISION
```

And:

```text
Table parser
 ↓
column structure confidence = 62%
 ↓
VISION
```

And:

```text
Vision
 ↓
confidence/validation = low
 ↓
second extraction / human review
```

---

# 15. My recommended architecture for your RAG

For your **enterprise/Supply Chain Document RAG**, I'd use:

```text
                  ┌──────────────┐
                  │ PDF / PPTX   │
                  └──────┬───────┘
                         │
                  Native extraction
                         │
                         ▼
                ┌─────────────────┐
                │ Layout detector │
                └────────┬────────┘
                         │
             ┌───────────┴────────────┐
             │                        │
         TEXT REGION              IMAGE REGION
             │                        │
       OCR/native              Region classifier
             │                        │
             │        ┌───────────────┼───────────────┐
             │        │               │               │
             │       LOGO           TABLE        DIAGRAM/CHART
             │        │               │               │
             │      ignore       table parser        │
             │                                        ▼
             │                                  Granite Vision
             │                                        │
             └──────────────────┬─────────────────────┘
                                ▼
                    Canonical document graph
                                │
                    ┌───────────┴───────────┐
                    │                       │
                  text                    visual
                    │                       │
                    └───────────┬───────────┘
                                ▼
                         Multimodal chunks
                                │
                         Hybrid retrieval
                                │
                         Reranker
                                │
                         LLM / VLM
```

### The key idea

**Don't ask "Does this page have an image?"**

Ask:

> **"Does this region contain information whose meaning depends on visual structure?"**

If **no** → cheap OCR/parser.

If **yes** → Vision.

And if only **5% of the page is visually complex**, send **that 5%**, not the whole page, to the Vision model.

That is the main mechanism I'd use to control both **cost and latency**.
If you're asking about **IBM Granite Vision**, especially for the **Document RAG pipeline we were discussing**, the key idea is:

> **Granite Vision is not simply “OCR with a better OCR engine.” It is a vision-language model (VLM) that can understand the relationship between text, layout, tables, charts, diagrams, and other visual elements.**

There are several Granite Vision generations, so I’ll focus on **Granite Vision 3.3-2B** first, then explain the newer 4.x architecture.

## 1. Granite Vision 3.3-2B architecture

The high-level architecture is:

```text
                 INPUT
          ┌─────────────────┐
          │ PDF page/image  │
          └────────┬────────┘
                   │
             image processing
                   │
                   ▼
        ┌──────────────────────┐
        │     SigLIP 2        │
        │   Vision Encoder    │
        └──────────┬───────────┘
                   │
          visual feature vectors
                   │
                   ▼
        ┌──────────────────────┐
        │ Vision-Language      │
        │ Connector            │
        │ 2-layer MLP + GELU   │
        └──────────┬───────────┘
                   │
             visual tokens
                   │
                   ▼
        ┌──────────────────────┐
        │   Granite 3.3 2B    │
        │      LLM             │
        │                      │
        │ Transformer layers   │
        └──────────┬───────────┘
                   │
                   ▼
             Text generation
```

IBM describes Granite Vision 3.3-2B as using a **SigLIP2 vision encoder + two-layer MLP connector + Granite language model**, with document-oriented enhancements such as denser visual processing and multi-layer visual features. ([Hugging Face][1])

---

# 2. What actually happens internally?

Suppose your PDF page looks like this:

```text
┌──────────────────────────────────────┐
│         Biocon Production Plan       │
│                                      │
│  ┌──────────────┐    ┌───────────┐  │
│  │ Production   │───▶│ Shipment  │  │
│  │ 330K units   │    │ 60 days   │  │
│  └──────────────┘    └───────────┘  │
│                                      │
│       ┌─────────────────────┐        │
│       │ Month │ Demand │ Qty │        │
│       │ Jan   │ 120K   │ 2   │        │
│       │ Feb   │ 180K   │ 3   │        │
│       └─────────────────────┘        │
└──────────────────────────────────────┘
```

A normal OCR system mostly asks:

> "What characters are present?"

Granite Vision can ask:

> "What does this entire visual document mean?"

That's a major difference.

---

# 3. Step 1 — Image → visual features

The page is converted into image tensors.

For Granite Vision 3.3, the vision encoder is **SigLIP2**. ([Hugging Face][1])

Conceptually:

```text
Image
  │
  ▼
Resize / tile
  │
  ▼
384 × 384 visual regions
  │
  ▼
SigLIP2
  │
  ├── low-level visual information
  ├── shapes
  ├── edges
  ├── text appearance
  ├── table structure
  ├── diagram structure
  └── semantic visual features
```

It does **not** simply produce:

```text
"Production Plan 330K units..."
```

Instead it produces a high-dimensional representation such as:

```text
V = [
    v1,
    v2,
    v3,
    ...
    vn
]
```

where each `vi` contains information about some visual region/features.

---

# 4. Step 2 — Vision → language space

The vision encoder and LLM don't naturally speak the same representation language.

So you need a connector:

```text
SigLIP features
       │
       ▼
┌──────────────────┐
│ Linear / MLP      │
│                  │
│ GELU             │
│                  │
│ Linear            │
└────────┬─────────┘
         │
         ▼
LLM-compatible visual representations
```

For Granite Vision 3.3 this is a **two-layer MLP with GELU**. ([Hugging Face][1])

Think of it as:

```text
Vision language
      ↓
"visual representation"
      ↓
connector
      ↓
"something Granite LLM understands"
```

---

# 5. Step 3 — Visual tokens enter the LLM

Now you have something conceptually like:

```text
TEXT TOKENS

"What is the production quantity?"

       +

VISUAL TOKENS

[V1] [V2] [V3] ... [VN]

       ↓

┌───────────────────────────────┐
│       Granite Transformer     │
│                               │
│ Self Attention                │
│       ↓                       │
│ MLP                           │
│       ↓                       │
│ Self Attention                │
│       ↓                       │
│ ...                           │
└───────────────┬───────────────┘
                ↓
             Answer
```

This is why it is a **vision-language model**, rather than an OCR model.

The LLM can reason over:

```text
visual information
       +
text prompt
       +
context
```

---

# 6. Why this matters for your Document RAG

This is the important part for your architecture.

Suppose you have 1,000 PDF pages.

You don't want:

```text
PDF
 ↓
Granite Vision
 ↓
every page
```

because that would be expensive and unnecessary.

Instead:

```text
                 PDF
                  │
                  ▼
             Page analysis
                  │
          ┌───────┴────────┐
          │                │
      text-heavy       visual-heavy
          │                │
          ▼                ▼
       cheap OCR       Granite Vision
          │                │
          └───────┬────────┘
                  ▼
             structured
               output
                  │
                  ▼
                RAG
```

This is exactly where Granite Vision becomes useful.

---

# 7. OCR vs Granite Vision

Think of the hierarchy like this:

### Level 1 — Normal PDF text extraction

```text
PDF
 ↓
PyMuPDF / Docling
 ↓
Text
```

Use this when the PDF already contains a good text layer.

**Cost:** extremely low.

---

### Level 2 — OCR

```text
PDF image
 ↓
Tesseract
 ↓
text
```

Use when the page is essentially:

```text
┌──────────────────┐
│ Invoice          │
│                  │
│ Name: ABC        │
│ Amount: ₹500     │
│ Date: 12/01/26   │
└──────────────────┘
```

You don't need a VLM just to recognize:

```text
Name: ABC
Amount: ₹500
```

---

### Level 3 — Granite Vision

Use when **visual structure carries meaning**.

For example:

```text
                Production
                    │
             ┌──────┴──────┐
             ▼             ▼
           Plant A       Plant B
             │             │
             ▼             ▼
           330K           110K
```

OCR may give you:

```text
Production
Plant A
Plant B
330K
110K
```

But you've lost:

```text
Plant A → 330K
Plant B → 110K
```

Granite Vision can interpret the spatial/visual relationship.

---

# 8. Tables are another important case

Consider:

```text
┌─────────┬────────┬─────────┐
│ SKU     │ Demand │ Plant   │
├─────────┼────────┼─────────┤
│ A101    │ 100K   │ Malaysia│
│ B205    │ 250K   │ India   │
└─────────┴────────┴─────────┘
```

OCR:

```text
SKU Demand Plant
A101 100K Malaysia
B205 250K India
```

Maybe enough.

But a complicated PDF table can have:

* merged cells
* nested headers
* row/column spanning
* footnotes
* visual grouping
* multiple sub-tables
* rotated text

That's where a document VLM becomes much more valuable.

Granite Vision is specifically designed for enterprise document understanding including **tables, charts, key-value extraction and structured image-to-text generation**. ([GitHub][2])

---

# 9. Charts

Example:

```text
Revenue
  │
  │             █
  │       █     █
  │   █   █     █
  │___█___█_____█________
      Jan Feb   Mar
```

OCR gives you:

```text
Revenue
Jan
Feb
Mar
```

It doesn't necessarily understand:

```text
Jan → X
Feb → Y
Mar → Z
```

A vision model can reason about the chart's visual structure.

This is actually an area IBM has specifically emphasized in newer Granite Vision releases. Granite Vision 4.1 supports chart-to-CSV, chart-to-summary and chart-to-code workflows. ([GitHub][2])

---

# 10. Granite Vision 4.x is architecturally more interesting

If you're studying the architecture deeply, **Granite Vision 4.0/4.1** is worth learning because it moves beyond the simpler:

```text
SigLIP → MLP → LLM
```

architecture.

The newer architecture is approximately:

```text
                 IMAGE
                   │
                   ▼
              SigLIP2
                   │
                   ▼
        ┌────────────────────┐
        │ Window Q-Former    │
        │ Downsampler        │
        └─────────┬──────────┘
                  │
            visual features
                  │
          ┌───────┴────────┐
          │                │
          ▼                ▼
     LayerDeepstack   SpatialDeepstack
          │                │
          └───────┬────────┘
                  ▼
          Granite 4.x LLM
                  │
                  ▼
               Output
```

The 4.1 architecture uses **SigLIP2**, 384×384 tiled inputs, **windowed Q-Former projectors**, and multiple visual-feature injection points into the language model. ([Hugging Face][3])

---

# 11. What is Q-Former doing?

This is very important.

Suppose the vision encoder produces:

```text
1000 visual tokens
```

Feeding all of them directly into the LLM is expensive.

So:

```text
1000 visual features
       │
       ▼
   Q-Former
       │
       ▼
250 visual features
```

The Q-Former effectively asks:

> "Which visual information should I preserve for the language model?"

Granite Vision 4.1 uses windowed Q-Former projectors that compress each **4×4 patch window into 2×2 tokens**, reducing visual-token count. ([Hugging Face][3])

So you can think:

```text
Vision encoder
      │
      │ huge visual representation
      ▼
┌───────────────┐
│ Q-Former      │ ← compression / information selection
└───────┬───────┘
        │
        │ compact visual representation
        ▼
      LLM
```

---

# 12. What is DeepStack?

This is one of the coolest parts.

Instead of:

```text
Vision
  ↓
one visual embedding
  ↓
LLM input
```

Granite Vision 4.x injects visual information **inside multiple LLM layers**.

Conceptually:

```text
Vision
 │
 ├──────────────► LLM Layer 3
 │
 ├──────────────► LLM Layer 6
 │
 ├──────────────► LLM Layer 9
 │
 ├──────────────► LLM Layer 12
 │
 ├──────────────► LLM Layer 15
 │
 └──────────────► LLM Layer 18
```

The 4.1 model uses **LayerDeepstack** and **SpatialDeepstack**, with eight visual-to-LLM injection points in total. ([Hugging Face][3])

Why?

Because different levels of the vision network contain different information:

```text
Early vision layers
       ↓
local visual information

Middle layers
       ↓
objects / structures

Deep layers
       ↓
semantic information
```

So the LLM receives visual information at multiple levels.

---

# 13. Where I would use Granite Vision in YOUR Document RAG

I'd build the pipeline like this:

```text
                       PDF
                        │
                        ▼
               ┌────────────────┐
               │ PDF inspection │
               └───────┬────────┘
                       │
          ┌────────────┼─────────────┐
          │            │             │
          ▼            ▼             ▼
     Text layer      Images       Layout
          │            │             │
          ▼            ▼             ▼
      extract       detect       analyze
          │            │             │
          └────────────┼─────────────┘
                       ▼
                  ROUTER
                       │
         ┌─────────────┼──────────────┐
         │             │              │
         ▼             ▼              ▼
    Plain text      OCR          Granite Vision
         │             │              │
         │             │              │
         ▼             ▼              ▼
     chunks        text       visual semantics
         │             │              │
         └─────────────┼──────────────┘
                       ▼
                normalization
                       │
                       ▼
                 embeddings
                       │
                       ▼
                  Vector DB
                       │
                       ▼
                    RAG
```

---

# 14. The trigger should NOT simply be "image exists"

This connects directly to your previous question.

Don't do:

```python
if page_has_image:
    granite_vision()
```

Because a PDF page may contain:

```text
text + company logo
```

The logo doesn't justify VLM inference.

Instead calculate a **visual complexity score**.

For example:

```text
Page
 │
 ├── text coverage
 ├── image coverage
 ├── number of images
 ├── image area
 ├── OCR confidence
 ├── table detection
 ├── chart detection
 ├── diagram detection
 ├── vector/shape density
 └── layout complexity
          │
          ▼
      Router score
          │
     ┌────┴────┐
     │         │
    LOW       HIGH
     │         │
     ▼         ▼
   OCR      Granite
```

---

# 15. Example routing

### Page A

```text
95% text
1 small logo
0 tables
0 diagrams
0 charts
```

→ **Normal PDF extraction**

---

### Page B

```text
70% text
1 simple table
```

→ **OCR / table parser**

Potentially no Granite.

---

### Page C

```text
30% text
40% diagram
30% shapes/arrows
```

→ **Granite Vision**

---

### Page D

```text
20% text
60% chart
20% legend
```

→ **Granite Vision**

---

### Page E

```text
50% text
40% complex table
10% footnotes
```

→ **Granite Vision / specialized document parser**

---

# 16. And Granite Vision can produce structured output

This is especially useful for your RAG.

Don't necessarily ask:

```text
"Describe this image."
```

Instead:

```text
Extract the document into:

{
  "title": "...",
  "tables": [...],
  "figures": [...],
  "relationships": [...],
  "key_values": [...],
  "visual_summary": "...",
  "source_regions": [...]
}
```

For example:

```json
{
  "figure": "Production flow",
  "nodes": [
    {"id": "A", "label": "Plant A"},
    {"id": "B", "label": "Plant B"}
  ],
  "relationships": [
    {"from": "A", "to": "B"}
  ]
}
```

Now your RAG system can retrieve **meaning**, not merely OCR text.

---

# 17. There is also a Granite Vision embedding model

This is important not to confuse.

IBM also provides:

**`granite-vision-3.3-2b-embedding`**

which is intended for **visual embeddings / multimodal retrieval**, rather than the normal image-to-text generation use case. ([Hugging Face][4])

So conceptually:

```text
                 Document
                    │
             ┌──────┴──────┐
             │             │
            text         image
             │             │
             ▼             ▼
        text embedding  vision embedding
             │             │
             └──────┬──────┘
                    ▼
              Multimodal RAG
```

That's potentially very interesting for your architecture.

---

## 18. Which Granite Vision should you learn?

I'd separate them:

| Model                        | Architecture                                            | Main use                                            |
| ---------------------------- | ------------------------------------------------------- | --------------------------------------------------- |
| Granite Vision 3.2 2B        | SigLIP + MLP + Granite                                  | Document VLM                                        |
| **Granite Vision 3.3 2B**    | **SigLIP2 + MLP + Granite**                             | Document understanding / MM-RAG                     |
| Granite Vision 3.3 embedding | Vision embedding model                                  | Visual retrieval                                    |
| Granite Vision 4.0 3B        | SigLIP2 + Q-Former + DeepStack + Granite 4              | Advanced document understanding                     |
| **Granite Vision 4.1 4B**    | **SigLIP2 + Window Q-Former + DeepStack + Granite 4.1** | Charts, tables, KVP, enterprise document extraction |

The current Granite repository identifies **Granite-Vision-4.1-4B** as the latest release and specifically targets chart, table and semantic key-value extraction. ([GitHub][2])

For your **cost-sensitive Document RAG**, though, I would **not replace OCR with Granite everywhere**.

I'd use:

```text
                 PDF
                  │
          ┌───────▼────────┐
          │ Cheap analyzer │
          └───────┬────────┘
                  │
       ┌──────────┼───────────┐
       ▼          ▼           ▼
    TEXT ONLY   SIMPLE      COMPLEX
                TABLE       VISUAL
       │          │           │
       ▼          ▼           ▼
   PDF parser   OCR/parser   Granite
       │          │           │
       └──────────┴───────────┘
                  │
                  ▼
           unified document
               objects
                  │
                  ▼
              chunking
                  │
                  ▼
           hybrid / multimodal
                  RAG
```

**That router is the real architectural component I would spend time designing.** Granite Vision is the expensive/high-value specialist, not the default parser.

For local deployment, Granite Vision 3.3-2B is also available in GGUF, including Q4_K_M, and IBM documents running it through llama.cpp/Ollama. ([Hugging Face][5])

[1]: https://huggingface.co/ibm-granite/granite-vision-3.3-2b?hardware=radeon-740m-48gb&utm_source=chatgpt.com "ibm-granite/granite-vision-3.3-2b · Hugging Face"
[2]: https://github.com/ibm-granite/granite-vision-models?utm_source=chatgpt.com "GitHub - ibm-granite/granite-vision-models · GitHub"
[3]: https://huggingface.co/ibm-granite/granite-vision-4.1-4b?utm_source=chatgpt.com "ibm-granite/granite-vision-4.1-4b · Hugging Face"
[4]: https://huggingface.co/ibm-granite/granite-vision-3.3-2b-embedding/tree/main?utm_source=chatgpt.com "ibm-granite/granite-vision-3.3-2b-embedding at main"
[5]: https://huggingface.co/ibm-granite/granite-vision-3.3-2b-GGUF/tree/main?utm_source=chatgpt.com "ibm-granite/granite-vision-3.3-2b-GGUF at main"
