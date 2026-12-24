# Protect Flashwise (and optionally your other Jhamal Symister apps) with
# Windows Defender Firewall — legally and safely, on your own PC only.
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
# Drawn by Jhamal Symister · jhamalsymister@gmail.com · 365-885-9347 · Ajax
#
# HOW TO RUN: right-click this file -> Run with PowerShell, approve the
# administrator prompt. It only ADDS rules for the apps you list below;
# it never disables the firewall or opens ports to the internet.
# To undo: run the Remove lines at the bottom, or delete the rules named
# "Jhamal Symister app - block inbound" in Windows Firewall settings.

#Requires -RunAsAdministrator

# Apps to protect: full paths to .exe files on THIS computer.
# Flashwise listens only on 127.0.0.1 (this PC), so blocking inbound
# network traffic keeps it unreachable from other devices while it
# keeps working normally in your browser.
$Apps = @(
    "$env:USERPROFILE\Downloads\Flashwise.exe"
    # Add your other apps here, one path per line, e.g.:
    # "$env:USERPROFILE\Downloads\MyOtherApp.exe"
)

foreach ($app in $Apps) {
    if (-not (Test-Path $app)) {
        Write-Host "Skipped (not found): $app" -ForegroundColor Yellow
        continue
    }
    $name = "Jhamal Symister app - block inbound - $(Split-Path $app -Leaf)"
    if (-not (Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
        New-NetFirewallRule -DisplayName $name `
            -Direction Inbound -Action Block -Program $app `
            -Profile Any -Enabled True `
            -Description "Local-only app by Jhamal Symister. Blocks inbound network access; the app still works on this PC via 127.0.0.1." | Out-Null
        Write-Host "Protected: $app" -ForegroundColor Green
    } else {
        Write-Host "Already protected: $app" -ForegroundColor Cyan
    }
}

Write-Host ""
Write-Host "Done. Windows Firewall stays ON, no ports were opened,"
Write-Host "and Flashwise remains reachable only from this computer."
Write-Host ""
Write-Host "To undo later (admin PowerShell):"
Write-Host '  Get-NetFirewallRule -DisplayName "Jhamal Symister app - block inbound*" | Remove-NetFirewallRule'
Pause
