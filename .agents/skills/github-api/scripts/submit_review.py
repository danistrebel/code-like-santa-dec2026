#!/usr/bin/env python3
"""
Submit a Pull Request Review via GitHub REST API v3.
Usage:
  python3 submit_review.py --repo owner/repo --pr PR_NUMBER --commit COMMIT_SHA --body "Summary" --event COMMENT --comments-json '[{"path": "file.js", "line": 10, "body": "comment"}]'
  OR using a payload JSON file:
  python3 submit_review.py --repo owner/repo --pr PR_NUMBER --payload payload.json
"""
import sys
import os
import json
import argparse
import urllib.request
import urllib.error

def submit_review(repo, pr_number, payload):
    pat = os.getenv("GITHUB_PAT") or os.getenv("GITHUB_TOKEN")
    if not pat:
        raise ValueError("Missing GITHUB_PAT or GITHUB_TOKEN environment variable.")
    
    url = f"https://api.github.com/repos/{repo}/pulls/{pr_number}/reviews"
    headers = {
        "Authorization": f"Bearer {pat}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Antigravity-CodeReviewer",
        "Content-Type": "application/json"
    }
    
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    
    try:
        with urllib.request.urlopen(req) as response:
            res = json.loads(response.read().decode("utf-8"))
            print(f"Successfully submitted review! Review ID: {res.get('id')}")
            return res
    except urllib.error.HTTPError as e:
        print(f"HTTP Error {e.code}: {e.read().decode('utf-8')}")
        sys.exit(1)

def main():
    parser = argparse.ArgumentParser(description="Submit GitHub PR Review")
    parser.add_argument("--repo", required=True, help="Repository in 'owner/repo' format")
    parser.add_argument("--pr", type=int, required=True, help="Pull Request number")
    parser.add_argument("--commit", help="Head commit SHA")
    parser.add_argument("--body", help="General review summary body")
    parser.add_argument("--event", default="COMMENT", choices=["APPROVE", "REQUEST_CHANGES", "COMMENT"], help="Review event type")
    parser.add_argument("--comments-json", help="JSON string of inline comments")
    parser.add_argument("--payload", help="Path to JSON file containing complete payload")

    args = parser.parse_args()

    if args.payload:
        with open(args.payload, "r", encoding="utf-8") as f:
            payload = json.load(f)
    else:
        if not args.commit:
            parser.error("--commit is required when --payload is not provided.")
        payload = {
            "commit_id": args.commit,
            "body": args.body or "",
            "event": args.event,
            "comments": json.loads(args.comments_json) if args.comments_json else []
        }

    submit_review(args.repo, args.pr, payload)

if __name__ == "__main__":
    main()
