# qkd-lab — Laboratory QKD Link Model with Real Local Key Generation

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister · jhamalsymister@gmail.com · 365-885-9347 · Ajax

A laboratory / high-end-computer edition of the GEO/ISS QKD link model. It
runs in code on a lab PC (not a phone/device), uses every CPU core, and
generates **real cryptographic keys** locally.

## Honesty and safety — read first

- **No connection, uplink, or transmission to the ISS or any satellite.**
  "Live link" means the live public ISS position feed
  (wheretheiss.at, polled no faster than every 10 s) and GEO satellite
  geometry drive the channel parameters of a classical simulation in real
  time. Receive/model only. Nothing is pointed, transmitted, or interfered
  with, and no satellite system is contacted.
- **Keys are real, but NOT quantum-secured.** Each key is generated locally
  from the operating system's CSPRNG (`secrets` / `os.urandom`), passed
  through a BB84 protocol simulation with modelled channel loss and noise,
  sifting, QBER estimation with an 11% abort threshold, and SHAKE-256
  privacy amplification. There is no quantum hardware and no quantum
  channel, so security rests on classical randomness and protocol
  mathematics — exactly as strong as a good CSPRNG key, no stronger. Do
  not claim QKD security for these keys.
- **Keys never leave the machine.** They are written only to local files
  with `0600` permissions (owner read/write). Metadata JSON contains a
  SHA-256 fingerprint and parameters, never key material. Treat key files
  like any other secret: do not email, upload, or commit them.

## Requirements

- Python 3.11+ (standard library only — no pip install needed)
- Optional: NumPy, auto-detected, for faster photon simulation
- A multi-core lab computer is used automatically (`--cores 0` = all cores)

## Run

Linux / macOS:

```bash
cd qkd-lab
python3 -m qkd_lab selftest
python3 -m qkd_lab bench
python3 -m qkd_lab gen --bits 256 --out key.bin
python3 -m qkd_lab live --target iss
python3 -m qkd_lab live --target goes19
python3 -m qkd_lab live --target anikf2
```

Windows (PowerShell):

```powershell
cd qkd-lab
py -m qkd_lab selftest
py -m qkd_lab bench
py -m qkd_lab gen --bits 256 --out key.bin
py -m qkd_lab live --target iss
```

## Commands

- `gen --bits N --out key.bin [--loss-db 20] [--qber 0.02] [--photons M]`
  Real key generation: full BB84 simulation (random bits/bases from the
  CSPRNG, channel loss/QBER, sifting, QBER sample, abort above 11%,
  privacy amplification by the asymptotic secret fraction
  `r = 1 − h₂(Q) − f_EC·h₂(Q)`, f_EC = 1.16). Without `--photons`, the
  photon budget is sized to deliver exactly N bits.
- `live --target iss|goes19|goes18|anikf2|anikg1|telstar19v|intelsat35e`
  Live geometry from the ground station (default Ajax, Ontario
  43.85°N 79.02°W; `--lat/--lon` to change). Computes elevation, azimuth,
  slant range and the optical link budget (diffraction spot, geometric
  capture, atmosphere, pointing, optics/detector, background-driven QBER).
  While elevation > 10° the window is open and key batches are distilled
  and appended to the key file. ISS position is the real public feed;
  if it is unreachable the pass is **SIMULATED and labelled as such**
  (or use `--simulate` / `--no-fallback`). `--day` models daytime
  background. Live batches use the event-thinned equivalent of the full
  simulation (Poisson sifted count at the modelled clock rate), which has
  the same distribution and stays feasible at GHz clock rates.
- `bench [--photons 20000000]` — photons/s, sifted/s, key bits/s,
  single-core vs all-core, cores used.
- `selftest` — correctness checks (mask statistics, key length/entropy,
  high-QBER abort, GEO geometry, link budget, file permissions).

## Physics / protocol assumptions

- GEO slot longitudes are approximate public values (RESEARCH):
  GOES-19 East 75.2°W, GOES-18 West 137.2°W, Anik F2 111.1°W,
  Anik G1 107.3°W, Telstar 19V 63°W, Intelsat 35e 34.5°W.
- Link budget: 850 nm, 0.5 m transmit aperture, 1.0 m receive aperture
  (`--rx-aperture`), clear-sky atmosphere, Gaussian pointing factor,
  0.5 optics × 0.6 detector efficiency, 1 kcps night / 50 kcps day
  background, 1% optical error, 1 GHz clock (`--clock-hz`).
  Example: GOES-19 from Ajax — 39.3° elevation, 37,839 km slant,
  ≈51.5 dB loss, ≈7.2% modelled QBER at night, ≈630 modelled key bps.
- Error correction is modelled by its information leakage; the reconciled
  string is Alice's. A 10% sifted sample is disclosed for QBER estimation
  and discarded; a 64-bit safety margin is subtracted before privacy
  amplification. Finite-key effects beyond that margin are not modelled.

## Layout

```
qkd_lab/core.py   BB84 simulation, distillation, key files (multiprocessing,
                  optional NumPy, big-int Bernoulli masks in the fallback)
qkd_lab/link.py   GEO/ISS geometry, link budget, live ISS feed (≥10 s poll)
qkd_lab/cli.py    live / gen / bench / selftest commands
tests/            unittest suite
```

## Licence

GNU General Public License v2.0 or later (GPL-2.0-or-later).
Copyright (C) 2026 Jhamal Symister. Free software; paid packs and
commercial licences are available from the author.
