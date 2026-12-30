# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

# Space Images — Vantage & Mateo collections
# Drawn by Jhamal Symister, Ajax
# Pure Elixir stdlib space-art generator. Writes real PNG files by hand
# (IHDR/IDAT/IEND chunks, :zlib compression, CRC32) — no dependencies.
#
# Usage:
#   elixir space_images.ex generate --collection vantage --style starfield --seed 42
#   elixir space_images.ex generate-all
#   elixir space_images.ex selftest
#
# Styles:
#   Vantage: starfield | geo-arcs | quantum-orbits
#   Mateo:   nebula-gold | deep-nebula | constellation
# Honest label: computer-generated art, not telescope/satellite photography.

defmodule SpaceImages do
  @w 900
  @h 1200

  @styles %{
    "vantage" => ["starfield", "geo-arcs", "quantum-orbits"],
    "mateo" => ["nebula-gold", "deep-nebula", "constellation"]
  }

  def styles, do: @styles

  # ---------- deterministic hash noise ----------
  defp hash(x, y, seed) do
    n = :erlang.phash2({x, y, seed}, 1_000_000)
    n / 1_000_000
  end

  defp smooth(t), do: t * t * (3 - 2 * t)

  defp value_noise(x, y, seed) do
    xi = floor(x); yi = floor(y)
    xf = x - xi; yf = y - yi
    a = hash(xi, yi, seed); b = hash(xi + 1, yi, seed)
    c = hash(xi, yi + 1, seed); d = hash(xi + 1, yi + 1, seed)
    u = smooth(xf); v = smooth(yf)
    a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  end

  defp fbm(x, y, seed) do
    value_noise(x, y, seed) * 0.55 +
      value_noise(x * 2.1, y * 2.1, seed + 7) * 0.28 +
      value_noise(x * 4.3, y * 4.3, seed + 13) * 0.17
  end

  defp clamp(v), do: v |> max(0) |> min(255) |> round()

  defp star(x, y, seed, density) do
    # grid-cell stars with soft falloff
    cell = 7
    cx = div(x, cell); cy = div(y, cell)
    if hash(cx, cy, seed + 99) < density do
      sx = cx * cell + hash(cx, cy, seed + 1) * cell
      sy = cy * cell + hash(cx, cy, seed + 2) * cell
      d2 = (x - sx) * (x - sx) + (y - sy) * (y - sy)
      bright = hash(cx, cy, seed + 3)
      :math.exp(-d2 / 2.2) * (0.35 + 0.65 * bright)
    else
      0.0
    end
  end

  # ---------- pixel painters: return {r,g,b} 0..255 ----------
  defp pixel("starfield", x, y, seed) do
    u = x / @w; v = y / @h
    neb = fbm(u * 3, v * 3, seed)
    s = star(x, y, seed, 0.16) + star(x, y, seed + 500, 0.05) * 1.4
    r = 4 + neb * 26 + s * 255
    g = 5 + neb * 20 + s * 235
    b = 14 + neb * 55 + s * 200
    {clamp(r), clamp(g), clamp(b)}
  end

  defp pixel("geo-arcs", x, y, seed) do
    u = x / @w; v = y / @h
    # Earth limb: circle centred below frame
    dx = u - 0.5; dy = v - 1.55
    dist = :math.sqrt(dx * dx + dy * dy)
    limb = :math.exp(-:math.pow((dist - 0.92) * 14, 2))
    atmo = :math.exp(-max(dist - 0.92, 0) * 9) * if(dist > 0.92, do: 1, else: 0.25)
    # GEO arc: ring of satellite dots above limb
    arc_r = 1.12
    arc = :math.exp(-:math.pow((dist - arc_r) * 60, 2)) * 0.8
    ang = :math.atan2(dy, dx)
    sats = :math.exp(-:math.pow((dist - arc_r) * 90, 2)) *
             :math.pow(max(:math.cos(ang * 24 + seed), 0), 40) * 2.2
    s = star(x, y, seed, 0.10)
    earth = if dist < 0.92, do: fbm(u * 6, v * 6, seed) * 40, else: 0
    r = 3 + limb * 240 + arc * 200 + sats * 255 + atmo * 40 + s * 230 + earth * 0.4
    g = 5 + limb * 190 + arc * 150 + sats * 210 + atmo * 80 + s * 220 + earth * 0.7
    b = 16 + limb * 90 + arc * 60 + sats * 120 + atmo * 170 + s * 200 + earth
    {clamp(r), clamp(g), clamp(b)}
  end

  defp pixel("quantum-orbits", x, y, seed) do
    u = x / @w - 0.5; v = (y / @h - 0.5) * (@h / @w)
    glow = 0.0
    glow =
      Enum.reduce([0.16, 0.26, 0.37, 0.48], glow, fn rad, acc ->
        Enum.reduce([0.0, 1.05, 2.09], acc, fn rot, acc2 ->
          # rotated ellipse distance approximation
          ca = :math.cos(rot); sa = :math.sin(rot)
          ex = (u * ca - v * sa) / rad
          ey = (u * sa + v * ca) / (rad * 0.38)
          d = abs(:math.sqrt(ex * ex + ey * ey) - 1)
          acc2 + :math.exp(-d * d * 900)
        end)
      end)
    core = :math.exp(-(u * u + v * v) * 260) * 2.4
    neb = fbm(x / @w * 3, y / @h * 3, seed) * 22
    s = star(x, y, seed, 0.08)
    r = 5 + neb + glow * 235 + core * 255 + s * 220
    g = 5 + neb * 0.8 + glow * 175 + core * 205 + s * 215
    b = 18 + neb * 1.6 + glow * 70 + core * 110 + s * 210
    {clamp(r), clamp(g), clamp(b)}
  end

  defp pixel("nebula-gold", x, y, seed) do
    u = x / @w; v = y / @h
    n = fbm(u * 4 + fbm(u * 2, v * 2, seed + 31) * 1.6, v * 4, seed)
    ridge = :math.pow(1 - abs(2 * n - 1), 3)
    s = star(x, y, seed, 0.12)
    r = 6 + ridge * 245 + n * 60 + s * 255
    g = 4 + ridge * 175 + n * 38 + s * 235
    b = 12 + ridge * 70 + n * 70 + s * 205
    {clamp(r), clamp(g), clamp(b)}
  end

  defp pixel("deep-nebula", x, y, seed) do
    u = x / @w; v = y / @h
    n = fbm(u * 5, v * 5 + fbm(u * 3, v * 3, seed + 47) * 2.0, seed + 5)
    cloud = :math.pow(n, 2.2)
    s = star(x, y, seed, 0.14) + star(x, y, seed + 700, 0.04) * 1.5
    r = 4 + cloud * 150 + s * 255
    g = 6 + cloud * 90 + s * 240
    b = 20 + cloud * 230 + s * 215
    {clamp(r), clamp(g), clamp(b)}
  end

  defp pixel("constellation", x, y, seed) do
    u = x / @w; v = y / @h
    neb = fbm(u * 3, v * 3, seed + 11) * 30
    # bright nodes on a jittered grid + connecting glow via diagonal bands
    cell = 150
    cx = div(x, cell); cy = div(y, cell)
    node =
      Enum.reduce(for(dx <- -1..1, dy <- -1..1, do: {cx + dx, cy + dy}), 0.0, fn {gx, gy}, acc ->
        nx = gx * cell + hash(gx, gy, seed + 21) * cell
        ny = gy * cell + hash(gx, gy, seed + 22) * cell
        d2 = (x - nx) * (x - nx) + (y - ny) * (y - ny)
        acc + :math.exp(-d2 / 18) * 2.0 + :math.exp(-d2 / 900) * 0.35
      end)
    s = star(x, y, seed, 0.10)
    r = 4 + neb + node * 250 + s * 235
    g = 5 + neb * 0.85 + node * 200 + s * 228
    b = 16 + neb * 1.8 + node * 120 + s * 215
    {clamp(r), clamp(g), clamp(b)}
  end

  # ---------- PNG writer (pure stdlib) ----------
  defp chunk(type, data) do
    <<byte_size(data)::32, type::binary, data::binary, :erlang.crc32(type <> data)::32>>
  end

  def render(style, seed) do
    rows =
      0..(@h - 1)
      |> Task.async_stream(
        fn y ->
          line =
            for x <- 0..(@w - 1), into: <<>> do
              {r, g, b} = pixel(style, x, y, seed)
              <<r, g, b>>
            end

          <<0, line::binary>>
        end,
        max_concurrency: System.schedulers_online(),
        timeout: 120_000
      )
      |> Enum.map(fn {:ok, row} -> row end)

    ihdr = <<@w::32, @h::32, 8, 2, 0, 0, 0>>
    idat = :zlib.compress(IO.iodata_to_binary(rows))

    <<137, 80, 78, 71, 13, 10, 26, 10>> <>
      chunk("IHDR", ihdr) <> chunk("IDAT", idat) <> chunk("IEND", <<>>)
  end

  def generate(collection, style, seed, out_dir \\ "images") do
    File.mkdir_p!(out_dir)
    path = Path.join(out_dir, "#{collection}-#{style}-#{seed}.png")
    File.write!(path, render(style, seed))
    path
  end

  def selftest do
    checks =
      for {collection, styles} <- @styles, style <- styles do
        png = render(style, 42)
        <<137, 80, 78, 71, 13, 10, 26, 10, _len::32, "IHDR", w::32, h::32, _::binary>> = png
        ok = w == @w and h == @h and byte_size(png) > 10_000
        IO.puts("#{if ok, do: "PASS", else: "FAIL"} #{collection}/#{style} #{w}x#{h} #{byte_size(png)} bytes")
        ok
      end

    passed = Enum.count(checks, & &1)
    IO.puts("selftest #{passed}/#{length(checks)} PASS")
    if passed == length(checks), do: 0, else: 1
  end

  def main(argv) do
    case argv do
      ["selftest"] ->
        System.halt(selftest())

      ["generate-all"] ->
        for {collection, styles} <- @styles, style <- styles do
          path = generate(collection, style, 42)
          IO.puts("wrote #{path} (#{File.stat!(path).size} bytes)")
        end

      ["generate" | rest] ->
        opts = parse_opts(rest)
        collection = opts["collection"] || "vantage"
        style = opts["style"] || hd(@styles[collection])
        seed = String.to_integer(opts["seed"] || "42")

        unless style in @styles[collection] do
          IO.puts("unknown style #{style} for #{collection}; styles: #{inspect(@styles)}")
          System.halt(2)
        end

        path = generate(collection, style, seed)
        IO.puts("wrote #{path} (#{File.stat!(path).size} bytes)")

      _ ->
        IO.puts("usage: elixir space_images.ex generate --collection vantage|mateo --style STYLE --seed N | generate-all | selftest")
    end
  end

  defp parse_opts(args) do
    args
    |> Enum.chunk_every(2)
    |> Enum.reduce(%{}, fn
      ["--" <> k, v], acc -> Map.put(acc, k, v)
      _, acc -> acc
    end)
  end
end

SpaceImages.main(System.argv())
