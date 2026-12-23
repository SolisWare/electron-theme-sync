<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

# JavaScript Electron theme switcher

The JavaScript Electron entry points are bundled as CommonJS, demonstrating the
package's CommonJS exports. `npm run build:electron` builds the main process
first and the preload separately. This keeps local dependencies inside
`preload.cjs` because Electron's sandboxed preload cannot use `require()` to
load local files shared with the main process.

This standalone example implements the complete Electron integration in modern
JavaScript and React JSX. It uses `setupThemeSync()` in main,
`exposeThemeSyncBridge()` in preload, and `useSystemTheme()` in the renderer.

The example uses Electron 43 and requires Node.js 22.12 or newer. Build the
library before installing because this repository example uses `file:../../..`:

```bash
# From the repository root
npm ci
npm run build

cd examples/basic/javascript
npm ci
npm start
```

The selected mode is persisted under Electron's `userData` directory. The UI
shows both the saved System/Light/Dark mode and its resolved Light/Dark result.
The window keeps `contextIsolation` enabled, disables Node.js integration, and
exposes only the package's narrow preload bridge.
