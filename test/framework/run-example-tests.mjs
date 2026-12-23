/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import electronPath from "electron";

const fixture = fileURLToPath(new URL("../integration/examples/main.cjs", import.meta.url));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

for (const example of ["javascript", "typescript"]) {
  const profile = mkdtempSync(join(tmpdir(), `theme-sync-${example}-`));
  try {
    const result = spawnSync(electronPath, [`--user-data-dir=${profile}`, fixture, example], {
      env,
      stdio: "inherit",
      timeout: 30_000,
      killSignal: "SIGKILL",
    });
    if (result.error) {
      throw result.error;
    }
    assert.equal(result.status, 0, `Electron failed for the ${example} example`);
    // The example can quit cleanly on startup errors. Require explicit completion.
    assert.equal(readFileSync(join(profile, "passed"), "utf8"), example);
    console.log(`pass: sandboxed ${example} example`);
  } finally {
    // On Windows, Electron subprocesses can briefly retain profile file handles.
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
