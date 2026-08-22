/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";

import { useSystemTheme } from "@solisware/electron-theme-sync";

assert.equal(typeof useSystemTheme, "function");
