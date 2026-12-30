#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Read-only probe for a KMTronic LAN relay board. Toggles NOTHING.
Usage: python3 probe-kmtronic.py 192.168.1.199 [port]
"""
import sys, urllib.request
host = sys.argv[1] if len(sys.argv) > 1 else "192.168.1.199"
port = sys.argv[2] if len(sys.argv) > 2 else "80"
for path in ("/relays.cgi", "/"):
    url = f"http://{host}:{port}{path}"
    try:
        with urllib.request.urlopen(url, timeout=5) as r:
            body = r.read(500).decode(errors="replace")
        print(f"OK  {url} -> {r.status}\n{body[:300]}")
        break
    except Exception as e:
        print(f"FAIL {url}: {e}")
else:
    print("Board not answering. Check power, cable, IP (router DHCP list), same subnet.")
    sys.exit(1)
print("Probe only — no relay was switched. Safe next test: ant_switch.py g (ground all).")
