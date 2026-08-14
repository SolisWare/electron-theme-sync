/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { test } from "../framework/test-framework.mjs";
import { createElectronMainMock } from "../utils/electron-main-mock.mjs";

const require = createRequire(import.meta.url);
const mockRequire = require("mock-require");
const electronMock = createElectronMainMock();

mockRequire("electron", electronMock);
const { setupThemeSync } = require("electron-theme-sync/main");

async function withTemporaryDirectory(callback) {
  const directory = await mkdtemp(join(tmpdir(), "electron-theme-sync-test-"));
  try {
    await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("registers handlers and removes them with idempotent cleanup", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const cleanup = setupThemeSync({ persistPath });

    assert.equal(electronMock.handlers.size, 2);
    assert.equal(electronMock.nativeTheme.listenerCount("updated"), 1);
    assert.throws(() => setupThemeSync({ persistPath }), /already been called/);

    cleanup();
    cleanup();

    assert.equal(electronMock.handlers.size, 0);
    assert.equal(electronMock.nativeTheme.listenerCount("updated"), 0);
  });
});

test("persists valid modes and coalesces duplicate broadcasts", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const cleanup = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    electronMock.sentMessages.length = 0;

    const state = setMode({}, "dark");
    await Promise.resolve();

    assert.deepEqual(state, { mode: "dark", isDark: true });
    assert.deepEqual(
      JSON.parse(await readFile(join(persistPath, "theme-sync.json"), "utf8")),
      { mode: "dark" }
    );
    assert.equal(electronMock.sentMessages.length, 1);
    assert.deepEqual(electronMock.sentMessages[0].state, state);

    cleanup();
  });
});

test("rejects invalid IPC values before mutation or persistence", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    electronMock.nativeTheme.themeSource = "system";
    const cleanup = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");

    assert.throws(() => setMode({}, "sepia"), /invalid theme mode/);
    assert.equal(electronMock.nativeTheme.themeSource, "system");

    cleanup();
  });
});
