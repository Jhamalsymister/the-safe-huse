# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Command line interface: live / gen / bench / selftest."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import secrets
import sys
import tempfile
import time
from datetime import datetime, timezone

from . import core, link

BANNER = """\
qkd-lab -- laboratory QKD link model with real local key generation
Drawn by Jhamal Symister, jhamalsymister@gmail.com, 365-885-9347, Ajax
HONESTY: No connection, uplink, or transmission to the ISS or any satellite.
"Live link" = live public ISS position feed / GEO geometry driving a
classical BB84 simulation in real time. Receive/model only.
Keys are REAL random secret keys generated locally (OS CSPRNG + BB84
simulation + SHAKE-256 privacy amplification), written only to local files
(0600). They are NOT quantum-secured: no quantum hardware is involved, so
security rests on classical randomness and protocol math. Never transmit
the key files; treat them like any other secret key material."""


def _meta_path(out: str) -> str:
    return out + ".json"


def _write_meta(path: str, meta: dict) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")


def _result_meta(result: core.DistillResult, params: dict) -> dict:
    return {
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "key_bits": result.key_bits,
        "key_bytes": len(result.key),
        "key_sha256_fingerprint": hashlib.sha256(result.key).hexdigest(),
        "photons_simulated": result.photons,
        "sifted_bits": result.sifted_bits,
        "qber_sample_bits": result.sample_bits,
        "qber_estimate": round(result.qber_estimate, 6),
        "secret_fraction": round(result.secret_fraction, 6),
        "cores_used": result.extra.get("cores_used"),
        "numpy_acceleration": result.extra.get("numpy"),
        "quantum_secured": False,
        "note": "Real CSPRNG key from classical BB84 simulation; NOT "
                "quantum-secured. Key itself is only in the key file.",
        "params": params,
    }


def cmd_gen(args: argparse.Namespace) -> int:
    eta = 10.0 ** (-args.loss_db / 10.0)
    cores = args.cores or (os.cpu_count() or 1)
    start = time.perf_counter()
    try:
        result = core.generate_key(args.bits, eta, args.qber, cores=cores,
                                   photons=args.photons)
    except core.QKDAbort as exc:
        print(f"ABORT: {exc}", file=sys.stderr)
        return 2
    elapsed = time.perf_counter() - start
    try:
        core.write_key_file(args.out, result.key, force=args.force)
    except FileExistsError:
        print(f"refusing to overwrite {args.out} (use --force)",
              file=sys.stderr)
        return 2
    meta = _result_meta(result, {"loss_db": args.loss_db, "eta": eta,
                                 "qber_model": args.qber,
                                 "requested_bits": args.bits})
    _write_meta(_meta_path(args.out), meta)
    print(f"key written: {args.out} ({result.key_bits} bits, 0600)")
    print(f"metadata:    {_meta_path(args.out)} (contains no key material)")
    print(f"photons {result.photons:,}  sifted {result.sifted_bits:,}  "
          f"QBER est {result.qber_estimate:.2%}  "
          f"secret fraction {result.secret_fraction:.3f}  "
          f"cores {result.extra.get('cores_used')}  {elapsed:.2f}s")
    return 0


def _poisson(mean: float) -> int:
    """Poisson sample seeded from the CSPRNG (simulation count only)."""
    if mean <= 0:
        return 0
    u = int.from_bytes(secrets.token_bytes(8), "little") / 2**64
    if mean > 60:  # normal approximation, indistinguishable at this scale
        u2 = int.from_bytes(secrets.token_bytes(8), "little") / 2**64
        z = math.sqrt(-2.0 * math.log(max(u, 1e-12))) * math.cos(2 * math.pi * u2)
        return max(0, int(round(mean + z * math.sqrt(mean))))
    limit, k, p = math.exp(-mean), 0, 1.0
    while True:
        p *= int.from_bytes(secrets.token_bytes(8), "little") / 2**64
        if p <= limit:
            return k
        k += 1


def _live_batch(eta: float, qber: float, clock_hz: float,
                interval_s: float) -> core.DistillResult:
    """One live interval. Event-thinned equivalent of the full BB84 run:
    detected+sifted count is Poisson(clock*t*eta/2); sifted bits are CSPRNG
    and errors are flipped at the modelled QBER. Same distribution as
    simulating every photon, feasible at GHz clock rates on a lab PC."""
    expected_sifted = clock_hz * interval_s * eta * 0.5
    count = _poisson(expected_sifted)
    if count < 200:
        raise core.QKDAbort(f"only ~{count} sifted bits this interval")
    alice = secrets.randbits(count)
    bob = alice ^ core.bernoulli_mask(qber, count)
    result = core.distill(alice, bob, count,
                          photons=int(clock_hz * interval_s))
    result.extra["cores_used"] = 1
    result.extra["numpy"] = core._np is not None
    return result


def cmd_live(args: argparse.Namespace) -> int:
    cores = args.cores or (os.cpu_count() or 1)
    feed = link.ISSFeed()
    background = 50_000.0 if args.day else 1_000.0
    total_bits = 0
    batches = 0
    warned_fallback = False
    started = time.monotonic()
    # Append-mode key file, created 0600, never transmitted.
    fd = os.open(args.out, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    print(f"live target={args.target} station={args.lat},{args.lon} "
          f"clock={args.clock_hz:.3g} Hz interval={args.interval}s "
          f"appending keys to {args.out} (0600). Ctrl-C to stop.")
    try:
        while True:
            tick = time.monotonic()
            if args.target == "iss":
                if args.simulate:
                    pos = link.simulated_iss(time.time())
                else:
                    try:
                        pos = feed.position()
                    except Exception as exc:
                        if args.no_fallback:
                            print(f"ISS feed error: {exc}", file=sys.stderr)
                            return 2
                        if not warned_fallback:
                            print("ISS feed unreachable; using SIMULATED "
                                  "pass (labelled, not live).")
                            warned_fallback = True
                        pos = link.simulated_iss(time.time())
                radius = link.R_EARTH_KM + pos["altitude_km"]
                look = link.look_angles(args.lat, args.lon, pos["latitude"],
                                        pos["longitude"], radius)
                source = "LIVE" if pos["live"] else "SIMULATED"
                name = "ISS (NORAD 25544)"
            else:
                name, sat_lon = link.GEO_SATELLITES[args.target]
                look = link.look_angles(args.lat, args.lon, 0.0, sat_lon,
                                        link.GEO_RADIUS_KM)
                source = "GEO GEOMETRY"
            budget = link.link_budget(look.slant_km, look.elevation_deg,
                                      rx_aperture_m=args.rx_aperture,
                                      clock_hz=args.clock_hz,
                                      background_cps=background)
            window = look.elevation_deg > 10.0
            stamp = datetime.now().strftime("%H:%M:%S")
            if not window:
                print(f"[{stamp}] {name} [{source}] el "
                      f"{look.elevation_deg:6.2f} deg az {look.azimuth_deg:6.1f} "
                      f"slant {look.slant_km:,.0f} km -- window closed")
            else:
                modelled_bps = (args.clock_hz * budget.eta * 0.5 * 0.9
                                * core.secret_fraction(budget.qber))
                batch_s = args.interval
                if args.seconds:
                    batch_s = min(batch_s, max(0.1, args.seconds
                                               - (time.monotonic() - started)))
                try:
                    result = _live_batch(budget.eta, budget.qber,
                                         args.clock_hz, batch_s)
                except core.QKDAbort as exc:
                    print(f"[{stamp}] {name} [{source}] el "
                          f"{look.elevation_deg:6.2f} deg loss "
                          f"{budget.loss_db:.1f} dB QBER {budget.qber:.2%} "
                          f"-- ABORT: {exc}")
                else:
                    os.write(fd, result.key)
                    total_bits += result.key_bits
                    batches += 1
                    print(f"[{stamp}] {name} [{source}] el "
                          f"{look.elevation_deg:6.2f} deg az "
                          f"{look.azimuth_deg:6.1f} slant "
                          f"{look.slant_km:,.0f} km loss {budget.loss_db:.1f} dB "
                          f"QBER {result.qber_estimate:.2%} "
                          f"+{result.key_bits:,} key bits "
                          f"(modelled {modelled_bps:,.0f} bps, "
                          f"total {total_bits:,} bits)")
            if args.seconds and time.monotonic() - started >= args.seconds:
                break
            sleep = args.interval - (time.monotonic() - tick)
            if sleep > 0:
                if args.seconds:
                    sleep = min(sleep,
                                max(0.0, args.seconds
                                    - (time.monotonic() - started)))
                time.sleep(sleep)
    except KeyboardInterrupt:
        print("\nstopped by user")
    finally:
        os.close(fd)
        try:
            os.chmod(args.out, 0o600)
        except OSError:
            pass
    _write_meta(_meta_path(args.out), {
        "target": args.target, "batches": batches,
        "total_key_bits_appended": total_bits,
        "quantum_secured": False,
        "note": "Real CSPRNG keys from classical BB84 simulation driven by "
                "live/modelled geometry; NOT quantum-secured.",
        "station": {"lat": args.lat, "lon": args.lon},
        "clock_hz": args.clock_hz, "cores_available": cores,
    })
    print(f"done: {batches} batches, {total_bits:,} key bits appended to "
          f"{args.out}; metadata in {_meta_path(args.out)}")
    return 0


def cmd_bench(args: argparse.Namespace) -> int:
    eta = 10.0 ** (-args.loss_db / 10.0)
    cores = args.cores or (os.cpu_count() or 1)
    print(f"numpy acceleration: {'yes' if core._np is not None else 'no (stdlib)'}")
    for label, photons, use_cores in [
            ("single-core", max(1_000_000, args.photons // 4), 1),
            (f"all-core ({cores})", args.photons, cores)]:
        start = time.perf_counter()
        result = core.run_bb84(photons, eta, args.qber, cores=use_cores)
        elapsed = time.perf_counter() - start
        print(f"{label}: {photons:,} photons in {elapsed:.2f}s = "
              f"{photons / elapsed:,.0f} photons/s, "
              f"{result.sifted_bits / elapsed:,.0f} sifted/s, "
              f"{result.key_bits / elapsed:,.0f} key bits/s "
              f"({result.key_bits:,} bits, QBER {result.qber_estimate:.2%}, "
              f"cores used {result.extra.get('cores_used')})")
    return 0


def cmd_selftest(_args: argparse.Namespace) -> int:
    checks = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        checks.append(ok)
        print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}")

    # Bernoulli mask statistics.
    mask = core.bernoulli_mask(0.01, 1_000_000)
    frac = mask.bit_count() / 1_000_000
    check("bernoulli mask p=0.01", abs(frac - 0.01) < 0.002, f"frac={frac:.4f}")

    # Low-QBER run produces a key of requested length.
    res = core.generate_key(256, eta=0.01, qber=0.02, cores=1)
    check("BB84 gen 256 bits", res.key_bits == 256 and len(res.key) == 32,
          f"qber={res.qber_estimate:.2%} photons={res.photons:,}")

    # High QBER aborts and produces no key.
    try:
        core.generate_key(256, eta=0.01, qber=0.20, cores=1)
        check("high-QBER abort", False, "no abort raised")
    except core.QKDAbort as exc:
        check("high-QBER abort", True, str(exc)[:70])

    # Privacy amplification length + entropy sanity on a larger key.
    big = core.generate_key(100_000, eta=0.01, qber=0.02,
                            cores=os.cpu_count() or 1)
    ones = sum(bin(b).count("1") for b in big.key) / (len(big.key) * 8)
    check("100k-bit key length/entropy",
          big.key_bits == 100_000 and 0.48 < ones < 0.52,
          f"ones fraction={ones:.4f}")

    # GEO geometry: GOES-19 from Ajax ~39.3 deg elevation, ~37,839 km.
    look = link.look_angles(43.85, -79.02, 0.0, -75.2, link.GEO_RADIUS_KM)
    check("GOES-19 look angles from Ajax",
          abs(look.elevation_deg - 39.3) < 0.5
          and abs(look.slant_km - 37839) < 60,
          f"el={look.elevation_deg:.2f} slant={look.slant_km:,.0f} km")

    # Link budget sanity: GEO night, 1 m receiver.
    budget = link.link_budget(look.slant_km, look.elevation_deg)
    check("GEO link budget", 40 < budget.loss_db < 65 and budget.qber < 0.11,
          f"loss={budget.loss_db:.1f} dB qber={budget.qber:.2%}")

    # Key file permissions.
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "key.bin")
        core.write_key_file(path, secrets.token_bytes(32))
        mode = os.stat(path).st_mode & 0o777
        check("key file 0600", mode == 0o600, f"mode={oct(mode)}")

    print(f"selftest: {sum(checks)}/{len(checks)} passed")
    return 0 if all(checks) else 1


def main(argv: list[str] | None = None) -> int:
    print(BANNER)
    parser = argparse.ArgumentParser(prog="qkd_lab", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("gen", help="generate a real key (BB84 simulation)")
    p.add_argument("--bits", type=int, default=256)
    p.add_argument("--out", default="key.bin")
    p.add_argument("--loss-db", type=float, default=20.0)
    p.add_argument("--qber", type=float, default=0.02)
    p.add_argument("--photons", type=int, default=None,
                   help="fixed photon budget (default: sized for --bits)")
    p.add_argument("--cores", type=int, default=0, help="0 = all cores")
    p.add_argument("--force", action="store_true")
    p.set_defaults(func=cmd_gen)

    p = sub.add_parser("live", help="live-geometry link, accumulating keys")
    p.add_argument("--target", default="iss",
                   choices=["iss", *link.GEO_SATELLITES])
    p.add_argument("--out", default="live-key.bin")
    p.add_argument("--lat", type=float, default=43.85)   # Ajax, Ontario
    p.add_argument("--lon", type=float, default=-79.02)
    p.add_argument("--clock-hz", type=float, default=1e9)
    p.add_argument("--rx-aperture", type=float, default=1.0)
    p.add_argument("--interval", type=float, default=10.0,
                   help="seconds between batches (ISS feed polled >=10 s)")
    p.add_argument("--seconds", type=float, default=0,
                   help="stop after N seconds (0 = run until Ctrl-C)")
    p.add_argument("--day", action="store_true",
                   help="daytime background (50 kcps instead of 1 kcps)")
    p.add_argument("--simulate", action="store_true",
                   help="ISS: use labelled simulated pass, no network")
    p.add_argument("--no-fallback", action="store_true",
                   help="ISS: exit instead of simulated fallback on feed error")
    p.add_argument("--cores", type=int, default=0)
    p.set_defaults(func=cmd_live)

    p = sub.add_parser("bench", help="benchmark this lab computer")
    p.add_argument("--photons", type=int, default=20_000_000)
    p.add_argument("--loss-db", type=float, default=20.0)
    p.add_argument("--qber", type=float, default=0.02)
    p.add_argument("--cores", type=int, default=0)
    p.set_defaults(func=cmd_bench)

    p = sub.add_parser("selftest", help="run correctness checks")
    p.set_defaults(func=cmd_selftest)

    args = parser.parse_args(argv)
    if getattr(args, "interval", 10.0) < 10.0 and args.command == "live" \
            and args.target == "iss" and not args.simulate:
        args.interval = 10.0  # respect the public feed rate limit
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
