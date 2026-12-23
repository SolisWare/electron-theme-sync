/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const mockRequire = require("mock-require");
let storeId = 0;

export function loadElectronEntry(entry, electronMock) {
  mockRequire("electron", electronMock);
  const path = require.resolve(`@solisware/electron-theme-sync/${entry}`);
  delete require.cache[path];
  return require(path);
}

export function loadRendererStore() {
  return import(`../../dist/renderer-store.js?store=${++storeId}`);
}
