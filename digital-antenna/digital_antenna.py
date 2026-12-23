#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Digital Antenna — antenna design and signal math in code.

A legal, software-only antenna laboratory:

- DESIGN: wavelength, dipole / monopole / Yagi / patch dimensions for any
  frequency (including the 2.4 / 5 / 6 GHz Wi-Fi bands),
- PATTERNS: textbook radiation patterns and phased-array beam steering,
- LINK MATH: free-space path loss and the Friis transmission equation,
- DIGITAL SIGNAL: a full software chain — bits -> BPSK modulation ->
  noisy channel -> demodulation -> bit-error rate.

It transmits nothing and receives nothing: every signal lives in code.
Designing and simulating antennas is unrestricted; actually transmitting
RF is regulated (in Canada, by ISED), and this tool does not do that.

By Jhamal Symister.
"""
import cmath
import math
import random

C = 299_792_458.0  # speed of light, m/s

WIFI_BANDS = {
    "2.4 GHz ch1": 2_412e6,
    "5 GHz ch36": 5_180e6,
    "6 GHz": 5_925e6,
}

# ---------------------------------------------------------------- design

def wavelength(freq_hz: float) -> float:
    """Wavelength in metres."""
    return C / freq_hz

def dipole_length(freq_hz: float, velocity_factor: float = 0.95) -> float:
    """Half-wave dipole total length in metres (thin-wire end effect)."""
    return wavelength(freq_hz) / 2 * velocity_factor

def monopole_length(freq_hz: float, velocity_factor: float = 0.95) -> float:
    """Quarter-wave monopole length in metres."""
    return wavelength(freq_hz) / 4 * velocity_factor

def yagi_3element(freq_hz: float) -> dict:
    """Classic 3-element Yagi-Uda dimensions in metres.

    Reflector slightly longer, director slightly shorter than the driven
    half-wave element; spacings are standard textbook starting points.
    """
    lam = wavelength(freq_hz)
    return {
        "reflector_length": 0.495 * lam,
        "driven_length": 0.473 * lam,
        "director_length": 0.440 * lam,
        "reflector_spacing": 0.20 * lam,
        "director_spacing": 0.15 * lam,
        "gain_dbi_approx": 7.1,
    }

def patch_antenna(freq_hz: float, er: float = 4.4) -> dict:
    """Rectangular microstrip patch on FR-4 (er=4.4) by default.

    Returns width/length in metres using the standard design equations.
    """
    lam0 = wavelength(freq_hz)
    width = (C / (2 * freq_hz)) * math.sqrt(2 / (er + 1))
    # effective permittivity for a 1.6 mm substrate
    h = 0.0016
    eeff = (er + 1) / 2 + (er - 1) / 2 / math.sqrt(1 + 12 * h / width)
    dl = 0.412 * h * ((eeff + 0.3) * (width / h + 0.264)) / \
         ((eeff - 0.258) * (width / h + 0.8))
    length = C / (2 * freq_hz * math.sqrt(eeff)) - 2 * dl
    return {"width": width, "length": length, "substrate_er": er}

# ---------------------------------------------------------------- patterns

def dipole_pattern(theta_deg: float) -> float:
    """Normalized half-wave dipole field pattern (1.0 broadside)."""
    theta = math.radians(theta_deg)
    if abs(math.sin(theta)) < 1e-9:
        return 0.0
    return abs(math.cos(math.pi / 2 * math.cos(theta)) / math.sin(theta))

def array_factor(n_elements: int, spacing_wavelengths: float,
                 phase_shift_deg: float, theta_deg: float) -> float:
    """Normalized array factor of a linear phased array.

    theta is measured from broadside; the beam points where the element
    phase progression cancels the path difference.
    """
    psi = 2 * math.pi * spacing_wavelengths * \
        math.sin(math.radians(theta_deg)) + math.radians(phase_shift_deg)
    total = sum(cmath.exp(1j * k * psi) for k in range(n_elements))
    return abs(total) / n_elements

def steering_phase(spacing_wavelengths: float, steer_deg: float) -> float:
    """Per-element phase shift (degrees) to steer the beam to steer_deg."""
    return -360.0 * spacing_wavelengths * math.sin(math.radians(steer_deg))

def ascii_pattern(pattern_fn, width: int = 61) -> str:
    """One-line ASCII polar-ish plot of a pattern over -90..90 degrees."""
    chars = " .:-=+*#%@"
    line = []
    for i in range(width):
        theta = -90 + 180 * i / (width - 1)
        v = max(0.0, min(1.0, pattern_fn(theta)))
        line.append(chars[int(v * (len(chars) - 1))])
    return ''.join(line)

# ---------------------------------------------------------------- link math

def fspl_db(freq_hz: float, distance_m: float) -> float:
    """Free-space path loss in dB."""
    return 20 * math.log10(distance_m) + 20 * math.log10(freq_hz) + \
        20 * math.log10(4 * math.pi / C)

def friis_rx_power_dbm(tx_power_dbm: float, tx_gain_dbi: float,
                       rx_gain_dbi: float, freq_hz: float,
                       distance_m: float) -> float:
    """Received power in dBm from the Friis transmission equation."""
    return tx_power_dbm + tx_gain_dbi + rx_gain_dbi - \
        fspl_db(freq_hz, distance_m)

# ---------------------------------------------------------------- digital signal

def bpsk_modulate(bits):
    """Map bits to BPSK symbols: 1 -> +1, 0 -> -1."""
    return [1.0 if b else -1.0 for b in bits]

def add_noise(symbols, snr_db: float, rng: random.Random):
    """Add Gaussian noise for the given symbol SNR (dB)."""
    sigma = math.sqrt(1.0 / (2 * 10 ** (snr_db / 10)))
    return [s + rng.gauss(0, sigma) for s in symbols]

def bpsk_demodulate(received):
    return [1 if r >= 0 else 0 for r in received]

def bit_error_rate(bits, snr_db: float, seed: int = 432) -> float:
    """Simulate the full digital chain and return the measured BER."""
    rng = random.Random(seed)
    received = add_noise(bpsk_modulate(bits), snr_db, rng)
    decoded = bpsk_demodulate(received)
    errors = sum(1 for a, b in zip(bits, decoded) if a != b)
    return errors / len(bits)

def spectrum_magnitudes(samples):
    """DFT magnitudes (stdlib only) — the digital antenna's spectrum view."""
    n = len(samples)
    out = []
    for k in range(n // 2):
        total = sum(samples[t] * cmath.exp(-2j * math.pi * k * t / n)
                    for t in range(n))
        out.append(abs(total) / n)
    return out

# ---------------------------------------------------------------- demo

def main():
    print("=== Digital Antenna — design table ===")
    for name, f in WIFI_BANDS.items():
        print(f"{name}: wavelength {wavelength(f) * 100:.2f} cm, "
              f"dipole {dipole_length(f) * 100:.2f} cm, "
              f"monopole {monopole_length(f) * 100:.2f} cm")
    y = yagi_3element(WIFI_BANDS["2.4 GHz ch1"])
    print(f"2.4 GHz 3-el Yagi: reflector {y['reflector_length'] * 100:.1f} cm, "
          f"driven {y['driven_length'] * 100:.1f} cm, "
          f"director {y['director_length'] * 100:.1f} cm, "
          f"~{y['gain_dbi_approx']} dBi")
    p = patch_antenna(WIFI_BANDS["5 GHz ch36"])
    print(f"5 GHz patch on FR-4: {p['width'] * 1000:.1f} x "
          f"{p['length'] * 1000:.1f} mm")

    print("\n=== Patterns (-90..90 deg) ===")
    print("dipole:      ", ascii_pattern(lambda t: dipole_pattern(t + 90)))
    phase = steering_phase(0.5, 30)
    print("array @30deg:", ascii_pattern(
        lambda t: array_factor(8, 0.5, phase, t)))

    print("\n=== Link budget ===")
    rx = friis_rx_power_dbm(20, 2.15, 2.15, WIFI_BANDS["2.4 GHz ch1"], 100)
    print(f"2.4 GHz, 20 dBm TX, dipole both ends, 100 m: RX {rx:.1f} dBm "
          f"(FSPL {fspl_db(WIFI_BANDS['2.4 GHz ch1'], 100):.1f} dB)")

    print("\n=== Digital chain (BPSK, 10,000 bits) ===")
    rng = random.Random(528)
    bits = [rng.randint(0, 1) for _ in range(10_000)]
    for snr in (0, 4, 8, 12):
        print(f"SNR {snr:2d} dB -> BER {bit_error_rate(bits, snr):.4f}")

if __name__ == '__main__':
    main()
