/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { test } from "../framework/test-framework.mjs";
import { loadElectronEntry } from "../utils/load-modules.mjs";
import { createElectronMainMock } from "../utils/electron-main-mock.mjs";

const electronMock = createElectronMainMock();

const { setupThemeSync } = await loadElectronEntry("main", electronMock);

async function withTemporaryDirectory(callback) {
  const directory = await mkdtemp(join(tmpdir(), "electron-theme-sync-test-"));
  try {
    await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("registers handlers and removes them with idempotent disposal", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const controller = setupThemeSync({ persistPath });

    assert.equal(typeof controller.dispose, "function");
    assert.equal(electronMock.handlers.size, 2);
    assert.equal(electronMock.nativeTheme.listenerCount("updated"), 1);
    assert.throws(() => setupThemeSync({ persistPath }), /already been called/);

    controller.dispose();
    controller.dispose();

    assert.equal(electronMock.handlers.size, 0);
    assert.equal(electronMock.nativeTheme.listenerCount("updated"), 0);
  });
});

for (const channel of ["electron-theme-sync:get-state", "electron-theme-sync:set-mode"]) {
  test(`preserves the theme and handler when ${channel} is taken`, async () => {
    await withTemporaryDirectory(async (persistPath) => {
      await writeFile(join(persistPath, "theme-sync.json"), '{"mode":"dark"}');
      const { nativeTheme, ipcMain, handlers } = electronMock;
      nativeTheme.themeSource = "light";
      const existingHandler = () => {};
      ipcMain.handle(channel, existingHandler);
      try {
        assert.throws(() => setupThemeSync({ persistPath }), /already registered/);
        assert.equal(handlers.size, 1);
        assert.equal(handlers.get(channel), existingHandler);
        assert.equal(nativeTheme.listenerCount("updated"), 0);
        assert.equal(nativeTheme.themeSource, "light");
      } finally {
        ipcMain.removeHandler(channel);
      }

      const controller = setupThemeSync({ persistPath });
      try {
        assert.equal(handlers.size, 2);
        assert.equal(nativeTheme.listenerCount("updated"), 1);
        assert.equal(nativeTheme.themeSource, "dark");
      } finally {
        controller.dispose();
      }
    });
  });
}

// Run before other writes so the first temporary filename has sequence zero.
test("preserves an existing temporary file when a save collides", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const filePath = join(persistPath, "theme-sync.json");
    const collision = `theme-sync.json.${process.pid}.0.tmp`;
    const collisionPath = join(persistPath, collision);
    await writeFile(filePath, '{"mode":"system"}');
    await writeFile(collisionPath, "existing file");
    const controller = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();
    try {
      assert.deepEqual(setMode({ sender }, "dark"), { mode: "dark", isDark: true });
      assert.equal(await readFile(filePath, "utf8"), '{"mode":"system"}');
      assert.equal(await readFile(collisionPath, "utf8"), "existing file");

      setMode({ sender }, "light");
      assert.deepEqual(JSON.parse(await readFile(filePath, "utf8")), { mode: "light" });
      assert.equal(await readFile(collisionPath, "utf8"), "existing file");
    } finally {
      controller.dispose();
    }
  });
});

test("removes its temporary file after a failed rename and can save again", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const fileName = "theme-sync.json";
    const filePath = join(persistPath, fileName);
    await mkdir(filePath);
    const controller = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();
    try {
      assert.deepEqual(setMode({ sender }, "dark"), { mode: "dark", isDark: true });
      assert.deepEqual(await readdir(persistPath), [fileName]);

      await rm(filePath, { recursive: true });
      setMode({ sender }, "light");
      assert.deepEqual(JSON.parse(await readFile(filePath, "utf8")), { mode: "light" });
      assert.deepEqual(await readdir(persistPath), [fileName]);
    } finally {
      controller.dispose();
    }
  });
});

test("persists valid modes and coalesces duplicate broadcasts", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const controller = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();
    electronMock.sentMessages.length = 0;

    const state = setMode({ sender }, "dark");
    await Promise.resolve();

    assert.deepEqual(state, { mode: "dark", isDark: true });
    assert.deepEqual(
      JSON.parse(await readFile(join(persistPath, "theme-sync.json"), "utf8")),
      { mode: "dark" }
    );
    assert.equal(electronMock.sentMessages.length, 1);
    assert.deepEqual(electronMock.sentMessages[0].state, state);

    controller.dispose();
  });
});

test("writes custom filenames atomically without leaving temporary files", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const controller = setupThemeSync({ persistPath, fileName: "appearance.json" });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();

    setMode({ sender }, "light");
    setMode({ sender }, "dark");

    assert.deepEqual(
      JSON.parse(await readFile(join(persistPath, "appearance.json"), "utf8")),
      { mode: "dark" }
    );
    assert.deepEqual(await readdir(persistPath), ["appearance.json"]);

    controller.dispose();
  });
});

test("rejects embedded null characters before registering IPC or changing the theme", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const { nativeTheme, handlers } = electronMock;
    nativeTheme.themeSource = "dark";
    let controller;
    try {
      assert.throws(() => {
        controller = setupThemeSync({ persistPath, fileName: "theme\0sync.json" });
      }, { name: "TypeError", message: /null character/ });
    } finally {
      controller?.dispose();
    }
    assert.equal(handlers.size, 0);
    assert.equal(nativeTheme.listenerCount("updated"), 0);
    assert.equal(nativeTheme.themeSource, "dark");
  });
});

test("rejects filenames that can escape the persistence directory", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const invalidFileNames = [
      "",
      ".",
      "..",
      "../theme.json",
      "nested/theme.json",
      "nested\\theme.json",
      join(persistPath, "theme.json"),
    ];

    for (const fileName of invalidFileNames) {
      assert.throws(
        () => setupThemeSync({ persistPath, fileName }),
        /fileName must be a file name/
      );
    }

    assert.equal(electronMock.handlers.size, 0);
  });
});

test("keeps theme changes working when persistence fails", async () => {
  await withTemporaryDirectory(async (directory) => {
    const persistPath = join(directory, "not-a-directory");
    await writeFile(persistPath, "existing file", "utf8");
    const controller = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();

    assert.deepEqual(setMode({ sender }, "dark"), { mode: "dark", isDark: true });
    assert.equal(await readFile(persistPath, "utf8"), "existing file");

    controller.dispose();
  });
});

test("rejects invalid IPC values before mutation or persistence", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    electronMock.nativeTheme.themeSource = "system";
    const controller = setupThemeSync({ persistPath });
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const sender = electronMock.createWebContents();

    assert.throws(() => setMode({ sender }, "sepia"), /invalid theme mode/);
    assert.equal(electronMock.nativeTheme.themeSource, "system");

    controller.dispose();
  });
});

test("broadcasts only to subscribed live renderer windows", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const controller = setupThemeSync({ persistPath });
    const getState = electronMock.handlers.get("electron-theme-sync:get-state");
    const setMode = electronMock.handlers.get("electron-theme-sync:set-mode");
    const firstRenderer = electronMock.createWebContents();
    const secondRenderer = electronMock.createWebContents();
    const unrelatedRenderer = electronMock.createWebContents();

    getState({ sender: firstRenderer });
    getState({ sender: firstRenderer });
    getState({ sender: secondRenderer });
    assert.equal(firstRenderer.listenerCount("destroyed"), 1);
    electronMock.sentMessages.length = 0;

    setMode({ sender: firstRenderer }, "dark");
    await Promise.resolve();

    assert.deepEqual(
      electronMock.sentMessages.map((message) => message.sender),
      [firstRenderer, secondRenderer]
    );
    assert.equal(
      electronMock.sentMessages.some((message) => message.sender === unrelatedRenderer),
      false
    );

    secondRenderer.destroy();
    electronMock.sentMessages.length = 0;
    electronMock.nativeTheme.emit("updated");
    await Promise.resolve();

    assert.deepEqual(
      electronMock.sentMessages.map((message) => message.sender),
      [firstRenderer]
    );

    controller.dispose();
    assert.equal(firstRenderer.listenerCount("destroyed"), 0);
    assert.equal(secondRenderer.listenerCount("destroyed"), 0);
  });
});

test("removes a subscriber when sending to it fails", async () => {
  await withTemporaryDirectory(async (persistPath) => {
    const controller = setupThemeSync({ persistPath });
    const getState = electronMock.handlers.get("electron-theme-sync:get-state");
    const failingRenderer = electronMock.createWebContents();

    getState({ sender: failingRenderer });
    failingRenderer.throwOnSend = true;
    electronMock.nativeTheme.emit("updated");
    await Promise.resolve();

    assert.equal(failingRenderer.listenerCount("destroyed"), 0);
    controller.dispose();
  });
});
