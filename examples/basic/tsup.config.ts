/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/main/main.ts", "src/preload/preload.ts"],
  format: ["cjs"],
  outDir: "dist/electron",
  clean: true,
  sourcemap: true,
  target: "node22",
  external: ["electron"],
  noExternal: ["electron-theme-sync"],
});
