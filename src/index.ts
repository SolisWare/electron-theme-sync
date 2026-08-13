/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { useCallback, useEffect, useState } from "react";
import type { ThemeMode, ThemeState } from "./types";

export type { ThemeMode, ThemeState } from "./types";

const FALLBACK_STATE: ThemeState = { mode: "system", isDark: false };

function getBridge() {
  const bridge = window.electronThemeSync;
  if (!bridge) {
    throw new Error(
      "electron-theme-sync: window.electronThemeSync is undefined. " +
        "Did you call exposeThemeSyncBridge() from electron-theme-sync/preload in your preload script?"
    );
  }
  return bridge;
}

export interface UseSystemThemeResult extends ThemeState {
  /** Set the user's chosen mode. Persists in the main process and updates instantly. */
  setMode: (mode: ThemeMode) => void;
}

/**
 * Tracks the app's theme, synced live with Electron's nativeTheme via IPC.
 * Requires `setupThemeSync()` in main and `exposeThemeSyncBridge()` in preload.
 *
 * `isDark` is always a resolved boolean — even when `mode` is "system" — so you
 * never have to branch on mode yourself to decide what to render.
 */
export function useSystemTheme(): UseSystemThemeResult {
  const [state, setState] = useState<ThemeState>(FALLBACK_STATE);

  useEffect(() => {
    const bridge = getBridge();
    let cancelled = false;

    bridge.getState().then((initial) => {
      if (!cancelled) {
        setState(initial);
      }
    });

    const unsubscribe = bridge.onStateChanged((next) => {
      if (!cancelled) {
        setState(next);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const setMode = useCallback((mode: ThemeMode) => {
    // Optimistic update — the IPC round-trip + broadcast will reconcile isDark
    // shortly after, but this keeps the toggle feeling instant.
    setState((prev) => ({ ...prev, mode }));
    void getBridge().setMode(mode);
  }, []);

  return { ...state, setMode };
}
