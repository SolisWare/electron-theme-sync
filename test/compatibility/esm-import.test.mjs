/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";

import * as rendererExports from "@solisware/electron-theme-sync";
import { test } from "../framework/test-framework.mjs";

test("imports the renderer ESM entry point", () => {
  assert.equal(typeof rendererExports.useSystemTheme, "function");
});
