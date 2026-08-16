/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/** The three states a user can choose. Mirrors Electron's nativeTheme.themeSource values. */
export type ThemeMode = "system" | "light" | "dark";

export interface ThemeState {
  /** The user's chosen mode — may be "system". */
  mode: ThemeMode;
  /** The resolved live boolean — always true/false, never ambiguous, even when mode is "system". */
  isDark: boolean;
}

export interface SetupThemeSyncOptions {
  /**
   * Directory to persist the chosen mode in (typically `app.getPath("userData")`).
   * A single small JSON file is written here — no dependency on any other store package.
   */
  persistPath: string;
  /**
   * Override the persisted file's name. Directory segments and absolute paths
   * are rejected. Default: "theme-sync.json".
   */
  fileName?: string;
}

export interface ThemeSyncController {
  /**
   * Removes the IPC handlers and nativeTheme listener registered during setup.
   * Safe to call more than once.
   */
  dispose: () => void;
}

/** IPC channel names. Exported so main/preload/renderer can never drift out of sync. */
export const CHANNELS = {
  GET_STATE: "electron-theme-sync:get-state",
  SET_MODE: "electron-theme-sync:set-mode",
  STATE_CHANGED: "electron-theme-sync:state-changed",
} as const;

/** The shape exposed on `window` by the preload script. */
export interface ThemeSyncBridge {
  getState: () => Promise<ThemeState>;
  setMode: (mode: ThemeMode) => Promise<ThemeState>;
  onStateChanged: (callback: (state: ThemeState) => void) => () => void;
}

declare global {
  interface Window {
    electronThemeSync?: ThemeSyncBridge;
  }
}
