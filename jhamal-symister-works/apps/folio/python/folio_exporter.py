#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
"""Folio Corporate Data Exporter & Standalone HTML Report Compiler.

Transforms corporate CSV files or Python dictionaries into the structured JSON
schema expected by the Folio dashboard template, computes OLS regression
metrics, and optionally compiles a self-contained corporate HTML report.
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import re
from statistics import median
from typing import Any


DEFAULT_BRANDING: dict[str, str] = {
    "company": "Northstar Corp",
    "title": "Enterprise Analytics",
    "year": "FY 2026",
    "classification": "Corporate Internal · Quarterly Executive Review",
    "theme": "lavender-press",
}


def compute_ols(points: list[dict[str, float]]) -> dict[str, float]:
    """Compute ordinary least-squares slope, intercept, and R^2."""
    n = len(points)
    if n < 2:
        return {"slope": 0.0, "intercept": 0.0, "r2": 0.0}
    sx = sum(p["score"] for p in points)
    sy = sum(p["bps"] for p in points)
    sxx = sum(p["score"] ** 2 for p in points)
    sxy = sum(p["score"] * p["bps"] for p in points)
    mx = sx / n
    my = sy / n
    den = sxx - n * mx * mx
    if abs(den) < 1e-9:
        return {"slope": 0.0, "intercept": my, "r2": 0.0}
    slope = (sxy - n * mx * my) / den
    intercept = my - slope * mx
    ss_res = sum((p["bps"] - (slope * p["score"] + intercept)) ** 2 for p in points)
    ss_tot = sum((p["bps"] - my) ** 2 for p in points)
    r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 0 else 1.0
    return {
        "slope": round(slope, 3),
        "intercept": round(intercept, 3),
        "r2": round(r2, 3),
    }


def load_markets_from_csv(csv_path: Path) -> list[dict[str, Any]]:
    """Parse corporate regional metrics CSV into Folio markets schema."""
    markets: list[dict[str, Any]] = []
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for row in reader:
            trend = [
                float(row[col])
                for col in ("y2021", "y2022", "y2023", "y2024", "y2025", "y2026")
                if col in row and row[col] != ""
            ]
            if not trend:
                val = float(row.get("adoption_pct", 10.0))
                trend = [round(val * f, 1) for f in (0.3, 0.45, 0.6, 0.75, 0.88, 1.0)]
            markets.append(
                {
                    "market": row["market"].strip(),
                    "region": row["region"].strip(),
                    "n": int(float(row.get("records", 10))),
                    "policy": int(float(row.get("policy_pct", 70))),
                    "share": round(float(row.get("adoption_pct", trend[-1])), 1),
                    "bps": int(float(row.get("efficiency_bps", 10))),
                    "delta": round(float(row.get("yoy_delta", 2.5)), 1),
                    "trend": trend,
                }
            )
    return markets


def aggregate_regions(markets: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Aggregate market records into heroMatrix/sampleRegion distributions."""
    by_region: dict[str, list[dict[str, Any]]] = {}
    for item in markets:
        by_region.setdefault(item["region"], []).append(item)

    total_n = max(1, sum(m["n"] for m in markets))
    summary = []
    for region, items in by_region.items():
        n_sum = sum(m["n"] for m in items)
        med_share = median(m["share"] for m in items)
        summary.append(
            {
                "region": region,
                "n": n_sum,
                "share": round((n_sum / total_n) * 100, 1),
                "medianBook": round(med_share * 1.9, 1),
            }
        )
    summary.sort(key=lambda r: r["n"], reverse=True)
    return summary


def build_corporate_payload(
    markets: list[dict[str, Any]],
    branding: dict[str, str] | None = None,
    source_label: str = "Python ETL pipeline (folio_exporter.py)",
) -> dict[str, Any]:
    """Assemble a complete Folio-compatible JSON payload from corporate markets."""
    meta = {**DEFAULT_BRANDING, **(branding or {})}
    regions = aggregate_regions(markets)
    total_records = sum(m["n"] for m in markets)
    avg_adoption = round(
        sum(m["share"] * m["n"] for m in markets) / max(1, total_records), 1
    )
    avg_policy = round(
        sum(m["policy"] * m["n"] for m in markets) / max(1, total_records)
    )

    scatter_deals = []
    sectors = ["Retail", "Logistics", "Energy", "SaaS", "Media"]
    for idx, m in enumerate(markets, start=1):
        scatter_deals.append(
            {
                "id": idx,
                "sector": sectors[(idx - 1) % len(sectors)],
                "score": min(96, max(12, m["policy"])),
                "bps": max(95, 225 - int(m["policy"] * 1.15)),
            }
        )
    ols = compute_ols(scatter_deals)

    years_agg = [2021, 2022, 2023, 2024, 2025, 2026]
    reg_line = []
    for y_idx, yr in enumerate(years_agg):
        weighted = sum(
            m["trend"][min(y_idx, len(m["trend"]) - 1)] * m["n"] for m in markets
        ) / max(1, total_records)
        reg_line.append({"year": yr, "value": round(weighted)})

    return {
        "schemaVersion": "1.0",
        "source": source_label,
        "corporateMeta": {
            "company": meta["company"],
            "title": meta["title"],
            "year": meta["year"],
            "classification": meta["classification"],
            "theme": meta["theme"],
            "olsSummary": ols,
            "kpis": [
                {
                    "value": total_records,
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "",
                    "caption": "operating records aggregated via Python ETL",
                },
                {
                    "value": len(markets),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "",
                    "caption": f"corporate markets tracked across {len(regions)} regions",
                },
                {
                    "value": round(avg_policy, 0),
                    "decimals": 0,
                    "prefix": "",
                    "suffix": "%",
                    "caption": "weighted policy & governance compliance index",
                },
                {
                    "value": avg_adoption,
                    "decimals": 1,
                    "prefix": "",
                    "suffix": "%",
                    "caption": "weighted corporate platform adoption rate",
                    "delta": f"↑ {round(sum(m['delta'] for m in markets) / max(1, len(markets)), 1)} pp YoY",
                },
            ],
        },
        "dataPatch": {
            "heroMatrix": {
                "total": total_records,
                "region": [{"name": r["region"], "count": r["n"]} for r in regions],
            },
            "sampleRegion": regions,
            "regulationLine": reg_line,
            "markets": markets,
            "pricing": {
                "deals": scatter_deals,
            },
        },
    }


def publish_standalone_html(
    template_path: Path, payload: dict[str, Any], out_path: Path
) -> None:
    """Inject corporate payload into Folio index.html to publish a standalone report."""
    html = template_path.read_text(encoding="utf-8")
    meta = payload.get("corporateMeta", {})
    safe_json = json.dumps(payload, indent=2).replace("</", "<\\/")
    injection = (
        '<script id="folio-corporate-bootstrap">\n'
        f"window.__FOLIO_PRELOADED_CONFIG__ = {safe_json};\n"
        "</script>\n"
    )
    if 'id="folio-corporate-bootstrap"' in html:
        html = re.sub(
            r'<script id="folio-corporate-bootstrap">[\s\S]*?</script>\n?',
            lambda _: injection,
            html,
            count=1,
        )
    else:
        html = html.replace("</head>", f"{injection}</head>", 1)

    company = meta.get("company")
    title = meta.get("title")
    if company and title:
        safe_title = f"{company} – {title}"
        html = re.sub(
            r"<title>.*?</title>",
            lambda _: f"<title>{safe_title}</title>",
            html,
            count=1,
            flags=re.DOTALL,
        )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build Folio JSON payloads and standalone corporate HTML reports."
    )
    parser.add_argument(
        "--csv",
        type=Path,
        default=Path(__file__).parent / "sample_data" / "corporate_metrics.csv",
        help="Input corporate markets CSV path.",
    )
    parser.add_argument("--company", default=DEFAULT_BRANDING["company"])
    parser.add_argument("--title", default=DEFAULT_BRANDING["title"])
    parser.add_argument("--period", default=DEFAULT_BRANDING["year"])
    parser.add_argument("--classification", default=DEFAULT_BRANDING["classification"])
    parser.add_argument("--theme", default=DEFAULT_BRANDING["theme"])
    parser.add_argument(
        "--json-out",
        type=Path,
        default=Path(__file__).parent / "output" / "corporate_folio_data.json",
        help="Destination JSON path.",
    )
    parser.add_argument(
        "--html-out",
        type=Path,
        default=None,
        help="Optional output path for compiled standalone corporate HTML.",
    )
    parser.add_argument(
        "--template",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "index.html",
        help="Path to Folio index.html template.",
    )
    args = parser.parse_args()

    markets = load_markets_from_csv(args.csv)
    payload = build_corporate_payload(
        markets,
        branding={
            "company": args.company,
            "title": args.title,
            "year": args.period,
            "classification": args.classification,
            "theme": args.theme,
        },
        source_label=f"Python ETL ({args.csv.name})",
    )

    args.json_out.parent.mkdir(parents=True, exist_ok=True)
    args.json_out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote Folio JSON payload: {args.json_out} ({len(markets)} markets)")

    if args.html_out:
        publish_standalone_html(args.template, payload, args.html_out)
        print(f"Published standalone corporate HTML: {args.html_out}")


if __name__ == "__main__":
    main()
