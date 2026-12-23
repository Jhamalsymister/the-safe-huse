#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Antipode Relay — Python DSP worker.

Python does what Python is strong at: signal math.
  - antipode geometry (the opposite side of Earth from a ground station)
  - GEO relay path around the planet (one satellite cannot see the
    antipode; a chain of three, 120 degrees apart, can)
  - frequency finding: FFT peak search for a narrowband signal with
    Doppler drift, the way SETI searches the hydrogen line

Honest note: the "craft" signal here is simulated and injected by us.
Real extraterrestrial-signal searches use radio telescopes; nothing
in this code detects a real craft. It proves the finding method works.

By Jhamal Symister.
"""
import argparse
import cmath
import json
import math
import random

C = 299_792_458.0
EARTH_R_KM = 6_371.0
GEO_ALT_KM = 35_786.0
HYDROGEN_LINE_HZ = 1_420_405_751.77  # 21 cm line, SETI's classic target

# ------------------------------------------------------------ geometry

def antipode(lat_deg, lon_deg):
    """The point on the exact opposite side of Earth."""
    lon = lon_deg + 180.0
    if lon > 180.0:
        lon -= 360.0
    return -lat_deg, lon

def geo_visibility_deg():
    """Max central angle from a GEO satellite's subpoint that can see it."""
    return math.degrees(math.acos(EARTH_R_KM / (EARTH_R_KM + GEO_ALT_KM)))

def slant_range_km(central_angle_deg):
    """Ground-to-GEO distance at a given central angle."""
    r = EARTH_R_KM + GEO_ALT_KM
    a = math.radians(central_angle_deg)
    return math.sqrt(EARTH_R_KM**2 + r**2 - 2 * EARTH_R_KM * r * math.cos(a))

def relay_path():
    """Toronto -> antipode via three GEO satellites 120 deg apart.

    Returns hop distances and one-way light time. A single GEO bird
    sees only ~81 deg of central angle, so the antipode (180 deg)
    needs the chain: ground up, two inter-satellite hops, ground down.
    """
    r = EARTH_R_KM + GEO_ALT_KM
    ground_hop = slant_range_km(0)                       # overhead pass
    inter_sat = 2 * r * math.sin(math.radians(60))       # 120 deg chord
    hops = [ground_hop, inter_sat, inter_sat, ground_hop]
    total_km = sum(hops)
    return {"hops_km": [round(h) for h in hops],
            "total_km": round(total_km),
            "one_way_ms": round(total_km * 1000 / C * 1000, 1)}

# ------------------------------------------------------------ DSP

def fft(x):
    """Iterative radix-2 FFT, stdlib only."""
    n = len(x)
    j = 0
    a = x[:]
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j |= bit
        if i < j:
            a[i], a[j] = a[j], a[i]
    length = 2
    while length <= n:
        ang = -2j * math.pi / length
        wlen = cmath.exp(ang)
        for i in range(0, n, length):
            w = 1 + 0j
            for k in range(length // 2):
                u, v = a[i + k], a[i + k + length // 2] * w
                a[i + k], a[i + k + length // 2] = u + v, u - v
                w *= wlen
        length <<= 1
    return a

def doppler_shift_hz(freq_hz, radial_velocity_ms):
    """Frequency shift from a craft moving toward/away at v."""
    return freq_hz * radial_velocity_ms / C

def find_signal(center_hz, seed=432, snr_db=18.0):
    """Inject a simulated narrowband craft signal into noise, then find it.

    Sample rate 1 MHz, 8192-point FFT. The craft transmits near the
    band centre with a Doppler offset; the finder must recover it.
    """
    rng = random.Random(seed)
    fs, n = 1_000_000.0, 8192
    true_offset = rng.uniform(-300_000, 300_000)       # Hz from centre
    velocity = true_offset * C / center_hz              # implied radial v
    sigma = 10 ** (-snr_db / 20)
    samples = []
    for t in range(n):
        phase = 2 * math.pi * true_offset * t / fs
        samples.append(complex(math.cos(phase), math.sin(phase)) +
                       complex(rng.gauss(0, sigma), rng.gauss(0, sigma)))
    spectrum = fft(samples)
    mags = [abs(s) for s in spectrum]
    peak = max(range(n), key=lambda k: mags[k])
    found_offset = peak * fs / n if peak <= n // 2 else (peak - n) * fs / n
    noise_floor = sorted(mags)[n // 2]
    return {
        "center_hz": center_hz,
        "true_offset_hz": round(true_offset, 1),
        "found_offset_hz": round(found_offset, 1),
        "error_hz": round(abs(found_offset - true_offset), 1),
        "bin_width_hz": round(fs / n, 1),
        "peak_over_noise_db": round(20 * math.log10(mags[peak] / noise_floor), 1),
        "implied_velocity_kms": round(velocity / 1000, 2),
    }

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--band", default="hydrogen",
                    choices=["hydrogen", "wifi24", "wifi5"])
    ap.add_argument("--seed", type=int, default=432)
    args = ap.parse_args()
    centers = {"hydrogen": HYDROGEN_LINE_HZ, "wifi24": 2_412e6, "wifi5": 5_180e6}
    result = find_signal(centers[args.band], seed=args.seed)
    result["band"] = args.band
    lat, lon = antipode(43.65, -79.38)   # Toronto -> opposite side
    result["toronto_antipode"] = [round(lat, 2), round(lon, 2)]
    result["relay"] = relay_path()
    print(json.dumps(result))

if __name__ == "__main__":
    main()
