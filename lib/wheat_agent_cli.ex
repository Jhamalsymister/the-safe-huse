defmodule WheatAgent.CLI do
  @moduledoc """
  escript entry point for the Wheat Agent certified CLI.
  Invoked by the kilo ai Windows widget .exe via WSL.
  """

  def main(argv) do
    endpoint = System.get_env("WHEAT_AGENT_ENDPOINT") ||
      "https://jhamalsymister-7663-resource.services.ai.azure.com/api/projects/jhamalsymister-7663"
    agent_name = System.get_env("WHEAT_AGENT_NAME") || "wheat-agent-g5896ys3gd"
    user_message = List.first(argv) || "Hi wheat-agent-g5896ys3gd"

    IO.puts("kilo ai · jhamal symister persona ai · wheat-agent-wsl")
    IO.puts("Agent: #{agent_name}")
    IO.puts("Endpoint: #{endpoint}")
    IO.puts("")

    case WheatAgent.Client.start_link(endpoint, agent_name) do
      {:ok, client} ->
        IO.puts("Connected to Foundry agent.")
        case WheatAgent.Client.create_conversation(client) do
          {:ok, conversation_id} ->
            IO.puts("Conversation: #{conversation_id}")
            case WheatAgent.Client.create_response(client, conversation_id, user_message) do
              {:ok, response} ->
                output = Map.get(response, "output_text", "")
                IO.puts("Response: #{output}")
                :ok
              {:error, reason} ->
                IO.puts("Response error: #{inspect(reason)}")
                1
            end
          {:error, reason} ->
            IO.puts("Conversation error: #{inspect(reason)}")
            1
        end
      {:error, reason} ->
        IO.puts("Connection error: #{inspect(reason)}")
        IO.puts("Set AZURE_ACCESS_TOKEN or run `az login` in WSL.")
        1
    end
  end
end
