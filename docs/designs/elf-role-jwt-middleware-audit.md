# Elf-Role JWT Middleware & "Checked-Twice" Audit (Issue #1)

*   **Author:** Daniel Strebel
*   **Status:** Proposed
*   **Date:** 2026-12-08

--------------------------------------------------------------------------------

## Overview

SantaNote is a fullstack web application for managing child dossiers, Naughty-or-Nice verdict tags, and North Pole workshop SOPs. Currently, the Node.js backend ([backend/server.js](../../backend/server.js)) runs a hardcoded mock middleware that assigns every incoming HTTP request the identity `{ name: 'Santa Claus, Chief Toy Officer' }`.

This design replaces that mock middleware with a backend-only `HS256` JWT authentication and role-authorization layer. It enforces creator attribution on new dossiers, restricts adding or removing verdict tags (`Nice`, `Naughty`, `Coal-Eligible`) to `SANTA` and `HEAD_ELF` roles, and emits structured JSON `"Checked Twice"` audit logs to stdout whenever a verdict dossier (a dossier carrying or receiving at least one verdict tag) is created, modified, or deleted. Target consumers are API callers (future frontend clients, CLI tools, or automated tests) supplying signed Bearer tokens from an external issuer or test helper.

## The Problem

1. **No Authentication on Writes:** Because [backend/server.js](../../backend/server.js) injects a hardcoded mock user on every request, any unauthenticated caller can create, edit, or delete dossiers and create tags without proving identity.
2. **Unprotected Verdict Tags:** Any caller can assign or remove verdict tags (`Nice`, `Naughty`, `Coal-Eligible`) on a child's dossier. Lower-privilege workshop roles such as `FIELD_SCOUT` need to update notes and titles on existing dossiers without being able to alter the verdict itself.
3. **Spoofable Lookalike Tags:** `POST /api/tags` allows creating arbitrary tag names. Without case-insensitive and whitespace-trimmed collision checks, a non-privileged caller could create a lookalike tag such as `"nice"` or `"Nice "` and attach it to a dossier to bypass verdict controls.
4. **No Real Creator Attribution:** Every created dossier is attributed to the hardcoded mock user instead of the authenticated caller; creator attribution must be set from the verified token on creation while preserving the existing invariant that `PUT /api/documents/:id` does not overwrite `mock_author`.
5. **No Audit Trail for Verdict Dossiers:** When a dossier carrying or receiving a verdict tag is created, updated, or deleted, the backend emits no structured record of who made the change, which dossier was touched, or whether the verdict tags changed.
6. **Unsafe Production Fallback Risk:** If `JWT_SECRET` is omitted in a Cloud Run or Cloud SQL deployment, falling back to a known development secret would allow any attacker to forge valid `SANTA` tokens.

## Goals

*   **Verify Bearer JWTs on Write Routes:** Protect `POST /api/documents`, `PUT /api/documents/:id`, `DELETE /api/documents/:id`, and `POST /api/tags` with pinned `HS256` JWT verification, returning `401 Unauthorized` for missing, non-Bearer, or empty `Authorization` headers and `403 Forbidden` for invalid signatures, malformed/expired tokens, missing required claims, or unrecognized/insufficient roles.
*   **Enforce Role-Based Verdict Protection:** Allow only `SANTA` and `HEAD_ELF` roles to add or remove `Nice`, `Naughty`, and `Coal-Eligible` tags on `POST /api/documents` and `PUT /api/documents/:id`, while allowing `FIELD_SCOUT` users to edit non-verdict fields (`title`, `content`, non-verdict tags) on dossiers that already carry a verdict tag.
*   **Prevent Verdict Tag Spoofing:** Normalize verdict tag matching with `trim().toLowerCase()` and reject `POST /api/tags` requests that collide (case-insensitively after trimming) with reserved verdict tag names (`Nice`, `Naughty`, `Coal-Eligible`) with `409 Conflict`.
*   **Preserve Creator Attribution:** Populate `documents.mock_author` from the verified token's trimmed `username` claim (falling back to trimmed `name`) on `POST /api/documents`, and preserve the original creator on `PUT /api/documents/:id`.
*   **Support Optional Read Authentication:** Keep `GET` endpoints (`GET /api/documents`, `GET /api/documents/:id`, `GET /api/tags`) publicly readable by default, and require a valid JWT on reads only when `REQUIRE_AUTH_FOR_READS === 'true'`.
*   **Fail Fast in Production Without a Secret:** Refuse to start the server when `JWT_SECRET` is unset or empty in production (`NODE_ENV === 'production'`, `DATABASE_URL`, or `INSTANCE_CONNECTION_NAME` present); allow a development fallback with a startup warning only in local development and tests.
*   **Emit Structured `"Checked Twice"` Audit Logs:** Write single-line JSON audit records to stdout after committed `POST`/`PUT` writes for any dossier carrying or receiving a verdict tag (including `verdictChanged: boolean`) and after committed `DELETE /api/documents/:id` operations when the deleted dossier carried a verdict tag, without logging raw tokens or full document bodies.
*   **Add Isolated Backend Tests:** Cover `401`, `403` (invalid/expired token, unknown role, missing/whitespace claims, insufficient role), `400` (malformed or nonexistent tag IDs), `404` (missing dossier audit suppression), `409` (tag spoofing rejection), `200`/`201`, read-auth toggle, audit log output, and production fail-fast startup in Node-environment Vitest tests backed by `:memory:` SQLite.

## Non-Goals

*   **Frontend Authentication UI or Client Changes:** [src/app.js](../../src/app.js) and [app.html](../../app.html) are not modified in this issue. Browser-initiated writes will return `401 Unauthorized` until a follow-up frontend authentication issue is implemented, while browser reads remain functional when `REQUIRE_AUTH_FOR_READS` is not `'true'`.
*   **User Accounts or Token-Issuing Endpoints:** Adding a `users` table, password hashing, or `/api/auth/login` is out of scope.
*   **Restricting `FIELD_SCOUT` Deletions or Non-Verdict Edits:** Blocking `FIELD_SCOUT` from `DELETE /api/documents/:id` or from editing `title`/`content` on verdict dossiers is out of scope.
*   **Database Audit Table or Schema Migrations:** Audit events are emitted to stdout only; no new database tables or Knex migrations will be added.
*   **Asymmetric JWTs or Token Revocation:** JWKS, `RS256`, refresh tokens, and token revocation lists are out of scope.

## Open Questions

None. Codebase inspection of [backend/server.js](../../backend/server.js) confirmed no other mutating routes exist beyond `POST /api/documents`, `PUT /api/documents/:id`, `DELETE /api/documents/:id`, and `POST /api/tags`; reserved verdict tag collisions on `POST /api/tags` return `409 Conflict`.

## Critical User Journeys (CUJs)

### CUJ 1: Unauthenticated and Invalid-Token Write Rejection

*   **Given**: The backend server is running with `JWT_SECRET` configured.
*   **When**: A client sends `POST /api/documents`, `PUT /api/documents/:id`, `DELETE /api/documents/:id`, or `POST /api/tags` with no `Authorization` header (or a non-Bearer / empty Bearer header).
*   **Then**: The server rejects the request with `401 Unauthorized` before touching the database. When the same request carries a Bearer token with an invalid signature, expired `exp`, non-`HS256` algorithm, unrecognized/missing `role`, or missing/whitespace-only `username` and `name` claims, the server rejects it with `403 Forbidden`.

### CUJ 2: Field Scout Edits Non-Verdict Fields on a Verdict Dossier

*   **Given**: A dossier created by `santa` already has the `Nice` verdict tag attached, and a caller holds a valid `HS256` JWT with `role: "FIELD_SCOUT"` and `username: "scout_elf"`.
*   **When**: The caller sends `PUT /api/documents/:id` updating `title` and `content` while keeping the same `Nice` tag ID in `tags` (or omitting `tags`).
*   **Then**: The update succeeds with `200 OK`, `documents.mock_author` remains `"santa"`, and the server emits a single-line JSON `"Checked Twice"` audit log to stdout with `actor: "scout_elf"`, `actorRole: "FIELD_SCOUT"`, and `verdictChanged: false`.

### CUJ 3: Field Scout Blocked from Changing Verdict Tags or Creating Lookalikes

*   **Given**: A caller holds a valid `HS256` JWT with `role: "FIELD_SCOUT"`.
*   **When**: The caller sends `POST /api/documents` or `PUT /api/documents/:id` that adds or removes any of `Nice`, `Naughty`, or `Coal-Eligible`, OR sends `POST /api/tags` with a lookalike name such as `"nice"` or `"Nice "`.
*   **Then**: Verdict tag changes are rejected with `403 Forbidden` and the database remains unchanged; lookalike tag creation on `POST /api/tags` is rejected with `409 Conflict` without inserting a duplicate reserved tag.

### CUJ 4: Santa or Head Elf Modifies a Verdict Tag

*   **Given**: A caller holds a valid `HS256` JWT with `role: "SANTA"` or `role: "HEAD_ELF"`.
*   **When**: The caller creates a dossier with a verdict tag (`POST /api/documents`) or adds/removes a verdict tag on an existing dossier (`PUT /api/documents/:id`).
*   **Then**: The request succeeds (`201` / `200`), `POST` sets `mock_author` to the token's trimmed `username` (or `name`), and the server writes a structured JSON `"Checked Twice"` audit log to stdout containing `event`, `timestamp`, `action`, `documentId`, `actor`, `actorRole`, `verdictTagsBefore`, `verdictTagsAfter`, and `verdictChanged: true`.

### CUJ 5: Optional Read Authentication Toggle

*   **Given**: The backend server is configured with `REQUIRE_AUTH_FOR_READS` unset, `"false"`, or `"true"`.
*   **When**: An unauthenticated caller sends `GET /api/documents`, `GET /api/documents/:id`, or `GET /api/tags`.
*   **Then**: The request succeeds with `200 OK` when `REQUIRE_AUTH_FOR_READS` is unset or `"false"`, and fails with `401 Unauthorized` only when `REQUIRE_AUTH_FOR_READS === 'true'`.

### CUJ 6: Production Fail-Fast Startup Without `JWT_SECRET`

*   **Given**: `JWT_SECRET` is unset or empty, and at least one production indicator (`NODE_ENV=production`, `DATABASE_URL`, or `INSTANCE_CONNECTION_NAME`) is set.
*   **When**: The backend server starts directly (`node backend/server.js`) or `resolveJwtSecret()` is invoked during bootstrap.
*   **Then**: Startup exits non-zero before opening database connections or binding `PORT`, logging an explicit missing-secret error instead of falling back to a development secret.

## Technical Plan (Architecture)

### 1. High-Level Request & Data Flow

```mermaid
flowchart TD
    Req["HTTP Request"] --> Route{"Route Type"}
    Route -->|"GET /api/*"| ReadFlag{"requireAuthForReads?"}
    ReadFlag -->|"No"| ReadHandler["Read Route Handler"]
    ReadFlag -->|"Yes"| AuthMW["authenticateToken (HS256)"]
    Route -->|"POST/PUT/DELETE /api/*"| AuthMW
    AuthMW -->|"Missing / non-Bearer"| R401["401 Unauthorized"]
    AuthMW -->|"Bad sig / expired / bad claims"| R403["403 Forbidden"]
    AuthMW -->|"Valid req.user"| Handler{"Endpoint"}
    Handler -->|"GET /api/*"| ReadHandler
    Handler -->|"POST /api/tags"| TagKind{"Reserved verdict name?"}
    TagKind -->|"Yes & exact match"| Tag200["200 OK (existing tag)"]
    TagKind -->|"Yes & variant"| R409["409 Conflict"]
    TagKind -->|"No"| TagUpsert["Lookup trimmed or insert (200 / 201)"]
    Handler -->|"POST / PUT /api/documents"| ValidateTags["Validate tag IDs (400 if invalid)"]
    ValidateTags --> Trx["Knex Transaction"]
    Trx --> DocCheck{"PUT & doc missing?"}
    DocCheck -->|"Yes"| R404Put["404 Not Found (rollback)"]
    DocCheck -->|"No"| Delta["Compute Verdict Tag Delta (normalized names)"]
    Delta -->|"Delta non-empty & role not SANTA/HEAD_ELF"| R403Role["403 Forbidden (rollback)"]
    Delta -->|"Authorized or zero delta"| WriteDB["Write documents + document_tags"]
    WriteDB --> AuditCheck{"Verdict tag before or after?"}
    AuditCheck -->|"Yes"| Stdout["Emit JSON CHECKED_TWICE_AUDIT to stdout"]
    AuditCheck -->|"No"| Resp["200 / 201 JSON Response"]
    Stdout --> Resp
    Handler -->|"DELETE /api/documents/:id"| DelTrx["Knex Transaction: lookup tags + delete"]
    DelTrx -->|"0 rows deleted"| R404Del["404 Not Found"]
    DelTrx -->|"Deleted & carried verdict tag"| DelStdout["Emit JSON CHECKED_TWICE_AUDIT to stdout"]
    DelTrx -->|"Deleted & no verdict tag"| DelResp["200 JSON Response"]
    DelStdout --> DelResp
```

### 2. Environment Detection, Configuration & App Factory

*   **Single Production-Mode Source of Truth ([backend/db.js](../../backend/db.js)):** Export `isProductionEnv(env = process.env)` from [backend/db.js](../../backend/db.js) (reusing its existing `NODE_ENV === 'production' || Boolean(DATABASE_URL) || Boolean(INSTANCE_CONNECTION_NAME)` check) so database client selection, JWT fail-fast validation, and static frontend serving share one definition.
*   **Dependency Injection via App & DB Factories:**
    *   [backend/db.js](../../backend/db.js) exports `createDb(sqliteFilename)` (pinning a single-connection pool for `:memory:` SQLite so connection recycling cannot drop in-memory tables) alongside the default `db` instance and `initializeDatabase(dbInstance = db)` (which runs Knex migrations and seeds initial dossiers and the 7 default tags—including `Nice`, `Naughty`, and `Coal-Eligible`—when `documents` is empty).
    *   [backend/server.js](../../backend/server.js) exports `createApp({ db, jwtSecret, requireAuthForReads })` and resolves `JWT_SECRET` and `REQUIRE_AUTH_FOR_READS` once during direct-run bootstrap (`node backend/server.js`). Tests instantiate `createApp` with an explicit `:memory:` DB and test configuration without mutating global `process.env` or leaking test-runner flags into production DB code.

### 3. Authentication Middleware & Role Contract (`backend/middleware/auth.js`)

Create a dedicated ES module `backend/middleware/auth.js` using `jsonwebtoken` (added to [backend/package.json](../../backend/package.json) and [backend/package-lock.json](../../backend/package-lock.json) so [Dockerfile](../../Dockerfile)'s `npm ci --prefix backend --only=production` includes it):

*   **Secret Resolution (`resolveJwtSecret(env = process.env)`):**
    *   Returns `env.JWT_SECRET` when it is a non-empty string.
    *   Throws an explicit `Error` if unset or empty while `isProductionEnv(env)` is `true`. Calling this once during direct-run server bootstrap exits the process before database initialization or `app.listen()`.
    *   In non-production mode, logs a startup warning via `console.warn` and returns a deterministic development fallback secret. Because the secret is resolved once at bootstrap/app creation rather than per request, no mutable warning-suppression state is needed.
*   **Middleware Factory (`createAuthMiddleware({ jwtSecret, requireAuthForReads })`):**
    *   Returns `authenticateToken` and `authenticateReadIfEnabled` bound to the resolved `jwtSecret` and `requireAuthForReads` boolean.
    *   `authenticateToken` extracts the Bearer token from `Authorization` (`401 Unauthorized` if missing, non-Bearer, or whitespace-only), verifies the signature with pinned `algorithms: ['HS256']`, validates that the decoded payload is an object with a trimmed `role` in `VALID_ROLES` (`SANTA`, `HEAD_ELF`, `FIELD_SCOUT`) and at least one non-empty trimmed string in `username` or `name` (`403 Forbidden` on failure), and attaches a minimal `req.user = { role, author }`.
    *   `authenticateReadIfEnabled` delegates to `authenticateToken` when `requireAuthForReads` is `true`, otherwise calls `next()`.
*   **Role & Tag Constants:** Export `VALID_ROLES` (`SANTA`, `HEAD_ELF`, `FIELD_SCOUT`), `VERDICT_ROLES` (`SANTA`, `HEAD_ELF`), `RESERVED_VERDICT_TAGS` (`nice`, `naughty`, `coal-eligible`), and `isVerdictTagName(name)` (normalized via `trim().toLowerCase()`).

### 4. Route Protection Matrix ([backend/server.js](../../backend/server.js))

Remove the global mock middleware and apply middleware per route:

| Endpoint | Auth Middleware | Role Guard | Audit Log |
| :--- | :--- | :--- | :--- |
| `GET /api/documents` | `authenticateReadIfEnabled` | None | No |
| `GET /api/documents/:id` | `authenticateReadIfEnabled` | None | No |
| `GET /api/tags` | `authenticateReadIfEnabled` | None | No |
| `POST /api/documents` | `authenticateToken` | `SANTA`/`HEAD_ELF` if incoming tags include a verdict tag | Yes, if incoming tags include a verdict tag |
| `PUT /api/documents/:id` | `authenticateToken` | `SANTA`/`HEAD_ELF` only if verdict tag set changes (add/remove) | Yes, if existing or incoming tags include a verdict tag |
| `DELETE /api/documents/:id` | `authenticateToken` | None (any `VALID_ROLES` caller) | Yes, if deleted dossier carried a verdict tag |
| `POST /api/tags` | `authenticateToken` | None (rejects reserved verdict variants with `409`) | No |

### 5. Delta-Based Verdict Tag Guard & Transaction Semantics

Both `POST /api/documents` and `PUT /api/documents/:id` accept `tags` as an array of positive integer tag IDs (`tags.id`).

*   **Strict Tag Input Validation:** When `tags !== undefined`, reject non-arrays or elements that are not positive safe integers (such as booleans, `null`, empty strings, floats, or tag name strings) with `400 Bad Request`. Deduplicate IDs before querying or inserting so duplicate IDs never violate `document_tags(document_id, tag_id)`. Inside the transaction, verify every submitted tag ID exists in `tags` (`400 Bad Request` if any ID is missing), ensuring identical behavior across PostgreSQL (FK-enforced) and SQLite.
*   **`POST /api/documents`:** Inside `db.transaction`, resolve incoming tag rows, reject with `403 Forbidden` (rolling back) if any verdict tag is present and `!VERDICT_ROLES.has(req.user.role)`, insert the document with `mock_author: req.user.author`, and insert deduplicated `document_tags`.
*   **`PUT /api/documents/:id`:** Inside `db.transaction`, verify the target dossier exists (`404 Not Found` if missing), load existing tags and compute `beforeVerdictIds`, and—when `tags !== undefined`—load incoming tag rows, compute `afterVerdictIds`, and check whether the symmetric difference is non-empty (`verdictChanged`). If `verdictChanged` and `!VERDICT_ROLES.has(req.user.role)`, throw a `ForbiddenError` to roll back the transaction and return `403 Forbidden`. When `tags === undefined`, leave `document_tags` unchanged (`verdictChanged = false`). Keep `mock_author` untouched on update.
*   **`DELETE /api/documents/:id`:** Inside `db.transaction`, load existing tags for `id` and delete the dossier. If 0 rows were deleted, return `404 Not Found` and do not emit an audit log.

### 6. Verdict Tag Spoofing Protection (`POST /api/tags`)

1. Reject missing, non-string, or whitespace-only `name` with `400 Bad Request`.
2. If `isVerdictTagName(name)` is `true`: look up an exact raw match in `tags`; return `200 OK` if found (preserving idempotency for exact pre-seeded `"Nice"`, `"Naughty"`, `"Coal-Eligible"`), otherwise return `409 Conflict`.
3. If `isVerdictTagName(name)` is `false`: trim `name`, return `200 OK` if an existing tag matches the trimmed name, otherwise insert the trimmed name and return `201 Created`.

### 7. Structured `"Checked Twice"` Audit Logging

Emit a single-line JSON object to stdout (`console.log(JSON.stringify(entry))`) only **after** the database transaction commits so rolled-back, `404`, or failed writes never emit false audit entries. Never log raw JWT strings, `Authorization` headers, or document `content` bodies.

```json
{
  "event": "CHECKED_TWICE_AUDIT",
  "timestamp": "2026-12-08T08:45:00.000Z",
  "action": "CREATE | UPDATE | DELETE",
  "documentId": "uuid",
  "actor": "username-or-name",
  "actorRole": "SANTA | HEAD_ELF | FIELD_SCOUT",
  "verdictTagsBefore": ["Nice"],
  "verdictTagsAfter": ["Naughty"],
  "verdictChanged": true
}
```

*   **`CREATE`:** Emits when `verdictTagsAfter.length > 0` (`verdictTagsBefore: []`, `verdictChanged: true`).
*   **`UPDATE`:** Emits when `verdictTagsBefore.length > 0 || verdictTagsAfter.length > 0`.
*   **`DELETE`:** Emits when the deleted dossier had `verdictTagsBefore.length > 0` (`verdictTagsAfter: []`, `verdictChanged: true`).

Cloud Run parses single-line JSON written to stdout into structured `jsonPayload` fields in Cloud Logging.

## Alternatives Considered

### Alternative A: Include a Login Endpoint and Frontend Auth UI in Issue #1

*   **Pros:** Browser users in [app.html](../../app.html) could log in and continue creating or editing dossiers immediately without waiting for a follow-up issue.
*   **Cons:** Requires adding a `users` table, password hashing, credential management, `/api/auth/login` token issuance, and frontend token storage/handling in [src/app.js](../../src/app.js) and [app.html](../../app.html), expanding scope beyond middleware and audit logging.
*   **Reason for Rejection:** Scope isolation—keeping Issue #1 strictly a backend API authentication and authorization change avoids coupling credential storage and frontend UX decisions into the middleware rollout.

### Alternative B: Block `FIELD_SCOUT` from `DELETE /api/documents/:id` and from Editing Verdict Dossiers

*   **Pros:** Stricter protection on verdict dossiers—a `FIELD_SCOUT` could neither modify notes on nor delete a dossier that carries a verdict tag.
*   **Cons:** Prevents `FIELD_SCOUT` users from updating routine field notes (`title` or `content`) on dossiers that already have a `Nice`, `Naughty`, or `Coal-Eligible` tag, and introduces broader RBAC rules beyond verdict tag governance.
*   **Reason for Rejection:** Operational workflow fit—scouts must remain able to update field notes on existing dossiers, and role enforcement for this issue is intentionally scoped to adding or removing verdict tags.

### Alternative C: Overwrite `mock_author` on `PUT` and Store `"Checked Twice"` Audit Events in a Database Table

*   **Pros:** Audit history would be queryable via SQL inside the application, and `mock_author` would reflect the most recent editor without adding a separate `updated_by` column.
*   **Cons:** Overwriting `mock_author` destroys original creator attribution, and adding an `audit_logs` table requires a new Knex schema migration, retention planning, and rollback complexity across SQLite and Cloud SQL PostgreSQL.
*   **Reason for Rejection:** Zero-migration rollout and attribution integrity—preserving the original creator in `mock_author` and emitting stdout JSON audit logs keeps rollback trivial with no schema changes.

### Alternative D: Allow a Hardcoded `JWT_SECRET` Fallback in Production with a Warning

*   **Pros:** Existing Cloud Run deployments would continue booting even if an operator forgot to configure `JWT_SECRET`.
*   **Cons:** Any attacker who reads the public repository could mint valid `HS256` tokens with `role: "SANTA"` and bypass all authentication and verdict tag controls.
*   **Reason for Rejection:** Security invariant—production deployments (`NODE_ENV=production`, `DATABASE_URL`, or `INSTANCE_CONNECTION_NAME`) must refuse to start when `JWT_SECRET` is unset to prevent forged `SANTA` tokens.

## Non-Functional Requirements

*   **Security & Privacy:**
    *   `jwt.verify` pins `algorithms: ['HS256']` to prevent `alg: "none"` and algorithm-confusion attacks.
    *   Production startup fails fast when `JWT_SECRET` is unset or empty across all three production indicators (`NODE_ENV === 'production'`, `DATABASE_URL`, `INSTANCE_CONNECTION_NAME`).
    *   Audit logs record `actor`, `actorRole`, `documentId`, `action`, and verdict tag names only—raw JWTs, `Authorization` headers, and document `content` are never logged.
    *   `POST /api/tags` rejects case-insensitive/whitespace-trimmed collisions with reserved verdict tag names (`409 Conflict`).
*   **Performance & Latency:**
    *   Adds indexed tag lookups inside the write transaction: 1 lookup on `POST /api/documents` (when `tags` is non-empty), 1–2 lookups on `PUT /api/documents/:id` (existing tags, plus incoming tags when `tags` is provided), and 1 lookup on `DELETE /api/documents/:id`.
*   **Rollout & Rollback:**
    *   **Deployment prerequisite:** `JWT_SECRET` must be configured in Cloud Run (via `--set-secrets` or `--set-env-vars`) before deploying the new container image, because [Dockerfile](../../Dockerfile) sets `ENV NODE_ENV=production` and the server will refuse to boot without it.
    *   **Frontend compatibility:** Browser reads continue working when `REQUIRE_AUTH_FOR_READS` is unset or not `'true'`; browser writes from [src/app.js](../../src/app.js) will return `401 Unauthorized` until the follow-up frontend auth issue is deployed.
    *   **Rollback:** Because no database schema migrations are introduced, rolling back to the previous Cloud Run revision restores prior behavior with no data migration steps.

## Risks & Limits

*   **`FIELD_SCOUT` Verdict Removal via `DELETE`:** Because `FIELD_SCOUT` is permitted to call `DELETE /api/documents/:id` (per Non-Goals), a malicious or careless `FIELD_SCOUT` can delete a verdict dossier (and recreate it without the verdict tag). **Mitigation:** Every deletion of a verdict dossier emits a `CHECKED_TWICE_AUDIT` `DELETE` record with `actor` and `actorRole` for post-hoc alerting; restricting `DELETE` by role can be added in a follow-up RBAC change if needed.
*   **Symmetric `HS256` Secret Management & Token Expiry:** Rotating `JWT_SECRET` invalidates all previously issued tokens simultaneously (no dual-key grace period), and `resolveJwtSecret` does not enforce a minimum byte length at runtime. Additionally, `jwt.verify` enforces `exp` when present, but tokens omitting `exp` remain valid indefinitely. **Mitigation:** Store a high-entropy secret (at least 32 random bytes) in Google Secret Manager and mount via `--set-secrets`, and require token issuers to set short `exp` lifetimes.
*   **PostgreSQL `READ COMMITTED` Concurrency:** Wrapping `PUT` and `DELETE` tag reads and writes inside `db.transaction` ensures atomic rollback on `403` and keeps read/write statements in a single transaction, but under PostgreSQL's default `READ COMMITTED` isolation without row locking (`FOR UPDATE`), two concurrent `PUT` requests on the same dossier can still race on tag replacement. This is acceptable at SantaNote's low write concurrency; row locking (`FOR UPDATE` on `documents`) can be added if high-concurrency editing is introduced.
*   **Stdout Audit Log Durability:** Audit records are written only to stdout and depend on Cloud Run / Cloud Logging ingestion for durability and retention.
*   **Pre-Existing `Dockerfile` Build Ordering:** In [Dockerfile](../../Dockerfile), `RUN npm ci --prefix backend --only=production` (line 13) currently executes *before* `COPY backend/ ./backend/` (line 16). Container builds will fail unless `backend/package.json` and `backend/package-lock.json` are copied before `npm ci`. Flagged for deployment verification; do not silently assume Docker builds pass without checking [Dockerfile](../../Dockerfile).

## Future Improvements

*   **Frontend Authentication Flow:** Add login UI and Bearer token injection in [src/app.js](../../src/app.js) and [app.html](../../app.html) so browser writes work end-to-end with the new backend middleware.
*   **Queryable Audit History:** Route `CHECKED_TWICE_AUDIT` Cloud Logging entries to a BigQuery sink or introduce a dedicated `audit_logs` migration if in-app audit history views are later required.
*   **Asymmetric Key Verification & Revocation:** Support JWKS (`RS256`) and short-lived tokens with a revocation list if SantaNote integrates with an external identity provider.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Execution Phases & Checkpoints

Work is partitioned into three incremental phases, each leaving the codebase buildable and verifiable:

*   **Phase 1 — Dependencies, DB Factory & Auth Middleware:** Update [backend/package.json](../../backend/package.json), [backend/package-lock.json](../../backend/package-lock.json), [backend/db.js](../../backend/db.js), and create [backend/middleware/auth.js](../../backend/middleware/auth.js). *Checkpoint:* `npm install --prefix backend` exits 0 and existing frontend tests pass (`npm run test -- --run`).
*   **Phase 2 — Express App Factory, Route Guards, Audit Logging & Backend Tests:** Update [backend/server.js](../../backend/server.js) and create [backend/server.test.js](../../backend/server.test.js). *Checkpoint:* `npm run test -- --run` exits 0 with zero failures and without creating or modifying `backend/dev.sqlite`.
*   **Phase 3 — Documentation & Build Verification:** Update [DEPLOY.md](../../DEPLOY.md) and [backend/README.md](../../backend/README.md). *Checkpoint:* `npm run build` exits 0 and production fail-fast smoke checks exit non-zero before binding a port.

### Target Files to Create/Modify

#### Phase 1

##### 1. [backend/package.json](../../backend/package.json) & [backend/package-lock.json](../../backend/package-lock.json) (Modify)

*   **Type / Scope:** Backend Node.js Package Manifest & Lockfile
*   **Proposed Changes:** Add `"jsonwebtoken": "^9.0.2"` under `dependencies` in `backend/package.json`, then run `npm install --prefix backend` to regenerate `backend/package-lock.json` in lockstep for deterministic `npm ci` builds.

##### 2. [backend/db.js](../../backend/db.js) (Modify)

*   **Type / Scope:** Backend Database Configuration
*   **Proposed Changes:**
    *   Export `isProductionEnv(env = process.env)` returning `env.NODE_ENV === 'production' || Boolean(env.DATABASE_URL) || Boolean(env.INSTANCE_CONNECTION_NAME)`, and use it for the module's `isProduction` check.
    *   Export `createDb(sqliteFilename = path.resolve(__dirname, 'dev.sqlite'))`: in production mode uses the existing PostgreSQL config; in non-production mode uses `sqlite3` with `filename: sqliteFilename` and, when `sqliteFilename === ':memory:'`, sets `pool: { min: 1, max: 1 }` so connection recycling cannot wipe the in-memory schema.
    *   Update `initializeDatabase(dbInstance = db)` and `seedIfNeeded(dbInstance = db)` to accept an optional Knex instance (defaulting to the module's default `db`) so tests can initialize an isolated `:memory:` database without touching `backend/dev.sqlite`.

##### 3. [backend/middleware/auth.js](../../backend/middleware/auth.js) (Create)

*   **Type / Scope:** Backend Express Middleware Module (ES Module)
*   **Proposed Changes:**
    *   Import `jwt` from `'jsonwebtoken'` and `isProductionEnv` from `'../db.js'`.
    *   Export `VALID_ROLES = new Set(['SANTA', 'HEAD_ELF', 'FIELD_SCOUT'])`, `VERDICT_ROLES = new Set(['SANTA', 'HEAD_ELF'])`, `RESERVED_VERDICT_TAGS = new Set(['nice', 'naughty', 'coal-eligible'])`, and `isVerdictTagName(name)` returning `typeof name === 'string' && RESERVED_VERDICT_TAGS.has(name.trim().toLowerCase())`.
    *   Export `resolveJwtSecret(env = process.env)`:
        *   If `typeof env.JWT_SECRET === 'string' && env.JWT_SECRET.length > 0`, return `env.JWT_SECRET`.
        *   If unset or empty and `isProductionEnv(env)` is `true`, throw `new Error('JWT_SECRET must be set in production environments')`.
        *   Otherwise log a warning with `console.warn('JWT_SECRET not set; using insecure development fallback secret')` and return `'dev-insecure-santa-secret'`.
    *   Export `createAuthMiddleware({ jwtSecret, requireAuthForReads = false })` returning `{ authenticateToken, authenticateReadIfEnabled }`:
        *   `authenticateToken(req, res, next)`:
            1. Check `req.headers.authorization`: if missing, not a string, or not matching `/^Bearer\s+(\S+)$/i`, respond `401` with `{ error: 'Authentication token required' }`.
            2. Verify the extracted token with `jwt.verify(token, jwtSecret, { algorithms: ['HS256'] })` inside a `try/catch`; on any verification error, respond `403` with `{ error: 'Invalid or expired token' }`.
            3. Validate decoded `payload`: require `payload !== null && typeof payload === 'object'`, `role = typeof payload.role === 'string' ? payload.role.trim() : ''` with `VALID_ROLES.has(role)`, and `author` chosen as the first of `[payload.username, payload.name]` satisfying `typeof v === 'string' && v.trim().length > 0` (trimmed). If validation fails, respond `403` with `{ error: 'Invalid or expired token' }`.
            4. Set `req.user = { role, author }` and call `next()`.
        *   `authenticateReadIfEnabled(req, res, next)`: when `requireAuthForReads` is `true`, delegates to `authenticateToken(req, res, next)`; otherwise calls `next()`.

#### Phase 2

##### 4. [backend/server.js](../../backend/server.js) (Modify)

*   **Type / Scope:** Backend Express API Server
*   **Proposed Changes:**
    *   Import `db, { initializeDatabase, isProductionEnv }` from `'./db.js'` and `{ createAuthMiddleware, isVerdictTagName, resolveJwtSecret, VERDICT_ROLES }` from `'./middleware/auth.js'`.
    *   Define a custom error class `class ForbiddenError extends Error { constructor(message) { super(message); this.status = 403; } }` and `class BadRequestError extends Error { constructor(message) { super(message); this.status = 400; } }` (plus `NotFoundError` with `this.status = 404`) so transaction rollbacks map cleanly to HTTP status codes in route `catch` blocks without falling through to `500`.
    *   Add `parseTagIds(tags)`:
        *   Must be called when `tags !== undefined`. If `!Array.isArray(tags)`, throw `new BadRequestError('tags must be an array of positive integer tag IDs')`.
        *   For each element, require `typeof id === 'number' && Number.isSafeInteger(id) && id > 0` (rejecting booleans, `null`, strings, floats, `<= 0` with `BadRequestError`).
        *   Return `Array.from(new Set(tags))`.
    *   Add `emitCheckedTwiceAudit({ action, documentId, actor, actorRole, verdictTagsBefore, verdictTagsAfter, verdictChanged })` where `verdictTagsBefore` and `verdictTagsAfter` are `string[]` of `tags.name` values, `actor` is `req.user.author`, and `actorRole` is `req.user.role`. Writes `console.log(JSON.stringify({ event: 'CHECKED_TWICE_AUDIT', timestamp: new Date().toISOString(), action, documentId, actor, actorRole, verdictTagsBefore, verdictTagsAfter, verdictChanged }))`.
    *   Export `createApp({ db: appDb = db, jwtSecret, requireAuthForReads = false })`:
        *   Remove the hardcoded mock auth middleware.
        *   Instantiate `{ authenticateToken, authenticateReadIfEnabled } = createAuthMiddleware({ jwtSecret, requireAuthForReads })`.
        *   Attach `authenticateReadIfEnabled` to `GET /api/documents`, `GET /api/documents/:id`, and `GET /api/tags`.
        *   Update `POST /api/documents` (`authenticateToken`):
            *   Set `mock_author = req.user.author`.
            *   If `tags !== undefined`, validate and deduplicate via `incomingTagIds = parseTagIds(tags)` (returning `400` on invalid input).
            *   Inside `appDb.transaction`: if `incomingTagIds.length > 0`, fetch matching rows from `tags` via `whereIn('id', incomingTagIds)`; if `rows.length !== incomingTagIds.length`, throw `new BadRequestError('One or more tag IDs do not exist')`; compute `verdictTagsAfter = rows.filter(t => isVerdictTagName(t.name)).map(t => t.name)`; if `verdictTagsAfter.length > 0 && !VERDICT_ROLES.has(req.user.role)`, throw `new ForbiddenError('Only SANTA or HEAD_ELF can assign verdict tags')`. Insert document and insert deduplicated `incomingTagIds` into `document_tags`.
            *   In `catch (error)`, if `error.status` is `400` or `403`, return `res.status(error.status).json({ error: error.message })`; otherwise log and return `500`.
            *   After transaction commits, if `verdictTagsAfter.length > 0`, call `emitCheckedTwiceAudit({ action: 'CREATE', documentId: id, actor: req.user.author, actorRole: req.user.role, verdictTagsBefore: [], verdictTagsAfter, verdictChanged: true })`.
        *   Update `PUT /api/documents/:id` (`authenticateToken`):
            *   If `tags !== undefined`, validate and deduplicate via `incomingTagIds = parseTagIds(tags)` (`400` on invalid input).
            *   Inside `appDb.transaction`:
                1. Fetch `doc = await trx('documents').where({ id }).first()`; if `!doc`, throw `new NotFoundError('Document not found')`.
                2. Fetch existing tags for `id`, compute `beforeVerdictRows` (`isVerdictTagName(t.name)`), `verdictTagsBefore = beforeVerdictRows.map(t => t.name)`, and `beforeVerdictIds = new Set(beforeVerdictRows.map(t => Number(t.id)))`.
                3. Initialize `verdictTagsAfter = verdictTagsBefore` and `verdictChanged = false`.
                4. When `tags !== undefined`: fetch incoming tag rows via `whereIn('id', incomingTagIds)`; if `rows.length !== incomingTagIds.length`, throw `new BadRequestError('One or more tag IDs do not exist')`; compute `afterVerdictRows`, `verdictTagsAfter = afterVerdictRows.map(t => t.name)`, and `afterVerdictIds`; compute whether the symmetric difference of `beforeVerdictIds` and `afterVerdictIds` is non-empty (`verdictChanged`). If `verdictChanged && !VERDICT_ROLES.has(req.user.role)`, throw `new ForbiddenError('Only SANTA or HEAD_ELF can add or remove verdict tags')`. Replace `document_tags` with deduplicated `incomingTagIds`.
                5. Update `documents` (`title`, `content`, `parent_id`, `updated_at`) without touching `mock_author`.
            *   In `catch (error)`, if `error.status` is `400`, `403`, or `404`, return `res.status(error.status).json({ error: error.message })`; otherwise log and return `500`.
            *   After transaction commits, if `verdictTagsBefore.length > 0 || verdictTagsAfter.length > 0`, call `emitCheckedTwiceAudit({ action: 'UPDATE', documentId: id, actor: req.user.author, actorRole: req.user.role, verdictTagsBefore, verdictTagsAfter, verdictChanged })`.
        *   Update `DELETE /api/documents/:id` (`authenticateToken`):
            *   Inside `appDb.transaction`: fetch existing tags for `id` and compute `verdictTagsBefore = existingTags.filter(t => isVerdictTagName(t.name)).map(t => t.name)`; execute `deletedCount = await trx('documents').where({ id }).del()`.
            *   If `deletedCount === 0`, return `404` (`{ error: 'Document not found' }`) without emitting an audit log.
            *   After transaction commits, if `verdictTagsBefore.length > 0`, call `emitCheckedTwiceAudit({ action: 'DELETE', documentId: id, actor: req.user.author, actorRole: req.user.role, verdictTagsBefore, verdictTagsAfter: [], verdictChanged: true })`, then return `200`.
        *   Update `POST /api/tags` (`authenticateToken`):
            *   Validate `typeof name === 'string' && name.trim().length > 0` (`400` `{ error: 'Tag name is required' }` otherwise).
            *   If `isVerdictTagName(name)`: check `await appDb('tags').where({ name }).first()`; return `200` if found, otherwise return `409` `{ error: 'Tag name conflicts with a reserved verdict tag' }`.
            *   Otherwise let `trimmedName = name.trim()`; check `await appDb('tags').where({ name: trimmedName }).first()`; return `200` if found; otherwise insert `{ name: trimmedName }` and return `201` (using `trimmedName` in the SQLite fallback `{ id: inserted, name: trimmedName }`).
        *   Replace `if (process.env.NODE_ENV === 'production' || process.env.DATABASE_URL)` with `if (isProductionEnv())` for static asset serving.
    *   Guard direct execution with `const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;`. When `isDirectRun` is true:
        1. Resolve `const jwtSecret = resolveJwtSecret(process.env)` first so missing production secrets fail before DB initialization or port binding.
        2. Create `app = createApp({ db, jwtSecret, requireAuthForReads: process.env.REQUIRE_AUTH_FOR_READS === 'true' })`.
        3. Call `initializeDatabase(db)` and `app.listen(PORT)`.

##### 5. [backend/server.test.js](../../backend/server.test.js) (Create)

*   **Type / Scope:** Backend Unit & Integration Tests (Vitest, Node environment)
*   **Proposed Changes:**
    *   Start file with `// @vitest-environment node`.
    *   In `beforeAll`, create `testDb = createDb(':memory:')`, run `await initializeDatabase(testDb)`, and start `createApp({ db: testDb, jwtSecret: TEST_SECRET, requireAuthForReads: false })` on ephemeral port `0`; close server and call `await testDb.destroy()` in `afterAll`.
    *   Test cases:
        1. `resolveJwtSecret` throws when `JWT_SECRET` is unset or empty under `NODE_ENV=production`, `DATABASE_URL`, or `INSTANCE_CONNECTION_NAME`; logs a `console.warn` and returns the dev fallback in non-production mode.
        2. Missing, non-Bearer, and empty Bearer headers return `401` on `POST /api/documents`, `PUT /api/documents/:id`, `DELETE /api/documents/:id`, and `POST /api/tags`.
        3. Invalid signature, expired token, `alg: "none"`, unrecognized/missing `role`, and missing or whitespace-only `username`/`name` return `403` (and whitespace-only `username` falls back to trimmed `name`).
        4. `POST /api/documents` sets `mock_author` from trimmed `username` (falling back to `name`), rejects non-array / non-integer / nonexistent tag IDs with `400`, blocks `FIELD_SCOUT` (`403`) on verdict tags, and allows `SANTA`/`HEAD_ELF` (`201`) while emitting valid JSON `CHECKED_TWICE_AUDIT` (`verdictChanged: true`, `actorRole`).
        5. `PUT /api/documents/:id` returns `404` (with no audit log) for missing `:id`, rejects non-array / nonexistent tag IDs with `400`, allows `FIELD_SCOUT` to edit `title`/`content` on a verdict dossier (with unchanged `tags` and with omitted `tags`), preserves original `mock_author`, emits `CHECKED_TWICE_AUDIT` (`verdictChanged: false`), and blocks `FIELD_SCOUT` (`403`) when adding or removing a verdict tag.
        6. `DELETE /api/documents/:id` returns `404` (with no audit log) for missing `:id`, allows authenticated deletion, and emits `CHECKED_TWICE_AUDIT` (`action: "DELETE"`) only when the deleted dossier carried a verdict tag.
        7. `POST /api/tags` returns `200` for exact existing `"Nice"`, returns `409` for `"nice"`, `"Nice "`, and `"coal-eligible"`, returns `200` for `"Workshop SOP "` (trimmed match on existing non-reserved tag), and returns `201` for a new non-reserved tag.
        8. Read-auth toggle: with `requireAuthForReads: false`, anonymous `GET /api/documents`, `GET /api/documents/:id`, and `GET /api/tags` return `200`; with a second `createApp({ db: testDb, jwtSecret: TEST_SECRET, requireAuthForReads: true })` instance on port `0`, anonymous `GET` on all three routes returns `401` and a valid Bearer token returns `200`.

#### Phase 3

##### 6. [DEPLOY.md](../../DEPLOY.md) (Modify)

*   **Type / Scope:** Deployment Documentation
*   **Proposed Changes:** Add `JWT_SECRET` (recommending `--set-secrets` via Secret Manager or `--set-env-vars`) and optional `REQUIRE_AUTH_FOR_READS` to the Cloud Run deployment commands and notes, stating that production containers fail startup if `JWT_SECRET` is unset.

##### 7. [backend/README.md](../../backend/README.md) (Modify)

*   **Type / Scope:** Backend Package Documentation
*   **Proposed Changes:**
    *   Document `backend/middleware/auth.js`, `JWT_SECRET`, `REQUIRE_AUTH_FOR_READS`, verdict tag role enforcement, `POST /api/tags` reserved-name collision behavior, and the `"Checked Twice"` stdout audit JSON format.
    *   Update stale entries in `backend/README.md`: `db.js` exports (`createDb`, `isProductionEnv`, lines 11–13, 27), static-serving env vars to reflect `isProductionEnv()` including `INSTANCE_CONNECTION_NAME` (lines 14, 23), removal of the mock auth invariant (line 30), and `server.js` import side effects to reflect `createApp` and the direct-execution guard (line 41).

### Verification Plan

*   **Dependency Install:** `npm install --prefix backend` exits 0 and updates `backend/package-lock.json`.
*   **Unit & Integration Tests:** `npm run test -- --run` (running existing frontend `src/*.test.js` suites in `jsdom` and `backend/server.test.js` in `node`) exits 0 with zero failures and without creating or modifying `backend/dev.sqlite`.
*   **Production Build:** `npm run build` exits 0.
*   **Production Fail-Fast Smoke Check:** Running `NODE_ENV=production node backend/server.js` (without `JWT_SECRET`) exits non-zero before binding a port and logs the missing-secret error; running `INSTANCE_CONNECTION_NAME=proj:region:inst node backend/server.js` (without `JWT_SECRET`) exits non-zero before binding a port and logs the same error.

--------------------------------------------------------------------------------

<!-- Provenance: Indicates initial structural drafting via EGM. -->

*Drafted with EGM*
