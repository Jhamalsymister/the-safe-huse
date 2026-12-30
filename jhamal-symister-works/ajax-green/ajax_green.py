#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

"""Ajax Green — data search over public open data for Ajax, Ontario.
Drawn by Jhamal Symister, Ajax. GPL-2.0-or-later.
Legal/safe: public Open-Meteo APIs only (no key, no account), rate-respecting.
Usage:
  python3 ajax_green.py search weather|air|green|materials [keyword]
  python3 ajax_green.py selftest
"""
import json, sys, urllib.request

AJAX = (43.85, -79.02)
GREEN_TOPICS = [
    ("Ontario Building Code energy", "OBC Supplementary Standard SB-12 energy efficiency for houses; summaries only, not legal advice."),
    ("National Building Code tiers", "NBC 2020 tiered energy performance (Tiers 1-5); provinces adopt at their pace."),
    ("Insulation", "Higher R-value walls/attic cut heating load; check OBC SB-12 tables for your climate zone."),
    ("Heat pumps", "Cold-climate air-source heat pumps; verify capacity at Ajax design temperature."),
    ("Solar ready", "Roof orientation, conduit path, panel-ready electrical for future PV."),
    ("Natural materials", "Wood, stone, brick, bamboo, slate from the Unreal graphics pack palette."),
    ("Air sealing", "Blower-door tested envelope; ventilation (HRV) paired with tight construction."),
    ("Windows", "ENERGY STAR Canada zones; low-e argon, check U-factor and SHGC."),
]
MATERIALS = ["WoodPlanks","Stone","Brick","Concrete","Marble","Sand","Gravel","Terracotta","Bamboo","Slate"]

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "ajax-green/1.0 (open data)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)

def weather():
    d = get(f"https://api.open-meteo.com/v1/forecast?latitude={AJAX[0]}&longitude={AJAX[1]}"
            "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
            "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max"
            "&timezone=America%2FToronto&forecast_days=3")
    return d["current"], d["daily"]

def air():
    d = get(f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={AJAX[0]}&longitude={AJAX[1]}"
            "&current=pm2_5,pm10,us_aqi,carbon_monoxide,nitrogen_dioxide,ozone")
    return d["current"]

def search(kind, keyword=""):
    kw = keyword.lower()
    if kind == "weather":
        c, daily = weather()
        print(f"Ajax ON weather {c['time']}: {c['temperature_2m']}C, humidity {c['relative_humidity_2m']}%, wind {c['wind_speed_10m']} km/h")
        for i, day in enumerate(daily["time"]):
            print(f"  {day}: {daily['temperature_2m_min'][i]}..{daily['temperature_2m_max'][i]}C precip {daily['precipitation_probability_max'][i]}%")
    elif kind == "air":
        c = air()
        print(f"Ajax ON air {c['time']}Z: US AQI {c['us_aqi']}, PM2.5 {c['pm2_5']} ug/m3, PM10 {c['pm10']}, NO2 {c['nitrogen_dioxide']}, O3 {c['ozone']}")
    elif kind in ("green", "materials"):
        rows = GREEN_TOPICS if kind == "green" else [(m, "Natural construction material in graphics pack") for m in MATERIALS]
        hits = [r for r in rows if kw in (r[0] + r[1]).lower()] or rows
        for name, desc in hits:
            print(f"- {name}: {desc}")
        print("(Reference summaries only — not legal advice; verify with official code.)")
    else:
        print(__doc__); return 2
    return 0

def selftest():
    ok = 0
    c, _ = weather(); assert "temperature_2m" in c; ok += 1; print("PASS weather live", c["temperature_2m"], "C")
    a = air(); assert "us_aqi" in a; ok += 1; print("PASS air live AQI", a["us_aqi"])
    assert len(GREEN_TOPICS) >= 6; ok += 1; print("PASS green topics", len(GREEN_TOPICS))
    assert len(MATERIALS) == 10; ok += 1; print("PASS materials", len(MATERIALS))
    print(f"selftest {ok}/4 PASS"); return 0

if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "selftest":
        sys.exit(selftest())
    if len(args) >= 2 and args[0] == "search":
        sys.exit(search(args[1], " ".join(args[2:])))
    print(__doc__); sys.exit(2)
