/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import electronPath from "electron";

const frameworkDirectory = dirname(fileURLToPath(import.meta.url));
const persistPath = await mkdtemp(join(tmpdir(), "electron-theme-sync-integration-"));
const resultPath = join(persistPath, "result.json");
const applicationPath = resolve(frameworkDirectory, "../integration/app/main.cjs");
const electronArguments = [];

// Linux CI runners cannot configure Electron's root-owned SUID sandbox helper.
// This affects only the disposable test process running inside the CI sandbox.
if (process.platform === "linux") {
  electronArguments.push("--no-sandbox");
}
electronArguments.push(applicationPath);

const childEnvironment = {
  ...process.env,
  ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
  ELECTRON_THEME_SYNC_TEST_PERSIST_PATH: persistPath,
  ELECTRON_THEME_SYNC_TEST_RESULT_PATH: resultPath,
};

// Some Node-oriented environments set this flag globally. Electron must run in
// its normal multi-process mode for this test to exercise its real APIs.
delete childEnvironment.ELECTRON_RUN_AS_NODE;

try {
  const child = spawn(electronPath, electronArguments, {
    env: childEnvironment,
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  const exitCode = await new Promise((resolveExit, reject) => {
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Electron integration test timed out after 20 seconds."));
    }, 20_000);

    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timeout);
      resolveExit(code);
    });
  });

  assert.equal(
    exitCode,
    0,
    `Electron exited with code ${exitCode}.\nstdout:\n${stdout}\nstderr:\n${stderr}`
  );

  const result = JSON.parse(await readFile(resultPath, "utf8"));
  assert.equal(result.ok, true, result.error);
  assert.equal(result.initial.mode, "system");
  assert.equal(typeof result.initial.isDark, "boolean");
  assert.deepEqual(result.updated, { mode: "dark", isDark: true });
  assert.deepEqual(result.broadcast, { mode: "dark", isDark: true });
  assert.deepEqual(result.persisted, { mode: "dark" });

  console.log("pass: Electron main/preload/renderer theme synchronization");
} finally {
  await rm(persistPath, { recursive: true, force: true });
}
