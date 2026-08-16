/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { useCallback, useEffect, useState } from "react";
import type { ThemeMode, ThemeState } from "./types.js";
import {
  getThemeStoreSnapshot,
  setThemeStoreMode,
  subscribeToThemeStore,
} from "./renderer-store.js";

export type { ThemeMode, ThemeState } from "./types.js";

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
  const [snapshot, setSnapshot] = useState(getThemeStoreSnapshot);

  useEffect(() => {
    return subscribeToThemeStore(() => {
      setSnapshot(getThemeStoreSnapshot());
    });
  }, []);

  const setMode = useCallback(async (mode: ThemeMode) => {
    await setThemeStoreMode(mode);
  }, []);

  return { ...snapshot, setMode };
}
