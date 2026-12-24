<!-- Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0. -->

# Quadcopter Maglev Lift — Blueprint Package

**Muse Robot Factory design study** · Drawn by Jhamal Symister, Welding Technician (Welding Technology diploma) · 2026-12-20 · Rev A

> Design study only — check local laws and safety standards before building or flying anything.

## Files

| File | What it is |
|---|---|
| `quadcopter-maglev-lift.dxf` | Dimensioned 2D technical drawing (DXF R2010, units mm). Top view + side view + Detail A maglev track cross-section, layers OUTLINE / CENTER / DIMENSION / HIDDEN / TEXT / WELD / BORDER, weld symbols W1–W8, title block and notes. |
| `quadcopter-maglev-lift-blueprint.pdf` | Print-ready blueprint-style sheet (A3 landscape, dark blue / white linework) rendering the same views, parts list & mass budget, weld schedule, notes, and title block. |
| `README.md` | This file. |

## Opening the DXF in Autodesk tools

**AutoCAD / AutoCAD LT**
1. File → Open → select `quadcopter-maglev-lift.dxf` (or type `OPEN`).
2. Units are already set to millimetres; if prompted, keep "mm".
3. Use the Layer Properties panel to toggle OUTLINE / CENTER / DIMENSION / HIDDEN / TEXT / WELD.
4. To edit dimensions, click any dimension — they are live dimension objects, not text.

**Fusion 360**
1. File → Open → select the DXF, or Insert → Insert DXF into a sketch.
2. Choose the XY plane and confirm units = mm.
3. The views arrive as sketch geometry grouped by layer name in the browser; you can extrude the frame plate (160×160×3) and arms (20×20×2 tube) to start a 3D model.

**Free alternatives:** LibreCAD, QCAD, or the Autodesk online viewer all open DXF directly.

## Design summary (from the Muse Robot Factory)

- X4 quadcopter, 450 mm motor diagonal, 320 mm frame width, 140 mm height on skids.
- Welded 6061-T6 frame: 20×20×2 mm square tube arms, 160×160×3 mm center plate. Welds W1–W8: GTAW (TIG), ER4043 filler, 3 mm fillet leg; visual inspection per CSA W59 workmanship criteria (reference only).
- Lift: 4× brushless motors, 10-inch (254 mm) props, 60 N total thrust for free flight. Maglev module: 200×120 mm Halbach-array sled levitating at a 10 mm nominal gap over a 300 mm ferromagnetic guideway. **Maglev lift works only over the guide track; free flight uses rotor thrust. No antigravity claim is made or implied.**
- Mass budget: frame 0.9 + motors/props 0.6 + battery 0.8 + maglev sled 0.7 + payload 1.0 = 4.0 kg → weight 39.2 N; rotor lift margin 20.8 N; maglev lift required over track = 39.2 N.
- Battery: 4S LiPo 5000 mAh in the center bay; payload bay under the center plate.
- Tolerances ±1 mm unless noted; deburr all edges.

## Legal & safety (reference only, not legal advice)

- Canada: drones 250 g and up require registration and a pilot certificate; maximum altitude 122 m (400 ft); keep the drone in visual line of sight; stay clear of airports, emergency sites, and crowds. This design at 4.0 kg falls in the regulated class — verify current Transport Canada rules before any build or flight.
- Robot safety references: ISO 10218 (industrial robots), ISO/TS 15066 (collaborative robots), ANSI/RIA R15.06. Include an emergency stop and auto-land fail-safe on signal loss; test in a controlled area first.
- Welding: GTAW work should be performed and inspected by qualified personnel; CSA W59 is cited as a workmanship reference only. No Red Seal or certificate-of-qualification claim is made for the author of this drawing.

Design study only — check local laws and safety standards before building or flying anything.
