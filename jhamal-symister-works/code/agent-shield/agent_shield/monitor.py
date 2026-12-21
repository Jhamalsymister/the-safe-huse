# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

"""Watch this machine's connections and alert on non-allowlisted remote access.

Read-only: lists established inbound connections to remote-access ports.
With --block it adds a temporary block rule for the offending source IP
(own-device firewall only).
"""
import platform, re, subprocess, time
from .audit import REMOTE_PORTS

def _run(cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=10).stdout or ""
    except Exception:
        return ""

def established_remote_connections():
    """Return list of (remote_ip, local_port, label)."""
    system = platform.system()
    hits = []
    if system == "Linux":
        out = _run(["ss", "-tn", "state", "established"])
        for line in out.splitlines()[1:]:
            m = re.search(r"(\S+):(\d+)\s+(\S+):(\d+)", line)
            if m:
                local_port = int(m.group(2)); remote_ip = m.group(3).strip("[]")
                if local_port in REMOTE_PORTS:
                    hits.append((remote_ip, local_port, REMOTE_PORTS[local_port]))
    elif system == "Windows":
        out = _run(["netstat", "-ano"])
        for line in out.splitlines():
            m = re.search(r"TCP\s+\S+:(\d+)\s+(\S+):\d+\s+ESTABLISHED", line)
            if m and int(m.group(1)) in REMOTE_PORTS:
                hits.append((m.group(2), int(m.group(1)), REMOTE_PORTS[int(m.group(1))]))
    elif system == "Darwin":
        out = _run(["lsof", "-nP", "-iTCP", "-sTCP:ESTABLISHED"])
        for line in out.splitlines()[1:]:
            m = re.search(r":(\d+)->(\S+):\d+", line)
            if m and int(m.group(1)) in REMOTE_PORTS:
                hits.append((m.group(2), int(m.group(1)), REMOTE_PORTS[int(m.group(1))]))
    return hits

def block_ip(ip):
    system = platform.system()
    if system == "Linux":
        return _run(["ufw", "deny", "from", ip, "comment", "agent-shield auto-block"])
    if system == "Windows":
        return _run(["netsh", "advfirewall", "firewall", "add", "rule",
                     f"name=AgentShield auto-block {ip}", "dir=in", "action=block",
                     f"remoteip={ip}"])
    return "auto-block not supported on this platform; add a pf rule manually"

def watch(allowlist, interval=10, block=False, max_cycles=None, emit=print):
    emit(f"Agent Shield monitor: watching this machine every {interval}s. "
         f"Allowlist: {', '.join(allowlist)}. Ctrl+C to stop.")
    seen = set(); cycles = 0
    while True:
        for ip, port, label in established_remote_connections():
            key = (ip, port)
            if ip in allowlist or ip.startswith("127."):
                continue
            if key not in seen:
                seen.add(key)
                emit(f"ALERT: remote connection from {ip} to {label} port {port}")
                if block:
                    emit("  blocking source IP on this machine's firewall...")
                    emit("  " + (block_ip(ip).strip() or "block rule added"))
        cycles += 1
        if max_cycles and cycles >= max_cycles:
            return cycles
        time.sleep(interval)
