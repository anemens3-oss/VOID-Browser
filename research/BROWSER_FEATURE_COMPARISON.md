# Feature comparison and VOID coverage

Checked 2026-12-17 against [official feature references](BROWSER_DESIGN_MATRIX.md). “Partial” means VOID has a related mechanism, not behavioral parity.

| Capability | Relevant browser reference | VOID 0.7.0-alpha.1 |
|---|---|---|
| Workspaces / Spaces | Zen, Opera, GX, Arc, Edge, Vivaldi | Existing spaces, shared across design profiles; no cross-device collaboration. |
| Vertical tabs | Zen, Arc, Edge; optional in Firefox/Brave/Opera | Side layout in Zen, Arc, Edge and VOID; no per-profile orientation switch for the others. |
| Horizontal tabs | Chrome, Firefox, Opera, GX, Vivaldi, Brave | Present. |
| Groups / Tab Islands / Stacks | Chrome, Firefox, Opera, GX, Vivaldi, Brave, Edge | Named collapsible groups with active tab retained; no automatic islands or nested stacks. |
| Split view | Zen, Opera GX, Edge | Existing two-pane view; no four-way split or drag-to-split. |
| Sidebar / tool dock | Zen, Opera, GX, Vivaldi, Arc, Edge | Side tabs or 44 px tool dock; no embedded messenger/web panels. |
| Extension marketplace/API | Chrome, Firefox, Brave, Zen | Existing VOID Store and Electron extension subset; Firefox XPI API parity absent on Windows. |
| Privacy controls | Brave, Firefox | Existing tracking controls and Privacy Center; no Brave Shields feature parity. |
| Media controls | Zen, Opera GX | Existing multi-source Media Center and mini player. |
| Resource control | Opera GX | Existing process/CPU/RAM view; no per-site hard limiter. |
| Home customization | Opera, Vivaldi, Edge, Brave | Existing wallpaper, quick links, widgets, density/color controls; layout varies by profile. |

Engine constraint: Windows is Electron/Chromium, Android is GeckoView. No visual profile can make Windows Firefox/Zen extension compatibility or Gecko site behavior appear by itself.
