# Backend Database Migrations

## Overview

Contains Knex.js schema migrations for the SantaNote backend database. These migrations define and tear down the relational tables (`documents`, `tags`, and `document_tags`) shared across local SQLite and production PostgreSQL deployments.

## Interface

- `up(knex)` (`20260630000000_create_tables.js:up`): Creates DDL tables `documents`, `tags`, and `document_tags` via `knex.schema.createTable`:
  - `documents`: `id` (string, PRIMARY KEY), `title` (string, NOT NULL), `content` (text, NULLABLE), `parent_id` (string, NULLABLE, FK -> `documents.id` `ON DELETE SET NULL`), `created_at` (timestamp, DEFAULT `knex.fn.now()`), `updated_at` (timestamp, DEFAULT `knex.fn.now()`), `mock_author` (string, NOT NULL).
  - `tags`: `id` (increments, PRIMARY KEY), `name` (string, NOT NULL, UNIQUE).
  - `document_tags`: `document_id` (string, FK -> `documents.id` `ON DELETE CASCADE`), `tag_id` (integer unsigned, FK -> `tags.id` `ON DELETE CASCADE`), composite PRIMARY KEY (`document_id`, `tag_id`).
- `down(knex)` (`20260630000000_create_tables.js:down`): Drops `document_tags`, `tags`, and `documents` via `knex.schema.dropTableIfExists`.

## Invariants

- `documents.title` and `documents.mock_author` are non-null, and `documents.id` is the primary key (`20260630000000_create_tables.js:up`).
- `documents.parent_id` references an existing `documents.id` when non-null and resets to `NULL` (`ON DELETE SET NULL`) if the parent row is deleted (`20260630000000_create_tables.js:up`).
- `documents.created_at` and `documents.updated_at` default to `knex.fn.now()` (`20260630000000_create_tables.js:up`).
- `tags.name` is non-null and unique across `tags` (`20260630000000_create_tables.js:up`).
- `document_tags` enforces uniqueness on (`document_id`, `tag_id`) via a composite primary key and cascades deletes (`ON DELETE CASCADE`) when the referenced `documents` or `tags` row is removed (`20260630000000_create_tables.js:up`).
- `down(knex)` drops tables in reverse foreign-key dependency order: `document_tags`, `tags`, then `documents` (`20260630000000_create_tables.js:down`).

## Side Effects

- `up(knex)` mutates the target database schema by creating tables `documents`, `tags`, and `document_tags` (`20260630000000_create_tables.js:up`).
- `down(knex)` mutates the target database schema by dropping tables `document_tags`, `tags`, and `documents` if they exist (`20260630000000_create_tables.js:down`).

## Verification

- Run from `santa-note/`: `npm test`
