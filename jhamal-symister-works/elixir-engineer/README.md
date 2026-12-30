# ElixirEngineer — blueprinting code language

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister, Ajax. Copyright (C) 2026 Jhamal Eric Micheal
Symister. Licensed under GNU GPL v2.0 or later (see LICENSE).

ElixirEngineer is a small language for blueprinting, written in Elixir
(pure standard library, no dependencies; tested on Elixir 1.14 / OTP 25).
You write a `.ee` file describing a structure; the compiler applies
**math rules**, **science rules**, and **construction-code reference
inputs**, then outputs a blueprint: an **SVG plan + elevation**, a
**JSON** calculation record, and a **materials list**.

> **Honest limit:** construction values here are *reference examples* for
> learning and preliminary blueprinting — **not legal advice** and not a
> substitute for the Ontario Building Code, the National Building Code of
> Canada, municipal requirements, or a licensed engineer/designer. Always
> verify snow/wind/frost/span values for your exact site before building.

## Run

```bash
elixir elixir_engineer.ex compile examples/cabin.ee --out out
elixir elixir_engineer.ex compile examples/satellite-mount.ee --out out
elixir elixir_engineer.ex check examples/cabin.ee
elixir elixir_engineer.ex selftest
elixir elixir_engineer.ex rules
```

## Language guide

One statement per line. `#` starts a comment. Blocks use `{ ... }`.

```elixir
blueprint "Ajax Garden Cabin" {
  code {                      # construction-code reference inputs
    region "Ajax, Ontario (reference example)"
    snow_ground 1.1 kPa       # Ss reference example
    rain 0.4 kPa              # Sr reference example
    dead_load 0.5 kPa         # assumed dead load example
    frost_depth 1.2 m         # Southern Ontario reference example
    soil_bearing 75 kPa       # assumed allowable, reference example
    wind_speed 30 mps
    safety_factor 1.5
  }
  structure {
    width 6 m
    depth 4 m
    wall_height 2.7 m
    roof_pitch 30 deg
    material wood
  }
  member joist {
    span 4 m
    spacing 0.4 m
    size 38x235 mm
    material spruce
  }
  footing {
    type strip                # strip | pad
    depth 1.2 m
    width 0.6 m
  }
}
```

Satellite mounts use `dish_diameter`, `pole_diameter`, `mass`, `height`
in `structure { }` (see `examples/satellite-mount.ee`).

### Math rules
- Units convert to SI: length `mm cm m km in ft`, pressure
  `Pa kPa MPa psi`, force `N kN lbf`, angle `deg rad`, mass `g kg lb`,
  speed `mps kmh mph`, area `m2 ft2 cm2`, volume `m3 L ft3`.
  No unit = SI assumed. Dimensions write as `38x235 mm`.
- Geometry: floor/roof/wall area, perimeter, diagonal (Pythagoras),
  roof rise = (width/2)·tan(pitch), roof area = floor/cos(pitch), volume.

### Science rules
- Constants: g = 9.81 m/s², air density 1.225 kg/m³, π, c.
- Stress = force / area. Weight = mass × g.
- Wind pressure q = ½ρv² (= 0.613v² Pa at sea level), force = q·A·Cd.
- Beam (simply supported, uniform load): moment M = wL²/8,
  section modulus S = bd²/6, bending stress = M/S,
  deflection = 5wL⁴/(384EI), checked against L/360.
- Pole section modulus S = πd³/32. Overturning safety factor =
  resisting moment / wind overturning moment.

### Construction-code reference inputs
Defaults (all overridable in `code { }`): snow 1.1 kPa + rain 0.4 kPa,
frost depth 1.2 m, soil bearing 75 kPa, wind 30 m/s, safety factor 1.5 —
Southern Ontario / Ajax-area *reference examples*. A simplified joist
span learning table (38×184 → 3.5 m, 38×235 → 4.4 m, …) is included;
it is **not** a code span table. Checks print PASS/FAIL with the value,
limit, and rule used, and are stamped "reference" in every output.

## Outputs
For `cabin.ee`: `out/cabin.svg` (gold plan + elevation with dimension
labels and check results), `out/cabin.json` (all calculations, checks,
materials), `out/cabin-materials.txt`.

## Selftest
`selftest` verifies unit conversions, stress/wind/beam formulas against
hand calculations (e.g. cabin: 2.0 kPa × 24 m² = 48 kN; joist moment
1600 N·m), parser, SVG/JSON output, footing and overturning checks.
