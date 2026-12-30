#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""
Usable antenna switch controller for KiwiSDR — receive-only, legal, safe.

What this does
--------------
Drives a relay antenna switch for a KiwiSDR (or any HF receiver) with:
- Break-before-make switching (all relays off, settle, then select)
- One-hot interlock by default (exactly one antenna, or ground)
- Antenna 0 = GROUND / disconnect (all relays off)
- Optional antenna-mix mode (multiple antennas, like KiwiSDR mix mode)
- Thunderstorm lockout (refuses to connect any antenna while locked)
- Idle watchdog: revert to a default antenna after N minutes (optional)
- State persistence + logging, readback verification where supported
- KiwiSDR-compatible CLI:  s | g | +N | -N | tN   (ant-switch-frontend style)
- Small HTTP API + web page for LAN control (token optional)

Backends (config "backend"):
- "mock"          : dry-run, records relay actions (tests / demo)
- "beagle-gpio"   : BeagleBone Black/Green/AI sysfs GPIO, KiwiSDR safe pins
                    P8.11-19 + P8.26 (same mapping as KiwiSDR's own backend)
- "kmtronic-web"  : KMTronic LAN 8-channel WEB relay (HTTP)
- "kmtronic-udp"  : KMTronic LAN 8-channel UDP relay
- "script"        : call an external command per relay change

Legality & safety (read README.md):
- KiwiSDR is a RECEIVER. Switching receive antennas needs no licence.
- Never transmit through this switch unless every relay and connector is
  RF-power rated and you hold the required licence. This code assumes RX.
- BeagleBone GPIO is 3.3 V logic and cannot drive a relay coil directly:
  use an opto-isolated relay board or transistor drivers with flyback
  diodes. Keep RF leads short; cheap relay boards add loss and crosstalk.
- Ground/disconnect antennas during thunderstorms. The lockout in this
  code helps, but it is not lightning protection.
"""

from __future__ import annotations

import argparse
import json
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_CONFIG = HERE / "antennas.json"
STATE_FILE = HERE / "ant_switch_state.json"
LOCKOUT_FILE = HERE / "THUNDERSTORM_LOCKOUT"

# KiwiSDR beagle-gpio safe pins (P8.11..19, P8.26), per platform.
SAFE_GPIOS = {
    "BBG/BBB": [45, 44, 23, 26, 47, 46, 27, 65, 22, 61],
    "BBAI": [75, 74, 107, 109, 99, 125, 242, 105, 106, 124],
    "BBAI-64": [360, 359, 389, 375, 361, 362, 303, 304, 388, 351],
}


@dataclass
class Antenna:
    index: int  # 1..N (0 is ground)
    name: str
    channel: int  # relay channel / GPIO list position (1-based)
    bands: str = ""
    notes: str = ""


@dataclass
class Config:
    backend: str = "mock"
    antennas: list = field(default_factory=list)
    mix_mode: bool = False
    default_antenna: int = 1
    break_before_make_ms: int = 60
    settle_ms: int = 30
    idle_revert_minutes: float = 0  # 0 = off
    kmtronic_host: str = "192.168.1.199"
    kmtronic_port: int = 80
    script_cmd: str = ""
    http_token: str = ""


def load_config(path: Path) -> Config:
    raw = json.loads(path.read_text())
    cfg = Config()
    for k, v in raw.items():
        if k == "antennas":
            cfg.antennas = [Antenna(**a) for a in v]
        elif hasattr(cfg, k):
            setattr(cfg, k, v)
    if not cfg.antennas:
        raise ValueError("config has no antennas")
    idx = [a.index for a in cfg.antennas]
    if len(set(idx)) != len(idx) or min(idx) < 1:
        raise ValueError("antenna indexes must be unique and >= 1")
    return cfg


# ---------------------------------------------------------------- backends
class MockBackend:
    """Records every relay action; used for tests and dry-run demos."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.state = {a.channel: False for a in cfg.antennas}
        self.log: list[str] = []

    def initialize(self):
        self.log.append("init")

    def set_channel(self, channel: int, on: bool):
        self.state[channel] = on
        self.log.append(f"ch{channel}={'ON' if on else 'OFF'}")

    def read_channel(self, channel: int):
        return self.state[channel]


class BeagleGPIOBackend:
    """BeagleBone sysfs GPIO. Must run as root on the KiwiSDR host."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.pins = self._detect_pins()

    def _detect_pins(self):
        model = Path("/proc/device-tree/model").read_bytes().decode(errors="replace").strip("\x00")
        if "BeagleBone AI-64" in model:
            return SAFE_GPIOS["BBAI-64"]
        if "BeagleBone AI" in model:
            return SAFE_GPIOS["BBAI"]
        if "AM335x" in model or "BeagleBone" in model:
            return SAFE_GPIOS["BBG/BBB"]
        raise RuntimeError(f"Unknown BeagleBone platform: {model!r} (use mock/kmtronic off-device)")

    def _gpio(self, pin: int) -> Path:
        return Path(f"/sys/class/gpio/gpio{pin}")

    def initialize(self):
        for pin in self.pins[: len(self.cfg.antennas)]:
            d = self._gpio(pin)
            if not d.exists():
                Path("/sys/class/gpio/export").write_text(str(pin))
                time.sleep(0.05)
            (d / "direction").write_text("out")
            (d / "value").write_text("0")

    def set_channel(self, channel: int, on: bool):
        pin = self.pins[channel - 1]
        (self._gpio(pin) / "value").write_text("1" if on else "0")

    def read_channel(self, channel: int):
        pin = self.pins[channel - 1]
        return (self._gpio(pin) / "value").read_text().strip() == "1"


class BeagleAI64GpiodBackend:
    """BeagleBone AI-64 GPIO via libgpiod (gpiochip1), P8.11-19 + P8.26.
    Lines per BeagleBoard AI-64 expansion docs: P8.11=60, P8.12=59,
    P8.13=89, P8.14=75, P8.15=61, P8.16=62, P8.17=3, P8.18=4,
    P8.19=88, P8.26=51 (all gpiochip1, 3.3V logic).
    Install on the board: sudo apt install python3-libgpiod gpiod
    """
    LINES = [60, 59, 89, 75, 61, 62, 3, 4, 88, 51]

    def __init__(self, cfg: Config):
        self.cfg = cfg
        try:
            import gpiod  # type: ignore
        except ImportError as e:
            raise RuntimeError(
                "python3-libgpiod not installed on the AI-64: "
                "sudo apt install python3-libgpiod gpiod") from e
        self._gpiod = gpiod
        self.chip = gpiod.Chip("/dev/gpiochip1")
        self.lines = {}
        self.state = {}

    def initialize(self):
        for ch in range(1, len(self.cfg.antennas) + 1):
            line = self.chip.get_line(self.LINES[ch - 1])
            line.request(consumer="ant-switch", type=self._gpiod.LINE_REQ_DIR_OUT,
                         default_vals=[0])
            self.lines[ch] = line
            self.state[ch] = False

    def set_channel(self, channel: int, on: bool):
        self.lines[channel].set_value(1 if on else 0)
        self.state[channel] = on

    def read_channel(self, channel: int):
        return bool(self.lines[channel].get_value())


class KMTronicWebBackend:
    """KMTronic LAN WEB relay: GET /relays.cgi?relayN=1|0 (common firmware)."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.state = {}

    def initialize(self):
        self._get("/relays.cgi")

    def _get(self, path: str) -> str:
        url = f"http://{self.cfg.kmtronic_host}:{self.cfg.kmtronic_port}{path}"
        req = urllib.request.Request(url, headers={"User-Agent": "kiwisdr-ant-switch"})
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.read().decode(errors="replace")

    def set_channel(self, channel: int, on: bool):
        self._get(f"/relays.cgi?relay{channel}={'1' if on else '0'}")
        self.state[channel] = on

    def read_channel(self, channel: int):
        return self.state.get(channel)


class KMTronicUDPBackend:
    """KMTronic UDP relay: 3-byte commands FF <relay> 01|00 to UDP port 12345."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.state = {}

    def initialize(self):
        pass

    def set_channel(self, channel: int, on: bool):
        pkt = bytes([0xFF, channel, 0x01 if on else 0x00])
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.settimeout(3)
            s.sendto(pkt, (self.cfg.kmtronic_host, 12345))
        self.state[channel] = on

    def read_channel(self, channel: int):
        return self.state.get(channel)


class ScriptBackend:
    """Call cfg.script_cmd with args: <channel> <on|off>. Exit 0 = success."""

    def __init__(self, cfg: Config):
        self.cfg = cfg
        self.state = {}

    def initialize(self):
        pass

    def set_channel(self, channel: int, on: bool):
        cmd = self.cfg.script_cmd.split() + [str(channel), "on" if on else "off"]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        if r.returncode != 0:
            raise RuntimeError(f"script failed: {r.stderr.strip()}")
        self.state[channel] = on

    def read_channel(self, channel: int):
        return self.state.get(channel)


BACKENDS = {
    "mock": MockBackend,
    "beagle-gpio": BeagleGPIOBackend,
    "beagle-ai64-gpiod": BeagleAI64GpiodBackend,
    "kmtronic-web": KMTronicWebBackend,
    "kmtronic-udp": KMTronicUDPBackend,
    "script": ScriptBackend,
}


# -------------------------------------------------------------- controller
class AntennaSwitch:
    def __init__(self, cfg: Config, backend=None):
        self.cfg = cfg
        self.backend = backend or BACKENDS[cfg.backend](cfg)
        self.by_index = {a.index: a for a in cfg.antennas}
        self.selected: set[int] = set()
        self.last_change = time.time()
        self._lock = threading.Lock()
        self._load_state()

    # -- state persistence
    def _load_state(self):
        if STATE_FILE.exists():
            try:
                s = json.loads(STATE_FILE.read_text())
                self.selected = {i for i in s.get("selected", []) if i in self.by_index}
            except Exception:
                self.selected = set()

    def _save_state(self):
        STATE_FILE.write_text(json.dumps(
            {"selected": sorted(self.selected), "updated": time.time()}, indent=2))

    # -- safety helpers
    def lockout_active(self) -> bool:
        return LOCKOUT_FILE.exists()

    def _all_off(self):
        for a in self.cfg.antennas:
            self.backend.set_channel(a.channel, False)
        time.sleep(self.cfg.break_before_make_ms / 1000.0)

    def _verify(self, expected: set[int]):
        for a in self.cfg.antennas:
            got = self.backend.read_channel(a.channel)
            want = a.index in expected
            if got is not None and got != want:
                raise RuntimeError(
                    f"readback mismatch on antenna {a.index} ({a.name}): "
                    f"relay {'ON' if got else 'OFF'}, expected {'ON' if want else 'OFF'}")

    # -- operations (KiwiSDR ant_switch semantics)
    def initialize(self):
        self.backend.initialize()
        self._all_off()
        if self.lockout_active():
            self.selected = set()
        elif self.cfg.default_antenna in self.by_index:
            self.select(self.cfg.default_antenna, _init=True)
        self._save_state()

    def ground_all(self):
        with self._lock:
            self._all_off()
            self.selected = set()
            self.last_change = time.time()
            self._verify(set())
            self._save_state()
        return self.show_selected()

    def select(self, index: int, _init: bool = False):
        """Select one antenna (single mode) or add it (mix mode). 0 = ground."""
        if index == 0:
            return self.ground_all()
        if index not in self.by_index:
            raise ValueError(f"antenna {index} not configured (have {sorted(self.by_index)})")
        if self.lockout_active():
            raise PermissionError(
                "THUNDERSTORM LOCKOUT active: antennas stay grounded. "
                f"Remove {LOCKOUT_FILE.name} to re-enable.")
        with self._lock:
            if self.cfg.mix_mode and not _init:
                target = set(self.selected) | {index}
                # break-before-make for the newly added path only
                self.backend.set_channel(self.by_index[index].channel, False)
                time.sleep(self.cfg.break_before_make_ms / 1000.0)
                self.backend.set_channel(self.by_index[index].channel, True)
            else:
                target = {index}
                self._all_off()  # break-before-make: everything off first
                self.backend.set_channel(self.by_index[index].channel, True)
            time.sleep(self.cfg.settle_ms / 1000.0)
            self._verify(target)
            self.selected = target
            self.last_change = time.time()
            self._save_state()
        return self.show_selected()

    def deselect(self, index: int):
        if index not in self.by_index:
            raise ValueError(f"antenna {index} not configured")
        with self._lock:
            self.backend.set_channel(self.by_index[index].channel, False)
            self.selected.discard(index)
            self.last_change = time.time()
            self._verify(set(self.selected))
            self._save_state()
        return self.show_selected()

    def toggle(self, index: int):
        if index in self.selected:
            return self.deselect(index)
        return self.select(index)

    def show_selected(self) -> str:
        lst = ",".join(str(i) for i in sorted(self.selected))
        return f"Selected antennas: {lst}" if lst else "Selected antennas: "

    def status(self) -> dict:
        return {
            "selected": sorted(self.selected),
            "antennas": [
                {"index": a.index, "name": a.name, "bands": a.bands,
                 "channel": a.channel, "on": a.index in self.selected}
                for a in self.cfg.antennas
            ],
            "mix_mode": self.cfg.mix_mode,
            "lockout": self.lockout_active(),
            "backend": self.cfg.backend,
        }

    def idle_watchdog(self):
        """Revert to default antenna after idle_revert_minutes (0 = off)."""
        if self.cfg.idle_revert_minutes <= 0:
            return False
        if time.time() - self.last_change < self.cfg.idle_revert_minutes * 60:
            return False
        if self.selected == {self.cfg.default_antenna} or self.lockout_active():
            return False
        self.select(self.cfg.default_antenna)
        return True


# --------------------------------------------------------------------- CLI
def cli(sw: AntennaSwitch, args: list[str]) -> int:
    """KiwiSDR ant-switch-frontend compatible commands:
       s = show selected, g = ground all, +N = select N, -N = deselect N,
       tN = toggle N, N = select N. Extra: status, lockout on|off, init."""
    if not args:
        print(sw.show_selected())
        return 0
    cmd = args[0]
    try:
        if cmd == "s":
            print(sw.show_selected())
        elif cmd == "g":
            print(sw.ground_all())
        elif cmd.startswith("+"):
            print(sw.select(int(cmd[1:])))
        elif cmd.startswith("-"):
            print(sw.deselect(int(cmd[1:])))
        elif cmd.startswith("t"):
            print(sw.toggle(int(cmd[1:])))
        elif cmd.isdigit():
            print(sw.select(int(cmd)))
        elif cmd == "status":
            print(json.dumps(sw.status(), indent=2))
        elif cmd == "init":
            sw.initialize()
            print(sw.show_selected())
        elif cmd == "lockout" and len(args) > 1:
            if args[1] == "on":
                LOCKOUT_FILE.write_text("thunderstorm lockout\n")
                print(sw.ground_all())
                print("Lockout ON: antennas grounded")
            else:
                LOCKOUT_FILE.unlink(missing_ok=True)
                print("Lockout OFF")
        else:
            print(f"unknown command: {cmd}", file=sys.stderr)
            return 2
    except (ValueError, PermissionError, RuntimeError) as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1
    return 0


# -------------------------------------------------------------------- HTTP
def _pna_id() -> str:
    """Stable 48-bit ID (6 hex bytes, colon-separated) naming this
    controller in Chrome's Local Network Access permission prompt.
    Derived from the hostname + config path so it stays the same
    across restarts on the same machine without storing state."""
    import hashlib
    seed = f"{socket.gethostname()}:{DEFAULT_CONFIG}".encode()
    h = hashlib.sha256(seed).hexdigest()[:12]
    return ":".join(h[i:i + 2] for i in range(0, 12, 2))


def serve(sw: AntennaSwitch, host: str, port: int):
    page = """<!doctype html><html><head><meta charset=utf-8>
<title>KiwiSDR Antenna Switch</title></head><body>
<h2>KiwiSDR Antenna Switch (receive-only)</h2><div id=btns></div>
<p><button onclick="act('g')">GROUND ALL</button></p><pre id=st></pre>
<script>
async function refresh(){const r=await fetch('/api/status');const s=await r.json();
 document.getElementById('st').textContent=JSON.stringify(s,null,2);
 document.getElementById('btns').innerHTML=s.antennas.map(a=>
  `<button onclick="act('${a.index}')" ${a.on?'style="background:#2a7"':''}>${a.index}. ${a.name}</button>`).join(' ');}
async function act(c){await fetch('/api/'+c,{method:'POST'});refresh();}
refresh();setInterval(refresh,3000);
</script></body></html>"""

    class H(BaseHTTPRequestHandler):
        def _send(self, code, body, ctype="application/json"):
            b = body.encode() if isinstance(body, str) else body
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(b)))
            # CORS + Private Network Access: lets the SDR Frequency
            # Receiver page (a public HTTPS origin) read status and POST
            # selections to this loopback/LAN controller. Chrome sends a
            # PNA preflight (Access-Control-Request-Private-Network: true)
            # before any public->local/private request and blocks the
            # real request unless the preflight response carries
            # Access-Control-Allow-Private-Network: true. The optional
            # X-Ant-Token still gates POSTs when configured; no cookies
            # are used, so a wildcard origin is safe here.
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "X-Ant-Token, Content-Type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Vary", "Origin, Access-Control-Request-Headers, "
                                     "Access-Control-Request-Private-Network")
            # Chrome's Local Network Access permission prompt (for
            # non-loopback private targets) reads these two headers on
            # the preflight response to name the device asking.
            self.send_header("Private-Network-Access-Name", "kiwisdr-ant-switch")
            self.send_header("Private-Network-Access-ID", _pna_id())
            self.end_headers()
            self.wfile.write(b)

        def do_OPTIONS(self):
            self._send(204, "")

        def _auth_ok(self):
            tok = sw.cfg.http_token
            return not tok or self.headers.get("X-Ant-Token") == tok

        def do_GET(self):
            if self.path == "/":
                self._send(200, page, "text/html")
            elif self.path == "/api/status":
                self._send(200, json.dumps(sw.status()))
            else:
                self._send(404, '{"error":"not found"}')

        def do_POST(self):
            if not self._auth_ok():
                return self._send(403, '{"error":"bad token"}')
            m = self.path.removeprefix("/api/")
            try:
                if m == "g":
                    sw.ground_all()
                elif m.isdigit():
                    sw.select(int(m))
                else:
                    return self._send(404, '{"error":"not found"}')
                self._send(200, json.dumps(sw.status()))
            except Exception as e:
                self._send(400, json.dumps({"error": str(e)}))

        def log_message(self, *a):
            pass

    def watchdog():
        while True:
            time.sleep(20)
            try:
                sw.idle_watchdog()
            except Exception:
                pass

    threading.Thread(target=watchdog, daemon=True).start()
    print(f"Antenna switch UI: http://{host}:{port}/  (backend={sw.cfg.backend})")
    ThreadingHTTPServer((host, port), H).serve_forever()


def main():
    ap = argparse.ArgumentParser(description="KiwiSDR antenna switch controller")
    ap.add_argument("--config", default=str(DEFAULT_CONFIG))
    ap.add_argument("--serve", action="store_true", help="run HTTP UI/API")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8074)
    ap.add_argument("cmd", nargs="*", help="s | g | +N | -N | tN | N | status | init | lockout on|off")
    a = ap.parse_args()
    cfg = load_config(Path(a.config))
    sw = AntennaSwitch(cfg)
    if a.serve:
        sw.initialize()
        serve(sw, a.host, a.port)
        return 0
    return cli(sw, a.cmd)


if __name__ == "__main__":
    sys.exit(main())
