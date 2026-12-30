#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
# Install ant-switch as the KiwiSDR antenna-switch backend on the BeagleBone.
# Run ON the BeagleBone as root:  bash install-on-beagle.sh
# Receive-only. Grounds all antennas first. Safe to re-run.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root on the BeagleBone (sudo bash install-on-beagle.sh)"; exit 1; }
DEST=/root/extensions/ant_switch/backends
[ -d /root/extensions/ant_switch ] || { echo "KiwiSDR ant_switch extension not found at /root/extensions/ant_switch — enable the Antenna Switch extension in KiwiSDR admin first, then re-run."; exit 1; }
mkdir -p "$DEST"
cp ant_switch.py antennas.json ant-switch-backend-jay "$DEST/"
chmod +x "$DEST/ant-switch-backend-jay" "$DEST/ant_switch.py"
echo "Installed to $DEST"
echo "Grounding all antennas (safe state)..."
python3 "$DEST/ant_switch.py" --config "$DEST/antennas.json" g
python3 "$DEST/ant_switch.py" --config "$DEST/antennas.json" status
echo
echo "Next: in KiwiSDR Admin > Extensions > Antenna switch, select backend"
echo "'ant-switch-backend-jay', set antenna names, restart KiwiSDR."
echo "Test from shell:  python3 $DEST/ant_switch.py --config $DEST/antennas.json 1"
echo "Ground anytime:   python3 $DEST/ant_switch.py --config $DEST/antennas.json g"
