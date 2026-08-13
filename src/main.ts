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
 */
export function setupThemeSync(options: SetupThemeSyncOptions): void {
  const filePath = join(options.persistPath, options.fileName ?? "theme-sync.json");

  const persisted = readPersistedMode(filePath);
  if (persisted) {
    nativeTheme.themeSource = persisted;
  }

  const broadcast = () => {
    const state = currentState(nativeTheme.themeSource as ThemeMode);
    for (const wc of webContents.getAllWebContents()) {
      wc.send(CHANNELS.STATE_CHANGED, state);
    }
  };

  nativeTheme.on("updated", broadcast);

  ipcMain.handle(CHANNELS.GET_STATE, () => currentState(nativeTheme.themeSource as ThemeMode));

  ipcMain.handle(CHANNELS.SET_MODE, (_event, mode: ThemeMode) => {
    nativeTheme.themeSource = mode;
    writePersistedMode(filePath, mode);
    // nativeTheme.themeSource assignment triggers "updated" synchronously in most cases,
    // but we broadcast explicitly too so callers get a state back even if the OS resolves
    // isDark asynchronously on some platforms.
    const state = currentState(mode);
    broadcast();
    return state;
  });
}
