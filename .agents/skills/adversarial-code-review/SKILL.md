---
name: adversarial-code-review
description: Orchestrates an adversarial Red Team vs. Blue Team code review using isolated subagents (red-team-attacker and blue-team-defender) and mediates a final Judge report.
---

# Adversarial Code Review Skill

Use this skill to perform a rigorous, three-stage adversarial code review of branch or working-tree changes using isolated subagents defined in [`.agents/agents/`](../../agents).

## Workflow

1. **Stage 1 — Spawn Subagent A (`red-team-attacker`)**:
   - Invoke [`red-team-attacker`](../../agents/red-team-attacker/agent.md) in an isolated context (`invoke_subagent` with `TypeName: "red-team-attacker"`).
   - Task it with aggressively auditing `git diff main...HEAD` (and any unstaged changes) for security vulnerabilities, logic flaws, race conditions, edge-case crashes, and silent performance bottlenecks, citing exact `file:line` locations and concrete exploit/failure scenarios.

2. **Stage 2 — Spawn Subagent B (`blue-team-defender`)**:
   - Once Subagent A completes its audit, invoke [`blue-team-defender`](../../agents/blue-team-defender/agent.md) in an isolated context (`invoke_subagent` with `TypeName: "blue-team-defender"`).
   - Provide Subagent A's complete list of claims in the prompt so Subagent B can both audit the codebase's architectural safeguards and cross-examine Subagent A's claims point-by-point.

3. **Stage 3 — Coordinator / Judge Mediation**:
   - Mediate the dispute between Subagent A and Subagent B.
   - Produce a final report artifact containing:
     1. **Confirmed Critical/High Issues** (actionable, non-contested fixes with code snippets)
     2. **Validated Edge Cases / Minor Improvements**
     3. **Dismissed False Positives** (with technical rationale)
