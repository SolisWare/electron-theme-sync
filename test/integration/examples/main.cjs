/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

const assert = require("node:assert/strict");
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { app, nativeTheme } = require("electron");

const example = process.argv.at(-1);
const directory = join(__dirname, "../../../examples/basic", example);
const { main } = require(join(directory, "package.json"));
const profile = app.commandLine.getSwitchValue("user-data-dir");
assert.ok(profile, "A temporary user data directory is required");
app.setPath("userData", profile);

function fail(error) {
  console.error(`${example} example:`, error);
  app.exit(1);
}

app.enableSandbox();
app.once("browser-window-created", (_event, window) => {
  window.hide();
  const contents = window.webContents;
  contents.once("preload-error", (_event, _path, error) => fail(error));
  contents.once("render-process-gone", (_event, details) => fail(details));
  contents.once("did-finish-load", async () => {
    try {
      const renderer = readFileSync(join(__dirname, "renderer.js"), "utf8");
      const processInfo = app.getAppMetrics().find(({ pid }) => pid === contents.getOSProcessId());
      // Electron reports OS sandbox status on macOS and Windows.
      if (process.platform !== "linux") {
        assert.equal(processInfo?.sandboxed, true, "Expected a sandboxed renderer");
      }
      for (const [index, mode] of ["system", "light", "dark", "system"].entries()) {
        const state = await contents.executeJavaScript(
          `(${renderer})(${JSON.stringify(mode)}, ${index === 0})`
        );
        assert.equal(nativeTheme.themeSource, mode);
        assert.equal(state.isDark, nativeTheme.shouldUseDarkColors);
        if (index > 0) {
          const saved = JSON.parse(readFileSync(join(profile, "theme-sync.json"), "utf8"));
          assert.equal(saved.mode, mode);
        }
      }
      writeFileSync(join(profile, "passed"), example);
      app.exit(0);
    } catch (error) {
      fail(error);
    }
  });
});

// Load the same bundled entry point as npm start, including the ESM variant.
import(pathToFileURL(join(directory, main)).href).catch(fail);
