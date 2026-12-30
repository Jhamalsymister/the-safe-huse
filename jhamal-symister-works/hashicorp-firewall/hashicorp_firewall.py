#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""HashiCorp Guard - a legal, defensive firewall rule generator.

Drawn by Jhamal Symister. Not affiliated with HashiCorp.
Generates guard rules for machines you own or are authorized to administer.
It never opens a port by itself on Linux: the nftables guard only drops
traffic to HashiCorp service ports from sources outside your allowlists,
and lets your existing firewall decide everything else.
"""
import argparse, ipaddress, json, socket, sys
from pathlib import Path

# exposure: admin = operators only, cluster = peer nodes only,
# client = workloads/clients, dns = resolvers you choose
PROFILES = {
    "vault": [
        (8200, "tcp", "admin", "Vault API"),
        (8201, "tcp", "cluster", "Vault cluster / Raft"),
        (5696, "tcp", "client", "Vault KMIP listener (only if enabled)"),
    ],
    "consul": [
        (8300, "tcp", "cluster", "Consul server RPC"),
        (8301, "tcp", "cluster", "Consul LAN Serf"),
        (8301, "udp", "cluster", "Consul LAN Serf"),
        (8302, "tcp", "cluster", "Consul WAN Serf (multi-DC only)"),
        (8302, "udp", "cluster", "Consul WAN Serf (multi-DC only)"),
        (8500, "tcp", "admin", "Consul HTTP API (prefer HTTPS 8501)"),
        (8501, "tcp", "admin", "Consul HTTPS API"),
        (8502, "tcp", "client", "Consul gRPC (only if enabled)"),
        (8503, "tcp", "client", "Consul gRPC TLS"),
        (8600, "tcp", "dns", "Consul DNS"),
        (8600, "udp", "dns", "Consul DNS"),
    ],
    "nomad": [
        (4646, "tcp", "admin", "Nomad HTTP API"),
        (4647, "tcp", "cluster", "Nomad RPC"),
        (4648, "tcp", "cluster", "Nomad Serf gossip"),
        (4648, "udp", "cluster", "Nomad Serf gossip"),
    ],
    "boundary": [
        (9200, "tcp", "admin", "Boundary API (verify against your config)"),
        (9201, "tcp", "cluster", "Boundary cluster (verify against your config)"),
        (9202, "tcp", "client", "Boundary worker proxy (verify against your config)"),
    ],
}
DEFAULT_CONFIG = {
    "services": ["vault", "consul", "nomad"],
    "admin_cidrs": ["127.0.0.1/32"],
    "cluster_cidrs": ["127.0.0.1/32"],
    "client_cidrs": ["127.0.0.1/32"],
    "dns_cidrs": ["127.0.0.1/32"],
}

def validate_cidrs(values, name, allow_world=False):
    out = []
    for v in values:
        net = ipaddress.ip_network(v, strict=False)
        if net.prefixlen == 0 and not allow_world:
            raise ValueError(f"{name}: refusing world-open {v} (pass --allow-world only if you truly mean it)")
        out.append(str(net))
    return out

def load_config(path=None, allow_world=False):
    cfg = dict(DEFAULT_CONFIG)
    if path:
        cfg.update(json.loads(Path(path).read_text()))
    for s in cfg["services"]:
        if s not in PROFILES:
            raise ValueError(f"unknown service {s!r}; choose from {sorted(PROFILES)}")
    for key in ("admin_cidrs", "cluster_cidrs", "client_cidrs", "dns_cidrs"):
        cfg[key] = validate_cidrs(cfg.get(key, []), key, allow_world)
    return cfg

def rules_for(cfg):
    allow = {"admin": cfg["admin_cidrs"], "cluster": cfg["cluster_cidrs"],
             "client": cfg["client_cidrs"], "dns": cfg["dns_cidrs"]}
    rows = []
    for svc in cfg["services"]:
        for port, proto, exposure, label in PROFILES[svc]:
            rows.append({"service": svc, "port": port, "proto": proto,
                         "exposure": exposure, "label": label,
                         "allow": allow[exposure]})
    return rows

def gen_nftables(cfg):
    lines = ["#!/usr/sbin/nft -f",
             "# HashiCorp Guard (generated) - drops non-allowlisted sources only.",
             "# It opens nothing; your existing firewall still decides allowed traffic.",
             "table inet hashicorp_guard {",
             "  chain input {",
             "    type filter hook input priority -10; policy accept;",
             "    iif lo accept"]
    for r in rules_for(cfg):
        v4 = [c for c in r["allow"] if ":" not in c]
        v6 = [c for c in r["allow"] if ":" in c]
        if v4:
            lines.append(f"    ip saddr {{ {', '.join(v4)} }} {r['proto']} dport {r['port']} return  # {r['label']}")
        if v6:
            lines.append(f"    ip6 saddr {{ {', '.join(v6)} }} {r['proto']} dport {r['port']} return  # {r['label']}")
        lines.append(f"    {r['proto']} dport {r['port']} counter drop  # {r['label']}: not allowlisted")
    lines += ["  }", "}", ""]
    return "\n".join(lines)

def gen_ufw(cfg):
    lines = ["#!/bin/sh", "# HashiCorp Guard for UFW - review order against existing rules first.",
             "# Run as root. Rollback: ufw delete <rule> for each line, or restore your backup.", "set -eu"]
    for r in rules_for(cfg):
        for cidr in r["allow"]:
            lines.append(f"ufw allow from {cidr} to any port {r['port']} proto {r['proto']} comment 'HashiCorp Guard {r['label']}'")
        lines.append(f"ufw deny to any port {r['port']} proto {r['proto']} comment 'HashiCorp Guard block {r['label']}'")
    return "\n".join(lines) + "\n"

def gen_powershell(cfg):
    lines = ["# HashiCorp Guard for Windows - run in an elevated PowerShell.",
             "# Creates scoped ALLOW rules only and refuses to apply unless the",
             "# default inbound action is Block (Windows block rules override allows,",
             "# so a block-any + allow-list design would lock everyone out).",
             "# It never disables Windows Firewall and never opens a port to the world.",
             "$ErrorActionPreference = 'Stop'",
             "$profiles = Get-NetFirewallProfile",
             "if ($profiles | Where-Object { $_.DefaultInboundAction -ne 'Block' }) {",
             "  throw 'Default inbound action is not Block on every profile. Set it first (with a backup), then re-run.'",
             "}"]
    for r in rules_for(cfg):
        remote = ",".join(f"'{c}'" for c in r["allow"]) or "'127.0.0.1/32'"
        name = f"HashiCorpGuard-{r['service']}-{r['port']}-{r['proto']}"
        lines.append(f"if (-not (Get-NetFirewallRule -DisplayName '{name}' -ErrorAction SilentlyContinue)) {{")
        lines.append(f"  New-NetFirewallRule -DisplayName '{name}' -Direction Inbound -Action Allow -Protocol {r['proto'].upper()} -LocalPort {r['port']} -RemoteAddress {remote} | Out-Null")
        lines.append("}")
    lines.append("Write-Host 'HashiCorp Guard rules applied. Verify with Get-NetFirewallRule -DisplayName HashiCorpGuard-*'")
    return "\n".join(lines) + "\n"

def audit(cfg):
    print("Local listener probe (127.0.0.1 only - this does NOT prove internet exposure):")
    seen = set()
    for r in rules_for(cfg):
        if r["proto"] != "tcp" or r["port"] in seen:
            continue
        seen.add(r["port"])
        s = socket.socket(); s.settimeout(0.25)
        open_local = s.connect_ex(("127.0.0.1", r["port"])) == 0
        s.close()
        print(f"  {r['port']}/tcp {r['label']}: {'LISTENING locally' if open_local else 'not listening locally'}")

def selftest():
    cfg = load_config()
    nft = gen_nftables(cfg)
    assert "counter drop" in nft and "8200" in nft and "4648" in nft
    assert "0.0.0.0/0" not in nft
    try:
        validate_cidrs(["0.0.0.0/0"], "admin_cidrs"); raise AssertionError("world-open accepted")
    except ValueError:
        pass
    ps = gen_powershell(cfg)
    assert "Set-NetFirewallProfile -Enabled False" not in ps
    assert "DefaultInboundAction" in ps
    assert "ufw deny" in gen_ufw(cfg)
    rows = rules_for(cfg)
    assert all(r["allow"] for r in rows)
    print(f"selftest PASS ({len(rows)} guarded port/protocol rules, world-open refused, "
          "Windows script never disables the firewall)")

def main():
    p = argparse.ArgumentParser(description="HashiCorp Guard firewall generator (legal, defensive, own machines only)")
    p.add_argument("command", choices=["audit", "plan", "generate", "selftest"])
    p.add_argument("--config", help="JSON config (see examples/config.json)")
    p.add_argument("--format", choices=["nftables", "ufw", "powershell"], default="nftables")
    p.add_argument("--out", help="write generated rules to this file instead of stdout")
    p.add_argument("--allow-world", action="store_true", help="allow 0.0.0.0/0 in allowlists (not recommended)")
    a = p.parse_args()
    if a.command == "selftest":
        selftest(); return
    cfg = load_config(a.config, a.allow_world)
    if a.command == "audit":
        audit(cfg); return
    if a.command == "plan":
        for r in rules_for(cfg):
            print(f"{r['service']:9} {r['port']}/{r['proto']:3} {r['exposure']:7} allow {', '.join(r['allow'])}  # {r['label']}")
        print("\nPlan only - nothing changed. Use generate, review, back up, then apply on your machine.")
        return
    text = {"nftables": gen_nftables, "ufw": gen_ufw, "powershell": gen_powershell}[a.format](cfg)
    if a.out:
        Path(a.out).write_text(text); print(f"wrote {a.out} ({len(text)} bytes) - review before applying")
    else:
        print(text)

if __name__ == "__main__":
    main()
