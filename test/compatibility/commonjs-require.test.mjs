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

test("requires every CommonJS entry point", () => {
  assert.equal(typeof require("electron-theme-sync").useSystemTheme, "function");
  assert.equal(typeof require("electron-theme-sync/main").setupThemeSync, "function");
  assert.equal(
    typeof require("electron-theme-sync/preload").exposeThemeSyncBridge,
    "function"
  );
});
