#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Natural construction material textures — original procedural art.
Drawn by Jhamal Symister, Ajax · GPL-2.0-or-later
Generates 1024x1024 BaseColor (_BC) + Roughness (_R, grayscale, emissive off)
for: wood planks, stone, brick, concrete, marble, sand, gravel,
terracotta, bamboo, slate. Tileable periodic noise.
Usage: python3 generate_natural_materials.py [--out Textures] [--seed 42]
"""
import argparse, os
import numpy as np
from PIL import Image

S = 1024

def periodic_noise(rng, cells):
    """Tileable value noise upscaled from a wrapping lattice."""
    lat = rng.random((cells, cells))
    # bilinear with wrap
    ys, xs = np.mgrid[0:S, 0:S]
    fx, fy = xs / S * cells, ys / S * cells
    x0, y0 = fx.astype(int) % cells, fy.astype(int) % cells
    x1, y1 = (x0 + 1) % cells, (y0 + 1) % cells
    tx, ty = fx - np.floor(fx), fy - np.floor(fy)
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    top = lat[y0, x0] * (1 - tx) + lat[y0, x1] * tx
    bot = lat[y1, x0] * (1 - tx) + lat[y1, x1] * tx
    return top * (1 - ty) + bot * ty

def fbm(rng, base=4, octaves=5):
    out, amp, tot = np.zeros((S, S)), 1.0, 0.0
    for o in range(octaves):
        out += amp * periodic_noise(rng, base * (2 ** o)); tot += amp; amp *= 0.55
    return out / tot

def shade(base_rgb, light):
    img = np.zeros((S, S, 3))
    for i, c in enumerate(base_rgb):
        img[..., i] = np.clip(c * light, 0, 255)
    return img

def save(name, bc, rough, out):
    Image.fromarray(np.clip(bc, 0, 255).astype(np.uint8)).save(os.path.join(out, f"T_{name}_BC.png"))
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8)).save(os.path.join(out, f"T_{name}_R.png"))
    print(name, "ok")

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", default="Textures")
    ap.add_argument("--seed", type=int, default=42); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rng = np.random.default_rng(a.seed)
    ys, xs = np.mgrid[0:S, 0:S].astype(float)
    u, v = xs / S, ys / S

    # Wood planks: horizontal planks, grain streaks, gaps
    n = fbm(rng, 4); grain = 0.5 + 0.5 * np.sin((v * 90 + n * 6) * 2 * np.pi)
    plank = (ys // 128).astype(int); tone = np.choose(plank % 4, [0.9, 1.0, 0.82, 0.95])
    gap = ((ys % 128) < 4) | ((xs + plank * 256) % 512 < 4)
    light = (0.72 + 0.38 * grain) * tone * (0.85 + 0.3 * n); light[gap] *= 0.35
    save("WoodPlanks", shade((150, 104, 62), light), np.clip(0.75 - 0.2 * grain + 0.2 * gap, 0, 1), a.out)

    # Stone: cellular-ish blocks with cracks
    n = fbm(rng, 6); crack = np.abs(n - 0.5) < 0.012
    light = 0.62 + 0.65 * n; light[crack] *= 0.45
    save("Stone", shade((128, 126, 120), light), np.clip(0.95 - 0.25 * n, 0, 1), a.out)

    # Brick: running bond, mortar lines
    row = (ys // 64).astype(int); off = (row % 2) * 128
    mortar = ((ys % 64) < 6) | (((xs + off) % 256) < 6)
    n = fbm(rng, 8); light = 0.75 + 0.45 * n
    bc = shade((156, 74, 54), light); bc[mortar] = shade((188, 180, 168), light)[mortar]
    save("Brick", bc, np.where(mortar, 0.95, 0.85 - 0.2 * n), a.out)

    # Concrete: smooth grey, stains, form lines
    n = fbm(rng, 3); fine = fbm(rng, 32, 3)
    light = 0.82 + 0.28 * n + 0.1 * fine
    light[(ys % 512) < 3] *= 0.7; light[(xs % 512) < 3] *= 0.7
    save("Concrete", shade((162, 162, 160), light), np.clip(0.9 - 0.15 * fine, 0, 1), a.out)

    # Marble: white with gold-grey veins
    n = fbm(rng, 4); vein = np.abs(np.sin((u * 3 + v * 1.5 + n * 4) * np.pi))
    vein = np.power(1 - vein, 12)
    light = 0.9 + 0.14 * n - 0.45 * vein
    bc = shade((238, 236, 232), light); bc[..., 0] += vein * 40; bc[..., 1] += vein * 22
    save("Marble", bc, np.clip(0.22 + 0.25 * vein, 0, 1), a.out)

    # Sand: fine grain ripples
    n = fbm(rng, 48, 3); ripple = 0.5 + 0.5 * np.sin((v * 24 + n * 3) * 2 * np.pi)
    light = 0.8 + 0.3 * n + 0.12 * ripple
    save("Sand", shade((216, 188, 140), light), np.clip(1.0 - 0.15 * n, 0, 1), a.out)

    # Gravel: many pebbles (random discs, wrapped)
    bc = shade((110, 106, 100), 0.7 + 0.4 * fbm(rng, 16, 3))
    rough = np.full((S, S), 0.95)
    for _ in range(900):
        cx, cy, r = rng.integers(0, S), rng.integers(0, S), rng.integers(8, 30)
        tone = rng.uniform(0.55, 1.25); warm = rng.uniform(0.9, 1.1)
        for dy in (-S, 0, S):
            for dx in (-S, 0, S):
                y0, y1 = max(0, cy+dy-r), min(S, cy+dy+r)
                x0, x1 = max(0, cx+dx-r), min(S, cx+dx+r)
                if y1 <= y0 or x1 <= x0: continue
                yy, xx = np.mgrid[y0:y1, x0:x1]
                m = (xx - cx - dx) ** 2 + (yy - cy - dy) ** 2 <= r * r
                hl = 1 - ((xx - cx - dx) ** 2 + (yy - cy - dy) ** 2) / (r * r)
                sub = bc[yy, xx]; sub[m] = np.clip(np.array([128*warm, 122, 114]) * tone * (0.65 + 0.5 * hl[m])[:, None], 0, 255)
                bc[yy, xx] = sub
    save("Gravel", bc, rough, a.out)

    # Terracotta: warm clay tiles
    n = fbm(rng, 6); tile = ((ys % 256) < 5) | ((xs % 256) < 5)
    light = 0.78 + 0.4 * n; light[tile] *= 0.5
    save("Terracotta", shade((178, 96, 66), light), np.clip(0.88 - 0.18 * n, 0, 1), a.out)

    # Bamboo: vertical culms with nodes
    culm = np.abs(((xs % 128) / 128) - 0.5) * 2
    node = (ys % 256) < 8; n = fbm(rng, 8)
    light = (1.05 - 0.45 * culm ** 2) * (0.88 + 0.2 * n); light[node] *= 0.62
    save("Bamboo", shade((176, 168, 96), light), np.clip(0.55 + 0.3 * culm, 0, 1), a.out)

    # Slate: dark layered stone
    n = fbm(rng, 5); layer = 0.5 + 0.5 * np.sin((v * 40 + n * 5) * 2 * np.pi)
    light = 0.55 + 0.5 * n + 0.18 * layer
    save("Slate", shade((74, 80, 92), light), np.clip(0.8 - 0.3 * layer, 0, 1), a.out)

if __name__ == "__main__":
    main()
