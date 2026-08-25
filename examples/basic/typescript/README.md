<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

# TypeScript Electron theme switcher

The TypeScript main process is bundled as ESM, demonstrating the package's ESM
exports. Its sandbox-compatible Electron preload is emitted as CommonJS.

This standalone example is a complete Electron, React, and TypeScript application using all three
`@solisware/electron-theme-sync` entry points. It persists a Light, Dark, or System choice,
applies the resolved theme to the document, and reports loading and IPC errors.

The example uses Electron 43 and requires Node.js 22.12 or newer. This does not
change the library's Node.js 16 runtime compatibility.

## How the pieces fit together

```text
src/
├── main/main.mts             ESM Electron lifecycle and setupThemeSync()
├── preload/preload.cts       CommonJS contextBridge exposure
└── renderer/
    ├── main.tsx              React entry point
    ├── ThemeSwitcher.tsx     useSystemTheme() and the three-way control
    └── styles.css             light and dark presentation
```

The main process initializes theme synchronization before creating its window.
The isolated preload exposes only the package's narrow bridge. The React
renderer waits for the restored state, lets the user select a mode, and applies
the resolved `isDark` value through `data-theme` on the root HTML element. Its
status panel displays both the synchronized `mode` value and the resolved Light
or Dark appearance, making persistence and operating-system updates visible.

The selected mode is stored in `theme-sync.json` under Electron's `userData`
directory. Choosing System continues to update live when the operating-system
appearance changes.

## Install, build, and run

Build the package first because the example consumes the repository through
`file:../../..`:

```bash
# From the repository root
npm ci
npm run build

cd examples/basic/typescript
npm ci
npm start
```

`npm start` type-checks and builds the main process, preload, and renderer before
opening Electron. Run it in a graphical desktop session.

In an application consuming the published package, replace the local dependency
with:

```bash
npm install @solisware/electron-theme-sync react react-dom
```

## Security boundary

The window uses `contextIsolation: true` and `nodeIntegration: false`. The
preload calls `exposeThemeSyncBridge()` rather than exposing Electron's raw
`ipcRenderer`. The main process remains responsible for validating mode values.
