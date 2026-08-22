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

async function withPersistedFile(contents, callback) {
  const persistPath = await mkdtemp(join(tmpdir(), "electron-theme-sync-persist-"));
  await mkdir(persistPath, { recursive: true });
  await writeFile(join(persistPath, "theme-sync.json"), contents, "utf8");
  try {
    await callback(persistPath);
  } finally {
    await rm(persistPath, { recursive: true, force: true });
  }
}

test("restores a valid persisted mode", async () => {
  await withPersistedFile('{"mode":"dark"}', async (persistPath) => {
    const controller = setupThemeSync({ persistPath });
    assert.equal(electronMock.nativeTheme.themeSource, "dark");
    controller.dispose();
  });
});

test("ignores corrupt persisted JSON", async () => {
  await withPersistedFile("not-json", async (persistPath) => {
    electronMock.nativeTheme.themeSource = "system";
    const controller = setupThemeSync({ persistPath });
    assert.equal(electronMock.nativeTheme.themeSource, "system");
    controller.dispose();
  });
});
