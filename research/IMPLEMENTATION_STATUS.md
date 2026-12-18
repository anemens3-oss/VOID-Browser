# Design profile implementation status

2026-12-17. The requested full browser reconstruction is **in progress**. The first implementation adds persistent profile selection, separate profile CSS, layout metadata, a side/top chrome switch and reference captures. It does not claim complete reconstruction of ten proprietary browser interfaces.

| Stage | Status | Evidence / next work |
|---|---|---|
| P0 inventory and visual research | Partial | `BROWSER_DESIGN_MATRIX.md`; official references for all ten, but no systematic element-by-element screenshot measurements. |
| P1 source and licenses | Partial | `SOURCES_AND_LICENSES.md`; no third-party UI source or artwork copied. |
| P2 design profile architecture | Partial | `src/design-profiles/profiles.js`, per-profile CSS, preference persistence and profile-specific toolbar sets. Profile components/menus still share much VOID code. |
| P3 Zen | Partial | Sidebar and warm chrome. Hover reveal and four-way split missing. |
| P4 Chrome | Partial | Top rounded tabs and omnibox. Full Chrome panel/menu behavior missing. |
| P5 Firefox | Partial | Top tabs and palette. Native Firefox customization missing. |
| P6 Opera / GX | Partial | Top strips, slim left tool docks and collapsible tab groups. Automatic Tab Islands and GX Control missing. |
| P7 Vivaldi / Arc | Partial | Dense/side layouts, Vivaldi tool dock and Arc pinned icon tabs. Nested tab stacks and Peek missing. |
| P8 Brave / Edge | Partial | Privacy button and side tabs. Shields and Collections parity missing. |
| P9 shared feature integration | Partial | Existing VOID features retained; profile-specific context menus and settings pages not complete. |
| P10 QA/release | Partial | `tools/design-profiles.js` passed all 10 profiles with two grouped tabs at 100%, 125%, 150%, 175% and 200% scaling; checked overflow/address width, profile toolbar actions and address suggestions, captured home/suggestion states at every scale and Studio at 100%, verified Studio selection and saved preference. Alpha installers exist in `release/Preview-Windows`; no final release. Native menu visuals, keyboard, accessibility and performance matrix remain. |

## Verification notes

- Preview captures: `release/Build-Logs/design-profiles/{100,125,150,175,200}/`. Each folder includes home and address suggestion captures. The 100% folder includes Studio captures.
- The older `tools/test.js` assumed private tabs stayed in the main window. The scenario now starts a separate private process. The full smoke suite passed redirect, cookie isolation, JavaScript, bookmark, reader, QR, history, split, download, restart and session checks. Its live YouTube navigation reported `ERR_NAME_NOT_RESOLVED` on this run; the other five external site checks completed.
- The targeted `tools/youtube.js` check also stopped at `ERR_NAME_NOT_RESOLVED` before page content loaded. A direct `nslookup` against the configured local resolver `1.1.1.1` timed out during this session. This points to a DNS/network condition, but does not establish that playback works in this alpha build. No YouTube success claim is made.
- `tools/design-content.js` passed all ten layouts on a local content page in both source and the rebuilt unpacked alpha. The page view matched the visible surface bounds, and the tested browser state did not change across profile switches. Profile-specific context menu entries were checked by intercepting the native menu template. The UI-only profile suite was run at 100–200% scaling; the rebuilt unpacked alpha passed at 100%. This does not cover every panel or every vendor-specific behavior.
- The design profiles have not been compared pixel by pixel against fixed vendor versions. They are original VOID interpretations of the documented layouts. They are not official skins or compatibility modes.
