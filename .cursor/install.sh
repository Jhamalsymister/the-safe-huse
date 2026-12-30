#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

set -euo pipefail
[ ! -d '/agent/repos/the-safe-huse' ] || cd '/agent/repos/the-safe-huse' || exit $?
cd "$(dirname "$0")/.."

sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  python3.12-venv \
  libsdl2-2.0-0 \
  libsdl2-image-2.0-0 \
  libsdl2-mixer-2.0-0 \
  libsdl2-ttf-2.0-0 \
  libportaudio2 \
  portaudio19-dev \
  erlang-nox \
  erlang-dev \
  unzip

if [ ! -x /opt/elixir-1.18.6/bin/elixir ]; then
  curl -fsSL -o /tmp/elixir-otp-25-1.18.6.zip \
    https://github.com/elixir-lang/elixir/releases/download/v1.18.6/elixir-otp-25.zip
  sudo rm -rf /opt/elixir-1.18.6
  sudo mkdir -p /opt/elixir-1.18.6
  sudo unzip -q /tmp/elixir-otp-25-1.18.6.zip -d /opt/elixir-1.18.6
fi
sudo ln -sfn /opt/elixir-1.18.6/bin/elixir /usr/local/bin/elixir
sudo ln -sfn /opt/elixir-1.18.6/bin/mix /usr/local/bin/mix

/usr/bin/python3 -m venv /home/ubuntu/.venv
/home/ubuntu/.venv/bin/pip install -r requirements.txt
/home/ubuntu/.venv/bin/pip install -r news_requirements.txt
/home/ubuntu/.venv/bin/pip install -r frequency_requirements.txt
/home/ubuntu/.venv/bin/pip install -r jhamal-symister-works/apps/folio/python/requirements.txt

sudo tee /usr/local/bin/python >/dev/null <<'EOF'
#!/bin/sh
exec /home/ubuntu/.venv/bin/python "$@"
EOF
sudo tee /usr/local/bin/python3 >/dev/null <<'EOF'
#!/bin/sh
exec /home/ubuntu/.venv/bin/python "$@"
EOF
sudo tee /usr/local/bin/pip >/dev/null <<'EOF'
#!/bin/sh
exec /home/ubuntu/.venv/bin/pip "$@"
EOF
sudo tee /usr/local/bin/pip3 >/dev/null <<'EOF'
#!/bin/sh
exec /home/ubuntu/.venv/bin/pip "$@"
EOF
sudo chmod 755 /usr/local/bin/python /usr/local/bin/python3 /usr/local/bin/pip /usr/local/bin/pip3

npm install --prefix jhamal-symister-works/apps/folio
npm install --prefix jhamal-symister-works/apps/geminisland
npm install --prefix jhamal-symister-works/apps/world-builder

bash .cursor/create-secrets.sh
