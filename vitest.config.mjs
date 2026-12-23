/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      // Only coverage swaps the compiled entry points for their TypeScript sources.
      {
        find: "../utils/load-modules.mjs",
        replacement: fileURLToPath(new URL("./test/utils/load-source-modules.mjs", import.meta.url)),
      },
      {
        find: "@solisware/electron-theme-sync",
        replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)),
      },
      { find: "../framework/test-framework.mjs", replacement: "vitest" },
    ],
  },
  test: {
    include: ["test/{main,preload,renderer}/**/*.test.mjs"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.d.ts"],
      reporter: ["text", "html", "lcov"],
      reportsDirectory: "test-results/coverage",
      thresholds: {
        branches: 75,
        functions: 75,
        lines: 75,
        statements: 75,
      },
      watermarks: {
        branches: [60, 75],
        functions: [60, 75],
        lines: [60, 75],
        statements: [60, 75],
      },
    },
  },
});
