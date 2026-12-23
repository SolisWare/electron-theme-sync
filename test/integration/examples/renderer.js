/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

async function checkTheme(mode, initial) {
  const bridge = window.electronThemeSync;
  if (!bridge || typeof require !== "undefined" || typeof process !== "undefined") {
    throw new Error("Expected an isolated renderer with the theme bridge.");
  }

  async function waitFor(condition, description) {
    const deadline = Date.now() + 5000;
    while (!condition()) {
      const alert = document.querySelector('[role="alert"]');
      if (alert || Date.now() > deadline) {
        throw new Error(alert?.textContent ?? `Timed out waiting for ${description}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }

  await waitFor(() => document.querySelector("input:checked"), "initial theme");
  const option = [...document.querySelectorAll(".mode-option")].find(
    (label) => label.querySelector("strong").textContent.toLowerCase() === mode
  );
  const radio = option?.querySelector("input");
  if (!radio) {
    throw new Error(`Missing theme option for ${mode}`);
  }
  let broadcast;
  if (!initial) {
    let removedListenerCalled = false;
    const remove = bridge.onStateChanged(() => {
      removedListenerCalled = true;
    });
    remove();
    const unsubscribe = bridge.onStateChanged((state) => {
      if (state.mode === mode) {
        broadcast = state;
      }
    });
    try {
      radio.click();
      await waitFor(() => broadcast, `${mode} broadcast`);
      if (removedListenerCalled) {
        throw new Error("An unsubscribed listener received a broadcast.");
      }
    } finally {
      unsubscribe();
    }
  }

  const state = await bridge.getState();
  if (state.mode !== mode || typeof state.isDark !== "boolean") {
    throw new Error(`Unexpected state for ${mode}: ${JSON.stringify(state)}`);
  }
  if (broadcast && broadcast.isDark !== state.isDark) {
    throw new Error(`Broadcast and bridge disagree on ${mode} appearance`);
  }
  const appearance = state.isDark ? "dark" : "light";
  await waitFor(
    () => radio.checked && document.documentElement.dataset.theme === appearance,
    `${mode} selection with ${appearance} appearance`
  );
  return state;
}
