/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";

import React from "react";
import TestRenderer, { act } from "react-test-renderer";

import { useSystemTheme } from "@solisware/electron-theme-sync";
import { test } from "../framework/test-framework.mjs";
import { loadRendererStore } from "../utils/load-modules.mjs";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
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

function restoreWindow(previousWindow) {
  if (previousWindow) {
    Object.defineProperty(globalThis, "window", previousWindow);
  } else {
    delete globalThis.window;
  }
}

function testHook(name, run) {
  test(name, async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    let renderer;

    function mount(bridge, element) {
      globalThis.window = { electronThemeSync: bridge };
      renderer = TestRenderer.create(element);
    }

    function unmount() {
      if (renderer) {
        act(() => renderer.unmount());
        renderer = undefined;
      }
    }

    try {
      await run({ mount, unmount });
    } finally {
      try {
        unmount();
      } finally {
        restoreWindow(previousWindow);
      }
    }
  });
}

testHook("shares one bridge subscription across hook instances", async ({ mount, unmount }) => {
  const bridgeHarness = createBridge();
  const snapshots = [];

  function Consumer() {
    snapshots.push(useSystemTheme());
    return null;
  }

  await act(async () => {
    mount(
      bridgeHarness.bridge,
      React.createElement(React.Fragment, null, React.createElement(Consumer), React.createElement(Consumer))
    );
  });

  assert.equal(bridgeHarness.subscriptionCount, 1);
  assert.equal(snapshots.at(-1).isReady, true);

  unmount();
  assert.equal(bridgeHarness.unsubscriptionCount, 1);
});

testHook("does not let a delayed initial response overwrite a newer broadcast", async ({ mount }) => {
  const initial = deferred();
  const bridgeHarness = createBridge(initial.promise);
  let latest;

  function Consumer() {
    latest = useSystemTheme();
    return null;
  }

  act(() => {
    mount(bridgeHarness.bridge, React.createElement(Consumer));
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
});

testHook("rolls back optimistic state and exposes setMode failures", async ({ mount }) => {
  const bridgeHarness = createBridge(Promise.resolve({ mode: "light", isDark: false }));
  bridgeHarness.bridge.setMode = async () => {
    throw new Error("IPC failed");
  };
  let latest;

  function Consumer() {
    latest = useSystemTheme();
    return null;
  }

  await act(async () => {
    mount(bridgeHarness.bridge, React.createElement(Consumer));
  });
  await act(async () => {
    await assert.rejects(latest.setMode("dark"), /IPC failed/);
  });

  assert.equal(latest.mode, "light");
  assert.match(latest.error.message, /IPC failed/);
});

const system = { mode: "system", isDark: false };
const light = { mode: "light", isDark: false };
const dark = { mode: "dark", isDark: true };

function testOrdering(name, run, { delayInitial = false } = {}) {
  test(name, async () => {
    const store = await loadRendererStore();
    const initial = deferred();
    const writes = [];
    let broadcast;
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    globalThis.window = {
      electronThemeSync: {
        getState: () => initial.promise,
        setMode() {
          const write = deferred();
          writes.push(write);
          return write.promise;
        },
        onStateChanged(listener) {
          broadcast = listener;
          return () => {};
        },
      },
    };
    const unsubscribe = store.subscribeToThemeStore(() => {});
    try {
      if (!delayInitial) {
        initial.resolve(system);
        await initial.promise;
      }
      await run({
        initial, writes, broadcast,
        setMode: store.setThemeStoreMode,
        snapshot: store.getThemeStoreSnapshot,
      });
    } finally {
      unsubscribe();
      restoreWindow(previousWindow);
    }
  });
}

testOrdering("two rejected writes restore the confirmed theme", async ({ setMode, writes, snapshot }) => {
  const first = setMode("dark");
  const second = setMode("light");
  writes[0].reject(new Error("first"));
  await assert.rejects(first, /first/);
  assert.equal(snapshot().mode, "light");
  assert.equal(snapshot().error, null);
  writes[1].reject(new Error("second"));
  await assert.rejects(second, /second/);
  assert.equal(snapshot().mode, "system");
  assert.match(snapshot().error.message, /second/);
});

for (const failureFirst of [false, true]) {
  const order = failureFirst ? "after" : "before";
  testOrdering(`earlier success arriving ${order} the latest failure supplies rollback state`,
    async ({ setMode, writes, snapshot }) => {
      const first = setMode("dark");
      const second = setMode("light");
      const failSecond = async () => {
        writes[1].reject(new Error("second"));
        await assert.rejects(second, /second/);
      };
      if (failureFirst) {
        await failSecond();
        assert.equal(snapshot().mode, "system");
      }
      writes[0].resolve(dark);
      await first;
      if (!failureFirst) {
        assert.equal(snapshot().mode, "light");
        await failSecond();
      }
      assert.equal(snapshot().mode, "dark");
      assert.equal(snapshot().isDark, true);
      assert.match(snapshot().error.message, /second/);
    });
}

for (const rejectFirst of [true, false]) {
  const outcome = rejectFirst ? "failure" : "success";
  testOrdering(`late ${outcome} cannot override a newer success`, async ({ setMode, writes, snapshot }) => {
    const first = setMode("dark");
    const second = setMode("light");
    writes[1].resolve(light);
    await second;
    if (rejectFirst) {
      writes[0].reject(new Error("first"));
      await assert.rejects(first, /first/);
    } else {
      writes[0].resolve(dark);
      await first;
    }
    assert.deepEqual(snapshot(), { ...light, isReady: true, error: null });
  });
}

for (const fail of [false, true]) {
  const outcome = fail ? "failure" : "success";
  testOrdering(`initial read preserves an optimistic selection until write ${outcome}`,
    async ({ initial, setMode, writes, snapshot }) => {
      const change = setMode("dark");
      initial.resolve(light);
      await initial.promise;
      assert.equal(snapshot().mode, "dark");
      assert.equal(snapshot().isReady, true);
      if (fail) {
        writes[0].reject(new Error("failed"));
        await assert.rejects(change, /failed/);
        assert.equal(snapshot().mode, "light");
        assert.match(snapshot().error.message, /failed/);
      } else {
        writes[0].resolve(dark);
        await change;
        assert.deepEqual(snapshot(), { ...dark, isReady: true, error: null });
      }
    }, { delayInitial: true });
}

testOrdering("a delayed initial read cannot replace a confirmed write",
  async ({ initial, setMode, writes, snapshot }) => {
    const change = setMode("dark");
    writes[0].resolve(dark);
    await change;
    initial.resolve(light);
    await initial.promise;
    assert.deepEqual(snapshot(), { ...dark, isReady: true, error: null });
  }, { delayInitial: true });

testOrdering("a broadcast supersedes pending responses and supplies rollback state",
  async ({ setMode, writes, snapshot, broadcast }) => {
    const first = setMode("dark");
    const second = setMode("system");
    broadcast(light);
    writes[0].resolve(dark);
    await first;
    writes[1].reject(new Error("failed"));
    await assert.rejects(second, /failed/);
    assert.equal(snapshot().mode, "light");
    assert.match(snapshot().error.message, /failed/);
  });

testOrdering("a late initial failure cannot replace a newer write error",
  async ({ initial, setMode, writes, snapshot }) => {
    const change = setMode("dark");
    writes[0].reject(new Error("write failed"));
    await assert.rejects(change, /write failed/);
    initial.reject(new Error("read failed"));
    await assert.rejects(initial.promise, /read failed/);
    assert.equal(snapshot().isReady, false);
    assert.match(snapshot().error.message, /write failed/);
  }, { delayInitial: true });

testHook("remount starts with the fallback and clears the previous theme and error", async ({ mount, unmount }) => {
  const first = createBridge(Promise.resolve(dark));
  first.bridge.setMode = async () => {
    throw new Error("old error");
  };
  const initial = deferred();
  const second = createBridge(initial.promise);
  const snapshots = [];

  function Consumer() {
    snapshots.push(useSystemTheme());
    return null;
  }

  await act(async () => {
    mount(first.bridge, React.createElement(Consumer));
  });
  await act(async () => {
    await assert.rejects(snapshots.at(-1).setMode("light"), /old error/);
  });
  assert.equal(snapshots.at(-1).mode, "dark");
  assert.match(snapshots.at(-1).error.message, /old error/);
  unmount();

  snapshots.length = 0;
  act(() => {
    mount(second.bridge, React.createElement(Consumer));
  });
  const { setMode, ...firstRender } = snapshots[0];
  assert.deepEqual(firstRender, { ...system, isReady: false, error: null });
  await act(async () => {
    initial.resolve(light);
    await initial.promise;
  });
  assert.equal(snapshots.at(-1).isReady, true);
  assert.equal(snapshots.at(-1).mode, "light");
});

for (const fails of [false, true]) {
  const outcome = fails ? "failure" : "success";
  test(`ignores late write ${outcome} from a previous subscription`, async () => {
    const store = await loadRendererStore();
    const oldRead = deferred();
    const oldWrite = deferred();
    const first = createBridge(oldRead.promise);
    first.bridge.setMode = () => oldWrite.promise;
    const initial = deferred();
    const second = createBridge(initial.promise);
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    globalThis.window = { electronThemeSync: first.bridge };
    const unsubscribe = store.subscribeToThemeStore(() => {});
    const change = store.setThemeStoreMode("dark");
    unsubscribe();

    globalThis.window = { electronThemeSync: second.bridge };
    const cleanup = store.subscribeToThemeStore(() => {});
    try {
      first.emit(dark);
      oldRead.resolve(dark);
      await oldRead.promise;
      if (fails) {
        oldWrite.reject(new Error("old failure"));
        await assert.rejects(change, /old failure/);
      } else {
        oldWrite.resolve(dark);
        await change;
      }
      assert.deepEqual(store.getThemeStoreSnapshot(), { ...system, isReady: false, error: null });
      initial.resolve(light);
      await initial.promise;
      assert.deepEqual(store.getThemeStoreSnapshot(), { ...light, isReady: true, error: null });
    } finally {
      cleanup();
      restoreWindow(previousWindow);
    }
  });
}

test("cleans up independent subscriptions that reuse a callback", async () => {
  const store = await loadRendererStore();
  const harness = createBridge();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  globalThis.window = { electronThemeSync: harness.bridge };
  const listener = () => {};
  const first = store.subscribeToThemeStore(listener);
  const second = store.subscribeToThemeStore(listener);
  try {
    assert.equal(harness.subscriptionCount, 1);
    first();
    first();
    assert.equal(harness.unsubscriptionCount, 0);
    second();
    second();
    assert.equal(harness.unsubscriptionCount, 1);

    const third = store.subscribeToThemeStore(listener);
    try {
      first();
      assert.equal(harness.subscriptionCount, 2);
      assert.equal(harness.unsubscriptionCount, 1);
    } finally {
      third();
    }
    assert.equal(harness.unsubscriptionCount, 2);
  } finally {
    first();
    second();
    restoreWindow(previousWindow);
  }
});

test("keeps the confirmed state and pending write until the last subscriber leaves", async () => {
  const store = await loadRendererStore();
  const first = createBridge(Promise.resolve(light));
  const write = deferred();
  first.bridge.setMode = () => write.promise;
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  globalThis.window = { electronThemeSync: first.bridge };
  const unsubscribe = store.subscribeToThemeStore(() => {});
  const cleanup = store.subscribeToThemeStore(() => {});
  try {
    await Promise.resolve();
    const change = store.setThemeStoreMode("dark");
    unsubscribe();
    assert.equal(first.unsubscriptionCount, 0);
    assert.equal(store.getThemeStoreSnapshot().mode, "dark");
    write.reject(new Error("failed"));
    await assert.rejects(change, /failed/);
    assert.equal(store.getThemeStoreSnapshot().mode, "light");
  } finally {
    cleanup();
    restoreWindow(previousWindow);
  }
});
