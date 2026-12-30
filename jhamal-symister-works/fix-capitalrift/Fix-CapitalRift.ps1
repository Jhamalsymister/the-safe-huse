# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# Fix-CapitalRift.ps1 - side-by-side configuration repair
# Drawn by Jhamal Symister, Ajax
# Downloads ONLY official Microsoft Visual C++ Redistributables, installs silently,
# repairs system files, and reports the exact SxS error from Event Viewer.
# Run in PowerShell as Administrator:
#   Set-ExecutionPolicy -Scope Process Bypass; .\Fix-CapitalRift.ps1
#
# Optional Elixir security companion (fix_security.ex, same folder):
# if Elixir is installed, each download URL is checked against the official
# Microsoft domain allowlist, and each downloaded .exe gets a SHA-256 hash
# plus a PE/Authenticode-marker check before installing. Without Elixir the
# script still runs — Get-AuthenticodeSignature below remains the authority.
# Manual checks:  elixir fix_security.ex selftest
#                 elixir fix_security.ex scan .\Fix-CapitalRift.ps1

param([string]$Trace)

$ErrorActionPreference = 'Continue'
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Write-Host "Run PowerShell as Administrator first." -ForegroundColor Red; exit 1 }

# --- Optional Elixir security companion ---
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$fixSecurity = Join-Path $scriptDir 'fix_security.ex'
$hasElixir = [bool](Get-Command elixir -ErrorAction SilentlyContinue) -and (Test-Path $fixSecurity)
if ($hasElixir) {
  Write-Host "Elixir security companion found - scanning this script first..." -ForegroundColor Cyan
  & elixir $fixSecurity scan $MyInvocation.MyCommand.Path
  if ($LASTEXITCODE -ne 0) { Write-Host "Security scan flagged this script. Stopping." -ForegroundColor Red; exit 1 }
} else {
  Write-Host "Elixir not found - skipping optional fix_security.ex checks (signature check still runs)." -ForegroundColor Yellow
}

$dir = Join-Path $env:TEMP 'vc-redist'
New-Item -ItemType Directory -Force $dir | Out-Null

# Official Microsoft links only (aka.ms / download.microsoft.com)
$packages = @(
  @{ Name='VC++ 2015-2022 x64'; Url='https://aka.ms/vs/17/release/vc_redist.x64.exe'; Args='/install /quiet /norestart' },
  @{ Name='VC++ 2015-2022 x86'; Url='https://aka.ms/vs/17/release/vc_redist.x86.exe'; Args='/install /quiet /norestart' }
  # Older 2008-2013 redistributables: get them only from Microsoft's official
  # "Latest supported Visual C++ Redistributable downloads" page (learn.microsoft.com)
  # and add their aka.ms/download.microsoft.com links here the same way.
)

foreach ($p in $packages) {
  $file = Join-Path $dir (($p.Name -replace '[^A-Za-z0-9]','_') + '.exe')
  Write-Host "Downloading $($p.Name) from Microsoft..." -ForegroundColor Cyan
  try {
    if ($hasElixir) {
      & elixir $fixSecurity url $p.Url
      if ($LASTEXITCODE -ne 0) { Write-Host "  BLOCKED by domain allowlist: $($p.Url)" -ForegroundColor Red; continue }
    }
    Invoke-WebRequest -Uri $p.Url -OutFile $file -UseBasicParsing
    if ($hasElixir) {
      & elixir $fixSecurity hash $file
      & elixir $fixSecurity pe $file
      if ($LASTEXITCODE -ne 0) { Write-Host "  SKIPPED: PE/signature-marker check failed." -ForegroundColor Yellow; continue }
    }
    $sig = Get-AuthenticodeSignature $file
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Microsoft') {
      Write-Host "  SKIPPED: signature not valid Microsoft ($($sig.Status))" -ForegroundColor Yellow; continue
    }
    Write-Host "  Signature OK. Installing..."
    $proc = Start-Process $file -ArgumentList $p.Args -Wait -PassThru
    Write-Host "  Exit code $($proc.ExitCode) (0=installed, 1638=newer present, 3010=restart needed)"
  } catch { Write-Host "  Failed: $($_.Exception.Message)" -ForegroundColor Yellow }
}

Write-Host "`nRepairing system files (sfc /scannow)..." -ForegroundColor Cyan
sfc /scannow

Write-Host "`nLatest side-by-side errors from Event Viewer:" -ForegroundColor Cyan
Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='SideBySide'} -MaxEvents 5 -ErrorAction SilentlyContinue |
  ForEach-Object { Write-Host "[$($_.TimeCreated)] $($_.Message)`n" }

Write-Host "Done. Restart Windows, then try CapitalRift.exe again." -ForegroundColor Green
Write-Host "If it still fails, reinstall CapitalRift - its own manifest may be corrupted."

# --- sxstrace diagnosis ---
# Usage: .\Fix-CapitalRift.ps1 -Trace "C:\Path\To\CapitalRift.exe"
if ($Trace) {
  $etl = Join-Path $env:TEMP 'sxstrace.etl'
  $txt = Join-Path $env:TEMP 'sxstrace.txt'
  Write-Host "Starting sxstrace... launch CapitalRift, let it fail, then press Enter here." -ForegroundColor Cyan
  $job = Start-Job { sxstrace Trace -logfile:$using:etl }
  Start-Process $Trace -ErrorAction SilentlyContinue
  Read-Host "Press Enter after the side-by-side error appears"
  Stop-Job $job; Remove-Job $job -Force
  sxstrace Parse -logfile:$etl -outfile:$txt
  Write-Host "`n--- sxstrace result (missing assembly lines) ---" -ForegroundColor Cyan
  Select-String -Path $txt -Pattern 'ERROR|Cannot find|dependent assembly|manifest' |
    ForEach-Object { $_.Line }
  Write-Host "`nFull trace: $txt"
  Write-Host "The named assembly version tells you which VC++ redistributable to install (official Microsoft only)."
}
