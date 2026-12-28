defmodule WheatAgent.MixProject do
  use Mix.Project

  def project do
    [
      app: :wheat_agent_client,
      version: "0.1.0",
      elixir: "~> 1.14",
      start_permanent: Mix.env() == :prod,
      escript: escript_config(),
      deps: deps()
    ]
  end

  defp escript_config do
    [
      main_module: WheatAgent.CLI,
      extensions: [".bat"]
    ]
  end

  def application do
    [
      extra_applications: [:logger, :inets]
    ]
  end

  defp deps do
    [
      {:poison, "~> 5.0"}
    ]
  end
end
