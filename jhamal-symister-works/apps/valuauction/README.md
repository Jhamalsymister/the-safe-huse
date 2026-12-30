# ValuAuction

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

ValuAuction is a local fair-value auction helper. Comparable sales stay in the browser. ValueML is a small math parser with no `eval`, no network calls, and no script execution.

## Standalone webapp

Open `auction.html` in a browser. Auctions are saved in `localStorage` on this device only.

## Blazor WebAssembly app

The Blazor source is in `blazor/`. Restore the usual ASP.NET Core and Bootstrap assets with the .NET SDK; vendored Bootstrap files and third-party HVAC handbook PDFs are not published here.

```bash
cd blazor
dotnet run
```

Drawn by Jhamal Symister.
