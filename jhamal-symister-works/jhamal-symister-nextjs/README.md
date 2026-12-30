# Jhamal Symister — Next.js

Copyright (C) 2026 Jhamal Symister. Licensed under the GNU General Public License v2.0.

Minimal Next.js (App Router) + Node starter for the works of
**Jhamal Symister, Ajax** — GEO Satellite QKD Lab, Volcanic Ash Forecast,
and Foundry by Jhamal Symister. Gold style, no secrets, no accounts.

Drawn by Jhamal Symister, Ajax · jhamalsymister@gmail.com

## Commands

```bash
npm install        # install next, react, react-dom (once)
node open.js       # start dev server + open http://localhost:3000 in your browser
npm run dev        # dev server only (http://localhost:3000)
npm run build      # production build (verifies the app)
npm run start      # serve the production build
npm run open       # same as: node open.js
node open.js --port 3001   # use a different port
```

`open.js` is cross-platform Node: Windows (`start`), macOS (`open`),
Linux (`xdg-open`). It waits until the dev server answers, opens the
browser once, and Ctrl-C stops the server.

Requires Node.js 18.18+ (built and verified on Node 24).

## Layout

```
app/
  layout.js     root layout + metadata
  page.js       home page: works cards + credit
  globals.css   gold theme
open.js         Node launcher: dev server + browser
next.config.mjs
package.json    scripts: dev / build / start / open
```

## Licence

under the GNU GPL v2.0 or later; paid packs and commercial licences
via https://jhamalsymister.gumroad.com