# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# material_palette.ex — Natural construction material palette for voxel models
# Drawn by Jhamal Symister, Ajax · GPL-2.0-or-later · Pure Elixir stdlib
# Maps material names to voxel RGB colours + matching UE5 material/textures,
# so voxel builds (houses, walls, roofs) match the natural texture pack.
# Usage:
#   elixir Voxels/material_palette.ex list
#   elixir Voxels/material_palette.ex selftest

defmodule MaterialPalette do
  @palette %{
    wood: %{rgb: {150, 104, 62}, material: "M_WoodPlanks", texture: "Textures/T_WoodPlanks_BC.png", roughness: 0.72},
    stone: %{rgb: {128, 126, 120}, material: "M_Stone", texture: "Textures/T_Stone_BC.png", roughness: 0.92},
    brick: %{rgb: {156, 74, 54}, material: "M_Brick", texture: "Textures/T_Brick_BC.png", roughness: 0.85},
    concrete: %{rgb: {162, 162, 160}, material: "M_Concrete", texture: "Textures/T_Concrete_BC.png", roughness: 0.88},
    marble: %{rgb: {238, 236, 232}, material: "M_Marble", texture: "Textures/T_Marble_BC.png", roughness: 0.25},
    sand: %{rgb: {216, 188, 140}, material: "M_Sand", texture: "Textures/T_Sand_BC.png", roughness: 0.98},
    gravel: %{rgb: {128, 122, 114}, material: "M_Gravel", texture: "Textures/T_Gravel_BC.png", roughness: 0.96},
    terracotta: %{rgb: {178, 96, 66}, material: "M_Terracotta", texture: "Textures/T_Terracotta_BC.png", roughness: 0.85},
    bamboo: %{rgb: {176, 168, 96}, material: "M_Bamboo", texture: "Textures/T_Bamboo_BC.png", roughness: 0.6},
    slate: %{rgb: {74, 80, 92}, material: "M_Slate", texture: "Textures/T_Slate_BC.png", roughness: 0.65}
  }

  def palette, do: @palette
  def names, do: Map.keys(@palette)
  def rgb(name), do: @palette[name].rgb
  def material(name), do: @palette[name].material

  # Tag a voxel {x, y, z} with a material colour: {x, y, z, rgb}
  def voxel({x, y, z}, name), do: {x, y, z, rgb(name)}

  # Example build: small cabin — stone foundation, wood walls, slate roof
  def cabin do
    foundation = for x <- -4..4, z <- -3..3, do: voxel({x, 0, z}, :stone)
    walls =
      for x <- -4..4, y <- 1..3, z <- [-3, 3], do: voxel({x, y, z}, :wood)
    sides =
      for z <- -2..2, y <- 1..3, x <- [-4, 4], do: voxel({x, y, z}, :brick)
    roof =
      for x <- -5..5, z <- -4..4, y = 4 + div(4 - abs(z), 2),
          do: voxel({x, y, z}, :slate)
    Enum.uniq(foundation ++ walls ++ sides ++ roof)
  end

  def selftest do
    checks = [
      length(names()) == 10,
      rgb(:wood) == {150, 104, 62},
      material(:brick) == "M_Brick",
      voxel({1, 2, 3}, :concrete) == {1, 2, 3, {162, 162, 160}},
      length(cabin()) > 200
    ]
    passed = Enum.count(checks, & &1)
    IO.puts("material_palette selftest: #{passed}/#{length(checks)} PASS (cabin #{length(cabin())} voxels)")
    if passed == length(checks), do: :ok, else: System.halt(1)
  end
end

case System.argv() do
  ["list"] ->
    for {name, m} <- Enum.sort(MaterialPalette.palette()) do
      {r, g, b} = m.rgb
      IO.puts("#{name}: rgb(#{r},#{g},#{b}) #{m.material} #{m.texture} roughness #{m.roughness}")
    end

  ["selftest"] ->
    MaterialPalette.selftest()

  _ ->
    IO.puts("usage: elixir material_palette.ex list|selftest")
end
