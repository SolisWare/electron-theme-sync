/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const { app, BrowserWindow } = require("electron");
const { setupThemeSync } = require("@solisware/electron-theme-sync/main");
const { join } = require("node:path");

let mainWindow = null;
let themeSync = null;

async function startApplication() {
  await app.whenReady();

  // Package integration (main): restore the saved mode, register the hook's
  // IPC handlers, and broadcast nativeTheme changes to renderers using the hook.
  themeSync = setupThemeSync({
    persistPath: app.getPath("userData"),
  });

  await createWindow();
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 880,
    height: 620,
    minWidth: 680,
    minHeight: 520,
    backgroundColor: "#111827",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    console.error(`Renderer failed to load (${errorCode}): ${errorDescription}`);
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    console.error(`Renderer process exited: ${details.reason}`);
  });

  await mainWindow.loadFile(join(__dirname, "../renderer/index.html"));

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow().catch(handleStartupError);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.once("before-quit", () => {
  // Remove the package's nativeTheme listener and IPC handlers on shutdown.
  themeSync?.dispose();
  themeSync = null;
});

function handleStartupError(error) {
  console.error("Failed to start the JavaScript theme example:", error);
  app.quit();
}

void startApplication().catch(handleStartupError);
