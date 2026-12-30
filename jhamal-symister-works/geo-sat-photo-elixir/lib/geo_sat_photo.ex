# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

defmodule GeoSatPhoto do
  @moduledoc """
  Capture GEO satellite photos legally and safely from public open data.

  Legal route only: NOAA STAR public imagery (cdn.star.nesdis.noaa.gov) and
  NOAA Open Data on AWS (public bucket noaa-goes19, anonymous HTTPS, no key).
  No uplink, no transmission, no access to any satellite system. Poll minutes
  apart, cache locally, identify with a user-agent, credit NOAA.

  Drawn by Jhamal Symister, jhamalsymister@gmail.com, 365-885-9347, Ajax.
  """
  @ua ~c"geo-sat-photo-elixir/0.1 (Jhamal Symister; public NOAA open data)"
  @star "https://cdn.star.nesdis.noaa.gov"
  @s3 "https://noaa-goes19.s3.amazonaws.com"

  # Verified live 2026-12-27: GOES19/ABI/FD/GEOCOLOR/latest.jpg (10848x10848),
  # FD/GEOCOLOR/1808x1808.jpg, CONUS/GEOCOLOR/latest.jpg (5000x3000),
  # SECTOR/cgl/GEOCOLOR/latest.jpg (Great Lakes), S3 ABI-L2-MCMIPF listing.
  def star_url(sat, product, band, size \\ nil)
  def star_url(sat, product, "geocolor", size) do
    seg = case product do
      "fulldisk" -> "FD"
      "conus" -> "CONUS"
      "greatlakes" -> "SECTOR/cgl"
      _ -> raise ArgumentError, "product must be fulldisk|conus|greatlakes"
    end
    file = size || "latest.jpg"
    "#{@star}/#{sat_code(sat)}/ABI/#{seg}/GEOCOLOR/#{file}"
  end
  def star_url(_, _, band, _), do: raise(ArgumentError, "STAR photo band is geocolor; use band 2|13 for raw S3 NetCDF, got #{band}")

  def sat_code("goes19"), do: "GOES19"
  def sat_code("goes18"), do: "GOES18"
  def sat_code(other), do: raise(ArgumentError, "sat must be goes19|goes18, got #{other}")

  @doc "Latest raw ABI NetCDF key for a band from NOAA Open Data S3 (anonymous)."
  def latest_s3_key(band, now \\ DateTime.utc_now()) do
    chan = band |> to_string() |> String.pad_leading(2, "0")
    # ABI-L1b-RadF = full-disk radiance, M6C<band>; search this hour, then previous.
    Enum.find_value([now, DateTime.add(now, -3600)], fn t ->
      prefix = "ABI-L1b-RadF/#{t.year}/#{doy(t)}/#{pad(t.hour)}/"
      url = "#{@s3}/?list-type=2&prefix=#{prefix}&max-keys=1000"
      case http_get(url) do
        {:ok, body} ->
          keys = Regex.scan(~r/<Key>([^<]*M6C#{chan}_G19[^<]*)<\/Key>/, body) |> Enum.map(&Enum.at(&1, 1))
          List.last(Enum.sort(keys))
        _ -> nil
      end
    end) || {:error, :no_key_found}
  end

  def list_s3(prefix \\ "ABI-L2-MCMIPF/", max \\ 10) do
    now = DateTime.utc_now()
    p = "#{prefix}#{now.year}/#{doy(now)}/#{pad(now.hour)}/"
    case http_get("#{@s3}/?list-type=2&prefix=#{p}&max-keys=#{max}") do
      {:ok, body} -> {:ok, Regex.scan(~r/<Key>([^<]+)<\/Key>/, body) |> Enum.map(&Enum.at(&1, 1))}
      err -> err
    end
  end

  def http_get(url) do
    :inets.start(); :ssl.start()
    # Honour HTTPS_PROXY/https_proxy (lab networks, sandboxes); direct otherwise.
    with proxy when is_binary(proxy) <- System.get_env("HTTPS_PROXY") || System.get_env("https_proxy"),
         %URI{host: host, port: port} when is_binary(host) <- URI.parse(proxy) do
      :httpc.set_options([{:proxy, {{String.to_charlist(host), port || 3128}, []}},
                          {:https_proxy, {{String.to_charlist(host), port || 3128}, []}}])
    end
    opts = [ssl: [verify: :verify_peer, cacerts: :public_key.cacerts_get(),
                  customize_hostname_check: [match_fun: :public_key.pkix_verify_hostname_match_fun(:https)]],
            timeout: 120_000, connect_timeout: 30_000]
    case :httpc.request(:get, {String.to_charlist(url), [{~c"user-agent", @ua}]}, opts, [body_format: :binary]) do
      {:ok, {{_, 200, _}, _headers, body}} -> {:ok, body}
      {:ok, {{_, code, _}, _, _}} -> {:error, {:http, code, url}}
      {:error, reason} -> {:error, reason}
    end
  rescue e -> {:error, e}
  end

  @doc "Capture one photo/data file + metadata JSON. Returns {:ok, meta} | {:error, term}."
  def capture(opts) do
    sat = Keyword.get(opts, :sat, "goes19")
    product = Keyword.get(opts, :product, "fulldisk")
    band = Keyword.get(opts, :band, "geocolor") |> to_string()
    out = Keyword.get(opts, :out, "captures")
    size = Keyword.get(opts, :size)
    File.mkdir_p!(out)
    with {:ok, url, ext} <- source_url(sat, product, band, size),
         {:ok, body} <- http_get(url),
         :ok <- validate(body, ext) do
      now = DateTime.utc_now()
      stamp = Calendar.strftime(now, "%Y%m%dT%H%M%SZ")
      name = "#{sat}-#{product}-band#{band}-#{stamp}.#{ext}"
      path = Path.join(out, name)
      File.write!(path, body)
      meta = %{file: name, path: path, source_url: url, satellite: String.upcase(sat),
        product: product, band: band, captured_at_utc: DateTime.to_iso8601(now),
        bytes: byte_size(body), sha256: Base.encode16(:crypto.hash(:sha256, body), case: :lower),
        credit: "Imagery: NOAA/NESDIS STAR / NOAA Open Data (GOES). Public open data.",
        legal: "Downloaded from public NOAA open data. No uplink/transmission/satellite access."}
      File.write!(path <> ".json", json(meta))
      {:ok, meta}
    end
  end

  defp source_url(sat, product, "geocolor", size), do: {:ok, star_url(sat, product, "geocolor", size), "jpg"}
  defp source_url("goes19", _product, band, _size) when band in ["2", "13", "02"] do
    case latest_s3_key(band) do
      {:error, _} = e -> e
      key -> {:ok, "#{@s3}/#{key}", "nc"}
    end
  end
  defp source_url(_, _, band, _), do: {:error, {:unsupported_band, band}}

  defp validate(<<0xFF, 0xD8, _::binary>>, "jpg"), do: :ok
  defp validate(<<137, "PNG", _::binary>>, "png"), do: :ok
  defp validate(<<"CDF", _::binary>>, "nc"), do: :ok
  defp validate(<<0x89, "HDF", _::binary>>, "nc"), do: :ok
  defp validate(_, ext), do: {:error, {:invalid_magic, ext}}

  def json(map) do
    inner = map |> Enum.map(fn {k, v} -> ~s("#{k}":#{json_val(v)}) end) |> Enum.join(",\n  ")
    "{\n  " <> inner <> "\n}\n"
  end
  defp json_val(v) when is_integer(v), do: Integer.to_string(v)
  defp json_val(v), do: ~s("#{String.replace(to_string(v), "\"", "\\\"")}")

  defp doy(t), do: t |> DateTime.to_date() |> Date.day_of_year() |> pad3()
  defp pad(n), do: String.pad_leading(Integer.to_string(n), 2, "0")
  defp pad3(n), do: String.pad_leading(Integer.to_string(n), 3, "0")
end
