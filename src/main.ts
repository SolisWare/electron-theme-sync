/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * Main-process setup for native-theme synchronization, IPC registration, and
 * persistent user theme selection.
 *
 * @author Michael Polowczuk
 * @packageDocumentation
 */

import { ipcMain, nativeTheme } from "electron";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import {
  CHANNELS,
  type SetupThemeSyncOptions,
  type ThemeSyncController,
  type ThemeMode,
  type ThemeState,
} from "./types.js";

export type { SetupThemeSyncOptions, ThemeSyncController } from "./types.js";

let activeController: ThemeSyncController | undefined;
let temporaryFileSequence = 0;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

function readPersistedMode(filePath: string): ThemeMode | null {
  try {
    if (!existsSync(filePath)) {
      return null;
    }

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

function resolvePersistedFilePath(
  persistPath: string,
  fileName: unknown = "theme-sync.json"
): string {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    fileName === "." ||
    fileName === ".." ||
    isAbsolute(fileName) ||
    basename(fileName) !== fileName ||
    fileName.includes("/") ||
    fileName.includes("\\")
  ) {
    throw new TypeError(
      "electron-theme-sync: fileName must be a file name without directory segments."
    );
  }

  return join(persistPath, fileName);
}

function writePersistedMode(filePath: string, mode: ThemeMode): void {
  const temporaryFilePath = `${filePath}.${process.pid}.${temporaryFileSequence++}.tmp`;

  try {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(temporaryFilePath, JSON.stringify({ mode }), "utf-8");
    renameSync(temporaryFilePath, filePath);
  } catch {
    // Persistence is a nice-to-have, not a correctness requirement — swallow write errors
    // rather than crashing the main process over a settings file.
    try {
      unlinkSync(temporaryFilePath);
    } catch {
      // The temporary file may not have been created or may already have been moved.
    }
  }
}

function currentState(mode: ThemeMode): ThemeState {
  return { mode, isDark: nativeTheme.shouldUseDarkColors };
}

/**
 * Configures theme synchronization in Electron's main process.
 *
 * Call this once after `app.whenReady()`. The function registers both IPC
 * handlers for the preload bridge before applying a valid persisted selection
 * to Electron's `nativeTheme`. If registration fails, the current theme and
 * existing handlers remain unchanged. After setup, subscribed renderers
 * receive broadcasts of subsequent native-theme changes.
 *
 * If the file is missing, unreadable, or contains no valid mode, setup sets
 * `nativeTheme.themeSource` to `"system"` even if the app previously selected
 * light or dark. Persistence uses an atomic temporary-file replacement.
 * Write failures leave the in-memory theme change active.
 *
 * @example Configure synchronization during application startup.
 * ```ts
 * app.whenReady().then(() => {
 *   const themeSync = setupThemeSync({
 *     persistPath: app.getPath("userData")
 *   });
 *
 *   app.once("before-quit", () => themeSync.dispose());
 * });
 * ```
 *
 * @param options - Persistence configuration for the selected theme mode.
 * @returns A controller that removes every listener and IPC handler created by
 * this setup call.
 * @throws `TypeError` when `fileName` is empty, absolute, or contains a
 * directory segment.
 * @throws `Error` when another active controller is already configured,
 * or when Electron rejects IPC-handler registration.
 */
export function setupThemeSync(options: SetupThemeSyncOptions): ThemeSyncController {
  if (activeController) {
    throw new Error(
      "electron-theme-sync: setupThemeSync() has already been called. " +
        "Call dispose() on the active controller before setting it up again."
    );
  }

  const filePath = resolvePersistedFilePath(options.persistPath, options.fileName);

  let disposed = false;
  let broadcastScheduled = false;
  let getStateHandlerRegistered = false;
  let setModeHandlerRegistered = false;
  const subscribers = new Set<Electron.WebContents>();
  const destroyedListeners = new Map<Electron.WebContents, () => void>();

  const removeSubscriber = (subscriber: Electron.WebContents) => {
    subscribers.delete(subscriber);
    const destroyedListener = destroyedListeners.get(subscriber);
    if (destroyedListener) {
      subscriber.removeListener("destroyed", destroyedListener);
      destroyedListeners.delete(subscriber);
    }
  };

  const registerSubscriber = (subscriber: Electron.WebContents) => {
    if (subscribers.has(subscriber) || subscriber.isDestroyed()) {
      return;
    }

    const handleDestroyed = () => {
      removeSubscriber(subscriber);
    };

    subscribers.add(subscriber);
    destroyedListeners.set(subscriber, handleDestroyed);
    subscriber.once("destroyed", handleDestroyed);
  };

  const broadcast = () => {
    if (disposed) {
      return;
    }

    const state = currentState(nativeTheme.themeSource as ThemeMode);
    for (const subscriber of [...subscribers]) {
      if (subscriber.isDestroyed()) {
        removeSubscriber(subscriber);
        continue;
      }

      try {
        subscriber.send(CHANNELS.STATE_CHANGED, state);
      } catch {
        // A renderer may be destroyed between isDestroyed() and send(). Stop
        // targeting it instead of allowing one window to break the broadcast.
        removeSubscriber(subscriber);
      }
    }
  };

  // Changing themeSource may emit "updated" synchronously. Queueing broadcasts lets
  // that event and the explicit SET_MODE notification collapse into one update.
  const scheduleBroadcast = () => {
    if (disposed || broadcastScheduled) {
      return;
    }

    broadcastScheduled = true;
    queueMicrotask(() => {
      broadcastScheduled = false;
      broadcast();
    });
  };

  let controller: ThemeSyncController;

  const dispose = () => {
    if (disposed) {
      return;
    }

    disposed = true;
    nativeTheme.removeListener("updated", scheduleBroadcast);
    if (getStateHandlerRegistered) {
      ipcMain.removeHandler(CHANNELS.GET_STATE);
    }
    if (setModeHandlerRegistered) {
      ipcMain.removeHandler(CHANNELS.SET_MODE);
    }
    for (const subscriber of [...subscribers]) {
      removeSubscriber(subscriber);
    }
    if (activeController === controller) {
      activeController = undefined;
    }
  };

  controller = { dispose };

  try {
    ipcMain.handle(CHANNELS.GET_STATE, (event) => {
      registerSubscriber(event.sender);
      return currentState(nativeTheme.themeSource as ThemeMode);
    });
    getStateHandlerRegistered = true;

    ipcMain.handle(CHANNELS.SET_MODE, (event, mode: unknown) => {
      if (!isThemeMode(mode)) {
        throw new TypeError(
          'electron-theme-sync: invalid theme mode. Expected "system", "light", or "dark".'
        );
      }

      registerSubscriber(event.sender);
      nativeTheme.themeSource = mode;
      writePersistedMode(filePath, mode);
      // Notify even when changing the selected mode does not change the resolved color.
      scheduleBroadcast();
      return currentState(mode);
    });
    setModeHandlerRegistered = true;

    // Restore the theme only after both channels are available.
    nativeTheme.themeSource = readPersistedMode(filePath) ?? "system";
    nativeTheme.on("updated", scheduleBroadcast);
  } catch (error) {
    controller.dispose();
    throw error;
  }

  activeController = controller;
  return controller;
}
