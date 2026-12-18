# VOID Browser: design profile research

Checked 2026-12-17 (Asia/Yekaterinburg). These are reference observations, not claims of pixel-perfect parity. All linked screenshots and imagery remain with their original owners; no third-party artwork or browser logos are bundled. Local VOID captures are in `release/Build-Logs/design-profiles/`.

| Profile | Primary visual source | Distinct chrome and behavior to reproduce | Current VOID coverage |
|---|---|---|---|
| Zen | [User manual: Compact Mode](https://docs.zen-browser.app/user-manual/compact-mode), [Split View](https://docs.zen-browser.app/user-manual/split-view) | Persistent or compact sidebar, workspaces, rounded content, split view, media control | Sidebar, space selector, compact width, existing two-pane split and media control. Hover reveal and four-way split absent. |
| Chrome | [Chrome product](https://www.google.com/chrome/), [Chromium source](https://www.chromium.org/developers/) | Horizontal rounded tabs, single omnibox, tab groups, profile/extension actions, centered new tab | Rounded tab strip, broad omnibox, existing groups and extensions. Native Chrome menu depth and iconography absent. |
| Firefox | [Firefox sidebar and vertical tabs](https://support.mozilla.org/en-US/kb/use-sidebar-access-tools-and-vertical-tabs), [Tab groups](https://support.mozilla.org/en-US/kb/tab-groups) | Raised tab shape, toolbar customization, side tools, library menu, search-oriented home | Raised horizontal tabs and palette. Toolbar customization and library panel parity absent. |
| Opera | [Opera browser window](https://help.opera.com/en/latest/browser-window/), [Features](https://help.opera.com/en/latest/features/) | Sidebar shortcuts, Workspaces, Tab Islands, Speed Dial | Slim left tool dock, space selector, collapsible grouped tabs and speed dial-like links. Automatic Tab Islands absent. |
| Opera GX | [GX Workspaces](https://www.opera.com/gx/features/workspaces), [GX Control](https://www.opera.com/gx/features/gx-control) | Angular gaming chrome, high-contrast accent, sidebar, performance controls | Angular tabs, accent, left tool dock, existing performance page. True GX Control absent. |
| Vivaldi | [Tab Stacks](https://help.vivaldi.com/desktop/tabs/tab-stacks/), [Appearance](https://help.vivaldi.com/desktop/appearance-customization/browser-appearance-customization-on-desktop/) | Dense command surface, tab stacks, side panels, extensive layout options | Dense tabs, collapsible groups and left tool dock. Two-level tab stacks and command depth absent. |
| Arc | [Arc feature map](https://resources.arc.net/hc/en-us/articles/44413577819159-Arc-Sunset-Frequently-Asked-Questions), [Windows release notes](https://resources.arc.net/hc/en-us/articles/22513842649623-Arc-for-Windows-2023-2026-Release-Notes) | Colorful space-oriented sidebar, favorites, pinned tabs, compact command bar | Side rail, spaces, pinned tabs, pastel surface. Favorites hierarchy, Peek and command bar parity absent. |
| Brave | [Brave features](https://brave.com/features/), [Vertical tabs](https://brave.com/blog/vertical-tabs/) | Chromium geometry, privacy action next to address, dark purple/orange identity | Privacy button and dark palette. Shields per-site panel and reward/wallet surfaces absent. |
| Edge | [Microsoft Edge productivity](https://www.microsoft.com/edge/features/productivity), [Multitasking](https://www.microsoft.com/en-us/edge/learning-center/how-to-multitask-like-a-pro) | Vertical tabs, workspaces, split view, rounded omnibox | Side tabs, spaces, existing split view, rounded address. Collections and collaborative workspaces absent. |
| VOID Original | Existing VOID 0.6.2 UI and user-supplied screenshots | Frosted rail or horizontal classic, restrained graphite, VOID identity | Existing UI preserved under the VOID profile. |

The reference pages contain official screenshots or product diagrams where available. Dates and layouts can change; links are intentionally retained so future audits can refresh the visual target. User-supplied images in the task are additional references for VOID, Zen, and Chrome.

## Architecture finding

Desktop VOID 0.6.2 is Electron with Chromium `WebContentsView`; Android VOID uses GeckoView. A design profile changes browser chrome and does not change the rendering engine. Firefox/Zen extension compatibility, native menus, and browser engine behavior cannot be represented as completed merely by selecting a visual profile. See `release/Documentation/ARCHITECTURE_DECISION.md`.

## Visual direction used for implementation

The shell keeps VOID wordmark and icon. Zen uses warm charcoal and a visible sidebar; Chrome uses spacious rounded top tabs; Firefox uses a raised active tab; Opera uses island-like grouping and shortcut controls; GX adds angular dark red accents; Vivaldi uses dense tool access; Arc uses a colorful sidebar; Brave emphasizes a privacy control; Edge uses cool blue side tabs; VOID remains graphite glass. Focus rings remain visible, targets are at least 28 px in the compact chrome, and reduced-motion preference disables profile transitions.
