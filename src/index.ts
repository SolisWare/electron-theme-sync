/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * React renderer API for observing and changing an Electron application's
 * native theme through the package's main-process and preload integration.
 *
 * @author Michael Polowczuk
 * @packageDocumentation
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
  /**
   * Whether the hook has received an authoritative state from the main
   * process. Delay theme-dependent rendering until this becomes `true` when
   * an initial light-theme fallback would be visible.
   */
  isReady: boolean;
  /**
   * The most recent relevant preload-bridge or IPC error. A newer successful
   * state update clears this value. Late responses to older requests cannot
   * clear a newer failure.
   */
  error: Error | null;
  /**
   * Optimistically changes and persists the user's selected theme mode.
   *
   * The promise resolves after the renderer reconciles the main process's
   * authoritative state. Each failed call rejects its own promise. If the
   * latest call fails, the hook restores the last confirmed state and sets
   * {@link error}. Until the first confirmation, it uses the startup fallback.
   *
   * When calls overlap, an earlier success can supply the rollback state
   * without replacing a newer pending selection. The initial state request
   * follows the same rule. A broadcast takes precedence over responses to
   * requests that started before it arrived.
   *
   * @param mode - The new user-selected mode.
   * @returns A promise that resolves when the update has been accepted.
   */
  setMode: (mode: ThemeMode) => Promise<void>;
}

/**
 * Tracks the app's theme, synced live with Electron's nativeTheme via IPC.
 * Requires `setupThemeSync()` in main and `exposeThemeSyncBridge()` in preload.
 *
 * `isDark` is always a resolved boolean — even when `mode` is "system" — so you
 * never have to branch on mode yourself to decide what to render.
 *
 * All hook instances in the same renderer share one bridge subscription and
 * one state store. When the last hook unmounts, the store clears its cached
 * state and error. The next mount starts with `isReady: false` and requests
 * fresh state. Pending `setMode()` promises still settle for their callers,
 * but their responses cannot update the new subscription.
 *
 * The hook must run in a renderer whose preload called
 * `exposeThemeSyncBridge()`.
 *
 * @example Toggle between light and dark themes.
 * ```tsx
 * function ThemeSelector() {
 *   const { mode, isDark, isReady, error, setMode } = useSystemTheme();
 *
 *   if (!isReady) {
 *     return error ? <span role="alert">{error.message}</span> : null;
 *   }
 *
 *   return (
 *     <>
 *       <button
 *         onClick={() => {
 *           void setMode(isDark ? "light" : "dark").catch(() => {
 *             // The hook exposes the failure through `error`.
 *           });
 *         }}
 *       >
 *         Current selection: {mode}
 *       </button>
 *       {error && <span role="alert">{error.message}</span>}
 *     </>
 *   );
 * }
 * ```
 *
 * @returns The current theme state, readiness and error state, and a theme
 * mutation method.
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
