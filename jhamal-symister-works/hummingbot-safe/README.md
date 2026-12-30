# Hummingbot — legal & safe setup

Copyright (C) 2026 Jhamal Symister. These first-party setup notes and the
install check are licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister. Hummingbot is open-source (Apache 2.0,
Hummingbot Foundation) and is not relicensed here. Installed from official PyPI into an isolated venv:
`~/workspace/hummingbot-venv` (version 20261118).

## Safety rules (non-negotiable)
- **Paper trading only** until you explicitly decide otherwise. No exchange
  API keys entered, no real funds at risk, demo balances only.
- Never paste API keys/secrets into chat. If you ever connect an exchange,
  use trade-only keys with **withdrawals disabled**, IP-restricted, entered
  only in Hummingbot's own encrypted config on your machine.
- Check the exchange is legal for Ontario/Canada residents before any live
  use; keep records for taxes (crypto trades are taxable events in Canada).
- Bots can lose money fast. Paper-trade a strategy for weeks, cap order
  size, set kill switches, and never trade money you cannot lose.

## Run (paper)
```sh
~/workspace/hummingbot-venv/bin/python -m hummingbot --help   # if supported
~/workspace/hummingbot-venv/bin/hummingbot_quickstart.py --help
```
Inside Hummingbot: `connect binance_paper_trade` (or another paper
connector), `create` a strategy config, `start`, `status`, `stop`.
Exact connector names vary by version — use `connect` autocomplete.

## Verify install
```sh
~/workspace/hummingbot-venv/bin/python -m pip show hummingbot
```
