/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import React, { useEffect } from "react";

// The renderer hook comes from the package root. Main and preload APIs use
// their own entry points so process-specific code never leaks into this bundle.
import { useSystemTheme } from "@solisware/electron-theme-sync";

const MODES = [
  { mode: "system", label: "System", description: "Follow the operating system" },
  { mode: "light", label: "Light", description: "Always use the light theme" },
  { mode: "dark", label: "Dark", description: "Always use the dark theme" },
];

export function ThemeSwitcher() {
  // `mode` is the persisted choice; `isDark` is Electron's resolved appearance.
  const { mode, isDark, isReady, error, setMode } = useSystemTheme();
  const selectedModeLabel = MODES.find((option) => option.mode === mode)?.label ?? mode;

  useEffect(() => {
    // The hook provides state; the application decides how to apply it.
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
  }, [isDark]);

  const selectMode = (nextMode) => {
    // setMode() updates optimistically and persists through main-process IPC.
    void setMode(nextMode).catch(() => {
      // The hook rolls back and exposes the failure through `error`.
    });
  };

  return (
    <main className="page" aria-busy={!isReady}>
      <section className="card">
        <div className="eyebrow">electron-theme-sync · JavaScript</div>
        <h1>Choose your appearance</h1>
        <p className="intro">
          The selection is persisted by Electron's main process and synchronized
          with every renderer window using the hook.
        </p>

        {!isReady ? (
          <div className="status">Loading the saved theme…</div>
        ) : (
          <fieldset className="mode-list">
            <legend>Theme</legend>
            {MODES.map((option) => (
              <label className="mode-option" key={option.mode}>
                <input
                  checked={mode === option.mode}
                  name="theme-mode"
                  onChange={() => {
                    selectMode(option.mode);
                  }}
                  type="radio"
                />
                <span>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="theme-status" aria-live="polite">
          <div>
            Selected mode: <strong>{selectedModeLabel}</strong>
          </div>
          <div>
            Resolved appearance: <strong>{isDark ? "Dark" : "Light"}</strong>
          </div>
        </div>

        {error ? (
          <p className="error" role="alert">
            Theme update failed: {error.message}
          </p>
        ) : null}
      </section>
    </main>
  );
}
