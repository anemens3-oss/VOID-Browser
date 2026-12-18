# Design parity checkpoint — 2026-12-17

## Scope and evidence

The requested 99.999% target is **not verified or reached**. The current checks establish basic layout and interaction stability, not pixel or feature parity with vendor browsers. The screenshots in `release/Build-Logs/design-profiles/100/` and `100-packaged/` capture VOID's ten profiles at 100% scale. There is no matched, same-version, same-OS reference screenshot set or image-difference score for all states.

The current comparison basis includes [Zen compact mode documentation](https://docs.zen-browser.app/user-manual/compact-mode) and [Firefox toolbar customization documentation](https://support.mozilla.org/en-US/kb/customize-firefox-controls-buttons-and-toolbars). Zen's hover-revealed sidebar and toolbar variants and Firefox's customizable toolbar demonstrate functional differences that remain in VOID.

| Area | Verified in VOID | Remaining measurable gap |
| --- | --- | --- |
| Ten profile selection | Source and unpacked Windows build: all ten profiles render, retain tabs and show address suggestions at 100%; source previously checked at 100–200% | Vendor-matched screenshots of each state, geometry, fonts, icons, menus and animation timings are missing |
| Settings | Scroll and keyboard focus persist after changing a switch in VOID, Zen, Firefox and Chrome source profiles; Zen and Firefox packaged profiles passed | Each vendor's settings hierarchy and controls differ; only shared VOID Studio exists |
| Settings switch | 44×24 px rounded-rectangle control with 18×18 px thumb and switch semantics in VOID Studio | No per-vendor screenshot comparison or per-profile switch design |
| Page content | Local content surface alignment and tab state passed in ten source profiles | Live site compatibility and performance remain unverified across all profiles |
| Zen | Side layout exists | True compact mode, hover-revealed bars and Gecko/Zen behavior absent |
| Firefox | Top layout exists | Gecko engine, browser chrome, XPI handling and native customization absent |
| Extensions | Local Chromium extensions can be managed; AMO catalog is informational | Signed Firefox XPI cannot be installed into Windows Electron/Chromium |
| YouTube | No successful live playback evidence | DNS failure on this machine blocks a reliable playback verdict |

## Fixes and test results this checkpoint

Before the fix, the Studio `.control` scroller jumped from `scrollTop=468` to `0` after a settings toggle. The renderer now restores nested scroll positions, search query and keyboard focus after a same-panel rebuild. The switch has stable geometry, hover/focus states, a reduced-motion rule and `role=switch`.

`tools/settings-stability.js` passed in VOID, Zen, Firefox and Chrome source profiles. Scroll was preserved at 468, 421, 425 and 425 px respectively. Zen and Firefox packaged profiles passed at 421 and 432 px. `tools/design-profiles.js 1` passed ten profiles in source and packaged builds; `tools/design-content.js` passed ten source profiles. These tests do not establish 99.999% similarity.

## Next comparison gate

Capture originals and VOID at one fixed Windows scaling, viewport, light/dark theme and browser version for each of: new tab, address suggestions, tab bar, menu, settings, media, downloads, extensions, private mode and live content. Record pixel geometry and behavioral deltas; fix them by profile and rerun. Do not assign a percentage until the image and interaction metric is defined and run.
