# VOID Browser Android — Test & Verification Report (`VOID_ANDROID_TEST_REPORT.md`)

**Date:** 2026-12-20  
**Build Tested:** `0.7.0-alpha.6` (`versionCode: 7`)  
**Toolchain Installed (on `D:\`):** Temurin OpenJDK `17.0.21.1+2`, Android SDK `platform-tools`, `build-tools;36.0.0`, `build-tools;37.0.0`, `platforms;android-36`, `platforms;android-37.0`, `platforms;android-37.2`, `emulator` `37.3.10.0`, `system-images;android-34;google_apis;x86_64`, Gradle `9.4.1`, AGP `9.2.1`, Kotlin `2.4.21`.

---

## 1. Automated Build & Static Verification (PASS)

| Check | Command / Tool | Result | Evidence |
|---|---|---|---|
| Clean Debug build | `gradlew.bat clean assembleDebug --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 7m 43s` (37 tasks, `0` errors) |
| Release APK & AAB build | `gradlew.bat assembleRelease bundleRelease --no-daemon` | **PASS** | `BUILD SUCCESSFUL in 8m 34s` (56 tasks, `0` errors) |
| Release Lint Vital Analysis | `:app:lintVitalRelease` | **PASS** | Zero fatal lint issues |
| Debug APK generated | `android/app/build/outputs/apk/debug/app-debug.apk` | **PASS** | `530.5 MB` |
| Release APK generated (unsigned) | `android/app/build/outputs/apk/release/app-release-unsigned.apk` | **PASS** | `528.6 MB` (no `keystore.properties` present) |
| Release AAB generated | `android/app/build/outputs/bundle/release/app-release.aab` | **PASS** | `249.2 MB` |
| 16 KB page alignment | `zipalign -c -P 16 4` (Debug & Release) | **PASS** | Exit code `0` on both APKs |
| Merged SDK versions | `aapt2 dump badging app-release-unsigned.apk` | **PASS** | `versionCode='7'`, `versionName='0.7.0-alpha.6'`, `minSdkVersion:'26'`, `targetSdkVersion:'35'`, `compileSdkVersion:'37'` |
| Native ABI packaging | `aapt2 dump badging app-debug.apk` | **PASS** | `arm64-v8a`, `armeabi-v7a`, `x86_64` |
| Permissions hygiene | `aapt2 dump badging app-release-unsigned.apk` | **PASS** | Only `INTERNET`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `MODIFY_AUDIO_SETTINGS`, `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`. No `debuggable`, no camera/mic/location/storage. |

### Non-Blocking Compiler Warnings Observed
- `MainActivity.kt:490` — `SHOW_IMPLICIT` deprecated in Java API.
- `MainActivity.kt:1678` — parameter rename (`inPip` vs `isInPictureInPictureMode`).
- `MainActivity.kt:1739` — `TRIM_MEMORY_RUNNING_LOW` deprecated in newer Android API.
- `VoidStore.kt:421` — nullable `getString("hotkeys_v2", "{}")` warning (safe inside `runCatching`).
- `gradle.properties` — AGP `9.2.1` warning for `compileSdk 37.2` (required by `geckoview:162.0.20261214154921`).

---

## 2. Root Cause Reproduced Before Fix (Android 14 / API 34 Emulator)

- Log saved to `android-crash-logs/crash-before-fix-all.log` (`before-fix-screen.png` confirmed black screen → immediate close).
- Exact exception:
  `java.lang.NullPointerException: Attempt to invoke virtual method 'android.view.WindowInsetsController com.android.internal.policy.DecorView.getWindowInsetsController()' on a null object reference`
  at `com.android.internal.policy.PhoneWindow.getInsetsController(PhoneWindow.java:3968)` called from `space.voidbrowser.MainActivity.onCreate(MainActivity.kt:1732)` (invoked before `setContentView(rootFrame)` at line 1831).

---

## 3. Emulator Runtime Verification After Fix (PASS — Android 14 / API 34, `void_api34` x86_64)

| Scenario | Result | Evidence |
|---|---|---|
| Clean first launch (`pm clear`, Debug APK) | **PASS** | `PID=5723`, `GeckoThread: RUNNING`, `MainActivity.onCreate complete (tabs=1)`, empty `crash` buffer |
| Interactive tutorial (EN → RU → Lesson 2 → Skip) | **PASS** | Live animated GIFs rendered via `ImageDecoder` (`after-fix-2-tutorial.png`, `after-fix-2b-tutorial-ru.png`, `after-fix-2c-tutorial-lesson2.png`) |
| Home screen | **PASS** | Wallpaper, logo, clock, quick links, Classic bottom bar (`after-fix-3-home.png`) |
| Website loading & tabs (`example.com`, `wikipedia.org`) | **PASS** | Tab counter reached `3`, live `example.com` rendered in GeckoView (`after-fix-7-resumed.png`) |
| VOID Classic ↔ VOID Zen toggle | **PASS** | Floating Zen pill rendered over webpage (`after-fix-6-zen.png`, `after-fix-7-resumed.png`) |
| Back close tab + minimize (Home) + resume | **PASS** | Same `PID=5723`, `WaitTime: 804ms`, empty `crash` buffer |
| Cold `force-stop` relaunch & persistence | **PASS** | `PID=6677`, `tabs=2`, tutorial did not reappear (`after-fix-8-relaunch.png`) |
| Release packaging live launch (temp debug-signed copy of `app-release-unsigned.apk`) | **PASS** | `space.voidbrowser`, `REL_PID=7279`, `GeckoRuntime` init in `751ms`, `onCreate` complete in `2.05s`, empty `crash` buffer (`after-fix-release-test.png`) |

---

## 4. Physical-Device Verification Status (NOT RUN)

- **No physical Android device** was connected (`adb devices` was empty). Emulator results verify Android 14 (API 34, x86_64), not physical `arm64-v8a` hardware or Android 8–11 / 12–13 / 15–16 devices.
- Still recommended to test on real device(s): `MainActivityAlias1..4` launcher icon switching, YouTube playback / fullscreen / PiP, downloads pause/resume + `MediaStore` / `FileProvider`, SAF bookmark import/export, VOID AI live API keys (`AndroidKeyStore`), Bluetooth keyboard shortcuts, Mozilla Add-ons installation, and low-RAM hibernation.
- Minor known issues:
  - `app-release-unsigned.apk` requires a user-supplied `android/keystore.properties` to produce a signed production APK.
  - `zenUrlLabel` inside the floating Zen pill aligns near the top edge instead of vertically centered (`Gravity.CENTER_VERTICAL` cosmetic polish).
  - Emulator log showed a harmless internal GeckoView console message (`GeckoViewSessionStore.sys.mjs:149 win is null`) on tab close; no crash occurred.
