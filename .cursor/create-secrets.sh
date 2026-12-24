#!/usr/bin/env bash
# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.
# Create local secrets that this repository is allowed to generate.
# Third-party keys (Gemini, Firebase) are copied only from the environment.
# Values are never printed.
set -euo pipefail
[ ! -d '/agent/repos/the-safe-huse' ] || cd '/agent/repos/the-safe-huse' || exit $?
cd "$(dirname "$0")/.."

umask 077

APP_DIR="jhamal-symister-works/apps/geminisland"
ENV_FILE="$APP_DIR/.env"
EXAMPLE_FILE="$APP_DIR/.env.example"
LOCAL_FIREBASE="$APP_DIR/firebase-applet-config.local.json"

/usr/bin/python3 - "$ENV_FILE" "$EXAMPLE_FILE" "$LOCAL_FIREBASE" <<'PY'
import json
import os
import secrets
import sys
from pathlib import Path

env_path = Path(sys.argv[1])
example_path = Path(sys.argv[2])
firebase_path = Path(sys.argv[3])

def parse_env(text: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        values[key.strip()] = value
    return values

def render_env(values: dict[str, str]) -> str:
    lines = [
        "# Copyright (C) 2026 Jhamal Symister",
        "# Local secrets. This file is gitignored. Do not commit it.",
        f"GEMINI_API_KEY={values.get('GEMINI_API_KEY', '')}",
        f"CREATOR_HMAC_SECRET={values.get('CREATOR_HMAC_SECRET', '')}",
        "",
    ]
    return "\n".join(lines)

existing = parse_env(env_path.read_text()) if env_path.exists() else parse_env(example_path.read_text())

gemini = os.environ.get("GEMINI_API_KEY", "").strip()
if gemini and not existing.get("GEMINI_API_KEY", "").strip():
    existing["GEMINI_API_KEY"] = gemini

hmac_secret = existing.get("CREATOR_HMAC_SECRET", "").strip()
env_hmac = os.environ.get("CREATOR_HMAC_SECRET", "").strip()
if env_hmac and not hmac_secret:
    existing["CREATOR_HMAC_SECRET"] = env_hmac
elif not hmac_secret:
    existing["CREATOR_HMAC_SECRET"] = secrets.token_hex(32)

env_path.write_text(render_env(existing))
env_path.chmod(0o600)

required = ("FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_PROJECT_ID", "FIREBASE_APP_ID")
if all(os.environ.get(name, "").strip() for name in required):
    firebase_path.write_text(
        json.dumps(
            {
                "projectId": os.environ["FIREBASE_PROJECT_ID"].strip(),
                "appId": os.environ["FIREBASE_APP_ID"].strip(),
                "apiKey": os.environ["FIREBASE_API_KEY"].strip(),
                "authDomain": os.environ["FIREBASE_AUTH_DOMAIN"].strip(),
                "storageBucket": os.environ.get("FIREBASE_STORAGE_BUCKET", "").strip(),
                "messagingSenderId": os.environ.get("FIREBASE_MESSAGING_SENDER_ID", "").strip(),
                "measurementId": os.environ.get("FIREBASE_MEASUREMENT_ID", "").strip(),
                "oAuthClientId": os.environ.get("FIREBASE_OAUTH_CLIENT_ID", "").strip(),
                "recaptchaSiteKey": os.environ.get("FIREBASE_RECAPTCHA_SITE_KEY", "").strip(),
            },
            indent=2,
        )
        + "\n"
    )
    firebase_path.chmod(0o600)

print("Local secret files are ready. Values were not printed.")
print(f"HMAC secret file: {env_path}")
if firebase_path.exists():
    print(f"Firebase local config: {firebase_path}")
else:
    print("Firebase local config was not written. Add your own Firebase web app values to the environment first.")
if not existing.get("GEMINI_API_KEY", "").strip():
    print("GEMINI_API_KEY is empty. Create one in Google AI Studio and set it in the environment.")
PY
