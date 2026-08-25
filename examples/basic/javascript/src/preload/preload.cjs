/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const { exposeThemeSyncBridge } = require("@solisware/electron-theme-sync/preload");

// Package integration (preload): expose only the narrow bridge consumed by
// useSystemTheme(). Never expose Electron's raw ipcRenderer to the page.
exposeThemeSyncBridge();
