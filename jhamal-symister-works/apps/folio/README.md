<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Folio — Corporate Data Visualization & Publishing Template

**Folio** is a zero-dependency corporate reporting and interactive data visualization template featuring 10 responsive SVG charts, 7 WCAG 2.2 AA colour themes, live GitHub REST API plugins, and a Python ETL report compiler.

## Repository Structure

```
├── index.html                   # Interactive dashboard & Corporate Studio UI
├── plugins/
│   ├── registry.json            # Plugin catalog manifest
│   ├── github-repo-pulse.js     # Live GitHub REST API telemetry plugin
│   └── corporate-loaders.js     # GitHub Raw/Gist, Corporate CSV & Python JSON bridge
└── python/
    ├── README.md                # Python pipeline usage guide
    ├── requirements.txt         # Optional pandas/numpy/requests/pyyaml stack
    ├── folio_exporter.py        # Corporate CSV/JSON -> Folio JSON & Standalone HTML compiler
    ├── github_plugin_sync.py    # CLI GitHub repository telemetry sync
    ├── sample_corporate_etl.py  # Runnable corporate benchmark generator
    └── sample_data/
        └── corporate_metrics.csv
```

## Publishing a Corporate Dashboard

### Option A: Browser Corporate Studio (Zero Build Required)
1. Open the app (`npm run dev` or `npm run build`).
2. Click **Publish Corporate Template →** in the Hero (or **Control panel** in the top band).
3. Under **Corporate**, choose a preset (*Enterprise QBR & Revenue Operations* or *Corporate ESG & Climate Governance*) and customize your Organization Name, Report Title, Fiscal Period, and Classification line.
4. Click **Publish Standalone HTML ↓** to download a single self-contained `.html` file ready for SharePoint, Confluence, S3, or internal portals.

### Option B: GitHub Plugins
Open **Control panel → GitHub Plugins** to:
- Sync any public GitHub repository (`owner/repo`, e.g., `vercel/next.js` or `pandas-dev/pandas`) directly via `api.github.com`.
- Load CSV or JSON datasets from `raw.githubusercontent.com` or GitHub Gists.

### Option C: Python Folder Pipeline (`/python`)
```bash
# Generate Folio JSON from corporate CSV data
python3 python/sample_corporate_etl.py

# Or compile a standalone corporate HTML file directly from Python
python3 python/folio_exporter.py \
  --csv python/sample_data/corporate_metrics.csv \
  --company "Northstar Holdings" \
  --title "FY26 Executive Review" \
  --period "Q4 2026" \
  --html-out corporate-report.html
```
