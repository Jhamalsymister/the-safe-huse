# Earnings Honesty Agent — Elixir + Kotlin
Copyright (C) 2026 Jhamal Symister. GPL-2.0, dual licensed (commercial licence available).

Tracks earnings and bank payments with honesty stamps:
- REAL — verified bank record
- REPORTED — receipt/claim
- UNVERIFIED — no proof yet

Safety/legal: read-only tracking, integer cents (no float errors), SHA-256 entry hash,
never moves money, never stores bank credentials/passwords, no bank login scraping.
Use official bank exports/APIs with your consent only.

Run: `elixir elixir/earnings_agent.ex`
Kotlin agent: `kotlin/EarningsAgent.kt` (compile with kotlinc where available).
