# VOID Browser 11-in-1 — Test & Verification Report (`VOID_TEST_REPORT.md`)

**Date:** 2026-12-19  
**Tested Builds:**
- Source (`electron .`) — Electron `45.7.0` / Chromium `156.0.8078.129`
- Packaged `win-unpacked\VOID Browser.exe` (`250,777,088` bytes, `19.12.2026 21:38:29`)
- Installer `.tools\dist\VOID-Browser-Setup.exe` (`159,869,289` bytes, `19.12.2026 21:39:10`)
- Portable `.tools\dist\VOID-Browser-Portable.exe` (`427,530,254` bytes, `19.12.2026 21:39:43`)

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
