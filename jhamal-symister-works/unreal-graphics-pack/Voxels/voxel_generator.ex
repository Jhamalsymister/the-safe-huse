# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# voxel_generator.ex — Gold voxel models for Unreal import
# Drawn by Jhamal Symister, Ajax · GPL-2.0-or-later
# Pure Elixir stdlib. Usage:
#   elixir voxel_generator.ex generate [--out DIR]
#   elixir voxel_generator.ex selftest
# Exports per model: <name>.obj (cube mesh, vertex colours) + <name>.voxels.json

defmodule VoxelGenerator do
  @gold {212, 175, 55}
  @bright {255, 215, 90}
  @dark {70, 55, 20}
  @blue {60, 110, 200}
  @ash {120, 115, 110}
  @lava {255, 110, 40}

  def models, do: [:gold_satellite, :earth_limb_arc, :quantum_atom, :volcano_cone]

  def build(:gold_satellite) do
    body = for x <- -2..2, y <- -2..2, z <- -3..3, do: {x, y, z, @gold}
    dish = for x <- -3..3, y <- -3..3, x * x + y * y <= 10, do: {x, y, 5, @bright}
    mast = for z <- 4..4, do: {0, 0, z, @dark}
    panels = for x <- -9..-4, y <- -2..2, do: {x, y, 0, @blue}
    panels2 = for x <- 4..9, y <- -2..2, do: {x, y, 0, @blue}
    arms = [{-3, 0, 0, @dark}, {3, 0, 0, @dark}]
    Enum.uniq(body ++ dish ++ mast ++ panels ++ panels2 ++ arms)
  end

  def build(:earth_limb_arc) do
    r = 14
    limb =
      for x <- -r..r, z <- -3..3, y = round(:math.sqrt(max(r * r - x * x, 0)) - r),
          do: {x, y, z, @blue}

    gold_arc =
      for a <- 0..40, t = a / 40 * :math.pi(),
          do: {round(12 * :math.cos(t)), round(8 * :math.sin(t)) - 2, 0, @bright}

    sats = [{-8, 5, 0, @gold}, {0, 7, 0, @gold}, {8, 5, 0, @gold}]
    Enum.uniq(limb ++ gold_arc ++ sats)
  end

  def build(:quantum_atom) do
    nucleus = for x <- -1..1, y <- -1..1, z <- -1..1, do: {x, y, z, @bright}

    ring = fn rot ->
      for a <- 0..47, t = a / 48 * 2 * :math.pi() do
        {x, y} = {round(9 * :math.cos(t)), round(9 * :math.sin(t))}
        case rot do
          :xy -> {x, y, 0, @gold}
          :xz -> {x, 0, y, @gold}
          :yz -> {0, x, y, @gold}
        end
      end
    end

    electrons = [{9, 0, 0, @bright}, {0, 0, 9, @bright}, {0, 9, 0, @bright}]
    Enum.uniq(nucleus ++ ring.(:xy) ++ ring.(:xz) ++ ring.(:yz) ++ electrons)
  end

  def build(:volcano_cone) do
    cone =
      for y <- 0..10, r = round(11 - y * 0.9), x <- -r..r, z <- -r..r,
          d = :math.sqrt(x * x + z * z),
          d <= r and d >= r - 1.6,
          do: {x, y, z, if(y > 8, do: @ash, else: @dark)}

    lava = for x <- -2..2, z <- -2..2, x * x + z * z <= 5, do: {x, 11, z, @lava}
    plume = for y <- 12..17, do: {round((y - 12) * 0.6), y, 0, @ash}
    Enum.uniq(cone ++ lava ++ plume)
  end

  # OBJ: one cube per voxel, vertex colours (Unreal imports vc via import options)
  def to_obj(voxels, name) do
    header = "# #{name} voxel model\n# Drawn by Jhamal Symister, Ajax\n# GPL-2.0-or-later\n"

    {verts, faces, _} =
      Enum.reduce(voxels, {[], [], 1}, fn {x, y, z, {r, g, b}}, {vs, fs, i} ->
        c = "#{Float.round(r / 255, 3)} #{Float.round(g / 255, 3)} #{Float.round(b / 255, 3)}"

        cube =
          for {dx, dy, dz} <- [{0,0,0},{1,0,0},{1,1,0},{0,1,0},{0,0,1},{1,0,1},{1,1,1},{0,1,1}],
              do: "v #{x + dx} #{y + dy} #{z + dz} #{c}"

        quads = [[1,2,3,4],[6,5,8,7],[5,1,4,8],[2,6,7,3],[4,3,7,8],[5,6,2,1]]
        f = Enum.map(quads, fn q -> "f " <> Enum.map_join(q, " ", &Integer.to_string(i + &1 - 1)) end)
        {vs ++ cube, fs ++ f, i + 8}
      end)

    header <> Enum.join(verts, "\n") <> "\n" <> Enum.join(faces, "\n") <> "\n"
  end

  def to_json(voxels, name) do
    items =
      Enum.map_join(voxels, ",\n", fn {x, y, z, {r, g, b}} ->
        ~s({"x":#{x},"y":#{y},"z":#{z},"r":#{r},"g":#{g},"b":#{b}})
      end)

    ~s({"model":"#{name}","credit":"Drawn by Jhamal Symister, Ajax","count":#{length(voxels)},"voxels":[#{items}]})
  end

  def generate(out) do
    File.mkdir_p!(out)

    for name <- models() do
      voxels = build(name)
      File.write!(Path.join(out, "#{name}.obj"), to_obj(voxels, name))
      File.write!(Path.join(out, "#{name}.voxels.json"), to_json(voxels, name))
      IO.puts("#{name}: #{length(voxels)} voxels -> #{name}.obj, #{name}.voxels.json")
    end
  end

  def selftest do
    results =
      for name <- models() do
        voxels = build(name)
        obj = to_obj(voxels, name)
        ok = length(voxels) > 20 and String.contains?(obj, "\nf ")
        IO.puts("#{if ok, do: "PASS", else: "FAIL"} #{name} count=#{length(voxels)}")
        ok
      end

    if Enum.all?(results), do: IO.puts("SELFTEST PASS #{length(results)}/#{length(results)}"),
      else: System.halt(1)
  end
end

case System.argv() do
  ["selftest"] -> VoxelGenerator.selftest()
  ["generate"] -> VoxelGenerator.generate(".")
  ["generate", "--out", dir] -> VoxelGenerator.generate(dir)
  _ -> IO.puts("Usage: elixir voxel_generator.ex generate [--out DIR] | selftest")
end
