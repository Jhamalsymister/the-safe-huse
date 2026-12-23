<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# MathVoxel

Build voxel models out of math — by Jhamal Symister.

`mathvoxel.py` turns numbers, frequencies and functions into MagicaVoxel
`.vox` models, with no dependencies beyond the Python standard library.

## Install

```bash
pip install mathvoxel
```

## Quickstart

```python
from mathvoxel import frequency_terrain, render_binary, scripture_tones, write_vox

print(scripture_tones())          # [396, 417, 528, 639, 741, 852]

world = frequency_terrain()       # 432-harmonic heightfield
write_vox(world, "world.vox")     # open it in MagicaVoxel or Goxel

bits = render_binary(528)         # 528 = 1000010000, as voxel columns
write_vox(bits, "528-binary.vox")
```

## What's inside

- **Math core** — digital roots, the binary-scripture tone set
  (396, 417, 528, 639, 741, 852) derived from the Numbers 7
  digit-reduction grid, the 432 Hz octave ladder (27, 54, 108, 216, 432,
  864, 1728 — every rung reduces to digital root 9), and harmonics.
- **Frequency terrain** — a heightfield whose waves are the harmonics of
  a base frequency (432 Hz by default) plus the 528 tone, coloured by
  height band: water, sand, grass, rock, snow.
- **Binary renders** — a number's bits drawn as voxel columns
  (1 = tall gold column, 0 = short rock column).
- **Minis subdivision** — every voxel split into 3x3x3 = 27 minis with
  pre-shaded palette variants, staying inside the 255-colour cap.
- **VOX writer** — dependency-free MagicaVoxel VOX 150 export
  (MAIN / SIZE / XYZI / RGBA), openable in MagicaVoxel and Goxel and
  exportable to .obj/.fbx for game engines.

## Run the demo from source

```bash
python3 mathvoxel.py        # demo: builds three .vox files
python3 -m unittest test_mathvoxel -v
```

The demo writes:

- `mathvoxel-world.vox` — the 432-harmonic frequency terrain
- `mathvoxel-world-minis.vox` — the same world subdivided into minis
- `mathvoxel-528-binary.vox` — the number 528 (1000010000) as columns
