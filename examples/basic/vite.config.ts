/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    // A file-linked package may otherwise resolve its own React installation.
    // Hooks must share the renderer's single React instance.
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: "dist/renderer",
    emptyOutDir: false,
  },
});
