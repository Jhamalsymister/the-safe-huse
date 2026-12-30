#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Wallpaper Lab — computer-graphics iPhone wallpapers.
Drawn by Jhamal Symister, Ajax. GPL-2.0-or-later.
Python stdlib + Pillow. Generates 1170x2532 PNGs locally; nothing is uploaded.
Usage:
  python3 wallpaper_lab.py generate [--style NAME] [--seed N] [--out DIR]
  python3 wallpaper_lab.py selftest
Styles: gold-waves, quantum-orbits, geo-arcs, binary-rain, ash-swirl, gold-waves-deep
"""
import argparse, math, random, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1170, 2532
GOLD = (212, 175, 55); BRIGHT = (255, 215, 120); PALE = (255, 240, 200)
DEEP = (8, 6, 3); CREDIT = "Drawn by Jhamal Symister · Ajax"

def bg(top=(18, 13, 5), bottom=(4, 3, 2)):
    small = Image.new("RGB", (1, 256))
    for y in range(256):
        t = y / 255
        small.putpixel((0, y), tuple(int(top[i] + (bottom[i]-top[i])*t) for i in range(3)))
    return small.resize((W, H))

def glow(img, radius=18):
    return Image.blend(img, img.filter(ImageFilter.GaussianBlur(radius)), 0.55)

def credit(img):
    d = ImageDraw.Draw(img, "RGBA")
    try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 30)
    except Exception: font = ImageFont.load_default()
    tw = d.textlength(CREDIT, font=font)
    d.text(((W-tw)/2, H-92), CREDIT, font=font, fill=(255, 226, 160, 165))
    return img

def gold_waves(seed, deep=False):
    rng = random.Random(seed); img = bg((26,18,6) if deep else (20,14,5)); d = ImageDraw.Draw(img, "RGBA")
    for k in range(46):
        y0 = 350 + k*46; amp = rng.uniform(60, 190); ph = rng.uniform(0, 6.28)
        pts = [(x, y0 + amp*math.sin(x/210 + ph) + 42*math.sin(x/71 + ph*2)) for x in range(0, W+1, 14)]
        a = int(38 + 190*math.exp(-abs(k-23)/13))
        d.line(pts, fill=(*GOLD, a), width=5 if k % 6 == 0 else 2)
    for _ in range(240):
        x, y = rng.uniform(0, W), rng.uniform(0, H); r = rng.uniform(1, 3.4)
        d.ellipse([x-r, y-r, x+r, y+r], fill=(*BRIGHT, rng.randint(60, 210)))
    return credit(glow(img, 12))

def quantum_orbits(seed):
    rng = random.Random(seed); img = bg((10,10,22), (3,3,8)); d = ImageDraw.Draw(img, "RGBA")
    cx, cy = W/2, H*0.44
    for ring in range(9):
        rx, ry = 120+ring*62, 52+ring*30; rot = ring*0.42 + rng.uniform(-.08,.08)
        pts = []
        for t in range(0, 361, 3):
            a = math.radians(t); x, y = rx*math.cos(a), ry*math.sin(a)
            pts.append((cx + x*math.cos(rot)-y*math.sin(rot), cy + x*math.sin(rot)+y*math.cos(rot)))
        d.line(pts+[pts[0]], fill=(*GOLD, 235-ring*17), width=3)
        a = rng.uniform(0, 6.28); x, y = rx*math.cos(a), ry*math.sin(a)
        px, py = cx + x*math.cos(rot)-y*math.sin(rot), cy + x*math.sin(rot)+y*math.cos(rot)
        d.ellipse([px-13, py-13, px+13, py+13], fill=(*BRIGHT, 255))
        d.ellipse([px-30, py-30, px+30, py+30], outline=(*GOLD, 110), width=2)
    d.ellipse([cx-58, cy-58, cx+58, cy+58], fill=(*PALE, 255))
    d.ellipse([cx-96, cy-96, cx+96, cy+96], outline=(*BRIGHT, 150), width=3)
    for _ in range(380):
        x, y = rng.uniform(0,W), rng.uniform(0,H); r = rng.uniform(.8,2.6)
        d.ellipse([x-r,y-r,x+r,y+r], fill=(255,244,214,rng.randint(50,220)))
    return credit(glow(img, 14))

def geo_arcs(seed):
    rng = random.Random(seed); img = bg((6,12,24), (2,3,8)); d = ImageDraw.Draw(img, "RGBA")
    ex, ey, er = W/2, H+520, 1050  # Earth limb
    d.ellipse([ex-er, ey-er, ex+er, ey+er], fill=(10,32,58,255), outline=(*BRIGHT,255), width=6)
    for i in range(14):  # latitude arcs
        rr = er-70-i*58
        d.arc([ex-rr, ey-rr, ex+rr, ey+rr], 205, 335, fill=(*GOLD, 90), width=2)
    sats = [(0.20,0.30),(0.50,0.16),(0.80,0.30),(0.35,0.48),(0.66,0.48)]
    gx, gy = W/2, H-430  # Ajax ground station glow
    for fx, fy in sats:
        sx, sy = W*fx, H*fy
        d.line([(gx,gy),(sx,sy)], fill=(*BRIGHT,150), width=3)
        d.rectangle([sx-46,sy-16,sx+46,sy+16], outline=(*PALE,255), width=5)  # bus
        d.rectangle([sx-150,sy-10,sx-52,sy+10], fill=(*GOLD,220))            # panels
        d.rectangle([sx+52,sy-10,sx+150,sy+10], fill=(*GOLD,220))
        d.ellipse([sx-10,sy-10,sx+10,sy+10], fill=(*BRIGHT,255))
    for r in (26, 70, 120):
        d.ellipse([gx-r,gy-r,gx+r,gy+r], outline=(*BRIGHT,190), width=3)
    for _ in range(420):
        x,y = rng.uniform(0,W), rng.uniform(0,H*0.8); r=rng.uniform(.8,2.8)
        d.ellipse([x-r,y-r,x+r,y+r], fill=(255,246,220,rng.randint(60,230)))
    return credit(glow(img, 12))

def binary_rain(seed):
    rng = random.Random(seed); img = bg((12,9,2), (2,2,1)); d = ImageDraw.Draw(img, "RGBA")
    try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", 44)
    except Exception: font = ImageFont.load_default()
    for col in range(26):
        x = 18 + col*45; y = rng.uniform(-900, 300); length = rng.randint(14, 42)
        for i in range(length):
            yy = y + i*52
            if 0 <= yy < H:
                a = int(255*(i+1)/length)
                d.text((x, yy), rng.choice("01"), font=font, fill=(*BRIGHT, a) if i==length-1 else (*GOLD, int(a*0.75)))
    return credit(glow(img, 8))

def ash_swirl(seed):
    rng = random.Random(seed); img = bg((24,14,10), (6,4,4)); d = ImageDraw.Draw(img, "RGBA")
    cx, cy = W/2, H*0.42
    for arm in range(5):
        pts = []
        for t in range(0, 720, 4):
            a = math.radians(t) + arm*1.257; r = 18 + t*0.92
            pts.append((cx + r*math.cos(a)*0.92, cy + r*math.sin(a)*1.28))
        for wdt, alpha in ((26,34),(13,70),(5,190)):
            d.line(pts, fill=(232,164,92,alpha), width=wdt)
    d.ellipse([cx-70,cy-70,cx+70,cy+70], fill=(255,196,110,255))
    for _ in range(900):  # ash particles
        x,y = rng.uniform(0,W), rng.uniform(0,H); r=rng.uniform(1,4.5)
        c = rng.choice([(210,190,170),(255,170,90),(150,135,125)])
        d.ellipse([x-r,y-r,x+r,y+r], fill=(*c, rng.randint(50,200)))
    return credit(glow(img, 16))

STYLES = {
    "gold-waves": lambda s: gold_waves(s),
    "gold-waves-deep": lambda s: gold_waves(s, deep=True),
    "quantum-orbits": quantum_orbits,
    "geo-arcs": geo_arcs,
    "binary-rain": binary_rain,
    "ash-swirl": ash_swirl,
}

def generate(style, seed, outdir):
    outdir = Path(outdir); outdir.mkdir(parents=True, exist_ok=True)
    path = outdir / f"{style}-{seed}.png"
    STYLES[style](seed).save(path, "PNG")
    return path

def selftest():
    import tempfile
    with tempfile.TemporaryDirectory() as td:
        for i, style in enumerate(STYLES):
            p = generate(style, 100+i, td)
            with Image.open(p) as im:
                assert im.size == (W, H), (style, im.size)
                assert im.format == "PNG"
            print(f"PASS {style} {W}x{H} {p.stat().st_size} bytes")
    print(f"selftest {len(STYLES)}/{len(STYLES)} PASS")

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate"); g.add_argument("--style", choices=[*STYLES, "all"], default="all")
    g.add_argument("--seed", type=int, default=20261227); g.add_argument("--out", default=str(Path(__file__).parent/"wallpapers"))
    sub.add_parser("selftest")
    a = ap.parse_args()
    if a.cmd == "selftest": selftest()
    else:
        styles = list(STYLES) if a.style == "all" else [a.style]
        for i, s in enumerate(styles): print(generate(s, a.seed+i, a.out))
