# RIGCAM

Copyright (C) 2026 Jhamal Symister. Licensed under the MIT License (see LICENSE).

RIGCAM is a 3D block-world tactical shooter with chest-mounted bodycam camera physics, free-aim weapon sway, fisheye lens distortion, destructible crates, and wave combat. The bodycam view is an in-game camera effect. It does not capture, store, or transmit video from a real camera.

Source copied from the public RIGCAM repository without compiled `.exe` binaries.

## Run

```bash
npm install
npm run dev
```

The development server listens on port 3000. Solo waves run in the browser. Multiplayer uses the Express and WebSocket server in `server.ts`.

Windows packaging notes are in `BUILD_WINDOWS_EXE.md`. Keep any Gemini API key in a local gitignored `.env` file. The committed `.env.example` contains placeholders only.

Drawn by Jhamal Symister.
