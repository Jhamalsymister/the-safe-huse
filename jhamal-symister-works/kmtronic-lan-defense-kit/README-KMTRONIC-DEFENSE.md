# KMTronic LAN relay — digital defence setup

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. Receive-only antenna switching via KMTronic LAN
8-channel WEB relay. The board's web control has weak/no authentication on
common firmware, so defence = network isolation + allowlisting, not trust.

## 1. Board hardening (do first)
- Give the board a **static IP** / DHCP reservation (edit antennas.json
  `kmtronic_host` to match; kit default 192.168.1.199).
- **Change any default password** in the board's web settings.
- **Never port-forward** the board. No UPnP exposure. It must not be
  reachable from the internet — anyone who can reach it can flip relays.
- Put it on an **IoT/VLAN segment** if your router supports it, or at
  minimum firewall-allow only the controller machine (KiwiSDR BeagleBone
  or home PC) to reach board port 80; deny everything else.
- Prefer the WEB backend (`kmtronic-web`); leave UDP control unused —
  UDP commands are unauthenticated by design.

## 2. Controller defence (ant-switch)
- Break-before-make + one-hot interlock: exactly one antenna or ground.
- Thunderstorm lockout: `ant_switch.py lockout on` refuses all antennas.
- HTTP panel token: set `http_token` in antennas.json before serving on
  LAN; bind 127.0.0.1 and use Tailscale Serve for remote HTTPS access
  instead of exposing plain HTTP.
- Idle watchdog: set `idle_revert_minutes` to fall back to a default
  antenna (or ground) if left unattended.
- State + logging persist; `ant_switch.py status` shows selected/lockout.

## 3. Bring-up (safe order)
1. `python3 probe-kmtronic.py <board-ip>` — read-only, toggles nothing.
2. Edit antennas.json: backend kmtronic-web, your board IP.
3. `python3 ant_switch.py g` — ground all (safe state, relays off).
4. `python3 ant_switch.py 1` — relay 1 clicks, antenna 1 selected.
5. `python3 ant_switch.py status` — verify. Then wire into KiwiSDR
   backend or run `--serve` for the SDR app panel.

## Honest limits
LAN relay control is not encrypted and not strongly authenticated; the
defence above contains it, it does not make the board itself trustworthy.
Physical safety still rules: opto-isolation, flyback protection, ground
antennas in storms, never transmit through receive-rated relays.
