/**
 * Copyright (c) 2026 SolisWare and contributors.
 *
 * All rights reserved. Licensed under the MIT license.
 * See the LICENSE file in the project root directory for details.
 */

import { useEffect } from "react";

// The renderer imports the React hook from the package's root entry point.
// Main-process and preload APIs intentionally live in separate entry points.
import { useSystemTheme, type ThemeMode } from "@solisware/electron-theme-sync";

const MODES: ReadonlyArray<{ mode: ThemeMode; label: string; description: string }> = [
  { mode: "system", label: "System", description: "Follow the operating system" },
  { mode: "light", label: "Light", description: "Always use the light theme" },
  { mode: "dark", label: "Dark", description: "Always use the dark theme" },
];

export function ThemeSwitcher(): React.JSX.Element {
  // useSystemTheme() subscribes this component to the authoritative state held
  // by Electron's main process. `mode` is the saved user choice, while `isDark`
  // is Electron's currently resolved appearance when that choice is System.
  const { mode, isDark, isReady, error, setMode } = useSystemTheme();
  const selectedModeLabel = MODES.find((option) => option.mode === mode)?.label ?? mode;

  useEffect(() => {
    // The package synchronizes state; the consuming app decides how that state
    // affects its UI. This example selects CSS through a root data attribute.
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
  }, [isDark]);

  const selectMode = (nextMode: ThemeMode): void => {
    // setMode() updates optimistically, persists through main-process IPC, and
    // resolves after the hook reconciles Electron's authoritative state.
    void setMode(nextMode).catch(() => {
      // On failure the hook restores the previous mode and exposes `error`,
      // which the alert below renders for the user.
    });
  };

  return (
    <main className="page" aria-busy={!isReady}>
      <section className="card">
        <div className="eyebrow">electron-theme-sync</div>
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
