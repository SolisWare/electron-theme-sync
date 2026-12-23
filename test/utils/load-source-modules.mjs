/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { vi } from "vitest";

export function loadElectronEntry(entry, electronMock) {
  vi.doMock("electron", () => electronMock);
  return import(`../../src/${entry}.ts`);
}

export function loadRendererStore() {
  vi.resetModules();
  return import("../../src/renderer-store.ts");
}
