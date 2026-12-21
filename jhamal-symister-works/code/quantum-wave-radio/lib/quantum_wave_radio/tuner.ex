# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadio.Tuner do
  @moduledoc """
  GenServer holding the live tuner state. Applies JSON panel adjustments,
  computes the quantum wave-packet spectrum through the Erlang core
  (:quantum_wave), and fetches REAL live band data from the public CAMRAS
  Dwingeloo WebSDR band list. Receive-only: there is no transmit path.
  """
  use GenServer

  alias QuantumWaveRadio.Config

  # --- client API ---

  def start_link(_opts) do
    GenServer.start_link(__MODULE__, :ok, name: __MODULE__)
  end

  def config, do: GenServer.call(__MODULE__, :config)

  def adjust(dotted_key, value), do: GenServer.call(__MODULE__, {:adjust, dotted_key, value})

  def spectrum(points \\ 129), do: GenServer.call(__MODULE__, {:spectrum, points})

  def measure, do: GenServer.call(__MODULE__, :measure)

  def live_bands, do: GenServer.call(__MODULE__, :live_bands, 20_000)

  # --- server ---

  @impl true
  def init(:ok) do
    {:ok, %{config: Config.load!()}}
  end

  @impl true
  def handle_call(:config, _from, state), do: {:reply, state.config, state}

  def handle_call({:adjust, dotted_key, value}, _from, state) do
    updated =
      state.config
      |> Config.put(dotted_key, value)
      |> Config.validate!()
      |> Config.save!()

    {:reply, {:ok, updated}, %{state | config: updated}}
  rescue
    e -> {:reply, {:error, Exception.message(e)}, state}
  end

  def handle_call({:spectrum, points}, _from, state) do
    cfg = state.config
    center_mhz = cfg["tuner"]["center_frequency_mhz"]
    bw_khz = cfg["tuner"]["bandwidth_khz"]
    sigma = cfg["quantum"]["wave_packet_sigma_khz"]
    phase = cfg["quantum"]["phase_degrees"]
    states = cfg["quantum"]["superposition_states"]
    coherence = cfg["quantum"]["coherence"]

    half = bw_khz / 2.0

    samples =
      for i <- 0..(points - 1) do
        offset = -half + bw_khz * i / (points - 1)
        density = :quantum_wave.superposition(offset, sigma, states)
        {re, im} = :quantum_wave.wave_packet(offset, sigma, phase)

        %{
          "offset_khz" => Float.round(offset, 4),
          "frequency_mhz" => Float.round(center_mhz + offset / 1000.0, 6),
          "probability_density" => Float.round(density * coherence, 6),
          "amplitude_re" => Float.round(re, 6),
          "amplitude_im" => Float.round(im, 6)
        }
      end

    peak = Enum.max_by(samples, & &1["probability_density"])

    result = %{
      "center_frequency_mhz" => center_mhz,
      "bandwidth_khz" => bw_khz,
      "sigma_khz" => sigma,
      "superposition_states" => states,
      "uncertainty_floor_us" => Float.round(:quantum_wave.bandwidth_uncertainty(bw_khz), 3),
      "peak" => peak,
      "samples" => samples,
      "labels" => %{
        "spectrum" => "RESEARCH — Born-rule wave-packet model computed by the Erlang core",
        "tuning" => "CONCEPT — quantum wave-packet tuning metaphor",
        "live_bands" => "REAL — public CAMRAS WebSDR band list, fetched live"
      }
    }

    {:reply, result, state}
  end

  def handle_call(:measure, _from, state) do
    cfg = state.config
    sigma = cfg["quantum"]["wave_packet_sigma_khz"]
    shots = cfg["quantum"]["measurement_shots"]
    decoherence = cfg["quantum"]["decoherence_rate"]
    center_mhz = cfg["tuner"]["center_frequency_mhz"]

    seed = {:erlang.phash2(self()), System.system_time(:microsecond), shots}
    samples = :quantum_wave.measure(sigma, shots, decoherence, seed)
    {mean, std, _} = :quantum_wave.expected_frequency(center_mhz, sigma, samples)

    result = %{
      "shots" => shots,
      "mean_offset_khz" => Float.round(mean, 4),
      "std_dev_khz" => Float.round(std, 4),
      "measured_center_mhz" => Float.round(center_mhz + mean / 1000.0, 6),
      "min_offset_khz" => Float.round(List.first(samples), 4),
      "max_offset_khz" => Float.round(List.last(samples), 4),
      "label" => "RESEARCH — Born-rule measurement sampling (Box-Muller), Erlang core"
    }

    {:reply, result, state}
  end

  def handle_call(:live_bands, _from, state) do
    apply_proxy_from_env()
    url = state.config["sources"]["camras_bandinfo_url"] |> String.to_charlist()

    reply =
      case :httpc.request(:get, {url, []}, [timeout: 12_000], []) do
        {:ok, {{_, 200, _}, _headers, body}} ->
          bands = parse_bandinfo(List.to_string(body))

          %{
            "source" => "CAMRAS Dwingeloo WebSDR (public, receive-only)",
            "fetched_at_utc" => DateTime.utc_now() |> DateTime.to_iso8601(),
            "live_band_count" => length(bands),
            "bands" => bands,
            "label" => "REAL — live public receiver data"
          }

        {:ok, {{_, status, _}, _, _}} ->
          %{"error" => "CAMRAS returned HTTP #{status}", "label" => "REAL source unreachable right now"}

        {:error, reason} ->
          %{"error" => "CAMRAS fetch failed: #{inspect(reason)}", "label" => "REAL source unreachable right now"}
      end

    {:reply, reply, state}
  end

  # Honour http_proxy/HTTP_PROXY so the live fetch works behind a proxy
  # (e.g. in sandboxed VMs) exactly as curl and Python do.
  defp apply_proxy_from_env do
    proxy = System.get_env("http_proxy") || System.get_env("HTTP_PROXY")

    with proxy when is_binary(proxy) <- proxy,
         %URI{host: host, port: port} when is_binary(host) <- URI.parse(proxy) do
      :httpc.set_options(proxy: {{String.to_charlist(host), port || 80}, []})
    else
      _ -> :ok
    end
  end

  # bandinfo.js entries look like:
  #   { centerfreq: 436650.000, samplerate: 2400.000000, ..., name: '70cm sat', ... }
  # centerfreq and samplerate are in kHz; band edges are center ± samplerate/2.
  defp parse_bandinfo(js) do
    ~r/centerfreq:\s*([\d.]+),\s*samplerate:\s*([\d.]+),.*?name:\s*'([^']+)'/s
    |> Regex.scan(js)
    |> Enum.map(fn [_full, center_khz, rate_khz, name] ->
      center = String.to_float(center_khz)
      half = String.to_float(rate_khz) / 2.0

      %{
        "name" => name,
        "lo_mhz" => Float.round((center - half) / 1000.0, 4),
        "hi_mhz" => Float.round((center + half) / 1000.0, 4)
      }
    end)
  end
end
