# VOID Browser Android — Changelog (`VOID_ANDROID_CHANGELOG.md`)

## [0.7.0-alpha.6 — Critical Startup Crash Fix] — 2026-12-20

### Fixed
- **Startup `NullPointerException` on Android 11+ (API 30–35):** `MainActivity.onCreate` previously called `window.insetsController?.setSystemBarsAppearance(...)` **before** `setContentView(rootFrame)`, causing `PhoneWindow.getInsetsController()` to crash with `DecorView.getWindowInsetsController() on a null object reference` (verified live on Android 14 / API 34 emulator via Logcat).
- Moved `setContentView(rootFrame)` before system bar styling, switched to `WindowCompat.getInsetsController(window, rootFrame)`, and added Android 15/16 edge-to-edge `WindowInsetsCompat` padding on `shell` and `VoidTutorial`.
- Added process-scoped **`VoidRuntime.kt`** singleton holder for `GeckoRuntime` (prevents duplicate `GeckoRuntime.create()` `IllegalStateException` on recreation) and replaced unsafe `runtime!!` calls across `MainActivity.kt`.
- Added a **visible GeckoView diagnostic error screen** (`showEngineErrorScreen`) with error details, **Retry**, and **Copy diagnostics** buttons instead of silently closing on engine failure.
- Hardened lifecycle guards in `MainActivity.kt`, `VoidTutorial.kt` (moved `Dialog.window` styling after `setContentView`, guarded destroyed/finishing activity), `VoidExtras.kt` (`showSplashOverlay` timeout cancellation, error/destroy guards), and `VoidStore.kt` (guarded legacy migration).
- Bumped `versionCode` to `7` and `versionName` to `'0.7.0-alpha.6'`.

### Verified
- Live Android 14 (API 34) emulator verification passed for both Debug APK (`space.voidbrowser.debug`) and temporary debug-signed Release APK (`space.voidbrowser`, `debuggable=false`): zero fatal crashes, splash → tutorial (EN/RU/Lesson 2/Skip) → Home → `example.com` + `wikipedia.org` → Zen toggle → Back close tab → minimize/resume → cold `force-stop` relaunch.
- `zipalign -c -P 16 4` passed (`0`) on both Debug and Release APKs (16 KB page alignment).

## [0.7.0-alpha.5 — Interactive First-Launch Tutorial] — 2026-12-20

### Added
- **`VoidTutorial.kt`** & persistent onboarding state in **`VoidStore.kt`** (`tutorial_completed`, `tutorial_skipped`, `tutorial_last_step`, `tutorial_seen_version`, `tutorial_lang`):
  - Full-screen minimalist black-and-white interactive tutorial (8 lessons, RU ↔ EN, responsive phone vertical / tablet 2-col layout, progress bar, Back/Skip/Next/Finish).
  - Bundled all 8 real `960×540` GIF demos in `android/app/src/main/assets/tutorial/`, rendered natively via `ImageDecoder` + `AnimatedImageDrawable` (API 28+) with `BitmapFactory` fallback (API 26–27).
  - Auto-shows after startup splash on first launch, persists progress, never repeats after skip/complete, and reopens anytime from Settings (`Интерактивное обучение (8 уроков)`).
  - Lesson 3 accurately explains Android long-press image menu alongside Windows `Alt + LMB` Save As.
- Rebuilt Debug APK (`530.6 MB`), Release APK (`528.6 MB`, unsigned), and Release AAB (`249.2 MB`) cleanly (`BUILD SUCCESSFUL`).

## [0.7.0-alpha.4 — Full Mobile Ecosystem Upgrade] — 2026-12-20

### Added
- **Modular Kotlin Architecture (`android/app/src/main/java/space/voidbrowser/`)**:
  - `VoidModels.kt`: typed models & strict `VoidUrls` validator (blocks `javascript:`, `data:`, `file:`, `userInfo`).
  - `VoidKeyStore.kt`: real **`AndroidKeyStore` AES-256-GCM** encryption + secret redaction for LLM and YouTube API keys.
  - `VoidTheme.kt`: VOID Mobile Design System (Dark default + Light + System, translucent surfaces, rounded cards/pills, ripple feedback, fade/slide animations, tablet adaptation).
  - `VoidStore.kt`: structured JSON persistence with **automatic v0.4.1 legacy migration** (`marks`, `history`, `tabs`), bookmark folders + JSON/HTML import/export (SAF), history period cleanup, quick links CRUD/reorder, recently closed tabs, offline index, hotkeys & custom actions.
  - `VoidAiEngine.kt`: 8 providers (`OpenAI`, `OpenRouter`, `Google Gemini`, `Anthropic Claude`, `Groq`, `DeepSeek`, `Ollama Local`, `Custom`), header-only auth (`x-goog-api-key`, `X-Goog-Api-Key`), offline local browser intents, legitimate YouTube search, strict allowlisted browser command execution, external-link confirmation, voice input (`RecognizerIntent`, zero `RECORD_AUDIO` permission) & TTS readback.
  - `VoidDownloads.kt`: thread-pooled download manager with progress %, pause/resume (HTTP `Range`/`206`), cancel, retry, `MediaStore` export (API 29+), and `FileProvider` open/share.
  - `VoidHotkeys.kt`: 17 built-in Bluetooth/USB keyboard shortcuts, edit/clear/reset, conflict detection, safe custom actions.
  - `VoidQr.kt`: standards-compliant ZXing QR code generator (zero camera permission).
  - `VoidExtras.kt`: `VoidBranding` (4 real Windows logos, 4 `Activity Alias` launcher icon switchers, 4 extracted MP4 startup splash overlays with preview/skip/sound toggles) and `VoidReader` (Reader Mode + Offline HTML snapshots).
- **Modes & UX (`MainActivity.kt`)**:
  - **VOID Classic** (bottom address pill + toolbar) and **VOID Zen** (maximized viewport + floating translucent pill + dialog address bar) with seamless switching and zero tab loss.
  - Enhanced Home screen (editable/reorderable quick links, quick action bar, clock, wallpapers, recent sites, mode switcher).
  - Searchable Tab Switcher grid with thumbnails, pin/unpin, groups, incognito, recently closed restore banner, and `onTrimMemory` session hibernation.
  - Long-press image/link context menu (`Save`, `Open`, `Copy URL`, `Share`, open in background/incognito), find-in-page bar, page screenshot (`capturePixels`), Google Translate tab, fullscreen video & Picture-in-Picture, autoplay/popup/notification controls.
- **Branding & Resources**:
  - Reused extracted Windows VOID assets: `res/drawable-nodpi/void_logo_1..4.png` and `res/raw/void_startup_1..4.mp4`.
  - Added `res/xml/file_paths.xml`, `android/app/proguard-rules.pro`, and `android/keystore.properties.example`.
- **Documentation**:
  - Added `VOID_ANDROID_ARCHITECTURE.md`, `VOID_ANDROID_FEATURES.md`, `VOID_ANDROID_PERFORMANCE.md`, `VOID_ANDROID_TEST_REPORT.md`, and `VOID_ANDROID_CHANGELOG.md`.

### Changed & Build Infrastructure
- Lowered **`minSdk`** from `31` (Android 12) to **`26` (Android 8.0 Oreo)** with API-level guards; updated `targetSdk` to `35` and kept `compileSdk 37.2` required by `geckoview:162.0.20261214154921`.
- Configured optional release signing via gitignored `android/keystore.properties` (never commits keys) and ABI/language splits for `.aab`.
- Added `android/build/`, `android/.gradle/`, `android/local.properties`, `android/keystore.properties`, `*.apk`, and `*.aab` to `.gitignore`.
- Compiled and verified real Debug APK (`528.7 MB`), Release APK (`526.8 MB`, unsigned), and Release AAB (`247.5 MB`) via Gradle `9.4.1` + Temurin OpenJDK `17` + Android SDK `37.2`.
