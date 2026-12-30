# Publishing + task workflows

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister.
- `workflows/publish-works.yml` — on works push: secret scan, works
  index, GitHub Pages deploy.
- `workflows/finish-tasks.yml` — Python compile + selftests, Elixir
  Radio Shield selftest.

## Install (one tap, because GitHub blocks the integration from
## writing .github/workflows)
Copy both files into `.github/workflows/` in the-safe-huse via the
GitHub web UI (Add file -> Upload files), or in a local clone:
```sh
cp workflows/*.yml .github/workflows/
git add .github/workflows && git commit -m "Add publishing and task workflows" && git push
```
Then disable the 115 template workflows: Settings -> Actions ->
General -> Disable actions for templates, or keep Actions on and
disable each template workflow in the Actions tab.
