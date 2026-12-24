#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
set -euo pipefail
[ ! -d '/agent/repos/the-safe-huse' ] || cd '/agent/repos/the-safe-huse' || exit $?
cd "$(dirname "$0")/.."

ROOT="$(pwd)"

start_session() {
  local name="$1"
  local command="$2"
  if ! tmux has-session -t "=$name" 2>/dev/null; then
    tmux new-session -d -s "$name" -c "$ROOT" -- bash -lc "$command"
  fi
}

if [ -n "${FIREBASE_API_KEY:-}" ] && [ -n "${FIREBASE_AUTH_DOMAIN:-}" ] && [ -n "${FIREBASE_PROJECT_ID:-}" ] && [ -n "${FIREBASE_APP_ID:-}" ]; then
  /usr/bin/python3 - <<'PY'
import json
import os
from pathlib import Path

Path("jhamal-symister-works/apps/geminisland/firebase-applet-config.json").write_text(
    json.dumps(
        {
            "projectId": os.environ["FIREBASE_PROJECT_ID"],
            "appId": os.environ["FIREBASE_APP_ID"],
            "apiKey": os.environ["FIREBASE_API_KEY"],
            "authDomain": os.environ["FIREBASE_AUTH_DOMAIN"],
            "storageBucket": os.environ.get("FIREBASE_STORAGE_BUCKET", ""),
            "messagingSenderId": os.environ.get("FIREBASE_MESSAGING_SENDER_ID", ""),
            "measurementId": os.environ.get("FIREBASE_MEASUREMENT_ID", ""),
            "oAuthClientId": os.environ.get("FIREBASE_OAUTH_CLIENT_ID", ""),
            "recaptchaSiteKey": os.environ.get("FIREBASE_RECAPTCHA_SITE_KEY", ""),
        },
        indent=2,
    )
    + "\n"
)
PY
fi

start_session folio "npm run dev --prefix jhamal-symister-works/apps/folio"
start_session geminisland "PORT=3001 npm run dev --prefix jhamal-symister-works/apps/geminisland"
start_session flashwise "python3 -m http.server 8088 --bind 0.0.0.0 --directory jhamal-symister-works/flashwise"
start_session world "python3 -m http.server 8089 --bind 0.0.0.0 --directory jhamal-symister-works/apps/world-builder"

if [ -n "${DISPLAY:-}" ]; then
  start_session house "python3 michaels_house_game.py"
  start_session freq "python3 frequency_analyzer_no_audio.py"
fi
