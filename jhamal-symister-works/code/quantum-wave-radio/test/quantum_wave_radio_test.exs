# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadioTest do
  use ExUnit.Case

  alias QuantumWaveRadio.Config

  test "config loads and is receive-only" do
    config = Config.load!()
    assert config["radio"]["legal_mode"] == "receive-only"
    assert config["tuner"]["center_frequency_mhz"] > 0
    assert length(config["panel"]["sections"]) == 2
  end

  test "config rejects a non-receive-only mode" do
    config = Config.load!()
    bad = Config.put(config, "radio.legal_mode", "transmit")
    assert_raise RuntimeError, fn -> Config.validate!(bad) end
  end

  test "dotted get/put round-trips" do
    config = Config.load!()
    assert Config.get(config, "tuner.mode") == "USB"
    updated = Config.put(config, "tuner.gain_db", 42.5)
    assert Config.get(updated, "tuner.gain_db") == 42.5
  end

  test "Erlang Born density peaks at center and is symmetric" do
    assert :quantum_wave.probability_density(0.0, 12.5, 0.0) >
             :quantum_wave.probability_density(10.0, 12.5, 0.0)

    assert_in_delta :quantum_wave.probability_density(5.0, 12.5, 0.0),
                    :quantum_wave.probability_density(-5.0, 12.5, 0.0),
                    1.0e-12
  end

  test "Erlang superposition and measurement behave" do
    assert :quantum_wave.superposition(0.0, 12.5, 4) > 0
    samples = :quantum_wave.measure(12.5, 512, 0.02, {1, 2, 3})
    assert length(samples) == 512
    {mean, std, _} = :quantum_wave.expected_frequency(1420.40575177, 12.5, samples)
    assert abs(mean) < 3.0
    assert std > 8.0 and std < 18.0
  end

  test "uncertainty floor matches 1/(4 pi B)" do
    assert_in_delta :quantum_wave.bandwidth_uncertainty(250.0), 0.318, 0.01
  end

  test "tuner spectrum and measure return labelled results" do
    spectrum = QuantumWaveRadio.Tuner.spectrum(33)
    assert length(spectrum["samples"]) == 33
    assert spectrum["labels"]["spectrum"] =~ "RESEARCH"

    measurement = QuantumWaveRadio.Tuner.measure()
    assert measurement["shots"] > 0
    assert measurement["label"] =~ "RESEARCH"
  end
end
