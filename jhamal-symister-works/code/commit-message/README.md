# Commit Message Parser

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0 (see LICENSE).

A small Python tool that parses a conventional commit message and prints a structured JSON result: type, scope, subject, body, footer, breaking-change flag, validity, errors, and warnings.

It reads a local message file. It does not talk to a git remote or a hosting API.

## Run

```bash
python3 commit_message.py path/to/message.txt
```

Drawn by Jhamal Symister.
