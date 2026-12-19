# VOID Browser 11-in-1 — Full Project Audit (`VOID_PROJECT_AUDIT.md`)

**Date:** 2026-12-19  
**Repository:** `d:\браузер` (`https://github.com/anemens3-oss/VOID-Browser`, branch `main`, HEAD `e5e9c75`)  
**Target Scope:** Windows (primary) + Android (secondary). macOS / Safari / Apple integration explicitly deferred (existing Safari visual mode preserved untouched).

---

## 1. Installed Skills Verification

| Requested Skill | Status | Notes |
|---|---|---|
| `frontend-design` | ✅ Installed & read | `d:\браузер\.agents\skills\frontend-design\SKILL.md` |
| `ui-ux-pro-max` | ✅ Installed & read | `d:\браузер\.agents\skills\ui-ux-pro-max\SKILL.md` |
| `electron-development` | ✅ Installed & read (+ `references/detailed-guide.md`) | Security, IPC sender validation, safeStorage, sandbox |
| `wiki-qa` | ✅ Installed & read | Evidence-backed source citations |
| `playwright` | ✅ Installed & read | Repo uses `playwright-core 1.66.0` + `pngjs` |
| `ui-ux-scan` | ✅ Installed & read | Adapted via `playwright-core` (Playwright MCP not connected) |
| `responsive-screenshots` | ✅ Installed & read | Adapted via `playwright-core` across desktop widths |
| `console-error-scan` | ✅ Installed & read | Adapted via `pageerror` + `console` listeners |
| `security-best-practices` | ❌ Not installed | Covered using installed `security-audit` + `electron-development` |
| `agent-browser` | ❌ Not installed | Covered using `playwright-core` |
| `accessibility-check` | ❌ Not installed | Covered using installed `ui-a11y` + `responsive-accessibility-layout` |
| `visual-regression-and-layout-qa` | ❌ Not installed | Covered using installed `visual-regression-testing` |
| `design-audit` | ❌ Not installed | Covered using installed `frontend-quality-review` + `visual-design-system` |

All installed skills remain untouched. No unverified external skill scripts were executed.

---

## 2. Technology Stack & Versions

| Layer | Technology | Version |
|---|---|---|
| Windows Runtime | Electron | `45.7.0` |
| Chromium Engine | Chromium | `156.0.8078.129` |
| Node.js (bundled / host) | Node.js | `v24.23.0` / `v26.15.0` |
| AdBlock Engine | `@ghostery/adblocker-electron` | `^2.20.3` (253,000+ bundled rules) |
| Reader Mode | `@mozilla/readability` | `^0.6.0` |
| QR Generator | `qrcode` | `^1.5.4` |
| Icons | `lucide-static` | `^1.92.0` (bundled local SVG) |
| Build / Packaging | `electron-builder` | `^26.18.0` (NSIS + Portable x64) |
| Automated QA | `playwright-core` + `pngjs` | `^1.66.0` / `^7.0.0` |
| Android Companion | Kotlin + GeckoView | GeckoView `162.0.20261214154921`, AGP `9.2.1`, Kotlin `2.4.21`, compileSdk `37.2`, targetSdk `34`, minSdk `31` |

**Local Environment Constraints:**
- `java`, `javac`, `gradle`, `adb`, `ANDROID_HOME`, `ANDROID_SDK_ROOT` are **NOT installed** on this machine — Android APK compilation cannot run here without installing JDK 17 + Android SDK.
- Installed reference browsers available for side-by-side benchmarking:
  - Google Chrome: `C:\Program Files\Google\Chrome\Application\chrome.exe`
  - Mozilla Firefox: `C:\Users\aneme\AppData\Local\Programs\Mozilla Firefox\firefox.exe`
  - Microsoft Edge: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`

---

## 3. Architecture Map (Key Files)

| File | Role | Lines |
|---|---|---|
| `src/main.js` | Main process: window lifecycle, `WebContentsView` tabs, IPC hub, permissions, `webRequest` AdBlock, downloads, session/favicon cache, popup & detached window management | ~2023 |
| `src/preload.js` | Secure `contextBridge` exposing `window.void.command`, `onState`, `onFocus` + hotkey interception | 32 |
| `src/profile.js` | Prefs schema, validation (`clean`, `cleanGradient`), `safe()` URL guard, `engines`, `hotkeys`, `profile()` | 286 |
| `src/services.js` | Windows 11 DWM Acrylic backdrop, `app.getAppMetrics()` stats, Open-Meteo weather, Mozilla AMO search | 123 |
| `src/adblock.js` | `VoidAdBlocker`: Ghostery serialized engine (`adblock-engine.bin`), RUAdList/EasyList/EasyPrivacy, cosmetic CSS, allowlist, custom rules | 335 |
| `src/store.js` | Built-in + CRX + local unpacked extension loader, pin/unpin, anchored frameless auto-sized extension popup windows | 484 |
| `src/crx.js` | Pure-Node CRX2/CRX3 downloader, Zip Slip-safe extractor, `_locales` resolver, MV3 `VOID_SW_SHIM` compatibility shim | 216 |
| `src/importer.js` | Multi-browser importer (Chrome, Edge, Brave, Vivaldi, Opera, Opera GX, Yandex, Firefox, Zen) using temp SQLite copies via `node:sqlite` | 279 |
| `src/media.js` & `src/media-page.js` | Cross-tab MediaSession registry + main-world `setActionHandler` bridge + CWS install button injector | 68 / 301 |
| `src/ui.html`, `src/ui.js`, `src/ui.css` | Main chrome renderer, splash video, rail/strip/nav/bookmarks bar/split bar/store bar, modals, drag-and-drop | 44 / 2007 / 1380 |
| `src/center.js` | Address suggestions (`#suggest`), Media Center cards, settings sections array, AMO explorer, smooth wheel scrolling, RMB gestures | 376 |
| `src/extras.js` | Extensions Center UI (categories, search, CWS cards, permissions, pin/unpin), wallpaper gallery, local profile panel | 190 |
| `src/design-profiles/` | 11 browser chrome profiles (`chrome`, `firefox`, `edge`, `safari`, `opera`, `opera-gx`, `brave`, `vivaldi`, `arc`, `zen`, `void`) + `base.css` | — |
| `src/site-logos.js` | Crisp inline SVG logos + cached real favicons (no letter-placeholder fallbacks) | 125 |
| `src/gradient-editor.js` | Interactive mesh/linear/radial gradient wallpaper builder | — |
| `src/i18n.js` | RU/EN localization strings | 92 |
| `src/popup.html`, `popup.js`, `popup.css` | Anchored compact popup window (menu, history, bookmarks, downloads, tabs, store, shield, gxcontrol, media, context) | — |
| `android/.../MainActivity.kt` | Standalone Kotlin + GeckoView Android browser (tabs, groups, bookmarks, history, downloads, incognito, AMO extensions, wallpapers) | 397 |

---

## 4. Working vs Partially Implemented vs Missing Components

### ✅ Working & Solid
- **11 Design Profiles** (Classic & Zen VOID layouts + Chrome, Firefox 1:1 Proton Dark, Edge, Safari, Opera, Opera GX chamfered, Brave, Vivaldi, Arc, Zen).
- **Real Desktop Acrylic Glass UI** on Windows 11 (fixed black-panel `backdrop-filter` conflict in `e5e9c75`).
- **Real AdBlock Engine** (`@ghostery/adblocker-electron`, 253K+ rules + RUAdList + cosmetic CSS + site whitelist + custom rules).
- **Extensions Center & CWS CRX installer** (MV2/MV3, anchored individually-sized extension popups, pin/unpin, context menu, `VOID_SW_SHIM`).
- **Multi-Browser Importer** (Chromium + Gecko profiles, locked SQLite safe copy, bookmarks + history + Chromium settings; honestly excludes OS-encrypted passwords).
- **Horizontal Bookmarks Bar** with folders, drag-reorder, edit modal, context menu, real favicons.
- **Persistent Favicon Cache** (`favicon-cache.json`) + inline SVG brand marks (`site-logos.js`).
- **MediaSession Player** across YouTube / YT Music / Yandex Music / Spotify / VK / SoundCloud with prev/next/toggle/seek/mute/PiP.
- **Split Screen** (two live `WebContentsView`s side by side + swap + exit), **tab detach to new window**, **session restore**, **undo closed tabs**, **private incognito process**.
- **Interactive Gradient Wallpaper Editor**.
- **Android GeckoView App** (tabs, groups, bookmarks, history, MediaStore downloads, private mode, AMO install).

### ⚠️ Technical Debt, Bugs & Security Gaps Found
1. **IPC Sender Validation Gap (`src/main.js:1864-1990`)**:
   - `popup-close`, `popup-resize`, and `popup-action` handlers do NOT verify `e.sender === popupWin?.webContents && e.senderFrame === popupWin?.webContents.mainFrame`.
   - `cws-page-install` (`src/main.js:1848-1863`) should also assert `e.senderFrame === e.sender.mainFrame` and `tabs.some((x) => web(x) === e.sender)`.
2. **Avoidable `executeJavaScript` in `popup-action` (`src/main.js:1899`, `1963`)**:
   - Sends `openEditBookmarkModal(...)` and `detail=...` via `executeJavaScript` instead of a structured `win.webContents.send("ui-action", ...)` IPC event.
3. **Startup Bottlenecks (`src/ui.js:3-7`, `src/main.js:110-129`, `1626-1635`, `1791-1808`)**:
   - **3,000 ms launch video overlay** (`#launch` with `void-launch.mp4`) blocks immediate interaction on every launch! Should skip by default or be instantly skippable + opt-in preference.
   - `persist()` uses **synchronous** `fs.writeFileSync` + `fs.renameSync` on the main process.
   - `command("read")` synchronously reads `Readability.js` from disk on every Reader Mode click (should cache in memory).
   - `adblock.js` loads and deserializes `adblock-engine.bin` before `BrowserWindow` creation (blocks first paint).
   - `media-page.js` runs a permanent `setInterval(enhanceCws, 1200)` alongside a `MutationObserver` on Chrome Web Store pages (unnecessary polling!).
   - `main.js:587` runs `onBeforeRequest` checks synchronously on every resource (can fast-path `data:`/`blob:`/`chrome-extension:` before invoking `adblocker.shouldBlock`).
   - `src/ui.js:726-750` calls `JSON.stringify(p)`, `JSON.stringify(s.extensions)`, etc. on every state emission.
4. **Shared Camera/Mic Permission Key (`src/main.js:542-586`)**: Both map to `"media"` (cannot grant/revoke separately).
5. **Preload Keyboard Limitations (`src/preload.js:8-19`)**: Blocks `Alt+` and `F1–F12` shortcuts needed for Boss Key, Screenshot, AI panel, and custom hotkeys.
6. **DirectWrite Honesty**: Chromium 156 removed GDI font rendering / `--disable-direct-write`. We must NOT expose a fake DirectWrite toggle — instead document font-rendering options honestly and support real Chromium switches (`--disable-lcd-text`, `--force-device-scale-factor`, `--disable-gpu-vsync`, custom validated flags).
7. **Full Mouse Gestures Deferred**: Existing `p.gestures` (`center.js:362-376`) is only RMB left/right back/forward on chrome bars. Per master prompt, do **NOT** expand into a full mouse-gesture engine; implement **Super Drag & Drop** cleanly inside web pages.

### ❌ Missing Features (to Implement Across Stages)
- **Tabs (Section 5)**: tab style (`standard`/`floating`), dedicated `tabRadius`, compact tab mode, tab strip position (`top`/`bottom`), hide tab search button, hide separators, RMB-hold wheel scroll, double-click close, right-click close, switch tab on hover, **automatic idle tab memory saver**, move tab to another window (via local window registry / detach).
- **Bookmarks & Edge Sidebar (Section 6)**: auto-hide bookmarks bar, alignment (`left`/`center`/`right`), icon-only mode, max item width, hide extras, hover auto-expand folders, open in current vs new tab, left-edge hover bookmarks sidebar drawer, pinned sites.
- **Web Page Tools (Section 7)**: auto-copy selection, middle-click paste, floating HTML5 video controls (PiP, fullscreen, speed, safe direct HTTP/HTTPS `<video src>` download only — never DRM/YouTube cipher bypass), built-in website Dark Mode (`siteDarkMode` + intensity + exclusions), Eye-Care warm filter (`eyeCareMode` + strength), per-site User CSS (`userStyles`), per-site User JS (`userScripts`, opt-in & confirmed).
- **Download Manager (Section 8)**: search/filter, auto-rename duplicates (`file (1).ext`), 4 synthesized completion sound notifications, Alt+click image save, optional external download manager handoff (`execFile`, validated path), multi-connection segmented downloader for direct range-capable HTTP(S) files.
- **Super Drag & Drop (Section 9)**: links right → background tab, text left → search, images → open/save/copy, configurable directions/actions & toggle.
- **Hotkeys Editor (Section 10)**: Boss Key (`globalShortcut` hide/restore + mute!), Screenshot hotkey, Space switch hotkeys, Open VOID AI hotkey, `Alt+`/`Ctrl+Shift+`/`F1–F12` support, conflict validation, reset defaults.
- **Advanced Settings (Section 11)**: validated Chromium Flags & launch args (applied on restart), category-level reset, automatic rolling backups, honest DirectWrite status readout.
- **VOID AI Assistant (Section 12)**: multi-provider (`openai`, `openrouter`, `deepseek`, `groq`, `ollama`, `anthropic`, `gemini`), `safeStorage`-encrypted API & YouTube Data API keys in main process, dedicated AI slide panel, history, Stop (`AbortController`), permission toggles, action audit log, confirmation for sensitive actions, real browser tools (`open_tab`, `navigate`, `switch_tab`, `close_tab`, `list_tabs`, `search_web`, `search_youtube`, `open_youtube_video`, `get_page_text`, `summarize_page`, `translate_page`, `explain_page`).
- **VOID Control Center (Section 17)**: unify into the **12 canonical sections** (`Appearance`, `Tabs`, `Bookmarks`, `Workspace`, `Downloads`, `Web Tools`, `Extensions`, `VOID AI`, `Performance`, `Privacy & Security`, `Advanced`, `Sync`) + live search + **5 presets** (`Minimal`, `Productivity`, `Privacy`, `Developer`, `Custom`) + conflict detection + config export/import.
- **Android Companion (Section 16)**: add PiP support (`enterPictureInPictureMode`), tablet two-pane / adaptive layout, one-handed polish, battery/memory trimming (`onTrimMemory`), bookmarks title/management, AI chat/search shortcut settings (all cleanly implemented in Kotlin; APK build blocked here due to missing JDK/SDK).

---

## 5. Phased Implementation Plan

1. **Stage 1 (Done):** Project audit → `VOID_PROJECT_AUDIT.md`.
2. **Stage 2:** Baseline benchmarks (VOID vs Chrome vs Firefox on this PC) → real security & performance optimizations (`main.js` IPC sender checks, async `persist()`, cached `Readability.js`, skip/fast splash video, `onBeforeRequest` fast path, `media-page.js` polling cleanup) → post-fix benchmarks → `VOID_PERFORMANCE.md`.
3. **Stage 3–6:** Modular feature layer (`src/features-page.js` preload injection for web tools + Super Drag & Drop + floating HTML5 video bar; `src/downloader.js` for auto-rename + multi-connection + external DM; `src/ai.js` for encrypted multi-provider AI + YouTube search + safe browser tools) + `src/profile.js` / `src/main.js` / `src/ui.js` / `src/center.js` / `src/design-profiles/base.css` (12-section Control Center, 5 presets, all Tabs/Bookmarks/Web Tools/Downloads/Hotkeys/Boss Key/Advanced features).
4. **Stage 7:** Android `MainActivity.kt` enhancements (PiP, tablet layout, memory trimming, bookmarks/settings polish) — clearly noting APK build requires JDK 17 + Android SDK.
5. **Stage 8:** Comprehensive Playwright verification (functional tests, Classic & Zen checks, console error scan, responsive screenshots, AI tool-mock + real UI tests), `npm.cmd run dist` Windows Installer & Portable EXEs, packaged smoke test, and documentation (`VOID_PERFORMANCE.md`, `VOID_TEST_REPORT.md`, `VOID_CHANGELOG.md`).
