# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# HashiCorp Guard for Windows - run in an elevated PowerShell.
# Creates scoped ALLOW rules only and refuses to apply unless the
# default inbound action is Block (Windows block rules override allows,
# so a block-any + allow-list design would lock everyone out).
# It never disables Windows Firewall and never opens a port to the world.
$ErrorActionPreference = 'Stop'
$profiles = Get-NetFirewallProfile
if ($profiles | Where-Object { $_.DefaultInboundAction -ne 'Block' }) {
  throw 'Default inbound action is not Block on every profile. Set it first (with a backup), then re-run.'
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8200-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8200-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8200 -RemoteAddress '127.0.0.1/32' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8201-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8201-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8201 -RemoteAddress '127.0.0.1/32' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-5696-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-5696-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5696 -RemoteAddress '127.0.0.1/32' | Out-Null
}
Write-Host 'HashiCorp Guard rules applied. Verify with Get-NetFirewallRule -DisplayName HashiCorpGuard-*'
