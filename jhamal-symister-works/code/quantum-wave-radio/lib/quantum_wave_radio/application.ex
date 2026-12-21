# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadio.Application do
  @moduledoc """
  OTP application: supervises the Tuner GenServer and the HTTP server that
  serves the JSON-driven adjustment panel. Erlang/OTP supervision means a
  crashed tuner restarts cleanly — standard practice for engineer-grade radio
  control software.
  """
  use Application

  @impl true
  def start(_type, _args) do
    port = String.to_integer(System.get_env("QWR_PORT", "8075"))

    children = [
      QuantumWaveRadio.Tuner,
      {QuantumWaveRadio.HttpServer, port: port}
    ]

    opts = [strategy: :one_for_one, name: QuantumWaveRadio.Supervisor]
    Supervisor.start_link(children, opts)
  end
end
