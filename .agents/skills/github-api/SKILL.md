---
name: github-api
description: Complete integration guidelines for interacting with the raw GitHub REST API v3 using Personal Access Tokens (PAT).
---

# GitHub API Integration Skill

This skill outlines guidelines and implementation steps for integrating with GitHub using the raw GitHub REST API v3 and a Personal Access Token (PAT).

> [!IMPORTANT]
> This skill operates strictly without the use of the `gh` CLI or any GitHub MCP server. All requests are performed via standard HTTP/REST endpoints.

---

## 1. Authentication & Headers
All requests must include the following headers:
- `Authorization: Bearer <YOUR_PAT_TOKEN>` (or `Authorization: token <YOUR_PAT_TOKEN>`)
- `Accept: application/vnd.github+json`
- `X-GitHub-Api-Version: 2022-11-28`

---

## 2. Common REST API Operations

Below are the key endpoints required to fetch pull request information and submit comments/reviews.

### A. Fetch Pull Request Details
Returns metadata about the PR, including branches, status, and the base/head commit SHAs.
- **HTTP Method**: `GET`
- **URL**: `https://api.github.com/repos/{owner}/{repo}/pulls/{pull_number}`
- **Curl Example**:
  ```bash
  curl -L \
    -H "Accept: application/vnd.github+json" \
    -H "Authorization: Bearer $GITHUB_PAT" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    https://api.github.com/repos/owner/repo/pulls/42
  ```

### B. Fetch Pull Request Diff (Files Changed)
Returns the list of files modified, deleted, or added, along with their additions, deletions, and diff patches.
- **HTTP Method**: `GET`
- **URL**: `https://api.github.com/repos/{owner}/{repo}/pulls/{pull_number}/files`
- **Curl Example**:
  ```bash
  curl -L \
    -H "Accept: application/vnd.github+json" \
    -H "Authorization: Bearer $GITHUB_PAT" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    https://api.github.com/repos/owner/repo/pulls/42/files
  ```

### C. Submit a Pull Request Review
Submits a review (Approve, Request Changes, or Comment) along with line-level or general feedback.
- **HTTP Method**: `POST`
- **URL**: `https://api.github.com/repos/{owner}/{repo}/pulls/{pull_number}/reviews`
- **Payload Structure**:
  ```json
  {
    "commit_id": "commit_sha_string_here",
    "body": "This is a summary of the code review findings.",
    "event": "COMMENT", // Can be APPROVE, REQUEST_CHANGES, or COMMENT
    "comments": [
      {
        "path": "src/main.py",
        "line": 15,
        "side": "RIGHT",
        "body": "Consider using a context manager here to handle resource cleanup."
      }
    ]
  }
  ```
- **Curl Example**:
  ```bash
  curl -L \
    -X POST \
    -H "Accept: application/vnd.github+json" \
    -H "Authorization: Bearer $GITHUB_PAT" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    https://api.github.com/repos/owner/repo/pulls/42/reviews \
    -d '{
      "body": "Thorough analysis completed. Please address the highlighted items.",
      "event": "COMMENT"
    }'
  ```

### D. Submit Actionable Suggestion Comments
Whenever possible, try to make your code suggestions directly actionable by formatting them as standard GitHub suggestions. This allows the author of the pull request to apply your recommended changes with a single click.

To do this, use a block code syntax with `suggestion` as the language specifier in the comment body.

- **HTTP Method**: `POST`
- **URL**: `https://api.github.com/repos/{owner}/{repo}/pulls/{pull_number}/comments`
- **Payload Structure**:
  ```json
  {
    "body": "```suggestion\nconsole.log(\"Fixing this line!\");\n```",
    "path": "index.js",
    "commit_id": "YOUR_LATEST_COMMIT_SHA",
    "line": 15,
    "side": "RIGHT"
  }
  ```
- **Curl Example**:
  ```bash
  curl -X POST \
    -H "Authorization: Bearer YOUR_GITHUB_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    https://api.github.com/repos/YOUR_OWNER/YOUR_REPO/pulls/YOUR_PR_NUMBER/comments \
    -d '{
      "body": "```suggestion\nconsole.log(\"Fixing this line!\");\n```",
      "path": "index.js",
      "commit_id": "YOUR_LATEST_COMMIT_SHA",
      "line": 15,
      "side": "RIGHT"
    }'
  ```

Always prioritize using this actionable suggestion pattern to improve developer experience and cycle time.

---

## 3. Automation Implementation in Python

To automate reviews natively without installing extra system CLIs, use the following template utilizing Python's built-in libraries (or lightweight dependencies like `urllib` or `requests`):

```python
import json
import urllib.request
import os

def github_request(url, method="GET", payload=None):
    pat = os.getenv("GITHUB_PAT")
    if not pat:
        raise ValueError("Missing GITHUB_PAT environment variable.")
        
    headers = {
        "Authorization": f"Bearer {pat}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Antigravity-CodeReviewer"
    }
    
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
        
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    
    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code}: {e.read().decode('utf-8')}")
        raise
```

---

## 4. Pre-built Helper Scripts

To avoid writing custom one-off scripts during execution, use the pre-built CLI helper script in `scripts/submit_review.py`:

```bash
python3 scripts/submit_review.py --repo "owner/repo" --pr 42 --commit "SHA" --body "Review summary" --comments-json '[...]'
```

