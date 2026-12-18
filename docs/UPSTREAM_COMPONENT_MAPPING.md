# Upstream component mapping — 2026-12-17

No Zen, Firefox, Chrome, Opera or other vendor UI source file has been copied into this Electron project. Therefore there are no transferred upstream component files to map yet. Current profile CSS and UI are VOID implementations, and their exact parity remains open in `DESIGN_PARITY_REPORT.md`.

For future ports, record source repository and revision, original path, license and notices, dependencies, target VOID path, changed behavior, visual measurements and tests before importing any file. Zen's [compact mode manager](https://github.com/zen-browser/desktop/blob/dev/src/zen/compact-mode/ZenCompactMode.mjs) depends on Firefox frontend globals and cannot execute unchanged in Electron.
