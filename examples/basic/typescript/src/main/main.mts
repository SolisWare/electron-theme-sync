/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { app, BrowserWindow } from "electron";
import { setupThemeSync, type ThemeSyncController } from "@solisware/electron-theme-sync/main";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const currentDirectory = dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
let themeSync: ThemeSyncController | null = null;

async function startApplication(): Promise<void> {
  await app.whenReady();

  // Package integration (main): setupThemeSync() restores the saved mode,
  // registers the validated IPC handlers used by the hook, listens to
  // nativeTheme, and broadcasts resolved changes to renderers using the hook.
  // Set it up before creating a window so the first hook request can be answered.
  themeSync = setupThemeSync({
    persistPath: app.getPath("userData"),
  });

  await createWindow();
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 880,
    height: 620,
    minWidth: 680,
    minHeight: 520,
    backgroundColor: "#111827",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: join(currentDirectory, "preload.cjs"),
    },
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    console.error(`Renderer failed to load (${errorCode}): ${errorDescription}`);
  });

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    console.error(`Renderer process exited: ${details.reason}`);
  });

  await mainWindow.loadFile(join(currentDirectory, "../renderer/index.html"));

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

function handleStartupError(error: unknown): void {
  console.error("Failed to start the Electron theme example:", error);
  app.quit();
}

void startApplication().catch(handleStartupError);
