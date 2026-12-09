---
trigger: glob
globs: *.js
---

# JavaScript Development, Style & Testing Guide

When authoring or modifying JavaScript files (`.js`) in this application, adhere to the following style conventions and testing guidelines.

## Code Style & Formatting Guidelines

Maintain strict consistency with the existing codebase:

- **Module System**: Use modern ES Modules (`import` / `export`). Avoid CommonJS (`require` / `module.exports`).
- **Indentation & Spacing**: Use 2 spaces per indentation level. Avoid tabs.
- **Semicolons**: Always include semicolons at the end of statements.
- **Quotes**:
  - Use single quotes (`'`) for string literals.
  - Use template literals (`` ` ``s) for string interpolation and multi-line strings.
  - Reserve double quotes (`"`) for JSON files and HTML attributes.
- **Naming Conventions**:
  - **camelCase**: Variables, properties, functions, and methods (e.g., `activeDocId`, `compileMarkdown`).
  - **PascalCase**: Classes, constructors, or component types.
  - **UPPER_SNAKE_CASE**: Global constants and environment variables (e.g., `PORT`, `INSTANCE_CONNECTION_NAME`).
- **Async Handling**: Prefer `async` / `await` with structured `try...catch` blocks over raw Promise chaining.
- **Separation of Concerns**:
  - **Frontend (`src/`)**: Keep client-side state, DOM manipulation, and UI rendering logic encapsulated.
  - **Backend (`backend/`)**: Keep Express routing, middleware, and database operations (Knex) isolated. Never include UI or DOM APIs in backend modules.

## Testing Guidelines

- **Test Runner**: The test suite is powered by **Vitest**.
- **Execution Criteria**:
  - **When Required**: Run `npm run test` whenever **logical edits** are made to `.js` files (e.g., business logic, data transformations, API endpoints, rendering functions, or database queries).
  - **When Exempt**: Pure formatting changes, comment/docstring edits, or minor logging adjustments do not require running `npm run test`.