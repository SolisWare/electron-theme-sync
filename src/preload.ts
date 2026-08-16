/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { contextBridge, ipcRenderer } from "electron";
import { CHANNELS, type ThemeMode, type ThemeState, type ThemeSyncBridge } from "./types.js";

/**
 * Call this from your preload script (with contextIsolation enabled, the default
 * and recommended setting). Exposes `window.electronThemeSync` for the renderer
 * hook to consume — never expose raw ipcRenderer to the renderer directly.
 */
export function exposeThemeSyncBridge(): void {
  const bridge: ThemeSyncBridge = {
    getState: () => ipcRenderer.invoke(CHANNELS.GET_STATE),

    setMode: (mode: ThemeMode) => ipcRenderer.invoke(CHANNELS.SET_MODE, mode),

    onStateChanged: (callback: (state: ThemeState) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: ThemeState) => callback(state);
      ipcRenderer.on(CHANNELS.STATE_CHANGED, listener);
      return () => ipcRenderer.removeListener(CHANNELS.STATE_CHANGED, listener);
    },
  };

  contextBridge.exposeInMainWorld("electronThemeSync", bridge);
}
