# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""MathVoxel — build voxel models out of math.

Turns numbers, frequencies and functions into MagicaVoxel .vox models:

- digital roots and the binary-scripture tone set (396, 417, 528, 639,
  741, 852) derived from the Numbers 7 digit-reduction grid,
- the 432 Hz octave ladder (27, 54, 108, 216, 432, 864, 1728 — every
  rung reduces to digital root 9),
- frequency terrain: a heightfield whose waves are the harmonics of a
  base frequency,
- binary renders: a number's bits drawn as voxel columns,
- minis subdivision: every voxel split into 3x3x3 = 27 minis,
- a dependency-free MagicaVoxel VOX 150 writer.

By Jhamal Symister.
"""
import math
import struct

# ---------------------------------------------------------------- math core

def digital_root(n: int) -> int:
    """Pythagorean reduction: sum digits until one digit remains."""
    if n < 0:
        raise ValueError("digital_root expects a non-negative integer")
    return 0 if n == 0 else 1 + (n - 1) % 9

def scripture_tones():
    """Derive the six tones from the Numbers 7 verse grid (rows -> columns)."""
    rows = [[digital_root(v) for v in range(12 + r * 6, 18 + r * 6)]
            for r in range(3)]
    return [int(''.join(str(rows[r][c]) for r in range(3))) for c in range(6)]

SCRIPTURE_TONES = scripture_tones()          # [396, 417, 528, 639, 741, 852]
BASE_FREQUENCY = 432

def octave_ladder(base: int = BASE_FREQUENCY, down: int = 4, up: int = 2):
    """Octaves of the base frequency: base/16 ... base*4 for 432."""
    return [base // (2 ** k) for k in range(down, 0, -1)] + \
           [base * (2 ** k) for k in range(0, up + 1)]

def harmonics(base: int = BASE_FREQUENCY, count: int = 8):
    return [base * k for k in range(1, count + 1)]

# ---------------------------------------------------------------- voxel model

# Terrain palette (RGBA), index 0 in the file is reserved/empty.
PALETTE = [
    (38, 92, 168, 255),    # 1 water
    (72, 132, 205, 255),   # 2 shallow water
    (216, 192, 128, 255),  # 3 sand
    (96, 168, 72, 255),    # 4 grass
    (64, 138, 58, 255),    # 5 deep grass
    (128, 124, 118, 255),  # 6 rock
    (168, 164, 158, 255),  # 7 high rock
    (245, 245, 245, 255),  # 8 snow
    (212, 175, 55, 255),   # 9 gold
    (140, 30, 30, 255),    # 10 marker red
]

class VoxelModel:
    """A sparse voxel grid: {(x, y, z): palette_index (1-based)}."""

    def __init__(self, palette=None):
        self.cells = {}
        self.palette = list(palette) if palette else list(PALETTE)

    def set(self, x, y, z, color):
        if not 1 <= color <= 255:
            raise ValueError("color index must be 1..255")
        self.cells[(int(x), int(y), int(z))] = int(color)

    def get(self, x, y, z, default=None):
        return self.cells.get((x, y, z), default)

    def __len__(self):
        return len(self.cells)

    def size(self):
        if not self.cells:
            return (0, 0, 0)
        xs = [c[0] for c in self.cells]
        ys = [c[1] for c in self.cells]
        zs = [c[2] for c in self.cells]
        return (max(xs) + 1, max(ys) + 1, max(zs) + 1)

    def column(self, x, y, height, color):
        for z in range(height):
            self.set(x, y, z, color)

# ---------------------------------------------------------------- generators

def band_color(height, max_height):
    """Terrain colour by relative height."""
    t = height / max(1, max_height)
    if t <= 0.08:
        return 1
    if t <= 0.16:
        return 2
    if t <= 0.24:
        return 3
    if t <= 0.55:
        return 4
    if t <= 0.72:
        return 5
    if t <= 0.88:
        return 6
    if t <= 0.96:
        return 7
    return 8

def frequency_terrain(size: int = 24, base: int = BASE_FREQUENCY,
                      max_height: int = 14) -> VoxelModel:
    """Heightfield whose waves are harmonics of the base frequency.

    Height(x, y) mixes sine waves with wavelengths set by the first
    harmonics of `base` and one scripture tone, so the land itself is
    shaped by the frequency math. Deterministic: same inputs, same world.
    """
    waves = [(base * k) / 1000.0 for k in (1, 2, 3)] + \
            [SCRIPTURE_TONES[2] / 1000.0]  # 528
    heights = {}
    raw_max = 0.0
    for x in range(size):
        for y in range(size):
            h = 0.0
            for i, w in enumerate(waves):
                h += math.sin(x * w * 0.55 + i * 1.7) * math.cos(y * w * 0.45 + i)
            heights[(x, y)] = h
            raw_max = max(raw_max, abs(h))
    model = VoxelModel()
    for (x, y), h in heights.items():
        height = 1 + int(((h / raw_max) * 0.5 + 0.5) * (max_height - 1))
        model.column(x, y, height, band_color(height, max_height))
    return model

def render_binary(number: int, one_height: int = 6, zero_height: int = 2,
                  color_one: int = 9, color_zero: int = 6) -> VoxelModel:
    """Draw a number's binary bits as a row of voxel columns (MSB first)."""
    bits = format(number, 'b')
    model = VoxelModel()
    for i, bit in enumerate(bits):
        if bit == '1':
            model.column(i, 0, one_height, color_one)
        else:
            model.column(i, 0, zero_height, color_zero)
    return model

def subdivide_minis(model: VoxelModel, factor: int = 3) -> VoxelModel:
    """Split every voxel into factor^3 minis (27 at factor 3).

    Each source colour gets three pre-shaded variants so minis carry a
    little surface variation while staying inside the 255-colour cap.
    """
    shades = {}
    palette = []
    for idx, (r, g, b, a) in enumerate(model.palette, start=1):
        variants = []
        for scale in (0.88, 1.0, 1.1):
            palette.append((min(255, int(r * scale)), min(255, int(g * scale)),
                            min(255, int(b * scale)), a))
            variants.append(len(palette))
        shades[idx] = variants
    minis = VoxelModel(palette=palette)
    n = 0
    for (x, y, z), color in model.cells.items():
        variants = shades[color]
        for dx in range(factor):
            for dy in range(factor):
                for dz in range(factor):
                    v = variants[(dx + dy + dz + n) % 3]
                    minis.set(x * factor + dx, y * factor + dy,
                              z * factor + dz, v)
        n += 1
    return minis

# ---------------------------------------------------------------- VOX writer

def _chunk(tag: bytes, content: bytes, children: bytes = b'') -> bytes:
    return tag + struct.pack('<ii', len(content), len(children)) + content + children

def write_vox(model: VoxelModel, path: str):
    """Write a MagicaVoxel VOX 150 file (single model, RGBA palette)."""
    sx, sy, sz = model.size()
    size_chunk = _chunk(b'SIZE', struct.pack('<iii', sx, sy, sz))
    xyzi = struct.pack('<i', len(model.cells))
    for (x, y, z), color in sorted(model.cells.items()):
        xyzi += struct.pack('<BBBB', x, y, z, color)
    xyzi_chunk = _chunk(b'XYZI', xyzi)
    rgba = b''
    for i in range(256):
        if 1 <= i <= len(model.palette):
            rgba += struct.pack('<BBBB', *model.palette[i - 1])
        else:
            rgba += struct.pack('<BBBB', 0, 0, 0, 255)
    rgba_chunk = _chunk(b'RGBA', rgba)
    main = _chunk(b'MAIN', b'', size_chunk + xyzi_chunk + rgba_chunk)
    with open(path, 'wb') as f:
        f.write(b'VOX ' + struct.pack('<i', 150) + main)

# ---------------------------------------------------------------- demo

def main():
    tones = scripture_tones()
    ladder = octave_ladder()
    print("Scripture tones:", tones)
    print("432 octave ladder:", ladder,
          "-> digital roots:", [digital_root(f) for f in ladder])
    world = frequency_terrain()
    write_vox(world, 'mathvoxel-world.vox')
    print(f"frequency_terrain: {len(world)} voxels, size {world.size()} "
          f"-> mathvoxel-world.vox")
    minis = subdivide_minis(world)
    write_vox(minis, 'mathvoxel-world-minis.vox')
    print(f"minis x27: {len(minis)} voxels, size {minis.size()} "
          f"-> mathvoxel-world-minis.vox")
    bits = render_binary(528)
    write_vox(bits, 'mathvoxel-528-binary.vox')
    print(f"render_binary(528): {len(bits)} voxels "
          f"(528 = {format(528, 'b')}) -> mathvoxel-528-binary.vox")

if __name__ == '__main__':
    main()
