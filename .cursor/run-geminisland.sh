#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# Load gitignored local secrets, then start GeminIsland.
# tmux sessions do not inherit secrets exported by start.sh.
set -euo pipefail
[ ! -d '/agent/repos/the-safe-huse' ] || cd '/agent/repos/the-safe-huse' || exit $?
cd "$(dirname "$0")/.."

ENV_FILE="jhamal-symister-works/apps/geminisland/.env"
if [ -f "$ENV_FILE" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
      ''|\#*) continue ;;
    esac
    key="${line%%=*}"
    value="${line#*=}"
    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"
    if [ "${#value}" -ge 2 ]; then
      case "$value" in
        \"*\") value="${value#\"}"; value="${value%\"}" ;;
        \'*\') value="${value#\'}"; value="${value%\'}" ;;
      esac
    fi
    case "$key" in
      GEMINI_API_KEY|CREATOR_HMAC_SECRET)
        export "$key=$value"
        ;;
    esac
  done < "$ENV_FILE"
fi

# The environment start path keeps GeminIsland on 3001, even if the login shell sets PORT.
export PORT=3001
exec npm run dev --prefix jhamal-symister-works/apps/geminisland
