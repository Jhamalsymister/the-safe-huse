<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Quantum Wave Radio

A receive-only radio built with **Elixir/OTP + Erlang + Python**, configured
entirely by **JSON**. The browser adjustment panel is generated from the JSON
config — edit `config/radio_config.json`, reload, and the panel rebuilds
itself. Built for engineers: supervised OTP processes, a dependency-free
HTTP API, an Erlang math core, and Python tooling that mirrors it.

## Honest labels

- **REAL** — live band data fetched from the public CAMRAS Dwingeloo WebSDR
  (`/api/bands`), and the preset radio-astronomy frequencies (HI 1420.40575177
  MHz, OH 1612/1665/1667/1720 MHz).
- **RESEARCH** — the wave-packet math: Gaussian packets, superposition,
  Born-rule probability density, measurement sampling, and the
  time–frequency uncertainty floor. Real mathematics, computed by the Erlang
  core (`src/quantum_wave.erl`) and mirrored in Python.
- **CONCEPT** — "quantum tuning": the idea of steering a receiver with a
  wave packet. A web app cannot receive RF without hardware; this radio
  models the tuning and reads real public receiver data. It does not claim
  to detect quantum signals.

**Legal scope: receive-only.** There is no transmit path in the code, the
config validator rejects any `legal_mode` other than `"receive-only"`, and
protected bands (1400–1427 MHz and the OH lines) are receive-only by law in
most jurisdictions. No logins, no transmitting, no interference.

## Architecture

```
config/radio_config.json     single source of truth (tuner, quantum, bands, panel schema)
src/quantum_wave.erl         Erlang math core: wave packets, Born rule, measurement
lib/quantum_wave_radio/
  application.ex             OTP supervision tree
  tuner.ex                   GenServer: state, spectrum, measurement, live CAMRAS fetch
  config.ex                  JSON load/validate/save, dotted-key access
  http_server.ex             dependency-free HTTP/1.1 JSON API on :gen_tcp
priv/static/panel.html       adjustment panel generated in-browser from the JSON schema
python/qwr.py                engineer CLI (config, tune, adjust, spectrum, measure, bands, doppler, offline)
python/test_qwr.py           Python tests (cross-check the Erlang math)
test/                        ExUnit tests
```

## Run it

```bash
./run.sh                     # http://127.0.0.1:8075/
QWR_PORT=9000 ./run.sh       # custom port
```

On Kubuntu: `sudo apt install elixir erlang` then `./run.sh` (the script
also finds a workspace-local Elixir if present).

## API

| Route | What it does |
|---|---|
| `GET /` | JSON-generated adjustment panel |
| `GET /api/config` | full `radio_config.json` |
| `POST /api/adjust` | `{"key":"tuner.gain_db","value":24.0}` — validated, saved to JSON |
| `GET /api/spectrum` | wave-packet spectrum from the Erlang core |
| `GET /api/measure` | Born-rule measurement sampling |
| `GET /api/bands` | REAL live CAMRAS band list |

## Python engineer tools

```bash
python3 python/qwr.py config
python3 python/qwr.py offline --points 25
python3 python/qwr.py tune 1665.402
python3 python/qwr.py adjust quantum.coherence 0.9
python3 python/qwr.py spectrum
python3 python/qwr.py measure
python3 python/qwr.py bands
python3 python/qwr.py doppler 1420.40575177 -54
```

## Tests

```bash
mix test
python3 python/test_qwr.py
```

## For engineers: where to extend

- Add a panel control: one JSON object under `panel.sections[].controls`
  (`range`, `number`, or `select`) with a dotted `key`. No HTML changes.
- Add a band: one object under `bands`. The panel renders it automatically.
- New math: add a function to `src/quantum_wave.erl`, expose it in
  `tuner.ex`, mirror it in `python/qwr.py`, cross-check in both test suites.
- Real hardware: the Tuner GenServer is the integration point — a KiwiSDR
  or SDR backend would implement the same `spectrum/measure` contract.
  Keep it receive-only.
