# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

"""Generate own-device firewall block rules. Dry-run by default.

Rules block INBOUND connections to known remote-access ports from every
source EXCEPT an allowlist you control (default: loopback + your LAN
optionally). Outbound traffic is untouched. Nothing here connects to,
scans, or touches any other person's machine.
"""
import platform

BLOCK_PORTS = [22, 23, 3389, 5900, 5901, 7070, 5938, 4899, 5631, 6129,
               5985, 5986, 1723, 8291]

def linux_ufw_rules(allow_ips):
    rules = []
    for ip in allow_ips:
        rules.append(f"ufw allow from {ip} comment 'agent-shield allowlist'")
    for p in BLOCK_PORTS:
        rules.append(f"ufw deny {p}/tcp comment 'agent-shield block remote agents'")
        rules.append(f"ufw deny {p}/udp comment 'agent-shield block remote agents'")
    rules.append("ufw default deny incoming")
    rules.append("ufw default allow outgoing")
    rules.append("ufw --force enable")
    return rules

def linux_nftables_rules(allow_ips):
    allow = ", ".join(allow_ips) if allow_ips else "127.0.0.1"
    ports = ", ".join(str(p) for p in BLOCK_PORTS)
    return [
        "nft add table inet agent_shield",
        "nft 'add chain inet agent_shield input { type filter hook input priority 0; policy accept; }'",
        f"nft add rule inet agent_shield input ip saddr {{ {allow} }} accept",
        f"nft add rule inet agent_shield input tcp dport {{ {ports} }} drop",
        f"nft add rule inet agent_shield input udp dport {{ {ports} }} drop",
    ]

def windows_rules(allow_ips):
    rules = []
    remote = ",".join(allow_ips) if allow_ips else "127.0.0.1"
    for p in BLOCK_PORTS:
        rules.append(
            f'netsh advfirewall firewall add rule name="AgentShield block {p}" '
            f'dir=in action=block protocol=TCP localport={p}')
    rules.append(
        f'netsh advfirewall firewall add rule name="AgentShield allowlist" '
        f'dir=in action=allow protocol=TCP remoteip={remote}')
    return rules

def macos_pf_rules(allow_ips):
    ports = ", ".join(str(p) for p in BLOCK_PORTS)
    allow = " ".join(allow_ips) if allow_ips else "127.0.0.1"
    return [
        "# add to /etc/pf.conf anchors, then: sudo pfctl -f /etc/pf.conf -e",
        f"table <agent_shield_allow> {{ {allow} }}",
        "pass in quick from <agent_shield_allow> to any",
        f"block drop in quick proto tcp to any port {{ {ports} }}",
        f"block drop in quick proto udp to any port {{ {ports} }}",
    ]

def plan(allow_ips=None):
    allow_ips = allow_ips or ["127.0.0.1"]
    system = platform.system()
    if system == "Linux":
        return {"platform": "Linux (ufw)", "rules": linux_ufw_rules(allow_ips),
                "alt": {"Linux (nftables)": linux_nftables_rules(allow_ips)}}
    if system == "Windows":
        return {"platform": "Windows Firewall", "rules": windows_rules(allow_ips), "alt": {}}
    if system == "Darwin":
        return {"platform": "macOS pf", "rules": macos_pf_rules(allow_ips), "alt": {}}
    return {"platform": system, "rules": [], "alt": {}}

def format_plan(p):
    lines = [f"Agent Shield block plan — {p['platform']} (dry-run, nothing applied yet)", ""]
    lines += [f"  {r}" for r in p["rules"]]
    for name, rules in p.get("alt", {}).items():
        lines += ["", f"Alternative — {name}:"] + [f"  {r}" for r in rules]
    lines += ["",
              "These rules block inbound remote-access ports on THIS machine,",
              "except from your allowlist. Run `agent-shield apply` to install",
              "them (asks for confirmation; needs admin/sudo)."]
    return "\n".join(lines)
