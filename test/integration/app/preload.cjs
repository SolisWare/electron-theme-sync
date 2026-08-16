/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const { contextBridge, ipcRenderer } = require("electron");
const { exposeThemeSyncBridge } = require("../../../dist/cjs/preload.js");

exposeThemeSyncBridge();

contextBridge.exposeInMainWorld("integrationTest", {
  complete: (result) => ipcRenderer.send("electron-theme-sync-test:complete", result),
});
