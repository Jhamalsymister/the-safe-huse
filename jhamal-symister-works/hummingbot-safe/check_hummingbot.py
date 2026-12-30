#!/usr/bin/env python3
"""Safe install check: imports Hummingbot, prints version. No keys, no trading."""
import importlib.metadata as md
import hummingbot  # noqa: F401
print("hummingbot", md.version("hummingbot"), "import OK - paper trading only, no keys configured")
