# Building RIGCAM as a Windows x64 `.exe`

Copyright (C) 2026 Jhamal Symister. Licensed under the MIT License.

RIGCAM uses standard, MIT-licensed open-source packaging (`Electron` + `electron-builder`) with no proprietary assets or third-party installers.

## Option 1: Build Automatically on GitHub (Recommended)

1. Push this repository to GitHub.
2. Open the **Actions** tab in your GitHub repository.
3. Select **Build Windows x64** and click **Run workflow**.
4. When it completes, download the **RIGCAM-Windows-x64** artifact containing both the NSIS installer and the portable `.exe`.

## Option 2: Build Locally on Windows (Node.js 22+)

```bash
npm install
npx vite build --base=./
npm install --no-save electron electron-builder
npx electron-builder --win --x64 --config electron-builder.yml
```

Your executables will be generated inside the `release/` folder.

## Connecting Multiplayer from the `.exe`

1. Publish the RIGCAM web app so the live Express + WebSocket multiplayer server (`server.ts`) is hosted over HTTPS/WSS.
2. Launch `RIGCAM.exe`, select **Multiplayer**, paste your published URL (for example `https://your-rigcam-url.run.app`) into **Server URL**, choose a Room Code, and click **Join Match**.
