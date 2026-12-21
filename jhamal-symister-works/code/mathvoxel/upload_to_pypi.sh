# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env bash
# Upload MathVoxel 0.1.0 to PyPI. Run only after Jay saves a PyPI API token
# in the Secure Vault; the token is injected as TWINE_PASSWORD at run time
# and is never written to disk by this script.
set -euo pipefail
cd "$(dirname "$0")"
# Dedicated upload venv: twine 7 needs packaging>=26.1, but the main venv's
# lightning (sprezzature audio stack) pins packaging<25, so uploads run here.
PY="$HOME/workspace/python/venv-pypi-upload/bin/python"
BIN="$HOME/workspace/python/venv-pypi-upload/bin"

if [ -z "${TWINE_PASSWORD:-}" ]; then
  echo "TWINE_PASSWORD is not set. Inject the PyPI token from the Secure Vault first." >&2
  exit 1
fi
export TWINE_USERNAME="__token__"

"$BIN/dist-precheck" dist/*
"$BIN/twine" check dist/*
"$BIN/twine" upload --non-interactive dist/*

echo "Verifying mathvoxel is live on PyPI..."
"$PY" - <<'EOF'
import json, time, urllib.request
for attempt in range(12):
    try:
        with urllib.request.urlopen("https://pypi.org/pypi/mathvoxel/json", timeout=15) as r:
            data = json.load(r)
        print("LIVE:", data["info"]["name"], data["info"]["version"])
        print("URL: https://pypi.org/project/mathvoxel/")
        break
    except Exception as e:
        print(f"not visible yet ({e}); retrying...")
        time.sleep(10)
else:
    raise SystemExit("Upload reported success but PyPI JSON not visible after 2 minutes; check manually.")
EOF
