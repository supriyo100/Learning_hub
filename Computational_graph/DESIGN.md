# DESIGN.md: PyTorch documentation visual system (reference for this course)

## Source and capture

| | |
|---|---|
| Reference URL | https://docs.pytorch.org/docs/2.15/index.html (PyTorch 2.15.0 stable docs, PyData Sphinx theme) |
| Captured | 2026-12-17 with Firecrawl `scrape` (formats: branding, markdown, screenshot; `onlyMainContent: false`) |
| Screenshot | `assets/reference/pytorch-docs-2.15-desktop.png`, desktop viewport, 1920 px wide, above the fold only (no full-page capture) |
| Inspected | Branding tokens, page text, and the screenshot pixels. No stylesheet was fetched, no mobile or dark-theme capture, and no hover or animation states. |

## What the reference looks like (observed in the screenshot)

- A white, sticky top bar about 64 px tall with a soft shadow. Wordmark at the left; a version selector rendered as a red-bordered pill (`v2.15…`); menu links in slate; search and icon buttons at the right.
- A three-column body: a left navigation column (hidden on the index page), the main content, and a right "On this page" column separated by a thin vertical rule.
- A large H1 (light weight, about 40 px) and body text at 16 px with generous line height.
- Links in the primary red, **underlined**. Nested lists of links are indented about 24 px.
- Plain and flat: no cards, gradients or decorative imagery. Colour is used almost only for links and the version pill.

## Tokens

| Role | Value | Status |
|---|---|---|
| Primary / links / accent | `#DE3412` | Extracted (branding.colors.primary, link colour in screenshot) |
| Secondary / heading ink | `#222832` | Extracted (branding.colors.secondary) |
| Muted link / nav text | `#48566B` | Extracted (branding.colors.link) |
| Text primary | `#000000` | Extracted. **This course uses `#222832` for body text** (proposed choice: softer, still above AA contrast) |
| Background | `#FFFFFF` | Extracted |
| Border | `#D1D5DA` | Extracted (buttonSecondary.borderColor) |
| Font stack | `-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif` | Extracted (system-ui) |
| H1 / H2 / body | 40 px / 32 px / 16 px | Extracted |
| Base spacing unit | 4 px | Extracted |
| Radius | 4 px (buttons 5 px) | Extracted |
| Shadow sm | `0 2px 4px rgba(0,0,0,.2)` | Extracted (used on the top bar) |
| Tints `#FFF5F2`, `#EEF2F7` | | Proposed: tints of the extracted red and slate, for backward-graph nodes and leaf nodes |
| Code background `#F6F8FA` | | Estimated: not present in the capture |
| Monospace stack | `ui-monospace, SFMono-Regular, Consolas, monospace` | Proposed |

## Components as implemented (`assets/style.css`)

- **Top bar**: sticky, 64 px, shadow-sm, wordmark plus a version pill in the red-outline style of the reference selector.
- **Sidebar** (parts list) and **TOC** (generated from `h2`), muted links, active item in red on the red tint. This follows the reference's left and right columns.
- **Callouts**: a left-border bar. `.note` is muted, `.warn` is red, `.impl` is slate ("theory versus implementation").
- **Code**: light code background, 1 px border, 4 px radius, highlight.js GitHub theme. **Output** panels are white with a 3 px slate left rule, collapsible, and labelled with the script name and PyTorch version.
- **Figures**: hand-written SVGs in `assets/` sharing one visual language: forward edges slate `#222832`, backward edges red `#DE3412`, leaves slate on `#EEF2F7`, saved tensors in dashed `#48566B` boxes. This colour-coding is the one deliberately distinctive element; everything else stays as quiet as the reference.
- **Mermaid**: base theme mapped to the same tokens (`primaryColor #FFF5F2`, `primaryBorderColor #DE3412`, `lineColor #222832`).

## Images and assets

- Reference logos (not used here, to avoid presenting this personal study guide as an official PyTorch page): `https://docs.pytorch.org/docs/2.15/_static/img/logo-dark.svg`, `…/logo-white.svg`. The course uses its own three-node graph glyph instead.
- No other imagery appears in the reference's above-the-fold content.

## Implementation guidance

- Keep colour for meaning: red means link, backward or warning; slate means forward, structure or leaf. Do not add new hues.
- Light H1 and H2 weight (400) as in the reference; H3 and H4 semibold.
- Line length is capped at 78 ch for paragraphs (`p, li { max-width: 78ch }`); the content column is 820 px.
- Responsive: the TOC hides below 1200 px; below 820 px the sidebar becomes a wrapped list above the content and the top-bar menu hides.
- Accessibility: visible `:focus-visible` outline in red, a skip link, `prefers-reduced-motion` honoured, and alt text and `<desc>` on every SVG.

## Unresolved

- Dark theme (the reference has a theme toggle and `logo-white.svg`): not captured and not implemented.
- Exact code-block colours, admonition styles, nav hover states and the mobile layout of the reference were not inspected; the values above are approximations where marked.
- Mermaid, KaTeX and highlight.js load from jsDelivr: pages render diagrams, maths and code colouring only when online.
