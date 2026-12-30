#!/bin/sh
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

set -eu
sudo nft delete table inet hashicorp_guard
echo "HashiCorp Guard table removed. Your other firewall rules were never touched."
