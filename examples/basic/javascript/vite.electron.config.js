/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist/electron",
    emptyOutDir: true,
    sourcemap: true,
    target: "node22",
    rollupOptions: {
      input: {
        main: resolve("src/main/main.cjs"),
        preload: resolve("src/preload/preload.cjs"),
      },
      external: ["electron", "node:fs", "node:path"],
      output: {
        format: "cjs",
        entryFileNames: "[name].cjs",
        chunkFileNames: "[name].cjs",
      },
    },
  },
});
