---
name: allowlist-tools
description: Configure and edit the Antigravity project permission allowlist in ~/.gemini/config/projects/ for the current project or a specified workspace. Supports allowlisting all default demo tools (Chrome DevTools and GitHub MCP) or individual use cases (chrome-devtools, github, etc.).
---

# Allowlist Tools Skill

This skill enables an agent to inspect and edit the project-level tool permission grants (`permissionGrants.permissionGrants.allow`) stored in `~/.gemini/config/projects/<project-id>.json`.

By pre-populating or updating these allowlists, the agent can execute browser automation (Chrome DevTools MCP) and repository inspection (GitHub MCP) workflows without interrupting the user with repeated manual permission prompts.

---

## When to Use This Skill

- When the user asks to allowlist tools, skills, or MCP permissions for the current project or a specific workspace.
- When setting up a demo project to run Chrome DevTools browser verification or GitHub issue/PR triage smoothly.
- When the user asks to enable permissions for a specific use case (e.g., `chrome-devtools`, `github`, or `all`).

---

## Default Allowlist & Use Cases

By default (`all`), this skill allowlists the full set of standard demo MCP tools across both **Chrome DevTools** and **GitHub**:

### 1. Chrome DevTools (`chrome-devtools` / `chrome` / `browser`)
- `mcp(chrome-devtools/resize_page)`
- `mcp(chrome-devtools/navigate_page)`
- `mcp(chrome-devtools/wait_for)`
- `mcp(chrome-devtools/take_snapshot)`
- `mcp(chrome-devtools/take_screenshot)`
- `mcp(chrome-devtools/click)`
- `mcp(chrome-devtools/evaluate_script)`
- `mcp(chrome-devtools/list_pages)`
- `mcp(chrome-devtools/fill)`

### 2. GitHub (`github` / `github-docker`)
- `mcp(github-docker/list_issues)`
- `mcp(github-docker/issue_read)`
- `mcp(github-docker/list_pull_requests)`

---

## How Project Configuration Works

Antigravity stores project configurations as JSON files in `~/.gemini/config/projects/<uuid>.json`.
Each project file maps to one or more workspace folders via `projectResources.resources[].gitFolder.folderUri` or `projectResources.resources[].folderUri` (e.g., `file:///home/user/workspace/my-repo`), and stores allowed permissions under:

```json
{
  "permissionGrants": {
    "permissionGrants": {
      "allow": [
        "mcp(chrome-devtools/resize_page)",
        "..."
      ]
    }
  }
}
```

---

## Step-by-Step Usage

Use the bundled helper script [`scripts/update_allowlist.py`](./scripts/update_allowlist.py) to safely locate the matching project file in `~/.gemini/config/projects/` and merge the desired permissions without losing existing grants.

### 1. Allowlist All Default Tools (Default)
Run the script with no use-case flags (or `--use-case all`) to allowlist both Chrome DevTools and GitHub tools for the current workspace:

```bash
python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py
```

### 2. Allowlist by Specific Use Case
Pass `--use-case` (can be specified multiple times or comma-separated) to allowlist only a specific category:

- **Chrome DevTools only**:
  ```bash
  python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --use-case chrome-devtools
  ```
- **GitHub only**:
  ```bash
  python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --use-case github
  ```

### 3. Add Custom Individual Tools
To allowlist additional specific tool or command patterns alongside or instead of a preset:

```bash
python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --use-case none --add "mcp(cloudrun/list_services)" --add "command(npm test)"
```

### 4. Target a Specific Project or Workspace Path
By default, the script matches the current working directory (`pwd`). To target a different workspace path or project name/ID:

```bash
python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --workspace /path/to/repo --use-case all
# OR by project name/ID:
python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --project "know-it-all" --use-case chrome-devtools
```

### 5. List Current Project Allowlists
To inspect which project file matches and view its currently allowlisted tools:

```bash
python3 .agents/skills/allowlist-tools/scripts/update_allowlist.py --list
```
