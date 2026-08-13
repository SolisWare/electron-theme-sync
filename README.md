<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

# electron-theme-sync

A `useSystemTheme()` React hook synced live with Electron's `nativeTheme`, with a persisted Light / Dark / System override — the three-way toggle almost every desktop app ships.

`nativeTheme` only exists in the main process, so getting it into a React renderer means hand-wiring IPC, a live subscriber, and persistence across restarts. This package does all three, split cleanly across main / preload / renderer so it works correctly with `contextIsolation` enabled (the default and recommended setting).

## Install

```bash
npm install electron-theme-sync
```

`electron` and `react` are peer dependencies.

## Usage

**1. Main process** — call once, after `app.whenReady()`:

```ts
import { app } from "electron";
import { setupThemeSync } from "electron-theme-sync/main";

app.whenReady().then(() => {
  const cleanupThemeSync = setupThemeSync({ persistPath: app.getPath("userData") });
  // ...create your BrowserWindow as usual

  app.once("before-quit", cleanupThemeSync);
});
```

**2. Preload script** — exposes the bridge safely to the renderer:

```ts
import { exposeThemeSyncBridge } from "electron-theme-sync/preload";

exposeThemeSyncBridge();
```

**3. Renderer** — use the hook anywhere in your React tree:

```tsx
import { useSystemTheme } from "electron-theme-sync";

function ThemeToggle() {
  const { mode, isDark, setMode } = useSystemTheme();

  return (
    <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  );
}

function App() {
  const { isDark } = useSystemTheme();
  return <div data-theme={isDark ? "dark" : "light"}>{/* ... */}</div>;
}
```

`isDark` is always a resolved `true`/`false` — even when `mode` is `"system"` — so your components never need to branch on `mode` themselves to decide what to render.

## API

### `setupThemeSync(options)` — `electron-theme-sync/main`

| Option | Type | Description |
|---|---|---|
| `persistPath` | `string` | Directory to persist the chosen mode in — typically `app.getPath("userData")` |
| `fileName` | `string` | Optional. Override the persisted file's name. Default: `"theme-sync.json"` |

Restores the persisted mode on startup, listens for OS theme changes, and registers the IPC handlers the preload bridge calls. It returns an idempotent cleanup function that removes those listeners and handlers. Calling `setupThemeSync()` again before cleanup throws an error.

### `exposeThemeSyncBridge()` — `electron-theme-sync/preload`

Exposes `window.electronThemeSync` via `contextBridge`. Call this in your preload script; never expose raw `ipcRenderer` to the renderer directly.

### `useSystemTheme()` — `electron-theme-sync`

Returns `{ mode, isDark, setMode }`:

- `mode` — `"system" | "light" | "dark"`, the user's chosen setting
- `isDark` — live resolved boolean, updates instantly on OS theme change when `mode` is `"system"`
- `setMode(mode)` — updates the mode, persists it in the main process, and broadcasts the change to every window

## Scope

This package solves **state and sync** — it does not touch your CSS or styling. Pair `isDark`/`mode` with `prefers-color-scheme`, a `data-theme` attribute, or your own theming solution to actually change how things look.

It also doesn't depend on any other store package — persistence is a single small JSON file it manages itself, though it composes cleanly alongside something like `electron-secure-store` if you're already using one for other settings.

## License

MIT © [SolisWare](https://github.com/soliswaredev)
