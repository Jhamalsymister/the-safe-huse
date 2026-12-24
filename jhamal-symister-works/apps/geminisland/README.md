# GeminIsland

Copyright (C) 2026 Jhamal Symister. GNU General Public License v2.0 (see LICENSE.txt).

Shared 3D voxel island where people can sculpt creations and explore together.
Original work by Jhamal Symister.

Live site: https://jhamal-symister-geminiland.vercel.app
Source originally published at https://github.com/Jhamalsymister/jhamal-symister-geminiland

## Secrets

This copy does not include live API keys or Firebase credentials.

Create the local signing secret, and copy any keys you already own, with:

```bash
bash .cursor/create-secrets.sh
```

That script writes a random `CREATOR_HMAC_SECRET` into the gitignored file `.env`. It copies `GEMINI_API_KEY` and Firebase values only when those names are already set in your environment.

- Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) while signed in to your own Google account, then set `GEMINI_API_KEY`.
- Create a Firebase web app in [Firebase Console](https://console.firebase.google.com/) for a project you own, then set `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, and `FIREBASE_APP_ID`. The script writes those values to the gitignored file `firebase-applet-config.local.json`.

Never commit real keys, and never paste them into chat or source files.

## Run

```bash
npm install
npm run dev
```

`npm run dev` reads `GEMINI_API_KEY` and `CREATOR_HMAC_SECRET` from the gitignored `.env` file when those names are not already set in the environment. The environment start script keeps the app on port 3001.
