# Elixir Physics — Space Research Lab

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

**Drawn by Jhamal Symister, Ajax**

A legal space-physics research calculator in pure Elixir stdlib — no
dependencies, public constants only (CODATA / IAU / exact SI definitions).

## Honesty labels

- **REAL** — established equations and public constants: Kepler's third law,
  E = hc/λ, Tsiolkovsky rocket equation, Newton gravitation.
- **RESEARCH** — simplified models: circular orbits, free-space path loss
  only, non-relativistic Doppler. Calculator/education grade, **not flight
  software**. No uplink, no transmission, no satellite control.

## Commands

```bash
elixir elixir_physics.ex geo
elixir elixir_physics.ex orbit   --alt-km 420
elixir elixir_physics.ex kepler  --a-km 42164
elixir elixir_physics.ex photon  --nm 1550
elixir elixir_physics.ex link    --freq-ghz 12 --distance-km 37839 --tx-dbw 10 --gt 40 --gr 40
elixir elixir_physics.ex doppler --freq-mhz 437.8 --velocity-km-s 7.66
elixir elixir_physics.ex gravity --alt-km 420
elixir elixir_physics.ex rocket  --isp 300 --mass-ratio 4
elixir elixir_physics.ex selftest
```

## What's inside

| Area | Physics |
|---|---|
| Orbital mechanics | Kepler period T = 2π√(a³/μ), circular velocity √(μ/r), escape velocity, GEO/LEO reports, light time |
| Photon energy | E = hc/λ in J and eV, frequency, momentum p = h/λ, spectrum band |
| Link budget | Free-space path loss 20·log₁₀(4πdf/c), Pr = Pt + Gt + Gr − FSPL |
| Doppler | Δf = f·v/c (positive velocity = approaching) |
| Gravity | g = μ/r² at altitude, Newton F = G·m₁m₂/r² |
| Rocket equation | Δv = Isp·g₀·ln(mass ratio), inverse mass-ratio solver |

## Verified (selftest 13/13 PASS, hand-checked)

- GEO period **86,163.6 s** (sidereal day), velocity 3.075 km/s
- ISS at 420 km: **7.66 km/s**, period 92.8 min
- Photon 1550 nm = **0.80 eV**; 850 nm = 1.46 eV
- FSPL 12 GHz over 37,839 km (Ajax→GOES-19 slant) = 205.6 dB
- Doppler 437.8 MHz at 7.66 km/s = +11,186 Hz
- Rocket Isp 300 s, mass ratio 4 → Δv 4,078 m/s
- Gravity 9.82 m/s² surface, 8.64 m/s² at ISS altitude
- Escape velocity 11.19 km/s

Tested on Elixir 1.14 / Erlang OTP 25.

## Licence

GPL-2.0-or-later. Original code by Jhamal Symister; the physics and
constants are public science, credited to CODATA/IAU/SI.
