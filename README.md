<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

# @solisware/electron-theme-sync

A `useSystemTheme()` React hook synced live with Electron's `nativeTheme`, with a persisted Light / Dark / System override — the three-way toggle almost every desktop app ships.

`nativeTheme` only exists in the main process, so getting it into a React renderer means hand-wiring IPC, a live subscriber, and persistence across restarts. This package does all three, split cleanly across main / preload / renderer so it works correctly with `contextIsolation` enabled (the default and recommended setting).

## Features

- Keeps every React hook consumer synchronized with Electron's live resolved
  native theme.
- Persists a three-way `system`, `light`, or `dark` selection across launches.
- Uses a narrow context-isolated preload bridge instead of exposing raw
  Electron IPC to renderer code.
- Shares one subscription and initial request across all hook instances in a
  renderer.
- Rejects invalid renderer-supplied modes and unsafe persistence file names.
- Handles stale IPC responses, destroyed windows, corrupt persisted data, and
  cleanup deterministically.
- Ships TypeScript declarations plus ECMAScript module and CommonJS builds.

## Compatibility

- Node.js 16 and newer
- Electron 20 and newer
- React 17 and newer
- ECMAScript modules and CommonJS
- Electron renderers using `contextIsolation`

Node.js, Electron, and React compatibility ranges are exercised independently
in CI. Current Electron development releases can require a newer Node.js
toolchain to install even though the published library retains its Node.js 16
runtime baseline.

## Install

```bash
npm install @solisware/electron-theme-sync
```

`electron` and `react` are peer dependencies.

Complete standalone Electron and React applications are available in both
[`examples/basic/javascript`](https://github.com/SolisWare/electron-theme-sync/tree/main/examples/basic/javascript)
and [`examples/basic/typescript`](https://github.com/SolisWare/electron-theme-sync/tree/main/examples/basic/typescript).

## Usage

**1. Main process** — call once, after `app.whenReady()`:

```ts
import { app } from "electron";
import { setupThemeSync } from "@solisware/electron-theme-sync/main";

app.whenReady().then(() => {
  const themeSync = setupThemeSync({ persistPath: app.getPath("userData") });
  // ...create your BrowserWindow as usual

  app.once("before-quit", () => {
    themeSync.dispose();
  });
});
```

**2. Preload script** — required by `useSystemTheme()` to expose the bridge safely to the renderer:

```ts
import { exposeThemeSyncBridge } from "@solisware/electron-theme-sync/preload";

exposeThemeSyncBridge();
```

Electron applications do not have to use a preload script in general, but this
package requires one for renderer synchronization. With Electron's recommended
`contextIsolation: true` and `nodeIntegration: false` settings, the renderer
cannot access `ipcRenderer` directly. The preload bridge provides only the
narrow theme API needed by the hook.

If your application does not have a preload yet, create a minimal file such as
`src/preload.ts` containing the code above. Configure your build to emit it as a
JavaScript preload file, then pass that output path to `BrowserWindow`:

```ts
import { BrowserWindow } from "electron";
import { join } from "node:path";

const window = new BrowserWindow({
  webPreferences: {
    // Point this at the compiled preload output, not the TypeScript source.
    preload: join(__dirname, "preload.cjs"),
    contextIsolation: true,
    nodeIntegration: false,
  },
});
```

The exact output path and extension depend on your application bundler. If the
main process is native ESM and does not provide `__dirname`, resolve the compiled
preload relative to `import.meta.url` instead:

```ts
import { fileURLToPath } from "node:url";

const preload = fileURLToPath(new URL("./preload.cjs", import.meta.url));
```

An application that uses only `setupThemeSync()` in the main process does not
need a preload. However, without `exposeThemeSyncBridge()`, the React hook cannot
connect: `window.electronThemeSync` remains undefined, `isReady` remains false,
and `error` reports the missing bridge. Do not work around this by enabling Node
integration or exposing Electron's raw `ipcRenderer` to the page.

**3. Renderer** — use the hook anywhere in your React tree:

```tsx
import { useSystemTheme } from "@solisware/electron-theme-sync";

function ThemeToggle() {
  const { mode, isReady, error, setMode } = useSystemTheme();

  if (!isReady) {
    return <span>{error ? error.message : "Loading theme…"}</span>;
  }

  return (
    <select
      value={mode}
      onChange={(event) => {
        void setMode(event.target.value as typeof mode).catch(() => {
          // The hook exposes the failure through `error` and restores the previous mode.
        });
      }}
    >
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

### `setupThemeSync(options)` — `@solisware/electron-theme-sync/main`

| Option | Type | Description |
|---|---|---|
| `persistPath` | `string` | Directory to persist the chosen mode in — typically `app.getPath("userData")` |
| `fileName` | `string` | Optional. Override the persisted file's name. Directory segments and absolute paths are rejected. Default: `"theme-sync.json"` |

Restores the persisted mode on startup, listens for OS theme changes, and registers the IPC handlers the preload bridge calls. Mode changes are persisted atomically by writing a temporary file in the same directory and renaming it into place. Persistence failures do not crash the main process or prevent the in-memory theme change. The function returns a `ThemeSyncController` with an idempotent `dispose()` method that removes its listeners and handlers. Calling `setupThemeSync()` again before disposing the active controller throws an error.

### `exposeThemeSyncBridge()` — `@solisware/electron-theme-sync/preload`

Exposes `window.electronThemeSync` via `contextBridge`. A preload that calls this
function is required when using `useSystemTheme()`. It may be a dedicated minimal
preload or part of an existing application preload. Never expose raw
`ipcRenderer` to the renderer directly.

### `useSystemTheme()` — `@solisware/electron-theme-sync`

Returns `{ mode, isDark, isReady, error, setMode }`:

- `mode` — `"system" | "light" | "dark"`, the user's chosen setting
- `isDark` — live resolved boolean, updates instantly on OS theme change when `mode` is `"system"`
- `isReady` — `true` after the hook receives its first state from the main process
- `error` — the latest bridge or IPC error, or `null`; cleared by a newer successful update
- `setMode(mode)` — optimistically updates the mode and returns a promise. Each failed call rejects its own promise. If the latest call fails, the hook restores the last confirmed state (or the startup fallback if none has arrived) and sets `error`. On success, it resolves after reconciling the authoritative main-process state

All `useSystemTheme()` calls within one renderer share a single store, initial
IPC request, and main-process subscription. Delayed initialization or mutation
responses are ignored when a newer broadcast has already arrived, so mounting
the hook in multiple components cannot move the renderer back to stale state.
The main process broadcasts only to live renderer contents that have invoked
the theme bridge; unrelated windows and DevTools are not targeted automatically.

When the last hook unmounts, the renderer removes its bridge listener and
clears the cached theme and error. The next mount starts with the fallback
and `isReady: false` while it requests fresh state. Unmounting does not cancel
requests already sent to the main process. Their promises still settle for
the original callers, but their responses cannot overwrite the new subscription's
state. The fresh state can reflect a change the main process applied meanwhile.

If you select Dark and then Light before either request finishes, the hook
keeps Light selected while the second request is pending, unless a broadcast
arrives. If both requests fail, the hook restores the last confirmed theme.
If Dark succeeds and Light fails, the hook settles on Dark and retains the
Light request’s error, even if the Dark response arrives last. A delayed
initial state can also supply the rollback state without replacing a pending
selection.

### Loading and errors

Before the main process responds, the hook uses `{ mode: "system", isDark: false }` as a temporary fallback and returns `isReady: false`. Because that fallback may not match the user's actual system theme, delay theme-dependent rendering until `isReady` becomes `true` if an initial light-theme flash would be noticeable.

`error` is populated when the preload bridge is unavailable, the initial state request fails, or `setMode()` fails. A newer successful state update clears it. Configuration errors such as a missing preload bridge leave `isReady` as `false`.

`setMode()` also rejects on failure so event handlers can perform their own logging, notifications, or recovery. If the hook's `error` value is sufficient for the UI, attach a no-op rejection handler to avoid an unhandled promise rejection:

```tsx
void setMode("dark").catch(() => {
  // The hook exposes the failure through `error`.
});
```

### Generated API reference

To generate browsable TypeDoc documentation for the renderer, main-process,
and preload entry points, use Node.js 20 or newer and run:

```bash
npm run docs
```

Open `docs/index.html` to browse package-level documentation, exported methods,
interfaces, properties, parameters, return values, examples, and error
conditions. The generated directory is intentionally not committed; CI
rebuilds it and uploads the complete static site as a versioned artifact.

## Scope

This package solves **state and sync** — it does not touch your CSS or styling. Pair `isDark`/`mode` with `prefers-color-scheme`, a `data-theme` attribute, or your own theming solution to actually change how things look.

It also doesn't depend on any other store package — persistence is a single small JSON file it manages itself, though it composes cleanly alongside something like `electron-secure-store` if you're already using one for other settings.

## Frequently asked questions

### Does this package change my application's CSS?

No. It supplies synchronized theme state. Use `isDark` or `mode` to set a class,
data attribute, design-system theme, or another styling mechanism.

### Can several windows use the hook?

Yes. Each renderer gets its own preload bridge and shared local store. The main
process tracks renderers after their first state request and broadcasts changes
only to those live subscribers.

### What happens if the persisted file is missing or malformed?

Startup falls back to `system`. The package ignores unreadable or invalid
persisted data rather than preventing the application from launching.

### Can I call `setupThemeSync()` more than once?

Only one controller can be active at a time. Call `dispose()` on the existing
controller before setting up another one; repeated calls to `dispose()` are
safe.

### Does this work without a preload script?

The main-process API does, but `useSystemTheme()` does not. The hook requires
`exposeThemeSyncBridge()` in the window's preload script so it can communicate
without enabling Node.js integration in the renderer.

## Contributing

Development setup, commands, test organization, and pull-request guidance are
documented in [CONTRIBUTING.md](./CONTRIBUTING.md).

## Security

Security policy and private vulnerability-reporting guidance are documented in
[SECURITY.md](./SECURITY.md).

## License

MIT © [SolisWare](https://github.com/SolisWare) and contributors.
See the [LICENSE](./LICENSE) file in the project root directory for details.
