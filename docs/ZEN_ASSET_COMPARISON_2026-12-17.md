# Zen asset comparison — 2026-12-17

## Reference and method

The user supplied `E:\VOID_ASSET_LIBRARY` (9,028 files: 5,249 SVG, 2,959 PNG and other formats). The reference for this checkpoint is `01_ZEN/28_SCREENSHOTS/zen_main_window.png`, 1426×893, dated 2026-12-17 21:18 local time. `MASTER_INDEX/ASSET_SOURCES.md` calls it a live capture from an installed Zen Browser. The capture has one active new tab, a dark appearance and a transient “Update Complete!” popup. Its Zen version, DPI and theme settings are not embedded in the image. No installed Zen/Firefox was found in the standard uninstall registry, Program Files or local Programs paths during this run.

`tools/zen-reference-capture.js` launches isolated VOID source Electron at 1426×893, chooses Zen profile, dark appearance, one new tab and no wallpaper/widgets, then saves `release/Build-Logs/zen-reference/source/void-zen.png`, `overlay.png` and `pixel-diff.png`. Passing an executable path writes the same captures under `packaged/`. The test also exercises compact sidebar hide, edge hover reveal and button restore.

The image mean absolute RGB channel error after the changes is 4.41/255 for the full frame, 12.20 in the sidebar, 4.82 in the upper content header and 4.28 in the central home area. The first comparable VOID capture before the Zen layout reconstruction measured 11.06/255 full frame. These are **color errors, not similarity percentages**. Large uniform dark areas dominate them. The Zen update popup, locale, font rendering and content state are unmatched, so the numbers cannot establish a 99.999% target.

## Concrete differences

| Original capture | Current VOID capture | Difference and next correction | Source |
| --- | --- | --- | --- |
| Sidebar ends at x≈188 | Sidebar now ends at x=188 in matched capture | Similar width; native content view alignment verified after animation | `src/ui.js`, `src/main.js`, `src/design-profiles/zen/profile.css` |
| Search field at x≈8, y≈43 | Search field at x≈7, y≈43 | Similar position; placeholder, search affordance and focus treatment still differ | `src/ui.js`, Zen CSS |
| Main content begins x≈188, y≈8 | Main content begins x=188, y=0 | Missing top inset/border detail; OS window controls also differ | `src/main.js`, Zen CSS |
| Logo/heading centered near y≈190 | Heading near y≈187 | Typography and ring drawing differ; current mark is CSS approximation | `src/extras.js`, Zen CSS |
| Search pill x≈376–1228, y≈318 | Pill x≈374–1226, y≈318 | Google icon is a text approximation; original icon needs a vetted reusable asset | Zen CSS, `src/extras.js` |
| “Space” label, light gray tab rows | Russian space/tab labels and different favicons | Locale and tab content differ; can only be compared after matching state | `src/ui.js`, `src/design-profiles/zen/profile.css` |
| Update popup in lower sidebar | No update popup | Transient original state; exclude from stable-state scoring, compare a matching popup later | `src/ui.js` |
| Bottom Zen toolbar icons | VOID media/history/bookmark/Studio/settings icons | Functions, order and icon shapes remain different | `src/ui.js`, Zen CSS |
| Native Zen compact mode | VOID hides sidebar with 8 px edge trigger; hover/focus reveals it | Basic hide/reveal works, but Zen's separate toolbar modes, shortcuts and timing remain absent | `src/ui.js`, `src/main.js`, Zen CSS |

## Functional test result and limits

Compact test: hidden sidebar right edge x=8; on edge hover, left edge x=0; clicking expand restores normal mode. Source and newly rebuilt unpacked Windows preview passed the Zen capture/compact test, ten-profile selector test and ten-profile local-content geometry test. The unpacked preview's Zen Studio scroll remained at 300 px after a switch change. This does not establish parity for workspaces, split view, context menus, popups or motion.

Windows remains Electron/Chromium. No Gecko PoC was executed because no desktop Gecko/Zen runtime or source tree was found locally; packaging a working Firefox-derived browser requires a separate source build. `src/store.js` exposes three bundled Chromium extensions and import of an unpacked Chromium extension directory. It does not fetch/install uBlock Origin, Bitwarden, Dark Reader, SponsorBlock or Tampermonkey from within VOID, and it cannot install signed Firefox XPI into Electron. These remain open requirements.

## Next checkpoint

Capture the actual Zen version and matching screenshots for compact revealed/hidden, settings, menus, address suggestions and popups at the same viewport and scale. Compare interactive states and measured geometry, then replace the remaining approximations. Build a separate, pinned Gecko/Zen Windows prototype before promising XPI support.
