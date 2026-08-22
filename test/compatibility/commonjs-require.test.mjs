/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { test } from "../framework/test-framework.mjs";

const require = createRequire(import.meta.url);
const mockRequire = require("mock-require");

// In plain Node.js, requiring `electron` resolves its desktop executable rather
// than the runtime APIs. Compatibility tests only need to verify this package's
// CommonJS entry points, so keep Electron's installer and binary out of scope.
mockRequire("electron", {
  contextBridge: {},
  ipcMain: {},
  ipcRenderer: {},
  nativeTheme: {},
  webContents: {},
});

test("requires every CommonJS entry point", () => {
  assert.equal(typeof require("@solisware/electron-theme-sync").useSystemTheme, "function");
  assert.equal(typeof require("@solisware/electron-theme-sync/main").setupThemeSync, "function");
  assert.equal(
    typeof require("@solisware/electron-theme-sync/preload").exposeThemeSyncBridge,
    "function"
  );
});
