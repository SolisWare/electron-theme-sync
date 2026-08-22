/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { useSystemTheme, type ThemeMode, type ThemeState } from "@solisware/electron-theme-sync";
import {
  setupThemeSync,
  type SetupThemeSyncOptions,
  type ThemeSyncController,
} from "@solisware/electron-theme-sync/main";
import { exposeThemeSyncBridge } from "@solisware/electron-theme-sync/preload";

const mode: ThemeMode = "system";
const state: ThemeState = { mode, isDark: false };
const options: SetupThemeSyncOptions = { persistPath: "/tmp/theme-test" };
const controller: ThemeSyncController = setupThemeSync(options);

void state;
void controller;
void exposeThemeSyncBridge;
void useSystemTheme;
