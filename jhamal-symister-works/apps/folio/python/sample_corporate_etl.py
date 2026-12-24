#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Runnable Corporate ETL Example for Folio.

Reads python/sample_data/corporate_metrics.csv and generates a ready-to-import
Folio JSON dataset in python/output/corporate_folio_data.json.
"""

from pathlib import Path
from folio_exporter import build_corporate_payload, load_markets_from_csv
import json


def run() -> None:
    base_dir = Path(__file__).resolve().parent
    csv_path = base_dir / "sample_data" / "corporate_metrics.csv"
    out_path = base_dir / "output" / "corporate_folio_data.json"

    markets = load_markets_from_csv(csv_path)
    payload = build_corporate_payload(
        markets=markets,
        branding={
            "company": "Meridian Global",
            "title": "FY26 Enterprise Benchmark",
            "year": "Q4 2026",
            "classification": "Corporate Template · Generated via Python ETL",
            "theme": "newsprint",
        },
        source_label="Meridian Python ETL (sample_corporate_etl.py)",
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Generated {out_path} with {len(markets)} markets.")


if __name__ == "__main__":
    run()
