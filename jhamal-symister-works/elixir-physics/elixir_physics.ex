# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# Elixir Physics — Space Research Lab
# Drawn by Jhamal Symister, Ajax
#
# A legal, public-constants physics calculator in pure Elixir stdlib.
# Orbital mechanics, photon energy, radio link budget, Doppler, gravity,
# and the rocket equation — RESEARCH / education grade.
#
# Honesty labels:
#   REAL     — established physics equations and public constants (CODATA/IAU)
#   RESEARCH — simplified models (circular orbits, free-space loss only)
# This is a calculator, not flight software. No uplink, no transmission,
# no satellite control. Verify mission numbers with proper tools/engineers.
#
# Licence: GPL-2.0-or-later. Original code; physics belongs to everyone.
#
# Run:
#   elixir elixir_physics.ex geo
#   elixir elixir_physics.ex orbit --alt-km 420
#   elixir elixir_physics.ex kepler --a-km 42164
#   elixir elixir_physics.ex photon --nm 1550
#   elixir elixir_physics.ex link --freq-ghz 12 --distance-km 37839 --tx-dbw 10 --gt 40 --gr 40
#   elixir elixir_physics.ex doppler --freq-mhz 437.8 --velocity-km-s 7.66
#   elixir elixir_physics.ex gravity --alt-km 420
#   elixir elixir_physics.ex rocket --isp 300 --mass-ratio 4
#   elixir elixir_physics.ex selftest

defmodule ElixirPhysics do
  @moduledoc """
  Space physics research lab. Drawn by Jhamal Symister, Ajax.
  REAL equations + public constants; RESEARCH-grade simplified models.
  """

  # ---- Public constants (CODATA / IAU / exact SI definitions) ----
  @g_const 6.67430e-11        # gravitational constant, m^3 kg^-1 s^-2 (CODATA 2018)
  @mu_earth 3.986004418e14    # Earth gravitational parameter GM, m^3/s^2 (IAU)
  @c 299_792_458.0            # speed of light, m/s (exact, SI)
  @h 6.62607015e-34           # Planck constant, J*s (exact, SI)
  @ev_joule 1.602176634e-19   # joules per electronvolt (exact, SI)
  @earth_radius_m 6_371_000.0 # mean Earth radius, m
  @g0 9.80665                 # standard gravity, m/s^2 (exact, defined)
  @geo_radius_m 42_164_000.0  # geostationary orbit radius from Earth centre, m

  def constants do
    %{
      g: @g_const, mu_earth: @mu_earth, c: @c, h: @h,
      ev_joule: @ev_joule, earth_radius_m: @earth_radius_m,
      g0: @g0, geo_radius_m: @geo_radius_m
    }
  end

  # ---- Orbital mechanics (circular orbit model — RESEARCH) ----

  @doc "Orbital period (s) for semi-major axis a_m: Kepler's third law T = 2*pi*sqrt(a^3/mu)."
  def period_s(a_m, mu \\ @mu_earth), do: 2 * :math.pi() * :math.sqrt(:math.pow(a_m, 3) / mu)

  @doc "Circular orbit velocity (m/s) at radius r_m: v = sqrt(mu/r)."
  def circular_velocity_ms(r_m, mu \\ @mu_earth), do: :math.sqrt(mu / r_m)

  @doc "Escape velocity (m/s) at radius r_m: v = sqrt(2*mu/r)."
  def escape_velocity_ms(r_m, mu \\ @mu_earth), do: :math.sqrt(2 * mu / r_m)

  @doc "Full circular-orbit report for an altitude above mean Earth radius."
  def orbit(alt_km) do
    r_m = @earth_radius_m + alt_km * 1000.0
    v = circular_velocity_ms(r_m)
    t = period_s(r_m)

    %{
      altitude_km: alt_km,
      radius_km: r_m / 1000.0,
      velocity_km_s: v / 1000.0,
      velocity_km_h: v * 3.6,
      period_s: t,
      period_min: t / 60.0,
      escape_km_s: escape_velocity_ms(r_m) / 1000.0,
      gravity_ms2: gravity_at_radius(r_m),
      one_way_light_ms: alt_km * 1000.0 / @c * 1000.0
    }
  end

  @doc "Geostationary orbit report (sidereal day, equatorial)."
  def geo do
    r = @geo_radius_m
    v = circular_velocity_ms(r)
    t = period_s(r)

    %{
      radius_km: r / 1000.0,
      altitude_km: (r - 6_378_137.0) / 1000.0,
      velocity_km_s: v / 1000.0,
      period_s: t,
      period_h: t / 3600.0,
      one_way_light_ms: (r - @earth_radius_m) / @c * 1000.0,
      note: "RESEARCH: circular equatorial model; real GEO needs station-keeping"
    }
  end

  # ---- Gravity ----

  @doc "Gravitational acceleration (m/s^2) at radius r_m from Earth centre: g = mu/r^2."
  def gravity_at_radius(r_m), do: @mu_earth / (r_m * r_m)

  @doc "Gravitational acceleration at altitude km."
  def gravity_at_alt_km(alt_km), do: gravity_at_radius(@earth_radius_m + alt_km * 1000.0)

  @doc "Newton gravitation force (N) between two masses: F = G*m1*m2/r^2."
  def gravitation_force_n(m1_kg, m2_kg, r_m), do: @g_const * m1_kg * m2_kg / (r_m * r_m)

  # ---- Photon energy ----

  @doc "Photon energy from wavelength nm: E = h*c/lambda. Returns joules, eV, frequency."
  def photon_nm(nm) do
    lambda_m = nm * 1.0e-9
    e_j = @h * @c / lambda_m

    %{
      wavelength_nm: nm,
      energy_j: e_j,
      energy_ev: e_j / @ev_joule,
      frequency_hz: @c / lambda_m,
      frequency_thz: @c / lambda_m / 1.0e12,
      momentum_kg_ms: @h / lambda_m,
      band: band(nm)
    }
  end

  @doc "Photon wavelength (nm) from energy in eV."
  def photon_ev(ev), do: @h * @c / (ev * @ev_joule) * 1.0e9

  defp band(nm) do
    cond do
      nm < 0.01 -> "gamma ray"
      nm < 10 -> "X-ray"
      nm < 400 -> "ultraviolet"
      nm < 700 -> "visible"
      nm < 1_000_000 -> "infrared"
      true -> "radio/microwave"
    end
  end

  # ---- Radio link budget (free-space model — RESEARCH) ----

  @doc "Free-space path loss (dB): FSPL = 20*log10(4*pi*d*f/c)."
  def fspl_db(distance_m, freq_hz) do
    20 * :math.log10(4 * :math.pi() * distance_m * freq_hz / @c)
  end

  @doc """
  Link budget: received power Pr = Pt + Gt + Gr - FSPL (all dB/dBW).
  Free-space only — no atmosphere, rain, pointing or polarization losses.
  """
  def link(freq_ghz, distance_km, tx_dbw, gt_dbi, gr_dbi) do
    fspl = fspl_db(distance_km * 1000.0, freq_ghz * 1.0e9)
    pr_dbw = tx_dbw + gt_dbi + gr_dbi - fspl

    %{
      freq_ghz: freq_ghz,
      distance_km: distance_km,
      fspl_db: fspl,
      tx_dbw: tx_dbw,
      gt_dbi: gt_dbi,
      gr_dbi: gr_dbi,
      rx_dbw: pr_dbw,
      rx_dbm: pr_dbw + 30.0,
      one_way_light_ms: distance_km * 1000.0 / @c * 1000.0,
      note: "RESEARCH: free-space loss only; add atmosphere/rain/pointing margins for real links"
    }
  end

  # ---- Doppler ----

  @doc """
  Non-relativistic Doppler shift. Positive velocity = approaching (frequency rises).
  delta_f = f * v / c.
  """
  def doppler(freq_hz, velocity_ms) do
    shift = freq_hz * velocity_ms / @c

    %{
      freq_hz: freq_hz,
      velocity_km_s: velocity_ms / 1000.0,
      shift_hz: shift,
      received_hz: freq_hz + shift,
      note: "RESEARCH: non-relativistic approximation, fine below ~0.01c"
    }
  end

  # ---- Rocket equation ----

  @doc "Tsiolkovsky: delta-v = Isp * g0 * ln(mass_ratio). Returns m/s."
  def rocket_delta_v_ms(isp_s, mass_ratio), do: isp_s * @g0 * :math.log(mass_ratio)

  @doc "Mass ratio needed for a delta-v at given Isp: exp(dv / (Isp*g0))."
  def rocket_mass_ratio(isp_s, delta_v_ms), do: :math.exp(delta_v_ms / (isp_s * @g0))

  # ---- Selftest: hand-verified reference values ----

  def selftest do
    geo = geo()
    iss = orbit(420)
    p1550 = photon_nm(1550)
    p850 = photon_nm(850)
    # FSPL hand check: 12 GHz, 37,839 km (Ajax->GOES-19 slant) ~ 205.6 dB
    fspl = fspl_db(37_839_000.0, 12.0e9)
    # Doppler hand check: 437.8 MHz at 7.66 km/s approaching ~ +11,186 Hz
    dop = doppler(437.8e6, 7660.0)
    # Rocket hand check: Isp 300 s, ratio 4 -> 300*9.80665*ln4 = 4,078 m/s
    dv = rocket_delta_v_ms(300, 4)
    # Gravity hand check: surface ~9.82 m/s^2 (mean radius), ISS alt ~8.64
    g_surface = gravity_at_alt_km(0)
    g_iss = gravity_at_alt_km(420)

    checks = [
      {"GEO period ~86,164 s (sidereal day)", abs(geo.period_s - 86_164) < 30, geo.period_s},
      {"GEO velocity ~3.075 km/s", abs(geo.velocity_km_s - 3.075) < 0.01, geo.velocity_km_s},
      {"ISS (420 km) velocity ~7.66 km/s", abs(iss.velocity_km_s - 7.66) < 0.02, iss.velocity_km_s},
      {"ISS period ~92.8 min", abs(iss.period_min - 92.8) < 0.5, iss.period_min},
      {"Photon 1550 nm ~0.80 eV", abs(p1550.energy_ev - 0.80) < 0.01, p1550.energy_ev},
      {"Photon 850 nm ~1.46 eV", abs(p850.energy_ev - 1.46) < 0.01, p850.energy_ev},
      {"photon_ev round-trip 0.80 eV ~1550 nm", abs(photon_ev(0.7999) - 1550) < 2, photon_ev(0.7999)},
      {"FSPL 12 GHz / 37,839 km ~205.6 dB", abs(fspl - 205.6) < 0.5, fspl},
      {"Doppler 437.8 MHz @7.66 km/s ~+11,186 Hz", abs(dop.shift_hz - 11_186) < 30, dop.shift_hz},
      {"Rocket Isp300 ratio4 dv ~4,078 m/s", abs(dv - 4_078) < 5, dv},
      {"Gravity surface ~9.82 m/s^2", abs(g_surface - 9.82) < 0.05, g_surface},
      {"Gravity ISS alt ~8.64 m/s^2", abs(g_iss - 8.64) < 0.05, g_iss},
      {"Escape velocity surface ~11.19 km/s",
       abs(escape_velocity_ms(@earth_radius_m) / 1000 - 11.19) < 0.05,
       escape_velocity_ms(@earth_radius_m) / 1000}
    ]

    Enum.each(checks, fn {name, ok, val} ->
      IO.puts("#{if ok, do: "PASS", else: "FAIL"}  #{name}  [#{Float.round(val * 1.0, 4)}]")
    end)

    passed = Enum.count(checks, fn {_, ok, _} -> ok end)
    IO.puts("selftest: #{passed}/#{length(checks)} PASS")
    if passed == length(checks), do: 0, else: 1
  end

  # ---- CLI ----

  defp banner do
    IO.puts("""
    Elixir Physics — Space Research Lab
    Drawn by Jhamal Symister, Ajax
    REAL equations + public constants · RESEARCH-grade simplified models
    Calculator only — not flight software, no uplink/transmission.
    """)
  end

  defp fmt(map) do
    map
    |> Enum.sort()
    |> Enum.each(fn
      {k, v} when is_float(v) and (abs(v) < 0.001 or abs(v) > 1.0e9) and v != 0.0 ->
        IO.puts("  #{k}: #{:io_lib.format(~c"~.4e", [v])}")

      {k, v} when is_float(v) ->
        IO.puts("  #{k}: #{Float.round(v, 4)}")
      {k, v} -> IO.puts("  #{k}: #{v}")
    end)
  end

  defp opt(args, name, default) do
    case Enum.find_index(args, &(&1 == name)) do
      nil -> default
      i -> args |> Enum.at(i + 1, "#{default}") |> parse_num(default)
    end
  end

  defp parse_num(s, default) do
    case Float.parse(s) do
      {n, _} -> n
      :error -> default
    end
  end

  def main(argv) do
    banner()

    case argv do
      ["geo" | _] ->
        IO.puts("Geostationary orbit (RESEARCH circular model):")
        fmt(geo())

      ["orbit" | rest] ->
        alt = opt(rest, "--alt-km", 420.0)
        IO.puts("Circular orbit at #{alt} km altitude (RESEARCH):")
        fmt(orbit(alt))

      ["kepler" | rest] ->
        a_km = opt(rest, "--a-km", 42_164.0)
        t = period_s(a_km * 1000.0)
        IO.puts("Kepler period for a = #{a_km} km: #{Float.round(t, 1)} s (#{Float.round(t / 3600, 3)} h)")

      ["photon" | rest] ->
        nm = opt(rest, "--nm", 1550.0)
        IO.puts("Photon at #{nm} nm (REAL E = hc/lambda):")
        fmt(photon_nm(nm))

      ["link" | rest] ->
        IO.puts("Link budget (RESEARCH free-space):")

        fmt(
          link(
            opt(rest, "--freq-ghz", 12.0),
            opt(rest, "--distance-km", 37_839.0),
            opt(rest, "--tx-dbw", 10.0),
            opt(rest, "--gt", 40.0),
            opt(rest, "--gr", 40.0)
          )
        )

      ["doppler" | rest] ->
        freq_mhz = opt(rest, "--freq-mhz", 437.8)
        vel = opt(rest, "--velocity-km-s", 7.66)
        IO.puts("Doppler (positive velocity = approaching):")
        fmt(doppler(freq_mhz * 1.0e6, vel * 1000.0))

      ["gravity" | rest] ->
        alt = opt(rest, "--alt-km", 0.0)
        IO.puts("Gravity at #{alt} km: #{Float.round(gravity_at_alt_km(alt), 4)} m/s^2")

      ["rocket" | rest] ->
        isp = opt(rest, "--isp", 300.0)
        ratio = opt(rest, "--mass-ratio", 4.0)
        dv = rocket_delta_v_ms(isp, ratio)
        IO.puts("Rocket equation: Isp #{isp} s, mass ratio #{ratio}")
        IO.puts("  delta-v: #{Float.round(dv, 1)} m/s (#{Float.round(dv / 1000, 3)} km/s)")

      ["selftest" | _] ->
        System.halt(selftest())

      _ ->
        IO.puts("""
        Commands:
          geo
          orbit   --alt-km 420
          kepler  --a-km 42164
          photon  --nm 1550
          link    --freq-ghz 12 --distance-km 37839 --tx-dbw 10 --gt 40 --gr 40
          doppler --freq-mhz 437.8 --velocity-km-s 7.66
          gravity --alt-km 420
          rocket  --isp 300 --mass-ratio 4
          selftest
        """)
    end
  end
end

ElixirPhysics.main(System.argv())
