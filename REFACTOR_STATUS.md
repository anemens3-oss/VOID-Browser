# VOID Browser refactor status — 2026-12-18

## Current checkpoint

The separate visible `VOID Browser` title row was removed. Tabs or side navigation now begin at the top edge; the native Windows caption buttons retain a reserved 140 px area. The non-Zen content top changed from 101 to 69 px in horizontal layouts and from 79 to 47 px in side layouts. Zen live content remains at 32 px under the native caption area. Empty chrome areas remain draggable. The source tests passed at 100% and 200% display scales. The rebuilt unpacked Windows preview passed all ten profile layout and local page alignment checks at 100%, plus the Zen/Chrome menu and caption geometry test.

Code: `src/ui.html`, `src/ui.css`, `src/main.js`, `src/design-profiles/zen/profile.css`, `tools/design-profiles.js`. The source tree has no Git repository, so `git status` is unavailable.

## Reference library

The new user library at `E:\аопытка номер 2\VOID-REFERENCE-LIBRARY` reports 425 assets and 357 browser UI screenshots. It includes Chrome, Firefox, Edge, Safari, Opera, Brave, Vivaldi, Opera GX, Arc and Zen. `01-CHROME/01-Main-Window/chrome_main_window.png` shows tabs and native controls sharing the first row; the title-row change follows that arrangement. The library is read-only reference material, not bundled in VOID. No same-size image-diff score was calculated for this change.

## Engine gate

Windows VOID still creates Electron/Chromium `WebContentsView` objects in `src/main.js`. The local `C:\Users\albina\Downloads\desktop-dev\desktop-dev` tree contains Zen's application source and `surfer.json`, targeting Firefox 162.0.1, but no complete desktop Gecko build tree or executable runtime was found in the checked local paths. Python, Rust/Cargo, clang-cl, Mercurial and mach were not on PATH; no `firefox.exe` or `zen.exe` was found under AppData or Program Files. A Windows Gecko build and signed XPI installation test have **not** been run. Mozilla documents a [Windows Firefox build workflow](https://source.firefox.dev/docs/mach/windows-usage-outside-mozillabuild.html), while [GeckoView is an Android embedding library](https://source.firefox.dev/docs/mobile/android/geckoview/contributor/geckoview-architecture.html). This requires a separate Firefox/Zen desktop build, not a setting in Electron.

## Product scope still open

- The current selector contains VOID Original and nine vendor profiles. It has no Safari profile. The requested target is ten original browser modes **plus** VOID Original.
- Vendor menus, settings, tab behavior and extension interfaces are still incomplete. The current profiles cannot be called full replicas.
- Firefox XPI one-click installation and persistence are unimplemented on Windows. The existing Electron store supports three bundled Chromium extensions and import of an unpacked Chromium folder.
- Native Windows caption controls were not captured in a full desktop screenshot in this automated session. Their exact pixels and drag feel need a visible-window check.

## Next concrete work

1. Establish a reproducible Windows Firefox/Zen source build with pinned revision and toolchain. Run a separately branded Gecko prototype with navigation, tabs and a signed XPI across restart.
2. Then map the 357 reference UI screenshots to matched VOID states and implement ten vendor profiles including Safari. Keep VOID Original as an eleventh selectable design.
3. Test menu, media, downloads, extensions, settings and live sites against the originals at matched DPI/viewport. Record measured differences without claiming an unsupported percentage.
