<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Digital Antenna

Antenna design and signal math in code — by Jhamal Symister.

Software only: it designs antennas and simulates the digital signal chain.
It transmits nothing and receives nothing, so no licence or hardware is
involved. (Actually transmitting RF is regulated — in Canada, by ISED —
and this tool does not do that.)

## What's inside

- **Design** — wavelength, half-wave dipole, quarter-wave monopole,
  3-element Yagi, and microstrip patch dimensions for any frequency,
  with 2.4 / 5 / 6 GHz Wi-Fi band presets.
- **Patterns** — textbook dipole radiation pattern and a phased-array
  beam-steering model (array factor + steering phase), with ASCII plots.
- **Link math** — free-space path loss and the Friis equation.
- **Digital signal chain** — bits -> BPSK modulation -> noisy channel ->
  demodulation -> measured bit-error rate, plus a DFT spectrum view.

## Run it

```bash
python3 digital_antenna.py
python3 -m unittest test_digital_antenna -v
```
