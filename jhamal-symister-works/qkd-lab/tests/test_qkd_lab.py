# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from qkd_lab import core, link

class TestQKD(unittest.TestCase):
    def test_gen_exact_bits(self):
        r = core.generate_key(512, eta=0.01, qber=0.02, cores=1)
        self.assertEqual(r.key_bits, 512)
        self.assertEqual(len(r.key), 64)
    def test_high_qber_aborts(self):
        with self.assertRaises(core.QKDAbort):
            core.generate_key(256, eta=0.01, qber=0.2, cores=1)
    def test_goes19_geometry(self):
        look = link.look_angles(43.85, -79.02, 0.0, -75.2, link.GEO_RADIUS_KM)
        self.assertAlmostEqual(look.elevation_deg, 39.3, delta=0.5)

if __name__ == "__main__":
    unittest.main()
