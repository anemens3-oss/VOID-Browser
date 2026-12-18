# Useful feature merge plan

Checked 2026-12-17. This plan tracks browser functions independently from their appearance. Do not equate the profile label with feature compatibility.

| Priority | Feature | Source pattern | VOID state / next gate |
|---|---|---|---|
| P0 | Preserve tabs, spaces, groups, history and downloads during profile switch | All | Profile switch now shares core state; tested with two tabs and persistence. Add active-download and media-session regression tests. |
| P1 | Better tab groups and folders | Chrome, Firefox, Vivaldi, Zen | Collapse/expand implemented; add group color, folders, drag operations and saved groups with UI tests. |
| P1 | Side panels with useful content | Opera, GX, Vivaldi | Slim dock implemented; add genuine web panels only after sandbox, permissions and memory design. |
| P1 | Profile-specific compact popovers | Chrome, Firefox, Brave | Shared native small menus exist; make per-profile menu trees and anchor geometry. |
| P1 | Split view enhancements | Zen, Edge | Existing two-pane; add drag target and resize after bounds tests. |
| P2 | Site-specific privacy controls | Brave | Existing Privacy Center; design accurate per-site permission and tracker panel before changing security semantics. |
| P2 | Resource limits | Opera GX | Existing metrics panel; hard limits require process ownership and tests to prevent broken tabs. |
| P2 | Deep UI customization | Vivaldi | Existing Studio tokens; add movable toolbar/side placement only with persisted layout migration. |
| Deferred | Firefox XPI and Gecko desktop parity | Firefox, Zen | Requires a separate Windows engine migration; Electron cannot promise this. |
| Deferred | Arc Peek / cloud-linked Spaces | Arc | Needs navigation lifecycle, sync and account model; not a visual-only feature. |

Do not add rewards, crypto, messenger or cloud account surfaces solely to imitate a competitor. Every added control must perform its labeled action. The existing VOID media and privacy controls remain shared.
