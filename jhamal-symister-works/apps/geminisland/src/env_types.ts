/**
 * Copyright (C) 2026 Jhamal Symister
 * Licensed under the GNU General Public License v2.0.
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

export interface AppEnv {
  GEMINI_API_KEY?: string;
  CREATOR_HMAC_SECRET?: string;
  HYDROGEN_MODEL?: string;
  HYDROGEN_MODELS?: string;
  NEON_MODEL?: string;
  FALLBACK_MODEL?: string;
  MINIGAME_MODEL?: string;
  WORLD_STATE_PATH?: string;
}

function sanitizeSecretApiKey(raw?: string | null): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  if (
    trimmed === "MY_GEMINI_API_KEY" ||
    trimmed === "YOUR_GEMINI_API_KEY" ||
    trimmed.startsWith("TODO") ||
    trimmed.startsWith("PLACEHOLDER")
  ) {
    return "";
  }
  return trimmed;
}

const LOCAL_ENV_KEYS = new Set(["GEMINI_API_KEY", "CREATOR_HMAC_SECRET"]);

function unquoteEnvValue(raw: string): string {
  const value = raw.trim();
  if (value.length >= 2) {
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote)) {
      return value.slice(1, -1);
    }
  }
  return value;
}

/** Load gitignored `.env` values that the process does not already have. */
export function loadLocalEnvFile(envPath = path.join(path.dirname(url.fileURLToPath(import.meta.url)), "..", ".env")): void {
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const splitAt = line.indexOf("=");
    const key = line.slice(0, splitAt).trim();
    if (!LOCAL_ENV_KEYS.has(key)) continue;
    if (process.env[key]?.trim()) continue;
    process.env[key] = unquoteEnvValue(line.slice(splitAt + 1));
  }
}

export function resolveRuntimeEnv(): AppEnv {
  loadLocalEnvFile();
  const resolvedApiKey = sanitizeSecretApiKey(process.env.GEMINI_API_KEY);

  return {
    GEMINI_API_KEY: resolvedApiKey || undefined,
    CREATOR_HMAC_SECRET: process.env.CREATOR_HMAC_SECRET?.trim() || undefined,
    HYDROGEN_MODEL: process.env.HYDROGEN_MODEL?.trim() || "gemini-4-hydrogen",
    HYDROGEN_MODELS: process.env.HYDROGEN_MODELS?.trim() || undefined,
    NEON_MODEL: process.env.NEON_MODEL?.trim() || "gemini-4-neon",
    FALLBACK_MODEL: process.env.FALLBACK_MODEL?.trim() || "gemini-3.8-flash",
    MINIGAME_MODEL: process.env.MINIGAME_MODEL?.trim() || undefined,
    WORLD_STATE_PATH: process.env.WORLD_STATE_PATH?.trim() || undefined,
  };
}
