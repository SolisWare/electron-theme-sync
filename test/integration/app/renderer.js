/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

async function run() {
  try {
    const initial = await window.electronThemeSync.getState();
    const broadcastPromise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("No theme state broadcast was received."));
      }, 5_000);
      const unsubscribe = window.electronThemeSync.onStateChanged((state) => {
        if (state.mode === "dark") {
          clearTimeout(timeout);
          unsubscribe();
          resolve(state);
        }
      });
    });

    const updated = await window.electronThemeSync.setMode("dark");
    const broadcast = await broadcastPromise;
    window.integrationTest.complete({ ok: true, initial, updated, broadcast });
  } catch (error) {
    window.integrationTest.complete({
      ok: false,
      error: error instanceof Error ? error.stack : String(error),
    });
  }
}

void run();
