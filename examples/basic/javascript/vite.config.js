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
    // The local file-linked package and renderer must use one React instance.
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: "dist/renderer",
    emptyOutDir: false,
  },
});
