<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Folio Python Pipeline (`/python`)

Generate validated `DATA` payloads and self-contained corporate HTML dashboards directly from Python (`pandas`, CSV files, or GitHub REST APIs).

## Quick Start

```bash
# Optional: install pandas/requests for Excel/Parquet and authenticated API calls
pip install -r python/requirements.txt

# 1. Run the sample corporate ETL pipeline (works with Python 3.11+ stdlib too)
python3 python/sample_corporate_etl.py

# 2. Build a standalone corporate HTML report from any CSV or JSON dataset
python3 python/folio_exporter.py \
  --csv python/sample_data/corporate_metrics.csv \
  --company "Northstar Holdings" \
  --title "Q4 Operations & Risk Review" \
  --period "FY 2026" \
  --html-out dist-corporate-report.html

# 3. Sync live GitHub repository telemetry into Folio JSON format
python3 python/github_plugin_sync.py --repo vercel/next.js --out python/output/github_pulse.json
```

## Importing Python Output into Folio

1. Run `folio_exporter.py` or `github_plugin_sync.py` to produce a `.json` file.
2. Open Folio in the browser, click **Control panel → Python Folder**, and upload or paste the generated JSON file.
3. Click **Publish Standalone HTML** to download a single self-contained `.html` file ready for SharePoint, Confluence, S3, or internal corporate portals.
