#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Original gold space textures for Unreal Engine 5 import.
Drawn by Jhamal Symister, Ajax. GPL-2.0-or-later.
Not Epic Games assets. Unreal Engine is a trademark of Epic Games, Inc.
Run: python3 generate_textures.py  (needs Pillow)
"""
import math, random, os
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

S = 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "Textures")
GOLD = (212, 175, 55); LIGHT = (255, 224, 130); DARK = (5, 5, 12)

def base():
    img = Image.new("RGB", (S, S), DARK)
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = y / S
        d.line([(0, y), (S, y)], fill=(int(5+10*t), int(5+8*t), int(12+18*t)))
    return img

def stars(d, rng, n=700):
    for _ in range(n):
        x, y = rng.uniform(0, S), rng.uniform(0, S); r = rng.uniform(0.5, 2.2)
        c = rng.choice([(255,255,255), LIGHT, GOLD])
        d.ellipse([x-r, y-r, x+r, y+r], fill=c)

def gold_waves(rng):
    img = base(); d = ImageDraw.Draw(img, "RGBA")
    for i in range(28):
        y0 = i * 38; pts = [(x, y0 + 60*math.sin(x/140 + i*0.7)) for x in range(0, S+1, 8)]
        d.line(pts, fill=GOLD + (90 + i*5,), width=3)
    stars(d, rng, 200); return img

def quantum_orbits(rng):
    img = base(); d = ImageDraw.Draw(img, "RGBA"); cx = cy = S//2
    for i in range(9):
        r = 70 + i*52
        d.ellipse([cx-r, cy-r*0.62, cx+r, cy+r*0.62], outline=GOLD+(160,), width=2)
        a = rng.uniform(0, 6.28); x, y = cx + r*math.cos(a), cy + r*0.62*math.sin(a)
        d.ellipse([x-9, y-9, x+9, y+9], fill=LIGHT)
    d.ellipse([cx-34, cy-34, cx+34, cy+34], fill=GOLD)
    stars(d, rng, 350); return img

def geo_arcs(rng):
    img = base(); d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([-S*0.55, S*0.55, S*1.55, S*2.6], outline=(90,140,255,200), width=5)
    for i in range(7):
        r = 300 + i*95
        d.arc([S/2-r, S*1.55-r, S/2+r, S*1.55+r], 200, 340, fill=GOLD+(170,), width=3)
        a = math.radians(rng.uniform(215, 325))
        x, y = S/2 + r*math.cos(a), S*1.55 + r*math.sin(a)
        d.rectangle([x-10, y-6, x+10, y+6], fill=LIGHT)
    stars(d, rng); return img

def nebula_gold(rng):
    img = base(); layer = Image.new("RGB", (S, S), (0,0,0)); d = ImageDraw.Draw(layer)
    for _ in range(260):
        x, y = rng.gauss(S/2, 230), rng.gauss(S/2, 230); r = rng.uniform(40, 170)
        c = rng.choice([(60,42,8), (90,64,14), (40,30,60), (110,80,20)])
        d.ellipse([x-r, y-r, x+r, y+r], fill=c)
    img = Image.blend(img, Image.blend(img, layer, 0.55).filter(ImageFilter.GaussianBlur(38)), 0.8)
    stars(ImageDraw.Draw(img), rng, 900); return img

def binary_rain(rng):
    img = base(); d = ImageDraw.Draw(img, "RGBA")
    for col in range(0, S, 26):
        y = rng.uniform(-300, 0)
        while y < S:
            d.text((col, y), rng.choice("01"), fill=GOLD+(rng.randint(60,255),))
            y += 22
    return img

def ash_swirl(rng):
    img = base(); d = ImageDraw.Draw(img, "RGBA"); cx = cy = S//2
    for i in range(900):
        t = i / 900 * 9; r = 18 + t*52
        x, y = cx + r*math.cos(t), cy + r*math.sin(t)*0.78
        c = rng.choice([(180,180,190), GOLD, (255,140,60)])
        d.ellipse([x-3, y-3, x+3, y+3], fill=c+(170,))
    stars(d, rng, 250); return img

STYLES = {"T_GoldWaves": gold_waves, "T_QuantumOrbits": quantum_orbits,
          "T_GeoArcs": geo_arcs, "T_NebulaGold": nebula_gold,
          "T_BinaryRain": binary_rain, "T_AshSwirl": ash_swirl}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, fn in STYLES.items():
        img = fn(random.Random(42))
        img.save(os.path.join(OUT, name + "_BC.png"))            # Base Color
        em = ImageEnhance.Brightness(img).enhance(1.7).filter(ImageFilter.GaussianBlur(2))
        em.save(os.path.join(OUT, name + "_E.png"))              # Emissive
        print(name, img.size)
    print("Done:", len(STYLES)*2, "textures in", OUT)
