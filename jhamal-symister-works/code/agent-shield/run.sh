# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/bin/sh
# Agent Shield launcher (own-device only)
cd "$(dirname "$0")"
PYTHONPATH=. exec python3 -m agent_shield "$@"
