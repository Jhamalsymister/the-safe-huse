#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""GitHub Plugin Telemetry Sync for Folio Corporate Dashboards.

Queries the GitHub REST API for repository metadata, language composition,
releases, and contributors, and outputs a Folio-compatible JSON payload.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


def github_get(url: str, token: str | None = None) -> Any:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.netloc != "api.github.com":
        raise ValueError("Folio GitHub sync only requests https://api.github.com")
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Folio-Corporate-Plugin-Sync/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(url, headers=headers)
    with urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_github_payload(repo: str, token: str | None = None) -> dict[str, Any]:
    base = f"https://api.github.com/repos/{repo}"
    meta = github_get(base, token)
    languages = github_get(f"{base}/languages", token)
    releases = github_get(f"{base}/releases?per_page=7", token)
    contributors = github_get(f"{base}/contributors?per_page=20", token)

    total_bytes = max(1, sum(languages.values()))
    lang_items = list(languages.items())[:4]
    other_bytes = sum(v for _, v in list(languages.items())[4:])
    palette = [
        ("var(--violet)", "var(--on-violet)"),
        ("var(--vermilion)", "var(--on-vermilion)"),
        ("var(--magenta)", "var(--on-magenta)"),
        ("var(--ink)", "var(--paper)"),
    ]
    stack_items = []
    for idx, (lang, bcount) in enumerate(lang_items):
        pct = max(1, round((bcount / total_bytes) * 100))
        color, text_col = palette[idx % len(palette)]
        stack_items.append(
            {"name": lang, "value": pct, "color": color, "text": text_col}
        )
    if other_bytes > 0:
        stack_items.append(
            {
                "name": "Other",
                "value": max(1, round((other_bytes / total_bytes) * 100)),
                "color": "var(--neutral-data)",
                "text": "var(--ink)",
            }
        )

    events = []
    for idx, rel in enumerate(reversed(releases[:7])):
        pub = (rel.get("published_at") or "2026-01-01")[:10]
        yr, mo, _ = pub.split("-")
        pos = int(yr) + (int(mo) - 1) / 12.0
        tag = rel.get("tag_name") or f"v{idx + 1}.0"
        events.append(
            {
                "id": f"rel-{idx}",
                "pos": round(pos, 3),
                "date": pub,
                "short": tag[:18],
                "title": rel.get("name") or f"Release {tag}",
                "summary": (rel.get("body") or "Production release published on GitHub.")[:220],
                "why": f"Published by {(rel.get('author') or {}).get('login', 'maintainer')} on GitHub.",
            }
        )

    total_contrib = max(1, sum(c.get("contributions", 0) for c in contributors))
    return {
        "schemaVersion": "1.0",
        "source": f"GitHub REST API ({repo})",
        "corporateMeta": {
            "company": meta.get("owner", {}).get("login", repo.split("/")[0]),
            "title": f"{meta.get('name', repo)} Engineering Telemetry",
            "year": "GitHub Live",
            "classification": f"GitHub Plugin Sync · {meta.get('full_name', repo)}",
            "kpis": [
                {
                    "value": meta.get("stargazers_count", 0),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "",
                    "caption": f"GitHub stars on {repo}",
                },
                {
                    "value": meta.get("forks_count", 0),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "",
                    "caption": "repository forks across contributor network",
                },
                {
                    "value": meta.get("open_issues_count", 0),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "",
                    "caption": "active open issues and pull requests",
                },
                {
                    "value": len(contributors),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "+",
                    "caption": f"top contributors ({total_contrib:,} commits sampled)",
                },
            ],
        },
        "dataPatch": {
            "sampleFunction": stack_items or None,
            "regulationEvents": events or None,
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync GitHub repo telemetry to Folio JSON.")
    parser.add_argument("--repo", required=True, help="GitHub owner/repo (e.g. vercel/next.js)")
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).parent / "output" / "github_pulse.json",
    )
    args = parser.parse_args()
    token = os.environ.get("GITHUB_TOKEN")
    try:
        payload = build_github_payload(args.repo, token=token)
    except HTTPError as exc:
        raise SystemExit(f"GitHub API request failed ({exc.code}): {exc.reason}") from exc

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Synced GitHub plugin payload for {args.repo} -> {args.out}")


if __name__ == "__main__":
    main()
