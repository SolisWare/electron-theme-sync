<!--
Copyright (c) 2026 SolisWare and contributors.

All rights reserved. Licensed under the MIT license.
See the LICENSE file in the project root directory for details.
-->

# Security Policy

## Supported versions

Security updates are provided for the latest published version of
`@solisware/electron-theme-sync`.

| Version | Supported |
|---|---|
| Latest published version | Yes |
| Older versions | No |

## Report a vulnerability

Do not disclose suspected vulnerabilities in a public issue, discussion, or
pull request.

Report them privately through one of these channels:

- [GitHub private vulnerability reporting](https://github.com/SolisWare/electron-theme-sync/security/advisories/new)
- Email [solisware@mail.com](mailto:solisware@mail.com)

Include as much of the following information as possible:

- A description of the vulnerability and its potential impact
- The affected package, Electron, React, and operating-system versions
- Whether the issue occurs in the main, preload, or renderer process
- Steps or a minimal Electron project that reproduces the issue
- The persistence path and sanitized `theme-sync.json` contents, when relevant
- Relevant `BrowserWindow.webPreferences`, especially isolation and sandbox settings
- Any known mitigations or suggested fixes
- Whether the vulnerability has been disclosed elsewhere

Do not include secrets, credentials, personal filesystem paths, or personal
information that are not required to reproduce the issue. Remove unrelated
application data before sharing persisted state or diagnostic output.

## Security-sensitive areas

Reports are particularly useful when they involve:

- Invoking theme IPC handlers with values outside `system`, `light`, or `dark`
- Exposing Electron's raw `ipcRenderer` or capabilities beyond the documented
  `electronThemeSync` bridge
- Reading or writing files outside `persistPath` through a crafted `fileName`,
  symbolic link, or temporary-file path
- Malformed persisted data causing code execution, denial of service, or access
  to unrelated application data
- Untrusted renderer content gaining main-process or filesystem capabilities
- Renderer subscriptions, listeners, or queued broadcasts that can be abused
  repeatedly to exhaust resources
- Stale or reordered IPC responses crossing a trust boundary or applying an
  unauthorized theme selection
- Package imports that unexpectedly execute Electron or application behavior

An incorrect color, temporary startup flash, or missed theme update is normally
a regular bug. Treat it as a security report when it crosses a process or file
trust boundary, exposes unintended capabilities or data, enables code
execution, or can be abused for a meaningful denial of service.

## What to expect

SolisWare will review the report, confirm receipt, investigate affected
versions, and coordinate remediation and disclosure with the reporter. Please
allow time for a fix to be prepared and released before publicly disclosing the
vulnerability.

If an issue originates in Electron, React, Node.js, npm, or another dependency,
report it to that project's security team when the source is clear. If the
source is uncertain or the issue involves this package's integration with a
dependency, report it to SolisWare first.
