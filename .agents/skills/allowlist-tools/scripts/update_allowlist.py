#!/usr/bin/env python3
"""
Helper script to manage Antigravity project permission allowlists in ~/.gemini/config/projects/.

Supports allowlisting default tool sets by use case (all, chrome-devtools, github)
or adding/removing individual permission strings while preserving existing project settings.
"""

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple


USE_CASE_PRESETS: Dict[str, List[str]] = {
    "chrome-devtools": [
        "mcp(chrome-devtools/resize_page)",
        "mcp(chrome-devtools/navigate_page)",
        "mcp(chrome-devtools/wait_for)",
        "mcp(chrome-devtools/take_snapshot)",
        "mcp(chrome-devtools/take_screenshot)",
        "mcp(chrome-devtools/click)",
        "mcp(chrome-devtools/evaluate_script)",
        "mcp(chrome-devtools/list_pages)",
        "mcp(chrome-devtools/fill)",
    ],
    "github": [
        "mcp(github-docker/list_issues)",
        "mcp(github-docker/issue_read)",
        "mcp(github-docker/list_pull_requests)",
    ],
}

# Aliases for convenience
USE_CASE_ALIASES: Dict[str, str] = {
    "chrome": "chrome-devtools",
    "devtools": "chrome-devtools",
    "chrome-devtools": "chrome-devtools",
    "browser": "chrome-devtools",
    "github": "github",
    "github-docker": "github",
    "gh": "github",
}


def extract_uris_from_project(data: dict) -> List[str]:
    """Extract all folderUri strings from a project JSON configuration."""
    uris: List[str] = []
    proj_res = data.get("projectResources", {}).get("resources", [])
    for res in proj_res:
        if "gitFolder" in res and "folderUri" in res["gitFolder"]:
            uris.append(res["gitFolder"]["folderUri"])
        elif "folderUri" in res:
            uris.append(res["folderUri"])

    envs = data.get("environments", {}).get("environments", [])
    for env in envs:
        env_res = env.get("resources", {}).get("resources", [])
        for res in env_res:
            if "gitFolder" in res and "folderUri" in res["gitFolder"]:
                uris.append(res["gitFolder"]["folderUri"])
            elif "folderUri" in res:
                uris.append(res["folderUri"])
    return uris


def uri_to_path(uri: str) -> Optional[Path]:
    if uri.startswith("file://"):
        return Path(uri[len("file://") :]).resolve()
    return None


def find_project_file(
    projects_dir: Path,
    workspace_path: Optional[Path] = None,
    project_query: Optional[str] = None,
) -> Tuple[Path, dict]:
    """Locate the matching project JSON file in ~/.gemini/config/projects."""
    if not projects_dir.is_dir():
        raise FileNotFoundError(f"Projects directory not found: {projects_dir}")

    json_files = sorted(projects_dir.glob("*.json"))
    if not json_files:
        raise FileNotFoundError(f"No project JSON files found in {projects_dir}")

    # 1. If explicit project ID, filename, or name is provided
    if project_query:
        for jf in json_files:
            try:
                data = json.loads(jf.read_text(encoding="utf-8"))
            except Exception:
                continue
            if (
                jf.stem == project_query
                or jf.name == project_query
                or data.get("id") == project_query
                or data.get("name", "").lower() == project_query.lower()
            ):
                return jf, data
        raise ValueError(
            f"No project matching '{project_query}' found in {projects_dir}"
        )

    # 2. Match by workspace path (exact match first, then closest parent folder)
    target_path = (workspace_path or Path.cwd()).resolve()
    exact_matches: List[Tuple[Path, dict]] = []
    parent_matches: List[Tuple[int, Path, dict]] = []

    for jf in json_files:
        try:
            data = json.loads(jf.read_text(encoding="utf-8"))
        except Exception:
            continue

        uris = extract_uris_from_project(data)
        for uri in uris:
            p = uri_to_path(uri)
            if not p:
                continue
            if p == target_path:
                exact_matches.append((jf, data))
            elif p in target_path.parents:
                # Track depth of parent path so we pick the most specific parent
                parent_matches.append((len(p.parts), jf, data))

    if exact_matches:
        return exact_matches[0]

    if parent_matches:
        parent_matches.sort(key=lambda item: item[0], reverse=True)
        _, jf, data = parent_matches[0]
        return jf, data

    raise ValueError(
        f"Could not find a project in {projects_dir} matching workspace '{target_path}'. "
        "Use --project <name-or-id> or --workspace <path> to specify one."
    )


def resolve_permissions(use_cases: List[str], extra_add: List[str]) -> List[str]:
    """Resolve the list of permissions to allowlist from use-case names and custom additions."""
    permissions: List[str] = []

    if not use_cases:
        use_cases = ["all"]

    expanded_cases: List[str] = []
    for uc in use_cases:
        for part in uc.split(","):
            part = part.strip().lower()
            if part:
                expanded_cases.append(part)

    for uc in expanded_cases:
        if uc == "none":
            continue
        elif uc in ("all", "default"):
            for preset_list in USE_CASE_PRESETS.values():
                for item in preset_list:
                    if item not in permissions:
                        permissions.append(item)
        elif uc in USE_CASE_ALIASES:
            canonical = USE_CASE_ALIASES[uc]
            for item in USE_CASE_PRESETS[canonical]:
                if item not in permissions:
                    permissions.append(item)
        else:
            valid = ", ".join(["all", "none"] + sorted(USE_CASE_PRESETS.keys()))
            raise ValueError(f"Unknown use case '{uc}'. Valid options: {valid}")

    for item in extra_add:
        item = item.strip()
        if item and item not in permissions:
            permissions.append(item)

    return permissions


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Edit Antigravity project allowlisted skills/tools in ~/.gemini/config/projects/"
    )
    parser.add_argument(
        "--projects-dir",
        type=Path,
        default=Path.home() / ".gemini" / "config" / "projects",
        help="Path to ~/.gemini/config/projects directory",
    )
    parser.add_argument(
        "--workspace",
        type=Path,
        default=None,
        help="Workspace directory path to match (defaults to current working directory)",
    )
    parser.add_argument(
        "--project",
        type=str,
        default=None,
        help="Project name or ID in ~/.gemini/config/projects to target directly",
    )
    parser.add_argument(
        "--use-case",
        "-u",
        action="append",
        default=[],
        help="Use case preset(s) to allowlist: 'all' (default), 'chrome-devtools', 'github', or 'none'",
    )
    parser.add_argument(
        "--add",
        "-a",
        action="append",
        default=[],
        help="Additional individual permission string to allowlist (e.g. 'mcp(server/tool)')",
    )
    parser.add_argument(
        "--remove",
        "-r",
        action="append",
        default=[],
        help="Permission string to remove from the allowlist",
    )
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Replace the existing allowlist completely instead of merging",
    )
    parser.add_argument(
        "--list",
        "-l",
        action="store_true",
        help="List current allowlisted permissions for the matched project without modifying",
    )
    parser.add_argument(
        "--list-projects",
        action="store_true",
        help="List all available projects in ~/.gemini/config/projects",
    )

    args = parser.parse_args()

    if args.list_projects:
        if not args.projects_dir.is_dir():
            print(f"No directory at {args.projects_dir}", file=sys.stderr)
            return 1
        for jf in sorted(args.projects_dir.glob("*.json")):
            try:
                data = json.loads(jf.read_text(encoding="utf-8"))
                uris = extract_uris_from_project(data)
                allow = (
                    data.get("permissionGrants", {})
                    .get("permissionGrants", {})
                    .get("allow", [])
                )
                print(
                    f"- {data.get('name', '<unnamed>')} (id: {data.get('id', jf.stem)}, file: {jf.name})"
                )
                for u in uris:
                    print(f"    uri: {u}")
                print(f"    allowed items: {len(allow)}")
            except Exception as exc:
                print(f"- {jf.name}: error reading ({exc})")
        return 0

    try:
        project_file, project_data = find_project_file(
            args.projects_dir, workspace_path=args.workspace, project_query=args.project
        )
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    proj_name = project_data.get("name", project_file.stem)
    proj_id = project_data.get("id", project_file.stem)

    # Ensure nested structure exists
    if "permissionGrants" not in project_data or not isinstance(
        project_data["permissionGrants"], dict
    ):
        project_data["permissionGrants"] = {}
    if "permissionGrants" not in project_data["permissionGrants"] or not isinstance(
        project_data["permissionGrants"]["permissionGrants"], dict
    ):
        project_data["permissionGrants"]["permissionGrants"] = {}

    current_allow: List[str] = list(
        project_data["permissionGrants"]["permissionGrants"].get("allow", [])
    )

    if args.list:
        print(f"Project: {proj_name} ({proj_id})")
        print(f"File:    {project_file}")
        print("Allowed permissions:")
        if not current_allow:
            print("  (none)")
        else:
            for item in current_allow:
                print(f"  - {item}")
        return 0

    try:
        to_add = resolve_permissions(args.use_case, args.add)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    if args.replace:
        updated_allow = []
    else:
        updated_allow = list(current_allow)

    added_items: List[str] = []
    for item in to_add:
        if item not in updated_allow:
            updated_allow.append(item)
            added_items.append(item)

    removed_items: List[str] = []
    for item in args.remove:
        if item in updated_allow:
            updated_allow = [x for x in updated_allow if x != item]
            removed_items.append(item)

    project_data["permissionGrants"]["permissionGrants"]["allow"] = updated_allow
    project_file.write_text(json.dumps(project_data, indent=2) + "\n", encoding="utf-8")

    print(f"Updated project '{proj_name}' ({project_file}):")
    if added_items:
        print(f"  Added ({len(added_items)}):")
        for item in added_items:
            print(f"    + {item}")
    if removed_items:
        print(f"  Removed ({len(removed_items)}):")
        for item in removed_items:
            print(f"    - {item}")
    if not added_items and not removed_items:
        print("  No changes needed (all requested permissions already present).")

    print(f"  Total allowlisted permissions: {len(updated_allow)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
