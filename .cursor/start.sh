#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

set -euo pipefail
[ ! -d '/agent/repos/the-safe-huse' ] || cd '/agent/repos/the-safe-huse' || exit $?
cd "$(dirname "$0")/.."

ROOT="$(pwd)"

bash "$ROOT/.cursor/create-secrets.sh" >/dev/null

start_session() {
  local name="$1"
  local command="$2"
  if ! tmux has-session -t "=$name" 2>/dev/null; then
    tmux new-session -d -s "$name" -c "$ROOT" -- bash -lc "$command"
  fi
}

start_session folio "npm run dev --prefix jhamal-symister-works/apps/folio"
start_session geminisland "bash .cursor/run-geminisland.sh"
start_session flashwise "python3 -m http.server 8088 --bind 0.0.0.0 --directory jhamal-symister-works/flashwise"
start_session world "python3 -m http.server 8089 --bind 0.0.0.0 --directory jhamal-symister-works/apps/world-builder"

if [ -n "${DISPLAY:-}" ]; then
  start_session house "python3 michaels_house_game.py"
  start_session freq "python3 frequency_analyzer_no_audio.py"
fi
