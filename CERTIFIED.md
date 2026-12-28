# kilo ai · jhamal symister persona ai — Certified Widget

## What was built

**kilo-ai-wheat-widget.exe** — a self-contained, single-file Windows .exe (.NET 8 WPF, `win-x64`) that hosts an app widget for the Azure AI Foundry `wheat-agent-g5896ys3gd` agent, backed by an Elixir/WSL client.

- **Branding:** kilo ai + jhamal symister persona ai
- **Widget:** compact always-on-top desktop widget (send message → Foundry agent → response)
- **Backend:** Elixir `WheatAgent.Client` (Erlang `:httpc`, zero NIF deps) + `WheatAgent.CLI` escript
- **Project endpoint:** `https://jhamalsymister-7663-resource.services.ai.azure.com/api/projects/jhamalsymister-7663`
- **Agent:** `wheat-agent-g5896ys3gd` (model `Kimi-K2.7-Code`)
- **Auth:** `AZURE_ACCESS_TOKEN` (from `az account get-access-token`)

## Files

- `WheatAgent.Widget/` — .NET WPF widget app (source → publishes to `kilo-ai-wheat-widget.exe`)
- `lib/wheat_agent_client.ex` — Elixir Foundry client (`start_link`, `create_conversation`, `create_response`)
- `lib/wheat_agent_cli.ex` — escript entry point (`mix escript.build`)
- `mix.exs` / `mix.lock` — Elixir project + deps (`:poison`)
- `build-wsl.sh` — WSL build/install script (exit 0, no errors)
- `widget.html` — embeddable browser widget
- `CERTIFIED.md` — this file

## Build (WSL)

```bash
cd "C:\Users\PC\Downloads\hvac handbooks"
bash build-wsl.sh
# -> mix compile OK, exit 0
```

The escript: `wheat_agent_client` (run via `wsl ./wheat_agent_client "<msg>"`).

## Publish .exe (Windows)

```powershell
dotnet publish WheatAgent.Widget/WheatAgent.Widget.csproj -c Release -r win-x64 --self-contained -p:PublishSingleFile=true -o WheatAgent.Widget/publish
# -> kilo-ai-wheat-widget.exe (153 MB, self-contained)
```

## Run

Set Azure token, then launch:
```powershell
$env:WHEAT_AGENT_ENDPOINT="https://jhamalsymister-7663-resource.services.ai.azure.com/api/projects/jhamalsymister-7663"
$env:WHEAT_AGENT_NAME="wheat-agent-g5896ys3gd"
.\WheatAgent.Widget\publish\kilo-ai-wheat-widget.exe
```

Note: code-signing certificate not applied (no cert available); the .exe is built but unsigned.
