# VOID Browser — Changelog (`VOID_CHANGELOG.md`)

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
