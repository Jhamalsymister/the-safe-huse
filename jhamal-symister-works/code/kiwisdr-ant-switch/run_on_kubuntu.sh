# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env bash
# Start the KiwiSDR antenna switch controller on Kubuntu and print the
# exact URLs to use. Mock backend by default (no hardware touched);
# edit antennas.json "backend" when real relays are wired.
set -euo pipefail
cd "$(dirname "$0")"

command -v python3 >/dev/null || { echo "python3 not found"; exit 1; }

echo "== Self-tests (mock backend, no hardware) =="
python3 test_ant_switch.py >/dev/null 2>&1 && echo "unit tests: OK"
python3 test_http_panel.py | tail -1

echo
echo "== Controller starting on http://127.0.0.1:8074/ =="
echo "Same-device use (browser + controller on this machine):"
echo "  Open SDR Frequency Receiver, Antenna Switch panel,"
echo "  Controller URL: http://127.0.0.1:8074  -> Connect/Test."
echo "  Chrome may ask for Local Network Access permission: allow it."
echo
echo "Phone / other-device use (controller on your LAN):"
echo "  A plain http://192.168.x.x address is blocked by browsers as"
echo "  mixed content from the HTTPS app page. Use Tailscale Serve"
echo "  for a free trusted HTTPS address instead (see README):"
echo "    tailscale serve --bg http://127.0.0.1:8074"
echo "  then put the https://<machine>.<tailnet>.ts.net URL in the panel."
echo
echo "Ctrl+C stops the controller. Grounding is always available:"
echo "  python3 ant_switch.py g"
echo
exec python3 ant_switch.py --serve --host 127.0.0.1 --port 8074
