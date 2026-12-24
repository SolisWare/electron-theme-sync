/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * A user-selectable theme source. The values match Electron's
 * `nativeTheme.themeSource` API.
 */
export type ThemeMode = "system" | "light" | "dark";

/** @internal */
export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

/**
 * The selected theme source and its resolved appearance.
 */
export interface ThemeState {
  /**
   * The user's selected source. `"system"` follows the operating-system
   * preference.
   */
  mode: ThemeMode;
  /**
   * The live resolved color preference. This is always a boolean, including
   * when {@link mode} is `"system"`.
   */
  isDark: boolean;
}

/**
 * Persistence configuration accepted by `setupThemeSync()` in the package's
 * main-process entry point.
 */
export interface SetupThemeSyncOptions {
  /**
   * Directory to persist the chosen mode in (typically `app.getPath("userData")`).
   * A single small JSON file is written here — no dependency on any other store package.
   *
   * The directory is created recursively when the first mode is persisted.
   */
  persistPath: string;
  /**
   * Override the persisted file's name. Omit this option or pass `undefined`
   * to use `"theme-sync.json"`. Empty names, directory segments, absolute paths,
   * and null characters are rejected.
   *
   * @defaultValue `"theme-sync.json"`
   */
  fileName?: string;
}

/**
 * Lifecycle handle returned by `setupThemeSync()` in the package's
 * main-process entry point.
 */
export interface ThemeSyncController {
  /**
   * Removes the IPC handlers and nativeTheme listener registered during setup.
   * Renderer subscriptions tracked by the controller are also released. The
   * method is idempotent and safe to call more than once.
   *
   * @returns `void`.
   */
  dispose: () => void;
}

/**
 * Internal IPC channel names shared by the package's process-specific entry
 * points. Applications normally do not need to use these values directly.
 *
 * @internal
 */
export const CHANNELS = {
  GET_STATE: "electron-theme-sync:get-state",
  SET_MODE: "electron-theme-sync:set-mode",
  STATE_CHANGED: "electron-theme-sync:state-changed",
} as const;

/**
 * The narrow API exposed as `window.electronThemeSync` by
 * `exposeThemeSyncBridge()`.
 */
export interface ThemeSyncBridge {
  /**
   * Retrieves the current authoritative theme state and registers the calling
   * renderer to receive future state-change broadcasts.
   *
   * @returns The current selected and resolved theme state.
   */
  getState: () => Promise<ThemeState>;
  /**
   * Applies a new mode in the main process and attempts to save it.
   *
   * @param mode - The selected theme source.
   * @returns A promise resolving to the applied state, even if the file write
   * fails. Invalid modes and IPC failures reject the promise.
   */
  setMode: (mode: ThemeMode) => Promise<ThemeState>;
  /**
   * Subscribes to authoritative theme-state broadcasts from the main process.
   *
   * @param callback - Invoked whenever the selected or resolved theme changes.
   * @returns A cleanup function that removes this renderer listener.
   */
  onStateChanged: (callback: (state: ThemeState) => void) => () => void;
}

declare global {
  interface Window {
    electronThemeSync?: ThemeSyncBridge;
  }
}
