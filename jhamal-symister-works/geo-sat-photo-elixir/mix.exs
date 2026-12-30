# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

defmodule GeoSatPhoto.MixProject do
  use Mix.Project
  def project, do: [app: :geo_sat_photo, version: "0.1.0", elixir: "~> 1.14",
    escript: [main_module: GeoSatPhoto.CLI, name: "geo_sat_photo"], deps: []]
  def application, do: [extra_applications: [:inets, :ssl, :crypto]]
end
