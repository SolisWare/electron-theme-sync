<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

`@solisware/electron-theme-sync` synchronizes Electron's `nativeTheme` with
React renderers and persists the user's `system`, `light`, or `dark` selection.
It handles the main/preload/renderer process boundary through a narrow,
context-isolated bridge while leaving all styling decisions to the application.

#### Author

Michael Polowczuk

## Public entry points

Import each API only in its corresponding Electron process.

| Process | Package entry point | API |
|---|---|---|
| Renderer | `@solisware/electron-theme-sync` | `useSystemTheme()` |
| Main | `@solisware/electron-theme-sync/main` | `setupThemeSync()` |
| Preload | `@solisware/electron-theme-sync/preload` | `exposeThemeSyncBridge()` |

<br />

```text
Electron nativeTheme and persisted selection
                    │
                    │  native theme state
                    │
                    ▼
       setupThemeSync() in main
                    │
                    │  validated IPC
                    │
                    ▼
    exposeThemeSyncBridge() in preload
                    │
                    │  contextBridge API
                    │
                    ▼
       useSystemTheme() in React
```

## Integration notes

- Call `setupThemeSync()` once after `app.whenReady()` and dispose its
  controller during application shutdown.
- Call `exposeThemeSyncBridge()` from every participating window's preload
  while keeping `contextIsolation` enabled and `nodeIntegration` disabled.
  For sandboxed windows, bundle local dependencies into the preload file.
- A successful `setMode()` call confirms the theme change. If the settings
  file cannot be written, the theme stays active and the promise still resolves.
- Wait for `isReady` before theme-dependent rendering when an initial fallback
  could cause a visible flash.
- `isDark` is always the resolved color preference, even when `mode` is
  `"system"`.
- Apply the synchronized state to your own CSS or DOM attributes.

## API reference

- {@link index | Renderer API}
- {@link main | Main-process API}
- {@link preload | Preload API}

See the repository
[README](https://github.com/SolisWare/electron-theme-sync#readme) for complete
installation, setup, persistence, error-handling, and runnable-example guidance.
