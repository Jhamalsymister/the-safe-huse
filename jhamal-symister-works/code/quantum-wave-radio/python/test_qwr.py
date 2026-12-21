# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""Tests for the Quantum Wave Radio Python tools. Run: python test_qwr.py"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import qwr


def check(name, condition):
    status = "PASS" if condition else "FAIL"
    print(f"{status} {name}")
    if not condition:
        raise SystemExit(f"FAILED: {name}")


config = qwr.load_config()
check("config is receive-only", config["radio"]["legal_mode"] == "receive-only")
check("panel sections exist", len(config["panel"]["sections"]) == 2)
check("hydrogen band present", any(b["frequency_mhz"] == 1420.40575177 for b in config["bands"]))

check("get_path", qwr.get_path(config, "tuner.mode") == "USB")
updated = qwr.set_path(json_copy := qwr.load_config(), "tuner.gain_db", 33.5)
check("set_path", qwr.get_path(updated, "tuner.gain_db") == 33.5)

# Born density integrates to ~1 and peaks at center
sigma = 12.5
total = sum(qwr.probability_density(x * 0.1, sigma) * 0.1 for x in range(-2000, 2001))
check("density integrates to 1", abs(total - 1.0) < 0.01)
check("density peaks at 0", qwr.probability_density(0, sigma) > qwr.probability_density(10, sigma))

# Superposition with 1 state equals plain packet density shape (envelope squared / 1)
check("superposition positive", qwr.superposition_density(0, sigma, 4) > 0)
check("superposition symmetric", abs(
    qwr.superposition_density(5, sigma, 4) - qwr.superposition_density(-5, sigma, 4)) < 1e-9)

check("uncertainty floor", abs(qwr.uncertainty_floor_us(250.0) - 0.318) < 0.01)
check("doppler HI at -54 km/s", abs(qwr.doppler_shift_khz(1420.40575177, -54.0) + 255.9) < 1.0)

print("All Python tests passed.")
