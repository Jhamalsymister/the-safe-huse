defmodule WheatAgent.Client do
  @moduledoc """
  Minimal Elixir client for Azure AI Foundry project agent endpoints.
  Uses Erlang's built-in :httpc (zero external NIF dependencies).
  """

  @default_token_scope "https://cognitiveservices.azure.com/.default"
  @default_api_version "2025-01-01-preview"

  defstruct [:endpoint, :agent_name, :token]

  def start_link(endpoint, agent_name, opts \\ []) do
    case :inets.start() do
      :ok -> :ok
      {:error, {:already_started, :inets}} -> :ok
      {:error, reason} -> raise "Could not start :inets: #{inspect(reason)}"
    end

    token =
      Keyword.get(opts, :token) ||
      System.get_env("AZURE_ACCESS_TOKEN") ||
      fetch_bearer_token()

    {:ok,
     %__MODULE__{
       endpoint: String.trim_trailing(endpoint, "/"),
       agent_name: agent_name,
       token: String.trim(token)
     }}
  end

  def create_conversation(%__MODULE__{} = client) do
    url = "#{client.endpoint}/agents/conversations?api-version=#{@default_api_version}"

    headers = [
      {"Authorization", "Bearer #{client.token}"},
      {"Content-Type", "application/json"},
      {"Accept", "application/json"}
    ]

    case request(:post, url, headers, Poison.encode!(%{})) do
      {:ok, %{status_code: 200, body: body}} ->
        {:ok, Poison.decode!(body)["id"]}
      {:ok, response} ->
        {:error, {:conversation_create_failed, response.status_code, response.body}}
      {:error, reason} ->
        {:error, {:request_failed, inspect(reason)}}
    end
  end

  def create_response(%__MODULE__{} = client, conversation_id, user_message) do
    url =
      "#{client.endpoint}/agents/conversations/#{conversation_id}/responses?api-version=#{@default_api_version}"

    body = %{
      input: [%{role: "user", content: user_message}]
    }

    headers = [
      {"Authorization", "Bearer #{client.token}"},
      {"Content-Type", "application/json"},
      {"Accept", "application/json"}
    ]

    case request(:post, url, headers, Poison.encode!(body)) do
      {:ok, %{status_code: 200, body: body}} ->
        {:ok, Poison.decode!(body)}
      {:ok, response} ->
        {:error, {:response_create_failed, response.status_code, response.body}}
      {:error, reason} ->
        {:error, {:request_failed, inspect(reason)}}
    end
  end

  defp request(method, url, headers, body) do
    content =
      if body == nil or body == "" do
        :no_body
      else
        {:raw, body}
      end

    try do
      {:ok, {{_version, status_code, _reason}, response_headers, response_body}} =
        :httpc.request(method, url, headers, content)

      %{status_code: status_code, headers: response_headers, body: response_body}
    catch
      :exit, reason ->
        {:error, reason}
    end
  end

  defp fetch_bearer_token do
    case System.cmd("az", ["account", "get-access-token", "--resource",
          @default_token_scope, "--query", "accessToken", "-o", "tsv"]) do
      {0, result} ->
        String.trim(result)
      {_code, _stderr} ->
        raise "Unable to fetch Azure bearer token. Run `az login` first."
    end
  end
end
