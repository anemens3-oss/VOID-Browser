# Browser design analysis

Checked 2026-12-17. [Source matrix](BROWSER_DESIGN_MATRIX.md) and [per-browser visual references](design-references/) contain the official pages and artwork links. This is a desktop chrome analysis. Mobile browser designs have not yet been audited, so no mobile parity is claimed.

| System | Tab topology | Navigation and address | Secondary controls | New tab / motion | VOID implementation gap |
|---|---|---|---|---|---|
| Zen | Persistent vertical sidebar, optional compact reveal | Minimal top bar, workspace navigation | Split view, media control, folders | Quiet rounded surface; compact hover reveal | Four-way split, folders, hover reveal |
| Chrome | Horizontal rounded tabs and colored groups | Full-width omnibox under tabs | Profile, extensions, three-dot menu | Center search/shortcuts | Chrome menu hierarchy and extension popovers |
| Firefox | Raised tabs; optional vertical mode | Address bar under tabs, toolbar customization | Library/sidebar and extensions | Search and shortcuts | Sidebar customization and Firefox-specific panels |
| Opera | Horizontal tabs and islands | Combined address/search, slim left sidebar | Workspaces, messenger/web tools | Speed Dial | Automatic islands and true web panels |
| Opera GX | Angular tabs, strong accent | Combined address/search, gaming sidebar | Workspaces, GX Control, media | Gaming content and motion | GX Control and optional modules |
| Vivaldi | Compact/two-level/accordion tab stacks | Dense adaptable address and commands | Panels and Quick Commands | Configurable dashboard | Two-level stacks and web panels |
| Arc | Space-first sidebar with icon favorites | Compact command/address control | Pinned tabs, folders, Peek | Minimal page | Favorites vs pinned hierarchy and Peek |
| Brave | Chromium-derived top tabs, optional side tabs | Omnibox with Shields near address | Privacy and extension controls | Private dashboard | Site-specific Shields panel |
| Edge | Horizontal or vertical tabs, groups | Wide rounded address | Workspaces, Collections, split | Content/shortcuts | Collections and dual tab orientation |
| VOID Original | Existing side or top tabs | Existing combined address/search | VOID Store, Media Center, Studio | VOID wordmark/clock/wallpaper | Preserve existing behavior |

## Geometry and typography decisions in current preview

All profiles keep the VOID name and logo. The preview uses system Segoe UI to avoid redistributing proprietary typefaces. Profile CSS sets tab radius, spacing, palette and home composition; the shared icon set is the existing locally bundled Lucide set. Zen, Arc and Edge use side tabs; Opera, Opera GX and Vivaldi use a 44 px accessory dock with top tabs; Chrome, Firefox and Brave use top tabs; VOID supports its existing side/top modes. The profile does not change `WebContentsView`, network state or account data.

These are functional layout differences, but the settings, download, extension and native popup systems still share substantial VOID markup. Screenshot measurements against fixed vendor versions are open work. Product artwork has not been copied into the app.

Arc's [official FAQ](https://resources.arc.net/hc/en-us/articles/44413577819159-Arc-Sunset-Frequently-Asked-Questions) says its desktop browser will stop working on 2026-12-22; Arc is treated as an historical reference.
