# Flashwise.exe — Windows desktop build

Copyright (C) 2026 Jhamal Symister. GNU General Public License v2.0 (see LICENSE.txt).

Build: `GOOS=windows GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o Flashwise.exe .` with `index.html` beside `main.go`.

The .exe serves Flashwise on 127.0.0.1 only and opens it in the default browser. No data leaves the machine. Responses include local security headers.

Optional Windows Firewall protection for a local `Flashwise.exe` is in `Protect-Flashwise-Firewall.ps1`.

Flashwise.exe SHA-256 (Dec. 24, 2026 build): 2778f4164dfcb8df33c7be012e98aef8f9e31dd5a6df7cbc61b9bd43a24bd9e5

Unsigned binary: Windows SmartScreen may warn on first run (More info → Run anyway).

Drawn by Jhamal Symister · jhamalsymister@gmail.com · 365-885-9347 · Ajax
