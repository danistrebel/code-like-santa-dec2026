# Backend (`backend`)

## Overview

Express.js and Knex.js backend service (`santa-note-backend`) providing the REST API for SantaNote's hierarchical Naughty-or-Nice dossiers and tags, database migration/seeding orchestration, and production static frontend serving from `../dist`.

## Interface

- Subdirectories:
  - [migrations](./migrations/README.md): Knex.js schema migrations defining DDL tables `documents`, `tags`, and `document_tags`.
- `db` default export (`db.js:default`): Configured Knex.js instance (`pg` in production mode, `sqlite3` otherwise).
- `initializeDatabase()` (`db.js:initializeDatabase`): Async function running `db.migrate.latest()` against `./migrations` and seeding initial workshop dossiers/tags if empty.
- Database Environment Variables (`db.js:NODE_ENV|DATABASE_URL|INSTANCE_CONNECTION_NAME|DB_HOST|DB_USER|DB_PASSWORD|DB_NAME|DB_PORT|DB_SSL`): Control Knex client selection (`pg` vs `sqlite3`), connection URL, Cloud SQL Unix socket (`/cloudsql/${INSTANCE_CONNECTION_NAME}`), TCP host/port (defaults `127.0.0.1:5432`), credentials, and `DB_SSL === 'true'`.
- Server Environment Variables (`server.js:PORT|NODE_ENV|DATABASE_URL`): `PORT` (default `3000`); `NODE_ENV === 'production' || DATABASE_URL` enables static serving from `../dist`.
- HTTP API Routes (`server.js`):
  - `GET /api/documents` (`server.js:GET /api/documents`): Optional query `tree=true` returns nested tree with `children`, otherwise flat array; each document includes `tags: [{ id, name }]`. Returns `200` or `500`.
  - `GET /api/documents/:id` (`server.js:GET /api/documents/:id`): Returns `200` document with `tags`, `404` (`{ error: 'Document not found' }`), or `500`.
  - `POST /api/documents` (`server.js:POST /api/documents`): Body `{ title, content, parent_id, tags }`. Returns `201`, `400` (`Title is required` / `Parent document does not exist`), or `500`.
  - `PUT /api/documents/:id` (`server.js:PUT /api/documents/:id`): Body `{ title, content, parent_id, tags }`. Returns `200`, `404`, `400` (`A document cannot be its own parent` / `Parent document does not exist`), or `500`.
  - `DELETE /api/documents/:id` (`server.js:DELETE /api/documents/:id`): Returns `200` (`{ message: 'Document deleted successfully', id }`), `404`, or `500`.
  - `GET /api/tags` (`server.js:GET /api/tags`): Returns `200` array of all `tags` rows, or `500`.
  - `POST /api/tags` (`server.js:POST /api/tags`): Body `{ name }`. Returns `200` existing tag on duplicate name, `201` created tag, `400` (`Tag name is required`), or `500`.
  - `GET /app`, `GET /app.html`, `GET *` (`server.js:GET /app|GET /app.html|GET *`): Enabled when `NODE_ENV === 'production' || DATABASE_URL`; serves `../dist/app.html` and falls back to `../dist/index.html` for non-`/api` paths.

## Invariants

- `db.js` selects `pg` whenever `NODE_ENV === 'production'`, `DATABASE_URL`, or `INSTANCE_CONNECTION_NAME` is truthy; otherwise uses `sqlite3` against local `dev.sqlite` with `useNullAsDefault: true` (`db.js:isProduction`).
- When `INSTANCE_CONNECTION_NAME` is set without `DATABASE_URL`, Knex connects via `/cloudsql/${INSTANCE_CONNECTION_NAME}` with `ssl: false`; otherwise SSL uses `{ rejectUnauthorized: false }` only when `DB_SSL === 'true'` (`db.js:config`).
- `seedIfNeeded` seeds only when `documents` row count is `0`; seeding errors are caught and logged without rethrowing, whereas migration errors in `initializeDatabase` are rethrown (`db.js:seedIfNeeded`).
- Mock auth middleware unconditionally attaches `req.user = { name: 'Santa Claus, Chief Toy Officer' }` on all requests and persists `req.user.name` as `mock_author` on document creation (`server.js:app.use`).
- `POST /api/documents` requires truthy `title` and an existing `parent_id` if provided, generates `id` via `crypto.randomUUID()`, and writes `documents` and `document_tags` atomically inside `db.transaction` (`server.js:POST /api/documents`).
- `PUT /api/documents/:id` requires an existing document (`404`), rejects `parent_id === id` (`400`), validates `parent_id` existence if provided (`400`), and updates `documents` and `document_tags` atomically inside `db.transaction` (`server.js:PUT /api/documents/:id`).
- `POST /api/tags` requires truthy `name` (`400`) and deduplicates by exact `name`, returning `200` with the existing row (`server.js:POST /api/tags`).
- SPA fallback route `GET *` calls `next()` for any path starting with `/api` (`server.js:GET *`).
- HTTP server binds only after `initializeDatabase()` succeeds; startup failure exits with code `1` (`server.js:initializeDatabase`).

## Side Effects

- Importing `db.js` instantiates the Knex connection pool to PostgreSQL or local SQLite file `dev.sqlite` (`db.js:db`).
- `initializeDatabase()` runs `db.migrate.latest()` (mutating database schema) and, when `documents` is empty, inserts 7 tags, 6 hierarchical documents with random UUIDs, and 10 `document_tags` rows (`db.js:initializeDatabase`, `db.js:seedIfNeeded`).
- Importing `server.js` invokes `initializeDatabase()`, binds an HTTP listener on `PORT` (default `3000`), logs to stdout/stderr, and calls `process.exit(1)` on initialization error (`server.js:app.listen`).
- Mutation routes (`POST/PUT/DELETE /api/documents*`, `POST /api/tags`) insert, update, and delete rows in `documents`, `document_tags`, and `tags` (`server.js:POST /api/documents|PUT /api/documents/:id|DELETE /api/documents/:id|POST /api/tags`).
- In production/`DATABASE_URL` mode, Express reads and serves static files and HTML documents from `../dist` (`server.js:express.static|res.sendFile`).

## Verification

- Run from `santa-note/`: `npm test`
