# Third-party notices

ui-loop is MIT licensed (see [LICENSE](./LICENSE)). It contains no vendored, copied, or modified
third-party source code. The components below are used at runtime only, from the user's own
installation, and are neither bundled nor redistributed with this repository.

## playwright-core

- Role: drives the browser (launch, navigate, screenshot, evaluate).
- Loaded from: `REA_PLAYWRIGHT_PATH`, `browser.playwrightPath`, a local `node_modules`, or Node module resolution.
- License: Apache License 2.0 — https://github.com/microsoft/playwright/blob/main/LICENSE
- The API is used as published; no files are patched.

## Browser (Chrome / Edge / Chromium)

- Role: renders the page being captured.
- Loaded from: `REA_BROWSER_EXECUTABLE`, `browser.executable`, or a standard system install path.
- License: proprietary (Google Chrome, Microsoft Edge) or BSD-style (Chromium), per the installed product.
- Launched as an external process; no browser code is shipped here.

## Node.js

- Role: runtime for the scripts.
- License: MIT — https://github.com/nodejs/node/blob/main/LICENSE

## Demo page

`demo/` (index.html, styles.css, app.js) is original work written for this repository, including its
CJK sample data. No framework, icon set, font file, or CSS reset from a third party is included; the
page uses system fonts only.

## What is deliberately not included

- No Playwright browser binaries, no `node_modules`, no screenshots, no saved login sessions
  (`shots/`, `.auth/`, `.tmp/` are git-ignored).
- No machine-specific absolute paths; everything is resolved at runtime.
