/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { useCallback, useEffect, useRef, useState } from "react";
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

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

export interface UseSystemThemeResult extends ThemeState {
  /** Whether the hook has received a state from the main process. */
  isReady: boolean;
  /** The most recent bridge or IPC error, cleared after a successful update. */
  error: Error | null;
  /** Set and persist the user's chosen mode. Rejects if the main process update fails. */
  setMode: (mode: ThemeMode) => Promise<void>;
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
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const stateRef = useRef(state);
  const requestIdRef = useRef(0);

  const updateState = useCallback((next: ThemeState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let bridge: ReturnType<typeof getBridge>;

    try {
      bridge = getBridge();
    } catch (value) {
      setError(toError(value));
      return;
    }

    void bridge.getState().then(
      (initial) => {
        if (!cancelled) {
          updateState(initial);
          setIsReady(true);
          setError(null);
        }
      },
      (value: unknown) => {
        if (!cancelled) {
          setError(toError(value));
        }
      }
    );

    const unsubscribe = bridge.onStateChanged((next) => {
      if (!cancelled) {
        updateState(next);
        setIsReady(true);
        setError(null);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [updateState]);

  const setMode = useCallback(async (mode: ThemeMode) => {
    const previous = stateRef.current;
    const requestId = ++requestIdRef.current;

    // Optimistic update — the IPC round-trip + broadcast will reconcile isDark
    // shortly after, but this keeps the toggle feeling instant.
    updateState({ ...previous, mode });
    setError(null);

    try {
      const next = await getBridge().setMode(mode);
      if (requestId === requestIdRef.current) {
        updateState(next);
        setIsReady(true);
      }
    } catch (value) {
      const nextError = toError(value);
      if (requestId === requestIdRef.current) {
        updateState(previous);
        setError(nextError);
      }
      throw nextError;
    }
  }, [updateState]);

  return { ...state, isReady, error, setMode };
}
