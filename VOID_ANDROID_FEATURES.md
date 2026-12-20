# VOID Browser Android — Features Inventory (`VOID_ANDROID_FEATURES.md`)

**Version:** `0.7.0-alpha.4`  
**Engine:** Mozilla GeckoView `162.0.20261214154921`  
**Min Android:** Android 8.0 (API 26) · **Target:** Android 15 (API 35)

---

## Implemented Features

| Category | Feature | Status | Notes |
|---|---|---|---|
| **Modes** | **VOID Classic** (bottom address pill + compact toolbar + status/progress bar) | Implemented | One-handed ergonomic layout |
| **Modes** | **VOID Zen** (maximized viewport + floating translucent pill + dialog address bar) | Implemented | Zero tab/data loss on toggle |
| **Home Screen** | VOID logo, optional clock, wallpaper switcher (3 bundled photos), search pill, quick action row (`AI`, `Закладки`, `История`, `Загрузки`), mode switcher, recent sites | Implemented | Dark default + Light + System theme |
| **Quick Links** | Add, edit, delete, reorder (up/down) via long-press | Implemented | Adaptive 2-col phone / 4-col tablet |
| **Search Engines** | Google, DuckDuckGo, Bing, Brave, Startpage, Ecosia | Implemented | Incognito defaults to DuckDuckGo |
| **Tabs** | Create, close, switch, live thumbnail grid, search open tabs, pin/unpin, groups (`Работа`, `Личное`, `Медиа`), incognito tabs, background link opening, restore recently closed tabs | Implemented | Unbounded count with `onTrimMemory` hibernation (`[спящ.]`) |
| **Downloads** | Progress bar, pause/resume (HTTP `Range` / `206`), cancel, retry, open & share via `FileProvider`, `MediaStore` export to `Download/VOID` (API 29+) | Implemented | Unique filename auto-rename |
| **Images** | Long-press context menu: Save image, Open in tab, Copy URL, Share URL | Implemented | Via GeckoView `onContextMenu` |
| **Bookmarks** | Create, edit, delete, folders, search, JSON & Netscape HTML import/export via Android SAF | Implemented | Migrates legacy v0.4.1 bookmarks |
| **History** | Timestamped entries, search, per-item delete, clear by period (1h / 24h / 7d / All) | Implemented | Incognito never recorded |
| **Privacy** | Enhanced Tracking Protection toggle, Incognito isolation, clear cookies/cache/history/all, popup blocker (ungestured new tabs), notification policy, autoplay blocker, `⚠ HTTP` indicator | Implemented | No broad storage/camera/mic permissions |
| **Extensions** | Mozilla Add-ons (`uBlock Origin`, `Dark Reader`, `Privacy Badger`, `Ghostery`, `SponsorBlock`, `AdGuard`) install/enable/disable/uninstall + permission prompt | Implemented | Real GeckoView `webExtensionController` |
| **VOID AI** | 8 provider presets (`OpenAI`, `OpenRouter`, `Gemini`, `Anthropic`, `Groq`, `DeepSeek`, `Ollama Local`, `Custom`), model refresh, connection test, `AndroidKeyStore` AES-256-GCM key storage | Implemented | Gemini & YouTube keys sent in headers only |
| **VOID AI Tools** | Chat, page summarize/translate/explain, **local offline intents** (`Открой YouTube`, `Найди видео…`, `Новая вкладка`, `Предыдущая вкладка`, `Режим Zen`, `Переведи страницу`), YouTube search cards (Data API v3 or public search HTML), external URL confirmation, voice input (`RecognizerIntent`), TTS readback | Implemented | Allowlisted commands only — zero shell access |
| **Branding** | **4 VOID logos** (`void_logo_1..4.png`) + **4 Activity Aliases** for launcher icon switching + **4 extracted MP4 startup animations** (`void_startup_1..4.mp4`, 3.80 s) with preview, skip & sound/disable toggles | Implemented | Real assets reused from Windows VOID |
| **Hotkeys** | 17 built-in shortcuts for Bluetooth/USB keyboards, edit/clear/reset, conflict detector, safe custom actions (`openUrl`, `newTab`, `voidCommand`) | Implemented | Handled in `dispatchKeyEvent` |
| **Extras** | Reader Mode (font size scale + offline save), Offline Pages reader, Google Translate tab, Find-in-page bar, QR code generator (ZXing), Page screenshot (`capturePixels`), Share link, Picture-in-Picture (16:9), Fullscreen video, File upload picker | Implemented | Adaptive phone & tablet (`>= 600dp`) |

## Honest Limitations / Not Yet Implemented

- **Copy raw image bitmap to clipboard:** Android context menu currently provides *Save*, *Open*, *Copy URL*, and *Share URL* (copying decoded image bytes requires an extra cached `FileProvider` bitmap fetch).
- **Direct cloud sync (Windows ↔ Android):** Not yet implemented (architecture keeps JSON export/import ready as stepping stone).
- **Per-site granular permission UI:** Uses global policies for autoplay, notifications, and popups plus GeckoView's built-in protections; full per-origin editor is a future milestone.
- **On-device runtime testing & Chrome/Firefox comparison:** No physical Android device or emulator was attached to this PC (`adb devices` empty) — see [VOID_ANDROID_TEST_REPORT.md](file:///d:/браузер/VOID_ANDROID_TEST_REPORT.md) and [VOID_ANDROID_PERFORMANCE.md](file:///d:/браузер/VOID_ANDROID_PERFORMANCE.md).
