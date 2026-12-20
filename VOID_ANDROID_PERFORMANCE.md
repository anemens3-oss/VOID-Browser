# VOID Browser Android — Performance Report (`VOID_ANDROID_PERFORMANCE.md`)

**Date:** 2026-12-20  
**Build:** `0.7.0-alpha.4` (`geckoview:162.0.20261214154921`, `minSdk 26`, `targetSdk 35`)

---

## 1. Honest Measurement Status

**No physical Android device or Android emulator was attached on this machine** (`adb devices` returned an empty list).

In accordance with engineering honesty guidelines:
- **Zero** fabricated cold-start, warm-start, YouTube load, FCP, RAM, or CPU numbers are claimed for VOID, Chrome, or Firefox on Android.
- On-device benchmark commands are documented below so real measurements can be recorded immediately once a phone/emulator is connected.

---

## 2. Verified Artifact Sizes (`2026-12-20`)

| Artifact | Path | Size | Notes |
|---|---|---:|---|
| **Debug APK** | `android/app/build/outputs/apk/debug/app-debug.apk` | **`528.7 MB`** | Universal fat APK (`arm64-v8a`, `armeabi-v7a`, `x86_64` GeckoView libs) |
| **Release APK (unsigned)** | `android/app/build/outputs/apk/release/app-release-unsigned.apk` | **`526.8 MB`** | Unsigned release (`abi` universal); owner signs via `keystore.properties` |
| **Release AAB** | `android/app/build/outputs/bundle/release/app-release.aab` | **`247.5 MB`** | Split-ready Google Play bundle (`abi` + `language` splits enabled) |

*Branding assets overhead:* 4 transparent logos (`109.9 KB` total) + 4 H.264 `1280×720` startup MP4 clips (`1.43 MB` total, `< 0.6%` of AAB).

---

## 3. Performance Optimizations Built into Android App

1. **Zero UI-Thread Blocking I/O:** AI requests, YouTube search, bookmark imports/exports, Reader fetching, AMO addon lookups, downloads, and screenshots all execute off-main-thread on `Executors.newCachedThreadPool()` / `newFixedThreadPool(3)`.
2. **Memory Control for Unlimited Tabs:** `onTrimMemory()` drops off-screen tab thumbnails and hibernates inactive background `GeckoSession`s (`session.close()`, `hibernated = true`), preserving URL/title/pin/group and transparently recreating sessions on tab switch.
3. **Sampled Wallpapers:** Home background JPEG assets are decoded with `inSampleSize = 2` and cached by wallpaper index tag (`landingScroll.tag`).
4. **Optional Startup Splash:** MP4 splash (`3.80 s` max, `5.5 s` safety cap) can be skipped instantly by tap or disabled completely in *Логотип и запуск*.
5. **No Continuous Polling / Heavy Blur Overlays:** Uses crisp translucent fills + `ViewPropertyAnimator` fades instead of expensive software blur passes on older Android 8–11 devices.

---

## 4. On-Device Benchmark Protocol (Ready to Run)

Once an Android device (`adb devices`) is connected alongside Chrome and Firefox for Android:

```powershell
$adb = "D:\android-sdk\platform-tools\adb.exe"
# Cold launch time
& $adb shell am force-stop space.voidbrowser.debug
& $adb shell am start -W space.voidbrowser.debug/space.voidbrowser.MainActivityAlias1
# Warm launch time (after Home button)
& $adb shell input keyevent 3
& $adb shell am start -W space.voidbrowser.debug/space.voidbrowser.MainActivityAlias1
# RAM usage (PSS)
& $adb shell dumpsys meminfo space.voidbrowser.debug
# Repeat identical commands for com.android.chrome and org.mozilla.firefox
```

Record `ThisTime` / `TotalTime` (cold & warm), YouTube load & FCP (via DevTools remote debugging), `TOTAL PSS` RAM, and CPU `%` (`top -n 1`) across 10 runs per browser.
