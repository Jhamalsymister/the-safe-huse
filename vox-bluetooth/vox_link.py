#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""VOX Link — Bluetooth engineering math for .vox blueprint transfers.

Python does the math/physics/engineering:
  - .vox blueprint sizes (voxel shells -> XYZI bytes -> file size)
  - BLE PHY speeds and real-world throughput for sending those files
  - 2.4 GHz link budget (Friis) and safe/legal power limits
  - how to make Bluetooth faster AND safer (LE Secure Connections)

Research notes (public standards, labelled):
  BLE 4.2: 1 Mbps PHY. BLE 5.0: 2 Mbps PHY (faster) and Coded PHY
  (long range, slower). Data Length Extension: 251-byte packets.
  Practical throughput is roughly 60-70% of PHY rate after overhead.
  2.4 GHz ISM band is licence-exempt in Canada (ISED RSS-210) and
  the US (FCC Part 15) at low power (typically <= 10 dBm EIRP for
  BLE devices, far below the 1 W / 4 W EIRP licence-exempt ceiling).
  Security: LE Secure Connections (ECDH P-256) + bonding; avoid
  "Just Works" pairing for anything sensitive; resolvable private
  addresses stop tracking.

By Jhamal Symister.
"""
import math

C = 299_792_458.0

# ---------------------------------------------------------- .vox math

def shell_voxels(r_inner, r_outer):
    """Count integer lattice points in a spherical voxel shell."""
    count = 0
    R = int(math.ceil(r_outer))
    for x in range(-R, R + 1):
        for y in range(-R, R + 1):
            for z in range(-R, R + 1):
                d = math.sqrt(x * x + y * y + z * z)
                if r_inner <= d < r_outer:
                    count += 1
    return count

def vox_file_bytes(voxel_count):
    """VOX 150 file size: header 8 + MAIN 12 + SIZE 24 + XYZI (12 + 4 count + 4/voxel)
    + RGBA 1036."""
    return 8 + 12 + 24 + (12 + 4 + 4 * voxel_count) + 1036

# ---------------------------------------------------------- BLE math

PHYS = {
    "BLE 4.2  1M PHY":      1_000_000,
    "BLE 5.0  2M PHY":      2_000_000,
    "BLE 5.0  Coded S=2":     500_000,
    "BLE 5.0  Coded S=8":     125_000,
}
EFFICIENCY = 0.65   # practical throughput fraction after overhead

def transfer_seconds(file_bytes, phy_bps, efficiency=EFFICIENCY):
    return file_bytes * 8 / (phy_bps * efficiency)

def chunks_needed(file_bytes, mtu=247):
    """ATT payload per packet is MTU-3; DLE allows 251-byte link packets."""
    payload = mtu - 3
    return math.ceil(file_bytes / payload), payload

def fspl_db(freq_hz, distance_m):
    return 20 * math.log10(distance_m) + 20 * math.log10(freq_hz) + \
        20 * math.log10(4 * math.pi / C)

def ble_range_m(tx_dbm=0.0, rx_sensitivity_dbm=-95.0, freq_hz=2_440e6):
    """Free-space range where received power hits receiver sensitivity."""
    budget = tx_dbm - rx_sensitivity_dbm
    # invert FSPL
    return 10 ** ((budget - 20 * math.log10(freq_hz)
                   - 20 * math.log10(4 * math.pi / C)) / 20)

# ---------------------------------------------------------- demo

def main():
    print("=== VOX Link: .vox blueprinting x Bluetooth engineering ===\n")

    files = {
        "Hologram satellite (197 vox)": vox_file_bytes(197),
        "Fraud shield (19,267 vox)": vox_file_bytes(19_267),
        "Quantum shield (197,798 vox)": vox_file_bytes(197_798),
    }
    for name, size in files.items():
        n_chunks, payload = chunks_needed(size)
        print(f"{name}: {size:,} bytes, {n_chunks:,} BLE packets "
              f"({payload} B payload @ MTU 247)")
        for phy, rate in PHYS.items():
            t = transfer_seconds(size, rate)
            print(f"    {phy}: {t:8.2f} s")
    print()
    print(f"2.4 GHz free-space path loss: 1 m = {fspl_db(2.44e9, 1):.1f} dB, "
          f"10 m = {fspl_db(2.44e9, 10):.1f} dB, 100 m = {fspl_db(2.44e9, 100):.1f} dB")
    print(f"BLE range at 0 dBm TX, -95 dBm sensitivity: "
          f"{ble_range_m():,.0f} m free-space (walls cut this hard)")
    print(f"Legal/safe: 2.4 GHz licence-exempt (ISED RSS-210 / FCC Part 15); "
          f"BLE at <=10 dBm EIRP is far inside limits.")
    print("Faster safely: 2M PHY + DLE 251 B + MTU 247 + short connection "
          "interval, LE Secure Connections pairing, bonding, RPA privacy.")

    # checks
    if not vox_file_bytes(197) == 1884:
        raise AssertionError
    if not abs(transfer_seconds(792_288, 2_000_000) - 4.88) < 0.1:
        raise AssertionError
    if not chunks_needed(1884)[0] == 8:
        raise AssertionError
    print("\nAll checks passed.")

if __name__ == "__main__":
    main()
