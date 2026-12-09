# Frontend Dossier Markdown Sanitization & North Pole Verdict Callouts

*   **Author:** Daniel Strebel
*   **Status:** Proposed
*   **Date:** 2026-12-04

--------------------------------------------------------------------------------

## Overview

SantaNote renders child dossiers and North Pole workshop SOPs from Markdown into live HTML inside the browser (`src/app.js` via `src/render.js`). Today, that rendering pipeline performs no HTML sanitization, leaving the application open to cross-site scripting (XSS), DOM clobbering, and UI spoofing whenever a dossier contains untrusted Markdown or raw HTML. At the same time, elves reviewing dossiers lack a visual callout format for highlighting formal North Pole verdicts (`Nice`, `Naughty`, `On Probation`) inside dossier text.

This design introduces client-side HTML sanitization across the frontend Markdown rendering pipeline while preserving a safe subset of HTML, existing Mermaid diagrams, GFM task lists, and Holiday Pardon banners, and adds styled verdict callouts for `[!NICE]`, `[!NAUGHTY]`, and `[!PROBATION]` blockquotes.

## The Problem

1. **Unsanitized HTML execution in dossier previews:** `compileMarkdown` and `compileInlineMarkdown` in `src/render.js` pass Markdown output directly into `innerHTML` without sanitizing raw HTML, inline event handlers (`onerror`, `onload`), or executable URL schemes (`javascript:`, `vbscript:`).
2. **Unescaped code and Mermaid blocks:** The custom `marked` `code` renderer in `src/render.js` interpolates raw `text` and `lang` strings directly into `<pre>` and `<code>` tags, allowing HTML breakout and attribute injection inside fenced code blocks and Mermaid blocks. In addition, `mermaid.initialize()` in `src/app.js` does not enforce `securityLevel: 'strict'`, leaving Mermaid `click` directives unconstrained after HTML sanitization.
3. **Lack of structured verdict callouts:** Reviewers writing dossier notes have no dedicated callout syntax to surface `Nice`, `Naughty`, or `Probation` verdicts visually apart from standard italic blockquotes.

We propose hardening `src/render.js` (and Mermaid initialization in `src/app.js`) with a DOM-based HTML sanitizer library (`dompurify`) plus pre-sanitization escaping for code and Mermaid blocks, and adding GitHub-style verdict callout rendering in `src/render.js` and `src/app.css`.

## Goals

*   Neutralize script execution, inline event handlers, unsafe URL schemes (`javascript:`, `vbscript:`, `data:`), DOM clobbering (`id`/`name`), and inline CSS spoofing (`style`) in both `compileMarkdown` and `compileInlineMarkdown` while still rendering a safe subset of HTML.
*   Prevent HTML and attribute injection through fenced code blocks (`text` and `lang`) and Mermaid diagrams (`<pre class="mermaid">` escaping and `securityLevel: 'strict'`).
*   Render `[!NICE]`, `[!NAUGHTY]`, and `[!PROBATION]` blockquotes as styled North Pole verdict callout banners with fixed English titles in the dossier preview.
*   Preserve existing rendering behavior for GFM tables, GFM task list checkboxes, Mermaid flowcharts, standard blockquotes, and Holiday Pardon banner detection.
*   Verify sanitization, code/Mermaid escaping, and verdict callout rendering through Vitest unit tests in `src/render.test.js` (`npm test -- --run src/render.test.js`).

## Non-Goals

*   Backend API or database storage sanitization (`backend/server.js`, `backend/db.js`).
*   Internationalization (`src/i18n.js`) of verdict callout headers.
*   Additional callout types beyond `[!NICE]`, `[!NAUGHTY]`, and `[!PROBATION]` (such as generic GitHub `[!NOTE]` or `[!WARNING]` alerts).
*   Replacing `marked` or moving Markdown compilation to the backend.

## Open Questions

None — all open questions from brainstorming (sanitizer attribute/class strictness, case-insensitive first-line callout syntax, fixed English banner labels, and updating the Mermaid test assertion) have been resolved in the Technical Plan.

## Critical User Journeys (CUJs)

### CUJ 1: Opening an Untrusted or Malicious Dossier

*   **Given**: A dossier in SantaNote contains legitimate Markdown (headings, lists, GFM task checkboxes, safe HTML tags like `<strong>` or `<table>`) alongside malicious payloads (`<script>`, `<img src="x" onerror="...">`, `[link](javascript:alert(1))`, raw `<script>` inside a fenced code block, or a Mermaid breakout payload).
*   **When**: An elf opens the dossier in the reader view (`src/app.js` calls `compileMarkdown`) or triggers inline Markdown rendering (`compileInlineMarkdown`).
*   **Then**: All safe Markdown and allowed HTML elements render normally, fenced code blocks display the literal escaped code text without executing it, Mermaid diagrams render under `securityLevel: 'strict'`, and zero scripts, event handlers, or `javascript:` links survive in the rendered DOM.

### CUJ 2: Viewing North Pole Verdict Callouts in a Dossier

*   **Given**: A dossier contains one or more GitHub-style verdict blockquotes (`> [!NICE]`, `> [!NAUGHTY]`, or `> [!PROBATION]`) with single-line or multi-paragraph Markdown bodies, alongside regular blockquotes and Holiday Pardon trigger phrases.
*   **When**: An elf opens the dossier in the reader view.
*   **Then**: Each verdict blockquote renders as a styled callout banner with its corresponding fixed English title and North Pole color theme, nested Markdown inside the callout body renders and is sanitized, regular blockquotes retain standard blockquote styling, and the Holiday Pardon banner still appears when matched.

## Technical Plan (Architecture)

### End-to-End Rendering Pipeline

All frontend Markdown compilation flows through a single defense-in-depth pipeline in `src/render.js`, followed by Mermaid execution in `src/app.js`:

```text
Raw Markdown (untrusted dossier / SOP / wishlist)
  │
  ▼
marked.parse() / marked.parseInline()  [src/render.js]
  ├─ renderer.code({ text, lang })
  │    ├─ escapeHtml(text) for both standard code and mermaid blocks
  │    └─ sanitize lang to [a-zA-Z0-9_-]
  └─ renderer.blockquote({ tokens })
       ├─ matches [!NICE] / [!NAUGHTY] / [!PROBATION] on first line
       │    └─ emits <div class="verdict-callout verdict-callout--{type}" role="note">
       └─ otherwise emits standard <blockquote>
  │
  ▼
DOMPurify.sanitize(html, SANITIZE_CONFIG)  [src/render.js]
  ├─ HTML-only profile (USE_PROFILES: { html: true })
  ├─ FORBID_TAGS: style, iframe, object, embed, form
  ├─ FORBID_ATTR: style, id, name
  ├─ blocks javascript:, vbscript:, data: URIs
  └─ hook: permit <input> only if type="checkbox" and disabled
  │
  ▼
Holiday Pardon Banner Append (trusted static HTML if pattern matches)
  │
  ▼
bodyContainer.innerHTML = compiledHtml  [src/app.js]
  │
  ▼
mermaid.run({ nodes: '.mermaid' }) with securityLevel: 'strict'  [src/app.js]
```

### Component Design

#### 1. HTML Sanitization (`src/render.js` + `dompurify`)

* **Dependency:** Add `dompurify` to `package.json`. Because `vitest.config.js` already runs under `environment: 'jsdom'`, `dompurify` works directly in both Vite browser bundles and Vitest unit tests without `isomorphic-dompurify`.
* **Sanitizer Profile:** Configure a shared `SANITIZE_CONFIG` used by both `compileMarkdown` and `compileInlineMarkdown`:
  * `USE_PROFILES: { html: true }` (excludes SVG and MathML mutation XSS surfaces).
  * `FORBID_TAGS: ['style', 'iframe', 'object', 'embed', 'form']`.
  * `FORBID_ATTR: ['style', 'id', 'name']` (prevents inline CSS overlay spoofing and DOM clobbering against `document.getElementById` calls in `src/app.js`).
  * Restrict URL attributes to safe schemes (`http:`, `https:`, `mailto:`, `tel:`, and relative/fragment URLs), stripping `javascript:`, `vbscript:`, and `data:` URIs.
* **DOMPurify Hooks:**
  * **GFM Task List Checkboxes:** Seeded dossiers (`backend/db.js`) use GFM task lists (`- [x]`, `- [ ]`), which `marked` compiles to `<input checked="" disabled="" type="checkbox">`. Register a `uponSanitizeElement` / `afterSanitizeAttributes` hook that removes any `<input>` element unless `type === 'checkbox'` and `disabled` is present, and strips all attributes from allowed checkboxes except `type`, `checked`, and `disabled`.
  * **Class Allowlist (Mediated Allowlist):** Restrict `class` attributes via `uponSanitizeAttribute` to the classes required by the Markdown renderer (`language-*`, `mermaid`, `verdict-callout`, `verdict-callout--nice`, `verdict-callout--naughty`, `verdict-callout--probation`, `verdict-callout-title`, `verdict-callout-body`, `task-list-item`) so user-supplied HTML cannot reuse arbitrary dashboard UI classes.
* **Holiday Pardon Banner:** Keep `HOLIDAY_PARDON_PATTERN` matching on the raw `md` string and append the static `.holiday-pardon-banner` HTML *after* `DOMPurify.sanitize()` finishes so the trusted banner markup is never coupled to user-HTML sanitization rules.

#### 2. Escaped Code & Mermaid Renderer (`src/render.js`, `src/app.js`)

* **Code & Mermaid Escaping:** In `marked.use({ renderer: { code({ text, lang }) } })`:
  * Always escape `text` via the existing `escapeHtml(text)` helper before wrapping it in `<pre class="mermaid">...</pre>` or `<pre><code class="language-...">...</code></pre>`.
  * Sanitize `lang` by stripping any character outside `[a-zA-Z0-9_-]` before interpolating into `class="language-..."`.
  * Escaping `text` before DOMPurify ensures HTML tags inside fenced code blocks (such as `<script>alert(1)</script>`) render as visible code text rather than being stripped by DOMPurify, and prevents `</pre><img onerror=...>` breakout attacks in Mermaid blocks.
  * When `bodyContainer.innerHTML` is assigned in the browser or `jsdom`, HTML entities (`&gt;`, `&lt;`, `&amp;`) decode back to their original characters in `element.textContent`, so `mermaid.run()` receives intact diagram syntax (`A-->B;`).
* **Mermaid Strict Mode (`src/app.js`):** Add `securityLevel: 'strict'` to `mermaid.initialize({ ... })` in `src/app.js` so Mermaid blocks `click` `javascript:` handlers and unsafe HTML labels during SVG generation.

#### 3. Token-Aware Verdict Callouts (`src/render.js`, `src/app.css`)

* **Parsing in `marked` (`renderer.blockquote({ tokens })`):**
  * Because `src/render.js` sets `breaks: true`, a callout without a blank line (`> [!NICE]\n> Body`) produces a single `paragraph` token whose sub-tokens start with `[text('[!NICE]'), br, ...]`, whereas a callout with a blank line produces two `paragraph` tokens.
  * Inspect the first token in `tokens`. If it is a `paragraph` whose leading line matches `/^\[!(NICE|NAUGHTY|PROBATION)\]\s*$/i` (case-insensitive, marker alone on the first line):
    * Strip the marker token (and any immediately following `br` token) from the first paragraph; if the first paragraph becomes empty, drop it and render the remaining block tokens via `this.parser.parse(...)`.
    * Emit:
      ```html
      <div class="verdict-callout verdict-callout--{type}" role="note">
        <div class="verdict-callout-title">{icon} {Fixed English Title}</div>
        <div class="verdict-callout-body">{parsed body HTML}</div>
      </div>
      ```
  * Fixed English titles and icons:
    * `NICE` -> `verdict-callout--nice` — `Nice List`
    * `NAUGHTY` -> `verdict-callout--naughty` — `Naughty List`
    * `PROBATION` -> `verdict-callout--probation` — `On Probation`
  * Non-matching blockquotes (including standard quotes like the Grinch dossier quote in `src/app.js` or unsupported tags like `[!NOTE]`) fall back to `<blockquote>${this.parser.parse(tokens)}</blockquote>`.
  * Because DOMPurify runs on the full compiled HTML after `marked.parse()`, all nested Markdown and raw HTML inside a callout body are automatically sanitized.
* **Styling (`src/app.css`):**
  * Use `<div class="verdict-callout ...">` rather than `<blockquote>` to avoid inheriting `font-style: italic` from `.markdown-body blockquote`.
  * Reuse the existing North Pole verdict palette from `.tag-pill.tag-{nice,naughty,probation}` (`#4ade80` green, `#f87171` red, `#fbbf24` amber) with tinted dark-theme backgrounds and left accent borders.

## Alternatives Considered

### Alternative A: Hand-Rolled Regex HTML Sanitizer

* **Pros**: Zero new npm dependencies and minimal code footprint.
* **Cons**: Regular expressions cannot safely parse nested HTML, entity-encoded attributes, mutation XSS (mXSS) payloads, or obfuscated `javascript:`/`data:` URIs. Maintaining a custom blocklist or allowlist creates recurring security bypasses.
* **Reason for Rejection**: Rejected by author: allowing a safe subset of HTML requires a DOM-based HTML parser/sanitizer library rather than regex stripping.

### Alternative B: Escape or Strip All Raw HTML Before `marked.parse()`

* **Pros**: Eliminates raw HTML attack surfaces without configuring an HTML allowlist or DOMPurify hooks.
* **Cons**: Breaks legitimate safe HTML embedded in dossiers (such as `<strong>`, `<table>`, `<details>`, or safe inline markup).
* **Reason for Rejection**: Rejected by author: dossiers must continue to render a safe subset of HTML rather than escaping all HTML.

### Alternative C: `isomorphic-dompurify` Instead of `dompurify`

* **Pros**: Works identically in Node.js server environments and browsers without requiring a `window` object.
* **Cons**: Pulls in a server-side `jsdom` dependency chain that is unnecessary for a client-only bundle. Backend sanitization is out of scope for this issue, and `vitest.config.js` already executes tests in `environment: 'jsdom'`, where `dompurify` runs natively.
* **Reason for Rejection**: Unnecessary dependency overhead for a frontend-only rendering pipeline already tested under `jsdom`.

### Alternative D: Regex Post-Processing on Compiled HTML for Verdict Callouts

* **Pros**: Keeps `marked.use()` configuration smaller by running a regex replacement on `<blockquote>...</blockquote>` after `marked.parse()`.
* **Cons**: Fragile when callouts contain nested `<blockquote>` tags, multi-paragraph bodies, or `breaks: true` line breaks. Handling callouts in `marked`'s token-aware `renderer.blockquote({ tokens })` operates directly on the parsed token tree and avoids regex HTML parsing bugs.
* **Reason for Rejection**: Brittle on nested blockquotes and `breaks: true` line breaks compared to `marked`'s token-level `renderer.blockquote`.

--------------------------------------------------------------------------------

## Non-Functional Requirements

* **Security:** Defense-in-depth across three layers: pre-sanitization escaping of code/Mermaid tokens, DOMPurify HTML-only sanitization with attribute/element hooks, and Mermaid `securityLevel: 'strict'`. No raw `innerHTML` path in `src/render.js` remains unsanitized.
* **Performance & Bundle Size:** `dompurify` adds ~7 KB gzipped to the Vite bundle. Sanitization runs synchronously on a single dossier at a time in under 1 ms for typical dossier sizes.
* **Backward Compatibility & Testing:** Existing GFM tables, task lists, Mermaid flowcharts, and Holiday Pardon banners continue to work. The Mermaid test in `src/render.test.js` (`A-->B;`) will be updated to verify DOM `textContent` on `<pre class="mermaid">` because entity escaping serializes `>` as `&gt;` in raw HTML strings.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `package.json` and `package-lock.json` (Modify)

* **Type / Scope**: Frontend dependency configuration.
* **Proposed Changes**: Add `dompurify` to `devDependencies` (matching the existing placement of Vite-bundled frontend libraries `marked` and `mermaid`) and update `package-lock.json` via `npm install --save-dev dompurify`.
* **Rationale**: Provides a maintained, DOM-based HTML sanitizer that runs natively in both Vite browser bundles and Vitest's `jsdom` test environment.

#### 2. `src/render.js` (Modify)

* **Type / Scope**: Frontend Markdown compilation and sanitization module.
* **Proposed Changes**:
  * Import `DOMPurify` from `dompurify`.
  * Define a shared `SANITIZE_CONFIG` object (`USE_PROFILES: { html: true }`, `FORBID_TAGS: ['style', 'iframe', 'object', 'embed', 'form']`, `FORBID_ATTR: ['style', 'id', 'name']`, and safe URL scheme restriction blocking `javascript:`, `vbscript:`, and `data:`) and register DOMPurify hooks once at module initialization:
    * Restrict `<input>` elements so only `type="checkbox"` with `disabled` present is kept (preserving GFM task lists while stripping interactive/phishing inputs), retaining only `type`, `checked`, and `disabled` attributes.
    * Restrict `class` attributes via `uponSanitizeAttribute` to the renderer's known classes (`language-*`, `mermaid`, `verdict-callout`, `verdict-callout--nice`, `verdict-callout--naughty`, `verdict-callout--probation`, `verdict-callout-title`, `verdict-callout-body`, `task-list-item`).
    * Enforce `rel="noopener noreferrer"` on `<a>` elements that have `target="_blank"`.
  * Extract a `sanitizeHtml(html)` helper wrapping `DOMPurify.sanitize(html, SANITIZE_CONFIG)` and apply it to the compiled output of both `compileMarkdown(md)` and `compileInlineMarkdown(text)`.
  * Update `renderer.code({ text, lang })` inside `marked.use(...)` to escape `text` with `escapeHtml(text)` for both `mermaid` and standard code blocks, and strip characters outside `[a-zA-Z0-9_-]` from `lang` before building `class="language-..."`.
  * Add `renderer.blockquote({ tokens })` inside `marked.use(...)` to detect GitHub-style verdict markers (`[!NICE]`, `[!NAUGHTY]`, `[!PROBATION]`, case-insensitive, alone on the first line of the leading paragraph token, handling both `breaks: true` `[text, br, ...]` and blank-line multi-paragraph token structures). Render matched blockquotes as `<div class="verdict-callout verdict-callout--{type}" role="note">` with fixed English header (`Nice List`, `Naughty List`, `On Probation`) and parsed body tokens; delegate non-matching blockquotes to standard `<blockquote>`.
  * Keep `HOLIDAY_PARDON_PATTERN` detection on raw `md` and append the static `.holiday-pardon-banner` HTML *after* `sanitizeHtml(html)` runs.
* **Rationale**: Closes raw HTML, inline handler, unsafe URL, DOM clobbering, CSS spoofing, and code/Mermaid injection vectors across both block and inline Markdown entry points while adding structured verdict callouts.

#### 3. `src/app.js` (Modify)

* **Type / Scope**: Frontend application initialization.
* **Proposed Changes**: Add `securityLevel: 'strict'` to the `mermaid.initialize({ ... })` configuration block (lines 8–19).
* **Rationale**: Prevents Mermaid from executing `click` `javascript:` directives or rendering unsafe HTML labels during `mermaid.run()` after DOMPurify has sanitized the initial HTML.

#### 4. `src/app.css` (Modify)

* **Type / Scope**: Dashboard stylesheet.
* **Proposed Changes**: Add styles under `.markdown-body` for `.verdict-callout`, `.verdict-callout-title`, `.verdict-callout-body`, and modifier classes `.verdict-callout--nice`, `.verdict-callout--naughty`, and `.verdict-callout--probation`. Reuse the existing North Pole verdict color tokens from `.tag-pill.tag-{nice,naughty,probation}` (`#4ade80` green, `#f87171` red, `#fbbf24` amber) with subtle tinted backgrounds, left accent border, `font-style: normal`, and spacing consistent with `.holiday-pardon-banner` and `.markdown-body blockquote`.
* **Rationale**: Renders North Pole verdict callouts with clear visual distinction and accessible dark-theme contrast without inheriting italic styling from standard blockquotes.

#### 5. `src/render.test.js` (Modify)

* **Type / Scope**: Vitest unit test suite (`jsdom` environment).
* **Proposed Changes**:
  * Update the existing Mermaid test (`should transform mermaid code blocks`) to verify `<pre class="mermaid">` is present and that parsing the output into a DOM container yields `pre.textContent === 'graph TD;\nA-->B;'` (accounting for `&gt;` entity serialization).
  * Add sanitization tests for `compileMarkdown` and `compileInlineMarkdown`:
    * Strips `<script>` tags, inline event handlers (`<img src="x" onerror="...">`, `onload`), `javascript:`/`vbscript:`/`data:` links, `<iframe>`, `<form>`, and `style`/`id`/`name` attributes.
    * Preserves safe HTML subsets (`<strong>`, `<em>`, `<table>`, `<a href="https://...">`, GFM disabled task checkboxes) while removing non-checkbox or enabled `<input>` elements (e.g., `<input type="password">`).
    * Escapes HTML inside fenced code blocks (`<script>` renders as literal text inside `<code>`) and neutralizes `lang` attribute breakout and `</pre><img onerror=...>` Mermaid breakout payloads.
  * Add verdict callout tests:
    * Renders `[!NICE]`, `[!NAUGHTY]`, and `[!PROBATION]` blockquotes with their expected classes, `role="note"`, fixed English titles, and sanitized body content.
    * Covers case-insensitivity (`[!nice]`), multi-paragraph bodies, nested Markdown formatting/lists, empty callout bodies, XSS payloads inside callout bodies, and ensures standard blockquotes and unsupported `[!NOTE]` tags remain plain `<blockquote>` elements.
    * Confirms Holiday Pardon banner detection continues to pass alongside sanitized Markdown and verdict callouts.
* **Rationale**: Verifies every security invariant, regression guard, and verdict callout edge case automatically in CI.

#### 6. `src/README.md` (Modify)

* **Type / Scope**: Module documentation.
* **Proposed Changes**: Update the `render.js` and `app.js` summary bullets to document DOMPurify sanitization of `compileMarkdown` and `compileInlineMarkdown`, escaped `code`/`mermaid` rendering, verdict callouts (`[!NICE]`, `[!NAUGHTY]`, `[!PROBATION]`), and Mermaid `securityLevel: 'strict'`.
* **Rationale**: Keeps directory documentation accurate with the updated rendering pipeline.

### Verification Plan

* **Compilation/Build**: Run `npm run build` to verify Vite bundles `dompurify` and frontend assets without errors.
* **Unit Tests**: Run `npm test -- --run src/render.test.js` and the full test suite `npm test -- --run` to verify all sanitization, escaping, callout, Mermaid, Holiday Pardon, and i18n tests pass.
* **Manual Visual Verification**: Run `npm run dev`, open a dossier containing `[!NICE]`, `[!NAUGHTY]`, and `[!PROBATION]` callouts, a Mermaid flowchart, a GFM checklist, a Holiday Pardon phrase, and an `<img src="x" onerror="alert(1)">` payload; confirm visual styling, Mermaid SVG rendering, and zero script execution or console errors.

--------------------------------------------------------------------------------

*Drafted with EGM*
