# Radio Shield — Elixir self-defence for radio attacks

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister · jhamalsymister@gmail.com · Ajax, Ontario

A **defensive, receive-only** RF anomaly detector in pure Elixir. It listens
to spectrum samples from a receiver you control, learns what quiet looks like,
and alerts on the signatures of radio attacks and harmful interference:

- **Broadband noise rise** — noise floor jumps 10+ dB: classic wideband
  jamming signature
- **Parked carrier** — one bin 25+ dB over neighbours and baseline: a CW
  carrier sitting on your frequency
- **Receiver overload risk** — signal at −40 dBm or stronger: front-end
  desense/damage territory, protect the receiver first
- **Many hot bins** — sweeping or multi-carrier interference

Every alert carries a legal defence: move frequency, filter/notch, attenuate,
reduce gain, shield, log time + frequency as evidence, and report persistent
harmful interference to ISED Canada. **It never transmits, never jams back,
never interferes with anyone** — retaliation would itself be illegal
interference. Self-defence here is detection, protection, evidence, reporting.

## Use

```sh
elixir radio_shield.ex selftest
elixir radio_shield.ex demo
elixir radio_shield.ex analyze examples/baseline.csv examples/live-jammed.csv
```

Input CSV: `freq_hz,power_dbm[,t_ms]` — export rows from your SDR waterfall,
KiwiSDR/CAMRAS session, or rtl_power-style scans converted to this format.
Record a baseline while the band is quiet, then analyze live captures
against it. Thresholds are plain constants in `analyze/2` — tune them to
your antenna and band.

## Honest limits

Detection is only as good as the samples you feed it; it cannot tell a
jammer from a faulty neighbour's equipment by itself, and it does not
identify or locate a source. It is a tripwire and evidence logger, not a
direction finder and not a shield that blocks RF. Physical protection is
still filters, attenuation, grounding and distance.

## Licence

GNU GPL v2.0 (see LICENSE). Copyright (C) 2026 Jhamal Symister.
