# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadio.MixProject do
  use Mix.Project

  def project do
    [
      app: :quantum_wave_radio,
      version: "1.0.0",
      elixir: "~> 1.18",
      start_permanent: Mix.env() == :prod,
      deps: []
    ]
  end

  def application do
    [
      extra_applications: [:logger, :inets, :ssl],
      mod: {QuantumWaveRadio.Application, []}
    ]
  end
end
