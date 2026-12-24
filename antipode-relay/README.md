<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Antipode Relay

Elixir + Python, each doing what it is strong at — by Jhamal Symister.

Finds a narrowband frequency on the opposite side of Earth and relays
it home: Toronto's antipode is (-43.65, 100.62), south Indian Ocean.
One GEO satellite sees only ~81 degrees of the planet, so the relay
chains three GEO satellites 120 degrees apart:
Toronto -> GEO -> GEO -> GEO -> antipode, 217,608 km, 726 ms one-way.

- `scanner.py` — Python DSP worker: antipode geometry, relay path,
  Doppler math, and an FFT peak finder (the SETI method) across the
  1420 MHz hydrogen line, 2.4 GHz, and 5 GHz bands.
- `relay.exs` — Elixir coordinator: a supervised GenServer that runs
  the Python scans in parallel, collects detections, and restarts
  itself safe if killed.

Honest note: the craft signals are simulated injections proving the
finder works (recovered to within 6-26 Hz). Real extraterrestrial
signal searches use radio telescopes; this detects no real craft.
The geometry, Doppler math, and relay timing are real.

## Run it

```bash
elixir relay.exs
python3 scanner.py --band hydrogen
```

Companion pieces: `digital-antenna/` (antenna design math) and the
Earth Force Field Blueprint power sizing (75,250 W REAL+RESEARCH,
184 m2 solar array, 112,875 Wh eclipse battery).
