# VOID Smart Tools — Phase 03

Статус — IN_PROGRESS. Созданы исполняемые модули для целевого Gecko и Rust native host. Это ещё не интеграция в текущий Electron frontend VOID. Не считать 15 инструментов готовыми по наличию настроек.

## Архитектура

- src/smart-tools/firefox — единый WebExtension, MV2 event page, все 15 модулей выключены по умолчанию.
- Системные QR/OCR операции — void2/crates/smart-tools-host в существующем Rust workspace.
- Участие страницы — Firefox isolated content scripts, только после activeTab/user action или явного разрешения origin. Удаление listeners/styles при отключении.
- Native host принимает только framed JSON с whitelist операций. Нет произвольных команд ОС, путей или сетевых запросов. Лимит сообщения 8 MiB, изображения до 4096×4096/16 MP, один запрос на процесс.
- OCR вызывает локальный Tesseract с whitelist eng/rus/ukr, timeout 30 секунд и собственным временным каталогом. Windows binary ожидается рядом с host в ocr/tesseract.exe; модели должны быть установлены отдельно. Без runtime переключатель OCR не включается.
- QR использует локальные Rust qrcode/rqrr. Генерация SVG и чтение PNG/JPEG. Никакого внешнего QR API.
- Clipboard/DOM text выводятся как текст, не исполняемый HTML. Предпросмотр ссылок проходит credentials:omit/cache:no-store/redirect:error, затем показывается в sandbox iframe без scripts/network.
- Существующие Electron QR, виджеты, downloads, настройки и расширения не заменены. Их поддерживаемый перенос в Gecko остаётся отдельной интеграционной зависимостью.

## Реализация модулей

| Модуль | Реальная операция | Ограничения/проверка |
|---|---|---|
| Media Catcher | DOM currentSrc video/audio/img, фильтр, открыть/скачать через browser.downloads | Только прямые HTTP(S). Нет DRM decrypt, manifest assembly, blob stream extraction |
| Search Filter | Domain matches на Google/Bing/DDG, собственные CSS markers + bounded MutationObserver | Только известные result containers, не гарантия всех вариантов поисковой выдачи |
| Cookie Cleaner | Exact-label reject-only поиск + явный confirm | Не принимает cookies автоматически и не скрывает баннер вместо решения |
| QR Studio | Rust QR encode/decode, PNG/JPEG file/video canvas input | Требуется зарегистрированный native host, видеокадр только с соблюдением CORS/DRM |
| Auto Privacy Cleaner | browser.alarms + browsingData выбранных категорий | Явное согласие; глобальный обычный профиль, включая containers. Не отдельная очистка одного контейнера |
| YouTube Focus | CSS для Shorts/reels и navigation entries | DOM YouTube изменчив, полноценная live проверка обязательна |
| Image Preview | pointerover delay, overlay для текущего загруженного image URL | Не угадывает закрытые оригиналы, отключение очищает timers/listeners |
| Mouse Gestures | Alt + left drag, back/forward/reload | Только trusted pointer events для навигации. Отдельная проверка с другими gesture addons требуется |
| Smart OCR | Rust → локальный Tesseract, eng/rus/ukr | Runtime/models не включены в текущий Windows browser installer |
| Quick Text | Trusted input, trigger+space, plain setRangeText/InputEvent | Text/search/textarea, не password/OTP/credit-card; contentEditable пока не поддержан |
| Smart New Tab | Apps, bookmarks, notes, clock, search; optional tabs.onCreated redirect | Не использует постоянный chrome_url_overrides. Private notes не сохраняются; private redirect выключен |
| Bookmark Dividers | Firefox bookmarks.create type:separator в toolbar | Не переносится напрямую в Chromium/Electron bookmarks implementation |
| Area Zoom | Выбор области → локальный captureVisibleTab → crop canvas | Активная вкладка, нет передачи изображения серверу; screenshot нельзя получить без browser permissions |
| Link Preview | Anonymous HTML fetch, bounded text extract, sandbox srcdoc | Текстовый preview, без JS/ресурсов/авторизации/redirect. Auth-only сайты возвращают ошибку |
| Font Control | Выбранный локальный font-family с reversible style | Может конфликтовать с другими font/style overrides; требуются live CSP/compatibility tests |

## Настройки и доступ

Отдельная options page VOID Smart Tools, панели действий, toggles, индивидуальные параметры и browser.commands shortcuts. Неназначенные сочетания не перехватываются. QR/OCR/media/link commands открывают панель инструмента. Один browser action и одно submenu в контекстном меню.

Разрешения сайта предоставляются явно через optional host permissions. По умолчанию нет all_urls. browser.permissions.onRemoved очищает уже подключённые модули для отозванного origin. Отдельные downloads/bookmarks/browsingData/nativeMessaging permissions запрашиваются при включении соответствующего инструмента.

Очистка данных требует подтверждения. Не показывать blocked counts или OCR confidence без фактических событий. Private страницы не сохраняются в собственную историю инструментов. Доступ расширения к инкогнито требует отдельного разрешения Firefox пользователя.

## Проверки

- tools/test-smart-host.py — настоящий Rust native framing, QR roundtrip, invalid inputs, локальные OCR fixtures на eng/rus/ukr.
- tools/test-smart-tools-gecko.mjs — WebDriver/официальный Firefox, temporary test addon, native messaging, DOM fixtures и очистка модулей.
- tools/register-smart-tools-host.ps1 создаёт manifest. Registry HKCU меняется только при явном -Register; существующая регистрация не перезаписывается.
- Gecko fixture добавляет собственные разрешения в отдельную тестовую копию addon, не расширяет production manifest. google.test принудительно разрешается в localhost только в тестовом Firefox профиле.
- CI stage 303 собирает Windows installer/portable существующего приложения и отдельные native host/XPI prototype artifacts. Новый installer содержит файлы модулей в src, но НЕ означает автоматическую работоспособность Firefox APIs в Electron.
- XPI пока unsigned, предназначен для временной developer установки. Подпись не отключается. Production embedding/installation возможны только после настоящего Gecko runtime integration.

До выполнения тестов результаты не отмечаются успешными. Обязательные открытые проверки — настоящие сайты, real gesture/screenshot input, private mode, контейнеры, соседние расширения, все 11 VOID интерфейсов, ресурсные замеры и installer lifecycle native host. Не заявлять Phase 03 завершённым.

## Первичные API источники

- [Firefox scripting permissions и isolated execution](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript)
- [Containers/cookieStoreId](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities)
- [Локальные OCR файлы, без CDN по умолчанию в выбранной реализации](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md)

Tesseract.js исследован как WASM вариант; текущий прототип использует native Tesseract под контролем Rust. Его скрытая загрузка языков из CDN не применяется.
