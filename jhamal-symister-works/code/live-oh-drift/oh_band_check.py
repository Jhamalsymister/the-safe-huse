# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""Check whether CAMRAS Dwingeloo WebSDR currently has a live band covering
a hydroxyl (OH) line. Real public data only (CAMRAS public bandinfo.js).

Prints one line:
  OH_LIVE <band name> <line MHz> ...   (first detection of a session)
  OH_STILL_LIVE ...                    (same session already alerted)
  OH_SESSION_ENDED ...                 (was live, now gone)
  NO_OH_BAND bands=<n> top=<name> <high MHz>
State is kept in oh_watch_state.json next to this script so alerts fire
once per session.
"""
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent
STATE = OUT / "oh_watch_state.json"
OH = [1612.231, 1665.402, 1667.359, 1720.530]
UA = {"User-Agent": "Muse Research (Jay Symister) jhamalsymister@muse.ai"}


def bands():
    req = urllib.request.Request("http://websdr.camras.nl:8901/tmp/bandinfo.js", headers=UA)
    js = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    out = []
    for m in re.finditer(r"centerfreq:\s*([\d.]+),\s*samplerate:\s*([\d.]+).*?name:\s*'([^']+)'", js, re.S):
        c, s, n = float(m.group(1)), float(m.group(2)), m.group(3)
        out.append({"name": n, "low_mhz": (c - s / 2) / 1000, "high_mhz": (c + s / 2) / 1000})
    return out


def main():
    now = datetime.now(timezone.utc).isoformat()
    try:
        bs = bands()
    except Exception as e:
        print(f"CHECK_FAILED {type(e).__name__}: {e}")
        return 1
    hits = []
    for b in bs:
        for f in OH:
            if b["low_mhz"] <= f <= b["high_mhz"]:
                hits.append({"band": b["name"], "line_mhz": f,
                             "low_mhz": b["low_mhz"], "high_mhz": b["high_mhz"]})
    state = {}
    if STATE.exists():
        try:
            state = json.loads(STATE.read_text())
        except Exception:
            state = {}
    was_live = bool(state.get("live"))
    top = max(bs, key=lambda b: b["high_mhz"]) if bs else {"name": "none", "high_mhz": 0}
    if hits and not was_live:
        state = {"live": True, "since_utc": now, "hits": hits, "alerted": True}
        STATE.write_text(json.dumps(state, indent=2))
        desc = "; ".join(f"{h['band']} covers {h['line_mhz']} MHz ({h['low_mhz']:.3f}-{h['high_mhz']:.3f} MHz)" for h in hits)
        print(f"OH_LIVE {desc} since {now}")
    elif hits and was_live:
        state["last_seen_utc"] = now
        state["hits"] = hits
        STATE.write_text(json.dumps(state, indent=2))
        print(f"OH_STILL_LIVE since {state.get('since_utc')}")
    elif was_live and not hits:
        state = {"live": False, "ended_utc": now, "last_hits": state.get("hits")}
        STATE.write_text(json.dumps(state, indent=2))
        print(f"OH_SESSION_ENDED at {now}")
    else:
        STATE.write_text(json.dumps({"live": False, "last_check_utc": now,
                                      "bands": len(bs), "top_band": top}, indent=2))
        print(f"NO_OH_BAND bands={len(bs)} top={top['name']} {top['high_mhz']:.3f}MHz")
    return 0


if __name__ == "__main__":
    sys.exit(main())
