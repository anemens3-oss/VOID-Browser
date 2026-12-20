# VOID Browser — Test & Verification Report (`VOID_TEST_REPORT.md`)

**Date:** 2026-12-20 (alpha.3 — Branding, Startup Animations, Centered Bar & 11-Category Hotkeys)  
**Tested Builds:**
- Source (`electron .`) — Electron `45.7.0` / Chromium `156.0.8078.129`
- Packaged `.tools\dist\win-unpacked\VOID Browser.exe` (`20.12.2026`)
- Installer `.tools\dist\VOID-Browser-Setup.exe` (`154.2 MB`, `20.12.2026 11:14:49`)
- Portable `.tools\dist\VOID-Browser-Portable.exe` (`409.9 MB`, `20.12.2026 11:15:19`)

---

## -2. Tabs Alignment, Alt+Click Save As & Custom/Alt Hotkeys Verification (2026-12-20)

### Suite G: `tools/verify-tabs-alt-hotkeys.js` (10/10 PASS, 0 page errors)
- **Per-browser tab shapes & folder positioning (`src/design-profiles/chrome-layout.css`)**:
  - Verified across 7 desktop modes (`chrome`, `firefox`, `edge`, `brave`, `opera`, `opera-gx`, `vivaldi`): `+` sits immediately after the last tab (`plusGap: 10–13 px`), `.classicSpace` folder follows right after `+` (`spaceGapFromPlus: 2–12 px`, `608–727 px` from right edge), vertical center aligned within `0–1 px` (`labelMidY ≈ plusMidY ≈ spaceMidY`).
  - Chrome active tab concave bottom radial ears render unclipped without triggering scroll chevrons (`padding-inline: 11px`); Safari full-width tab rule preserved (`body:not(.profile-safari)`).
  - Visually inspected all 7 screenshots (`visual-comparisons/tabs-{chrome,firefox,edge,brave,opera,opera-gx,vivaldi}.png`) and `visual-comparisons/hotkeys-upgraded.png`.
- **Alt + Left Click → Native Windows Save As (`src/media-page.js`, `src/main.js`)**:
  - Direct `<img>` wrapped in `<a href="/navigated">` did NOT navigate; fetched original PNG bytes, proposed `sample.png` with deduplicated image filters, saved byte-exact file (`saved1Ok: true`).
  - Image hidden behind overlay `<div>` (YouTube thumbnail scenario) resolved via `elementsFromPoint()`; saved byte-exact file (`saved2Ok: true`).
  - Protected `blob:` image displayed clear Russian warning dialog instead of failing silently.
- **Alternative & Custom Hotkey Actions (`src/profile.js`, `src/preload.js`, `src/main.js`, `src/ui.js`)**:
  - Added `tab1`–`tab9`, `hardReload`, `openDownloadsFolder`, `cancelActiveDownload`, `saveActiveImage`, `aiVoice`, `modeClassic`, `modeZen`, alternative bindings (`altKeys`), and safe allowlisted `customHotkeys` (`openUrl`, `newTab`, `switchTabIndex`, `voidCommand` — no shell/arbitrary code execution).
  - Fixed global `document.onsubmit` bug that hijacked `<dialog>` form submits (`Open Local Demo` closed the Settings panel) by guarding `e.target.closest?.("dialog")` and calling `ev.stopPropagation()`.
  - Conflict detection spans primary, alternative & custom shortcuts (`modalConflictWarn` verified on `Ctrl+T`); Windows-reserved warnings shown (`Win+L`, `Win+D`, `Alt+Tab`, `Alt+F4`, `Ctrl+Alt+Del`).
  - Custom shortcut `Ctrl+Alt+KeyS` executed live (`panelAfterCustom: "studio"`); `altKeys.tab2` and 2 custom actions persisted across restart.

### Regressions Re-verified After Edits
- `tools/verify-branding-hotkeys-ui.js`: **ALL PASSED** (0 console/page errors; updated expected `.hkCatTitle` count `11 → 12` for new `Пользовательские действия` header).
- `tools/verify-user-5bugs.js`: **PASS** (`zen1.bf: "none"`, `safariCheck`, `ffCheck`, `storeBarCheck`, `gxCheck`, `errs: []`).

---

## -1. Branding, Layout & 11-Category Hotkeys Verification (2026-12-20)

### Suite E: `tools/verify-branding-hotkeys-ui.js` (PASS on Source & Packaged `VOID Browser.exe`)
- Centered search bar & single-line alignment: `navH=44px` matching dynamic `titleBarOverlay.height=44`, toolbar button vertical drift **`0.5 px`**, search center `495 / 490 px`, zero puzzle clutter on `#nav`.
- Start Page hero: `.voidHeroMark` removed — displays only **`VOID`** wordmark.
- Extensions moved into three-dots (`...`) popup window submenu (`sub: "store"` → `kind: "store"`).
- 4 VOID logos (`void-logo-1..4.{png,ico}`) loaded & visually verified on both pure dark & pure white backgrounds; Logo 3 auto-linked to Animation 3 & updated sidebar logo + external `userData/branding/void-logo-3.ico`.
- 4 extracted startup MP4 animations (`void-startup-1..4.mp4`, `1280×720`, `~3.80 s`, AAC audio, `303–422 KB` each) decoded cleanly in Electron `<video>`, previewed inline, played on restart, and skipped immediately via `Escape` / click.
- 11-category Hotkeys editor: all 11 categories rendered, custom rebind (`history → Ctrl+Alt+KeyY`), conflict detection (`2` amber rows), clear (`×`), single-row reset (`↺`), **real execution** of custom shortcut opening History panel, and full persistence across restart.
- Classic & Zen modes verified cleanly (including updated Zen `Search...` sidebar screenshot); `0` console/page errors.

### Suite F: Merged Upstream & Regression Tests
- `tools/test-ai-core.js`: **14 / 14 PASS** (includes upstream AI Hub OpenRouter pinning + `LOCAL ONLY` test).
- `tools/verify-user-5bugs.js`: **PASS** (`zen1.bf: "none"`, `zen25.bf: "none"`, `stripBefore: 46 → stripAfter: 46`, `errs: []`).

### Visual Screenshots Inspected
- `visual-comparisons/branding-hotkeys/void-zen-centered-nav.png`
- `visual-comparisons/branding-hotkeys/studio-branding.png`
- `visual-comparisons/branding-hotkeys/hotkeys-11-categories.png`
- `visual-comparisons/branding-hotkeys/void-startup-splash-3.png`
- `visual-comparisons/branding-hotkeys/void-classic-mode.png`
- `visual-comparisons/branding-hotkeys/void-zen-profile.png`

---

## 0. Universal AI Core Verification (2026-12-20)

### Suite C: `tools/test-ai-core.js` (13/13 PASS — real local `node:http` mock servers)
- Catalog check: 20 cloud + 8 local = 28 providers, 4 API formats, 11 tasks.
- Secret redaction (`Bearer`, `sk-`, `AIza`, `hf_`, `ghp_`, `gsk_`, `xai-`, query keys, custom secrets).
- All 4 adapters (`openai`, `anthropic`, `gemini`, `cohere`): model discovery, non-fabricated metadata (`null` when omitted), SSE streaming, tool call roundtrip, OpenRouter extra headers, sensitive header separation.
- Gemini `x-goog-api-key` & YouTube `X-Goog-Api-Key` header verification (no `key=` in URL).
- Ollama `/api/tags`, llama.cpp `/v1/models` + `/props` (`n_ctx`), `LocalAIManager.probeServer`.
- Connection Tester real generation probe + exact `STATUS` taxonomy (`Authentication Failed`, `Model Unavailable`, `Invalid Endpoint`, `Rate Limited`, `Unsupported API Format`, `Server Offline`).
- `Local Only` hard block on cloud providers, `testConnection`, fallbacks & YouTube search.
- Fallback failover (`offline → online`), cross-provider consent decline, no duplicate retry after side effects.
- Legacy `ai-secrets.bin` / `prefs` migration, restart persistence & `AbortController` streaming cancel.

### Suite D: `tools/verify-ai-universal.js` (11/11 PASS on Source & Packaged `VOID Browser.exe`)
- 5 tabs rendered (`providers`, `models`, `router`, `local`, `security`), zero horizontal overflow.
- Add Provider modal: 28 templates, catalog search (`ollama → 1`), custom local provider save.
- Real Electron `safeStorage` (DPAPI) encryption: `encrypted: true`, masked keys, 0 plaintext leaks in `aiStatus`, `ai-providers.json`, `state.json`, or `ai-secrets.bin`.
- Refresh Models + real generation Connection Test → `Connected · 13 ms`.
- Models tab displays `32k` / `—` / `✓` honestly; Router tab displays 11 task routes + synced hero title.
- `Local Only Mode` toggle + `Offline / Local AI` badge + SSE streaming reply in `#aiDrawer`.
- Key deletion & full restart persistence (providers, `localOnly`, history, usage).
- 0 console errors, 0 page errors. Visually inspected all 6 screenshots (`ai-providers.png`, `ai-add-provider-modal.png`, `ai-providers-connected.png`, `ai-models.png`, `ai-router.png`, `ai-local.png`, `ai-drawer-streaming.png`, `ai-security.png`).

### Honest Live-Server Notes
- All 6 default local AI ports on this PC (`Ollama:11434`, `LM Studio:1234`, `llama.cpp:8080`, `vLLM:8000`, `Jan:1337`, `KoboldCpp:5001`) were **offline** during testing. Live external paid LLM APIs and live local inference servers were **not** queried with real user keys/models; adapter, SSE, error, and Local AI flows were verified against real local `node:http` mock servers.
- Live internet YouTube Web Search (`ytInitialData`) was verified end-to-end via `verify-11in1.js` (**6 real videos returned**).

---

## 1. Automated Verification Matrix

### Suite A: `tools/verify-11in1.js` (Source & Packaged EXE)

| Check | Result (Source) | Result (Packaged EXE) | Evidence |
|---|---:|---:|---|
| Instant startup (no 3s `#launch` splash) | ✅ PASS (`3,034 ms`) | ✅ PASS (`splashGone: true`) | First-ever unsigned EXE cold scan took `18,665 ms` (Windows Defender scan) |
| Duplicate download auto-rename (`uniqueSavePath`) | ✅ PASS | ✅ PASS | `report.txt` → `report (1).txt` → `report (2).txt` |
| 12-Section Control Center | ✅ PASS (`12/12`) | ✅ PASS (`12/12`) | `studio`, `tabPrefs`, `bookmarks`, `spaces`, `downloads`, `webtools`, `store`, `ai`, `perf`, `privacy`, `advanced`, `sync` |
| 5 Configuration Presets | ✅ PASS (`5/5`) | ✅ PASS (`5/5`) | `minimal`, `productivity`, `privacy`, `developer`, `custom` |
| Live Conflict Detector | ✅ PASS | ✅ PASS | Triggered on `tabRightClickClose + gestures` |
| VOID AI `safeStorage` encryption | ✅ PASS | ✅ PASS | `aiEncrypted: true`, `aiHasKeyAfterSet: true`, **`secretLeaked: false`** |
| VOID AI real YouTube search + auto-open tab | ✅ PASS | ✅ PASS | Returned **6 real videos** & opened top result in a new tab |
| VOID AI GitHub / Electron docs intent | ✅ PASS | ✅ PASS | Opened `https://www.electronjs.org/docs/latest` |
| Web Tools real preload injection (`sandbox: true`) | ✅ PASS | ✅ PASS | `webToolsInjected: { dark: true, eye: true }` on `https://example.com/` |
| Responsive overflow (`1920×1080`, `1280×720`, `900×640`) | ✅ PASS | ✅ PASS | `hScroll: false`, `navOverflow: false` at all 3 widths |
| Console & Page Errors | ✅ PASS | ✅ PASS | `pageErrors: []`, `consoleErrors: []` |

### Suite B: `tools/verify-user-5bugs.js` (Regression Check on Packaged EXE)

| Check | Result | Details |
|---|---|---|
| Zen Acrylic `alpha: 1, blur: 1` (no black panel) | ✅ PASS | `acrylic: true`, `backdropFilter: "none"`, alpha `0.01` |
| Zen Acrylic `alpha: 25, blur: 12` | ✅ PASS | `backdropFilter: "none"`, alpha `0.25` |
| Safari `#suggest` floats without shifting `#strip` | ✅ PASS | `stripBefore: 46` → `stripAfter: 46`, `suggestHidden: false` |
| Seamless tab close button `×` | ✅ PASS | `tabFirstBg: "rgba(0, 0, 0, 0)"`, `tabCloseBg: "rgba(0, 0, 0, 0)"` |
| Firefox 1:1 Proton Dark palette & Google `G` | ✅ PASS | `stripBg: rgb(28,27,34)`, `navBg: rgb(43,42,51)`, `activeTabBg: rgb(66,65,77)`, `hasGoogleGlyph: true`, no extra wordmark |
| Zen `#storeBar` clears OS `– □ ×` buttons | ✅ PASS | `paddingRight: "156px"`, `marginTop: "0px"` |
| Opera GX palette & unfocused address bar | ✅ PASS | `stripBg: rgb(12,11,16)`, `navBg: rgb(20,17,24)`, `navFormFocus: false` |
| Errors | ✅ PASS | `errs: []` |

### Visual Screenshots Inspected
- `visual-comparisons/v11in1/control-center-12.png` — 12 sections + 5 presets aligned cleanly, zero clipping.
- `visual-comparisons/v11in1/void-ai-drawer.png` — green tool-execution pills, bold title, 4 cleanly truncated clickable YouTube cards, zero horizontal scrollbar, clean input focus ring, live YouTube tab opened in background.
- `visual-comparisons/v11in1/void-classic-floating-bottom.png` — floating bottom tabs, readable centered bookmarks bar empty hint, real favicons.
- `visual-comparisons/v11in1/void-zen-11in1.png` — Zen vertical rail with live Acrylic backdrop + clean Start Page.

---

## 2. Syntax Validation
All 11 JS files passed `node --check` cleanly:
`src/main.js`, `src/ai.js`, `src/ai-ui.js`, `src/downloader.js`, `src/profile.js`, `src/preload.js`, `src/media-page.js`, `src/center.js`, `src/ui.js`, `src/design-profiles/profiles.js`. (`src/features-page.js` was inlined into `src/media-page.js` for Electron `sandbox: true` compatibility and removed to avoid duplicate drift.)

---

## 3. Honest Limitations & Untested Items

1. **Android APK/AAB build:** `java`, `javac`, `gradle`, `adb`, `ANDROID_HOME`, and `ANDROID_SDK_ROOT` are **not installed** in this environment. Changes to `android/app/src/main/AndroidManifest.xml` and `MainActivity.kt` (PiP, `onTrimMemory`, tablet bar width, theme toggle) were reviewed carefully in code but **were not compiled or run on an emulator/device here**.
2. **LLM Live API Tests:** External paid LLM providers (OpenAI, Anthropic, Gemini, OpenRouter, DeepSeek, Groq) and Ollama were **not** queried against live user keys. Only local encrypted storage (`safeStorage`), secret non-leakage, YouTube Web Search, and deterministic browser intents were tested end-to-end.
3. **Multi-connection HTTP Range download & External DM handoff:** Implemented in `src/downloader.js` (`downloadParallel`, `launchExternalDownloader`); unit-tested `uniqueSavePath`, not soak-tested against live range servers or third-party `.exe` download managers.
4. **Boss Key (`globalShortcut`)**: Registered safely via `toElectronAccel` (bug fixed for `CommandOrControl`); physical OS-level hotkey trigger requires manual user press on Windows desktop.
5. **DirectWrite**: Chromium 156 removed `--disable-direct-write`; no fake toggle was added.
6. **Code signing**: Windows EXEs are unsigned (`no code signing certificate configured`).
7. **Cloud Sync**: Local rolling JSON backups & manual JSON/HTML import/export are implemented; cloud account sync is not yet implemented.
8. **Firefox / Speedometer / JetStream benchmarks**: See caveats in `VOID_PERFORMANCE.md`.
