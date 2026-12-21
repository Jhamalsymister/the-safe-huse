# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""Quantum Wave Radio — engineer tools (Python).

Reads the same config/radio_config.json the Elixir server uses, talks to the
running Elixir/Erlang radio over its JSON API, and provides offline analysis
that mirrors the Erlang math core (cross-checked in tests).

Legal scope: receive-only. REAL = live public CAMRAS band data.
RESEARCH = Born-rule wave-packet math. CONCEPT = quantum tuning metaphor.
No transmission path exists anywhere in this project.
"""

import argparse
import json
import math
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "radio_config.json"
DEFAULT_BASE = "http://127.0.0.1:8075"


def load_config(path: Path = CONFIG_PATH) -> dict:
    with path.open() as f:
        config = json.load(f)
    if config["radio"]["legal_mode"] != "receive-only":
        raise ValueError('radio.legal_mode must be "receive-only"')
    return config


def get_path(config: dict, dotted: str):
    node = config
    for key in dotted.split("."):
        node = node[key]
    return node


def set_path(config: dict, dotted: str, value) -> dict:
    keys = dotted.split(".")
    node = config
    for key in keys[:-1]:
        node = node.setdefault(key, {})
    node[keys[-1]] = value
    return config


def save_config(config: dict, path: Path = CONFIG_PATH) -> None:
    path.write_text(json.dumps(config, indent=2) + "\n")


# --- RESEARCH math (mirrors src/quantum_wave.erl; tests cross-check) ---

def probability_density(offset_khz: float, sigma_khz: float) -> float:
    if sigma_khz <= 0:
        raise ValueError("sigma must be positive")
    return (1.0 / (sigma_khz * math.sqrt(2.0 * math.pi))) * math.exp(
        -(offset_khz**2) / (2.0 * sigma_khz**2)
    )


def superposition_density(offset_khz: float, sigma_khz: float, states: int) -> float:
    if states < 1:
        raise ValueError("states must be >= 1")
    re = im = 0.0
    for i in range(states):
        center = (i - (states - 1) / 2.0) * sigma_khz
        x = offset_khz - center
        envelope = math.exp(-(x**2) / (4.0 * sigma_khz**2))
        re += envelope
    return (re * re + im * im) / states


def uncertainty_floor_us(bandwidth_khz: float) -> float:
    if bandwidth_khz <= 0:
        raise ValueError("bandwidth must be positive")
    return 1.0 / (4.0 * math.pi * bandwidth_khz * 1000.0) * 1e6


def doppler_shift_khz(frequency_mhz: float, velocity_km_s: float) -> float:
    """Non-relativistic Doppler shift: df = f * v / c (positive = approaching)."""
    c = 299_792.458
    return frequency_mhz * 1000.0 * velocity_km_s / c


# --- API client for the running Elixir server ---

def api_get(base: str, path: str) -> dict:
    with urllib.request.urlopen(base + path, timeout=20) as resp:
        return json.loads(resp.read().decode())


def api_adjust(base: str, key: str, value) -> dict:
    payload = json.dumps({"key": key, "value": value}).encode()
    req = urllib.request.Request(
        base + "/api/adjust", data=payload, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode())


def fetch_camras_bands(config: dict) -> list:
    """REAL data: public CAMRAS Dwingeloo WebSDR live band list."""
    import re

    url = config["sources"]["camras_bandinfo_url"]
    with urllib.request.urlopen(url, timeout=20) as resp:
        js = resp.read().decode("utf-8", "replace")
    bands = []
    # bandinfo.js: { centerfreq: 436650.000, samplerate: 2400.0, ..., name: '70cm sat' }
    # centerfreq/samplerate are kHz; edges are center ± samplerate/2.
    for center, rate, name in re.findall(
        r"centerfreq:\s*([\d.]+),\s*samplerate:\s*([\d.]+),.*?name:\s*'([^']+)'", js, re.S
    ):
        center_khz, half_khz = float(center), float(rate) / 2.0
        bands.append(
            {
                "name": name,
                "lo_mhz": round((center_khz - half_khz) / 1000.0, 4),
                "hi_mhz": round((center_khz + half_khz) / 1000.0, 4),
            }
        )
    return bands


# --- CLI ---

def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Quantum Wave Radio engineer tools (receive-only)")
    parser.add_argument("--base", default=DEFAULT_BASE, help="Elixir server base URL")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("config", help="print the JSON config")
    sub.add_parser("spectrum", help="fetch the wave-packet spectrum from the server")
    sub.add_parser("measure", help="run a Born-rule measurement on the server")
    sub.add_parser("bands", help="fetch REAL live CAMRAS bands")

    p_tune = sub.add_parser("tune", help="tune to a frequency (MHz)")
    p_tune.add_argument("frequency_mhz", type=float)

    p_adj = sub.add_parser("adjust", help="adjust a dotted config key via the server")
    p_adj.add_argument("key")
    p_adj.add_argument("value")

    p_off = sub.add_parser("offline", help="offline spectrum from JSON config (no server)")
    p_off.add_argument("--points", type=int, default=17)

    p_dop = sub.add_parser("doppler", help="Doppler shift for a velocity")
    p_dop.add_argument("frequency_mhz", type=float)
    p_dop.add_argument("velocity_km_s", type=float)

    args = parser.parse_args(argv)
    config = load_config()

    if args.cmd == "config":
        print(json.dumps(config, indent=2))
    elif args.cmd == "spectrum":
        data = api_get(args.base, "/api/spectrum")
        print(json.dumps({k: v for k, v in data.items() if k != "samples"}, indent=2))
        print(f"samples: {len(data['samples'])} points")
    elif args.cmd == "measure":
        print(json.dumps(api_get(args.base, "/api/measure"), indent=2))
    elif args.cmd == "bands":
        try:
            bands = fetch_camras_bands(config)
            print(json.dumps({"source": "CAMRAS Dwingeloo WebSDR", "label": "REAL", "bands": bands}, indent=2))
        except Exception as exc:  # network may be unavailable; report plainly
            print(f"CAMRAS fetch failed: {exc}", file=sys.stderr)
            return 1
    elif args.cmd == "tune":
        result = api_adjust(args.base, "tuner.center_frequency_mhz", args.frequency_mhz)
        print(json.dumps(result, indent=2))
    elif args.cmd == "adjust":
        try:
            value = float(args.value)
            if value.is_integer() and "." not in args.value:
                value = int(value)
        except ValueError:
            value = args.value
        print(json.dumps(api_adjust(args.base, args.key, value), indent=2))
    elif args.cmd == "offline":
        center = config["tuner"]["center_frequency_mhz"]
        bw = config["tuner"]["bandwidth_khz"]
        sigma = config["quantum"]["wave_packet_sigma_khz"]
        states = config["quantum"]["superposition_states"]
        print(f"Offline wave-packet spectrum (RESEARCH) — center {center} MHz, "
              f"bandwidth {bw} kHz, sigma {sigma} kHz, states {states}")
        print(f"Uncertainty floor: {uncertainty_floor_us(bw):.3f} us")
        for i in range(args.points):
            offset = -bw / 2 + bw * i / (args.points - 1)
            density = superposition_density(offset, sigma, states)
            bar = "#" * int(density * 400)
            print(f"{center + offset / 1000:12.6f} MHz  {offset:+9.2f} kHz  {density:.6f} {bar}")
    elif args.cmd == "doppler":
        shift = doppler_shift_khz(args.frequency_mhz, args.velocity_km_s)
        print(f"{args.frequency_mhz} MHz at {args.velocity_km_s} km/s -> shift {shift:+.3f} kHz, "
              f"tune {args.frequency_mhz + shift / 1000:.6f} MHz")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
