# Space Images — Vantage & Mateo
Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Drawn by Jhamal Symister, Ajax · GPL-2.0-or-later

Pure Elixir (stdlib only, no dependencies) space-art generator. Writes real
PNG files by hand: IHDR/IDAT/IEND chunks, :zlib compression, CRC32.
Computer-generated art — not telescope or satellite photography.

Collections:
- Vantage: starfield, geo-arcs (GEO satellite ring over Earth limb), quantum-orbits
- Mateo: nebula-gold, deep-nebula, constellation

Run:
  elixir space_images.ex generate --collection vantage --style geo-arcs --seed 42
  elixir space_images.ex generate-all
  elixir space_images.ex selftest

Output: images/<collection>-<style>-<seed>.png at 900x1200.
Same seed = same image. Companion webapp: "Space Images — Vantage & Mateo"
generates on-device in the browser; this lab edition runs on your computer.
