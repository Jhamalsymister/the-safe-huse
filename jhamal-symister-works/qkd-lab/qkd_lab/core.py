# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Core BB84 simulation + key distillation.

Honesty: this is a classical simulation of the BB84 protocol driven by the
operating system's CSPRNG. There is no quantum hardware and no quantum
channel, so the output keys are NOT quantum-secured. Their security rests on
classical randomness (secrets / os.urandom) and the protocol mathematics.
Keys are generated locally and are never transmitted anywhere by this code.
"""
from __future__ import annotations

import hashlib
import math
import os
import secrets
from dataclasses import dataclass, field

try:  # Optional acceleration; the package works with the stdlib alone.
    import numpy as _np
except Exception:  # pragma: no cover
    _np = None

QBER_ABORT = 0.11
EC_EFFICIENCY = 1.16  # error-correction leakage factor f_EC
SAFETY_BITS = 64


class QKDAbort(Exception):
    """Raised when distillation must abort (QBER too high / too few bits)."""


def h2(p: float) -> float:
    """Binary entropy."""
    if p <= 0.0 or p >= 1.0:
        return 0.0
    return -p * math.log2(p) - (1.0 - p) * math.log2(1.0 - p)


def secret_fraction(qber: float) -> float:
    """Asymptotic BB84 secret fraction: r = 1 - h2(Q) - f_EC * h2(Q)."""
    return max(0.0, 1.0 - h2(qber) - EC_EFFICIENCY * h2(qber))


def bernoulli_mask(p: float, n: int) -> int:
    """Random n-bit mask with each bit set independently with prob. ~p.

    Uses the binary expansion of p: AND-ing k uniform random masks gives
    probability 2**-k per bit; OR-ing the terms for the set bits of p gives
    approximately p (tiny overlap error, < p**2). All randomness is CSPRNG.
    Big-int AND/OR runs in C, so this is fast even for tens of millions
    of photons.
    """
    if p <= 0.0 or n <= 0:
        return 0
    if p >= 1.0:
        return (1 << n) - 1
    mask = 0
    remaining = p
    k = 1
    while remaining > 1e-12 and k <= 40:
        step = 2.0 ** -k
        if remaining >= step:
            term = secrets.randbits(n)
            for _ in range(k - 1):
                term &= secrets.randbits(n)
            mask |= term
            remaining -= step
        k += 1
    return mask


def _extract_bits(source: int, positions_mask: int) -> tuple[int, int]:
    """Pack bits of `source` at set positions of mask, in order. Returns
    (packed_int, count)."""
    out = 0
    count = 0
    m = positions_mask
    while m:
        lsb = m & -m
        if source & lsb:
            out |= 1 << count
        count += 1
        m ^= lsb
    return out, count


def simulate_chunk(args: tuple[int, float, float]) -> tuple[int, bytes, bytes]:
    """Simulate `n` photons. Returns (sifted_count, alice_bytes, bob_bytes)
    with sifted bits packed little-endian bit order."""
    n, eta, qber = args
    if _np is not None and n >= 50_000:
        return _simulate_chunk_numpy(n, eta, qber)
    return _simulate_chunk_int(n, eta, qber)


def _simulate_chunk_int(n: int, eta: float, qber: float) -> tuple[int, bytes, bytes]:
    alice_bits = secrets.randbits(n)    # CSPRNG key material
    alice_bases = secrets.randbits(n)   # CSPRNG
    bob_bases = secrets.randbits(n)     # CSPRNG
    full = (1 << n) - 1
    basis_match = ~(alice_bases ^ bob_bases) & full
    detected = bernoulli_mask(eta, n)
    sift_mask = basis_match & detected
    errors = bernoulli_mask(qber, n) & sift_mask
    bob_bits = alice_bits ^ errors
    alice_packed, count = _extract_bits(alice_bits, sift_mask)
    bob_packed, _ = _extract_bits(bob_bits, sift_mask)
    nbytes = (count + 7) // 8
    return count, alice_packed.to_bytes(nbytes, "little"), bob_packed.to_bytes(nbytes, "little")


def _simulate_chunk_numpy(n: int, eta: float, qber: float) -> tuple[int, bytes, bytes]:
    np = _np
    # Key bits and bases come straight from the OS CSPRNG.
    def csprng_bits() -> "np.ndarray":
        raw = np.frombuffer(secrets.token_bytes((n + 7) // 8), dtype=np.uint8)
        return np.unpackbits(raw)[:n]

    alice_bits = csprng_bits()
    alice_bases = csprng_bits()
    bob_bases = csprng_bits()
    # Channel randomness (loss / errors) is simulation noise, seeded from
    # the CSPRNG; it is not key material.
    rng = np.random.default_rng(int.from_bytes(secrets.token_bytes(16), "little"))
    detected = rng.random(n) < eta
    sift = detected & (alice_bases == bob_bases)
    alice_sifted = alice_bits[sift]
    flips = (rng.random(alice_sifted.size) < qber).astype(np.uint8)
    bob_sifted = alice_sifted ^ flips
    return (
        int(alice_sifted.size),
        np.packbits(alice_sifted, bitorder="little").tobytes(),
        np.packbits(bob_sifted, bitorder="little").tobytes(),
    )


@dataclass
class DistillResult:
    key: bytes
    key_bits: int
    sifted_bits: int
    sample_bits: int
    qber_estimate: float
    secret_fraction: float
    photons: int = 0
    extra: dict = field(default_factory=dict)


def distill(alice: int, bob: int, sifted_count: int, photons: int = 0,
            max_key_bits: int | None = None,
            sample_fraction: float = 0.10) -> DistillResult:
    """QBER estimation, abort check, and privacy amplification.

    A random-position sample is disclosed for QBER estimation and discarded
    (here the lowest `sample_bits` positions, which are uniformly random
    because the sifted stream itself is random-ordered). Error correction is
    modelled by its leakage f_EC*h2(Q); the reconciled string is Alice's.
    Privacy amplification is SHAKE-256 over the remaining bits.
    """
    if sifted_count < 200:
        raise QKDAbort(f"too few sifted bits ({sifted_count}); need >= 200")
    sample_bits = min(sifted_count // 2,
                      max(100, int(sifted_count * sample_fraction)))
    sample_mask = (1 << sample_bits) - 1
    errors = ((alice ^ bob) & sample_mask).bit_count()
    qber_est = errors / sample_bits
    if qber_est > QBER_ABORT:
        raise QKDAbort(
            f"QBER estimate {qber_est:.2%} exceeds {QBER_ABORT:.0%} abort "
            "threshold; no key produced")
    remaining = sifted_count - sample_bits
    frac = secret_fraction(qber_est)
    final_bits = int(remaining * frac) - SAFETY_BITS
    if final_bits <= 0:
        raise QKDAbort(
            f"secret fraction {frac:.3f} at QBER {qber_est:.2%} leaves no "
            "key after privacy amplification")
    if max_key_bits is not None:
        final_bits = min(final_bits, max_key_bits)
    reconciled = alice >> sample_bits
    material = reconciled.to_bytes((remaining + 7) // 8, "little")
    key = hashlib.shake_256(b"qkd-lab PA v1\0" + material).digest(
        (final_bits + 7) // 8)
    if final_bits % 8:  # mask excess bits in the final byte
        key = key[:-1] + bytes([key[-1] & ((1 << (final_bits % 8)) - 1)])
    return DistillResult(key=key, key_bits=final_bits,
                         sifted_bits=sifted_count, sample_bits=sample_bits,
                         qber_estimate=qber_est, secret_fraction=frac,
                         photons=photons)


def run_bb84(photons: int, eta: float, qber: float, cores: int = 1,
             max_key_bits: int | None = None) -> DistillResult:
    """Full BB84 run over `photons` photons, parallel across `cores`."""
    if photons <= 0:
        raise ValueError("photons must be positive")
    if not (0.0 < eta <= 1.0):
        raise ValueError("eta (channel transmittance) must be in (0, 1]")
    if not (0.0 <= qber < 0.5):
        raise ValueError("qber must be in [0, 0.5)")
    cores = max(1, min(cores, os.cpu_count() or 1))
    if cores == 1 or photons < 200_000:
        chunks = [simulate_chunk((photons, eta, qber))]
        used = 1
    else:
        import multiprocessing as mp
        per = photons // cores
        sizes = [per] * cores
        sizes[-1] += photons - per * cores
        with mp.Pool(cores) as pool:
            chunks = pool.map(simulate_chunk,
                              [(s, eta, qber) for s in sizes])
        used = cores
    alice = bob = total = 0
    for count, a_bytes, b_bytes in chunks:
        alice |= int.from_bytes(a_bytes, "little") << total
        bob |= int.from_bytes(b_bytes, "little") << total
        total += count
    result = distill(alice, bob, total, photons=photons,
                     max_key_bits=max_key_bits)
    result.extra["cores_used"] = used
    result.extra["numpy"] = _np is not None
    return result


def photons_for_key_bits(bits: int, eta: float, qber: float) -> int:
    """Estimate photons needed to distill at least `bits` secret bits."""
    frac = secret_fraction(qber)
    if frac <= 0:
        raise QKDAbort(f"QBER {qber:.2%} leaves zero secret fraction")
    # sifted = photons * eta * 1/2 ; usable = sifted * 0.9 * frac
    needed = (bits + SAFETY_BITS) / (eta * 0.5 * 0.9 * frac)
    return int(needed * 1.25) + 10_000  # headroom for statistical fluctuation


def generate_key(bits: int, eta: float, qber: float, cores: int = 1,
                 photons: int | None = None) -> DistillResult:
    """Generate a real key of up to `bits` bits (exactly `bits` unless a
    fixed photon budget yields fewer)."""
    if photons is None:
        photons = photons_for_key_bits(bits, eta, qber)
        result = run_bb84(photons, eta, qber, cores, max_key_bits=bits)
        attempts = 0
        while result.key_bits < bits and attempts < 3:
            # Statistical shortfall: top up with a fresh, larger run.
            photons = int(photons * 1.5)
            result = run_bb84(photons, eta, qber, cores, max_key_bits=bits)
            attempts += 1
        return result
    return run_bb84(photons, eta, qber, cores, max_key_bits=bits)


def write_key_file(path: str, key: bytes, force: bool = False) -> None:
    """Write key bytes locally with 0600 permissions. Never transmitted."""
    flags = os.O_WRONLY | os.O_CREAT | (os.O_TRUNC if force else os.O_EXCL)
    fd = os.open(path, flags, 0o600)
    try:
        os.write(fd, key)
    finally:
        os.close(fd)
    try:
        os.chmod(path, 0o600)  # enforce even if the file pre-existed
    except OSError:
        pass  # e.g. Windows: rely on the user profile ACL
