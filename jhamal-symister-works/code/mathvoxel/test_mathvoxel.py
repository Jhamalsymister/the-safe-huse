# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

"""Tests for MathVoxel: the math, the generators, and the VOX writer."""
import os
import struct
import tempfile
import unittest

from mathvoxel import (BASE_FREQUENCY, SCRIPTURE_TONES, VoxelModel,
                       digital_root, frequency_terrain, harmonics,
                       octave_ladder, render_binary, scripture_tones,
                       subdivide_minis, write_vox)


class TestMathCore(unittest.TestCase):
    def test_scripture_tones(self):
        self.assertEqual(scripture_tones(), [396, 417, 528, 639, 741, 852])
        self.assertEqual(SCRIPTURE_TONES, scripture_tones())

    def test_432_octaves_all_root_9(self):
        ladder = octave_ladder()
        self.assertEqual(ladder, [27, 54, 108, 216, 432, 864, 1728])
        self.assertTrue(all(digital_root(f) == 9 for f in ladder))

    def test_harmonics(self):
        self.assertEqual(harmonics(BASE_FREQUENCY, 4), [432, 864, 1296, 1728])

    def test_digital_root(self):
        self.assertEqual(digital_root(528), 6)
        self.assertEqual(digital_root(0), 0)
        with self.assertRaises(ValueError):
            digital_root(-1)


class TestGenerators(unittest.TestCase):
    def test_terrain_deterministic(self):
        a = frequency_terrain(size=12)
        b = frequency_terrain(size=12)
        self.assertEqual(a.cells, b.cells)
        self.assertGreater(len(a), 0)
        self.assertEqual(a.size()[0], 12)

    def test_render_binary(self):
        model = render_binary(528)  # 528 = 1000010000, ten bits
        self.assertEqual(model.size()[0], 10)
        self.assertEqual(model.get(0, 0, 5), 9)   # leading 1 -> gold, tall
        self.assertIsNone(model.get(1, 0, 5))     # 0 -> short column
        self.assertEqual(model.get(1, 0, 1), 6)

    def test_minis_multiply_by_27(self):
        model = VoxelModel()
        model.set(0, 0, 0, 4)
        model.set(1, 0, 0, 9)
        minis = subdivide_minis(model)
        self.assertEqual(len(minis), 2 * 27)
        self.assertEqual(minis.size(), (6, 3, 3))
        self.assertLessEqual(len(minis.palette), 255)


class TestVoxWriter(unittest.TestCase):
    def test_round_trip_counts(self):
        model = frequency_terrain(size=8)
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'out.vox')
            write_vox(model, path)
            with open(path, 'rb') as f:
                data = f.read()
        self.assertEqual(data[:4], b'VOX ')
        version, = struct.unpack('<i', data[4:8])
        self.assertEqual(version, 150)
        size_at = data.index(b'SIZE')
        sx, sy, sz = struct.unpack('<iii', data[size_at + 12:size_at + 24])
        self.assertEqual((sx, sy, sz), model.size())
        xyzi_at = data.index(b'XYZI')
        count, = struct.unpack('<i', data[xyzi_at + 12:xyzi_at + 16])
        self.assertEqual(count, len(model))


if __name__ == '__main__':
    unittest.main(verbosity=2)
