#!/usr/bin/env python3
# Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.
"""Generate the Rogers Centre legal-plan blueprint package.

Original schematic drawings from publicly reported dimensions. Not a survey,
not a permit set, and not affiliated with the stadium owner or operator.
"""

from __future__ import annotations

import math
from pathlib import Path

import ezdxf
import matplotlib.pyplot as plt
from ezdxf import units
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.patches import Arc, Circle, FancyBboxPatch, Polygon, Rectangle, Wedge

OUT = Path(__file__).resolve().parent
FT = 0.3048  # metres per foot

# Publicly reported planning figures (see SOURCES.md). Schematic only.
DIAMETER_FT = 700.0
RADIUS_FT = DIAMETER_FT / 2.0
BACKSTOP_FT = 60.0
LF_FT = 328.0
LCF_FT = 368.0
CF_FT = 400.0
RCF_FT = 359.0
RF_FT = 328.0
ROOF_HEIGHT_FT = 282.0
BASE_FT = 90.0
MOUND_FT = 60.5

NAVY = "#0a2a6b"
WHITE = "#f4f7ff"
CYAN = "#9ad7ff"
GOLD = "#f0d48a"
GREEN = "#8fd4a8"
ORANGE = "#f0b27a"
PINK = "#f5a3c7"
GRID = "#1c4a9a"


def polar(dist_ft: float, deg_from_cf: float) -> tuple[float, float]:
    """Home plate at origin; +Y toward centre field; +X toward first base."""
    rad = math.radians(deg_from_cf)
    return dist_ft * math.sin(rad), dist_ft * math.cos(rad)


def outfield_wall() -> list[tuple[float, float]]:
    samples = [
        (-45.0, LF_FT),
        (-28.0, LCF_FT),
        (0.0, CF_FT),
        (28.0, RCF_FT),
        (45.0, RF_FT),
    ]
    pts: list[tuple[float, float]] = []
    for i in range(len(samples) - 1):
        a0, d0 = samples[i]
        a1, d1 = samples[i + 1]
        steps = 18
        for s in range(steps):
            t = s / steps
            ang = a0 + (a1 - a0) * t
            dist = d0 + (d1 - d0) * t
            pts.append(polar(dist, ang))
    pts.append(polar(RF_FT, 45.0))
    return pts


def diamond() -> dict[str, tuple[float, float]]:
    half = BASE_FT / math.sqrt(2.0)
    return {
        "hp": (0.0, 0.0),
        "1b": (half, half),
        "2b": (0.0, BASE_FT * math.sqrt(2.0)),
        "3b": (-half, half),
        "mound": (0.0, MOUND_FT),
    }


def stadium_centre() -> tuple[float, float]:
    # Schematic fit: 700 ft circle covering backstop to centre-field seating.
    return (0.0, 175.0)


def setup_sheet(title: str, sheet: str) -> tuple[plt.Figure, plt.Axes]:
    fig = plt.figure(figsize=(16.54, 11.69), dpi=120)  # A3 landscape
    fig.patch.set_facecolor(NAVY)
    ax = fig.add_axes([0.04, 0.08, 0.70, 0.84])
    ax.set_facecolor(NAVY)
    ax.set_aspect("equal")
    ax.tick_params(colors=CYAN, labelsize=7)
    for spine in ax.spines.values():
        spine.set_color(CYAN)
    ax.grid(True, color=GRID, linewidth=0.4, alpha=0.7)
    fig.text(0.04, 0.955, "ROGERS CENTRE  ·  LEGAL PLAN BLUEPRINT", color=WHITE, fontsize=14, fontweight="bold")
    fig.text(0.04, 0.932, title, color=CYAN, fontsize=10)
    fig.text(
        0.04,
        0.025,
        "UNOFFICIAL DESIGN STUDY  ·  NOT FOR CONSTRUCTION OR PERMIT  ·  NOT AFFILIATED WITH ROGERS, THE BLUE JAYS, OR MLB  ·  Copyright (C) 2026 Jhamal Symister  ·  GPL-2.0",
        color=GOLD,
        fontsize=7,
    )
    fig.text(0.78, 0.955, sheet, color=WHITE, fontsize=11, fontweight="bold")
    fig.text(0.78, 0.932, "1 Blue Jays Way, Toronto", color=CYAN, fontsize=8)
    fig.text(0.78, 0.912, "Drawn by Jhamal Symister  ·  2026-12-24  ·  Rev A", color=CYAN, fontsize=8)
    return fig, ax


def side_panel(fig: plt.Figure, lines: list[str]) -> None:
    y = 0.88
    fig.text(0.76, y, "NOTES", color=WHITE, fontsize=9, fontweight="bold")
    y -= 0.025
    for line in lines:
        fig.text(0.76, y, line, color=WHITE, fontsize=7.2, wrap=True)
        y -= 0.028 if len(line) < 42 else 0.042


def north_arrow(ax: plt.Axes, x: float, y: float, scale: float = 28.0) -> None:
    ax.annotate(
        "",
        xy=(x, y + scale),
        xytext=(x, y),
        arrowprops=dict(arrowstyle="-|>", color=GOLD, lw=1.4),
    )
    ax.text(x, y + scale + 8, "N", color=GOLD, ha="center", va="bottom", fontsize=9, fontweight="bold")
    ax.text(x, y - 10, "CF ≈ 346°", color=GOLD, ha="center", va="top", fontsize=6)


def draw_field(ax: plt.Axes, fill: bool = True) -> None:
    wall = outfield_wall()
    foul_l = polar(LF_FT, -45.0)
    foul_r = polar(RF_FT, 45.0)
    back_l = polar(BACKSTOP_FT, 180.0 - 40.0)
    back_r = polar(BACKSTOP_FT, 180.0 + 40.0)
    if fill:
        grass = [foul_l, *wall, foul_r, (0.0, 0.0)]
        ax.add_patch(Polygon(grass, closed=True, facecolor="#0d4a32", edgecolor=GREEN, lw=1.2, zorder=2))
        dirt = [
            polar(95.0, -45.0),
            diamond()["1b"],
            diamond()["2b"],
            diamond()["3b"],
            polar(95.0, 45.0),
            (0.0, 0.0),
        ]
        ax.add_patch(Polygon(dirt, closed=True, facecolor="#6b4a2a", edgecolor=ORANGE, lw=0.8, zorder=3))
    ax.plot([0, foul_l[0]], [0, foul_l[1]], color=WHITE, lw=1.0, zorder=4)
    ax.plot([0, foul_r[0]], [0, foul_r[1]], color=WHITE, lw=1.0, zorder=4)
    ax.plot([p[0] for p in wall], [p[1] for p in wall], color=WHITE, lw=1.6, zorder=4)
    d = diamond()
    bases = [d["hp"], d["1b"], d["2b"], d["3b"], d["hp"]]
    ax.plot([p[0] for p in bases], [p[1] for p in bases], color=WHITE, lw=1.0, zorder=5)
    for name, (x, y) in d.items():
        ax.scatter([x], [y], s=12, c=WHITE, zorder=6)
        if name != "hp":
            ax.text(x + 4, y + 4, name.upper(), color=WHITE, fontsize=6, zorder=6)
    ax.add_patch(Circle(d["mound"], 9.0, fill=False, edgecolor=ORANGE, lw=0.8, zorder=5))
    ax.plot([back_l[0], 0, back_r[0]], [back_l[1], -BACKSTOP_FT, back_r[1]], color=CYAN, lw=1.0, zorder=4)
    labels = [
        (polar(LF_FT + 18, -45), "LF 328'"),
        (polar(LCF_FT + 18, -28), "LCF 368'"),
        (polar(CF_FT + 28, 0), "CF 400'"),
        (polar(RCF_FT + 18, 28), "RCF 359'"),
        (polar(RF_FT + 18, 45), "RF 328'"),
        ((70, -BACKSTOP_FT - 8), "BACKSTOP 60'"),
    ]
    for (x, y), text in labels:
        ax.text(x, y, text, color=GOLD, fontsize=6.5, ha="center", va="center", zorder=7)


def draw_bowl(ax: plt.Axes) -> None:
    cx, cy = stadium_centre()
    ax.add_patch(Circle((cx, cy), RADIUS_FT, fill=False, edgecolor=WHITE, lw=1.8, zorder=1))
    ax.add_patch(Circle((cx, cy), RADIUS_FT - 28, fill=False, edgecolor=CYAN, lw=0.8, ls="--", zorder=1))
    ax.add_patch(Circle((cx, cy), RADIUS_FT - 70, fill=False, edgecolor=CYAN, lw=0.6, ls=":", zorder=1))
    ax.text(cx + 210, cy + RADIUS_FT - 8, "BUILDING Ø 700 ft", color=CYAN, ha="left", fontsize=7)


def sheet_site() -> plt.Figure:
    fig, ax = setup_sheet("A-001  SITE PLAN  ·  Railway Lands context, schematic", "SHEET 1 / 6")
    cx, cy = stadium_centre()
    ax.set_xlim(-540, 540)
    ax.set_ylim(-280, 640)
    # Context blocks
    ax.add_patch(Rectangle((-500, 545), 1000, 60, facecolor="#123a7a", edgecolor=CYAN, lw=0.8))
    ax.text(0, 575, "UNION STATION RAIL CORRIDOR  /  FRONT STREET WEST", color=WHITE, ha="center", fontsize=8)
    ax.add_patch(Rectangle((-500, -260), 1000, 55, facecolor="#123a55", edgecolor=CYAN, lw=0.8))
    ax.text(0, -232, "GARDINER EXPRESSWAY  ·  LAKE ONTARIO TO THE SOUTH", color=WHITE, ha="center", fontsize=8)
    ax.add_patch(Rectangle((400, 40), 100, 240, facecolor="#1a3f78", edgecolor=GOLD, lw=0.8))
    ax.text(450, 160, "CN TOWER\n(east / 1B)", color=GOLD, ha="center", va="center", fontsize=7)
    ax.add_patch(Rectangle((-500, 40), 90, 220, facecolor="#1a3f78", edgecolor=CYAN, lw=0.8))
    ax.text(-455, 150, "CITYPLACE\n(west / 3B)", color=CYAN, ha="center", va="center", fontsize=7)
    ax.add_patch(FancyBboxPatch((-80, 500), 160, 40, boxstyle="round,pad=2", facecolor="#24508f", edgecolor=WHITE))
    ax.text(0, 520, "HOTEL  ·  centre field", color=WHITE, ha="center", va="center", fontsize=7)
    ax.plot([-250, -250], [-200, -90], color=GOLD, lw=2)
    ax.text(-268, -145, "BLUE JAYS WAY", color=GOLD, fontsize=7, rotation=90, va="center")
    ax.plot([-380, 380], [-195, -195], color=CYAN, lw=1.2)
    ax.text(210, -188, "BREMNER BLVD", color=CYAN, fontsize=7)
    draw_bowl(ax)
    draw_field(ax)
    north_arrow(ax, -470, 300, 36)
    ax.set_xlabel("Schematic east–west (feet from home plate)", color=CYAN, fontsize=8)
    ax.set_ylabel("Schematic north–south (feet from home plate)", color=CYAN, fontsize=8)
    side_panel(
        fig,
        [
            "Address: 1 Blue Jays Way",
            "Toronto, ON  M5V 1J1",
            "Coords (public):",
            "43.64139 N, 79.38917 W",
            "Complex ≈ 12.7 acres",
            "Building ≈ 11.5 acres",
            "Home plate faces SSE;",
            "CF ≈ 346° NNW.",
            "CN Tower: 1B / east.",
            "Hotel: centre field / north.",
            "Land lease reported to 2088.",
            "This sheet is a planning",
            "schematic from public figures.",
            "It is not a legal survey.",
        ],
    )
    return fig


def sheet_field() -> plt.Figure:
    fig, ax = setup_sheet("A-101  FIELD AND SEATING BOWL  ·  baseball configuration", "SHEET 2 / 6")
    ax.set_xlim(-400, 400)
    ax.set_ylim(-160, 560)
    draw_bowl(ax)
    draw_field(ax)
    # Level rings as labels
    cx, cy = stadium_centre()
    ax.text(cx + 250, cy - 40, "100 LEVEL", color=WHITE, fontsize=7)
    ax.text(cx + 285, cy - 10, "200 LEVEL", color=CYAN, fontsize=7)
    ax.text(cx + 318, cy + 20, "500 LEVEL", color=CYAN, fontsize=7)
    ax.annotate("HOME PLATE / SSE", xy=(0, 0), xytext=(-150, -90), color=GOLD, fontsize=7,
                arrowprops=dict(arrowstyle="->", color=GOLD, lw=0.8))
    ax.annotate("OUTFIELD DISTRICT", xy=(0, 360), xytext=(140, 470), color=GREEN, fontsize=7,
                arrowprops=dict(arrowstyle="->", color=GREEN, lw=0.8))
    north_arrow(ax, -360, 430, 32)
    ax.set_xlabel("Feet east of home plate (+ first base)", color=CYAN, fontsize=8)
    ax.set_ylabel("Feet toward centre field", color=CYAN, fontsize=8)
    side_panel(
        fig,
        [
            "Capacity (public, 2024–):",
            "39,150 baseball.",
            "Club seats ≈ 5,700.",
            "Suites: 120 to 161,",
            "sources differ; verify.",
            "Dimensions after 2023:",
            "LF/RF 328 ft",
            "LCF 368 ft  CF 400 ft",
            "RCF 359 ft",
            "Backstop 60 ft.",
            "Surface: artificial turf",
            "with dirt infield (2016–).",
            "Stands locked in baseball",
            "configuration (2021).",
            "Wall polyline interpolates",
            "the published distances.",
        ],
    )
    return fig


def sheet_roof() -> plt.Figure:
    fig, ax = setup_sheet("A-201  RETRACTABLE ROOF PLAN  ·  closed and open schematics", "SHEET 3 / 6")
    ax.set_xlim(-420, 980)
    ax.set_ylim(-420, 420)
    ax.axis("off")

    def roof(cx: float, open_: bool) -> None:
        ax.add_patch(Circle((cx, 0), 320, fill=False, edgecolor=WHITE, lw=1.6))
        if not open_:
            ax.add_patch(Wedge((cx, 0), 318, 40, 140, facecolor="#1d4f9a", edgecolor=CYAN, lw=1.0))
            ax.add_patch(Rectangle((cx - 210, -70), 420, 140, facecolor="#163e80", edgecolor=CYAN, lw=1.0))
            ax.add_patch(Wedge((cx, 0), 318, 220, 320, facecolor="#1a458c", edgecolor=CYAN, lw=1.0))
            ax.plot([cx - 318, cx + 318], [0, 0], color=CYAN, lw=0.7, ls="--")
            ax.text(cx, 230, "NORTH PANEL  ·  FIXED", color=WHITE, ha="center", fontsize=7)
            ax.text(cx, 0, "TWO MIDDLE PANELS\nSLIDE LATERALLY", color=WHITE, ha="center", va="center", fontsize=8)
            ax.text(cx, -230, "SOUTH PANEL  ·  ROTATES", color=WHITE, ha="center", fontsize=7)
        else:
            ax.add_patch(Rectangle((cx - 150, 150), 300, 55, facecolor="#2a62b0", edgecolor=GOLD, lw=1.0))
            ax.add_patch(Rectangle((cx - 130, 210), 260, 50, facecolor="#3470c0", edgecolor=GOLD, lw=1.0))
            ax.add_patch(Wedge((cx, 175), 120, 20, 160, facecolor="#3d7ccc", edgecolor=GOLD, lw=1.0))
            ax.add_patch(Circle((cx, -20), 200, fill=False, edgecolor=GREEN, lw=1.4, ls="--"))
            ax.text(cx, -20, "ROOF OPEN\n≈ 20–25 MIN", color=GREEN, ha="center", va="center", fontsize=9)
            ax.text(cx, 300, "PANELS STACK OVER NORTH", color=GOLD, ha="center", fontsize=7)

    roof(-40, False)
    roof(560, True)
    ax.text(-40, -380, "CLOSED", color=WHITE, ha="center", fontsize=10, fontweight="bold")
    ax.text(560, -380, "OPEN", color=WHITE, ha="center", fontsize=10, fontweight="bold")
    side_panel(
        fig,
        [
            "Public roof figures:",
            "4 panels (1 fixed).",
            "Weight ≈ 11,000 tons.",
            "Cover ≈ 339,343 sq ft",
            "(MLB) / 345,000 sq ft",
            "(other public sources).",
            "High point ≈ 282 ft",
            "above field level.",
            "Open/close ≈ 20–25 min.",
            "Drive: rail-mounted",
            "electrically driven",
            "bogies (public accounts).",
            "Cold weather can block",
            "roof movement.",
            "2017: controls upgrade.",
            "2022–24 reno scope did",
            "not include the roof.",
        ],
    )
    return fig


def sheet_section() -> plt.Figure:
    fig, ax = setup_sheet("A-301  NORTH–SOUTH SECTION  ·  home plate to centre field", "SHEET 4 / 6")
    ax.set_xlim(-120, 820)
    ax.set_ylim(-30, 340)
    ax.set_xlabel("Feet from backstop toward centre field", color=CYAN, fontsize=8)
    ax.set_ylabel("Feet above field level", color=CYAN, fontsize=8)
    ax.plot([40, 80, 500, 540], [0, 0, 0, 0], color=GREEN, lw=3)
    ax.text(20, 10, "BACKSTOP", color=GREEN, fontsize=6)
    ax.text(290, 10, "PLAYING FIELD", color=GREEN, fontsize=7, ha="center")
    ax.text(500, 18, "CF WALL", color=GREEN, fontsize=6)

    def terrace(x0, x1, y0, y1, label, color):
        ax.add_patch(Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], closed=True,
                             facecolor="#123a7a", edgecolor=color, lw=1.0))
        ax.text((x0 + x1) / 2, (y0 + y1) / 2, label, color=color, ha="center", va="center", fontsize=7)

    terrace(-90, -40, 0, 45, "100 HP", WHITE)
    terrace(-110, -90, 45, 95, "200", CYAN)
    terrace(540, 600, 0, 45, "100 CF", WHITE)
    terrace(600, 650, 45, 95, "200", CYAN)
    terrace(650, 700, 95, 145, "300/400", GOLD)
    terrace(700, 750, 145, 195, "500", WHITE)
    xs = [-90 + i * 8.4 for i in range(101)]
    ys = [95 + (ROOF_HEIGHT_FT - 95) * math.sin(math.pi * i / 100) ** 0.72 for i in range(101)]
    ax.plot(xs, ys, color=WHITE, lw=2.0)
    ax.plot([-90, 750], [ROOF_HEIGHT_FT, ROOF_HEIGHT_FT], color=GOLD, lw=0.6, ls="--")
    ax.text(330, ROOF_HEIGHT_FT + 12, "HIGH POINT ≈ 282 ft ABOVE FIELD", color=GOLD, ha="center", fontsize=8)
    ax.annotate("", xy=(790, 0), xytext=(790, ROOF_HEIGHT_FT),
                arrowprops=dict(arrowstyle="<->", color=GOLD, lw=1.0))
    ax.text(802, 140, "282 ft", color=GOLD, fontsize=8, rotation=90, va="center")
    ax.add_patch(Rectangle((555, 248), 90, 28, facecolor="#24508f", edgecolor=WHITE))
    ax.text(600, 262, "HOTEL  CF", color=WHITE, ha="center", va="center", fontsize=7)
    side_panel(
        fig,
        [
            "Section is schematic.",
            "Level heights are not",
            "surveyed; they show",
            "stacking order only.",
            "100 / 200 / 300 / 400 /",
            "500 names follow public",
            "stadium usage.",
            "Hotel sits beyond CF.",
            "Roof high point 282 ft",
            "is a published figure.",
            "Do not use this section",
            "for structure, egress,",
            "or permit drawings.",
        ],
    )
    return fig


def sheet_renovation() -> plt.Figure:
    fig, ax = setup_sheet("A-401  RENOVATION OVERLAY  ·  completed work and open permits", "SHEET 5 / 6")
    ax.set_xlim(-400, 400)
    ax.set_ylim(-160, 560)
    draw_bowl(ax)
    draw_field(ax, fill=True)
    zones = [
        ((0, 330), 62, "P1 OUTFIELD\nDISTRICT 2022–23", GREEN),
        ((0, 95), 42, "P2 100 LEVEL\nINFIELD 2023–24", GOLD),
        ((230, 210), 38, "P3 RF CLUB\n2024–25", ORANGE),
        ((0, -55), 32, "P4 TERRACE\n2025–26", PINK),
        ((175, 95), 32, "HALL OF\nEXCELLENCE\n2026", CYAN),
        ((-210, -20), 34, "P5 L400\nCLUB/SUITE\n2026", WHITE),
    ]
    for (x, y), r, label, color in zones:
        ax.add_patch(Circle((x, y), r, fill=False, edgecolor=color, lw=1.6, ls="--", zorder=8))
        ax.text(x, y, label, color=color, ha="center", va="center", fontsize=6, zorder=9)
    north_arrow(ax, -360, 430, 32)
    ax.set_xlabel("Feet east of home plate", color=CYAN, fontsize=8)
    ax.set_ylabel("Feet toward centre field", color=CYAN, fontsize=8)
    side_panel(
        fig,
        [
            "P1: Outfield District,",
            "raised bullpens, 500L",
            "seats replaced.",
            "P2: 100L infield bowl,",
            "dugouts, player rooms.",
            "P3: premium clubs,",
            "health-club storage.",
            "P4: 200L terrace club",
            "behind home plate.",
            "2026: Hall of Excellence",
            "and 50th-season displays.",
            "P5 (open permits):",
            "Level 400 club/suite",
            "renovation, HVAC and",
            "plumbing, late 2026.",
            "Zones are interpretive,",
            "not as-built surveys.",
        ],
    )
    return fig


def sheet_advancement() -> plt.Figure:
    fig, ax = setup_sheet("A-501  ADVANCEMENT ZONES  ·  independent study proposals", "SHEET 6 / 6")
    ax.set_xlim(-400, 400)
    ax.set_ylim(-160, 560)
    draw_bowl(ax)
    draw_field(ax, fill=False)
    proposals = [
        ((0, 175), 300, "R1 ROOF HEALTH\nMONITORING", GOLD),
        ((-250, 175), 48, "A1 AODA\nPATH AUDIT", GREEN),
        ((250, 175), 48, "E1 EGRESS\nAND FIRE", ORANGE),
        ((0, -90), 42, "T1 TRANSIT\nARRIVAL", CYAN),
        ((0, 430), 42, "C1 CLIMATE\nAND DRAINAGE", PINK),
        ((180, 360), 36, "G1 GRASS\nFEASIBILITY", WHITE),
    ]
    for (x, y), r, label, color in proposals:
        ax.add_patch(Circle((x, y), r, fill=False, edgecolor=color, lw=1.5, zorder=8))
        ax.text(x, y, label, color=color, ha="center", va="center", fontsize=6.5, zorder=9)
    north_arrow(ax, -360, 430, 32)
    ax.set_xlabel("Feet east of home plate", color=CYAN, fontsize=8)
    ax.set_ylabel("Feet toward centre field", color=CYAN, fontsize=8)
    side_panel(
        fig,
        [
            "These zones are study",
            "proposals by the author.",
            "They are not announced",
            "owner projects.",
            "R1: roof rails, bogies,",
            "cold-weather limits.",
            "A1: AODA / OBC barrier-",
            "free path of travel.",
            "E1: exit capacity and",
            "fire separations.",
            "T1: Union / SkyWalk /",
            "John St bridge flow.",
            "C1: heat, stormwater,",
            "open-roof events.",
            "G1: grass only after",
            "drainage and climate",
            "engineering. Turf stays",
            "until that study exists.",
            "Any real work needs a",
            "licensed architect and",
            "engineer, plus permits.",
        ],
    )
    return fig


def write_dxf() -> None:
    doc = ezdxf.new("R2010")
    doc.units = units.MM
    doc.header["$INSUNITS"] = units.MM
    for name, color in [
        ("OUTLINE", 7),
        ("FIELD", 3),
        ("CENTER", 4),
        ("DIMENSION", 2),
        ("HIDDEN", 8),
        ("TEXT", 7),
        ("RENO", 6),
        ("ADVANCE", 1),
        ("BORDER", 5),
        ("SITE", 30),
    ]:
        doc.layers.add(name, color=color)
    msp = doc.modelspace()

    def mm(pt: tuple[float, float]) -> tuple[float, float]:
        return pt[0] * 304.8, pt[1] * 304.8

    cx, cy = stadium_centre()
    msp.add_circle(mm((cx, cy)), RADIUS_FT * 304.8, dxfattribs={"layer": "OUTLINE"})
    wall = outfield_wall()
    msp.add_lwpolyline([mm(p) for p in wall], dxfattribs={"layer": "FIELD"})
    d = diamond()
    bases = [d["hp"], d["1b"], d["2b"], d["3b"], d["hp"]]
    msp.add_lwpolyline([mm(p) for p in bases], dxfattribs={"layer": "FIELD"})
    msp.add_circle(mm(d["mound"]), 9.0 * 304.8, dxfattribs={"layer": "FIELD"})
    msp.add_line(mm((0, 0)), mm(polar(LF_FT, -45)), dxfattribs={"layer": "FIELD"})
    msp.add_line(mm((0, 0)), mm(polar(RF_FT, 45)), dxfattribs={"layer": "FIELD"})
    msp.add_line(mm((-400, 175)), mm((400, 175)), dxfattribs={"layer": "CENTER"})
    msp.add_line(mm((0, -120)), mm((0, 520)), dxfattribs={"layer": "CENTER"})

    notes = [
        ( -380, 540, "ROGERS CENTRE LEGAL PLAN BLUEPRINT  ·  SCHEMATIC  ·  UNITS mm"),
        ( -380, 520, "UNOFFICIAL DESIGN STUDY  ·  NOT FOR CONSTRUCTION OR PERMIT"),
        ( -380, 500, "Copyright (C) 2026 Jhamal Symister  ·  GPL-2.0  ·  Public dimensions only"),
        ( -380, -140, "HP origin  ·  +X first base  ·  +Y centre field  ·  CF ≈ 346 deg"),
        (  40,  20, "HP"),
        ( polar(CF_FT, 0)[0] + 8, polar(CF_FT, 0)[1], "CF 400 ft"),
        ( polar(LF_FT, -45)[0] - 40, polar(LF_FT, -45)[1], "LF 328 ft"),
        ( polar(RF_FT, 45)[0] + 8, polar(RF_FT, 45)[1], "RF 328 ft"),
        ( cx + RADIUS_FT + 20, cy, "DIA 700 ft"),
    ]
    for x, y, text in notes:
        msp.add_text(text, dxfattribs={"layer": "TEXT", "height": 2500}).set_placement(mm((x, y)))

    # Dimension: building diameter as witness lines plus text (avoids dimstyle issues).
    y_dim = cy - RADIUS_FT - 35
    msp.add_line(mm((cx - RADIUS_FT, cy)), mm((cx - RADIUS_FT, y_dim)), dxfattribs={"layer": "DIMENSION"})
    msp.add_line(mm((cx + RADIUS_FT, cy)), mm((cx + RADIUS_FT, y_dim)), dxfattribs={"layer": "DIMENSION"})
    msp.add_line(mm((cx - RADIUS_FT, y_dim)), mm((cx + RADIUS_FT, y_dim)), dxfattribs={"layer": "DIMENSION"})
    msp.add_text("700 ft", dxfattribs={"layer": "DIMENSION", "height": 2200}).set_placement(mm((cx - 20, y_dim - 12)))

    # Renovation markers
    for (x, y), label in [
        ((0, 340), "P1 OUTFIELD"),
        ((0, 40), "P2 INFIELD"),
        ((210, 250), "P3 RF CLUB"),
        ((0, -20), "P4 TERRACE"),
        ((160, -40), "P5 L400"),
    ]:
        msp.add_circle(mm((x, y)), 30 * 304.8, dxfattribs={"layer": "RENO"})
        msp.add_text(label, dxfattribs={"layer": "RENO", "height": 1800}).set_placement(mm((x - 20, y)))

    for (x, y), label in [
        ((-250, 175), "A1 AODA"),
        ((250, 175), "E1 EGRESS"),
        ((0, 430), "C1 CLIMATE"),
        ((180, 360), "G1 GRASS STUDY"),
    ]:
        msp.add_circle(mm((x, y)), 24 * 304.8, dxfattribs={"layer": "ADVANCE"})
        msp.add_text(label, dxfattribs={"layer": "ADVANCE", "height": 1800}).set_placement(mm((x - 18, y)))

    # Title block
    msp.add_lwpolyline(
        [(-130000, -90000), (250000, -90000), (250000, -50000), (-130000, -50000), (-130000, -90000)],
        dxfattribs={"layer": "BORDER"},
    )
    msp.add_text(
        "RC-LP-001  REV A  ·  2026-12-24  ·  Jhamal Symister  ·  Toronto",
        dxfattribs={"layer": "BORDER", "height": 2200},
    ).set_placement((-125000, -70000))

    path = OUT / "rogers-centre-legal-plan.dxf"
    doc.saveas(path)


def write_html(png_names: list[str]) -> None:
    figures = "\n".join(
        f'<figure><img src="{name}" alt="{name}"><figcaption>{name}</figcaption></figure>'
        for name in png_names
    )
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Rogers Centre Legal Plan Blueprint — Jhamal Symister</title>
  <style>
    body {{ margin: 0; background: #071e4d; color: #f4f7ff; font-family: Inter, sans-serif; }}
    header {{ padding: 24px 32px; border-bottom: 1px solid #1c4a9a; }}
    h1 {{ margin: 0 0 8px; font-size: 22px; }}
    p {{ margin: 0; color: #9ad7ff; max-width: 70ch; }}
    main {{ padding: 24px 32px 48px; display: grid; gap: 28px; }}
    img {{ width: 100%; height: auto; background: #0a2a6b; }}
    figcaption {{ margin-top: 8px; color: #f0d48a; font-size: 13px; }}
    .warn {{ color: #f0d48a; margin-top: 12px; }}
  </style>
</head>
<body>
  <header>
    <h1>Rogers Centre legal plan blueprint</h1>
    <p>Original schematic sheets, renovation overlay, and advancement zones. Drawn by Jhamal Symister, 2026.</p>
    <p class="warn">Unofficial design study. Not for construction or permit. Not affiliated with Rogers, the Toronto Blue Jays, or MLB.</p>
  </header>
  <main>
    {figures}
  </main>
</body>
</html>
"""
    (OUT / "index.html").write_text(html, encoding="utf-8")


def main() -> None:
    sheets = [
        ("sheet-01-site", sheet_site),
        ("sheet-02-field", sheet_field),
        ("sheet-03-roof", sheet_roof),
        ("sheet-04-section", sheet_section),
        ("sheet-05-renovation", sheet_renovation),
        ("sheet-06-advancement", sheet_advancement),
    ]
    png_names: list[str] = []
    pdf_path = OUT / "rogers-centre-legal-plan-blueprint.pdf"
    with PdfPages(pdf_path) as pdf:
        for name, builder in sheets:
            fig = builder()
            png = OUT / f"{name}.png"
            svg = OUT / f"{name}.svg"
            fig.savefig(png, facecolor=fig.get_facecolor())
            fig.savefig(svg, facecolor=fig.get_facecolor())
            pdf.savefig(fig, facecolor=fig.get_facecolor())
            plt.close(fig)
            png_names.append(png.name)
    write_dxf()
    write_html(png_names)
    print(f"Wrote {pdf_path}")
    print(f"Wrote {OUT / 'rogers-centre-legal-plan.dxf'}")


if __name__ == "__main__":
    main()
