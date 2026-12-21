# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

#!/usr/bin/env elixir
# NaturalTelescope — a legal, receive-only "natural telescope" in Elixir.
#
# Idea: the Milky Way's neutral hydrogen (HI) is the telescope's signal.
# The 21 cm hydrogen line (1420.40575177 MHz) connects frequency to gas
# velocity (Doppler), and velocity to Galactic structure (rotation curve).
# This program:
#   1. Fetches a REAL HI spectrum for a sky position from the public
#      Bonn HI survey server (EBHIS Effelsberg 100 m / GASS Parkes 64 m /
#      LAB Dwingeloo 25 m data, HI4PI family). One polite request per run.
#   2. Measures the line: peak brightness, peak velocity, integrated
#      intensity, HI column density N_HI = 1.823e18 * integral(Tb dv).
#   3. Converts peak velocity to observed frequency today (Earth-motion
#      correction, approximate) — the frequency a receiver must tune to.
#   4. Estimates the gas distance with a flat Galactic rotation curve
#      (RESEARCH-level approximation; inner-Galaxy near/far ambiguity
#      reported when it applies).
#   5. --live mode: checks whether any public receiver is covering
#      1420 MHz right now (CAMRAS Dwingeloo live bands, SatNOGS recent
#      observations). Receive-only public data; nothing is transmitted.
#
# Honesty stamps:
#   REAL     — survey spectrum and measurements from it.
#   RESEARCH — rotation-curve distance, Earth-motion correction (approx).
#   CONCEPT  — the "natural telescope" framing (the Galaxy as the optics).
#
# Legality: receiving and analysing public radio-astronomy data is legal;
# no licence is needed to listen. The 1400-1427 MHz band is protected for
# radio astronomy — this code only receives, never transmits.
#
# Usage:
#   elixir natural_telescope.exs                 # Cassiopeia l=120 b=0
#   elixir natural_telescope.exs 80 0            # Cygnus X
#   elixir natural_telescope.exs --target anticentre
#   elixir natural_telescope.exs --live          # + live 1420 MHz check
#   elixir natural_telescope.exs --list-targets
#
# Requires Elixir/Erlang OTP with :inets and :ssl (standard install).

defmodule NaturalTelescope do
  @f0_mhz 1420.40575177
  @c_kms 299_792.458
  @r0_kpc 8.2
  @v0_kms 220.0
  @ua ~c"Muse Research (Jay Symister) jhamalsymister@muse.ai"
  @out_dir Path.expand("output", __DIR__)

  @targets %{
    "galactic-centre" => {0.0, 0.0, "Sagittarius A* direction"},
    "cygnus" => {80.0, 0.0, "Cygnus X star-forming complex"},
    "cassiopeia" => {120.0, 0.0, "Cassiopeia / Perseus arm"},
    "anticentre" => {180.0, 0.0, "Galactic anticentre (outer Galaxy)"},
    "ngp" => {0.0, 90.0, "North Galactic Pole (local gas only)"}
  }

  # ------------------------------------------------------------ HTTP utils
  defp http_get(url) do
    :inets.start()
    :ssl.start()
    setup_proxy()

    opts = [
      ssl: [verify: :verify_peer, cacerts: :public_key.cacerts_get(), depth: 3],
      autoredirect: true,
      timeout: 120_000
    ]

    case :httpc.request(:get, {String.to_charlist(url), [{~c"user-agent", @ua}]}, opts, []) do
      {:ok, {{_, 200, _}, _headers, body}} -> {:ok, to_string(body)}
      {:ok, {{_, code, _}, _, _}} -> {:error, "HTTP #{code} for #{url}"}
      {:error, :timeout} -> http_get_retry(url, opts)
      {:error, reason} -> {:error, inspect(reason)}
    end
  end

  defp http_get_retry(url, opts) do
    case :httpc.request(:get, {String.to_charlist(url), [{~c"user-agent", @ua}]}, opts, []) do
      {:ok, {{_, 200, _}, _headers, body}} -> {:ok, to_string(body)}
      {:ok, {{_, code, _}, _, _}} -> {:error, "HTTP #{code} for #{url}"}
      {:error, reason} -> {:error, inspect(reason)}
    end
  end

  # Honour HTTP(S)_PROXY env vars (some networks route via a proxy;
  # Erlang's httpc does not read them automatically).
  defp setup_proxy do
    proxy =
      System.get_env("HTTPS_PROXY") || System.get_env("https_proxy") ||
        System.get_env("HTTP_PROXY") || System.get_env("http_proxy")

    if proxy do
      uri = URI.parse(proxy)

      if uri.host && uri.port do
        host = String.to_charlist(uri.host)
        :httpc.set_options(proxy: {{host, uri.port}, []}, https_proxy: {{host, uri.port}, []})
      end
    end

    :ok
  end

  # ------------------------------------------------------- survey fetching
  defp fetch_profile(l, b, beam) do
    url =
      "https://www.astro.uni-bonn.de/hisurvey/AllSky_profiles/download.php" <>
        "?ral=#{fmt(l)}&decb=#{fmt(b)}&csys=0&beam=#{fmt(beam)}"

    case http_get(url) do
      {:ok, text} -> parse_profile(text)
      err -> err
    end
  end

  defp fmt(x), do: :erlang.float_to_binary(x * 1.0, decimals: 4)

  defp parse_profile(text) do
    lines = String.split(text, "\n")

    header_nh =
      lines
      |> Enum.drop_while(&(not String.contains?(&1, "EBHIS survey")))
      |> Enum.find(&String.contains?(&1, "within specified beam"))
      |> case do
        nil -> nil
        line -> parse_float(List.last(String.split(line)))
      end

    {ra_deg, dec_d} =
      case Enum.find(lines, &Regex.match?(~r/^%\s*-?\d+\.\d+ ;/, &1)) do
        nil ->
          {nil, nil}

        line ->
          parts =
            line
            |> String.trim_leading("%")
            |> String.split(";")
            |> Enum.map(&String.trim/1)

          # Server header: l ; b ; RA(deg) ; DEC(deg) ; NH
          case parts do
            [_, _, ra, dec | _] -> {parse_float(ra), parse_float(dec)}
            _ -> {nil, nil}
          end
      end

    points =
      lines
      |> Enum.drop_while(&(not String.contains?(&1, "datapoints")))
      |> Enum.drop(1)
      |> Enum.take_while(&(not String.starts_with?(&1, "%%")))
      |> Enum.map(fn line ->
        case String.split(line) do
          [v, tb] -> {parse_float(v), parse_float(tb)}
          _ -> nil
        end
      end)
      |> Enum.reject(&is_nil/1)

    if length(points) < 10 do
      {:error, "profile parse failed (#{length(points)} points)"}
    else
      {:ok, %{points: points, header_nh: header_nh, ra_deg: ra_deg, dec_d: dec_d}}
    end
  end

  defp parse_float(nil), do: nil

  defp parse_float(s) do
    case Float.parse(String.trim(s)) do
      {f, _} -> f
      :error -> nil
    end
  end

  # ------------------------------------------------------------- analysis
  defp analyse(points) do
    {v_peak, tb_peak} = Enum.max_by(points, fn {_v, tb} -> tb end)

    dv =
      case points do
        [{v1, _}, {v2, _} | _] -> abs(v2 - v1)
        _ -> 1.0
      end

    w_total = Enum.reduce(points, 0.0, fn {_v, tb}, acc -> acc + tb * dv end)

    w_pos =
      Enum.reduce(points, 0.0, fn {_v, tb}, acc -> acc + max(tb, 0.0) * dv end)

    %{
      v_peak: v_peak,
      tb_peak: tb_peak,
      dv: dv,
      w_total: w_total,
      w_pos: w_pos,
      n_hi: 1.823e18 * w_pos,
      n_points: length(points),
      v_min: points |> List.first() |> elem(0),
      v_max: points |> List.last() |> elem(0)
    }
  end

  # Relativistic Doppler: observed frequency for gas receding at v (km/s).
  defp freq_for_velocity(v_kms) do
    beta = v_kms / @c_kms
    @f0_mhz * :math.sqrt((1 - beta) / (1 + beta))
  end

  # Approximate Earth orbital velocity projected toward the target.
  # Uses the profile's RA/Dec (J2000) -> ecliptic longitude/latitude.
  defp earth_projection_kms(ra_deg, dec_d) do
    if is_nil(ra_deg) or is_nil(dec_d) do
      0.0
    else
      ra = ra_deg * :math.pi() / 180
      dec = dec_d * :math.pi() / 180
      eps = 23.4393 * :math.pi() / 180

      lam_t =
        :math.atan2(
          :math.sin(ra) * :math.cos(eps) + :math.tan(dec) * :math.sin(eps),
          :math.cos(ra)
        )

      beta_t =
        :math.asin(
          :math.sin(dec) * :math.cos(eps) - :math.cos(dec) * :math.sin(eps) * :math.sin(ra)
        )

      # Days since J2000.0 (approx) and Sun's apparent ecliptic longitude.
      now = DateTime.utc_now()
      j2000 = ~U[2000-01-01 12:00:00Z]
      n = DateTime.diff(now, j2000, :second) / 86_400
      lam_sun = (280.460 + 0.9856474 * n) * :math.pi() / 180

      # Earth's orbital velocity points toward ecliptic longitude
      # lam_sun - 90 deg; project onto the target direction.
      29.78 * :math.cos(beta_t) * :math.cos(lam_t - (lam_sun - :math.pi() / 2))
    end
  end

  # Flat rotation curve distance estimate (RESEARCH).
  # v_lsr = V0 * (R0/R - 1) * sin(l) * cos(b)  =>  solve R, then geometry.
  defp distance_estimate(l_deg, b_deg, v_kms) do
    l = l_deg * :math.pi() / 180
    b = b_deg * :math.pi() / 180
    s = :math.sin(l) * :math.cos(b)

    cond do
      abs(s) < 0.05 ->
        {:local, "line of sight near centre/anticentre/pole: velocity gives no distance"}

      true ->
        r = @r0_kpc / (1 + v_kms / (@v0_kms * s))

        if r <= 0 do
          {:local, "velocity implies local gas (no rotation-curve solution)"}
        else
          # R^2 = R0^2 + d^2 - 2 R0 d cos(l) cos(b)  (approx, b small)
          c = :math.cos(l) * :math.cos(b)
          disc = (@r0_kpc * c) ** 2 - (@r0_kpc ** 2 - r ** 2)

          cond do
            disc < 0 ->
              {:local, "no geometric solution: treat as local gas"}

            r > @r0_kpc ->
              d = @r0_kpc * c + :math.sqrt(disc)
              {:outer, r, d}

            true ->
              d_near = @r0_kpc * c - :math.sqrt(disc)
              d_far = @r0_kpc * c + :math.sqrt(disc)
              {:inner, r, d_near, d_far}
          end
        end
    end
  end

  # ------------------------------------------------------------ live check
  defp live_check do
    camras =
      case http_get("http://websdr.camras.nl:8901/tmp/bandinfo.js") do
        {:ok, js} ->
          bands =
            Regex.scan(~r/centerfreq:\s*([\d.]+),\s*samplerate:\s*([\d.]+).*?name:\s*'([^']+)'/s, js)
            |> Enum.map(fn [_, c, s, n] ->
              c = parse_float(c)
              s = parse_float(s)
              {n, (c - s / 2) / 1000, (c + s / 2) / 1000}
            end)

          hit = Enum.find(bands, fn {_n, lo, hi} -> lo <= @f0_mhz and @f0_mhz <= hi end)
          top = bands |> Enum.map(&elem(&1, 2)) |> Enum.max(fn -> 0 end)

          if hit do
            "CAMRAS Dwingeloo: LIVE band covers 1420 MHz (#{inspect(hit)})"
          else
            "CAMRAS Dwingeloo: no live 1420 MHz band (#{length(bands)} bands, top #{Float.round(top, 1)} MHz)"
          end

        {:error, e} ->
          "CAMRAS check failed: #{e}"
      end

    satnogs =
      case http_get(
             "https://network.satnogs.org/api/observations/?format=json&status=good&vetted_status=good"
           ) do
        {:ok, _json} ->
          "SatNOGS: recent vetted observations fetched; 1420 MHz HI coverage is rare on this satellite network (check per-station L-band capability)"

        {:error, e} ->
          "SatNOGS check failed: #{e}"
      end

    [camras, satnogs]
  end

  # --------------------------------------------------------------- output
  defp ascii_plot(points) do
    # Bin to ~60 columns across the velocity range, 12 rows tall.
    {vmin, _} = List.first(points)
    {vmax, _} = List.last(points)
    cols = 60
    rows = 12
    width = (vmax - vmin) / cols

    binned =
      Enum.map(0..(cols - 1), fn i ->
        lo = vmin + i * width
        hi = lo + width

        vals =
          points
          |> Enum.filter(fn {v, _} -> v >= lo and v < hi end)
          |> Enum.map(&elem(&1, 1))

        if vals == [], do: 0.0, else: Enum.max(vals)
      end)

    tmax = Enum.max(binned)

    plot =
      Enum.map(rows..1//-1, fn r ->
        level = tmax * r / rows

        "|" <>
          Enum.map_join(binned, "", fn v -> if v >= level, do: "#", else: " " end)
      end)

    plot ++
      [
        "+" <> String.duplicate("-", cols),
        "v_lsr #{Float.round(vmin, 0)} km/s" <>
          String.duplicate(" ", cols - 24) <> "#{Float.round(vmax, 0)} km/s   (peak Tb #{Float.round(tmax, 1)} K)"
      ]
  end

  defp run(l, b, beam, target_name, live?) do
    IO.puts("Natural Telescope — hydrogen line connection")
    IO.puts("Target: #{target_name}  l=#{l} b=#{b} beam=#{beam} deg")
    IO.puts("Fetching real HI spectrum from the Bonn HI survey server (EBHIS/GASS/LAB)...")

    case fetch_profile(l, b, beam) do
      {:error, e} ->
        IO.puts("FETCH FAILED: #{e}")
        IO.puts("No spectrum claimed. Check network and retry.")
        System.halt(1)

      {:ok, prof} ->
        a = analyse(prof.points)
        v_earth = earth_projection_kms(prof.ra_deg, prof.dec_d)
        v_topo = a.v_peak + v_earth
        f_lsr = freq_for_velocity(a.v_peak)
        f_today = freq_for_velocity(v_topo)
        dist = distance_estimate(l, b, a.v_peak)

        dist_text =
          case dist do
            {:outer, r, d} ->
              "R = #{Float.round(r, 2)} kpc, distance ≈ #{Float.round(d, 2)} kpc (outer Galaxy, unique)"

            {:inner, r, dn, df} ->
              "R = #{Float.round(r, 2)} kpc, distance ≈ #{Float.round(dn, 2)} kpc (near) or #{Float.round(df, 2)} kpc (far) — inner-Galaxy ambiguity"

            {:local, why} ->
              "local gas — #{why}"
          end

        live_lines = if live?, do: live_check(), else: []

        plot = ascii_plot(prof.points)

        report = """
        # Natural Telescope — hydrogen line report

        Target: #{target_name} (Galactic l=#{l}, b=#{b}, beam #{beam} deg)
        Rest frequency: #{@f0_mhz} MHz (21 cm HI line)

        ## REAL — measured from the survey spectrum
        - Source: Bonn HI survey server profile (EBHIS 100 m Effelsberg /
          GASS 64 m Parkes / LAB 25 m Dwingeloo; HI4PI family).
        - Channels: #{a.n_points} (#{Float.round(a.v_min, 1)} to #{Float.round(a.v_max, 1)} km/s LSR, spacing #{Float.round(a.dv, 2)} km/s)
        - Peak brightness temperature: #{Float.round(a.tb_peak, 2)} K at v_lsr = #{Float.round(a.v_peak, 2)} km/s
        - Integrated intensity (positive channels): #{Float.round(a.w_pos, 1)} K km/s
        - HI column density N_HI = 1.823e18 x W = #{sci(a.n_hi)} cm^-2 (optically thin)
        - Survey header N_HI: #{if prof.header_nh, do: sci(prof.header_nh) <> " cm^-2", else: "not parsed"}
        - Line frequency at LSR peak: #{Float.round(f_lsr, 4)} MHz

        ## RESEARCH — derived (approximate)
        - Earth orbital projection toward target today: #{Float.round(v_earth, 2)} km/s
        - Topocentric peak velocity today: #{Float.round(v_topo, 2)} km/s
        - Tune a receiver to: #{Float.round(f_today, 4)} MHz (approx, for the line peak today)
        - Flat rotation curve (V0=220 km/s, R0=8.2 kpc): #{dist_text}

        ## CONCEPT — the natural telescope
        The Galaxy's hydrogen is the optics: frequency selects velocity,
        velocity selects a ring of gas at a Galactocentric radius, and
        scanning l maps the spiral structure. This program is the
        frequency-to-structure connector; the photons were collected by
        real 25-100 m telescopes whose survey data is public.
        #{if live_lines != [], do: "\n## Live 1420 MHz check\n" <> Enum.map_join(live_lines, "\n", &"- " <> &1), else: ""}

        ## Spectrum (ASCII, max-binned)
        ```
        #{Enum.join(plot, "\n")}
        ```

        Legality: receive-only analysis of public radio-astronomy data.
        1400-1427 MHz is a protected radio-astronomy band; nothing here
        transmits. Survey credit: HI4PI Collaboration (2016), A&A 594, A116;
        EBHIS/GASS/LAB via the Bonn HI survey server.
        """

        File.mkdir_p!(@out_dir)
        File.write!(Path.join(@out_dir, "natural_telescope_report.md"), report)

        csv =
          "v_lsr_kms,tb_k,freq_mhz\n" <>
            Enum.map_join(prof.points, "\n", fn {v, tb} ->
              "#{v},#{tb},#{Float.round(freq_for_velocity(v), 5)}"
            end)

        File.write!(Path.join(@out_dir, "hi_spectrum.csv"), csv)

        IO.puts("")
        IO.puts(Enum.join(plot, "\n"))
        IO.puts("")
        IO.puts("Peak: #{Float.round(a.tb_peak, 2)} K at #{Float.round(a.v_peak, 2)} km/s -> #{Float.round(f_lsr, 4)} MHz (LSR)")
        IO.puts("Tune today (approx): #{Float.round(f_today, 4)} MHz")
        IO.puts("N_HI: #{sci(a.n_hi)} cm^-2 | Distance: #{dist_text}")
        Enum.each(live_lines, &IO.puts(&1))
        IO.puts("Report: #{Path.join(@out_dir, "natural_telescope_report.md")}")
        IO.puts("Spectrum CSV: #{Path.join(@out_dir, "hi_spectrum.csv")}")
    end
  end

  defp sci(x) when is_number(x) and x != 0 do
    exp = floor(:math.log10(abs(x)))
    mant = x / :math.pow(10, exp)
    "#{Float.round(mant, 3)}e#{exp}"
  end

  defp sci(_), do: "n/a"

  # ----------------------------------------------------------------- main
  def main(argv) do
    cond do
      "--list-targets" in argv ->
        Enum.each(@targets, fn {k, {l, b, d}} -> IO.puts("#{k}: l=#{l} b=#{b} — #{d}") end)

      true ->
        live? = "--live" in argv
        argv = Enum.reject(argv, &(&1 == "--live"))

        {l, b, name} =
          case argv do
            ["--target", t] ->
              case @targets[t] do
                {l, b, d} -> {l, b, "#{t} (#{d})"}
                nil -> {120.0, 0.0, "cassiopeia (default; unknown target #{t})"}
              end

            [ls, bs] ->
              {parse_float(ls) || 120.0, parse_float(bs) || 0.0, "custom l=#{ls} b=#{bs}"}

            _ ->
              {120.0, 0.0, "cassiopeia (Cassiopeia / Perseus arm)"}
          end

        run(l, b, 0.2, name, live?)
    end
  end
end

NaturalTelescope.main(System.argv())
