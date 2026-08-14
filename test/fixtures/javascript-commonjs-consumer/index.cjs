/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const assert = require("node:assert/strict");

assert.equal(typeof require("electron-theme-sync").useSystemTheme, "function");
assert.equal(typeof require("electron-theme-sync/main").setupThemeSync, "function");
assert.equal(
  typeof require("electron-theme-sync/preload").exposeThemeSyncBridge,
  "function"
);
