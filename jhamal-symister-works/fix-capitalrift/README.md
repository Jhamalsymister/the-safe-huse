# Fix CapitalRift — side-by-side configuration repair

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister, Ajax. GPL-2.0-or-later.

Fixes the Windows error *"The application has failed to start because its
side-by-side configuration is incorrect"* for `CapitalRift.exe` by installing
the official Microsoft Visual C++ Redistributables, repairing system files,
and reporting the exact SxS error.

## Files

| File | What it is |
|---|---|
| `Fix-CapitalRift.ps1` | PowerShell repair script (run as Administrator) |
| `fix_security.ex` | Elixir security companion — pure stdlib, no dependencies |

## Run the fix (Windows)

```powershell
Set-ExecutionPolicy -Scope Process Bypass; .\Fix-CapitalRift.ps1
```

It downloads the VC++ 2015–2022 x64 + x86 redistributables **only** from
Microsoft's official `aka.ms` links, verifies the Microsoft Authenticode
signature before installing (skips anything unsigned), installs silently,
runs `sfc /scannow`, then prints the latest side-by-side errors from Event
Viewer. Restart Windows, then try CapitalRift again.

Diagnose the exact missing assembly with sxstrace:

```powershell
.\Fix-CapitalRift.ps1 -Trace "C:\Path\To\CapitalRift.exe"
```

## Elixir security companion (new)

`fix_security.ex` is a local, read-only checker. It never downloads and never
executes the files it inspects. If Elixir is installed and the file sits
beside the PowerShell script, the fix uses it automatically:

1. **Script scan** — `Fix-CapitalRift.ps1` is scanned for dangerous
   PowerShell patterns before anything runs; a finding stops the fix.
2. **Domain allowlist** — every download URL must be https on an official
   Microsoft domain (`aka.ms`, `microsoft.com`, `download.microsoft.com`,
   `learn.microsoft.com`, `go.microsoft.com`, `www.microsoft.com`).
   Lookalikes (`aka.ms.evil.com`), plain http, and userinfo spoofs are blocked.
3. **SHA-256 + PE check** — each downloaded `.exe` is hashed and checked for
   MZ/PE headers and an Authenticode certificate table (signature marker)
   before installing.

Manual use:

```bash
elixir fix_security.ex selftest                 # built-in tests
elixir fix_security.ex hash <file>              # SHA-256
elixir fix_security.ex url <https://...>        # Microsoft-domain allowlist
elixir fix_security.ex pe <file.exe>            # PE + signature-marker check
elixir fix_security.ex scan <script.ps1>        # dangerous-pattern scan
```

Exit code `0` = pass/allowed, `1` = fail/blocked, `2` = usage error.

**Honest limit:** the PE check confirms a signature is *present*; it does not
validate the certificate chain or prove the signer is Microsoft.
`Get-AuthenticodeSignature` in the PowerShell script remains the authority
before anything installs. Without Elixir installed, the fix still runs with
that signature check — the Elixir checks are an extra layer, not a requirement.

## Safety rules

- Official Microsoft redistributables only — never DLLs from random sites.
- Older 2008–2013 redistributables: get them from Microsoft's official
  "Latest supported Visual C++ Redistributable downloads" page
  (learn.microsoft.com) if Event Viewer/sxstrace names an older assembly.
- If it still fails after restart, reinstall CapitalRift — its own manifest
  may be corrupted.
