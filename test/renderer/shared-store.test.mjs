/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";

import React from "react";
import TestRenderer, { act } from "react-test-renderer";

import { test } from "../framework/test-framework.mjs";

let moduleId = 0;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

async function loadFreshHook() {
  moduleId += 1;
  const moduleUrl = new URL(`../../dist/index.js?test=${moduleId}`, import.meta.url);
  return (await import(moduleUrl)).useSystemTheme;
}

function createBridge(initialRequest = Promise.resolve({ mode: "system", isDark: false })) {
  let stateListener;
  let subscriptionCount = 0;
  let unsubscriptionCount = 0;

  return {
    bridge: {
      getState() {
        return initialRequest;
      },
      async setMode(mode) {
        return { mode, isDark: mode === "dark" };
      },
      onStateChanged(listener) {
        stateListener = listener;
        subscriptionCount += 1;
        return () => {
          unsubscriptionCount += 1;
        };
      },
    },
    emit(state) {
      stateListener(state);
    },
    get subscriptionCount() {
      return subscriptionCount;
    },
    get unsubscriptionCount() {
      return unsubscriptionCount;
    },
  };
}

test("shares one bridge subscription across hook instances", async () => {
  const useSystemTheme = await loadFreshHook();
  const bridgeHarness = createBridge();
  globalThis.window = { electronThemeSync: bridgeHarness.bridge };
  const snapshots = [];

  function Consumer() {
    snapshots.push(useSystemTheme());
    return null;
  }

  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(React.Fragment, null, React.createElement(Consumer), React.createElement(Consumer))
    );
  });

  assert.equal(bridgeHarness.subscriptionCount, 1);
  assert.equal(snapshots.at(-1).isReady, true);

  act(() => renderer.unmount());
  assert.equal(bridgeHarness.unsubscriptionCount, 1);
});

test("does not let a delayed initial response overwrite a newer broadcast", async () => {
  const initial = deferred();
  const useSystemTheme = await loadFreshHook();
  const bridgeHarness = createBridge(initial.promise);
  globalThis.window = { electronThemeSync: bridgeHarness.bridge };
  let latest;

  function Consumer() {
    latest = useSystemTheme();
    return null;
  }

  let renderer;
  act(() => {
    renderer = TestRenderer.create(React.createElement(Consumer));
  });
  act(() => {
    bridgeHarness.emit({ mode: "dark", isDark: true });
  });
  await act(async () => {
    initial.resolve({ mode: "light", isDark: false });
    await initial.promise;
  });

  assert.equal(latest.mode, "dark");
  assert.equal(latest.isDark, true);
  act(() => {
    renderer.unmount();
  });
});

test("rolls back optimistic state and exposes setMode failures", async () => {
  const useSystemTheme = await loadFreshHook();
  const bridgeHarness = createBridge(Promise.resolve({ mode: "light", isDark: false }));
  bridgeHarness.bridge.setMode = async () => {
    throw new Error("IPC failed");
  };
  globalThis.window = { electronThemeSync: bridgeHarness.bridge };
  let latest;

  function Consumer() {
    latest = useSystemTheme();
    return null;
  }

  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(Consumer));
  });
  await act(async () => {
    await assert.rejects(latest.setMode("dark"), /IPC failed/);
  });

  assert.equal(latest.mode, "light");
  assert.match(latest.error.message, /IPC failed/);
  act(() => {
    renderer.unmount();
  });
});
