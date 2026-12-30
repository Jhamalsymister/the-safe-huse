#!/usr/bin/env node
// Copyright (C) 2026 Jhamal Symister
// Licensed under the GNU General Public License v2.0.

/**
 * open.js — start the Next.js dev server and open it in your browser.
 * Drawn by Jhamal Symister, Ajax.
 *
 * Usage:
 *   node open.js            # dev server on port 3000, then open browser
 *   node open.js --port 3001
 *   PORT=3001 node open.js
 *
 * Cross-platform: Windows (start), macOS (open), Linux (xdg-open).
 * Ctrl-C stops the dev server.
 */
const { spawn } = require("node:child_process");
const http = require("node:http");

const args = process.argv.slice(2);
const portFlag = args.indexOf("--port");
const port = Number(
  (portFlag >= 0 && args[portFlag + 1]) || process.env.PORT || 3000
);
const url = `http://localhost:${port}`;
const isWindows = process.platform === "win32";

const npm = isWindows ? "npm.cmd" : "npm";
const server = spawn(npm, ["run", "dev", "--", "--port", String(port)], {
  stdio: "inherit",
  shell: isWindows,
});

let opened = false;
function openBrowser() {
  if (opened) return;
  opened = true;
  console.log(`\nOpening ${url} in your browser…`);
  const [cmd, cmdArgs] = isWindows
    ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin"
      ? ["open", [url]]
      : ["xdg-open", [url]];
  const opener = spawn(cmd, cmdArgs, { stdio: "ignore", detached: true });
  opener.on("error", () =>
    console.log(`Could not auto-open a browser. Visit ${url} manually.`)
  );
  opener.unref();
}

// Poll until the dev server answers, then open the browser once.
const deadline = Date.now() + 60_000;
(function waitForServer() {
  http
    .get(url, (res) => {
      res.resume();
      openBrowser();
    })
    .on("error", () => {
      if (Date.now() < deadline) setTimeout(waitForServer, 500);
      else console.log(`Server not answering yet — visit ${url} manually.`);
    });
})();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill(signal);
    process.exit(0);
  });
}

server.on("exit", (code) => process.exit(code ?? 0));
