# Copyright (C) 2026 Jhamal Symister. GPL-2.0 dual licensed.
# Run in PowerShell as Administrator. Safe: checks first, no distro unregister/delete.
Write-Host "WSL status:"; wsl --status
Write-Host "Distros:"; wsl --list --verbose
wsl --update
wsl --shutdown
Write-Host "Restarting WSL..."
wsl -e sh -c 'echo WSL_OK; uname -a; df -h / | tail -1'
Write-Host "If still broken: enable VirtualMachinePlatform + Microsoft-Windows-Subsystem-Linux in Windows Features, reboot."
