# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
#
# Radio Shield - defensive RF anomaly detector in pure Elixir.
# Drawn by Jhamal Symister. Receive-only: it listens, detects, alerts, logs.
# It never transmits, never jams back, never interferes with anyone.
# Self-defence for radio means: notice interference early, protect your
# receiver, move frequency, shield/filter, keep evidence, report legally.

defmodule RadioShield do
  @moduledoc """
  Detects signs of radio interference / jamming from spectrum samples.

  A sample is %{freq_hz: number, power_dbm: number, t_ms: integer}.
  Feed it rows from any receive-only source you control (SDR waterfall export,
  KiwiSDR/CAMRAS rows, rtl_power CSV converted to the example format).
  """

  # ---------- statistics helpers ----------
  def mean(xs), do: Enum.sum(xs) / max(length(xs), 1)

  def median(xs) do
    s = Enum.sort(xs)
    n = length(s)
    cond do
      n == 0 -> 0.0
      rem(n, 2) == 1 -> Enum.at(s, div(n, 2)) * 1.0
      true -> (Enum.at(s, div(n, 2) - 1) + Enum.at(s, div(n, 2))) / 2
    end
  end

  def stdev(xs) do
    m = mean(xs)
    :math.sqrt(mean(Enum.map(xs, fn x -> (x - m) * (x - m) end)))
  end

  # ---------- baseline ----------
  @doc "Learn a quiet baseline: per-bin median power + overall noise floor."
  def baseline(samples) do
    by_freq =
      samples
      |> Enum.group_by(& &1.freq_hz)
      |> Map.new(fn {f, rows} -> {f, median(Enum.map(rows, & &1.power_dbm))} end)

    powers = Enum.map(samples, & &1.power_dbm)
    %{bins: by_freq, noise_floor_dbm: median(powers), spread_db: stdev(powers),
      sample_count: length(samples)}
  end

  # ---------- detectors ----------
  @doc """
  Analyze fresh samples against a baseline. Returns a list of alerts,
  each %{kind, severity, detail, advice}. Empty list = spectrum looks normal.
  """
  def analyze(samples, base) do
    powers = Enum.map(samples, & &1.power_dbm)
    floor_now = median(powers)
    floor_rise = floor_now - base.noise_floor_dbm

    hot_bins =
      Enum.filter(samples, fn s ->
        expected = Map.get(base.bins, s.freq_hz, base.noise_floor_dbm)
        s.power_dbm - expected >= 20.0
      end)

    hot_fraction = length(hot_bins) / max(length(samples), 1)
    strongest = Enum.max_by(samples, & &1.power_dbm, fn -> nil end)

    []
    |> add(floor_rise >= 10.0, %{
      kind: :broadband_noise_rise, severity: severity(floor_rise, 10, 20),
      detail: "noise floor rose #{fmt(floor_rise)} dB above baseline (#{fmt(base.noise_floor_dbm)} -> #{fmt(floor_now)} dBm) - classic wideband jamming / interference signature",
      advice: "Move to a backup frequency, check antenna/feedline, add filtering, log time+frequency, report harmful interference to ISED Canada if it persists"})
    |> add(hot_fraction >= 0.5 and floor_rise < 10.0, %{
      kind: :many_hot_bins, severity: :warning,
      detail: "#{round(hot_fraction * 100)}% of bins are 20+ dB over baseline",
      advice: "Possible sweeping or multi-carrier interference - widen the scan to see its edges, then move frequency"})
    |> add(strongest != nil and strongest.power_dbm >= -40.0, %{
      kind: :receiver_overload_risk, severity: :critical,
      detail: "very strong signal #{fmt(strongest.power_dbm)} dBm at #{mhz(strongest.freq_hz)} MHz - front-end overload / desense risk",
      advice: "Add attenuation or a notch/band-pass filter, reduce RF gain, move the antenna - protect the receiver first"})
    |> add(narrowband_spike?(samples, base), %{
      kind: :narrowband_carrier, severity: :warning,
      detail: "one bin stands 25+ dB over its neighbours and baseline - possible CW carrier parked on your frequency",
      advice: "Shift a few kHz, use a narrower filter/notch, note the exact frequency and time for your log"})
  end

  defp narrowband_spike?(samples, base) do
    sorted = Enum.sort_by(samples, & &1.freq_hz)
    Enum.any?(Enum.with_index(sorted), fn {s, i} ->
      neighbours =
        [Enum.at(sorted, i - 1), Enum.at(sorted, i + 1)]
        |> Enum.reject(&is_nil/1)
        |> Enum.map(& &1.power_dbm)
      expected = Map.get(base.bins, s.freq_hz, base.noise_floor_dbm)
      neighbours != [] and s.power_dbm - Enum.max(neighbours) >= 25.0 and
        s.power_dbm - expected >= 25.0
    end)
  end

  defp add(list, true, alert), do: list ++ [alert]
  defp add(list, false, _alert), do: list
  defp severity(v, _warn, crit), do: if(v >= crit, do: :critical, else: :warning)
  defp fmt(x), do: :erlang.float_to_binary(x * 1.0, decimals: 1)
  defp mhz(hz), do: fmt(hz / 1_000_000)

  # ---------- input ----------
  @doc "Parse CSV rows: freq_hz,power_dbm[,t_ms]. Header line optional."
  def parse_csv(text) do
    text
    |> String.split("\n", trim: true)
    |> Enum.reject(&String.starts_with?(&1, "freq"))
    |> Enum.map(fn line ->
      case String.split(line, ",", trim: true) do
        [f, p] -> %{freq_hz: num(f), power_dbm: num(p), t_ms: 0}
        [f, p, t] -> %{freq_hz: num(f), power_dbm: num(p), t_ms: trunc(num(t))}
        _ -> nil
      end
    end)
    |> Enum.reject(&is_nil/1)
  end

  defp num(s) do
    case Float.parse(String.trim(s)) do
      {v, _} -> v
      :error -> 0.0
    end
  end

  # ---------- synthetic demo / selftest ----------
  def synthetic(kind) do
    base_freq = 7_027_000
    for i <- 0..59 do
      noise = -110 + :rand.uniform() * 4 - 2
      power =
        case kind do
          :quiet -> noise
          :jammed -> noise + 18
          :carrier -> if i == 30, do: -65.0, else: noise
          :overload -> if i == 30, do: -30.0, else: noise
        end
      %{freq_hz: base_freq + i * 100, power_dbm: power, t_ms: i * 10}
    end
  end

  def selftest do
    :rand.seed(:exsss, {7, 7, 7})
    base = baseline(synthetic(:quiet))
    checks = [
      {"quiet spectrum raises no alert", analyze(synthetic(:quiet), base) == []},
      {"broadband jamming detected",
       Enum.any?(analyze(synthetic(:jammed), base), &(&1.kind == :broadband_noise_rise))},
      {"parked carrier detected",
       Enum.any?(analyze(synthetic(:carrier), base), &(&1.kind == :narrowband_carrier))},
      {"overload risk detected",
       Enum.any?(analyze(synthetic(:overload), base), &(&1.kind == :receiver_overload_risk))},
      {"csv parses", length(parse_csv("freq_hz,power_dbm\n7027000,-100\n7027100,-99\n")) == 2},
      {"baseline learns noise floor", base.noise_floor_dbm < -100}
    ]
    Enum.each(checks, fn {name, ok} -> IO.puts("#{if ok, do: "PASS", else: "FAIL"}  #{name}") end)
    passed = Enum.count(checks, &elem(&1, 1))
    IO.puts("selftest #{passed}/#{length(checks)} PASS")
    if passed != length(checks), do: System.halt(1)
  end

  def demo do
    :rand.seed(:exsss, {7, 7, 7})
    base = baseline(synthetic(:quiet))
    IO.puts("Baseline noise floor: #{fmt(base.noise_floor_dbm)} dBm over #{base.sample_count} bins (40m, 7027 kHz)")
    for kind <- [:quiet, :jammed, :carrier, :overload] do
      alerts = analyze(synthetic(kind), base)
      IO.puts("\n== #{kind} ==")
      if alerts == [], do: IO.puts("  no alerts - spectrum normal")
      Enum.each(alerts, fn a ->
        IO.puts("  [#{a.severity}] #{a.kind}: #{a.detail}")
        IO.puts("    defence: #{a.advice}")
      end)
    end
  end
end

defmodule RadioShield.CLI do
  def main(argv) do
    case argv do
      ["selftest"] -> RadioShield.selftest()
      ["demo"] -> RadioShield.demo()
      ["analyze", baseline_csv, live_csv] ->
        base = baseline_csv |> File.read!() |> RadioShield.parse_csv() |> RadioShield.baseline()
        alerts = live_csv |> File.read!() |> RadioShield.parse_csv() |> RadioShield.analyze(base)
        if alerts == [] do
          IO.puts("no alerts - spectrum matches baseline")
        else
          Enum.each(alerts, fn a ->
            IO.puts("[#{a.severity}] #{a.kind}: #{a.detail}")
            IO.puts("  defence: #{a.advice}")
          end)
        end
      _ ->
        IO.puts("""
        Radio Shield - defensive RF anomaly detector (receive-only)
        Usage:
          elixir radio_shield.ex selftest
          elixir radio_shield.ex demo
          elixir radio_shield.ex analyze baseline.csv live.csv
        CSV format: freq_hz,power_dbm[,t_ms]
        """)
    end
  end
end

RadioShield.CLI.main(System.argv())
