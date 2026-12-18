# VOID Browser progress — 2026-12-17

2026-12-18 title-row removal: the visible `VOID Browser` row is gone; tabs/side navigation begin at y=0, native Windows caption buttons are reserved in the top row, and source plus unpacked Windows preview layout/content checks pass. The new 425-asset browser reference library and Gecko build-readiness findings are recorded in `../REFACTOR_STATUS.md`.

2026-12-18 repair: fixed Zen menu anchoring, bottom media card, raw-URL title fallback, caption band color/content inset and compact-rail clickability. Source and rebuilt unpacked Windows preview regression tests pass. See `ZEN_UI_REPAIR_2026-12-18.md` for evidence and visual verification limits.

New asset-library checkpoint: compared the user-supplied 1426×893 live Zen screenshot with matching source and packaged VOID captures. Rebuilt Zen's side chrome and new tab, added hover/focus revealed compact sidebar, and verified page view alignment, Studio scroll and ten-profile switching. Exact image evidence, measured deltas and open gaps are in `ZEN_ASSET_COMPARISON_2026-12-17.md`. Gecko and the requested Firefox extension store remain unimplemented.

Latest checkpoint: fixed Studio scroll/focus reset after changing a switch and replaced the square boolean control with a 44×24 px rounded-rectangle switch. Source checks passed in VOID, Zen, Firefox and Chrome; the newly rebuilt unpacked Windows preview passed Zen and Firefox settings checks and all ten profile layout checks. See `DESIGN_PARITY_CHECKPOINT_2026-12-17.md`. The 99.999% visual/functional target remains unverified and unmet.

Latest source revision: removed the overlapping lower VOID launch word, changed the welcome heading, corrected nested address focus borders and stopped background media time updates from rebuilding the tab rail and new-tab DOM. A three-minute source soak and ten-profile visual checks at 100–200% passed. See `VOID_CRITICAL_FIXES_REPORT.md`, `DESIGN_PARITY_REPORT.md` and `ENGINE_ARCHITECTURE_DECISION.md` for limits and evidence.

Current path audit: source project is `C:\Users\albina\Documents\браузер`; `release/Preview-Windows` contains build outputs. No Git repository or `app` directory is present. See `VOID_CRITICAL_FIXES_REPORT.md` for the latest source changes and tests.

Current preview: `0.7.0-alpha.1`. The full design-reconstruction task is **not complete**. Detailed stage status is in `../research/IMPLEMENTATION_STATUS.md`.

Completed in this iteration:

- Researched official UI references for Zen, Chrome, Firefox, Opera, GX, Vivaldi, Arc, Brave and Edge; saved a source matrix and nine reference folders with verified direct image URLs where available.
- Recorded upstream license evidence and a third-party asset register. No vendor UI code or product imagery was copied.
- Added persistent DesignProfile selection in VOID Studio and the three-dot menu. Switching occurs without restart and keeps core browser state.
- Added distinct side and top layout families, a real slim left tool dock for Opera/GX/Vivaldi, Arc pinned icon tabs, collapsible tab groups and per-profile palettes/geometry/home treatments.
- Checked all ten profiles with two grouped tabs at Windows scale factors 100%, 125%, 150%, 175% and 200%; captured home states at each and Studio states at 100%. Checked selected design persists after app close. The rebuilt unpacked alpha also passed the ten-profile 100% scenario.
- Updated and ran the general smoke test for the separate private process. Local browser-core checks passed.
- Added `tools/design-content.js`: a local web page stays aligned with the visible surface in all ten layouts, and the active tab, group, bookmark, history, spaces, extensions, downloads and media snapshot remain unchanged when switching profiles. The final unpacked alpha passed this test and the ten-profile selector test.

Open work: full profile-specific component trees, menus, popovers, settings and home pages; source-level Zen/Firefox UI analysis; vendor comparison at fixed versions; ten-state screenshot matrix for each profile; keyboard/accessibility/performance checks; Windows Gecko migration. YouTube verification is blocked by DNS on this machine in the latest run.
# Current preview check — 2026-12-17

The 0.7.0-alpha.1 preview was rebuilt after adding profile-specific toolbar sets and address suggestion styling. All ten profiles passed home/suggestion layout tests at 100–200% display scales in source. The rebuilt unpacked Windows preview passed profile and local content tests at 100%. Full vendor UI parity, Gecko on Windows and YouTube playback are still open work; see `KNOWN_ISSUES.md`.

