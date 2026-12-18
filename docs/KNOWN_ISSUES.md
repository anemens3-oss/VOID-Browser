# Known issues — 2026-12-17

2026-12-18 title-row removal and Gecko readiness are recorded in `../REFACTOR_STATUS.md`. The source tests passed, but native caption pixels still need visible-window verification. Safari, Gecko and XPI installation remain open.

2026-12-18: Zen menu/player/caption geometry repairs are documented in `ZEN_UI_REPAIR_2026-12-18.md`. Native Windows caption controls still need a user-visible desktop screenshot check; the automated session captured geometry but could not capture their actual pixels.

The user-supplied asset comparison and rebuilt Zen compact behavior are documented in `ZEN_ASSET_COMPARISON_2026-12-17.md`. The match covers one new-tab screenshot only. Native Zen compact variants, workspaces, split behavior and other original states still require matched evidence and implementation.

The latest Studio fix and rebuilt preview are recorded in `DESIGN_PARITY_CHECKPOINT_2026-12-17.md`. The Studio scroll reset is fixed in the tested profiles; the underlying ten vendor profiles still lack objective parity measurements and the feature gaps below remain.

Latest changes to Media Center and the new-tab icon are documented in `VOID_CRITICAL_FIXES_REPORT.md`. The Preview-Windows executables were rebuilt and the unpacked app passed local media and ten-profile checks. Live YouTube, YouTube Music and Spotify remain unverified.

The newer welcome/render/address fixes passed source tests and a fresh Preview-Windows package check at 100%. The three-minute playback soak was run on source Electron. The current compact player is a VOID implementation measured against the supplied screenshots; it is not the original Zen component. A Windows Gecko/Zen fork PoC and signed XPI installation are still absent. See `ENGINE_ARCHITECTURE_DECISION.md`.

1. **Design parity incomplete.** Ten profiles have different layout families and chrome styling, but many settings, popovers, extension/download/history surfaces still share VOID components. See `../research/IMPLEMENTATION_STATUS.md`. Do not present the alpha as a complete clone.
2. **Windows engine mismatch with requested Gecko.** Windows VOID still uses Electron/Chromium `WebContentsView`; Android uses GeckoView. Selecting Firefox or Zen design does not add XPI or Gecko compatibility. A separate engine migration and acceptance test are required.
3. **YouTube unresolved in this run.** Both general and targeted checks hit `ERR_NAME_NOT_RESOLVED` before YouTube loaded. `nslookup` against resolver `1.1.1.1` timed out. Other external sites loaded. Network/DNS must be retested before claiming playback success.
4. **Incomplete screenshot matrix.** Home and address suggestion captures exist at five display scales and Studio captures at 100%, but menu, context menu, extensions, downloads, Media Center, private window and content-page captures are not complete per profile. Address suggestions currently reserve vertical space while open; they still need a native overlay treatment for exact Chrome-like behavior on a live content page.
5. **Preview build not signed.** Windows installers will show the usual unsigned-app warning. The prior stable binaries remain in `release/Windows`.
6. **Arc is a historical reference.** Its official FAQ says desktop Arc stops working on 2026-12-22; this profile describes its UX patterns and has no association with Arc.
