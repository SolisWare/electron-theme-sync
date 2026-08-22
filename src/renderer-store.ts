/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import type { ThemeMode, ThemeState, ThemeSyncBridge } from "./types.js";

export interface ThemeStoreSnapshot extends ThemeState {
  isReady: boolean;
  error: Error | null;
}

type StoreListener = () => void;

const FALLBACK_STATE: ThemeState = { mode: "system", isDark: false };

let snapshot: ThemeStoreSnapshot = {
  ...FALLBACK_STATE,
  isReady: false,
  error: null,
};
let bridge: ThemeSyncBridge | undefined;
let unsubscribeFromBridge: (() => void) | undefined;
let subscriberCount = 0;
let generation = 0;
let authoritativeRevision = 0;
let modeRequestId = 0;

const listeners = new Set<StoreListener>();

function getBridge(): ThemeSyncBridge {
  const nextBridge = window.electronThemeSync;
  if (!nextBridge) {
    throw new Error(
      "electron-theme-sync: window.electronThemeSync is undefined. " +
        "Did you call exposeThemeSyncBridge() from @solisware/electron-theme-sync/preload in your preload script?"
    );
  }
  return nextBridge;
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function updateSnapshot(next: ThemeStoreSnapshot): void {
  snapshot = next;
  emit();
}

function applyAuthoritativeState(next: ThemeState): void {
  authoritativeRevision += 1;
  updateSnapshot({ ...next, isReady: true, error: null });
}

function startBridgeSubscription(): void {
  const currentGeneration = ++generation;

  try {
    bridge = getBridge();

    // Subscribe before requesting the initial state. If a broadcast arrives
    // while getState() is pending, its revision prevents the older response
    // from replacing that newer state.
    unsubscribeFromBridge = bridge.onStateChanged((next) => {
      if (currentGeneration === generation) {
        applyAuthoritativeState(next);
      }
    });

    const initialRevision = authoritativeRevision;
    void bridge.getState().then(
      (initial) => {
        if (
          currentGeneration === generation &&
          initialRevision === authoritativeRevision
        ) {
          applyAuthoritativeState(initial);
        }
      },
      (value: unknown) => {
        if (
          currentGeneration === generation &&
          initialRevision === authoritativeRevision
        ) {
          updateSnapshot({ ...snapshot, error: toError(value) });
        }
      }
    );
  } catch (value) {
    updateSnapshot({ ...snapshot, error: toError(value) });
  }
}

function stopBridgeSubscription(): void {
  generation += 1;
  unsubscribeFromBridge?.();
  unsubscribeFromBridge = undefined;
  bridge = undefined;
}

export function getThemeStoreSnapshot(): ThemeStoreSnapshot {
  return snapshot;
}

export function subscribeToThemeStore(listener: StoreListener): () => void {
  listeners.add(listener);
  subscriberCount += 1;

  if (subscriberCount === 1) {
    startBridgeSubscription();
  }

  // Catch a state change that occurred between the component's render and its
  // effect subscription.
  listener();

  return () => {
    if (!listeners.delete(listener)) {
      return;
    }

    subscriberCount -= 1;
    if (subscriberCount === 0) {
      stopBridgeSubscription();
    }
  };
}

export async function setThemeStoreMode(mode: ThemeMode): Promise<void> {
  const previous = snapshot;
  const requestId = ++modeRequestId;
  const requestRevision = authoritativeRevision;

  updateSnapshot({ ...previous, mode, error: null });

  try {
    const next = await (bridge ?? getBridge()).setMode(mode);
    if (requestId !== modeRequestId) {
      return;
    }

    // A broadcast received after this request began is at least as current as
    // its response, so never replace that broadcast with the response payload.
    if (requestRevision === authoritativeRevision) {
      applyAuthoritativeState(next);
    }
  } catch (value) {
    const nextError = toError(value);
    if (requestId === modeRequestId) {
      const state =
        requestRevision === authoritativeRevision
          ? { mode: previous.mode, isDark: previous.isDark }
          : { mode: snapshot.mode, isDark: snapshot.isDark };
      updateSnapshot({ ...state, isReady: snapshot.isReady, error: nextError });
    }
    throw nextError;
  }
}
