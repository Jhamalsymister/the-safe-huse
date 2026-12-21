# Copyright (C) 2026 Jhamal Eric Micheal Symister
# Licensed under the GNU General Public License v2.0 — see LICENSE.txt in the works collection root.

defmodule QuantumWaveRadio.HttpServer do
  @moduledoc """
  Minimal dependency-free HTTP/1.1 server on :gen_tcp.

  Routes:
    GET  /              -> adjustment panel (built in the browser from JSON)
    GET  /api/config    -> full radio_config.json
    POST /api/adjust    -> {"key": "tuner.gain_db", "value": 24.0}
    GET  /api/spectrum  -> wave-packet spectrum (Erlang core)
    GET  /api/measure   -> Born-rule measurement sampling
    GET  /api/bands     -> REAL live CAMRAS band list
  """
  use GenServer

  alias QuantumWaveRadio.Tuner

  @panel_path Path.expand("../../priv/static/panel.html", __DIR__)

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @impl true
  def init(opts) do
    port = Keyword.fetch!(opts, :port)

    {:ok, listen} =
      :gen_tcp.listen(port, [:binary, packet: :raw, active: false, reuseaddr: true])

    acceptor = spawn_link(fn -> accept_loop(listen) end)
    {:ok, %{listen: listen, acceptor: acceptor, port: port}}
  end

  defp accept_loop(listen) do
    case :gen_tcp.accept(listen) do
      {:ok, socket} ->
        spawn(fn -> handle(socket) end)
        accept_loop(listen)

      {:error, _} ->
        :ok
    end
  end

  defp handle(socket) do
    with {:ok, request} <- read_request(socket, ""),
         [request_line | _] <- String.split(request, "\r\n"),
         [method, target, _version] <- String.split(request_line, " ") do
      {path, _query} =
        case String.split(target, "?", parts: 2) do
          [p, q] -> {p, q}
          [p] -> {p, ""}
        end

      body = request_body(request)
      respond(socket, route(method, path, body))
    end

    :gen_tcp.close(socket)
  end

  defp read_request(socket, acc) do
    case :gen_tcp.recv(socket, 0, 5_000) do
      {:ok, data} ->
        acc = acc <> data

        if complete?(acc), do: {:ok, acc}, else: read_request(socket, acc)

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp complete?(request) do
    case String.split(request, "\r\n\r\n", parts: 2) do
      [_head, body] ->
        length =
          case Regex.run(~r/content-length:\s*(\d+)/i, request) do
            [_, n] -> String.to_integer(n)
            _ -> 0
          end

        byte_size(body) >= length

      _ ->
        false
    end
  end

  defp request_body(request) do
    case String.split(request, "\r\n\r\n", parts: 2) do
      [_head, body] -> body
      _ -> ""
    end
  end

  defp route("GET", "/", _body) do
    case File.read(@panel_path) do
      {:ok, html} -> {200, "text/html; charset=utf-8", html}
      _ -> {500, "text/plain", "panel.html missing"}
    end
  end

  defp route("GET", "/api/config", _body), do: json(200, Tuner.config())
  defp route("GET", "/api/spectrum", _body), do: json(200, Tuner.spectrum())
  defp route("GET", "/api/measure", _body), do: json(200, Tuner.measure())
  defp route("GET", "/api/bands", _body), do: json(200, Tuner.live_bands())

  defp route("POST", "/api/adjust", body) do
    with %{"key" => key, "value" => value} <- safe_decode(body),
         {:ok, updated} <- Tuner.adjust(key, value) do
      json(200, %{"ok" => true, "config" => updated})
    else
      {:error, message} -> json(422, %{"ok" => false, "error" => message})
      _ -> json(400, %{"ok" => false, "error" => "expected {\"key\": ..., \"value\": ...}"})
    end
  end

  defp route(_method, _path, _body), do: json(404, %{"error" => "not found"})

  defp safe_decode(body) do
    :json.decode(body)
  rescue
    _ -> %{}
  end

  defp json(status, data) do
    {status, "application/json", data |> :json.encode() |> IO.iodata_to_binary()}
  end

  defp respond(socket, {status, content_type, body}) do
    reason =
      %{200 => "OK", 400 => "Bad Request", 404 => "Not Found", 422 => "Unprocessable Entity", 500 => "Internal Server Error"}[status]

    response =
      "HTTP/1.1 #{status} #{reason}\r\n" <>
        "Content-Type: #{content_type}\r\n" <>
        "Content-Length: #{byte_size(body)}\r\n" <>
        "Access-Control-Allow-Origin: *\r\n" <>
        "Connection: close\r\n\r\n" <> body

    :gen_tcp.send(socket, response)
  end
end
