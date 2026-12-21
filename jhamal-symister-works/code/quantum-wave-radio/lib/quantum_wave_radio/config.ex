# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadio.Config do
  @moduledoc """
  Loads and validates config/radio_config.json. The JSON file is the single
  source of truth shared by the Elixir server, the Erlang math core, the
  Python engineer tools, and the browser adjustment panel.
  """

  @config_path Path.expand("../../config/radio_config.json", __DIR__)

  def path, do: @config_path

  def load! do
    @config_path
    |> File.read!()
    |> :json.decode()
    |> validate!()
  end

  def validate!(config) when is_map(config) do
    radio = Map.fetch!(config, "radio")

    unless radio["legal_mode"] == "receive-only" do
      raise "radio.legal_mode must be \"receive-only\" — this radio never transmits"
    end

    tuner = Map.fetch!(config, "tuner")
    quantum = Map.fetch!(config, "quantum")
    _panel = Map.fetch!(config, "panel")

    freq = tuner["center_frequency_mhz"]
    unless is_number(freq) and freq > 0, do: raise("tuner.center_frequency_mhz must be positive")

    sigma = quantum["wave_packet_sigma_khz"]
    unless is_number(sigma) and sigma > 0, do: raise("quantum.wave_packet_sigma_khz must be positive")

    coherence = quantum["coherence"]
    unless is_number(coherence) and coherence >= 0 and coherence <= 1,
      do: raise("quantum.coherence must be within 0..1")

    config
  end

  @doc "Reads a dotted key like \"tuner.gain_db\" from a config map."
  def get(config, dotted_key) do
    dotted_key
    |> String.split(".")
    |> Enum.reduce(config, fn key, acc -> Map.get(acc || %{}, key) end)
  end

  @doc "Writes a dotted key, returning the updated config."
  def put(config, dotted_key, value) do
    keys = String.split(dotted_key, ".")
    put_in(config, Enum.map(keys, &Access.key(&1, %{})), value)
  end

  @doc "Saves the config back to radio_config.json (pretty-printed)."
  def save!(config) do
    json = config |> :json.encode() |> IO.iodata_to_binary()
    File.write!(@config_path, json <> "\n")
    config
  end
end
