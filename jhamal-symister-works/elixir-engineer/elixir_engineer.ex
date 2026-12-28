# ElixirEngineer — a blueprinting language with math, science and
# construction-code reference inputs.
# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under GNU GPL v2.0 or later. Drawn by Jhamal Symister, Ajax.
#
# Construction values in this file are REFERENCE EXAMPLES for learning and
# preliminary blueprinting only — not legal advice and not a substitute for
# the Ontario Building Code, National Building Code of Canada, municipal
# requirements, or a licensed engineer/designer.

defmodule EE.Units do
  @moduledoc "Math rules: unit conversion to SI base units."

  @table %{
    length: %{"m" => 1.0, "mm" => 0.001, "cm" => 0.01, "km" => 1000.0,
              "ft" => 0.3048, "in" => 0.0254},
    pressure: %{"pa" => 1.0, "kpa" => 1000.0, "mpa" => 1_000_000.0,
                "psi" => 6894.76},
    force: %{"n" => 1.0, "kn" => 1000.0, "lbf" => 4.44822},
    angle: %{"deg" => :math.pi() / 180.0, "rad" => 1.0},
    mass: %{"kg" => 1.0, "g" => 0.001, "lb" => 0.453592},
    speed: %{"mps" => 1.0, "kmh" => 1.0 / 3.6, "mph" => 0.44704},
    area: %{"m2" => 1.0, "ft2" => 0.092903, "cm2" => 0.0001},
    volume: %{"m3" => 1.0, "l" => 0.001, "ft3" => 0.0283168}
  }

  def convert(value, nil, _dim), do: value * 1.0
  def convert(value, unit, dim) do
    key = String.downcase(unit)
    case get_in(@table, [dim, key]) do
      nil -> raise ArgumentError, "unknown #{dim} unit: #{unit}"
      factor -> value * factor
    end
  end

  def table, do: @table
end

defmodule EE.Science do
  @moduledoc "Science rules: constants and first-principles formulas."
  @g 9.81
  @air_density 1.225

  def constants do
    %{gravity_mps2: @g, air_density_kg_m3: @air_density,
      water_density_kg_m3: 1000.0, speed_of_light_mps: 299_792_458,
      pi: :math.pi()}
  end

  def weight_n(mass_kg), do: mass_kg * @g
  # stress = force / area  (Pa)
  def stress_pa(force_n, area_m2) when area_m2 > 0, do: force_n / area_m2
  # dynamic wind pressure q = 1/2 * rho * v^2  (Pa); 0.613*v^2 at sea level
  def wind_pressure_pa(v_mps), do: 0.5 * @air_density * v_mps * v_mps
  # simply supported beam, uniform load: M = w L^2 / 8  (N·m)
  def beam_moment_nm(w_n_per_m, span_m), do: w_n_per_m * span_m * span_m / 8.0
  # rectangular section modulus S = b d^2 / 6  (m^3)
  def section_modulus_m3(b_m, d_m), do: b_m * d_m * d_m / 6.0
  # rectangular moment of inertia I = b d^3 / 12  (m^4)
  def moment_of_inertia_m4(b_m, d_m), do: b_m * :math.pow(d_m, 3) / 12.0
  # mid-span deflection, uniform load: 5 w L^4 / (384 E I)  (m)
  def deflection_m(w, span_m, e_pa, i_m4),
    do: 5.0 * w * :math.pow(span_m, 4) / (384.0 * e_pa * i_m4)
  # circular pole section modulus S = pi d^3 / 32
  def pole_section_modulus_m3(d_m), do: :math.pi() * :math.pow(d_m, 3) / 32.0
  def circle_area_m2(d_m), do: :math.pi() * :math.pow(d_m / 2.0, 2)
  def hypotenuse(a, b), do: :math.sqrt(a * a + b * b)
end

defmodule EE.CodeRef do
  @moduledoc """
  Construction-code REFERENCE inputs (examples only, not legal advice).
  Defaults are Southern Ontario / Ajax-area learning values; every value can
  be overridden in a .ee file's `code { ... }` block. Always verify against
  the current Ontario Building Code / NBC and your municipality.
  """
  def defaults do
    %{
      region: "Ajax, Ontario (reference example)",
      snow_ground_pa: 1100.0,     # Ss reference example, kPa x 1000
      rain_pa: 400.0,             # Sr reference example
      frost_depth_m: 1.2,         # Southern Ontario reference example
      soil_bearing_pa: 75_000.0,  # assumed allowable, reference example
      wind_speed_mps: 30.0,       # reference example gust
      safety_factor: 1.5,
      dead_load_pa: 500.0         # assumed roof/floor dead load example
    }
  end

  # Simplified joist span reference (m) by nominal size {b_mm, d_mm},
  # spruce, 400 mm spacing — learning table only, not a code span table.
  def joist_span_ref_m({38, 89}), do: 1.8
  def joist_span_ref_m({38, 140}), do: 2.7
  def joist_span_ref_m({38, 184}), do: 3.5
  def joist_span_ref_m({38, 235}), do: 4.4
  def joist_span_ref_m({38, 286}), do: 5.2
  def joist_span_ref_m(_), do: nil

  # Reference allowable bending stress (Pa) and modulus E (Pa), examples.
  def material("spruce"), do: %{allowable_bending_pa: 7.5e6, e_pa: 9.5e9}
  def material("pine"), do: %{allowable_bending_pa: 7.0e6, e_pa: 9.0e9}
  def material("wood"), do: %{allowable_bending_pa: 7.5e6, e_pa: 9.5e9}
  def material("steel"), do: %{allowable_bending_pa: 165.0e6, e_pa: 200.0e9}
  def material("aluminum"), do: %{allowable_bending_pa: 90.0e6, e_pa: 69.0e9}
  def material("concrete"), do: %{allowable_bending_pa: 3.0e6, e_pa: 25.0e9}
  def material(_), do: %{allowable_bending_pa: 7.5e6, e_pa: 9.5e9}
end

defmodule EE.Lexer do
  @moduledoc "Tokenizer for .ee files. One statement per line."
  def tokenize(source), do: scan(String.graphemes(source), 1, [])

  defp scan([], _line, acc), do: Enum.reverse(acc)
  defp scan(["\n" | rest], line, acc), do: scan(rest, line + 1, [{:newline, line} | acc])
  defp scan([c | rest], line, acc) when c in [" ", "\t", "\r"], do: scan(rest, line, acc)
  defp scan(["#" | rest], line, acc) do
    rest = Enum.drop_while(rest, &(&1 != "\n"))
    scan(rest, line, acc)
  end
  defp scan(["{" | rest], line, acc), do: scan(rest, line, [{:lbrace, line} | acc])
  defp scan(["}" | rest], line, acc), do: scan(rest, line, [{:rbrace, line} | acc])
  defp scan(["\"" | rest], line, acc) do
    {str, rest2} = take_string(rest, [])
    scan(rest2, line, [{:string, str, line} | acc])
  end
  defp scan([c | _] = chars, line, acc) when c >= "0" and c <= "9" do
    {num_str, rest} = take_while(chars, &(&1 =~ ~r/[0-9.]/))
    case rest do
      ["x", d | _] when d >= "0" and d <= "9" ->
        {num2, rest2} = take_while(tl(rest), &(&1 =~ ~r/[0-9.]/))
        dim = {parse_num(num_str), parse_num(num2)}
        scan(rest2, line, [{:dimension, dim, line} | acc])
      _ ->
        scan(rest, line, [{:number, parse_num(num_str), line} | acc])
    end
  end
  defp scan(["-" | rest], line, acc) do
    case rest do
      [d | _] when d >= "0" and d <= "9" ->
        {num_str, rest2} = take_while(rest, &(&1 =~ ~r/[0-9.]/))
        scan(rest2, line, [{:number, -parse_num(num_str), line} | acc])
      _ -> raise ArgumentError, "unexpected '-' on line #{line}"
    end
  end
  defp scan([c | _] = chars, line, acc) do
    if c =~ ~r/[A-Za-z_]/ do
      {ident, rest} = take_while(chars, &(&1 =~ ~r/[A-Za-z0-9_-]/))
      scan(rest, line, [{:ident, ident, line} | acc])
    else
      raise ArgumentError, "unexpected character #{inspect(c)} on line #{line}"
    end
  end

  defp take_string([], _acc), do: raise(ArgumentError, "unterminated string")
  defp take_string(["\"" | rest], acc), do: {acc |> Enum.reverse() |> Enum.join(), rest}
  defp take_string([c | rest], acc), do: take_string(rest, [c | acc])

  defp take_while(chars, fun) do
    {taken, rest} = Enum.split_while(chars, fun)
    {Enum.join(taken), rest}
  end

  defp parse_num(s) do
    case Float.parse(s) do
      {n, ""} -> n
      _ -> raise ArgumentError, "bad number: #{s}"
    end
  end
end

defmodule EE.Parser do
  @moduledoc "Parser: blocks `name args { ... }`, statements `name args` per line."
  def parse(source) do
    {body, rest} = parse_body(EE.Lexer.tokenize(source), [])
    case Enum.reject(rest, &match?({:newline, _}, &1)) do
      [] -> body
      [{:rbrace, line} | _] -> raise ArgumentError, "unmatched } on line #{line}"
      other -> raise ArgumentError, "trailing tokens: #{inspect(other)}"
    end
  end

  defp parse_body([], acc), do: {Enum.reverse(acc), []}
  defp parse_body([{:newline, _} | rest], acc), do: parse_body(rest, acc)
  defp parse_body([{:rbrace, _} | rest], acc), do: {Enum.reverse(acc), rest}
  defp parse_body([{:ident, name, line} | rest], acc) do
    {args, rest2} = take_args(rest, [])
    case rest2 do
      [{:lbrace, _} | rest3] ->
        {body, rest4} = parse_body(rest3, [])
        node = %{kind: :block, name: name, args: args, body: body, line: line}
        parse_body(rest4, [node | acc])
      _ ->
        node = %{kind: :statement, name: name, args: args, line: line}
        parse_body(rest2, [node | acc])
    end
  end
  defp parse_body([tok | _], _acc),
    do: raise(ArgumentError, "expected a name, got #{inspect(tok)}")

  defp take_args([{:newline, _} | rest], acc), do: {Enum.reverse(acc), rest}
  defp take_args([{:lbrace, _} | _] = toks, acc), do: {Enum.reverse(acc), toks}
  defp take_args([{:rbrace, _} | _] = toks, acc), do: {Enum.reverse(acc), toks}
  defp take_args([], acc), do: {Enum.reverse(acc), []}
  defp take_args([{:number, n, _} | rest], acc), do: take_args(rest, [{:number, n} | acc])
  defp take_args([{:string, s, _} | rest], acc), do: take_args(rest, [{:string, s} | acc])
  defp take_args([{:ident, s, _} | rest], acc), do: take_args(rest, [{:ident, s} | acc])
  defp take_args([{:dimension, d, _} | rest], acc), do: take_args(rest, [{:dimension, d} | acc])
end

defmodule EE.Eval do
  @moduledoc "Evaluator: math + science + construction-code reference checks."
  alias EE.{Units, Science, CodeRef}

  defp block(body, name), do: Enum.find(body, &(&1.kind == :block and &1.name == name))
  defp fields(nil), do: %{}
  defp fields(%{body: body}) do
    for %{kind: :statement, name: n, args: a} <- body, into: %{}, do: {n, a}
  end

  defp num(fields, key, dim, default) do
    case Map.get(fields, key) do
      nil -> default
      [{:number, n}] -> Units.convert(n, nil, dim)
      [{:number, n}, {:ident, unit}] -> Units.convert(n, unit, dim)
      other -> raise ArgumentError, "field #{key}: expected number [unit], got #{inspect(other)}"
    end
  end

  defp word(fields, key, default) do
    case Map.get(fields, key) do
      nil -> default
      [{:ident, s}] -> s
      [{:string, s}] -> s
      _ -> default
    end
  end

  defp r(n, places \\ 4), do: Float.round(n * 1.0, places)

  def compile(ast) do
    bp = block(ast, "blueprint") ||
      raise(ArgumentError, "file must contain a blueprint { ... } block")
    title = case bp.args do [{:string, s} | _] -> s; _ -> "Untitled Blueprint" end

    code_f = fields(block(bp.body, "code"))
    d = CodeRef.defaults()
    code = %{
      region: word(code_f, "region", d.region),
      snow_ground_pa: num(code_f, "snow_ground", :pressure, d.snow_ground_pa),
      rain_pa: num(code_f, "rain", :pressure, d.rain_pa),
      frost_depth_m: num(code_f, "frost_depth", :length, d.frost_depth_m),
      soil_bearing_pa: num(code_f, "soil_bearing", :pressure, d.soil_bearing_pa),
      wind_speed_mps: num(code_f, "wind_speed", :speed, d.wind_speed_mps),
      safety_factor: num(code_f, "safety_factor", :mass, d.safety_factor),
      dead_load_pa: num(code_f, "dead_load", :pressure, d.dead_load_pa)
    }

    sf = fields(block(bp.body, "structure"))
    width = num(sf, "width", :length, 6.0)
    depth = num(sf, "depth", :length, 4.0)
    height = num(sf, "wall_height", :length, num(sf, "height", :length, 2.7))
    pitch_rad = num(sf, "roof_pitch", :angle, 0.0)
    material = word(sf, "material", "wood")
    dish_d = num(sf, "dish_diameter", :length, 0.0)
    pole_d = num(sf, "pole_diameter", :length, 0.0)
    mass_kg = num(sf, "mass", :mass, 0.0)

    # --- Math rules: geometry ---
    floor_area = width * depth
    perimeter = 2.0 * (width + depth)
    diagonal = Science.hypotenuse(width, depth)
    roof_rise = width / 2.0 * :math.tan(pitch_rad)
    roof_area = if pitch_rad > 0, do: floor_area / :math.cos(pitch_rad), else: floor_area
    wall_area = perimeter * height
    volume = floor_area * height + floor_area * roof_rise / 2.0

    # --- Science + code loads ---
    snow_pressure = code.snow_ground_pa + code.rain_pa
    total_pressure = snow_pressure + code.dead_load_pa
    total_force = total_pressure * floor_area

    checks = []
    calc = %{
      floor_area_m2: r(floor_area), perimeter_m: r(perimeter),
      diagonal_m: r(diagonal), roof_rise_m: r(roof_rise),
      roof_area_m2: r(roof_area), wall_area_m2: r(wall_area),
      volume_m3: r(volume), snow_pressure_pa: r(snow_pressure, 1),
      total_pressure_pa: r(total_pressure, 1), total_force_n: r(total_force, 1),
      total_force_kn: r(total_force / 1000.0)
    }

    # --- Joist member ---
    {calc, checks, joist} =
      case block(bp.body, "member") do
        nil -> {calc, checks, nil}
        member ->
          mf = fields(member)
          span = num(mf, "span", :length, depth)
          spacing = num(mf, "spacing", :length, 0.4)
          mat_name = word(mf, "material", "spruce")
          {b_mm, d_mm} =
            case Map.get(mf, "size") do
              [{:dimension, {b, dd}}, {:ident, "mm"}] -> {round(b), round(dd)}
              [{:dimension, {b, dd}}] -> {round(b), round(dd)}
              _ -> {38, 184}
            end
          b = b_mm / 1000.0; dep = d_mm / 1000.0
          w = total_pressure * spacing
          moment = Science.beam_moment_nm(w, span)
          s_mod = Science.section_modulus_m3(b, dep)
          stress = Science.stress_pa(moment, s_mod)
          mat = CodeRef.material(mat_name)
          i_mod = Science.moment_of_inertia_m4(b, dep)
          defl_mm = Science.deflection_m(w, span, mat.e_pa, i_mod) * 1000.0
          defl_limit_mm = span * 1000.0 / 360.0
          count = floor(width / spacing) + 1
          span_ref = CodeRef.joist_span_ref_m({b_mm, d_mm})

          jcalc = %{
            joist_span_m: r(span), joist_spacing_m: r(spacing),
            joist_size_mm: "#{b_mm}x#{d_mm}", joist_count: count,
            joist_line_load_n_per_m: r(w, 1), joist_moment_nm: r(moment, 1),
            joist_bending_stress_mpa: r(stress / 1.0e6),
            joist_allowable_mpa: r(mat.allowable_bending_pa / 1.0e6),
            joist_deflection_mm: r(defl_mm, 2),
            joist_deflection_limit_mm: r(defl_limit_mm, 2)
          }
          jchecks = [
            check("Joist bending stress", stress, mat.allowable_bending_pa, "MPa",
                  stress / 1.0e6, mat.allowable_bending_pa / 1.0e6,
                  "stress = M/S, M = wL^2/8 (reference allowable)"),
            check("Joist deflection L/360", defl_mm, defl_limit_mm, "mm",
                  defl_mm, defl_limit_mm, "5wL^4/(384EI) reference limit")
          ]
          jchecks =
            if span_ref do
              jchecks ++ [check("Joist span vs reference table", span, span_ref, "m",
                                span, span_ref, "simplified learning table, not a code span table")]
            else jchecks end
          {Map.merge(calc, jcalc), checks ++ jchecks,
           %{count: count, span: span, size: "#{b_mm}x#{d_mm}", material: mat_name}}
      end

    # --- Footing ---
    {calc, checks, footing} =
      case block(bp.body, "footing") do
        nil -> {calc, checks, nil}
        foot ->
          ff = fields(foot)
          f_depth = num(ff, "depth", :length, code.frost_depth_m)
          f_width = num(ff, "width", :length, 0.6)
          strip? = word(ff, "type", "strip") == "strip"
          bearing_area = if strip?, do: perimeter * f_width, else: width * depth
          concrete_vol = if strip?, do: perimeter * f_width * f_depth,
                                    else: width * depth * f_depth
          # satellite mounts bear on their own weight, buildings on roof load
          bearing_force = if dish_d > 0, do: Science.weight_n(mass_kg), else: total_force
          bearing = Science.stress_pa(bearing_force, bearing_area)

          fcalc = %{footing_depth_m: r(f_depth), footing_width_m: r(f_width),
                    bearing_area_m2: r(bearing_area),
                    bearing_pressure_kpa: r(bearing / 1000.0),
                    concrete_volume_m3: r(concrete_vol)}
          fchecks = [
            check("Footing depth vs frost depth", code.frost_depth_m, f_depth, "m",
                  f_depth, code.frost_depth_m,
                  "depth must reach reference frost depth", :at_least),
            check("Soil bearing pressure", bearing, code.soil_bearing_pa, "kPa",
                  bearing / 1000.0, code.soil_bearing_pa / 1000.0,
                  "pressure = force/area (reference soil value)")
          ]
          {Map.merge(calc, fcalc), checks ++ fchecks,
           %{depth: f_depth, width: f_width, concrete_m3: concrete_vol, strip: strip?}}
      end

    # --- Satellite mount wind science ---
    {calc, checks} =
      if dish_d > 0 do
        q = Science.wind_pressure_pa(code.wind_speed_mps)
        area = Science.circle_area_m2(dish_d)
        force = q * area * 1.2
        moment = force * height
        resisting = Science.weight_n(mass_kg) * width / 2.0
        sf_overturn = if moment > 0, do: resisting / moment, else: 0.0
        wcalc = %{dish_area_m2: r(area), wind_pressure_pa: r(q, 1),
                  wind_force_n: r(force, 1), overturning_moment_nm: r(moment, 1),
                  resisting_moment_nm: r(resisting, 1),
                  overturning_safety_factor: r(sf_overturn, 2)}
        wchecks = [check("Overturning safety factor", code.safety_factor, sf_overturn,
                         "x", sf_overturn, code.safety_factor,
                         "resisting / wind overturning moment, q=0.613v^2", :at_least)]
        {wcalc2, wchecks2} =
          if pole_d > 0 do
            stress = Science.stress_pa(moment, Science.pole_section_modulus_m3(pole_d))
            mat = CodeRef.material(material)
            {%{pole_bending_stress_mpa: r(stress / 1.0e6)},
             [check("Pole bending stress", stress, mat.allowable_bending_pa, "MPa",
                    stress / 1.0e6, mat.allowable_bending_pa / 1.0e6,
                    "stress = M/S, S = pi d^3/32 (reference allowable)")]}
          else {%{}, []} end
        {calc |> Map.merge(wcalc) |> Map.merge(wcalc2), checks ++ wchecks ++ wchecks2}
      else {calc, checks} end

    checks =
      if pitch_rad > 0 do
        pitch_deg = pitch_rad * 180.0 / :math.pi()
        status = if pitch_deg >= 15 and pitch_deg <= 45, do: "PASS", else: "WARN"
        checks ++ [%{name: "Roof pitch practical range", status: status,
                     value: r(pitch_deg, 1), limit: "15-45", unit: "deg",
                     note: "snow-shedding / shingle reference range"}]
      else checks end

    materials = materials(dish_d, joist, footing, width, depth, perimeter,
                          floor_area, roof_area, wall_area, height, material)

    %{
      title: title, credit: "Drawn by Jhamal Symister, Ajax",
      disclaimer: "Reference blueprint only — not legal advice; verify with the " <>
        "Ontario Building Code / NBC, municipality and a licensed designer/engineer.",
      code_reference: %{
        region: code.region, snow_ground_pa: code.snow_ground_pa,
        rain_pa: code.rain_pa, frost_depth_m: code.frost_depth_m,
        soil_bearing_pa: code.soil_bearing_pa,
        wind_speed_mps: code.wind_speed_mps,
        safety_factor: code.safety_factor, dead_load_pa: code.dead_load_pa,
        label: "REFERENCE EXAMPLE values — override in code { } block"
      },
      structure: %{width_m: r(width), depth_m: r(depth), height_m: r(height),
                   roof_pitch_deg: r(pitch_rad * 180.0 / :math.pi(), 1),
                   material: material, dish_diameter_m: r(dish_d),
                   pole_diameter_m: r(pole_d), mass_kg: r(mass_kg)},
      calculations: calc, checks: checks, materials: materials,
      _geometry: %{width: width, depth: depth, height: height,
                   pitch_rad: pitch_rad, dish_d: dish_d,
                   joist_count: if(joist, do: joist.count, else: 0)}
    }
  end

  defp check(name, value, limit, unit, disp_value, disp_limit, note, mode \\ :at_most) do
    pass? = if mode == :at_least, do: value <= limit, else: value <= limit
    # for :at_least calls, value/limit are passed as (required, actual)
    %{name: name, status: if(pass?, do: "PASS", else: "FAIL"),
      value: r(disp_value, 3), limit: r(disp_limit, 3), unit: unit, note: note}
  end

  defp materials(dish_d, joist, footing, width, depth, perimeter,
                 floor_area, roof_area, wall_area, height, material) do
    sheet = 2.976 # 4x8 ft sheet, m2
    if dish_d > 0 do
      [
        %{item: "Concrete base", qty: r(if(footing, do: footing.concrete_m3, else: width * depth * 0.6), 2), unit: "m3", note: "pad footing"},
        %{item: "Steel pole", qty: r(height, 2), unit: "m", note: material},
        %{item: "Anchor bolts", qty: 4, unit: "ea", note: "galvanized, reference"},
        %{item: "Satellite dish", qty: 1, unit: "ea", note: "#{r(dish_d, 2)} m diameter"},
        %{item: "Gravel bedding", qty: r(width * depth * 0.15, 2), unit: "m3", note: "compacted"}
      ]
    else
      studs = ceil(perimeter / 0.4)
      [
        %{item: "Floor joists #{if(joist, do: joist.size, else: "")}",
          qty: if(joist, do: joist.count, else: 0), unit: "ea",
          note: "#{if(joist, do: r(joist.span, 2), else: 0)} m span"},
        %{item: "Wall studs 38x89", qty: studs, unit: "ea", note: "400 mm o.c. reference"},
        %{item: "Wall plates", qty: r(perimeter * 3, 1), unit: "m", note: "top x2 + bottom"},
        %{item: "Floor plywood sheets", qty: ceil(floor_area / sheet), unit: "sheets", note: "4x8 ft"},
        %{item: "Roof sheathing sheets", qty: ceil(roof_area / sheet), unit: "sheets", note: "4x8 ft"},
        %{item: "Insulation", qty: r(wall_area + roof_area, 1), unit: "m2", note: "walls + roof"},
        %{item: "Concrete footing", qty: r(if(footing, do: footing.concrete_m3, else: 0), 2), unit: "m3", note: "strip footing"},
        %{item: "Screws/nails (est.)", qty: studs * 20 + ceil(floor_area / sheet) * 40, unit: "ea", note: "estimate only"}
      ]
    end
  end
end

defmodule EE.Output do
  @moduledoc "Blueprint output: SVG plan+elevation, JSON, materials list."

  def json(term), do: encode(term)
  defp encode(nil), do: "null"
  defp encode(true), do: "true"
  defp encode(false), do: "false"
  defp encode(n) when is_integer(n), do: Integer.to_string(n)
  defp encode(n) when is_float(n), do: :erlang.float_to_binary(n, [:short])
  defp encode(s) when is_binary(s), do: "\"" <> escape(s) <> "\""
  defp encode(a) when is_atom(a), do: encode(Atom.to_string(a))
  defp encode(list) when is_list(list),
    do: "[" <> Enum.map_join(list, ",", &encode/1) <> "]"
  defp encode(map) when is_map(map) do
    inner =
      map |> Enum.sort_by(fn {k, _} -> to_string(k) end)
          |> Enum.map_join(",", fn {k, v} -> encode(to_string(k)) <> ":" <> encode(v) end)
    "{" <> inner <> "}"
  end
  defp escape(s) do
    s |> String.replace("\\", "\\\\") |> String.replace("\"", "\\\"")
      |> String.replace("\n", "\\n")
  end

  defp esc(s), do: s |> to_string() |> String.replace("&", "&amp;")
                     |> String.replace("<", "&lt;") |> String.replace(">", "&gt;")

  def materials_text(result) do
    lines = Enum.map(result.materials, fn m ->
      "- #{m.item}: #{m.qty} #{m.unit} (#{m.note})"
    end)
    """
    Materials list — #{result.title}
    #{result.credit}
    #{result.disclaimer}

    #{Enum.join(lines, "\n")}
    """
  end

  def svg(result) do
    g = result._geometry
    scale = min(500.0 / g.width, 330.0 / g.depth)
    pw = g.width * scale; ph = g.depth * scale
    x0 = 90.0; y0 = 120.0
    joists =
      if g.joist_count > 1 do
        n = min(g.joist_count, 40)
        Enum.map_join(0..(n - 1), "\n", fn i ->
          x = x0 + pw * i / (n - 1)
          ~s(<line x1="#{f(x)}" y1="#{f(y0)}" x2="#{f(x)}" y2="#{f(y0 + ph)}" stroke="#8a6d1f" stroke-width="1"/>)
        end)
      else "" end
    dish =
      if g.dish_d > 0 do
        r = g.dish_d * scale / 2.0
        ~s(<circle cx="#{f(x0 + pw / 2)}" cy="#{f(y0 + ph / 2)}" r="#{f(r)}" fill="none" stroke="#f5d76e" stroke-width="2"/>)
      else "" end

    # elevation (bottom-left): walls + roof triangle, or pole + dish
    ex = 90.0; ey = 700.0
    escale = min(500.0 / g.width, 170.0 / max(g.height + g.width / 2 * :math.tan(g.pitch_rad), 0.1))
    ew = g.width * escale; eh = g.height * escale
    rise = g.width / 2.0 * :math.tan(g.pitch_rad) * escale
    elevation =
      if g.dish_d > 0 do
        cx = ex + ew / 2
        """
        <rect x="#{f(ex)}" y="#{f(ey - 14)}" width="#{f(ew)}" height="14" fill="#3a3a3a" stroke="#d4af37"/>
        <line x1="#{f(cx)}" y1="#{f(ey - 14)}" x2="#{f(cx)}" y2="#{f(ey - 14 - eh)}" stroke="#f5d76e" stroke-width="5"/>
        <ellipse cx="#{f(cx)}" cy="#{f(ey - 14 - eh)}" rx="#{f(g.dish_d * escale / 2)}" ry="#{f(g.dish_d * escale / 5)}" fill="none" stroke="#f5d76e" stroke-width="2"/>
        """
      else
        """
        <rect x="#{f(ex)}" y="#{f(ey - eh)}" width="#{f(ew)}" height="#{f(eh)}" fill="#1c1c22" stroke="#d4af37" stroke-width="2"/>
        <polygon points="#{f(ex)},#{f(ey - eh)} #{f(ex + ew / 2)},#{f(ey - eh - rise)} #{f(ex + ew)},#{f(ey - eh)}" fill="#2a2410" stroke="#f5d76e" stroke-width="2"/>
        """
      end

    check_lines =
      result.checks |> Enum.with_index() |> Enum.map_join("\n", fn {c, i} ->
        color = if c.status == "PASS", do: "#7ee787", else: "#ff7b72"
        ~s(<text x="650" y="#{150 + i * 24}" fill="#{color}" font-size="14">#{esc(c.status)} #{esc(c.name)}: #{c.value} / #{c.limit} #{esc(c.unit)}</text>)
      end)

    """
    <svg xmlns="http://www.w3.org/2000/svg" width="1000" height="760" viewBox="0 0 1000 760">
    <rect width="1000" height="760" fill="#101014"/>
    <text x="90" y="55" fill="#f5d76e" font-size="30" font-family="sans-serif">#{esc(result.title)}</text>
    <text x="90" y="82" fill="#d4af37" font-size="15" font-family="sans-serif">ElixirEngineer blueprint · #{esc(result.credit)}</text>
    <text x="90" y="105" fill="#cccccc" font-size="14" font-family="sans-serif">PLAN</text>
    <rect x="#{f(x0)}" y="#{f(y0)}" width="#{f(pw)}" height="#{f(ph)}" fill="#1c1c22" stroke="#d4af37" stroke-width="3"/>
    #{joists}
    #{dish}
    <text x="#{f(x0 + pw / 2 - 30)}" y="#{f(y0 + ph + 24)}" fill="#ffffff" font-size="15">#{g.width} m</text>
    <text x="#{f(x0 - 55)}" y="#{f(y0 + ph / 2)}" fill="#ffffff" font-size="15">#{g.depth} m</text>
    <text x="650" y="120" fill="#f5d76e" font-size="16" font-family="sans-serif">CHECKS (reference)</text>
    #{check_lines}
    <text x="90" y="505" fill="#cccccc" font-size="14" font-family="sans-serif">ELEVATION</text>
    #{elevation}
    <text x="90" y="735" fill="#999999" font-size="12" font-family="sans-serif">#{esc(result.disclaimer)}</text>
    </svg>
    """
  end

  defp f(n), do: :erlang.float_to_binary(n * 1.0, decimals: 1)
end

defmodule EE.CLI do
  alias EE.{Eval, Output, Science, Units}

  def main(argv) do
    case argv do
      ["compile", file | rest] -> compile(file, out_dir(rest))
      ["check", file] -> file |> load() |> print_summary()
      ["selftest"] -> selftest()
      ["rules"] -> rules()
      _ -> usage()
    end
  rescue
    e -> IO.puts(:stderr, "error: #{Exception.message(e)}"); System.halt(1)
  end

  defp out_dir(["--out", dir | _]), do: dir
  defp out_dir(_), do: "out"

  defp load(file), do: file |> File.read!() |> EE.Parser.parse() |> Eval.compile()

  defp compile(file, out) do
    result = load(file)
    File.mkdir_p!(out)
    base = Path.basename(file, ".ee")
    public = Map.delete(result, :_geometry)
    File.write!(Path.join(out, base <> ".svg"), Output.svg(result))
    File.write!(Path.join(out, base <> ".json"), Output.json(public) <> "\n")
    File.write!(Path.join(out, base <> "-materials.txt"), Output.materials_text(result))
    print_summary(result)
    IO.puts("wrote #{out}/#{base}.svg, #{base}.json, #{base}-materials.txt")
  end

  defp print_summary(result) do
    IO.puts("== #{result.title} ==")
    IO.puts(result.credit)
    Enum.each(result.checks, fn c ->
      IO.puts("#{c.status}  #{c.name}: #{c.value} / #{c.limit} #{c.unit}")
    end)
    IO.puts(result.disclaimer)
  end

  defp rules do
    IO.puts("Math rules: units -> SI #{inspect(Map.keys(Units.table()))}")
    IO.puts("Science constants: #{inspect(Science.constants())}")
    IO.puts("stress=F/A · wind q=0.613v^2 · beam M=wL^2/8 · S=bd^2/6 · deflection 5wL^4/(384EI)")
    IO.puts("Code inputs: reference examples only — see README; override in code { }.")
  end

  defp usage do
    IO.puts("""
    ElixirEngineer — blueprinting language (Drawn by Jhamal Symister, Ajax)
      elixir elixir_engineer.ex compile examples/cabin.ee --out out
      elixir elixir_engineer.ex check examples/cabin.ee
      elixir elixir_engineer.ex selftest
      elixir elixir_engineer.ex rules
    """)
  end

  # --- Selftest with verified calculations ---
  defp approx(name, got, want, tol \\ 0.001) do
    if abs(got - want) > tol,
      do: raise("selftest FAIL #{name}: got #{got}, want #{want}")
    IO.puts("ok #{name} = #{got}")
  end

  defp selftest do
    approx("1000 mm -> m", Units.convert(1000, "mm", :length), 1.0)
    approx("1 ft -> m", Units.convert(1, "ft", :length), 0.3048)
    approx("1.9 kPa -> Pa", Units.convert(1.9, "kPa", :pressure), 1900.0)
    approx("stress 1000N/0.01m2 Pa", Science.stress_pa(1000, 0.01), 100_000.0)
    approx("wind q at 10 m/s Pa", Science.wind_pressure_pa(10), 61.25, 0.01)
    approx("beam M w=1000 L=4", Science.beam_moment_nm(1000, 4), 2000.0)
    approx("hypotenuse 3-4", Science.hypotenuse(3, 4), 5.0)

    cabin = load_string("""
    blueprint "Test Cabin" {
      code {
        snow_ground 1.1 kPa
        rain 0.4 kPa
        dead_load 0.5 kPa
        frost_depth 1.2 m
      }
      structure {
        width 6 m
        depth 4 m
        wall_height 2.7 m
        roof_pitch 30 deg
        material wood
      }
      member joist {
        span 4 m
        spacing 0.4 m
        size 38x184 mm
        material spruce
      }
      footing {
        type strip
        depth 1.2 m
        width 0.6 m
      }
    }
    """)
    # (1.1+0.4+0.5) kPa x 24 m2 = 48 kN
    approx("cabin total force kN", cabin.calculations.total_force_kn, 48.0)
    approx("cabin floor area", cabin.calculations.floor_area_m2, 24.0)
    # joist w = 2000 Pa x 0.4 m = 800 N/m; M = 800x16/8 = 1600 N·m
    approx("joist moment", cabin.calculations.joist_moment_nm, 1600.0, 0.1)
    if cabin.title != "Test Cabin", do: raise("selftest FAIL title")
    if not String.contains?(Output.svg(cabin), "Test Cabin"),
      do: raise("selftest FAIL svg title")
    if not String.contains?(Output.json(Map.delete(cabin, :_geometry)), "\"total_force_kn\":48.0"),
      do: raise("selftest FAIL json force")
    if Enum.any?(cabin.checks, &(&1.status == "FAIL" and &1.name =~ "Footing")),
      do: raise("selftest FAIL footing should pass at frost depth")
    IO.puts("ok cabin checks: #{inspect(Enum.map(cabin.checks, & &1.status))}")

    mount = load_string("""
    blueprint "Test Mount" {
      code {
        wind_speed 30 mps
        safety_factor 1.5
      }
      structure {
        width 1.2 m
        depth 1.2 m
        height 1.5 m
        dish_diameter 0.9 m
        pole_diameter 0.09 m
        mass 400 kg
        material steel
      }
      footing { type pad depth 1.2 m width 1.2 m }
    }
    """)
    # q = 0.613 x 900 = 551.25 Pa
    approx("mount wind pressure", mount.calculations.wind_pressure_pa, 551.25, 0.1)
    if mount.calculations.overturning_safety_factor <= 1.5,
      do: raise("selftest FAIL overturning SF should exceed 1.5")
    IO.puts("ok mount overturning SF = #{mount.calculations.overturning_safety_factor}")
    IO.puts("SELFTEST PASS")
  end

  defp load_string(src), do: src |> EE.Parser.parse() |> Eval.compile()
end

EE.CLI.main(System.argv())
