/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";

import { test } from "../framework/test-framework.mjs";

const require = createRequire(import.meta.url);
const mockRequire = require("mock-require");
const ipcRenderer = new EventEmitter();
const invocations = [];
let exposedBridge;

ipcRenderer.invoke = async (channel, value) => {
  invocations.push({ channel, value });
  return { mode: value ?? "system", isDark: value === "dark" };
};

mockRequire("electron", {
  contextBridge: {
    exposeInMainWorld(name, value) {
      assert.equal(name, "electronThemeSync");
      exposedBridge = value;
    },
  },
  ipcRenderer,
});

const { exposeThemeSyncBridge } = require("@solisware/electron-theme-sync/preload");

test("exposes getState and setMode through narrow IPC calls", async () => {
  exposeThemeSyncBridge();

  await exposedBridge.getState();
  await exposedBridge.setMode("dark");

  assert.deepEqual(invocations, [
    { channel: "electron-theme-sync:get-state", value: undefined },
    { channel: "electron-theme-sync:set-mode", value: "dark" },
  ]);
});

test("subscribes and unsubscribes without exposing ipcRenderer", () => {
  const received = [];
  const unsubscribe = exposedBridge.onStateChanged((state) => received.push(state));
  const state = { mode: "light", isDark: false };

  ipcRenderer.emit("electron-theme-sync:state-changed", {}, state);
  assert.equal(unsubscribe(), undefined);
  assert.equal(unsubscribe(), undefined);
  ipcRenderer.emit("electron-theme-sync:state-changed", {}, { mode: "dark", isDark: true });

  assert.deepEqual(received, [state]);
  assert.equal("invoke" in exposedBridge, false);
});
