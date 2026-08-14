/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const { spawn } = require("node:child_process");
const electronPath = require("electron");

const childEnvironment = { ...process.env };
delete childEnvironment.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, [resolveEntryPoint()], {
  env: childEnvironment,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error("Failed to start Electron:", error);
  process.exitCode = 1;
});

child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});

function resolveEntryPoint() {
  return require("node:path").resolve(__dirname, "../dist/electron/main/main.cjs");
}
