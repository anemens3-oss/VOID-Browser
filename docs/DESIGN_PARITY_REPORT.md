# Design parity record — 2026-12-17

The four user screenshots are the immediate defect references. Source captures are in `release/Build-Logs/design-profiles/{100,125,150,175,200}/` and `release/Build-Logs/media/`. The source tests passed at these scales, but the vendor profiles have **not** reached product-level parity.

| Surface | Latest checked result | Remaining difference |
|---|---|---|
| Launch and welcome | Three-second launch layer is removed without a fade across the welcome. The extra lower VOID word is gone. Russian heading uses the existing serif title style. | Exact Zen website font has not been licensed or bundled. |
| Address input | Inner input border and outline removed; focus belongs to the enclosing form. Computed geometry checked across all profiles at five scales. | The suggestion popup still reserves page height; a true native overlay and profile-specific behavior remain. |
| Media card | Local audio, pause, two-source selector, progress and three controls verified. Screenshot reviewed. | Original Zen media component code is not embedded; no live YouTube/Spotify verification due the earlier DNS failure. |
| Background media updates | Three-minute source soak retained home/tab DOM nodes and an unsubmitted address draft. | Longer sessions, multiple windows and all panel states have not been tested. |
| Ten design profiles | Home and search captures exist at five scales. | Layouts, settings, menus and assets remain original VOID interpretations. No pixel-level vendor comparison or source component port completed. |

Windows still uses Electron/Chromium. Design selection does not change rendering engine or extension compatibility.
