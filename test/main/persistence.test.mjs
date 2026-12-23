/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { test } from "../framework/test-framework.mjs";
import { createElectronMainMock } from "../utils/electron-main-mock.mjs";

const require = createRequire(import.meta.url);
const mockRequire = require("mock-require");
const electronMock = createElectronMainMock();

mockRequire("electron", electronMock);
const mainEntryPath = require.resolve("@solisware/electron-theme-sync/main");
delete require.cache[mainEntryPath];
const { setupThemeSync } = require(mainEntryPath);

const settings = (contents) => (path) => writeFile(path, contents, "utf8");

for (const [scenario, prepare, expected] of [
  ["saved dark mode", settings('{"mode":"dark"}'), "dark"],
  ["saved light mode", settings('{"mode":"light"}'), "light"],
  ["saved system mode", settings('{"mode":"system"}'), "system"],
  ["missing file", undefined, "system"],
  ["directory in place of the settings file", mkdir, "system"],
  ["malformed JSON", settings("not-json"), "system"],
  ["missing mode", settings("{}"), "system"],
  ["invalid mode", settings('{"mode":"sepia"}'), "system"],
]) {
  test(`applies ${expected} on startup with ${scenario}`, async () => {
    const persistPath = await mkdtemp(join(tmpdir(), "electron-theme-sync-persist-"));
    let controller;
    try {
      await prepare?.(join(persistPath, "theme-sync.json"));
      electronMock.nativeTheme.themeSource = expected === "dark" ? "light" : "dark";
      controller = setupThemeSync({ persistPath });
      assert.equal(electronMock.nativeTheme.themeSource, expected);
    } finally {
      controller?.dispose();
      await rm(persistPath, { recursive: true, force: true });
    }
  });
}
