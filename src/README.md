# Frontend Source (`src`)

## Overview

Contains the client-side Vanilla JavaScript modules for SantaNote: the main dossier workspace application (`app.js`), the marketing landing page (`marketing.js`), Markdown and Mermaid rendering (`render.js`), and client-side internationalization (`i18n.js`).

## Interface

- `i18n` default export (`i18n.js:default`): Singleton instance of `I18n` exposing `locale`, `translations`, `async init()`, `async loadTranslations(lang)`, `t(key, variables = {})`, `resolvePlaceholders(key, text, wrapGradient = false)`, `translatePage()`, and `async setLanguage(lang)`.
- `SUPPORTED_LANGS` / `DEFAULT_LANG` (`i18n.js:SUPPORTED_LANGS`, `i18n.js:DEFAULT_LANG`): Supported locales `['en', 'de', 'it', 'es']` with default `'en'`.
- `compileMarkdown(md)` (`render.js:compileMarkdown`): Compiles Markdown to HTML via `marked.parse` and appends a holiday pardon banner when `HOLIDAY_PARDON_PATTERN` (`/left out extra cookies|shared toys with sibling/i`, `render.js:HOLIDAY_PARDON_PATTERN`) matches.
- `compileInlineMarkdown(text)` (`render.js:compileInlineMarkdown`): Compiles inline Markdown via `marked.parseInline`.
- `escapeHtml(text)` (`render.js:escapeHtml`): Escapes `&`, `<`, `>`, `"`, and `'` to HTML entities.
- Dossier Workspace Entrypoint (`app.js:DOMContentLoaded`, `app.js:initApp`): Browser entrypoint with no exports; initializes `i18n`, binds `#doc-editor-form`, `#search-input`, `#lang-selector`, `#file-import-input`, hash routing (`#doc-<id>` via `app.js:handleHashRouting`), and communicates with backend endpoints:
  - `GET /api/tags` (`app.js:fetchTags`)
  - `POST /api/tags` (`app.js:createInlineTag`)
  - `GET /api/documents` and `GET /api/documents?tree=true` (`app.js:fetchDocuments`, `app.js:triggerAutosave`)
  - `GET /api/documents/:id` (`app.js:loadDocument`)
  - `POST /api/documents` and `PUT /api/documents/:id` (`app.js:handleFormSubmit`, `app.js:triggerAutosave`)
  - `DELETE /api/documents/:id` (`app.js:confirmDeleteDocument`)
- Marketing Page Entrypoint (`marketing.js:DOMContentLoaded`): Browser entrypoint with no exports; initializes `i18n`, binds `#lang-selector`, `.feature-card` glow effects, `#demo-editor`/`#demo-preview`/`.demo-tab-btn` interactive Markdown demo, `#waitlist-form` client-side validation and `#confetti-canvas` animation, and `.animate-on-scroll` observer fallback.

## Invariants

- Locale initialization reads `localStorage.getItem('preferred_lang')` and clamps unsupported values to `'en'`; failed fetches fall back recursively to `'en'` (`i18n.js:I18n.constructor`, `i18n.js:I18n.loadTranslations`).
- `i18n.t` returns the original `key` unchanged if a dot-delimited path is missing or non-string; `setLanguage` reloads only when `SUPPORTED_LANGS.includes(lang) && lang !== this.locale` (`i18n.js:I18n.t`, `i18n.js:I18n.setLanguage`).
- `i18n.translatePage` writes `innerHTML` only when `data-i18n-attr` is absent, tag is neither `TITLE` nor `OPTION`, and the translated string contains both `<` and `>`; otherwise writes `setAttribute` or `textContent` (`i18n.js:I18n.translatePage`).
- `compileMarkdown`, `compileInlineMarkdown`, and `escapeHtml` return `''` for falsy input; custom `marked` renderer wraps `mermaid` code blocks in `<pre class="mermaid">` (`render.js:compileMarkdown`, `render.js:compileInlineMarkdown`, `render.js:escapeHtml`, `render.js:marked.use`).
- `app.js` initializes Mermaid with `startOnLoad: false` and renders diagrams explicitly via `mermaid.run` inside `loadDocument` (`app.js:mermaid.initialize`, `app.js:loadDocument`).
- `updateParentSelector` prevents direct self-parenting cycles when editing an existing document by excluding `doc.id === state.activeDocId` (`app.js:updateParentSelector`).
- `triggerAutosave` is disabled while `state.isEditingNew` is `true` and aborts if trimmed `#editor-title` is empty; `handleFormSubmit` also rejects empty titles and clears pending `autosaveTimeout` (`app.js:triggerAutosave`, `app.js:handleFormSubmit`, `app.js:exitEditMode`).
- `loadDocument` defaults missing `doc.mock_author` to `'Santa Claus'` and returns to home state on HTTP 404 (`app.js:loadDocument`).
- `performSearch` filters `state.documents` client-side; exact trimmed lowercase queries `'hohoho'` or `'grinch'` inject a synthetic secret Grinch dossier entry (`app.js:performSearch`).
- `getVerdictTagClass` maps case-insensitive tag names: `'nice'` -> `'tag-nice'`, `'naughty'`/`'coal'` -> `'tag-naughty'`, `'probation'`/`'cookies'` -> `'tag-probation'` (`app.js:getVerdictTagClass`).
- `triggerNorthPoleSnowstorm` enforces a singleton `#snowstorm-overlay` guard in the DOM (`app.js:triggerNorthPoleSnowstorm`).
- `marketing.js:initWaitlist` validates trimmed email against `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` client-side only without network submission; `marketing.js:initScrollFallback` attaches `IntersectionObserver` only when CSS scroll-driven animations are unsupported (`marketing.js:initWaitlist`, `marketing.js:initScrollFallback`).

## Side Effects

- `i18n.js` reads/writes `localStorage.preferred_lang`, fetches `/locales/${lang}.json`, mutates `document.documentElement.lang` and `[data-i18n]` DOM nodes, and dispatches `CustomEvent('languageChanged')` on `window` (`i18n.js:i18n`, `i18n.js:I18n.loadTranslations`, `i18n.js:I18n.translatePage`, `i18n.js:I18n.setLanguage`).
- `render.js` mutates the global `marked` singleton configuration (`renderer.code`, `gfm: true`, `breaks: true`) at module evaluation time (`render.js:marked.use`).
- `app.js` configures the global `mermaid` singleton at module load, performs CRUD `fetch` requests to `/api/documents` and `/api/tags`, mutates `window.location.hash` and DOM panes, invokes blocking `alert()`/`confirm()` dialogs, reads local files via `window.showOpenFilePicker` or `#file-import-input`, manages timers (`1200ms` autosave debounce, `2000ms` status clear, `3500ms` toast, `5000ms` snowstorm), and synthesizes audio via Web Audio `AudioContext` (`app.js:mermaid.initialize`, `app.js:triggerAutosave`, `app.js:handleFormSubmit`, `app.js:confirmDeleteDocument`, `app.js:playSleighBellChime`, `app.js:triggerNorthPoleSnowstorm`).
- `marketing.js` binds DOM event listeners, mutates `.feature-card` inline CSS variables (`--mouse-x`, `--mouse-y`), animates `#confetti-canvas` via `requestAnimationFrame` after a `300ms` timeout, and attaches an `IntersectionObserver` when needed (`marketing.js:initGlowEffects`, `marketing.js:initWaitlist`, `marketing.js:triggerConfetti`, `marketing.js:initScrollFallback`).

## Verification

- Run from `santa-note/`: `npm test`
