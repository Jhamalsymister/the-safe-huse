# uv Project Manager

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. A project manager on top of Astral's **uv**
(astral-sh/uv, official PyPI package `uv` 0.14.0): discover every
`pyproject.toml` project, `uv sync` environments, `uv run` commands,
audit outdated packages, report lock/venv health at a glance, and create
or check local directories and files without clobbering existing files.

```sh
pip install uv
python3 uvpm.py status ~/workspace
python3 uvpm.py discover ~/workspace
python3 uvpm.py sync path/to/project
python3 uvpm.py run path/to/project -- python -m pytest
python3 uvpm.py outdated path/to/project
python3 uvpm.py ensure-dir path/to/project
python3 uvpm.py exists path/to/project path/to/project/uv.lock
python3 uvpm.py selftest
```

Personal workflow diagram: `personal-swimlane.md`.

Upstream note: astral-sh/uv is Astral's repository — nobody pushes to it
directly. Contributions go fork -> branch -> pull request. This manager
lives in Jay's works collection and wraps the official CLI without
modifying it. Licence: GNU GPL v2.0 (manager); uv itself is MIT/Apache-2.0
by Astral, credited to its makers. Copyright (C) 2026 Jhamal Symister.
