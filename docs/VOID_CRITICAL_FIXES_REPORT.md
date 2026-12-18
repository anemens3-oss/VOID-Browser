# VOID critical fixes — 2026-12-17

## Project location and recovery point

The active source project is `C:\Users\albina\Documents\браузер`. `package.json` selects `src/main.js` as the Electron entry point and packages `src/**/*` through electron-builder. `src`, `docs`, `android`, and build scripts are present. There is no `app` directory and no Git repository at this root (`git rev-parse` reports not a repository), so there is no commit or Git status to report. A source snapshot before this phase is `.tools/void-before-critical-ui-fixes-2026-12-17.zip`.

`release/Preview-Windows` is the output directory. Its Setup/Portable executables and `win-unpacked` tree are built artifacts, not the source of truth. The attached brief names an older `C:\Users\aneme\OneDrive\Документы\VOID-Browser` path; the user's newer path instruction supersedes it.

## Verified changes in source

- `src/media-page.js`: a media element must keep playing for 1.1 seconds and be unmuted, audible by element volume, ready and connected before it enters the registry. A short muted preview therefore does not create a Media Center entry. Once registered, pause retains the entry; ended, removed and navigated media clear it.
- `src/ui.js` and `src/ui.css`: the compact player has Previous, Play/Pause and Next as its three main controls. The source selector shows two or more media sessions with favicon, source and title, and highlights the selected one. Playback state reads from the selected tab. Missing Previous/Next capabilities yield disabled controls. The separate Media Center and native menu still expose secondary actions.
- `src/ui.js` and `src/ui.css`: internal new tabs show a circular VOID mark instead of the generic globe icon. Existing site favicons continue to take precedence on navigated tabs.
- `src/ui.js`: media progress time no longer participates in the render keys for the tab rail or ordinary pages. Only the compact player receives a targeted update; the full Media Center panel still updates its data. This addresses the repeated DOM reset when audio plays in another tab.
- `src/ui.html`, `src/ui.js`, and `src/ui.css`: removed the extra lower VOID launch word, detached the launch layer immediately after its three-second video interval, and changed the first welcome heading to “Привет / Это браузер / все в одном” using the existing Georgia title style.
- `src/ui.css`: the address input has no separate border or focus outline; the enclosing address form owns the visible focus state. This removes the nested focus rectangle visible in the supplied capture.

## Tests and limits

`tools/media-regression.js` passed in source Electron and the rebuilt unpacked Windows preview: muted video preview absent, real HTML5 audio present, pause retained, exactly three compact playback controls, resume, two sources, source selection, and closed tab cleanup. `tools/design-profiles.js 1` passed all ten profiles in source and the rebuilt preview after the icon change. These local tests do not establish YouTube, YouTube Music or Spotify behavior; live YouTube had a DNS resolution failure in the prior check.

After the latest changes, the source media test passed a three-minute soak with background audio updates; the same `.home` and `.tabs` DOM nodes and an unsubmitted address draft survived. The source profile test passed all ten profiles at 100–200% scaling, including the new welcome text and computed address focus geometry. The rebuilt unpacked Windows preview passed the media regression and ten-profile 100% scenario. The long soak was run on source Electron, not on the package.

The requested Gecko Windows migration has not started: this Windows code still uses Electron/Chromium `WebContentsView`; Android uses GeckoView. A Firefox/Zen fork PoC must first prove a standalone VOID build, browsing, tabs, signed XPI installation and restart persistence. The source tree for such a fork is not present in this project. Full Zen visual reproduction, toggle/weather redesign and a complete screenshot matrix remain open.
