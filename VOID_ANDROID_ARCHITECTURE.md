# VOID Browser Android — Architecture (`VOID_ANDROID_ARCHITECTURE.md`)

**Date:** 2026-12-20  
**Version:** `0.7.0-alpha.4` (`versionCode: 6`)  
**Location:** `d:\браузер\android`  
**Package:** `space.voidbrowser` (debug: `space.voidbrowser.debug`)  
**Windows Counterpart:** Electron `45.7.0` / Chromium `156.0.8078.129` (`src/`)

---

## 1. Engine Decision: Mozilla GeckoView vs System WebView vs Chromium

| Criterion | **GeckoView (`162.0.20261214154921`) — CHOSEN** | Android System `WebView` | Custom Chromium Build |
|---|---|---|---|
| **Already integrated in repo** | Yes (`android/app/build.gradle`) | No | No |
| **Independent engine updates** | Yes (bundled `libxul.so`) | Depends on OS/Play WebView | Yes, high maintenance |
| **Real WebExtension support** | **Yes** (`addons.mozilla.org`: uBlock Origin, Dark Reader, Privacy Badger, Ghostery, SponsorBlock, AdGuard) | No | No (without full Kiwi/Brave fork) |
| **Built-in tracking protection** | Yes (`useTrackingProtection`) | Limited | Yes |
| **Isolated Private mode** | Yes (`usePrivateMode`) | Partial | Yes |
| **Site compatibility (YouTube, Telegram Web, Discord)** | High (modern Gecko 162) | High | Very High |
| **Build & maintenance cost** | Moderate (single AAR from Mozilla Maven) | Low | Very High (tens of GBs, custom C++ builds) |
| **APK/AAB size impact** | High (~527 MB fat APK / ~248 MB AAB across 3 ABIs; split per ABI by Play) | Tiny | High |

**Verdict:** Retained **Kotlin + Mozilla GeckoView `162.0.20261214154921`** — avoids falling back to limited `WebView`, preserves real Firefox Android extension support and tracking protection, and reuses the existing project base cleanly.

---

## 2. SDK & Compatibility Matrix

- **`minSdkVersion`:** `26` (**Android 8.0 Oreo**) — lowered from legacy `31` (Android 12). Verified against GeckoView `162.0` AAR manifest merging via Gradle + `aapt2`.
  - API 30+: `WindowInsetsController` for status bar appearance & fullscreen immersion.
  - API 29+: `MediaStore.Downloads` (`Download/VOID`) and `MediaStore.Images` (`Pictures/VOID`) without broad storage permissions.
  - API 26–28: app-private `filesDir/downloads/` + `FileProvider` fallback; legacy `systemUiVisibility` light status bar flag.
- **`targetSdkVersion`:** `35` (Android 15).
- **`compileSdkVersion`:** `37.2` (required by `geckoview:162.0.20261214154921` AAR metadata).
- **Java / Kotlin Toolchain:** Temurin OpenJDK `17`, Gradle `9.4.1`, AGP `9.2.1`, Kotlin `2.4.21` (built-in AGP 9.x Kotlin support).
- **Bundled ABIs:** `arm64-v8a`, `armeabi-v7a`, `x86_64` (ABI & language splits enabled for `.aab`).

---

## 3. Module Architecture (`android/app/src/main/java/space/voidbrowser/`)

| File | Responsibility |
|---|---|
| `MainActivity.kt` | Single-Activity orchestrator: `GeckoRuntime` & `GeckoSession` lifecycle, Classic & Zen UI modes, Home screen, Tab Switcher, Bookmarks/History/Downloads/AI/Settings dialogs, PiP, `dispatchKeyEvent` shortcuts, `onTrimMemory` hibernation, startup splash. |
| `VoidModels.kt` | Domain models (`VoidMode`, `QuickLink`, `BookmarkEntry`, `HistoryEntry`, `ClosedTabEntry`, `DownloadEntry`, `OfflinePageEntry`, `AiProviderPreset`, `AiChatMessage`, `YouTubeResult`, `CustomHotkeyAction`) and `VoidUrls` strict URL validator (`http:`/`https:`, blocks `javascript:`/`data:`/`file:`/`userInfo`). |
| `VoidKeyStore.kt` | Hardware-backed / OS-managed **`AndroidKeyStore` AES-256-GCM** encryption for all AI provider API keys and YouTube Data API v3 key (no plaintext storage, redaction helper). |
| `VoidTheme.kt` | VOID Mobile Design System tokens (Dark default, Light, System), rounded cards/pills, ripple helpers, fade/slide animations, tablet width helper (`>= 600dp`). |
| `VoidStore.kt` | `SharedPreferences` + JSON persistence with safe **legacy v0.4.1 migration** (`marks` → `marks_v2`, `history` → `history_v2`, `tabs` → `tabs_v2`), JSON & Netscape HTML bookmark import/export, history period clearing, quick links, closed tabs, offline index, hotkeys & custom actions. |
| `VoidAiEngine.kt` | Multi-provider client (OpenAI, OpenRouter, Google Gemini, Anthropic Claude, Groq, DeepSeek, Ollama Local, Custom OpenAI-compatible). Header-only auth (`x-goog-api-key`, `X-Goog-Api-Key`, `x-api-key`, `Authorization`). Local browser intent parser works offline without keys. Legitimate YouTube search (Data API v3 when keyed, public search HTML fallback). Strict allowlisted command router (`allowedCommands`). |
| `VoidDownloads.kt` | Thread-pooled Downloads Manager (progress %, pause/resume via HTTP `Range`/`206`, cancel, retry, `MediaStore` export on API 29+, `FileProvider` open/share). |
| `VoidHotkeys.kt` | Physical & Bluetooth keyboard shortcut map (17 built-in commands), `KeyEvent` serializer, conflict detector across built-in + custom actions, safe allowlisted custom actions. |
| `VoidQr.kt` | Pure ZXing (`com.google.zxing:core:3.5.3`) QR code bitmap generator (zero camera permission). |
| `VoidExtras.kt` | `VoidBranding` (4 real Windows logos, 4 `Activity Alias` launcher switchers, 4 real extracted MP4 startup splash overlays) & `VoidReader` (HTML fetcher, readable text extractor, offline HTML snapshots). |

---

## 4. Security & Permissions

Merged permissions confirmed via `aapt2 dump badging`:
- `android.permission.INTERNET`
- `android.permission.ACCESS_NETWORK_STATE`
- `android.permission.WAKE_LOCK` (GeckoView media/playback)
- `android.permission.MODIFY_AUDIO_SETTINGS` (GeckoView WebAudio/video)
- `space.voidbrowser.debug.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX internal)

**Not requested:** camera, microphone (`RecognizerIntent` delegates to system speech UI without `RECORD_AUDIO`), contacts, location, phone state, or broad legacy storage (`READ/WRITE_EXTERNAL_STORAGE`).

- All API keys live strictly inside `AndroidKeyStore`-encrypted `void_secrets_enc`.
- Private tabs run with `GeckoSessionSettings.usePrivateMode(true)` and are excluded from history, saved tabs, thumbnails, and recently closed stacks.
- AI command execution is restricted to an explicit allowlist of browser operations (no shell/OS commands, optional confirmation before opening external origins).
- **Note on `usesCleartextTraffic`:** kept enabled in `AndroidManifest.xml` so users can still visit legacy `http://` pages (marked clearly with `⚠ HTTP` badge in the status strip) and local `http://127.0.0.1` AI servers (`Ollama`); all cloud AI endpoints remain strictly `https://`.

---

## 5. Build & Signing Instructions

### Prerequisites
- JDK 17 (`JAVA_HOME`)
- Android SDK (`ANDROID_HOME` / `ANDROID_SDK_ROOT`) with `platform-tools`, `build-tools;37.0.0`, and `platforms;android-37.2`
- Gradle wrapper included (`android/gradlew.bat`)

### Build Commands (PowerShell)
```powershell
$env:JAVA_HOME = "D:\android-tools\jdk17\jdk-17.0.21.1+2"
$env:ANDROID_HOME = "D:\android-sdk"
$env:ANDROID_SDK_ROOT = "D:\android-sdk"
$env:GRADLE_USER_HOME = "D:\gradle-cache"
Set-Location "d:\браузер\android"
.\gradlew.bat assembleDebug assembleRelease bundleRelease --no-daemon
```

### Release Signing (Owner Keystore)
1. Generate your own keystore (never commit it):
   ```powershell
   keytool -genkeypair -v -keystore android\void-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias void
   ```
2. Copy [keystore.properties.example](file:///d:/браузер/android/keystore.properties.example) → `android/keystore.properties` (already in `.gitignore`) and fill in passwords/alias.
3. Re-run `.\gradlew.bat assembleRelease bundleRelease` to output signed APK and AAB.

### Installation on Android Device
```powershell
adb install -r "d:\браузер\android\app\build\outputs\apk\debug\app-debug.apk"
```
(Or copy `app-debug.apk` onto the phone and allow installation from unknown sources in system settings.)
