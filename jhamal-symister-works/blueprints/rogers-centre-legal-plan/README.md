<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Rogers Centre — Legal Plan Blueprint

**RC-LP-001** · Drawn by Jhamal Symister, Toronto · 2026-12-24 · Rev A

Unofficial design study of Rogers Centre (formerly SkyDome), 1 Blue Jays Way, Toronto: site and field plans, roof and section schematics, a renovation overlay, advancement zones, and a legal compliance roadmap.

> Design study only. Not for construction or permit. Not a survey. Not affiliated with Rogers Communications, the Toronto Blue Jays, MLB, Populous, or PCL. Check current laws before any real work.

## Files

| File | What it is |
|---|---|
| `rogers-centre-legal-plan.dxf` | Dimensioned schematic plan (DXF R2010, millimetres). Field, 700 ft building circle, renovation and advancement markers, title block. |
| `rogers-centre-legal-plan-blueprint.pdf` | Six A3 landscape blueprint sheets. |
| `sheet-01-site` … `sheet-06-advancement` | PNG and SVG of each sheet. |
| `index.html` | Browser viewer for the six sheets. |
| `LEGAL-PLAN.md` | Property, applicable law, permit path, life safety, accessibility, roof, archaeology, IP. |
| `RENOVATION-AND-ADVANCEMENTS.md` | 1989–2026 public renovation record and independent study proposals R1–G1. |
| `SOURCES.md` | Public sources and conflict notes. |
| `generate_blueprint.py` | Regenerates the drawings. |

## Sheets

1. **A-001 Site plan** — Railway Lands context, CN Tower, hotel, Gardiner, Union rail corridor.  
2. **A-101 Field and bowl** — published 2023+ dimensions, 700 ft diameter, baseball lock-in.  
3. **A-201 Roof** — four-panel closed and open schematics.  
4. **A-301 Section** — home plate to centre field; 282 ft roof high point.  
5. **A-401 Renovation overlay** — phases 1–5 and the 2026 Hall of Excellence.  
6. **A-501 Advancement zones** — roof health, accessibility, egress, transit, climate, grass study.

## Opening the DXF

AutoCAD, Fusion 360, LibreCAD, or QCAD. Units are millimetres. Home plate is the origin: +X toward first base, +Y toward centre field.

## Regenerate

```bash
pip install ezdxf matplotlib
python3 generate_blueprint.py
```

## Legal and safety

Read `LEGAL-PLAN.md` before treating any line on these sheets as a real dimension. Public figures were used for planning scale only. A permit set needs an Ontario architect, a professional engineer, owner authorization, and Toronto Building review.

Rogers Centre, SkyDome, Toronto Blue Jays, and related marks belong to their owners.
