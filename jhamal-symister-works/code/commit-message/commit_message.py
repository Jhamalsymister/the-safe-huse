# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Commit message parser and validator returning structured answers.

Parses conventional-commit-style messages and returns a deterministic,
structured result (type, scope, subject, body, footer, breaking flag,
validity, errors, warnings) suitable for programmatic consumption.
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass, field
from typing import Optional

# Conventional commit types (extensible).
VALID_TYPES = {
    "build",
    "chore",
    "ci",
    "docs",
    "feat",
    "fix",
    "perf",
    "refactor",
    "revert",
    "style",
    "test",
}

# Breaking-change markers.
BREAKING_MARKERS = ("BREAKING CHANGE:", "BREAKING-CHANGE:")


@dataclass
class CommitMessage:
    """Structured representation of a parsed commit message."""

    raw: str
    type: Optional[str] = None
    scope: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    footer: Optional[str] = None
    breaking: bool = False
    valid: bool = False
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "type": self.type,
            "scope": self.scope,
            "subject": self.subject,
            "body": self.body,
            "footer": self.footer,
            "breaking": self.breaking,
            "valid": self.valid,
            "errors": self.errors,
            "warnings": self.warnings,
        }


_HEADER_RE = re.compile(
    r"^(?P<type>[a-z]+)(\((?P<scope>[^)]+)\))?!?: (?P<subject>.+)$"
)


def parse_commit_message(message: str) -> CommitMessage:
    """Parse a commit message into a structured CommitMessage.

    Returns a CommitMessage with populated fields, validity flag, and any
    validation errors/warnings. Never raises for malformed input.
    """
    result = CommitMessage(raw=message)

    lines = message.split("\n")
    if not lines or not lines[0].strip():
        result.errors.append("empty commit message")
        return result

    header = lines[0]
    match = _HEADER_RE.match(header)
    if not match:
        result.errors.append(
            "header must match '<type>(<scope>): <subject>' or '<type>: <subject>'"
        )
        # Still try to extract a leading type for best-effort structure.
        leading = header.split(":", 1)[0].strip()
        if leading:
            result.type = leading
        return result

    result.type = match.group("type")
    result.scope = match.group("scope")
    result.subject = match.group("subject")

    if result.type not in VALID_TYPES:
        result.errors.append(f"unknown commit type '{result.type}'")

    if len(result.subject) > 100:
        result.warnings.append(
            f"subject is {len(result.subject)} chars (max 100 recommended)"
        )
    if result.subject and result.subject[0].isupper():
        result.warnings.append("subject should not start with an uppercase letter")
    if result.subject and result.subject.endswith("."):
        result.warnings.append("subject should not end with a period")

    # Body + footer.
    remainder = "\n".join(lines[1:]).strip()
    if remainder:
        # Detect BREAKING CHANGE footer marker.
        for marker in BREAKING_MARKERS:
            if marker in remainder:
                result.breaking = True
                break

        # Split body from footer (footer starts after first blank line).
        parts = remainder.split("\n\n", 1)
        result.body = parts[0].strip() or None
        if len(parts) > 1:
            result.footer = parts[1].strip() or None

    result.valid = not result.errors
    return result


def validate_commit_message(message: str) -> dict:
    """Validate a commit message and return a structured answer dict."""
    return parse_commit_message(message).to_dict()


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(
            '{"valid": false, "errors": ["usage: commit_message.py <message-file>"]}'
        )
        return 2

    path = argv[1]
    try:
        with open(path, "r", encoding="utf-8") as fh:
            message = fh.read()
    except OSError as exc:
        print(
            '{"valid": false, "errors": ["cannot read %s: %s"]}' % (path, exc)
        )
        return 1

    result = validate_commit_message(message)
    import json

    print(json.dumps(result, indent=2))
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
