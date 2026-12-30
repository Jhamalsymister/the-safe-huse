#!/bin/sh
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# Apply the generated nftables guard on a Linux machine YOU administer.
set -eu
cd "$(dirname "$0")"
python3 hashicorp_firewall.py generate --config examples/config.json --format nftables --out hashicorp-guard.nft
echo "Generated hashicorp-guard.nft - review it now. It only drops non-allowlisted"
echo "sources to HashiCorp ports; it opens nothing and touches no other table."
printf 'Type APPLY to load it with nftables: '
read answer
[ "$answer" = "APPLY" ] || { echo "Cancelled - nothing changed."; exit 0; }
sudo nft -c -f hashicorp-guard.nft
sudo nft -f hashicorp-guard.nft
echo "Applied. Verify: sudo nft list table inet hashicorp_guard"
echo "Rollback: sudo nft delete table inet hashicorp_guard"
