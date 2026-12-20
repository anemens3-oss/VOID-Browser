# VOID Browser Android — Test & Verification Report (`VOID_ANDROID_TEST_REPORT.md`)

**Date:** 2026-12-20  
**Build Tested:** `0.7.0-alpha.4` (`versionCode: 6`)  
**Toolchain Installed (on `D:\`):** Temurin OpenJDK `17.0.21.1+2`, Android SDK `platform-tools`, `build-tools;36.0.0`, `build-tools;37.0.0`, `platforms;android-36`, `platforms;android-37.0`, `platforms;android-37.2`, Gradle `9.4.1`, AGP `9.2.1`.

---

## 1. Automated Build & Static Verification (PASS)

| Check | Command / Tool | Result | Evidence |
|---|---|---|---|
| Kotlin compilation (Debug & Release) | `gradlew.bat assembleDebug assembleRelease bundleRelease --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 4m 46s` (92 tasks, `0` errors) |
| Release Lint Vital Analysis | `:app:lintVitalRelease` | **PASS** | Zero fatal lint issues |
| Debug APK generated | `android/app/build/outputs/apk/debug/app-debug.apk` | **PASS** | `528.7 MB` (`20.12.2026 12:37:21`) |
| Release APK generated (unsigned) | `android/app/build/outputs/apk/release/app-release-unsigned.apk` | **PASS** | `526.8 MB` (`20.12.2026 12:39:05`) |
| Release AAB generated | `android/app/build/outputs/bundle/release/app-release.aab` | **PASS** | `247.5 MB` (`20.12.2026 12:39:58`) |
| Merged SDK versions | `aapt2 dump badging app-debug.apk` | **PASS** | `minSdkVersion:'26'` (Android 8.0), `targetSdkVersion:'35'`, `compileSdkVersion:'37'` |
| Native ABI packaging | `aapt2 dump badging app-debug.apk` | **PASS** | `arm64-v8a`, `armeabi-v7a`, `x86_64` |
| Permissions hygiene | `aapt2 dump badging app-debug.apk` | **PASS** | Only `INTERNET`, `ACCESS_NETWORK_STATE`, GeckoView `WAKE_LOCK`/`MODIFY_AUDIO_SETTINGS`, AndroidX internal permission. No camera/mic/location/storage. |
| 4 Launcher Activity Aliases | `aapt2 dump xmltree AndroidManifest.xml` | **PASS** | `MainActivityAlias1..4` present |
| `FileProvider` registration | `aapt2 dump xmltree AndroidManifest.xml` | **PASS** | `space.voidbrowser.debug.fileprovider` present |
| 4 Logos & 4 Startup MP4s bundled | Zip entry inspection of `app-debug.apk` | **PASS** | `void_logo_1..4.png` (`20.0–34.9 KB`), `void_startup_1..4.mp4` (`303.6–422.3 KB`) |

### Non-Blocking Compiler Warnings Observed
- `MainActivity.kt:472` — `SHOW_IMPLICIT` deprecated in Java API.
- `MainActivity.kt:1647` — parameter rename (`inPip` vs `isInPictureInPictureMode`).
- `MainActivity.kt:1707` — `TRIM_MEMORY_RUNNING_LOW` deprecated in newer Android API.
- `VoidStore.kt:398` — nullable `getString("hotkeys_v2", "{}")` warning (safe inside `runCatching`).
- `gradle.properties` — AGP `9.2.1` warning for `compileSdk 37.2` (tested up to `37.0`; required by `geckoview:162.0.20261214154921`).

---

## 2. On-Device Runtime Verification Status (NOT RUN)

- `adb.exe devices` returned an **empty device list** (no real Android phone connected, no emulator system image installed).
- Therefore the following runtime QA scenarios are **explicitly NOT verified on device yet** and should be exercised after installing `app-debug.apk`:
  - Cold/warm launch & startup MP4 animation playback/skip/sound
  - Switching `MainActivityAlias1..4` icon in the device launcher
  - Tab switching, pinning, grouping, hibernation under low RAM, rotation & tablet layout
  - YouTube playback, fullscreen video, Picture-in-Picture (PiP), autoplay policy
  - Downloads pause/resume/cancel/retry, `MediaStore` export, `FileProvider` open/share
  - Long-press image context menu (`Save`, `Open`, `Copy URL`, `Share`)
  - Bookmarks JSON/HTML import & export via SAF, History clear-by-period
  - Private (Incognito) tab isolation & tracking protection
  - VOID Classic ↔ VOID Zen live switching without tab loss
  - VOID AI real provider keys (`AndroidKeyStore`), local intents, YouTube search, voice input (`RecognizerIntent`), TTS
  - Bluetooth/USB keyboard shortcut execution & conflict alerts
  - Mozilla Add-ons installation & permission prompts
