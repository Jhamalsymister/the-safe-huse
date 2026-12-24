<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Live hydroxyl-line watch + drifting-carrier hunt — Dec. 17, 2026, 10:10 p.m. EST
Real data only. No simulation was used anywhere in this work.

## Honest headline
- **Live drifting carriers: YES, found tonight in real data** (below).
- **Live hydroxyl (OH) line: NOT available tonight from any public dish.**
  The CAMRAS Dwingeloo 25 m dish WebSDR live band list was checked by code
  at 10:12 p.m. EST: 11 live bands, the highest being "70cm sat"
  (435.450–437.850 MHz). No band covers 1612.231, 1665.402, 1667.359 or
  1720.530 MHz right now. A live OH line needs the dish on an L-band OH
  session pointed at a maser source. Showing one tonight without that
  would be simulation, so none is shown. The code re-checks the band list
  on every run and will capture the line region when an OH band is live.

## Real drifting carrier found tonight (SatNOGS, minutes old)
- Observation 15664833, FRONTIERSAT pass received by station
  W2MMD GCARC Clubhouse, centre 436.150 MHz, started 2026-12-18T02:58Z
  (9:58 p.m. EST Dec. 17).
- The detector found one long narrowband carrier drifting from about
  −8 kHz to about +3 kHz offset across the ~380 s pass (segment fits:
  +49.1, +45.7, +39.7, +17.2 Hz/s; average ≈ +29 Hz/s), annotated in
  `satnogs_15664833_annotated.png` (red track T1–T4).
- Identification: UNIDENTIFIED by our short known-downlink list.
  SatNOGS waterfalls are Doppler-corrected for the target satellite, so
  the target's packet bursts sit near 0 kHz while other signals (another
  LEO satellite, or a terrestrial carrier) appear to drift. That is the
  usual cause — not evidence of anything extraterrestrial.
- Calibration note: SatNOGS waterfall span taken as ±30 kHz (axis ticks);
  drift rates good to roughly ±5%, offsets to about ±1 kHz.
- Nine other live observations were analysed; most showed no track above
  threshold, and two showed a near-stable carrier at +24.24 kHz offset
  (possible edge/terrestrial carrier; labelled unidentified, cautiously).

## CAMRAS dish live check (browser, 10:12–10:14 p.m. EST)
- CAMRAS WebSDR opened live on "70cm sat" at 436660.00 kHz; waterfall
  actively updating (S-meter −88.1 to −88.4 dB across views), 7 users,
  dish tracking az. 30.001°, el. 30.000°.
- One short burst near 436300 kHz; no clearly slanted carrier in that
  ~50 s window. Satellite passes come and go — the live viewer code
  watches continuously.
- The VM's egress proxy blocks the CAMRAS websocket upgrade, so the
  Python websocket client could not stream from here; it runs on a
  normal network (Jay's Kubuntu, or the HTML viewer in his browser).

## Hydroxyl line — real reference data (archival, labelled)
- OH 18 cm rest lines: 1612.231, 1665.402, 1667.359, 1720.530 MHz.
- Doppler examples from the code: W3(OH) at approx. −45 km/s LSR →
  1665.652 / 1667.609 MHz observed; Earth orbital motion alone shifts
  1665.402 MHz by up to ±0.166 MHz.
- Dwingeloo real detections (21 Jan. 2024, archival): eight OH maser
  sources detected — six at 1612 MHz (circumstellar masers around red
  giant stars) and two star-forming-region sources at 1665/1667 MHz.
  The dish front-end is optimised for 1296/1420 MHz, not 1.6–1.7 GHz,
  which is why OH sessions are special tests, not a standing band.

## Files
- `live_oh_drift.py` — CAMRAS band/OH checker, CAMRAS websocket client,
  SatNOGS live drift detector, OH Doppler table.
- `live_viewer.html` — open in a browser for the live CAMRAS waterfall
  with in-browser drift detector and OH coverage panel.
- `live_report.json` — structured results of tonight's run.
- `satnogs_15664833_annotated.png` — tonight's drifting carrier, annotated.
- Other `satnogs_*_annotated.png` files from the same run.

## Legality
Receive-only throughout. CAMRAS WebSDR and SatNOGS are public listening /
open-data services; no transmitting, no credentials, no private
communications intercepted. Radio-astronomy bands are protected from
transmission; receiving them is legal.
