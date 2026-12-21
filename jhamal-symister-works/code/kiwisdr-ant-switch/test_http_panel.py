# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env python3
"""Live HTTP integration test: simulates the SDR Frequency Receiver
panel (a public HTTPS origin) talking to this controller, including
Chrome's Private Network Access preflight. Mock backend only; no
hardware is touched. Run: python3 test_http_panel.py
"""
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
PORT = 18074
BASE = f"http://127.0.0.1:{PORT}"
ORIGIN = "https://muse.ai"  # stand-in for the published panel origin

failures = []


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name + (f" — {detail}" if detail else ""))
    if not cond:
        failures.append(name)


def req(method, path, headers=None):
    r = urllib.request.Request(BASE + path, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            return resp.status, resp.headers, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read().decode()


def main():
    state = HERE / "ant_switch_state.json"
    lockout = HERE / "THUNDERSTORM_LOCKOUT"
    lockout.unlink(missing_ok=True)
    proc = subprocess.Popen(
        [sys.executable, str(HERE / "ant_switch.py"), "--serve", "--port", str(PORT)],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        for _ in range(50):
            try:
                req("GET", "/api/status")
                break
            except Exception:
                time.sleep(0.1)
        else:
            check("server starts", False, "no answer on /api/status")
            return 1

        # 1. Chrome PNA preflight (public HTTPS origin -> loopback),
        #    with a token header in the upcoming request.
        code, h, _ = req("OPTIONS", "/api/status", {
            "Origin": ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "x-ant-token",
            "Access-Control-Request-Private-Network": "true",
        })
        check("PNA preflight returns 204", code == 204, f"got {code}")
        check("PNA allow header present",
              h.get("Access-Control-Allow-Private-Network") == "true",
              h.get("Access-Control-Allow-Private-Network") or "missing")
        check("CORS origin allowed", h.get("Access-Control-Allow-Origin") == "*")
        check("CORS methods cover GET/POST",
              "GET" in (h.get("Access-Control-Allow-Methods") or "")
              and "POST" in (h.get("Access-Control-Allow-Methods") or ""))
        check("CORS headers cover X-Ant-Token",
              "X-Ant-Token" in (h.get("Access-Control-Allow-Headers") or ""))
        check("LNA device name present", bool(h.get("Private-Network-Access-Name")))
        pna_id = h.get("Private-Network-Access-ID") or ""
        check("LNA device ID is 6 hex bytes",
              len(pna_id.split(":")) == 6 and all(len(p) == 2 for p in pna_id.split(":")),
              pna_id)

        # 2. Status poll exactly as the panel does it.
        code, h, body = req("GET", "/api/status", {"Origin": ORIGIN})
        st = json.loads(body)
        check("status poll 200 + JSON", code == 200 and "selected" in st)
        check("status response CORS-readable",
              h.get("Access-Control-Allow-Origin") == "*")
        check("default antenna selected on init", st.get("selected") == [1],
              str(st.get("selected")))

        # 3. Panel switching: POST /api/3, then ground /api/g.
        code, _, body = req("POST", "/api/3", {"Origin": ORIGIN})
        check("POST /api/3 selects antenna 3",
              code == 200 and json.loads(body).get("selected") == [3])
        code, _, body = req("POST", "/api/g", {"Origin": ORIGIN})
        check("POST /api/g grounds all",
              code == 200 and json.loads(body).get("selected") == [])

        # 4. Thunderstorm lockout: select refused, ground still works.
        lockout.write_text("test\n")
        code, _, body = req("POST", "/api/1", {"Origin": ORIGIN})
        check("lockout refuses selection", code == 400, f"got {code}")
        code, _, body = req("POST", "/api/g", {"Origin": ORIGIN})
        check("lockout still allows ground", code == 200)
        lockout.unlink(missing_ok=True)

        # 5. Unknown antenna rejected, not silently accepted.
        code, _, _ = req("POST", "/api/9", {"Origin": ORIGIN})
        check("unknown antenna rejected", code == 400, f"got {code}")

        print(f"\n{'ALL PASS' if not failures else 'FAILURES: ' + ', '.join(failures)}")
        return 1 if failures else 0
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        lockout.unlink(missing_ok=True)
        state.unlink(missing_ok=True)


if __name__ == "__main__":
    sys.exit(main())
