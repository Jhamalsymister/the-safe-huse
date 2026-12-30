#!/bin/sh
set -eu
sudo nft delete table inet hashicorp_guard
echo "HashiCorp Guard table removed. Your other firewall rules were never touched."
