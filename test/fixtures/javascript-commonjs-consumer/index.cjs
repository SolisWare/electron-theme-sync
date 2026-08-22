/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const assert = require("node:assert/strict");
const mockRequire = require("mock-require");

// A plain Node.js consumer check validates exports, not Electron's desktop
// binary. Stub the runtime module so older Node versions do not invoke the
// installer belonging to the current Electron development dependency.
mockRequire("electron", {
  contextBridge: {},
  ipcMain: {},
  ipcRenderer: {},
  nativeTheme: {},
  webContents: {},
});

assert.equal(typeof require("@solisware/electron-theme-sync").useSystemTheme, "function");
assert.equal(typeof require("@solisware/electron-theme-sync/main").setupThemeSync, "function");
assert.equal(
  typeof require("@solisware/electron-theme-sync/preload").exposeThemeSyncBridge,
  "function"
);
