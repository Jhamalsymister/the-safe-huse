<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Agent Shield — ban unauthorized remote agents from your laptop

**By Journalist Jhamal Symister.** Defensive cybersecurity for your own
machine: audit remote-access exposure, block inbound remote-control ports
(SSH, RDP, VNC, TeamViewer, AnyDesk and friends) except from an allowlist
you control, monitor live connections, and harden the OS.

## The legal rule this follows
You may protect any computer **you own or are authorized to administer**.
Agent Shield only ever acts on the machine it runs on: it never scans,
connects to, or modifies anyone else's laptop. Blocking agents from
*other people's* machines without their authorization would itself be
unauthorized interference — so this tool is built the legal way: run it
on your laptop, or on machines whose owners asked you to protect them.

## Commands (Python 3.10+, no dependencies)
```
python -m agent_shield audit     # read-only: what remote access is exposed here?
python -m agent_shield plan      # dry-run: exact firewall rules, nothing applied
python -m agent_shield apply     # install rules on THIS machine (asks, needs admin)
python -m agent_shield monitor   # alert on non-allowlisted remote connections
python -m agent_shield monitor --block   # also auto-block the source IP
python -m agent_shield harden    # OS hardening checklist (SSH key-only, RDP off…)
```
Allowlist your own devices: `python -m agent_shield plan --allow 127.0.0.1 192.168.1.50`

## What it blocks (inbound, this machine only)
SSH 22 · Telnet 23 · RDP 3389 · VNC 5900/5901 · AnyDesk 7070 ·
TeamViewer 5938 · Radmin 4899 · pcAnywhere 5631 · DameWare 6129 ·
WinRM 5985/5986 · PPTP 1723 · Winbox 8291 — TCP and UDP, with
default-deny incoming. Outbound traffic is untouched, so your browsing,
updates and apps keep working.

## Safety design
- Dry-run first: `plan` changes nothing; `apply` requires typing APPLY.
- Own-device only; no scanning or touching of other machines, ever.
- Allowlist-first: trusted IPs keep access (e.g., your phone on your LAN).
- Monitor is read-only unless you pass `--block`.
- Works on Linux (ufw/nftables), Windows (Windows Firewall), macOS (pf).

## Honest limits
A firewall stops network connections; it cannot remove malware already
installed, and some remote tools tunnel over HTTPS (443) — pair this
with `audit` (process check), `harden`, OS updates, and removing
remote-control apps you don't use. No tool can "ban agents" from
machines you don't administer; that authority belongs to each owner.
