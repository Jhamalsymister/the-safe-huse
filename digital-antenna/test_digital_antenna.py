# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Tests for Digital Antenna: design math, patterns, link, digital chain."""
import math
import random
import unittest

from digital_antenna import (WIFI_BANDS, array_factor, ascii_pattern,
                             bit_error_rate, dipole_length, dipole_pattern,
                             friis_rx_power_dbm, fspl_db, monopole_length,
                             patch_antenna, spectrum_magnitudes,
                             steering_phase, wavelength, yagi_3element)


class TestDesign(unittest.TestCase):
    def test_wavelength_24ghz(self):
        self.assertAlmostEqual(wavelength(2_412e6) * 100, 12.43, places=2)

    def test_dipole_is_half_wave(self):
        f = WIFI_BANDS["2.4 GHz ch1"]
        self.assertAlmostEqual(dipole_length(f, 1.0), wavelength(f) / 2)
        self.assertAlmostEqual(monopole_length(f, 1.0), wavelength(f) / 4)

    def test_yagi_element_order(self):
        y = yagi_3element(2_412e6)
        self.assertGreater(y["reflector_length"], y["driven_length"])
        self.assertGreater(y["driven_length"], y["director_length"])

    def test_patch_smaller_at_higher_freq(self):
        low = patch_antenna(2_412e6)
        high = patch_antenna(5_180e6)
        self.assertLess(high["length"], low["length"])


class TestPatterns(unittest.TestCase):
    def test_dipole_max_broadside_null_endfire(self):
        self.assertAlmostEqual(dipole_pattern(90), 1.0, places=6)
        self.assertAlmostEqual(dipole_pattern(0), 0.0, places=6)

    def test_array_steers_to_30(self):
        phase = steering_phase(0.5, 30)
        peak = max(range(-90, 91),
                   key=lambda t: array_factor(8, 0.5, phase, t))
        self.assertEqual(peak, 30)
        self.assertAlmostEqual(array_factor(8, 0.5, phase, 30), 1.0, places=6)

    def test_ascii_pattern_width(self):
        self.assertEqual(len(ascii_pattern(lambda t: 0.5, 41)), 41)


class TestLink(unittest.TestCase):
    def test_fspl_known_value(self):
        # 2.412 GHz over 1 km free space is about 100.1 dB
        self.assertAlmostEqual(fspl_db(2_412e6, 1000), 100.1, delta=0.2)

    def test_friis(self):
        rx = friis_rx_power_dbm(20, 0, 0, 2_412e6, 1000)
        self.assertAlmostEqual(rx, 20 - fspl_db(2_412e6, 1000))


class TestDigitalChain(unittest.TestCase):
    def test_ber_drops_with_snr(self):
        rng = random.Random(1)
        bits = [rng.randint(0, 1) for _ in range(4000)]
        self.assertGreater(bit_error_rate(bits, 0), bit_error_rate(bits, 10))
        self.assertEqual(bit_error_rate(bits, 20), 0.0)

    def test_spectrum_peak_at_tone(self):
        samples = [math.sin(2 * math.pi * 8 * t / 128) for t in range(128)]
        mags = spectrum_magnitudes(samples)
        self.assertEqual(max(range(len(mags)), key=lambda k: mags[k]), 8)


if __name__ == '__main__':
    unittest.main(verbosity=2)
