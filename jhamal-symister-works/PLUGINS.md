# Plugins by Jhamal Symister

Copyright (C) 2026 Jhamal Symister. GNU General Public License v2.0 (see LICENSE.txt).

These are first-party Folio plugins published with the Folio dashboard in
`apps/folio/plugins/`. They read public GitHub data or local CSV/JSON. They do
not ship API tokens.

| Plugin | File | What it does |
| --- | --- | --- |
| GitHub Repository Telemetry | `apps/folio/plugins/github-repo-pulse.js` | Loads public repo KPIs, languages, releases, and contributors from `api.github.com`. |
| GitHub Raw & Gist Dataset Loader | `apps/folio/plugins/github-gist-loader.js` | Loads CSV or JSON from `raw.githubusercontent.com`, gist raw URLs, or `api.github.com/gists`. |
| Corporate CSV & Spreadsheet Mapper | `apps/folio/plugins/corporate-csv-mapper.js` | Parses a local CSV of markets/KPIs in the browser. |
| Python Folder ETL Bridge | `apps/folio/plugins/python-pipeline-bridge.js` | Validates JSON exported by `apps/folio/python/folio_exporter.py`. |

Shared loader code lives in `apps/folio/plugins/corporate-loaders.js`.
The plugin catalogue is `apps/folio/plugins/registry.json`.

CLI companion: `apps/folio/python/github_plugin_sync.py`.

## Other first-party plugins

| Plugin | Path | What it does |
| --- | --- | --- |
| Dividend Deep Scan | `dividend-deep-scan-plugin/` | Read-only scan of local dividend and bank-payment CSV/JSON exports. Stamps REAL / REPORTED / UNVERIFIED, flags duplicates and missing proof. Never moves money or stores bank credentials. |
| Plaid Platypus sandbox helper | `plaid-platypus/` | Sandbox-only First Platypus Bank transactions helper. Reads `PLAID_CLIENT_ID` and `PLAID_SECRET` from the environment. Never stores keys or real bank credentials. |

No third-party Cursor, Vercel, or marketplace plugins are published here.
