---
description: Enforce that all transient and temporary files produced by EGM skills are stored in the Antigravity brain directory
trigger: always_on
---

# EGM Temporary Files Directory Invariant

When executing any EGM workflow or skill (including `/egm:egm-brainstorm`, `/egm:egm-draft`, `/egm:egm-review`, `/egm:egm-review-loop`, `/egm:egm-resolve`, or `/egm:egm-drift-report`):

1. **Transient Output Path**:
   - All transient reports, reviewer findings, concept briefs, intermediate syntheses, and drift summaries MUST be written to the Antigravity brain directory for the current conversation: `<appDataDir>/brain/<conversation-id>/` (using `<appDataDir>/brain/<conversation-id>/scratch/` for intermediate/scratch files, or `<appDataDir>/brain/<conversation-id>/` for user-facing artifacts).
   - Never write transient EGM files (`*_report.md`, `concepts_brief.md`, `*_DRIFT_REPORT.md`, `goldfish_review_report.md`) into the project root directory or `<project-root>/.egm/`.
   - Ensure the target directory exists before saving reports.

2. **Subagent & Inter-Stage Path Passing**:
   - When passing file paths to Goldfish subagents or parent review stages (such as passing `zoom_out_report.md` into Step 8 intermediate zoom out), always reference the full path under `<appDataDir>/brain/<conversation-id>/` (e.g., `<appDataDir>/brain/<conversation-id>/scratch/<filename>` or `<appDataDir>/brain/<conversation-id>/<filename>`).

3. **Permanent Documentation Exclusion**:
   - Canonical architecture documents (e.g. `docs/designs/*.md`, `docs/designs/SITEMAP.md`) and directory/package `README.md` files are permanent artifacts and MUST continue to reside in their designated project paths (`docs/designs/` or package directories), NOT in the brain directory.
