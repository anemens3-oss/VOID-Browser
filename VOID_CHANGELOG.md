# VOID Browser — Changelog (`VOID_CHANGELOG.md`)

## [0.7.0-alpha.5 — Interactive First-Launch Tutorial (8 Lessons + Real GIFs)] — 2026-12-20

### Added
- **Minimalist Black-and-White Interactive Onboarding (`src/tutorial.js`, `src/design-profiles/base.css`, `src/ui.html`, `src/ui.js`)**:
  - Full-screen Apple-style dark monochrome tutorial (`#08080A` / `#F5F5F7` / `#8E8E93`) integrated into `#welcome`.
  - 8 real-feature lessons with dynamic keyboard shortcuts (`p.keys`), RU ↔ EN switcher, progress bar, clickable lesson dots, `Back` / `Skip` / `Next` / `Finish`, keyboard navigation (`ArrowRight`, `ArrowLeft`, `Enter`, `Escape`), and responsive desktop (`2-col`) / narrow (`1-col`) layout.
  - Persistent onboarding state in `src/profile.js` (`tutorial: { version: 2, completed, skipped, lastStep, seenVersion, dismissedUpdate }`): auto-opens on first launch, preserves mid-tutorial progress across restart, stays hidden after skip/complete, reopens from Settings (`Обучение` / `Tutorial`), and shows a non-blocking update pill for users from older tutorial versions.
  - **Honest Lesson 3 copy:** accurately explains VOID's real `Alt + Left Click` behavior (opens native Windows «Сохранить как» dialog rather than writing silently without confirmation).
- **8 Real 16:9 GIF Demonstrations (`src/assets/tutorial/*.gif` + `manifest.json`)**:
  - Recorded from the live VOID Browser UI via `tools/record-tutorial-gifs.js` (`960×540`, `gifenc` shared 256-color palette, `3.10–4.85 s`, `~1.88 MB` total).
- **Automated QA (`tools/verify-tutorial.js`)**: 7/7 checks PASS on both source and packaged `VOID Browser.exe` (`0` console/page errors).

## [0.7.0-alpha.4 — Tab Fidelity, YouTube Optimization, Alt+Click Save As & Custom Hotkey Actions] — 2026-12-20

### Added
- **Alternative Hotkeys & Safe Custom Hotkey Actions (`src/profile.js`, `src/preload.js`, `src/main.js`, `src/ui.js`, `src/design-profiles/base.css`)**:
  - New built-in commands: `tab1`–`tab9`, `hardReload`, `openDownloadsFolder`, `cancelActiveDownload`, `saveActiveImage`, `aiVoice` (`startAiVoiceInput()` in `src/ai-ui.js`), `modeClassic`, `modeZen`.
  - Dual shortcut columns (`data-bind` primary + `data-bind-alt` alternative) across all 11 built-in categories; `resetKeys` resets both `keys` and `altKeys`.
  - **`Пользовательские действия`** section + **`+ Добавить собственное действие`** `<dialog>` modal supporting strictly allowlisted safe actions (`openUrl`, `newTab`, `switchTabIndex`, `voidCommand` — no shell/PowerShell/arbitrary code execution).
  - Live conflict detection across primary, alternative & custom bindings plus Windows-reserved shortcut warnings (`Win+L`, `Win+D`, `Win+E`, `Win+R`, `Win+X`, `Win+Tab`, `Alt+Tab`, `Alt+F4`, `Ctrl+Alt+Del`).
- **Alt + Left Click Image → Native Windows "Save As" (`src/media-page.js`, `src/main.js`)**:
  - Detects `<img>` directly or underneath overlay `<div>` layers (e.g. YouTube thumbnails) via `elementsFromPoint()`; cancels link navigation / new-tab opening (`preventDefault`, `stopPropagation`, `stopImmediatePropagation`).
  - Fetches original image bytes via session (`http:`, `https:`, `data:image/...;base64,...`, `data:image/svg+xml,...`), validates image MIME, opens native `dialog.showSaveDialog` pre-filled with original name & deduplicated image extension filters, logs completed entry to Downloads, and displays clear Russian warning dialog for `blob:`/403/protected images.
  - Added `saveActiveImage` hotkey using pointer-tracked hovered image.

### Changed & Fixed
- **Per-Browser Tab Designs & Folder Positioning (`src/design-profiles/chrome-layout.css`)**:
  - Moved `+` and `.classicSpace` folder right next to the last tab (`body:not(.profile-safari) #strip .tabs { flex: 0 1 auto !important }`) and vertically aligned with tab labels (`0–1 px` drift). Preserved Safari full-width tabs.
  - Refined tab silhouettes against real `E:` reference screenshots: Chrome concave bottom radial ears (`overflow: visible`, `padding-inline: 11px` without false scroll chevrons, guarded `:not(.Glass)`) + hairline dividers, Firefox Proton detached floating box + border/shadow, Edge flush tab dividers, Brave floating cards, Opera shadow pills, Opera GX sharp `#fa1e4e` crimson top accent bar, Vivaldi `4px` radius.
- **YouTube Performance Optimizations (`src/main.js`, `src/adblock.js`)**:
  - Conditional `s._applyHeaderHooks()` avoids empty `onBeforeSendHeaders` / `onHeadersReceived` IPC when `doNotTrack` is off and cookies are enabled (re-applied live on pref change).
  - Cached regex `extractHost()` + bounded `verdictCache` (1,500 entries, invalidated on rule/whitelist/config changes) in `src/adblock.js`.
  - Added `CanvasOopRasterization,ParallelDownloading` & `enable-tcp-fast-open` (dropped deprecated `UseSkiaRenderer`); stripped `Electron/` and `void-browser/` tokens from session User-Agent.
  - Added reproducible 10+10 benchmark (`tools/bench-youtube.js`, `tools/bench-void-yt-runner.js`). Full honest Chrome vs VOID numbers recorded in `VOID_PERFORMANCE.md`.
- **Fixed `<dialog>` Form Submit Hijack (`src/ui.js`)**:
  - Global `document.onsubmit` previously caught bubbled submits from bookmark/custom-hotkey `<dialog>` modals and triggered `cmd("go", firstInput.value)`. Guarded with `e.target.closest?.("dialog")` and `ev.stopPropagation()`.
- **Fixed `preload.js` Hotkey Recorder Guard**:
  - Excluded `data-bind-alt` and `data-bind-custom` inputs from shortcut interception during key recording.
- **Fixed `tools/verify-branding-hotkeys-ui.js`**:
  - Updated `.hkCatTitle` assertion (`11 → 12`) to account for the new `Пользовательские действия` section.

## [0.7.0-alpha.3 — Branding, Startup Animations, Centered Bar & 11-Category Hotkeys] — 2026-12-20

### Synced from GitHub (`4958f42`)
- Merged upstream `origin/main` (`AI Hub` onboarding, `src/ai-logos/`, `extension-anchor.js`, `chrome-layout.css`, `browser-registration.nsh`, `popup.js` refinements, `electron-chrome-extensions`, `VOID_DEVELOPMENT_STATUS.md`). Installed `electron-chrome-extensions` via `npm install`.

### Added
- **Four VOID Brand Logos (`src/branding/void-logo-1..4.{png,ico}`)**:
  - Cleanly extracted from the user-supplied 4-logo sheet via `tools/extract-branding.js` with transparent border flood-fill matting (`256×256` RGBA PNG + multi-size Windows PNG-in-ICO `16/32/48/64/128/256`).
  - Selector in `Внешний вид → Логотип и запуск` auto-links logo choice to startup animation (`1↔1`, `2↔2`, `3↔3`, `4↔4`), updates the running window/taskbar icon live (`win.setIcon`), updates sidebar logo (`railKey`), and provides **`Обновить иконку ярлыка Windows`** (copies `.ico` outside `.asar` to `userData/branding/` and updates existing `VOID*.lnk` shortcuts via `WScript.Shell` without modifying Windows system files).
- **Four Startup Animations (`src/branding/void-startup-1..4.mp4`)**:
  - Extracted initial `3.80 s` of each scene from the user's videos (`v1`: `0.00–3.80 s` without corner mark; `v2`: `10.00–13.80 s`, `20.25–24.05 s`, `30.22–34.02 s`), preserving original aspect ratio (`1280×720`, H.264 `yuv420p`, `+faststart`, AAC audio with smooth fade-out, `303–422 KB` each, `~1.4 MB` total).
  - Unpacked via `asarUnpack` (`src/branding/**/*`) for fast byte-range streaming in both Installer and Portable builds.
  - Settings: enable/disable (`launchSplash`), logo & animation link, inline preview player, sound toggle (`launchSound`) + volume (`launchVolume`), instant skip by any keypress or click, full resource release on end/skip.
- **Upgraded 11-Category Hotkeys Editor (`src/profile.js`, `src/preload.js`, `src/main.js`, `src/ui.js`)**:
  - 30+ real commands across all 11 categories (`Вкладки`, `Окна`, `Навигация`, `Загрузки`, `Закладки`, `История`, `Скриншоты`, `VOID AI`, `Режимы Classic и Zen`, `Приватность`, `Дополнительные инструменты`), preserving `Boss Key` (`Ctrl+Shift+KeyB`).
  - Supports `Ctrl`, `Alt`, `Shift`, `Win` (`Meta`/`Super`), `F1–F12`, `Home/End/Delete/Backspace/Space`, arrows & punctuation; live conflict highlighting with warning text, clear (`×`), single-row reset (`↺`), search box, full reset, real execution, and restart persistence.

### Changed & Fixed
- **Top Bar Layout & Start Page**:
  - Centered address bar (`#nav form`) in vertical/VOID modes via CSS Grid (`body.vertical:not(.profile-zen) #nav`), height locked to `44px` matching dynamic `titleBarOverlay.height = isSide ? 44 : 36` (toolbar/caption vertical drift `0.5px`).
  - Removed Extensions puzzle button (`openCws`) from `#nav` across profiles and moved Extensions cleanly into an in-popup submenu inside the three-dots (`...`) menu (`src/popup.js`).
  - Removed `.voidHeroMark` logo icon from the Start Page hero, leaving only the `VOID` wordmark.
- Fixed Zen sidebar `#nav` wrapper selectors (`.navLeft`/`.navRight` hidden in `zen/profile.css`) so Zen's sidebar `Search...` pill stays spotless.
- Fixed `chrome-layout.css` glass rule (`:not(.acrylic)`) so Windows 11 native Acrylic never double-blurs (`bf: "none"`).
- Fixed numeric coercion for `launchAnim`/`voidLogo` `<select>` changes and `railKey` cache invalidation when switching `voidLogo`.

## [0.7.0-alpha.2 — Universal AI Provider System] — 2026-12-20

### Added
- **Modular `src/ai-core/` Architecture (28 Built-in Providers + Custom API)**:
  - `catalog.js`: 20 Cloud providers (`OpenAI`, `OpenRouter`, `Google Gemini`, `Anthropic Claude`, `Groq`, `DeepSeek`, `Qwen / Alibaba Cloud`, `Mistral AI`, `xAI Grok`, `Together AI`, `Fireworks AI`, `Cerebras`, `SambaNova`, `NVIDIA NIM`, `Cohere`, `Perplexity`, `Hugging Face Inference`, `GitHub Models`, `SiliconFlow`, `Novita AI`), 8 Local providers (`Ollama`, `LM Studio`, `llama.cpp Server`, `LocalAI`, `vLLM`, `Jan`, `KoboldCpp`, `OpenAI-compatible Local Server`), 4 API formats, 5 auth types, 11 AI task definitions.
  - `adapters/`: `openai.js` (OpenAI-compatible + Ollama `/api/tags` + llama.cpp `/props`), `anthropic.js` (`/v1/messages`), `gemini.js` (`generateContent` / `streamGenerateContent?alt=sse`), `cohere.js` (`/v2/chat`), shared `common.js` SSE reader & header builder.
  - `model-manager.js`, `local-manager.js` (auto-scan default local ports + hard `Local Only` guard), `request-router.js` (`manual` / `auto` / `task`), `fallback-manager.js` (ordered failover, cross-provider privacy consent, no duplicate retry after side effects), `connection-tester.js` (real minimal generation probe), `key-storage.js` (`safeStorage` DPAPI + encrypted sensitive extra headers), `usage-tracker.js` (`ai-usage.json`), `error-handler.js` (normalized `STATUS` taxonomy + `redactSecrets`).
  - `src/ai.js` retained as thin compatibility wrapper re-exporting `VoidAICore`.
- **Redesigned AI Settings UI (5 Tabs + Modals in `src/ai-ui.js`, `src/ui.js`, `src/design-profiles/base.css`)**:
  - Tabs: `Провайдеры`, `Модели` (no fabricated metadata — `—` when unknown), `Маршрутизатор` (11 task routes + fallback chain), `Локальный ИИ` (`Local Only Mode` + server scanner + setup guide), `Ключи и расход` (DPAPI status, YouTube key, tool permissions, SSE streaming switch, usage stats & action log).
  - Searchable 28-provider **Add/Edit Provider** modal & **Manual Model** modal (`<dialog>` with dark color scheme & sticky footer).
- **Streaming Drawer & Selected-Text Context Menu**:
  - Live SSE streaming via `onAiStream`, `Offline / Local AI` badge, per-reply provider/model + `Fallback` tags, quick page buttons (`Пересказать`, `Перевести`, `Объяснить`).
  - Page `context-menu` actions for selected text (`Объяснить` / `Перевести` / `Улучшить через VOID AI`) via structured IPC `ui-action`.
- **New Automated Test Suites**: `tools/test-ai-core.js` (13 mock-HTTP unit/integration checks) & `tools/verify-ai-universal.js` (11 Playwright Electron E2E checks + restart persistence).

### Security Hardened
- Fixed Gemini & YouTube Data API v3 key transport: keys are now sent strictly via HTTP headers (`x-goog-api-key` / `X-Goog-Api-Key`) — **never** in URL query strings.
- Sensitive extra headers (`Authorization`, `*key*`, `*token*`, `*secret*`) are automatically split into DPAPI-encrypted `ai-secrets.bin` and excluded from `ai-providers.json`.
- Added `ai-providers.json` and `ai-usage.json` to `.gitignore`.

### Fixed
- Fixed `LocalAIManager.probeServer` / `scanDefaults` returning model objects while `renderAiLocalTab` & `aiConnectLocal` expected strings; added missing `localKind` field to `scanDefaults()`.
- Fixed `error-handler.js` checking `AbortError` before `TimeoutError`; fixed `usage-tracker.js` `reset()` to flush synchronously.
- Fixed `document.onsubmit` in `src/ui.js` so `#aiProvForm` and `#aiModelForm` submissions are not hijacked as URL navigation.
- Fixed `.aiSwitch` checkbox hit-area (`width: 100%; height: 100%`), hero title sync on primary provider change, `VOID AI` drawer header wrapping, `32768 → 32k` formatting, modal focus border, and YouTube key input width.

## [0.7.0-alpha.1 — 11-in-1 Upgrade] — 2026-12-19

### Added
- **VOID AI Assistant (`src/ai.js`, `src/ai-ui.js`)**:
  - Multi-provider architecture: OpenAI, OpenRouter, DeepSeek, Groq, Ollama (local), Anthropic Claude, Google Gemini, Custom HTTPS OpenAI-compatible endpoints.
  - API keys (LLM + optional YouTube Data API v3) encrypted via Electron `safeStorage` (Windows DPAPI) in `userData/ai-secrets.bin` — never stored in `state.json`, renderer memory, or Git.
  - Controlled browser tool execution: `list_tabs`, `open_tab`, `navigate`, `switch_tab`, `close_tab`, `search_web`, `search_youtube` (Data API v3 or public `ytInitialData` Web Search), `open_youtube_video`, `get_page_text` (Readability-cleaned).
  - Confirmation prompts for sensitive/destructive actions (`get_page_text`, `close_tab`), per-tool permission toggles, Stop (`AbortController`), action audit log, and clickable YouTube video result cards.
  - Direct local browser intents work even without an API key (e.g., «Найди видео на YouTube о функциях в JavaScript», «Открой GitHub и найди документацию Electron»).
  - Slide-over `#aiDrawer` integrated cleanly with `layout()` so native `WebContentsView` resizes aside and never overlaps the drawer.
- **12-Section VOID Control Center (`src/center.js`, `src/ui.js`)**:
  - Canonical sections: `Appearance`, `Tabs`, `Bookmarks`, `Workspace`, `Downloads`, `Web Tools`, `Extensions`, `VOID AI`, `Performance`, `Privacy & Security`, `Advanced`, `Sync`.
  - 5 configuration presets: `Minimal`, `Productivity`, `Privacy`, `Developer`, `Custom`.
  - Live conflict detector (e.g., Dark Mode extension + built-in Site Dark Mode, zero-alpha Glass + High Contrast, User Scripts in Privacy preset, RMB-close vs gestures, hotkey conflicts).
  - Category-level reset & rolling backups (up to 5 rotating snapshots in `userData/backups/`).
- **Tab System Enhancements**:
  - Tab style (`standard` / `floating`), customizable `tabRadius`, compact mode, top/bottom strip position (VOID Classic), hide tab search button, hide tab separators.
  - Wheel scroll, RMB-hold wheel switch, double-click close, right-click close, hover tab switch, automatic idle-tab memory saver (`tabAutoSleepMin`) + manual sleep button.
- **Bookmarks & Left-Edge Sidebar**:
  - Auto-hide bar, alignment (`left` / `center` / `right`), icons-only mode, configurable max item width, hide extras, hover folder expansion, open in current vs new tab, left-edge hover `#bmEdgeDrawer`.
- **Web Page Tools & Super Drag & Drop (inlined in `src/media-page.js` for `sandbox: true` compatibility)**:
  - Auto-copy selected text (password inputs strictly excluded), middle-click paste in editable inputs, Alt+click image save.
  - Floating HTML5 video toolbar (speed `0.75×–2×`, PiP, fullscreen, safe direct HTTP(S) download only — no DRM/YouTube cipher bypass).
  - Built-in Dark Mode (intensity slider + host exclusions) and Eye-Care warm overlay (strength slider).
  - Super Drag & Drop (links → background tab, text → search, images → open/save/copy; configurable directions & master toggle; distinct from full mouse gestures).
  - Per-site User CSS (`wc.insertCSS`) and opt-in isolated-world User JS (`userScriptsEnabled`, confirmation prompt).
- **Download Manager (`src/downloader.js`, `src/ui.js`)**:
  - Search/filter downloads, progress bar, auto-rename duplicate filenames (`name (1).ext`), 4 synthesized Web Audio completion sounds (`chime`, `ping`, `soft`, `crystal`), parallel range downloader (`Accept-Ranges: bytes`, 1–8 streams with clean single-stream fallback), safe `execFile` external DM launcher.
- **Hotkeys & Boss Key**:
  - Boss Key (`Ctrl+Shift+B` via `globalShortcut` — hides/restores all VOID windows & mutes/restores audio).
  - Hotkeys for VOID AI (`Ctrl+Shift+I`), Screenshot (`Ctrl+Shift+S`), Space prev/next (`Ctrl+Alt+ArrowLeft/Right`), plus `Alt+` and `F1–F12` support in recorder with conflict checking.
- **Advanced Settings**:
  - Validated safe Chromium Flags & launch args (applied on restart; dangerous flags like `--no-sandbox` / `--disable-web-security` automatically ignored).
  - Honest DirectWrite status readout (Chromium 156 removed `--disable-direct-write`).
- **Android Companion (`android/`)**:
  - Added Picture-in-Picture (`enterPictureInPictureMode` + `onPictureInPictureModeChanged`), `onTrimMemory()` tab/thumbnail memory trimming, tablet adaptive bottom bar width (`screenWidthDp >= 600`), and System/Dark/Light theme selector.

### Changed & Optimized
- **Launch speed**: `launchSplash` disabled by default (`preload="none"`), `adblocker.init()` & `store.init()` parallelized, `preconnect` deferred 250 ms → cold launch ready dropped from `18,290 ms` to **`3,067 ms`** (**6.0× faster**).
- **Main process responsiveness**: `persist()` switched to queued async atomic writes; `Readability.js` cached in memory; `onBeforeRequest` fast-paths `mainFrame`/non-HTTP(S); removed `setInterval(enhanceCws, 1200)` polling in `media-page.js`.
- **Permissions**: Separated camera (`media:video`) and microphone (`media:audio`) permission keys when Chromium provides `mediaTypes`.

### Security Hardened
- Added strict `e.sender` + `e.senderFrame` validation on `popup-close`, `popup-resize`, `popup-action`, `cws-page-install`, `page-tool-ready`, and `page-tool`.
- Replaced `win.webContents.executeJavaScript(...)` in `popup-action` (`editBm`, `extManage`) with structured `win.webContents.send("ui-action", ...)` IPC events.

### Fixed
- Fixed `toElectronAccel` corrupting `CommandOrControl` via unanchored `.replace("Comma", ",")`.
- Fixed sandboxed preload `require("./features-page")` failing silently by inlining Web Tools & Super Drag & Drop inside `src/media-page.js`.
- Fixed `#aiDrawer` YouTube card text overflow, horizontal scrollbar, and input focus rectangle outline.
- Fixed earlier 5 visual bugs (commit `e5e9c75`): Windows 11 Acrylic black panel on `0 → 1` slider jump, Safari `#suggest` pushing `#strip`, tab `×` button box, `#storeBar` overlapping `– □ ×`, and Firefox 1:1 Proton Dark colors.
