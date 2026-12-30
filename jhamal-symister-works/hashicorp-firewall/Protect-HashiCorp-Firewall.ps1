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
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8200-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8200 -RemoteAddress '127.0.0.1/32','192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8201-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-8201-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8201 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-5696-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-vault-5696-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5696 -RemoteAddress '10.0.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8300-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8300-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8300 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8301-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8301-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8301 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8301-udp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8301-udp' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 8301 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8302-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8302-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8302 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8302-udp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8302-udp' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 8302 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8500-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8500-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8500 -RemoteAddress '127.0.0.1/32','192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8501-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8501-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8501 -RemoteAddress '127.0.0.1/32','192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8502-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8502-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8502 -RemoteAddress '10.0.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8503-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8503-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8503 -RemoteAddress '10.0.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8600-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8600-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8600 -RemoteAddress '192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8600-udp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-consul-8600-udp' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 8600 -RemoteAddress '192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4646-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4646-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4646 -RemoteAddress '127.0.0.1/32','192.168.1.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4647-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4647-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4647 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4648-tcp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4648-tcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4648 -RemoteAddress '10.0.0.0/24' | Out-Null
}
if (-not (Get-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4648-udp' -ErrorAction SilentlyContinue)) {
  New-NetFirewallRule -DisplayName 'HashiCorpGuard-nomad-4648-udp' -Direction Inbound -Action Allow -Protocol UDP -LocalPort 4648 -RemoteAddress '10.0.0.0/24' | Out-Null
}
Write-Host 'HashiCorp Guard rules applied. Verify with Get-NetFirewallRule -DisplayName HashiCorpGuard-*'
