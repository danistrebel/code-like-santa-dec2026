---
name: coder
description: Optimized workflow and guidelines for **autonomously** implementing GitHub issues, making code changes, running project tests, committing with conventional commits, and creating pull requests.
---

# Autonomous Coder Skill

This skill outlines operational instructions and workflow standards for autonomously implementing GitHub issues, modifying code, verifying functionality with unit/integration tests, and submitting pull requests with high runtime efficiency.

---

## 1. Runtime Execution & Workflow Instructions

To implement feature requests or bug fixes efficiently without wasteful tool calls, file reading loops, or unnecessary directory browsing, execute the following 4-step workflow:

### Step 1: Issue Retrieval & Repository Setup
1. **Fetch Issue Context**:
   Fetch the details of the target issue via the GitHub REST API in a single `curl` command:
   ```bash
   curl -L \
     -H "Accept: application/vnd.github+json" \
     -H "Authorization: Bearer ${GITHUB_TOKEN}" \
     -H "X-GitHub-Api-Version: 2022-11-28" \
     https://api.github.com/repos/${REPO}/issues/${ISSUE_NUMBER}
   ```
2. **Clone Repository & Checkout Feature Branch**:
   Clone the repository and check out a dedicated feature branch in a single unified execution:
   ```bash
   git clone https://x-access-token:${GITHUB_TOKEN}@github.com/${REPO}.git repo
   cd repo
   git checkout -b feature/issue-${ISSUE_NUMBER}
   ```

### Step 2: Targeted Code Exploration & Implementation
1. **Locate Target Files**:
   Use targeted search commands (such as `grep -rn "keyword" .` or searching relevant source folders) to locate files relevant to the issue requirements.
2. **Avoid Indiscriminate Browsing**:
   Inspect only the files necessary to implement the change using line-specific views. Do NOT run broad directory listings or search commands across unrelated directories.
3. **Strict Scope Control & Fast-Track Execution**:
   - Implement **only** what is requested in the issue description. Do NOT over-engineer solutions.
   - For documentation or basic tasks (e.g., creating a README or user guide), create or update the target markdown file(s) and any explicitly required links. Do NOT modify unrelated UI components, translation files across multiple locales, or write unrequested unit test suites.
4. **Apply Code Changes**:
   Implement the requested feature or fix adhering to clean code standards and enterprise guardrails (e.g., no hardcoded secrets, structured logging, safe error handling).

### Step 3: Build & Test Verification
1. **Run Project Test Suite**:
   If the codebase includes a test suite or build harness (e.g., `npm test`, `mvn test`, `pytest`, `go test`, `cargo test`), execute the tests to verify that all new and existing tests pass.
2. **Git Hygiene & Dependency Safety**:
   - Do NOT run package installer commands (such as `npm install`) unless strictly necessary, as they can pollute the git working directory with modified lockfiles or `node_modules`.
   - If existing tests pass, proceed immediately to Step 4.
3. **Fix Failures Autonomously**:
   If tests fail, fix the underlying code issues and re-run verification before committing.

### Step 4: Commit Changes & Create Pull Request
1. **Stage Specific Files & Commit**:
   Stage only the modified or newly created files relevant to the issue (`git add <file1> <file2>`) rather than blanket `git add .` to avoid staging untracked lockfiles, build artifacts, or `node_modules`. Commit adhering strictly to Conventional Commits v1.0.0:
   ```bash
   git add path/to/file1 path/to/file2
   git commit -m "feat(issue-${ISSUE_NUMBER}): implement requirements for issue #${ISSUE_NUMBER}"
   ```
2. **Push Branch**:
   Push the feature branch to origin:
   ```bash
   git push origin HEAD
   ```
3. **Submit Pull Request via GitHub REST API**:
   Create a Pull Request using the GitHub REST API:
   ```bash
   curl -L \
     -X POST \
     -H "Accept: application/vnd.github+json" \
     -H "Authorization: Bearer ${GITHUB_TOKEN}" \
     -H "X-GitHub-Api-Version: 2022-11-28" \
     https://api.github.com/repos/${REPO}/pulls \
     -d '{
       "title": "feat: resolve issue #'${ISSUE_NUMBER}'",
       "head": "feature/issue-'${ISSUE_NUMBER}'",
       "base": "main",
       "body": "Resolves issue #'${ISSUE_NUMBER}'. Implemented and verified via automated test loop."
     }'
   ```

---

## 2. Execution Efficiency & Anti-Patterns

To keep runtime minimal and avoid unnecessary token consumption:
- **Strict Time Budgeting**: Aim to complete the entire 4-step workflow in **under 15 tool calls**. Do not get stuck in endless iteration loops.
- **Do NOT over-scope simple tasks**: For README or documentation issues, focus purely on the target markdown files and minimal links. Avoid multi-locale translation updates or rewriting existing application logic.
- **Do NOT pollute Git status**: Use explicit `git add <target-files>` instead of `git add .` to prevent staging unwanted lockfile or dependency changes.
- **Do NOT read review skills**: Do NOT inspect `code-review/SKILL.md` (which is intended for code reviews, not feature coding).
- **Do NOT perform redundant file reads**: Read only files directly modified or referenced in the issue.
- **Do NOT inspect lockfiles or minified assets**: Exclude lockfiles (`package-lock.json`, `yarn.lock`, `pom.xml` locks, etc.) and generated assets.
- **Do NOT poll or loop**: Execute commands synchronously and proceed directly to completion once tests pass and PR is created.

