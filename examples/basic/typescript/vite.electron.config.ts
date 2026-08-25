/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  const isPreload = mode === "preload";
  const input: Record<string, string> = isPreload
    ? { preload: resolve("src/preload/preload.cts") }
    : { main: resolve("src/main/main.mts") };

  return {
    build: {
      outDir: "dist/electron",
      emptyOutDir: !isPreload,
      sourcemap: true,
      target: "node22",
      rollupOptions: {
        input,
        external: ["electron", "node:fs", "node:path", "node:url"],
        output: {
          // The TypeScript main process demonstrates the package's ESM export.
          // Electron's sandbox-compatible preload remains a CommonJS bundle.
          format: isPreload ? "cjs" : "es",
          entryFileNames: isPreload ? "[name].cjs" : "[name].mjs",
          chunkFileNames: isPreload ? "[name].cjs" : "[name].mjs",
        },
      },
    },
  };
});
