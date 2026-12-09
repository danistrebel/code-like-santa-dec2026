# SantaNote (North Pole Naughty-or-Nice Registry)

![SantaNote — Making a List. Checking It Twice.](./assets/santanote_hero.png)

🎵 **[Play Holiday Joy (`holidayjoy.wav`)](https://cdn.jsdelivr.net/gh/danistrebel/code-like-santa-dec2026@main/assets/holidayjoy.wav)** — Lyria 3 holiday soundtrack

## System Overview

*"Making a List. Checking It Twice."* — A full-stack holiday knowledge & Naughty-or-Nice dossier manager built for Santa's Workshop.

- **Frontend:** Vanilla JavaScript, Vite multi-page app (`index.html`, `app.html`), CSS
- **Backend:** Node.js, Express, Knex.js
- **Database:** SQLite (local `backend/dev.sqlite` Sleigh-Mode offline cache) / PostgreSQL (production Cloud SQL)

## Local Interface & Invariants

- **Build & Dev Configuration (`vite.config.js:default`)**: Multi-page Vite build with entries `main: index.html` (loads `/src/marketing.js`) and `app: app.html` (loads `/src/app.js`); dev server listens on `VITE_PORT || 5173` and proxies `/api` to `http://localhost:${BACKEND_PORT || 3000}` (`changeOrigin: true`).
- **Test Configuration (`vitest.config.js:default`)**: Runs Vitest in `jsdom` environment with `globals: true`.
- **Root Scripts (`package.json`)**: ESM package (`"type": "module"`, `"private": true`) providing `dev`, `dev:frontend`, `dev:backend`, `build`, `preview`, `start`, `start:backend`, and `test`.
- **Container Runtime (`Dockerfile`)**: Two-stage `node:24-alpine` build; stage 1 builds `/app/dist` via `npm ci && npm run build`, stage 2 installs production backend dependencies, sets `NODE_ENV=production` and `PORT=8080`, and runs `node backend/server.js`.
- **Root Side Effects**: `npm run dev` spawns concurrent Vite and `node --watch backend/server.js` processes; `npm run build` emits bundle artifacts into `dist/`; `app.html` loads external Google Fonts stylesheets (`https://fonts.googleapis.com`).

## Subdirectories & System Boundaries

- [backend](./backend/README.md): Express.js REST API (`/api/documents`, `/api/tags`), Knex.js database pool & seeding (`db.js`), production static serving from `../dist`, and schema migrations ([backend/migrations](./backend/migrations/README.md)).
- [src](./src/README.md): Vanilla JS frontend modules (`app.js` dossier workspace, `marketing.js` landing page, `render.js` Markdown/Mermaid renderer, and `i18n.js` client-side localization).
- `locales/`: Static JSON translation bundles (`en.json`, `de.json`, `es.json`, `it.json`) fetched at runtime by `src/i18n.js`.
- `assets/`: Static media assets (`santanote_hero.png`, [holidayjoy.wav](./assets/holidayjoy.wav)).

## Global Invariants

- **Document & Tag Integrity**: All persistent document and tag records conform to the relational schema (`documents`, `tags`, `document_tags`) defined in [backend/migrations](./backend/migrations/README.md), with non-null `title`/`mock_author`, unique `tags.name`, and cascading `document_tags` deletion (`ON DELETE CASCADE`).
- **Parent Hierarchy Cycle Guard**: Both the frontend (`src/app.js:updateParentSelector`) and backend (`backend/server.js:PUT /api/documents/:id`) prevent a document from being assigned as its own parent; deleting a parent resets child `parent_id` to `NULL` (`ON DELETE SET NULL`).
- **Startup Ordering**: The backend HTTP listener binds only after `initializeDatabase()` completes `db.migrate.latest()` and `seedIfNeeded()`; migration failures terminate the process with exit code `1`.
- **Development vs. Production Routing**: In development, Vite proxies `/api` to the backend; in production (`NODE_ENV === 'production' || DATABASE_URL`), Express serves built assets from `../dist` while reserving `/api*` for API handlers.

## Global Side Effects

- **Database Persistence**: Backend startup and API mutations create/migrate schema tables and read/write rows in local SQLite (`backend/dev.sqlite`) or PostgreSQL (`DATABASE_URL` / Cloud SQL Unix socket).
- **Browser State & Network**: Frontend modules read/write `localStorage.preferred_lang`, fetch `/locales/<lang>.json` and `/api/*`, mutate URL hashes (`#doc-<id>`), render Mermaid diagrams, and synthesize Web Audio chimes on secret search triggers.

## System Verification

- Run: `npm test`

## Getting Started

### 1. Install Dependencies

```bash
# Install frontend & tooling dependencies
npm install

# Install backend dependencies
cd backend && npm install && cd ..
```

### 2. Run in Development Mode

Start both frontend and backend concurrently:

```bash
npm run dev
```

The application will be accessible at `http://localhost:5173`.

### 3. Other Useful Commands

- **Run frontend only:** `npm run dev:frontend`
- **Run backend only:** `npm run dev:backend`
- **Build frontend:** `npm run build`
- **Run tests:** `npm test`

## Easter Eggs

- **Secret Search Trigger:** Open Search (`Search System`) and type `HOHOHO` or `GRINCH` for a snowy sleigh-bell surprise and a confidential Whoville dossier.
- **Holiday Pardon Detection:** Any dossier containing `"left out extra cookies"` or `"shared toys with sibling"` automatically displays a Holiday Pardon review seal in the live Markdown preview.

## Deployment

For details on deploying to Google Cloud Run with Cloud SQL (PostgreSQL), refer to [DEPLOY.md](./DEPLOY.md).
