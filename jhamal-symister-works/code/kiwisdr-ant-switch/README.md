<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# KiwiSDR Antenna Switch — usable controller (receive-only, legal)

A safe antenna-switch controller for a KiwiSDR: break-before-make relay
switching, one-hot interlock, ground position, thunderstorm lockout, idle
revert, KiwiSDR-compatible CLI, and a small LAN web UI. Python 3 stdlib
only — no packages to install.

## Files
- `ant_switch.py` — controller (CLI + HTTP API/UI + backends)
- `antennas.json` — your antennas and backend settings
- `ant-switch-backend-jay` — KiwiSDR `AntSW_*` backend wrapper (bash)
- `test_ant_switch.py` — 10 unit tests (mock backend, no hardware touched)
- `test_http_panel.py` — live HTTP test simulating the SDR panel in
  Chrome, including the Private Network Access preflight (mock only)
- `run_on_kubuntu.sh` — self-test, then start the controller with the
  exact URLs to use on this machine or from a phone

## Quick test (no hardware)
```
python3 test_ant_switch.py          # 10 tests
python3 ant_switch.py init          # selects default antenna (mock)
python3 ant_switch.py +3            # select antenna 3
python3 ant_switch.py s             # Selected antennas: 3
python3 ant_switch.py g             # ground all
python3 ant_switch.py --serve       # web UI at http://127.0.0.1:8074/
```

## KiwiSDR integration
KiwiSDR software **v1.665 and later has the antenna switch built in**
(user RF tab + admin Extensions tab). Supported hardware there includes
BeagleBone GPIO, KMTronic WEB/UDP relays, MS-S7/S4A-WEB, Snaptekk and
Arduino netshield. Two ways to use this package:

1. **Built-in switch + this controller for automation.** Configure the
   built-in switch in the Kiwi admin (Extensions → Antenna Switch) with
   the `beagle-gpio` or `kmtronic` backend, describe antennas 1–8, and
   use `ant_switch.py` on the LAN for scheduling, lockout and watchdog
   automation via its CLI/HTTP API. Users switch from the Kiwi RF tab or
   by URL: `http://my_kiwi:8073/?ext=ant,6` selects antenna 6.
2. **Custom backend (older extension layout).** Copy
   `ant-switch-backend-jay`, `ant_switch.py` and `antennas.json` into the
   ant_switch backends directory on the Kiwi (e.g.
   `/root/extensions/ant_switch/backends/`), `chmod +x` the backend,
   set `"backend": "beagle-gpio"` (or kmtronic-*) in `antennas.json`,
   and select the backend in the admin panel. The wrapper implements the
   standard `AntSW_Initialize / Select / DeSelect / Toggle / GroundAll /
   ShowSelected` interface.

Note: Jay's current receiver (G3SDR) is a shared public KiwiSDR — its
antennas belong to its owner and cannot be switched by visitors. This
controller is for a KiwiSDR you own and operate.

## Wiring (BeagleBone GPIO backend)
KiwiSDR safe GPIO pins (same mapping as KiwiSDR's own backend):

| Antenna | Header pin | BBB/BBG GPIO | BBAI GPIO | BBAI-64 GPIO |
|---|---|---|---|---|
| 1 | P8.11 | 45 | 75 | 360 |
| 2 | P8.12 | 44 | 74 | 359 |
| 3 | P8.13 | 23 | 107 | 389 |
| 4 | P8.14 | 26 | 109 | 375 |
| 5 | P8.15 | 47 | 99 | 361 |
| 6 | P8.16 | 46 | 125 | 362 |
| 7 | P8.17 | 27 | 242 | 303 |
| 8 | P8.18 | 65 | 105 | 304 |
| 9 | P8.19 | 22 | 106 | 388 |
| 10 | P8.26 | 61 | 124 | 351 |

- GPIO outputs are 3.3 V logic. **Never drive a relay coil directly.**
  Use an opto-isolated relay board (3.3 V-compatible input) or a
  transistor/MOSFET driver per channel with a flyback diode across each
  coil. Power coils from a separate 5/12 V supply; share ground only as
  the driver design requires (opto boards: keep coil supply isolated).
- RF path: KiwiSDR RF IN (SMA) → switch common; each antenna → one relay
  contact set. Use RF-suitable relays (small-signal RF relays or coax
  relays) for best isolation; generic power relays work for receive
  switching but add loss/crosstalk — keep leads short, ground unused
  ports if your switch design allows, and expect a few dB of degradation
  on cheap boards. Antenna 0 in software = all relays off (grounded /
  disconnected position, depending on your contact wiring — wire NC
  contacts to ground for a true grounded rest state).
- Add a gas-discharge tube / lightning arrestor on each outdoor feedline
  and a proper station ground. Software lockout is not lightning
  protection: physically disconnect during storms.

## Safety & legality
- **Receive-only.** KiwiSDR cannot transmit. Switching receive antennas
  is legal without a licence in Canada/US/UK-style regimes; listening
  itself is unrestricted for broadcast/amateur/utility signals. Do not
  use any receiver to intercept private communications where that is
  prohibited.
- Do not transmit through this switch unless every relay, connector and
  cable is rated for the power and you are licensed for the band/mode.
  Hot-switching RF power destroys relays and can damage equipment.
- The controller enforces break-before-make and verifies relay readback
  where the backend supports it. If readback disagrees, it raises an
  error instead of silently continuing.
- Thunderstorm lockout: `python3 ant_switch.py lockout on` grounds all
  antennas and refuses selections until `lockout off`. Grounding always
  works, even during lockout.
- Idle watchdog: set `idle_revert_minutes` > 0 to return to
  `default_antenna` after inactivity (handy for public Kiwis).
- HTTP API binds to 127.0.0.1 by default. If you expose it on your LAN,
  set `http_token` in `antennas.json` and send it as `X-Ant-Token`.
  Never expose the switch UI directly to the internet.

## Configuration (`antennas.json`)
- `backend`: `mock` | `beagle-gpio` | `kmtronic-web` | `kmtronic-udp` | `script`
- `antennas[]`: `index` (1–10), `name`, `channel` (relay/GPIO position),
  `bands`, `notes`
- `mix_mode`: false = one antenna at a time (recommended); true = Kiwi
  mix mode (multiple antennas combined — only if your hardware sums safely)
- `default_antenna`, `break_before_make_ms`, `settle_ms`,
  `idle_revert_minutes`, `kmtronic_host/port`, `script_cmd`, `http_token`

## CLI reference (KiwiSDR frontend compatible)
```
ant_switch.py s            show selected ("Selected antennas: 3")
ant_switch.py +3           select antenna 3 (break-before-make)
ant_switch.py -3           deselect antenna 3
ant_switch.py t3           toggle antenna 3
ant_switch.py g            ground all antennas
ant_switch.py 0            same as g
ant_switch.py status       JSON status
ant_switch.py lockout on|off
ant_switch.py init         init backend, ground, select default
```

## HTTP API
- `GET /` web UI · `GET /api/status` · `POST /api/<N>` select ·
  `POST /api/g` ground all. Header `X-Ant-Token: <token>` if configured.

## Using it from the SDR Frequency Receiver panel (browser rules)
The panel page is served over HTTPS, so the browser applies two gates
before it may talk to this controller:

- **Same device, `http://127.0.0.1:8074`:** works. Loopback counts as
  trustworthy (no mixed-content block), and this controller answers
  Chrome's Private Network Access preflight
  (`Access-Control-Allow-Private-Network: true`) plus full CORS.
  Chrome may show a Local Network Access permission prompt for the
  site — allow it. `127.0.0.1` only reaches a controller running on
  the same device as the browser.
- **Another device, plain `http://192.168.x.x:8074`:** blocked.
  Browsers treat HTTPS-page → HTTP-LAN fetches as mixed content; no
  panel setting can bypass that. Two working routes:
  1. **Tailscale Serve (free, trusted HTTPS):** on the machine running
     the controller, `tailscale serve --bg http://127.0.0.1:8074`,
     then put the resulting `https://<machine>.<tailnet>.ts.net` URL
     in the panel's Controller URL field. Set `http_token` first —
     the URL is reachable from your tailnet devices.
  2. **Local page copy:** serve/open the panel from an HTTP page on
     the LAN (same address space as the controller).

Verify the whole path any time with `python3 test_http_panel.py`
(simulates the panel's Chrome preflight, status poll, switching,
grounding and lockout against the mock backend).

## Scheduling example (cron on the Kiwi)
```
# Weekday mornings: loop antenna; evenings: dipole
0 7  * * 1-5  /usr/bin/python3 /root/ant_switch.py +2
0 19 * * *    /usr/bin/python3 /root/ant_switch.py +1
```
