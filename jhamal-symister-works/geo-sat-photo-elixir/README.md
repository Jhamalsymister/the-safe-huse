# Geo Sat Photo — Elixir

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Capture GEO satellite photos legally and safely, in Elixir.
Drawn by Jhamal Symister, jhamalsymister@gmail.com, 365-885-9347, Ajax.

## Legal and safe
Public open data only: NOAA/NESDIS STAR imagery (cdn.star.nesdis.noaa.gov) and
NOAA Open Data on AWS (public bucket `noaa-goes19`, anonymous HTTPS, no key).
No uplink, no transmission, no access to any satellite system. The code
identifies itself with a user-agent, `watch` enforces a minimum 60 s interval
(default 600 s — GOES full disk updates about every 10 minutes), and dedupes
unchanged images by SHA-256. Credit NOAA/NESDIS for imagery. Imagery is
public-domain U.S. government data; still credit the source.

## Install (lab computer)
Install Elixir 1.14+ / Erlang OTP 25+ (elixir-lang.org install page; Windows
installer or Linux packages). No Hex dependencies — stdlib only
(`:httpc`, `:ssl`, `:crypto`).

## Run
```
mix escript.build
./geo_sat_photo capture --sat goes19 --product fulldisk --band geocolor --out captures
./geo_sat_photo capture --sat goes19 --product conus --band geocolor --size 2500x1500.jpg
./geo_sat_photo capture --sat goes19 --product greatlakes --band geocolor
./geo_sat_photo capture --sat goes19 --band 13 --out captures   # raw ABI NetCDF from S3
./geo_sat_photo watch --interval 600 --product fulldisk
./geo_sat_photo latest        # list recent raw NetCDF keys (S3)
./geo_sat_photo selftest
```
Windows: `escript geo_sat_photo capture ...` (escript needs Erlang installed).
Or without building: `mix run -e 'GeoSatPhoto.CLI.main(["capture"])'`.

Products: `fulldisk` (latest.jpg = 10848x10848, ~10 MB; `--size 1808x1808.jpg`
is lighter), `conus` (5000x3000), `greatlakes` (sector cgl, covers Toronto/Ajax).
Band `geocolor` = ready-made photo (STAR). Bands `2`/`13` = raw ABI Level-1b
NetCDF from NOAA Open Data S3 (science data, open with netCDF tools/Python).
Each capture writes the image plus a `.json` metadata sidecar (source URL,
satellite, band, capture time UTC, bytes, SHA-256, NOAA credit).
Behind a proxy, set `HTTPS_PROXY` and it is honoured.

Verified 2026-12-27: real GOES-19 full-disk GeoColor capture
(1808x1808 JPEG, 1,788,881 bytes) and S3 bucket listing via curl; in the build
sandbox the S3 `latest` call timed out through the egress proxy while STAR
worked — on a normal lab network both are plain anonymous HTTPS.

## Licence
GPL-2.0-or-later (see LICENSE). Imagery credit: NOAA/NESDIS STAR / NOAA Open Data.
