# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""Tests for ant_switch.py using the mock backend (no hardware touched)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ant_switch as A


def make_switch(mix=False, idle=0):
    cfg = A.Config(
        backend="mock",
        antennas=[
            A.Antenna(1, "Dipole", 1),
            A.Antenna(2, "Loop", 2),
            A.Antenna(3, "Vertical", 3),
        ],
        mix_mode=mix,
        default_antenna=1,
        break_before_make_ms=1,
        settle_ms=1,
        idle_revert_minutes=idle,
    )
    backend = A.MockBackend(cfg)
    sw = A.AntennaSwitch(cfg, backend=backend)
    sw.selected = set()
    return sw, backend


class TestAntennaSwitch(unittest.TestCase):
    def setUp(self):
        A.LOCKOUT_FILE.unlink(missing_ok=True)

    def test_select_is_one_hot(self):
        sw, be = make_switch()
        sw.select(2)
        self.assertEqual(sw.selected, {2})
        self.assertEqual([c for c, on in be.state.items() if on], [2])

    def test_break_before_make_order(self):
        sw, be = make_switch()
        sw.select(1)
        be.log.clear()
        sw.select(3)
        # every OFF must come before the ch3=ON
        on_idx = be.log.index("ch3=ON")
        self.assertTrue(all(x.endswith("OFF") for x in be.log[:on_idx]))
        self.assertEqual(sw.selected, {3})

    def test_ground_all(self):
        sw, be = make_switch()
        sw.select(1)
        sw.ground_all()
        self.assertEqual(sw.selected, set())
        self.assertFalse(any(be.state.values()))
        self.assertEqual(sw.show_selected(), "Selected antennas: ")

    def test_select_zero_grounds(self):
        sw, _ = make_switch()
        sw.select(2)
        sw.select(0)
        self.assertEqual(sw.selected, set())

    def test_toggle(self):
        sw, _ = make_switch()
        sw.toggle(3)
        self.assertEqual(sw.selected, {3})
        sw.toggle(3)
        self.assertEqual(sw.selected, set())

    def test_unknown_antenna_rejected(self):
        sw, _ = make_switch()
        with self.assertRaises(ValueError):
            sw.select(9)

    def test_lockout_blocks_select_but_allows_ground(self):
        sw, _ = make_switch()
        A.LOCKOUT_FILE.write_text("storm\n")
        with self.assertRaises(PermissionError):
            sw.select(1)
        sw.ground_all()  # grounding always allowed
        A.LOCKOUT_FILE.unlink()

    def test_mix_mode_allows_multiple(self):
        sw, be = make_switch(mix=True)
        sw.select(1)
        sw.select(2)
        self.assertEqual(sw.selected, {1, 2})
        sw.deselect(1)
        self.assertEqual(sw.selected, {2})

    def test_idle_watchdog_reverts(self):
        sw, _ = make_switch(idle=0.001)  # 0.06 s
        sw.select(3)
        sw.last_change -= 10
        self.assertTrue(sw.idle_watchdog())
        self.assertEqual(sw.selected, {1})

    def test_cli_frontend_style(self):
        sw, _ = make_switch()
        self.assertEqual(A.cli(sw, ["+2"]), 0)
        self.assertEqual(sw.selected, {2})
        self.assertEqual(A.cli(sw, ["s"]), 0)
        self.assertEqual(A.cli(sw, ["g"]), 0)
        self.assertEqual(sw.selected, set())


if __name__ == "__main__":
    unittest.main(verbosity=2)
