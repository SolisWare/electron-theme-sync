/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * Synchronize Electron's native theme across renderer windows.
 *
 * Call {@link setupThemeSync} with {@link SetupThemeSyncOptions} after
 * Electron is ready. Use the returned {@link ThemeSyncController} to
 * release the IPC handlers and listeners during shutdown.
 *
 * @author Michael Polowczuk
 * @packageDocumentation
 */

import { ipcMain, nativeTheme } from "electron";
import {
  readPersistedMode,
  resolvePersistedFilePath,
  writePersistedMode,
} from "./persistence.js";
import {
  CHANNELS,
  isThemeMode,
  type SetupThemeSyncOptions,
  type ThemeSyncController,
  type ThemeMode,
  type ThemeState,
} from "./types.js";

export type { SetupThemeSyncOptions, ThemeSyncController } from "./types.js";

let activeController: ThemeSyncController | undefined;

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
 * If a write fails, the theme stays active and the renderer still receives
 * the updated state. The saved selection may differ on the next launch.
 *
 * @example Restore the theme on startup and dispose the controller on quit
 * ```ts
 * import { app } from "electron";
 * import { setupThemeSync } from "@solisware/electron-theme-sync/main";
 *
 * app.whenReady().then(() => {
 *   const themeSync = setupThemeSync({
 *     persistPath: app.getPath("userData")
 *   });
 *
 *   app.once("before-quit", () => themeSync.dispose());
 * });
 * ```
 *
 * @param options - The settings directory and optional file name.
 * @returns A controller that removes every listener and IPC handler created by
 * this setup call.
 * @throws `TypeError` when `fileName` is empty, absolute, or contains a
 * directory segment or null character.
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
  const destroyedListeners = new Map<Electron.WebContents, () => void>();

  const removeSubscriber = (subscriber: Electron.WebContents) => {
    const destroyedListener = destroyedListeners.get(subscriber);
    if (destroyedListener) {
      subscriber.removeListener("destroyed", destroyedListener);
      destroyedListeners.delete(subscriber);
    }
  };

  const registerSubscriber = (subscriber: Electron.WebContents) => {
    if (destroyedListeners.has(subscriber) || subscriber.isDestroyed()) {
      return;
    }

    const handleDestroyed = () => {
      removeSubscriber(subscriber);
    };

    destroyedListeners.set(subscriber, handleDestroyed);
    subscriber.once("destroyed", handleDestroyed);
  };

  const broadcast = () => {
    if (disposed) {
      return;
    }

    const state = currentState(nativeTheme.themeSource as ThemeMode);
    for (const subscriber of [...destroyedListeners.keys()]) {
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
    for (const subscriber of [...destroyedListeners.keys()]) {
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
