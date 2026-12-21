# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env bash
# Run the Natural Telescope (Elixir). Install Elixir first if needed:
#   sudo apt install elixir   (or use asdf/mise)
set -e
cd "$(dirname "$0")"
command -v elixir >/dev/null || { echo "Elixir not found. Install: sudo apt install elixir"; exit 1; }
ELIXIR_ERL_OPTIONS="+fnu" elixir natural_telescope.exs "$@"
