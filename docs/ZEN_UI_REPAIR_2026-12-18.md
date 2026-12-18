# Zen UI repair — 2026-12-18

## User-reported defects and fixes

| Reported defect | Change | Evidence |
| --- | --- | --- |
| Windows caption buttons appear as a separate block with a gap and overlap page content | Zen's 32 px caption band and native title bar overlay now use the same dark color; live Zen web content begins at y=32 | `tools/zen-chrome-regression.js`: HTML surface y=32 and native `WebContentsView` y=32. A full desktop pixel capture of Windows caption controls was unavailable in the test session; visual inspection on the user's display is still needed. |
| Three-dot menu opens at the opposite side | Click location is sent to the main process; the native popup is clamped near its trigger | Zen menu x=7, y=39; Chrome menu x=1040, y=103 in a 1260 px test window. |
| Zen player appears high in the rail and shows a raw URL | The compact player is ordered immediately above the rail footer, styled to match the supplied small dark Zen card, and falls back to page title or host instead of URL text | `tools/media-regression.js --zen` passed: card position, metadata text, pause persistence, two sources and source switching. Screenshot: `../release/Build-Logs/media/zen-playing.png`. |
| Compact Zen rail can be blocked by caption drag region | The revealed rail and search bar now sit above the caption drag region | `tools/zen-reference-capture.js` passed hidden, hover reveal and button restore after the change. |

The original Zen media implementation was inspected in the user's local `C:\Users\albina\Downloads\desktop-dev\desktop-dev\src\zen\media\zen-media-controls.inc.xhtml` and `zen-media-controls.css`. It places media cards at the bottom of the sidebar and groups title, progress and playback controls. VOID's implementation uses its own DOM and CSS; no Zen source or assets were copied into the package.

## Verification and limits

Source checks passed for all ten profile layouts, local web content alignment, Zen Studio scroll, default media, Zen media and the Zen window/menu scenario. The newly rebuilt unpacked Windows preview also passed the ten-profile and content checks, Zen media, Zen menu/window geometry, Zen Studio scroll and the reference capture/Compact Mode test. The comparison remains limited to the supplied stills and the one live Zen screenshot in `E:\VOID_ASSET_LIBRARY\01_ZEN\28_SCREENSHOTS`. A UI screenshot of the native Windows caption buttons could not be captured in this noninteractive test session, so the exact appearance of those controls on the user's desktop remains unverified. Zen's full popup, media metadata, toolbar and Gecko behavior are still different from the original.
