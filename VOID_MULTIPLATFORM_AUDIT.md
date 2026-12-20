# VOID Browser — Multi-Platform Audit & Architecture (`VOID_MULTIPLATFORM_AUDIT.md`)

**Date:** 2026-12-20  
**Target Version:** `0.8.0-alpha.1` (`versionCode: 8`)

## 1. Requested Skills Audit (Honest Inventory)
| Skill | Status |
|---|---|
| `frontend-design` | **Installed & read** (`d:\браузер\.agents\skills\frontend-design\SKILL.md`) |
| `ui-ux-pro-max` | **Installed & read** (`d:\браузер\.agents\skills\ui-ux-pro-max\SKILL.md`) |
| `ui-ux-scan` | **Installed & read** (`d:\браузер\.agents\skills\ui-ux-scan\SKILL.md`) |
| `responsive-screenshots` | **Installed & read** (`d:\браузер\.agents\skills\responsive-screenshots\SKILL.md`) |
| `console-error-scan` | **Installed** (`d:\браузер\.agents\skills\console-error-scan\SKILL.md`) |
| `accessibility-check` | **Missing** (not installed; equivalent manual contrast/focus/touch-target checks applied) |
| `design-audit` | **Missing** (manual design audit executed against VOID monochrome direction and 7 uploaded mobile references) |
| `agent-browser` | **Missing** (emulator UI verification via `adb` + `uiautomator` + `screencap`) |
| `dogfood` | **Missing** (manual emulator walkthrough across profiles) |
| `electron` | **Missing** (Node syntax + existing verification tooling used) |
| `playwright-interactive` | **Missing** |
| `visual-regression-and-layout-qa` | **Missing** (manual inspection of all captured screenshots) |

## 2. Special Files Check
- `tools/compare-popup.js` — **Found & preserved untouched** (`node --check` passed).
- `reference-inventory.js` — **Not present** anywhere in `d:\браузер` (verified via recursive search).

## 3. Existing Platforms & Engine Comparison
| Platform | Engine | Why | Extensions | Notes |
|---|---|---|---|---|
| **Windows Desktop** | Electron `45.7.0` / Chromium `156` | Existing full desktop app with 11 profiles, adblock, AI Core | `electron-chrome-extensions` | Preserved all user data & modes |
| **Android Mobile (11 Profiles)** | **Mozilla GeckoView `162`** | Real independent browser engine with native XPI extension support (`WebExtensionController`), Tracking Protection (`ContentBlocking.Delegate`), private mode, modern web standards | Real AMO API v5 search + XPI install (for Android-compatible add-ons) | Larger APK (~530 MB fat / ~180–250 MB split AAB) than WebView, chosen for real extensions & privacy |
| **Android TV (`tv` flavor)** | **Mozilla GeckoView `162`** | Separate `tv` Gradle product flavor with `LEANBACK_LAUNCHER`, `tv_banner.png`, 10-foot D-pad focus rings, single-active-session memory hibernation | Disabled in TV shell to minimize RAM | Actual RSS measured via `dumpsys meminfo` |
| **iOS (iPhone)** | **`WKWebView` (WebKit)** | Required by Apple App Store browser guidelines outside EU alternative-engine entitlements | Not supported natively on WKWebView | Native Swift + SwiftUI project prepared in `ios/`; requires **macOS + Xcode** for compilation, signing, TestFlight, and App Store submission |

## 4. Android Mobile 2.0 — 3-Layer Modular Architecture
1. **VOID Browser Core:** `VoidModels.kt`, `VoidStore.kt`, `VoidRuntime.kt`, `VoidKeyStore.kt`, `VoidAiEngine.kt`, `VoidDownloads.kt`, `VoidAddons.kt`, `VoidHotkeys.kt`, `VoidQr.kt`, `VoidExtras.kt`, `VoidTutorial.kt`
2. **VOID Design Profiles:** `VoidMobileProfiles.kt` (all 11 structural specs), `VoidProfileIcons.kt` (crisp Canvas vector icons, brand badges, Opera GX chamfer polygons, atmospheric backdrops), `VoidProfilePreview.kt` (miniature phone mockup previews)
3. **VOID Mobile UI:** `VoidMobileChrome.kt` (11 distinct home screens & top/bottom bars — lazily inflates ONLY active profile), `VoidProfileMenus.kt` (Chrome dropdown, Edge 2×4 icon grid, Firefox nav strip, Opera GX Fast Action sheet, etc.), `VoidProfileScreens.kt` (11-profile gallery picker, Safari iOS inset Settings + Tab Bar wireframe selector, Search Engines, Site Permissions & Privacy Report, About), `VoidAiRedesign.kt` (monochrome editorial VOID AI sheet), `MainActivity.kt`

## 5. Reference Mapping (7 Uploaded Screenshots)
- **Brave (`media_1797777761968`):** Scenic wallpaper, frosted **Privacy Hub** (3 real counters fed by `ContentBlocking.Delegate`), 4-col tiles + `Show More`, bottom white pill + Shield & Triangle icons + 5-icon nav.
- **Chrome (`media_1797777773366` left):** Top compact pill, bottom 5-icon nav, bottom-right white dropdown menu with blue tinted icons & Reading List count badge.
- **Opera (`media_1797777773366` right):** Soft pastel lavender/blue hero, thin centered `Opera` wordmark, search pill, 4 circular Speed Dial icons, horizontal card carousel, category tabs, bottom 5-icon nav.
- **Firefox (`media_1797777927973`, `media_1797777938616`):** Curved lavender-violet wave wallpaper, top-right private mask toggle, horizontal circular shortcuts with pin dots + `+ Add shortcut`, centered shield pill (`You're protected` / `N trackers blocked`), bottom floating pill + `[N]` + `⋮`.
- **Safari (`media_1797777988595`, `media_1797778001295`):** Bottom floating capsule (`AA | 🔒 domain | ↻`) above 5-icon toolbar, `Favorites` 4-col rounded squares + `Show More`, `Privacy Report`, `Frequently Visited`, authentic iOS grouped inset **Settings** with green rounded switches & **Tab Bar vs Single Tab** phone wireframe toggle.
- **Opera GX (`media_1797778040745`):** Pitch-black + crimson diagonal geometric shards, glowing crimson GX mark, rectangular chamfered search bar with crimson underline, **clipped-corner chamfered `Top Sites` tiles**, `Release Calendar` platform filter pills, centered floating neon-pink FAB (`≡`).
- **Edge, Vivaldi, Arc, Zen, VOID Original:** Authentic structural layouts (Edge center elevated AI button + 2×4 grid menu; Vivaldi scrollable top tab strip + Speed Dial folder tabs + bottom panel bar; Arc Spaces stack + `Browse for Me` pill + 3-slot dock; Zen maximized focus viewport + floating compact bottom pill; VOID monochrome editorial minimalist dock).
