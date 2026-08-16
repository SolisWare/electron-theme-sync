/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const { app, BrowserWindow, ipcMain } = require("electron");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const { setupThemeSync } = require("../../../dist/cjs/main.js");

const persistPath = process.env.ELECTRON_THEME_SYNC_TEST_PERSIST_PATH;
const resultPath = process.env.ELECTRON_THEME_SYNC_TEST_RESULT_PATH;

if (!persistPath || !resultPath) {
  throw new Error("The integration test paths were not provided.");
}

let controller;
let window;
let finished = false;

function finish(result) {
  if (finished) {
    return;
  }

  finished = true;
  const persisted = (() => {
    try {
      return JSON.parse(readFileSync(join(persistPath, "theme-sync.json"), "utf8"));
    } catch {
      return null;
    }
  })();

  writeFileSync(resultPath, JSON.stringify({ ...result, persisted }), "utf8");
  controller?.dispose();
  window?.destroy();
  app.quit();
}

ipcMain.once("electron-theme-sync-test:complete", (_event, result) => {
  finish(result);
});

app.whenReady().then(() => {
  controller = setupThemeSync({ persistPath });
  window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      // This fixture loads the package directly instead of bundling its preload
      // import as an application normally would.
      sandbox: false,
    },
  });

  window.webContents.on("render-process-gone", (_event, details) => {
    finish({ ok: false, error: `Renderer process exited: ${details.reason}` });
  });
  void window.loadFile(join(__dirname, "renderer.html")).catch((error) => {
    finish({ ok: false, error: error.stack ?? String(error) });
  });
});

setTimeout(() => {
  finish({ ok: false, error: "Renderer did not complete within 15 seconds." });
}, 15_000);
