# Flashwise

Copyright (C) 2026 Jhamal Symister. GNU General Public License v2.0 (see LICENSE.txt).

Playful flashcard webapp for students cramming for exams: decks per course, five-minute spaced-repetition sessions, quiz mode, progress and streaks. Free, no account, data saved only on your device.

Open `index.html` in a browser, or serve this folder with any static host.

A Windows desktop launcher is in `main.go`. Build notes are in `EXE.md`. The launcher serves Flashwise on `127.0.0.1` only and sets local security headers (no framing, no MIME sniffing, same-origin policy).

On Windows, `Protect-Flashwise-Firewall.ps1` can add an inbound block rule for `Flashwise.exe` on your own PC. It does not disable the firewall or open ports.

Drawn by Jhamal Symister · jhamalsymister@gmail.com · 365-885-9347 · Ajax

© 2026 Jhamal Eric Micheal Symister. Licensed under GNU GPL v2.0 (see LICENSE.txt).
