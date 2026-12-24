/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * Read and change the application's native theme in a React renderer.
 *
 * Use {@link useSystemTheme} to read the selected {@link ThemeMode} and the
 * resolved appearance. See {@link UseSystemThemeResult} for loading, errors,
 * and the behavior of overlapping updates.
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

/** The shared theme state and controls returned by {@link useSystemTheme}. */
export interface UseSystemThemeResult extends ThemeState {
  /**
   * Whether the hook has received an authoritative state from the main
   * process. Until then, the default state is `{ mode: "system", isDark: false }`.
   * Delay theme-dependent rendering until this becomes `true` to avoid a flash
   * of the fallback theme.
   */
  isReady: boolean;
  /**
   * The latest relevant bridge or IPC error, initially `null`. A newer
   * successful update clears it. Late responses to older requests cannot
   * clear a newer failure. The hook does not report file write failures.
   */
  error: Error | null;
  /**
   * Updates the selected mode immediately and asks the main process to apply it.
   * During the update, `isDark` reflects the last confirmed appearance.
   *
   * The main process attempts to save the mode. If the write fails, the
   * theme stays active and the promise still resolves. Each failed bridge or
   * IPC call rejects its own promise. If the latest call fails, the hook sets
   * {@link error} and restores the last confirmed state or the startup fallback.
   *
   * When calls overlap, an earlier success can supply the rollback state
   * without replacing a newer pending selection. The initial state request
   * follows the same rule. A broadcast takes precedence over responses to
   * requests that started before it arrived.
   *
   * @param mode - The new user-selected mode.
   * @returns A promise that resolves after the renderer reconciles the response.
   */
  setMode: (mode: ThemeMode) => Promise<void>;
}

/**
 * Tracks Electron's `nativeTheme` and lets React components change the theme.
 *
 * Call `setupThemeSync()` in the main process and `exposeThemeSyncBridge()`
 * in the window's preload. If the bridge is missing, `isReady` stays `false`
 * and `error` describes the problem.
 *
 * Use `isDark` to choose the appearance even when `mode` is `"system"`.
 *
 * All hook instances in the same renderer share one bridge subscription and
 * one state store. When the last hook unmounts, the store clears its cached
 * state and error. The next mount starts with `isReady: false` and requests
 * fresh state. Pending `setMode()` promises still settle for their callers,
 * but their responses cannot update the new subscription.
 *
 * @example Toggle between light and dark themes
 * ```tsx
 * import { useSystemTheme } from "@solisware/electron-theme-sync";
 *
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
 * @returns The shared {@link UseSystemThemeResult} for the current renderer.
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
