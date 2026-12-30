# VOID 2.0 — Rust + Gecko, Phase 01

Статус — IN_PROGRESS. Документ описывает проектное решение, проверенные исходники и открытые условия. Переход движка не выполнен. Electron продолжает обслуживать существующий продукт.

## 1. Аудит существующей архитектуры

Базовый коммит — b3f20771. Исследованы точки входа, зависимости, IPC, хранение, платформенные адаптеры, движки, расширения и workflows. Это архитектурный аудит исходного кода, не полная функциональная или визуальная приёмка всех файлов и ресурсов.

| Область | Фактическая реализация | Следствие |
|---|---|---|
| Desktop | package.json → src/main.js, Electron 45.7.0, BrowserWindow + WebContentsView | Все 11 профилей используют Chromium |
| UI | src/ui.js, ui.html, ui.css, profile-surfaces.js, design-profiles/, popup.* | DOM/CSS тесно связаны с Electron command/state |
| IPC | preload.js → window.void.command → ipcMain в main.js | Контракт нужно отделить от транспорта и авторизовать по отправителю |
| Данные | main.js читает state.json из userData, profile.js нормализует настройки | Сохранить экспорт старой схемы, не открывать профиль Chromium движком Gecko |
| Расширения | store.js, crx.js, extension-integrity.js, electron-chrome-extensions | CRX/CWS не переносится как XPI |
| Приватность | adblock.js, privacy-policy.js и Electron session в main.js | Сетевые hooks переписать под Gecko, списки и исключения переносить отдельно |
| AI | ai-core/, ai-ui.js, ai-voice.js, local-speech.js | Отделить провайдеры от полномочий управления браузером |
| Обновления | update-check.js, update-security.js, update-public-key.pem | Сохранить существующий доверенный публичный ключ |
| Windows | windows-branding.js, services.js, browser-registration.nsh | Electron API заменить платформенным адаптером |
| Android Mobile | MainActivity.kt, VoidRuntime.kt, VoidStore.kt, VoidAddons.kt | GeckoView уже подключён, Kotlin UI сохраняется на этапе миграции |
| Android TV | TvMainActivity.kt и отдельный flavor tv | Отдельный applicationId, фокус и лимиты памяти |
| Gecko Android | app/build.gradle фиксирует 162.0.20261214154921; один GeckoRuntime на процесс | Обновление версии проверять отдельно для ABI и WebExtensions |
| Linux | electron-builder, desktop metadata, ci.yml | Текущая упаковка Electron не является Linux-сборкой Gecko |
| iOS | каталог ios существует | В этом этапе отложен |
| CI/release | ci.yml, release.yml, update-manifest.yml, windows-stage.yml | Mozilla-сборку запускать отдельным ограниченным pipeline |
| Референсы | assets/, research/, docs/, внешний Zen desktop-dev | Графику сохранять, Mozilla chrome API нельзя вставить в Electron DOM |

Внешний C:/Users/albina/Downloads/desktop-dev/desktop-dev содержит Zen frontend и команды surfer/mach. Каталог engine в проверенном пути отсутствует. Это не готовый Gecko SDK и не собранный Firefox. Существующие GECKO_MIGRATION_REPORT.md и docs/ENGINE_ARCHITECTURE_DECISION.md изучены без перезаписи.

Основные архитектурные риски — main.js объединяет состояние, окна, политики и команды; ui.js объединяет панели и настройки; расширения и сеть зависят от Electron. Наличие обработки API в коде не доказывает совместимость реальных сайтов и расширений.

Незавершённые правки widgets.css, widgets.js и test-stage16-widgets.mjs сохранены в рабочем дереве. Они не входят в архитектурный коммит. Неисправность видимости погоды остаётся отдельной незавершённой задачей.

## 2. Реалистичная интеграция Gecko

### Windows и Linux

В проверенных первичных материалах Mozilla не найден поддерживаемый Windows SDK, аналогичный CEF/GeckoView, который можно подключить к Rust через Cargo. Это ограничение исследования, а не утверждение о невозможности любого embedding.

Основной кандидат — отдельно брендированная сборка Firefox из фиксированного Mozilla revision. Сохранить родительский процесс Gecko, Fission, sandbox, compositor и WebExtensions. Системные сервисы VOID писать на Rust и включать через moz.build, XPCOM/FFI в Mozilla build system. Gecko остаётся большим смешанным C++/Rust/JS проектом.

Полностью нативный Windows UI является ОТКРЫТЫМ архитектурным условием. Практичный Firefox frontend использует privileged browser chrome (XHTML/CSS/JS), а не WinUI. Нельзя называть его полностью нативным интерфейсом ОС. Если строго требуется WinUI/нативная оболочка с Gecko content surface, нужен отдельный исследовательский gate по compositor, вводу, IME, accessibility, DPI, fullscreen и sandbox. До его успеха нельзя обещать одновременно этот UI и готовое Windows embedding.

Не применять SetParent к окну установленного Firefox как production embedding. Не использовать WebView2, Tauri default WebView или Chromium как скрытую замену Gecko. WebDriver/BiDi допустим для тестов, но не как привилегированный production IPC.

### Android и Android TV

Развивать существующую GeckoView интеграцию. GeckoRuntime/GeckoSession/GeckoView остаются под управлением Kotlin на UI thread. Rust Core подключать через JNI с типизированными сообщениями; UniFFI рассмотреть после проверки Android lifecycle. GeckoView не является Cargo dependency.

WebExtensionController поддерживает установку XPI с проверкой подписи и запросом разрешений, но Android API и desktop Firefox API не полностью совпадают. Проверять каждый необходимый API, popup, background lifecycle и перезапуск. Не отключать проверку подписи ради совместимости.

## 3. Целевая схема

```mermaid
flowchart TB
  UI["VOID UI: 11 desktop layouts / Kotlin Mobile / TV focus UI"]
  CORE["VOID Core Rust: application state, profiles, commands"]
  PLATFORM["Windows / Linux / Android adapters"]
  STORE["VOID data repository and migrations"]
  ENGINE["Engine adapter: pinned desktop Gecko / GeckoView"]
  PARENT["Gecko parent: network, permissions, extension host"]
  CONTENT["Gecko sandboxed site processes"]
  UI --> CORE
  CORE --> PLATFORM
  CORE --> STORE
  CORE --> ENGINE
  ENGINE --> PARENT
  PARENT --> CONTENT
```

Core владеет логическими окнами/вкладками и пользовательскими настройками. Gecko владеет процессами контента, cookies, origin storage, сертификатами, compositor, сетевым стеком и исполнением JavaScript. Не создавать параллельный менеджер контентных процессов и вторую cookie database.

History/bookmarks обслуживаются Repository trait. Desktop adapter использует Places, Android — существующее хранилище с последующей версионной миграцией. Один авторитетный источник на каждую платформу. Rust задаёт политику, не пишет напрямую в живые базы Gecko. Инкогнито исключается из истории, долговременных сессий, логов AI и экспорта.

## 4. Rust workspace

Предлагаемая структура, кроме gecko-probe ещё не созданная.

```text
void2/
  Cargo.toml
  crates/
    gecko-probe/          внешний smoke probe реального Gecko
    void-core/            IDs, state machine, commands, capabilities
    void-storage/         repository traits, import transactions
    void-engine-api/      async navigation/events/versioned contract
    void-gecko-desktop/   integration built with mach/moz.build
    void-geckoview/       JNI boundary, Kotlin owns sessions
    void-extensions/      policy, permissions, lifecycle
    void-platform/       key storage, files, shell, notifications
    void-update/         manifest verification and staged activation
  gecko-patches/          reviewed patches against pinned revision
  ui/                    future desktop chrome and native gate
```

Библиотеки-кандидаты, версии выбираются после toolchain gate — serde для данных, thiserror для ошибок, tracing с редактированием секретов, rusqlite только для собственных баз, windows для Win32/DPAPI, jni для Android. Tokio только в отдельных сервисах, не второй event loop поверх Gecko main thread. Mozilla xpcom/nsstring/moz_task использовать внутри дерева Mozilla. Подпись проверять поддерживаемой библиотекой Ed25519, сохранив текущий формат и тестовые векторы. Сторонние зависимости требуют license и advisory проверки перед добавлением.

## 5. Совместимость и перенос

| Старые компоненты | Новый модуль | Способ и критерий |
|---|---|---|
| main.js окна/вкладки, profile.js | core + engine-api | Стабильные IDs, navigate/back/reload/close/restore, отдельные private contexts |
| state.json, VoidStore.kt | storage | Read-only импорт копии, schemaVersion, транзакция, повторный импорт без дублей |
| design-profiles/, popup.*, icons | UI | Все 11 компоновок сохраняются как acceptance references; DOM logic адаптируется |
| store.js, crx*, VoidAddons.kt | extensions + Gecko controller | Signed Firefox XPI; CWS версии переустановить из AMO по согласию |
| downloader.js, VoidDownloads.kt | core downloads + platform | Gecko transfer lifecycle, resume только если сервер поддерживает |
| privacy-policy.js, adblock.js | engine policy + extensions | Реальные сетевые проверки, site exceptions, счётчики событий |
| media.js, media-page.js | engine media + platform media keys | Несколько источников, pause persistence, fullscreen и DRM отдельными тестами |
| importer.js, password-vault.js | storage + credential adapter | DPAPI/Keystore, интерактивное согласие, без plaintext в логах |
| services.js, windows-branding.js | platform | Acrylic, DPI, registry, shortcuts, system browser registration |
| ai-core/, speech | AI service + scoped commands | Сохранить провайдеров, consent для аудио/страницы, подтверждение важных действий |
| widgets.js, widget-state.js | UI widgets + core timer state | Сохранить пользовательские настройки, таймер не зависит от открытой панели |
| update-security.js | update | Совместимость подписанного manifest, SHA-256, staged install, rollback |
| Electron private session | Gecko private browsing/session contexts | Не переносить cookies инкогнито, проверить закрытие и очистку |
| Electron partition persistent | Gecko profile | Cookies/login storage не бинарно совместимы; повторный вход или отдельный поддерживаемый импорт |

Не переносить Chromium cookies/IndexedDB, CRX и extension storage простым копированием. Для неизвестных настроек сохранить исходный экспорт и предупреждение о непереносимом поле. Пароли импортировать только через контролируемую процедуру, не помещать их в общий JSON.

## 6. Модульные обновления и безопасность

Версионировать core API, engine adapter API, UI schema и extension policy отдельно, но публиковать только проверенный совместимый набор. Обновлять Gecko как целый engine bundle с совместимым adapter, не заменять произвольную DLL. Gecko ABI и внутренние XPCOM интерфейсы требуют rebuild/retest при обновлении. UI можно обновлять независимо только в пределах contract compatibility, с подписью и CSP. Расширения обновляются механизмами Gecko.

Production IPC — закрытый список типизированных команд, session/window/tab ownership, request ID, deadline, ограничения размера и частоты. Привилегированные команды не доступны из web principal. При отдельном Rust service использовать inherited pipes или ACL-защищённый канал с привязкой к процессу, без публичного TCP listener. Проверять все длины/enum/URL по обе стороны FFI, ловить panic на границе Rust, исключить unwind через C ABI. Канал WebExtension native messaging не даёт общего доступа к shell.

Сохранять Fission и sandbox. Не отключать TLS, process isolation или подпись XPI. Watchdog отслеживает зависание через асинхронный heartbeat, не убивает весь браузер из-за одной вкладки. Сон вкладок исключает аудио, загрузки, WebRTC и несохранённые формы по доступным engine signals. Метрики — actual working set/PSS и CPU отдельно для UI/core/engine, на одинаковом workload, без обещания фиксированных 200 MB.

## 7. Сборка, распространение, лицензии

Windows Firefox требует MozillaBuild и Mozilla toolchain, mach/mozconfig; обычный cargo build не собирает Firefox. Linux имеет собственный mach build. Android использует Maven GeckoView AAR; собственная GeckoView сборка на Windows не является поддерживаемым Mozilla маршрутом, при необходимости использовать Linux builder.

MPL 2.0 требует доступности соответствующих исходников покрытых файлов и сохранения notices. Для изменённого Firefox использовать VOID branding и проверить trademark policy. Проверить лицензии всех ресурсов Zen, компонентов и bundled addons отдельно. DRM/Widevine, codecs, Safe Browsing, API keys и сервисы Mozilla не считаются автоматически доступными форку. Наличие Gecko не даёт права на чужие сервисные credentials.

Обновление безопасности — закреплённый revision и контроль upstream advisories, patch queue, автоматические regression tests, отдельный release channel. Нельзя обещать нулевой бюджет полной Mozilla CI без замера диска/времени и лимитов runner. Автоматический production release в Phase 01 не запускается.

## 8. Этапы и критерии

1. **Phase 01 / исследование.** Документ, карта переноса, isolated probe, отчёт среды. Не считать desktop integration готовой.
2. **Toolchain gate.** Rust build проходит, clean Mozilla build pinned revision воспроизводится, revision/toolchain записаны. Пока revision не выбран — запрещено утверждать воспроизводимость engine build.
3. **Desktop engine gate.** Собственный VOID executable из Gecko source, отдельный профиль, HTTPS, JS, tabs, restart, signed XPI, hardware rendering, sandbox. Stock Firefox probe не заменяет этот gate.
4. **Native UI gate.** Выбор между privileged Gecko chrome и строгим native surface подтверждён экспериментом с DPI/IME/accessibility. При отказе native surface прямо согласовать изменение UI требования.
5. **Core extraction.** Типизированные команды Rust реально обслуживают окна/вкладки/настройки; тесты crash isolation и отказов IPC.
6. **Data migration.** Копии профилей, counts истории/закладок, private exclusion, credential consent, rollback в старое приложение без изменения старых данных.
7. **Feature parity.** 11 профилей, меню, медиа, AI, расширения, permissions, downloads — самостоятельные функциональные/визуальные тесты.
8. **Android/TV.** Rust JNI на существующих GeckoView flavors, lifecycle/background/remote navigation, замеры 1–2 GB TV.
9. **Release gate.** Windows/Linux installer, Android signed APK, staged update/failure/rollback, license source bundle, performance report. iOS вне этапа.

## 9. Технический прототип и фактические ограничения

void2/crates/gecko-probe содержит исполняемую Rust-программу без внешних dependencies. Она запускает указанный реальный Firefox/Gecko executable с headless, новым отдельным профилем, локальной HTML/JS fixture и проверяет PNG header/dimensions. Отказывает при существующей output directory и ограничивает ожидание 60 секундами. Картинку нужно открыть и проверить текст VOID Gecko: 42. Это эксперимент process launch/render, не embedding, не native UI и не завершённый браузер.

На проверенной машине cargo/rustc не найдены в PATH и стандартном пользовательском .cargo/bin. Firefox в стандартном Program Files отсутствует. Gecko source engine во внешней папке Zen не найден. Поэтому Rust-компиляция и запуск Gecko здесь пока НЕ проверены. Отсутствие runtime должно приводить к ошибке, не к фиктивному успешному результату.

После установки Rust MSVC toolchain и получения доверенного Gecko executable выполнить в PowerShell из корня проекта
```powershell
$env:VOID_GECKO_BINARY = (Resolve-Path 'PATH-TO-TRUSTED-GECKO-EXE').Path
$env:VOID_PROBE_ROOT = Join-Path (Resolve-Path '.tools').Path ('gecko-probe-' + [guid]::NewGuid())
cargo run --manifest-path void2/Cargo.toml -p void-gecko-probe
```

Следующий обязательный эксперимент — собственная pinned Firefox source build и Rust XPCOM component. Не переписывать существующее приложение до прохождения desktop engine gate. Незавершённая погода не считается исправленной этим архитектурным этапом.

## 10. Первичные источники

- [Gecko overview и границы компонентов](https://source.firefox.dev/docs/overview/gecko.html)
- [Firefox Windows build](https://source.firefox.dev/docs/setup/windows_build.html)
- [Build configuration](https://source.firefox.dev/docs/setup/configuring_build_options.html)
- [Rust XPCOM](https://firefox-source-docs.mozilla.org/writing-rust-code/xpcom.html)
- [Rust tests внутри Mozilla build](https://source.firefox.dev/docs/testing-rust-code/index.html)
- [GeckoView WebExtensions](https://source.firefox.dev/docs/mobile/android/geckoview/consumer/web-extensions.html)
- [WebExtensionController API, current development channel](https://mozilla.github.io/geckoview/javadoc/mozilla-central/org/mozilla/geckoview/WebExtensionController.html)
- [GeckoView source build prerequisites](https://github.com/mozilla-firefox/firefox/blob/main/mobile/android/docs/geckoview/contributor/for-gecko-engineers.md)
- [Remote Agent security](https://source.firefox.dev/docs/remote/Security.html)
- [MPL FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)
- [Mozilla trademark distribution policy](https://www.mozilla.org/en-US/foundation/trademarks/distribution-policy/)

Документация текущего GeckoView development channel не доказывает наличие каждого API в закреплённом AAR. Проверка должна выполняться против его точной версии.

## 11. Результат эксперимента на Windows runner

- [Первый запуск](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52756919274) — cargo check и компиляция прошли; PNG не создан. Исправлены verbatim Windows paths и file URL тестовой страницы.
- [Повторный запуск](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52757299355) — SUCCESS на коммите 6567fb93. Rust скомпилирован, официальный Mozilla installer прошёл Authenticode validation, Gecko создал PNG 800×600.
- Снимок скачан из artifact VOID-2-Phase-01-Gecko-probe и открыт локально. Видно «VOID Gecko: 42», что подтверждает HTML/CSS rendering и исполнение JavaScript fixture.
- Локальная копия доказательства — .tools/void2-probe-evidence/gecko.png. Это генерируемый файл, в Git не включён.
- CI использует latest Firefox только для разведочного эксперимента и записывает binary version/SHA-256 в лог. Такой эксперимент не является reproducible pinned engine build.
- Подтверждён только внешний process/render probe. Встраивание Gecko, Rust XPCOM в собственной Mozilla-сборке, native surface, private sessions и XPI в VOID на Windows не проверены. Phase 01 остаётся исследовательским этапом, desktop engine gate не пройден.
