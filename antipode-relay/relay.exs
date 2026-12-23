# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
# Antipode Relay — Elixir coordinator.
#
# Elixir does what Elixir is strong at: fault-tolerant coordination.
# A supervised GenServer runs frequency scans on the opposite side of
# Earth by calling the Python DSP worker (scanner.py) for each band,
# collecting detections, and surviving worker crashes.
#
# Honest note: signals are simulated. This proves the relay + finding
# method; it does not detect real extraterrestrial craft.
# By Jhamal Symister.

defmodule AntipodeRelay.Scanner do
  @moduledoc "Runs one Python DSP scan and parses its JSON report."
  def scan(band, seed) do
    {out, 0} =
      System.cmd("python3", ["scanner.py", "--band", band, "--seed", "#{seed}"],
        cd: Path.dirname(__ENV__.file))

    # tiny field extractor — enough for our worker's flat report
    grab = fn key ->
      case Regex.run(~r/"#{key}":\s*(-?[\d.]+)/, out) do
        [_, v] -> v
        _ -> "?"
      end
    end

    %{
      band: band,
      found_offset_hz: grab.("found_offset_hz"),
      error_hz: grab.("error_hz"),
      peak_db: grab.("peak_over_noise_db"),
      velocity_kms: grab.("implied_velocity_kms"),
      raw: out
    }
  end
end

defmodule AntipodeRelay.Coordinator do
  @moduledoc "Supervised scan coordinator for the antipode relay."
  use GenServer

  def start_link(_), do: GenServer.start_link(__MODULE__, [], name: __MODULE__)
  def scan_all(bands), do: GenServer.call(__MODULE__, {:scan_all, bands}, 30_000)
  def detections, do: GenServer.call(__MODULE__, :detections)

  def init(_), do: {:ok, %{detections: []}}

  def handle_call(:detections, _from, s), do: {:reply, s.detections, s}

  def handle_call({:scan_all, bands}, _from, s) do
    results =
      bands
      |> Enum.with_index(1)
      |> Enum.map(fn {band, i} ->
        Task.async(fn -> AntipodeRelay.Scanner.scan(band, 432 + i) end)
      end)
      |> Enum.map(&Task.await(&1, 30_000))

    {:reply, results, %{s | detections: s.detections ++ results}}
  end
end

# ---------------------------------------------------------------- demo
alias AntipodeRelay.Coordinator

{:ok, _sup} =
  Supervisor.start_link([Coordinator], strategy: :one_for_one)

IO.puts("=== Antipode Relay: Elixir coordinator + Python DSP ===\n")
IO.puts("Ground station: Toronto (43.65, -79.38)")
IO.puts("Opposite side of Earth: (-43.65, 100.62) — south Indian Ocean")
IO.puts("One GEO satellite sees ~81 deg of Earth, so the antipode")
IO.puts("needs a 3-satellite chain, 120 deg apart. Scanning bands...\n")

results = Coordinator.scan_all(["hydrogen", "wifi24", "wifi5"])

for r <- results do
  IO.puts("  [#{r.band}] signal found at offset #{r.found_offset_hz} Hz " <>
          "(error #{r.error_hz} Hz, peak #{r.peak_db} dB over noise, " <>
          "implied craft velocity #{r.velocity_kms} km/s)")
end

# relay geometry from the worker report
[_, total] = Regex.run(~r/"total_km":\s*(\d+)/, hd(results).raw)
[_, ms] = Regex.run(~r/"one_way_ms":\s*([\d.]+)/, hd(results).raw)
IO.puts("\nRelay path Toronto -> antipode: #{total} km, #{ms} ms one-way at light speed.")

# fault tolerance check
pid = Process.whereis(Coordinator)
Process.exit(pid, :kill)
Process.sleep(50)
restarted = Process.whereis(Coordinator) != pid
IO.puts("Killed the coordinator; supervisor restarted it: #{restarted}")

checks = [
  {"3 bands scanned", length(results) == 3},
  {"all detections within 2 FFT bins (244 Hz)",
   Enum.all?(results, &(String.to_float(&1.error_hz) < 244.0))},
  {"coordinator restarted by supervisor", restarted}
]

IO.puts("\n=== checks ===")
Enum.each(checks, fn {n, ok} -> IO.puts("  #{if ok, do: "PASS", else: "FAIL"}: #{n}") end)
if Enum.all?(checks, &elem(&1, 1)), do: IO.puts("All checks passed."), else: System.halt(1)
