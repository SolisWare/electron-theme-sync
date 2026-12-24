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

const INITIAL_SNAPSHOT: ThemeStoreSnapshot = {
  mode: "system",
  isDark: false,
  isReady: false,
  error: null,
};
let snapshot = INITIAL_SNAPSHOT;
let bridge: ThemeSyncBridge | undefined;
let unsubscribeFromBridge: (() => void) | undefined;
let generation = 0;
// Order reads and writes when issued, and broadcasts when received.
let revision = 0;
let confirmedRevision = 0;
let latestWriteRevision = 0;
let confirmed = snapshot;
let pendingMode: ThemeMode | undefined;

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

function confirmState(next: ThemeState, sourceRevision: number): void {
  if (sourceRevision <= confirmedRevision) {
    return;
  }

  confirmedRevision = sourceRevision;
  confirmed = { ...next, isReady: true, error: null };

  // An older read or write can improve the rollback state without replacing
  // a newer optimistic selection or clearing a newer write failure.
  if (sourceRevision < latestWriteRevision) {
    updateSnapshot({
      ...confirmed,
      mode: pendingMode ?? confirmed.mode,
      error: snapshot.error,
    });
  } else {
    updateSnapshot(confirmed);
  }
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
        confirmState(next, ++revision);
      }
    });

    const initialRevision = ++revision;
    void bridge.getState().then(
      (initial) => {
        if (currentGeneration === generation) {
          confirmState(initial, initialRevision);
        }
      },
      (value: unknown) => {
        if (currentGeneration === generation && initialRevision === revision) {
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
  // Keep revisions monotonic so outstanding writes cannot confirm or roll
  // back state in a later subscription. Their callers still get the result.
  confirmedRevision = revision;
  latestWriteRevision = 0;
  pendingMode = undefined;
  confirmed = INITIAL_SNAPSHOT;
  snapshot = INITIAL_SNAPSHOT;

  const unsubscribe = unsubscribeFromBridge;
  unsubscribeFromBridge = undefined;
  bridge = undefined;
  unsubscribe?.();
}

export function getThemeStoreSnapshot(): ThemeStoreSnapshot {
  return snapshot;
}

export function subscribeToThemeStore(listener: StoreListener): () => void {
  // Give each subscription its own identity, even when callbacks are reused.
  const subscription = () => listener();
  listeners.add(subscription);

  if (listeners.size === 1) {
    startBridgeSubscription();
  }

  // Catch a state change that occurred between the component's render and its
  // effect subscription.
  listener();

  return () => {
    if (!listeners.delete(subscription)) {
      return;
    }

    if (listeners.size === 0) {
      stopBridgeSubscription();
    }
  };
}

export async function setThemeStoreMode(mode: ThemeMode): Promise<void> {
  const requestRevision = ++revision;
  latestWriteRevision = requestRevision;
  pendingMode = mode;
  updateSnapshot({ ...snapshot, mode, error: null });

  try {
    const next = await (bridge ?? getBridge()).setMode(mode);
    if (requestRevision === latestWriteRevision) {
      pendingMode = undefined;
    }
    confirmState(next, requestRevision);
  } catch (value) {
    const nextError = toError(value);
    if (requestRevision === latestWriteRevision) {
      pendingMode = undefined;
      updateSnapshot({ ...confirmed, error: nextError });
    }
    throw nextError;
  }
}
