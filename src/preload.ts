/*
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

/**
 * Context-isolated preload integration for exposing the package's narrow theme
 * bridge to a renderer process.
 *
 * @author Michael Polowczuk
 * @packageDocumentation
 */

import { contextBridge, ipcRenderer } from "electron";
import { CHANNELS, type ThemeMode, type ThemeState, type ThemeSyncBridge } from "./types.js";

/**
 * Exposes the theme synchronization bridge to the renderer.
 *
 * Call this once from the window's preload script. With Electron's recommended
 * `contextIsolation: true` setting, the function uses `contextBridge` to expose
 * only state retrieval, mode mutation, and state-change subscription. It never
 * exposes Electron's raw `ipcRenderer` object.
 *
 * @example Expose the bridge from a preload entry point.
 * ```ts
 * import { exposeThemeSyncBridge } from
 *   "@solisware/electron-theme-sync/preload";
 *
 * exposeThemeSyncBridge();
 * ```
 *
 * @returns Nothing.
 * @throws `Error` if Electron cannot expose the bridge, including when
 * the function runs outside a valid preload context or the global key already
 * exists.
 */
export function exposeThemeSyncBridge(): void {
  const bridge: ThemeSyncBridge = {
    getState: () => ipcRenderer.invoke(CHANNELS.GET_STATE),

    setMode: (mode: ThemeMode) => ipcRenderer.invoke(CHANNELS.SET_MODE, mode),

    onStateChanged: (callback: (state: ThemeState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: ThemeState) => callback(state);
      ipcRenderer.on(CHANNELS.STATE_CHANGED, listener);
      return () => {
        ipcRenderer.removeListener(CHANNELS.STATE_CHANGED, listener);
      };
    },
  };

  contextBridge.exposeInMainWorld("electronThemeSync", bridge);
}
