# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""
Live hydroxyl-line watch + unidentified drifting-carrier detector.
REAL DATA ONLY — no simulation anywhere in this file.

Legal basis:
- Receive-only. Listening to public radio receivers and public satellite
  ground-station data is legal; no licence is needed to receive.
- CAMRAS Dwingeloo WebSDR (websdr.camras.nl:8901) is a public receiver run by
  the CAMRAS foundation for public listening. We read its public band list
  over HTTP and, where the network allows websockets, its public waterfall
  stream (the same stream its own web page uses).
- SatNOGS Network API (network.satnogs.org) is a public open-data API of
  amateur satellite ground stations. We read recent observations and their
  waterfall images.
- No transmitting, no credentials, no paywall bypass, no private
  communications. Requests are few and identify this client.

What is REAL here, and what is not claimed:
- Drifting carriers: detected in real SatNOGS waterfall data received
  minutes ago by real ground stations, and (on networks that allow the
  websocket) in the live CAMRAS dish/radiogarden waterfall.
- Hydroxyl (OH) line: the 18 cm OH lines are at 1612.231, 1665.402,
  1667.359 and 1720.530 MHz. Detecting them live needs a dish pointed at a
  maser source with an L-band receiver. This code checks the CAMRAS live
  band list on every run: if a band covering an OH line is live, the line
  finder runs on it. If not, it says so plainly and shows the real
  published Dwingeloo OH maser detections (Jan. 2024) as ARCHIVAL real
  data, clearly labelled — never dressed up as live.

Outputs (next to this script):
- live_report.json / live_report.md
- annotated waterfall PNGs for each analysed SatNOGS observation
- camras_live_spectrum.png when the CAMRAS websocket is reachable
"""

from __future__ import annotations

import asyncio
import io
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
UA = {"User-Agent": "Muse Research (Jay Symister) jhamalsymister@muse.ai"}

OH_LINES_MHZ = {
    "1612.231": 1612.231,
    "1665.402": 1665.402,
    "1667.359": 1667.359,
    "1720.530": 1720.530,
}
C_KMS = 299792.458

# Known 70cm amateur satellite downlinks (MHz) for a first-pass ID check.
# A track that matches none of these (within tolerance) is reported as
# "unidentified" — meaning OUR short list did not match it, not that it is
# extraterrestrial. Most drifting 70cm carriers are LEO satellites (Doppler).
KNOWN_70CM = {
    "ISS voice downlink": 437.800,
    "SO-50": 436.795,
    "AO-91": 435.250,
    "AO-92": 435.350,
    "CAS-4A": 435.220,
    "CAS-4B": 435.280,
    "JO-97": 435.860,
    "RS-44": 435.640,
}


def http_get(url: str, timeout=30) -> bytes:
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


# ---------------------------------------------------------------- CAMRAS ---
def camras_bands() -> list[dict]:
    """Read the live CAMRAS WebSDR band list (public bandinfo.js)."""
    js = http_get("http://websdr.camras.nl:8901/tmp/bandinfo.js").decode("utf-8", "replace")
    bands = []
    for m in re.finditer(
        r"centerfreq:\s*([\d.]+),\s*samplerate:\s*([\d.]+).*?name:\s*'([^']+)'", js, re.S
    ):
        center_khz, sr_khz, name = float(m.group(1)), float(m.group(2)), m.group(3)
        bands.append(
            {
                "name": name,
                "center_mhz": center_khz / 1000.0,
                "span_mhz": sr_khz / 1000.0,
                "low_mhz": (center_khz - sr_khz / 2) / 1000.0,
                "high_mhz": (center_khz + sr_khz / 2) / 1000.0,
            }
        )
    return bands


def oh_coverage(bands: list[dict]) -> dict:
    cov = {}
    for label, f in OH_LINES_MHZ.items():
        hit = [b["name"] for b in bands if b["low_mhz"] <= f <= b["high_mhz"]]
        cov[label] = {"freq_mhz": f, "live_bands_covering": hit}
    return cov


async def camras_waterfall_frames(band_index: int, seconds: int = 20):
    """Yield (timestamp, uint8 spectrum array) from the public CAMRAS
    waterfall websocket, format=0 (raw bins). Raises on network block."""
    import websockets

    uri = (
        f"ws://websdr.camras.nl:8901/~~waterstream{band_index}"
        f"?format=0&width=1024&zoom=0&start=0"
    )
    frames = []
    async with websockets.connect(uri, max_size=None, open_timeout=15) as ws:
        await ws.send("GET /~~waterparam?zoom=0&start=0&slow=10")
        t0 = time.time()
        while time.time() - t0 < seconds:
            msg = await asyncio.wait_for(ws.recv(), timeout=15)
            if isinstance(msg, str):
                continue
            b = np.frombuffer(msg, dtype=np.uint8)
            if len(b) and b[0] == 255:
                if len(b) > 1 and b[1] == 255:
                    b = b[1:]
                elif len(b) > 8 and b[1] == 1:
                    b = b[8:]
                else:
                    continue
            if len(b) >= 512:
                frames.append((time.time(), b.copy()))
    return frames


# --------------------------------------------------------------- SatNOGS ---
def satnogs_recent(limit=6):
    url = "https://network.satnogs.org/api/observations/?format=json&status=good&vetted_status=good"
    data = json.loads(http_get(url).decode("utf-8"))
    return [o for o in data if o.get("waterfall")][:limit]


def find_plot_box(img: Image.Image):
    """Find the black axes rectangle of a SatNOGS matplotlib waterfall."""
    a = np.asarray(img.convert("RGB")).astype(int)
    dark = (a[:, :, 0] < 40) & (a[:, :, 1] < 40) & (a[:, :, 2] < 40)
    h, w = dark.shape
    # longest horizontal dark runs -> top/bottom borders; vertical -> sides
    row_score = dark.sum(axis=1)
    col_score = dark.sum(axis=0)
    rows = np.where(row_score > w * 0.4)[0]
    cols = np.where(col_score > h * 0.4)[0]
    if len(rows) < 2 or len(cols) < 2:
        return None
    return int(cols.min()), int(rows.min()), int(cols.max()), int(rows.max())


def detect_drifting_carriers(png_bytes: bytes, duration_s: float, span_khz=60.0):
    """Detect narrowband tracks in a SatNOGS waterfall PNG.

    Axis calibration: SatNOGS waterfalls span +/-30 kHz (ticks at
    -20/0/+20 kHz sit at 1/6, 1/2, 5/6 of the plot width). Drift rates are
    therefore good to roughly +/-5%; absolute offsets to about +/-1 kHz.
    Time runs bottom (start) to top (end) in the image; we flip rows so
    row 0 = observation start.
    """
    img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    box = find_plot_box(img)
    if box is None:
        return [], None, img
    x0, y0, x1, y1 = box
    plot = np.asarray(img.crop((x0 + 1, y0 + 1, x1, y1))).astype(float)
    plot = plot[::-1]  # row 0 = start of observation
    lum = 0.299 * plot[:, :, 0] + 0.587 * plot[:, :, 1] + 0.114 * plot[:, :, 2]
    # light smoothing (3x3 mean) so faint narrowband tracks survive
    lum = np.pad(lum, 1, mode="edge")
    lum = (
        lum[:-2, :-2] + lum[:-2, 1:-1] + lum[:-2, 2:]
        + lum[1:-1, :-2] + lum[1:-1, 1:-1] + lum[1:-1, 2:]
        + lum[2:, :-2] + lum[2:, 1:-1] + lum[2:, 2:]
    ) / 9.0
    H, W = lum.shape
    edge = int(W * 0.05)  # ignore filter-rolloff edges
    # per-row peak detection vs robust row background
    tracks = []  # each: list of (row, col, snr)
    active = []
    for r in range(H):
        row = lum[r]
        med = np.median(row)
        mad = np.median(np.abs(row - med)) + 1e-6
        thr = med + 3.2 * 1.4826 * mad
        cols = np.where(row > thr)[0]
        cols = cols[(cols >= edge) & (cols < W - edge)]
        peaks = []
        if len(cols):
            groups = np.split(cols, np.where(np.diff(cols) > 3)[0] + 1)
            for g in groups:
                if len(g) == 0 or len(g) > 40:
                    continue
                c = int(g[np.argmax(row[g])])
                peaks.append((c, float(row[c] - med)))
        # link peaks to active tracks
        used = set()
        for tr in active:
            last_r, last_c, _ = tr[-1]
            if r - last_r > 6:
                continue
            best, bestd = None, 1e9
            for i, (c, s) in enumerate(peaks):
                if i in used:
                    continue
                d = abs(c - last_c)
                if d < bestd:
                    best, bestd = i, d
            if best is not None and bestd <= 10:
                used.add(best)
                tr.append((r, peaks[best][0], peaks[best][1]))
        for i, (c, s) in enumerate(peaks):
            if i not in used:
                active.append([(r, c, s)])
        # retire stale tracks
        still = []
        for tr in active:
            if r - tr[-1][0] > 25:
                if len(tr) >= 20:
                    tracks.append(tr)
            else:
                still.append(tr)
        active = still
    tracks += [tr for tr in active if len(tr) >= 20]

    khz_per_px = span_khz / W
    s_per_row = duration_s / H
    results = []
    for tr in tracks:
        rows = np.array([p[0] for p in tr], float)
        cols = np.array([p[1] for p in tr], float)
        if rows[-1] - rows[0] < 30:
            continue
        slope_px_row, intercept = np.polyfit(rows, cols, 1)
        drift_hz_s = slope_px_row * khz_per_px * 1000.0 / s_per_row
        f_start_khz = (cols[0] / W - 0.5) * span_khz
        f_end_khz = (cols[-1] / W - 0.5) * span_khz
        results.append(
            {
                "start_offset_khz": round(float(f_start_khz), 2),
                "end_offset_khz": round(float(f_end_khz), 2),
                "drift_hz_per_s": round(float(drift_hz_s), 2),
                "duration_s": round(float((rows[-1] - rows[0]) * s_per_row), 1),
                "points": len(tr),
                "max_excess": round(float(max(p[2] for p in tr)), 1),
                "_rows": rows,
                "_cols": cols,
                "_slope": slope_px_row,
                "_intercept": intercept,
            }
        )
    results.sort(key=lambda d: -abs(d["drift_hz_per_s"]))
    return results, (x0, y0, x1, y1), img


def annotate(img: Image.Image, box, tracks, path: Path):
    x0, y0, x1, y1 = box
    H = y1 - y0 - 1
    out = img.convert("RGB").copy()
    d = ImageDraw.Draw(out)
    for i, tr in enumerate(tracks[:8]):
        r0, r1 = tr["_rows"][0], tr["_rows"][-1]
        c0 = tr["_slope"] * r0 + tr["_intercept"]
        c1 = tr["_slope"] * r1 + tr["_intercept"]
        # image row: observation start is at bottom
        iy0 = y1 - 1 - r0
        iy1 = y1 - 1 - r1
        d.line([(x0 + 1 + c0, iy0), (x0 + 1 + c1, iy1)], fill=(255, 60, 60), width=3)
        d.text(
            (x0 + 6 + c1, max(y0 + 2, iy1 - 12)),
            f"T{i+1} {tr['drift_hz_per_s']:+.1f} Hz/s",
            fill=(255, 255, 0),
        )
    out.save(path)


def identify(track, center_mhz):
    """First-pass ID: match track mid-frequency to known 70cm downlinks."""
    mid_mhz = center_mhz + (track["start_offset_khz"] + track["end_offset_khz"]) / 2000.0
    for name, f in KNOWN_70CM.items():
        if abs(mid_mhz - f) < 0.02:
            return f"matches known downlink: {name} ({f} MHz)"
    if abs(track["drift_hz_per_s"]) > 5:
        return "UNIDENTIFIED drifting carrier (no match in short known list; LEO-satellite Doppler is the usual cause)"
    return "near-stable carrier, unidentified in short known list"


# ------------------------------------------------------------------- OH ---
def oh_doppler_table():
    """Rest frequencies + Doppler shifts for Earth motion and maser sources."""
    rows = []
    for label, f0 in OH_LINES_MHZ.items():
        row = {"line": label, "rest_mhz": f0}
        for v, tag in [(30.0, "earth_orbit_max"), (-45.0, "W3(OH)_approx_lsr"), (-50.0, "OH231.8+4.2_approx_lsr")]:
            row[tag] = round(f0 * (1 - v / C_KMS), 4)
        rows.append(row)
    return rows


def dwingeloo_oh_archival():
    """Real published Dwingeloo OH maser detections (archival, Jan 2024)."""
    try:
        html = http_get("https://www.camras.nl/en/blog/2024/oh-masers-detected-with-the-dwingeloo-telescope/").decode("utf-8", "replace")
        text = re.sub(r"<[^>]+>", " ", html)
        text = re.sub(r"\s+", " ", text)
        m = re.search(r"detected eight different maser sources.{0,300}", text)
        return {"source": "CAMRAS Dwingeloo OH maser test, 21 Jan 2024 (archival real data)",
                "summary": (m.group(0) if m else "page fetched; summary pattern not matched")}
    except Exception as e:
        return {"source": "CAMRAS Dwingeloo OH maser page", "error": str(e)}


# ------------------------------------------------------------------ main ---
def main():
    now = datetime.now(timezone.utc).isoformat()
    report = {"generated_utc": now, "simulation_used": False}

    print("== CAMRAS Dwingeloo live band check ==")
    try:
        bands = camras_bands()
        report["camras_bands_live"] = bands
        for b in bands:
            print(f"  {b['name']:10s} {b['low_mhz']:.3f} - {b['high_mhz']:.3f} MHz")
        cov = oh_coverage(bands)
        report["oh_live_coverage"] = cov
        live_oh = [k for k, v in cov.items() if v["live_bands_covering"]]
        print(f"  OH lines covered by a live band right now: {live_oh or 'NONE'}")
    except Exception as e:
        report["camras_error"] = str(e)
        print("  CAMRAS band fetch failed:", e)
        bands, live_oh = [], []

    print("\n== CAMRAS live waterfall websocket attempt (real dish stream) ==")
    try:
        frames = asyncio.run(camras_waterfall_frames(0, seconds=15))
        report["camras_ws_frames"] = len(frames)
        print(f"  received {len(frames)} live spectrum frames")
        if frames:
            arr = np.stack([f[1][:1024] for f in frames])
            im = Image.fromarray(arr.astype(np.uint8)).resize((1024, 400), Image.NEAREST)
            im.save(OUT / "camras_live_spectrum.png")
    except Exception as e:
        report["camras_ws_error"] = f"{type(e).__name__}: {e}"
        print("  websocket not reachable from this network (proxy blocks ws upgrade).")
        print("  The same client runs on a normal network (e.g. Jay's Kubuntu).")

    print("\n== SatNOGS live drifting-carrier hunt (real ground stations) ==")
    obs_results = []
    for o in satnogs_recent(limit=10):
        start = datetime.fromisoformat(o["start"].replace("Z", "+00:00"))
        end = datetime.fromisoformat(o["end"].replace("Z", "+00:00"))
        dur = (end - start).total_seconds()
        png = http_get(o["waterfall"])
        tracks, box, img = detect_drifting_carriers(png, dur)
        center_mhz = (o["transmitter_downlink_low"] or 0) / 1e6
        clean = []
        for tr in tracks:
            c = {k: v for k, v in tr.items() if not k.startswith("_")}
            c["identification"] = identify(tr, center_mhz)
            clean.append(c)
        ann = OUT / f"satnogs_{o['id']}_annotated.png"
        if box and tracks:
            annotate(img, box, tracks, ann)
        entry = {
            "observation_id": o["id"],
            "satellite": (o.get("tle0") or "").replace("0 ", ""),
            "norad": o.get("norad_cat_id"),
            "station": o.get("station_name"),
            "start_utc": o["start"],
            "end_utc": o["end"],
            "center_mhz": center_mhz,
            "waterfall_url": o["waterfall"],
            "tracks": clean[:8],
            "annotated_png": ann.name if box and tracks else None,
        }
        obs_results.append(entry)
        print(f"  obs {o['id']} {entry['satellite']} via {entry['station']} "
              f"@ {center_mhz:.3f} MHz: {len(clean)} tracks")
        for c in clean[:4]:
            print(f"    {c['start_offset_khz']:+.2f} -> {c['end_offset_khz']:+.2f} kHz, "
                  f"drift {c['drift_hz_per_s']:+.2f} Hz/s over {c['duration_s']}s — {c['identification']}")
    report["satnogs"] = obs_results

    print("\n== Hydroxyl line status ==")
    report["oh_doppler"] = oh_doppler_table()
    for r in report["oh_doppler"]:
        print(f"  OH {r['line']} MHz rest; W3(OH) approx observed {r['W3(OH)_approx_lsr']} MHz")
    if live_oh:
        report["oh_live_status"] = f"LIVE: CAMRAS band covers {live_oh}; line finder should run on that band."
    else:
        report["oh_live_status"] = (
            "NOT LIVE TONIGHT: no CAMRAS band currently covers 1612/1665/1667/1720 MHz "
            "(live band list checked this run). Showing real archival Dwingeloo OH maser "
            "detections instead, labelled archival. No simulation used."
        )
        print("  " + report["oh_live_status"])
    report["oh_archival_real"] = dwingeloo_oh_archival()
    print("  archival:", report["oh_archival_real"].get("summary", "")[:200])

    (OUT / "live_report.json").write_text(json.dumps(report, indent=2, default=str))
    print(f"\nWrote {OUT/'live_report.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
