# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

defmodule GeoSatPhoto.CLI do
  @banner """
  geo-sat-photo-elixir -- GEO satellite photos, legally and safely
  Drawn by Jhamal Symister, jhamalsymister@gmail.com, 365-885-9347, Ajax
  LEGAL: public NOAA open data only (STAR imagery + AWS noaa-goes19 bucket,
  anonymous HTTPS, no key). No uplink, no transmission, no satellite access.
  Poll minutes apart. Credit NOAA/NESDIS for imagery.
  """
  def main(argv) do
    IO.puts(@banner)
    case argv do
      ["capture" | rest] -> capture(rest)
      ["watch" | rest] -> watch(rest)
      ["latest" | _] -> latest()
      ["selftest" | _] -> selftest()
      _ -> IO.puts("usage: geo_sat_photo capture|watch|latest|selftest [--sat goes19] [--product fulldisk|conus|greatlakes] [--band geocolor|2|13] [--size 1808x1808.jpg] [--out captures] [--interval 600]")
    end
  end

  defp opts(rest) do
    {o, _, _} = OptionParser.parse(rest, strict: [sat: :string, product: :string, band: :string,
      out: :string, size: :string, interval: :integer])
    o
  end

  defp capture(rest) do
    case GeoSatPhoto.capture(opts(rest)) do
      {:ok, m} -> IO.puts("captured #{m.path} (#{m.bytes} bytes, sha256 #{String.slice(m.sha256, 0, 16)}...)\nsource #{m.source_url}\nmetadata #{m.path}.json")
      {:error, e} -> IO.puts("capture failed: #{inspect(e, limit: 5, printable_limit: 200)}"); System.halt(1)
    end
  end

  defp watch(rest) do
    o = opts(rest)
    interval = max(Keyword.get(o, :interval, 600), 60)
    IO.puts("watching every #{interval}s (min 60s, respect NOAA rate limits); Ctrl-C to stop")
    watch_loop(o, interval, MapSet.new())
  end
  defp watch_loop(o, interval, seen) do
    seen = case GeoSatPhoto.capture(o) do
      {:ok, m} ->
        if MapSet.member?(seen, m.sha256) do
          File.rm(m.path); File.rm(m.path <> ".json")
          IO.puts("#{m.captured_at_utc} unchanged, deduped")
          seen
        else
          IO.puts("#{m.captured_at_utc} new photo #{m.path} (#{m.bytes} bytes)")
          MapSet.put(seen, m.sha256)
        end
      {:error, e} -> IO.puts("capture failed: #{inspect(e, limit: 5, printable_limit: 200)} (retrying next interval)"); seen
    end
    Process.sleep(interval * 1000)
    watch_loop(o, interval, seen)
  end

  defp latest do
    case GeoSatPhoto.list_s3() do
      {:ok, keys} -> Enum.each(keys, &IO.puts/1)
      {:error, e} -> IO.puts("list failed: #{inspect(e, limit: 5, printable_limit: 200)}"); System.halt(1)
    end
  end

  defp selftest do
    checks = [
      {"STAR fulldisk URL", GeoSatPhoto.star_url("goes19", "fulldisk", "geocolor") ==
        "https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/latest.jpg"},
      {"STAR conus size URL", GeoSatPhoto.star_url("goes19", "conus", "geocolor", "2500x1500.jpg") ==
        "https://cdn.star.nesdis.noaa.gov/GOES19/ABI/CONUS/GEOCOLOR/2500x1500.jpg"},
      {"STAR greatlakes URL", GeoSatPhoto.star_url("goes19", "greatlakes", "geocolor") ==
        "https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/cgl/GEOCOLOR/latest.jpg"},
      {"JSON encode", String.contains?(GeoSatPhoto.json(%{a: 1, b: "x"}), ~s("a":1))},
      {"sha256 known vector", Base.encode16(:crypto.hash(:sha256, "abc"), case: :lower) ==
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}
    ]
    Enum.each(checks, fn {name, ok} -> IO.puts("#{if ok, do: "PASS", else: "FAIL"}  #{name}") end)
    passed = Enum.count(checks, &elem(&1, 1))
    IO.puts("selftest: #{passed}/#{length(checks)} passed (offline; run capture for live photo)")
    if passed < length(checks), do: System.halt(1)
  end
end
