# ant-switch on BeagleBone GPIO (KiwiSDR)

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. Receive-only antenna switching — no licence needed
to switch receive antennas. Never transmit through this switch unless every
relay/connector is RF-power rated and you hold the required licence.

Kit files: `ant_switch.py`, `antennas.json`, `install-on-beagle.sh`, and
`ant-switch-backend-jay`.

## Wiring (KiwiSDR safe pins, channel = antenna index)
BeagleBone GPIO is 3.3 V logic — it cannot drive a relay coil directly.
Use an opto-isolated relay board or transistor drivers with flyback diodes.

| Antenna | Header pin | BBB/BBG GPIO | BBAI GPIO | BBAI-64 GPIO |
|---|---|---|---|---|
| 1 HF dipole 160/80/40m | P8.11 | 45 | 75 | 360 |
| 2 Wellbrook loop VLF/MW | P8.12 | 44 | 74 | 359 |
| 3 HF vertical 20-10m | P8.13 | 23 | 107 | 389 |
| 4 50 ohm dummy / spare | P8.14 | 26 | 109 | 375 |
| (5-10 spare) | P8.15-19, P8.26 | 47,46,27,65,22,61 | 125,242,105,106,124 | 361,362,303,304,388,351 |

Platform is auto-detected from the device model. Break-before-make,
one-hot interlock, antenna 0 = ground, thunderstorm lockout included.

## Install (on the BeagleBone)
1. KiwiSDR Admin: enable the Antenna Switch extension first.
2. Copy this kit to the BeagleBone (scp/WinSCP), then:
   `sudo bash install-on-beagle.sh`
   It copies files to /root/extensions/ant_switch/backends/, grounds all
   antennas, and prints status.
3. KiwiSDR Admin > Extensions > Antenna switch: choose backend
   `ant-switch-backend-jay`, name the antennas, restart KiwiSDR.
4. Test: select antenna 1 in the KiwiSDR UI — relay 1 should click.
   Shell test/ground commands are printed by the installer.

## Safety
- Ground antennas in thunderstorms; the lockout helps, it is not lightning
  protection. Physical disconnect is still best.
- Keep RF leads short; cheap relay boards add loss/crosstalk.
- If a relay ever sticks: `ant_switch.py g`, then pull relay board power.

## BeagleBone AI-64 (Jay's board)
- Image: filter **AI-64** at beagleboard.org/distros; current route is the
  BeagleBone AI-64 Debian IoT image via bb-imager / balenaEtcher to microSD.
- P8/P9 headers are BeagleBone-Black-compatible, **3.3V logic only** —
  never 5V, never drive pins while the board is unpowered.
- GPIO route in this kit: backend `beagle-ai64-gpiod` (libgpiod,
  /dev/gpiochip1). Antenna 1-4 = P8.11 line 60, P8.12 line 59,
  P8.13 line 89, P8.14 line 75. Install deps on the board:
  `sudo apt install python3-libgpiod gpiod`
- Pin test before wiring relays (LED/meter only):
  `gpioset 1 60=1` then `gpioset 1 60=0`
- Alternative with zero GPIO risk: run ant-switch on the AI-64 as a
  **KMTronic LAN controller** (backend kmtronic-web) and let the relay
  board do the switching over Ethernet.
