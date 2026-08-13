/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { ipcMain, nativeTheme, webContents } from "electron";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { CHANNELS, type ThemeMode, type ThemeState } from "./types";

export interface SetupThemeSyncOptions {
  /**
   * Directory to persist the chosen mode in (typically `app.getPath("userData")`).
   * A single small JSON file is written here — no dependency on any other store package.
   */
  persistPath: string;
  /** Override the persisted file's name. Default: "theme-sync.json". */
  fileName?: string;
}

export type ThemeSyncCleanup = () => void;

let activeCleanup: ThemeSyncCleanup | undefined;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

function readPersistedMode(filePath: string): ThemeMode | null {
  try {
    if (!existsSync(filePath)) return null;
    const raw = JSON.parse(readFileSync(filePath, "utf-8"));
    if (raw?.mode === "system" || raw?.mode === "light" || raw?.mode === "dark") {
      return raw.mode;
    }
    return null;
  } catch {
    // Corrupt or unreadable file — fall back to system default rather than throwing.
    return null;
  }
}

function writePersistedMode(filePath: string, mode: ThemeMode): void {
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify({ mode }), "utf-8");
  } catch {
    // Persistence is a nice-to-have, not a correctness requirement — swallow write errors
    // rather than crashing the main process over a settings file.
  }
}

function currentState(mode: ThemeMode): ThemeState {
  return { mode, isDark: nativeTheme.shouldUseDarkColors };
}

/**
 * One-time main-process setup. Call this once, after `app.whenReady()`.
 * Wires nativeTheme, restores the persisted mode, and registers IPC handlers
 * consumed by the preload bridge (see `electron-theme-sync/preload`).
 * Returns a cleanup function that removes every listener and IPC handler it registers.
 */
export function setupThemeSync(options: SetupThemeSyncOptions): ThemeSyncCleanup {
  if (activeCleanup) {
    throw new Error(
      "electron-theme-sync: setupThemeSync() has already been called. " +
        "Call the cleanup function before setting it up again."
    );
  }

  const filePath = join(options.persistPath, options.fileName ?? "theme-sync.json");

  const persisted = readPersistedMode(filePath);
  if (persisted) {
    nativeTheme.themeSource = persisted;
  }

  let disposed = false;
  let broadcastScheduled = false;
  let getStateHandlerRegistered = false;
  let setModeHandlerRegistered = false;

  const broadcast = () => {
    if (disposed) return;

    const state = currentState(nativeTheme.themeSource as ThemeMode);
    for (const wc of webContents.getAllWebContents()) {
      wc.send(CHANNELS.STATE_CHANGED, state);
    }
  };

  // Changing themeSource may emit "updated" synchronously. Queueing broadcasts lets
  // that event and the explicit SET_MODE notification collapse into one update.
  const scheduleBroadcast = () => {
    if (disposed || broadcastScheduled) return;
    broadcastScheduled = true;
    queueMicrotask(() => {
      broadcastScheduled = false;
      broadcast();
    });
  };

  const cleanup: ThemeSyncCleanup = () => {
    if (disposed) return;
    disposed = true;
    nativeTheme.removeListener("updated", scheduleBroadcast);
    if (getStateHandlerRegistered) ipcMain.removeHandler(CHANNELS.GET_STATE);
    if (setModeHandlerRegistered) ipcMain.removeHandler(CHANNELS.SET_MODE);
    if (activeCleanup === cleanup) activeCleanup = undefined;
  };

  nativeTheme.on("updated", scheduleBroadcast);

  try {
    ipcMain.handle(CHANNELS.GET_STATE, () => currentState(nativeTheme.themeSource as ThemeMode));
    getStateHandlerRegistered = true;

    ipcMain.handle(CHANNELS.SET_MODE, (_event, mode: unknown) => {
      if (!isThemeMode(mode)) {
        throw new TypeError(
          'electron-theme-sync: invalid theme mode. Expected "system", "light", or "dark".'
        );
      }

      nativeTheme.themeSource = mode;
      writePersistedMode(filePath, mode);
      // Notify even when changing the selected mode does not change the resolved color.
      scheduleBroadcast();
      return currentState(mode);
    });
    setModeHandlerRegistered = true;
  } catch (error) {
    cleanup();
    throw error;
  }

  activeCleanup = cleanup;
  return cleanup;
}
