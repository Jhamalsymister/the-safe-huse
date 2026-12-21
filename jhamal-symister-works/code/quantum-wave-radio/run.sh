# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env bash
# Quantum Wave Radio — start the Elixir/OTP server (receive-only).
# Panel: http://127.0.0.1:8075/   (override with QWR_PORT=9000 ./run.sh)
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/workspace/tools/otp/bin:$HOME/workspace/tools/elixir/bin:$PATH"
export ELIXIR_ERL_OPTIONS="${ELIXIR_ERL_OPTIONS:-+fnu}"
export QWR_PORT="${QWR_PORT:-8075}"
echo "Quantum Wave Radio (receive-only) on http://127.0.0.1:${QWR_PORT}/"
exec mix run --no-halt
