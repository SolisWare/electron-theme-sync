/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  // Sandboxed preloads cannot require local chunks shared with the main bundle.
  const isPreload = mode === "preload";
  const input = isPreload
    ? { preload: resolve("src/preload/preload.cjs") }
    : { main: resolve("src/main/main.cjs") };

  return {
    build: {
      outDir: "dist/electron",
      emptyOutDir: !isPreload,
      sourcemap: true,
      target: "node22",
      rollupOptions: {
        input,
        external: ["electron", "node:fs", "node:path"],
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
          chunkFileNames: "[name].cjs",
        },
      },
    },
  };
});
