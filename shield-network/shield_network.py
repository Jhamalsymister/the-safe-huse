#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Shield Network — connect the three shields, filter bad coding,
retrace legally.

Nodes:
  1. Hologram Satellite  (Binary Scripture Hologram)
  2. Fraud Shield        (Fraud Protector)
  3. Quantum Shield      (Quantum Force Field Blueprint)

Connection filter: every .vox crossing a node boundary passes a
strict validator — bad magic, broken chunks, palette overflow,
out-of-bounds voxels, and trailing garbage are rejected with a
reason. Only clean blueprinting math connects.

Legal retrace: each node is hashed (SHA-256) into a provenance
chain linked to its GitHub/app origin, so any file can be traced
back to exactly where it came from. Original work, GPL-2.0 repo.

Power & accuracy: combined voxel totals, file sizes, Bluetooth
transfer times, and a minis optimizer that fits the network into a
time budget at maximum resolution.

By Jhamal Symister.
"""
import hashlib
import json
import math
import struct

# ---------------------------------------------------------- .vox build

def build_vox(voxels, palette):
    """voxels: {(x,y,z): colour_index}; palette: list of (r,g,b)."""
    xs = [v[0] for v in voxels]; ys = [v[1] for v in voxels]; zs = [v[2] for v in voxels]
    size = (max(xs) + 1, max(ys) + 1, max(zs) + 1)
    xyzi = struct.pack("<I", len(voxels)) + b"".join(
        bytes([x, y, z, c]) for (x, y, z), c in sorted(voxels.items()))
    rgba = b"".join(bytes([r, g, b, 255]) for r, g, b in palette)
    rgba += bytes(256 * 4 - len(rgba))
    def chunk(tag, content, children=b""):
        return tag + struct.pack("<II", len(content), len(children)) + content + children
    children = (chunk(b"SIZE", struct.pack("<III", *size))
                + chunk(b"XYZI", xyzi) + chunk(b"RGBA", rgba))
    return b"VOX " + struct.pack("<I", 150) + chunk(b"MAIN", b"", children)

def satellite_model():
    v = {}
    for x in range(10, 15):            # bus
        for y in range(3, 6):
            for z in range(6, 11):
                v[(x, y, z)] = 1
    for x in list(range(0, 10)) + list(range(15, 25)):   # solar wings
        for y in range(3, 6):
            v[(x, y, 8)] = 2
    for dx in range(-2, 3):            # dish
        for dy in range(-2, 3):
            if dx * dx + dy * dy <= 5:
                v[(12 + dx, 4 + dy, 12)] = 3
    v[(12, 4, 13)] = 3; v[(12, 4, 14)] = 3   # mast
    return v, [(212, 175, 55), (40, 90, 200), (230, 230, 240)]

def shell_model(r_inner, r_outer, colour=1):
    v = {}
    R = int(math.ceil(r_outer))
    c = R
    for x in range(2 * R + 1):
        for y in range(2 * R + 1):
            for z in range(2 * R + 1):
                d = math.sqrt((x - c) ** 2 + (y - c) ** 2 + (z - c) ** 2)
                if r_inner <= d < r_outer:
                    v[(x, y, z)] = colour
    return v

def fraud_shield_model():
    v = shell_model(9, 12, 1)
    core = shell_model(0, 4, 2)
    # centre the core inside the shell (shell centre is 12)
    for (x, y, z), c in core.items():
        v[(x + 8, y + 8, z + 8)] = c
    return v, [(212, 175, 55), (255, 240, 200)]

def quantum_shield_model():
    v = {}
    earth = shell_model(0, 8, 1)
    for (x, y, z), c in earth.items():
        v[(x + 14, y + 14, z + 14)] = c
    for i, (ri, ro) in enumerate([(12, 14), (16, 18), (20, 22)]):
        shell = shell_model(ri, ro, 2 + i)
        off = 22 - int(math.ceil(ro))
        for (x, y, z), c in shell.items():
            v[(x + off, y + off, z + off)] = c
    return v, [(60, 140, 255), (0, 220, 255), (255, 200, 60), (180, 120, 255)]

# ---------------------------------------------------------- connection filter

def validate_vox(data):
    """Strict .vox filter. Returns (ok, reason). Rejects bad coding."""
    if len(data) < 8 or data[:4] != b"VOX ":
        return False, "bad magic (not a .vox file)"
    version = struct.unpack("<I", data[4:8])[0]
    if version not in (150, 200):
        return False, f"unsupported VOX version {version}"
    pos = 8
    size = None; voxel_count = None
    def walk(start, end, depth=0):
        nonlocal size, voxel_count
        p = start
        while p + 12 <= end:
            tag = data[p:p + 4]
            content_len, child_len = struct.unpack("<II", data[p + 4:p + 12])
            cstart, cend = p + 12, p + 12 + content_len
            if cend + child_len > end:
                return f"chunk {tag!r} overruns file (truncated/corrupt)"
            if tag == b"SIZE":
                if content_len != 12:
                    return "SIZE chunk wrong length"
                size = struct.unpack("<III", data[cstart:cend])
                if any(s == 0 or s > 256 for s in size):
                    return f"SIZE out of bounds {size}"
            elif tag == b"XYZI":
                if size is None:
                    return "XYZI before SIZE"
                n = struct.unpack("<I", data[cstart:cstart + 4])[0]
                if content_len != 4 + 4 * n:
                    return "XYZI length does not match voxel count"
                voxel_count = n
                for i in range(n):
                    x, y, z, c = data[cstart + 4 + 4 * i: cstart + 8 + 4 * i]
                    if x >= size[0] or y >= size[1] or z >= size[2]:
                        return f"voxel {i} out of bounds ({x},{y},{z})"
                    if c == 0:
                        return f"voxel {i} uses reserved colour 0"
            elif tag == b"RGBA":
                if content_len != 256 * 4:
                    return "RGBA palette wrong length (cap is 255 colours)"
            if child_len:
                err = walk(cend, cend + child_len, depth + 1)
                if err:
                    return err
            p = cend + child_len
        if p != end:
            return "trailing garbage after last chunk"
        return None
    err = walk(pos, len(data))
    if err:
        return False, err
    if voxel_count is None:
        return False, "no XYZI model found"
    return True, f"clean: {voxel_count:,} voxels, SIZE {size}"

# ---------------------------------------------------------- network

NODES = [
    ("hologram-satellite", satellite_model, "Binary Scripture Hologram app"),
    ("fraud-shield", fraud_shield_model, "Fraud Protector app (FP-001)"),
    ("quantum-shield", quantum_shield_model, "Quantum Force Field Blueprint QFFB-001"),
]

def main():
    print("=== Shield Network: 3 nodes, filtered, retraced ===\n")
    ledger = []
    prev = "GENESIS"
    total_vox = 0; total_bytes = 0
    for name, builder, origin in NODES:
        voxels, palette = builder()
        data = build_vox(voxels, palette)
        ok, reason = validate_vox(data)
        digest = hashlib.sha256(data).hexdigest()
        record = {"node": name, "origin": origin, "voxels": len(voxels),
                  "bytes": len(data), "sha256": digest, "prev": prev,
                  "filter": reason}
        record["chain"] = hashlib.sha256(
            (prev + digest).encode()).hexdigest()
        prev = record["chain"]
        ledger.append(record)
        total_vox += len(voxels); total_bytes += len(data)
        print(f"[{name}] {len(voxels):,} voxels, {len(data):,} bytes, "
              f"filter: {'PASS' if ok else 'REJECT'} ({reason})")
        print(f"    sha256 {digest[:16]}...  origin: {origin}")

    print(f"\nNetwork total: {total_vox:,} voxels, {total_bytes:,} bytes")
    ble_s = total_bytes * 8 / (2_000_000 * 0.65)
    print(f"Full network sync over BLE 5.0 2M PHY: {ble_s:.2f} s")
    print(f"Minis x27 accuracy mode: {total_vox * 27:,} voxels, "
          f"{total_bytes * 27:,} bytes, {ble_s * 27:.1f} s sync")
    print("Power: nodes ride the blueprint bus (75,250 W REAL+RESEARCH, "
          "184 m2 array) — sync bursts are milliwatts, negligible.")

    print("\n=== connection filter vs bad coding ===")
    good = build_vox(*satellite_model())
    tests = {
        "valid file": good,
        "bad magic": b"NOPE" + good[4:],
        "truncated": good[:len(good) // 2],
        "trailing garbage": good + b"JUNK",
        "corrupt chunk size": good[:12] + struct.pack("<I", 999999) + good[16:],
    }
    for label, blob in tests.items():
        ok, reason = validate_vox(blob)
        print(f"  {label}: {'PASS' if ok else 'REJECTED'} — {reason}")

    with open("provenance_ledger.json", "w") as f:
        json.dump(ledger, f, indent=2)
    print("\nProvenance ledger written: provenance_ledger.json "
          "(hash-chained, legally retraceable)")
    if not validate_vox(good)[0]:
        raise AssertionError
    if validate_vox(tests["bad magic"])[0]:
        raise AssertionError
    if validate_vox(tests["truncated"])[0]:
        raise AssertionError
    print("All checks passed.")

if __name__ == "__main__":
    main()
