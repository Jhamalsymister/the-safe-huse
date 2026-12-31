# Publishing + task workflows — fixed pack (Dec. 30, 2026)

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

The `workflows/publish-works.yml` source copy matches the owner-installed Pages workflow, including the Node 24 action versions, and keeps the copyright stamp. These files stay in this folder; this collection does not rewrite `.github/workflows/`.

Drawn by Jhamal Symister. Fixes over the first version:
- Install steps no longer tell you to disable Actions entirely —
  that would switch these two workflows off too.
- Finish-tasks now actually fails when Python does not compile
  (the first version swallowed every error and always went green).
- Publish-works adds the Pages environment + configure step, and a
  secret scan that reports the matching lines before failing.

## Install (your tap, because GitHub blocks the integration from
## writing .github/workflows)
1. Keep Actions ON: repo Settings -> Actions -> General ->
   "Allow all actions" (do NOT pick "Disable actions").
2. Upload both YAML files into `.github/workflows/` in the-safe-huse
   via the GitHub web UI (Add file -> Upload files), or in a local clone:
   ```sh
   cp workflows/*.yml .github/workflows/
   git add .github/workflows && git commit -m "Add publishing and task workflows" && git push
   ```
3. For the Pages publish to work: Settings -> Pages ->
   Build and deployment -> Source: "GitHub Actions".
4. Silence the 115 template workflows one by one (Actions tab ->
   each template workflow -> ... -> Disable workflow), or delete
   their files from `.github/workflows/`. Leave "Publish works"
   and "Finish tasks" enabled.
