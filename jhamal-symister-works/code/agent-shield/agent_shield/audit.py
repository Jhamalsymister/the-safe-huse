# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

"""Read-only audit of remote-access exposure on THIS machine only."""
import platform, re, socket, subprocess, sys

REMOTE_PORTS = {
    22: "SSH", 23: "Telnet", 3389: "RDP (Windows Remote Desktop)",
    5900: "VNC", 5901: "VNC", 7070: "AnyDesk", 5938: "TeamViewer",
    4899: "Radmin", 5631: "pcAnywhere", 6129: "DameWare",
    1723: "PPTP", 8291: "Winbox", 5985: "WinRM HTTP", 5986: "WinRM HTTPS",
    445: "SMB", 135: "RPC", 139: "NetBIOS",
}

REMOTE_PROCESSES = [
    "teamviewer", "anydesk", "rustdesk", "splashtop", "logmein",
    "vncserver", "x11vnc", "tightvnc", "ultravnc", "realvnc",
    "sshd", "dropbear", "radmin", "ammyy", "screenconnect",
    "connectwise", "bomgar", "beyondtrust", "parsec", "moonlight",
    "chrome_remote", "remoting_host", "nomachine", "nxserver",
]

def _run(cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
        return r.stdout or ""
    except Exception:
        return ""

def listening_ports():
    """Return list of (port, proto, process_or_empty) from OS tools, read-only."""
    system = platform.system()
    found = []
    if system == "Linux":
        out = _run(["ss", "-tulnp"]) or _run(["netstat", "-tulnp"])
        for line in out.splitlines():
            m = re.search(r":(\d+)\s", line)
            if m:
                proto = "tcp" if "tcp" in line.lower() else "udp"
                proc = ""
                pm = re.search(r'users:\(\("([^"]+)"', line)
                if pm: proc = pm.group(1)
                found.append((int(m.group(1)), proto, proc))
    elif system == "Darwin":
        out = _run(["lsof", "-nP", "-iTCP", "-sTCP:LISTEN"])
        for line in out.splitlines()[1:]:
            m = re.search(r":(\d+)\s+\(LISTEN\)", line)
            if m:
                found.append((int(m.group(1)), "tcp", line.split()[0]))
    elif system == "Windows":
        out = _run(["netstat", "-ano"])
        for line in out.splitlines():
            m = re.search(r"(TCP|UDP)\s+\S+:(\d+)\s+\S+\s+(LISTENING)?", line)
            if m and (m.group(1) == "UDP" or m.group(3)):
                found.append((int(m.group(2)), m.group(1).lower(), ""))
    # dedupe, keep process names
    seen = {}
    for port, proto, proc in found:
        seen.setdefault((port, proto), proc)
    return sorted((p, pr, proc) for (p, pr), proc in seen.items())

def remote_processes_running():
    system = platform.system()
    hits = []
    if system in ("Linux", "Darwin"):
        out = _run(["ps", "aux"]).lower()
    elif system == "Windows":
        out = _run(["tasklist"]).lower()
    else:
        out = ""
    for name in REMOTE_PROCESSES:
        if name in out:
            hits.append(name)
    return hits

def firewall_status():
    system = platform.system()
    if system == "Linux":
        ufw = _run(["ufw", "status"])
        if "Status: active" in ufw: return "ufw: active"
        if "Status: inactive" in ufw: return "ufw: INACTIVE"
        nft = _run(["nft", "list", "ruleset"])
        if nft.strip(): return "nftables: rules present"
        ipt = _run(["iptables", "-L", "-n"])
        if ipt.strip(): return "iptables: rules present"
        return "no active Linux firewall detected"
    if system == "Darwin":
        out = _run(["/usr/libexec/ApplicationFirewall/socketfilterfw", "--getglobalstate"])
        return "macOS firewall: " + (out.strip() or "unknown")
    if system == "Windows":
        out = _run(["netsh", "advfirewall", "show", "allprofiles", "state"])
        return "Windows Firewall profiles: " + ("; ".join(out.split()) or "unknown")
    return "unknown platform"

def audit():
    ports = listening_ports()
    exposed = [(p, pr, proc, REMOTE_PORTS[p]) for (p, pr, proc) in ports if p in REMOTE_PORTS]
    return {
        "hostname": socket.gethostname(),
        "platform": f"{platform.system()} {platform.release()}",
        "listening_ports": ports,
        "exposed_remote_ports": exposed,
        "remote_processes": remote_processes_running(),
        "firewall": firewall_status(),
    }

def format_audit(a):
    lines = [
        f"Agent Shield audit — {a['hostname']} ({a['platform']})",
        f"Firewall: {a['firewall']}",
        "",
        "Remote-access ports listening on this machine:",
    ]
    if a["exposed_remote_ports"]:
        for port, proto, proc, label in a["exposed_remote_ports"]:
            lines.append(f"  ! {port}/{proto}  {label}" + (f"  (process: {proc})" if proc else ""))
    else:
        lines.append("  none of the known remote-access ports are listening.")
    lines.append("")
    lines.append("Remote-control processes running:")
    if a["remote_processes"]:
        for p in a["remote_processes"]:
            lines.append(f"  ! {p}")
    else:
        lines.append("  none detected.")
    lines.append("")
    lines.append(f"All listening ports found: {len(a['listening_ports'])}")
    lines.append("Next: `agent-shield plan` shows the exact block rules (dry-run). "
                 "`agent-shield apply` installs them on THIS machine only, with your confirmation.")
    return "\n".join(lines)
