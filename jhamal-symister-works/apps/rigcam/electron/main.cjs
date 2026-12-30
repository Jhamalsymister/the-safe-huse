// Copyright (C) 2026 Jhamal Symister
// Licensed under the MIT License.

const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');

// Allow WebGL hardware acceleration for smooth 3D rendering
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 900,
    minHeight: 560,
    title: 'RIGCAM',
    backgroundColor: '#0c0e0f',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  // Restrict navigation to the bundled local app only
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
    }
  });

  // Allow pointer lock requests from the local game canvas
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'pointerLock');
  });

  const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
  win.loadFile(indexPath);
}

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
