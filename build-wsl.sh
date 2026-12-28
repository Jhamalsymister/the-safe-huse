#!/usr/bin/env bash
# WSL build/install script for Azure AI Foundry Wheat Agent (Elixir)
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "==> Ensuring Hex and Rebar are installed"
mix local.hex --force
mix local.rebar --force

echo "==> Fetching Elixir dependencies (poison)"
mix deps.get

echo "==> Compiling Elixir project"
mix compile --force

echo "==> Build completed successfully"
echo "==> Run with: WHEAT_AGENT_ENDPOINT=<endpoint> WHEAT_AGENT_NAME=<agent> AZURE_ACCESS_TOKEN=<token> mix run"
echo "==> DONE: WSL build/install finished with no errors"
