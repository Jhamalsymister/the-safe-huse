# HashiCorp Guard — a legal firewall for HashiCorp services

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister · jhamalsymister@gmail.com · Ajax, Ontario

A defensive firewall rule generator for HashiCorp Vault, Consul, Nomad and
Boundary, for machines **you own or are authorized to administer**. It is not
affiliated with or endorsed by HashiCorp; HashiCorp, Vault, Consul, Nomad and
Boundary are trademarks of HashiCorp. Nothing here modifies HashiCorp
software, bypasses licensing, or reaches into anyone else's machine — that is
what makes it legal: your machine, your rules, your consent.

## What it does

Default posture: **nobody reaches a HashiCorp port unless their network is on
your allowlist.** Ports are grouped by who should ever talk to them:

- **admin** — operators only (Vault API 8200, Consul 8500/8501, Nomad 4646, Boundary 9200)
- **cluster** — peer nodes only, never the internet (Vault 8201, Consul 8300–8302, Nomad 4647/4648, Boundary 9201)
- **client** — workloads (Consul gRPC 8502/8503, Vault KMIP 5696 if enabled, Boundary proxy 9202)
- **dns** — resolvers you choose (Consul DNS 8600)

Default ports follow HashiCorp's published port references for Vault, Consul
and Nomad; Boundary ports are marked "verify against your config" in the code.
If you changed a port in your agent config, change it in `PROFILES` too.

## Safety design

- **Linux (nftables):** the guard is its own table (`inet hashicorp_guard`)
  that only *drops* non-allowlisted sources. It opens nothing, flushes
  nothing, and your existing firewall still decides allowed traffic.
  Rollback is one command and touches nothing else.
- **Windows (PowerShell):** creates scoped allow rules only, and refuses to
  apply unless the default inbound action is Block — because Windows block
  rules override allows, a naive block-any design would lock everyone out.
  It never disables Windows Firewall.
- **UFW:** allow-then-deny pairs; check rule order against your existing rules.
- World-open allowlists (`0.0.0.0/0`) are refused unless you pass
  `--allow-world` on purpose.
- A firewall is one layer: keep TLS and ACLs on Vault/Consul/Nomad/Boundary.
  This does not replace them, and it cannot fix a service bound to the
  internet with weak tokens.

## Use

```sh
python3 hashicorp_firewall.py selftest
python3 hashicorp_firewall.py audit                     # what is listening locally
python3 hashicorp_firewall.py plan --config examples/config.json
python3 hashicorp_firewall.py generate --config examples/config.json --format nftables --out hashicorp-guard.nft
python3 hashicorp_firewall.py generate --config examples/config.json --format powershell --out Protect-HashiCorp-Firewall.ps1
./apply-linux.sh        # review, type APPLY, syntax-checked before loading
./rollback-linux.sh     # removes only the guard table
```

Edit `examples/config.json` first: put your real admin, cluster, client and
DNS networks in. The shipped example uses private LAN ranges as placeholders.
Test on staging or one node first, keep a second admin session open, and back
up your current rules (`sudo nft list ruleset > backup.nft` /
`netsh advfirewall export backup.wfw`) before applying anywhere that matters.

## Licence

GNU GPL v2.0 (see LICENSE). Free to use, study and share; paid commercial
licensing is available from the author, same dual-licence shape as the rest
of the Jhamal Symister works collection.
