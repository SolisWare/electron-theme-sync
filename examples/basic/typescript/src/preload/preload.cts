/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { exposeThemeSyncBridge } from "@solisware/electron-theme-sync/preload";

// Package integration (preload): expose the narrow bridge consumed internally
// by useSystemTheme(). The renderer never receives Electron's raw ipcRenderer.
exposeThemeSyncBridge();
