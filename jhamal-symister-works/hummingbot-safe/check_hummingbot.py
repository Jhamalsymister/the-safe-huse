#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
# Hummingbot itself is Apache-2.0 software from the Hummingbot Foundation.
"""Safe install check: imports Hummingbot, prints version. No keys, no trading."""
import importlib.metadata as md
import hummingbot  # noqa: F401
print("hummingbot", md.version("hummingbot"), "import OK - paper trading only, no keys configured")
