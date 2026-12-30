# VOID Smart Tools — Phase 03

Статус — IN_PROGRESS. Созданы исполняемые модули для целевого Gecko и Rust native host. Это ещё не интеграция в текущий Electron frontend VOID. Не считать 15 инструментов готовыми по наличию настроек.

Последняя проверенная сборка — `ee1647be681051229a85d113a8d998fca8069671`, ветка `codex/void2-smart-tools`, приложение `0.8.0-alpha.2`, XPI `0.1.0`. [Actions 52784484244 — SUCCESS](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52784484244). Windows installer, Firefox/native messaging и Linux QR/OCR jobs прошли. Новая проверка подтверждает видимость окна обучения до вмешательства теста.

## Готовые файлы текущего проверенного блока

| Файл | Размер в байтах | Локальный путь |
|---|---:|---|
| Windows NSIS installer | 293661830 | `.tools/phase03-ee1647be/windows/VOID-Browser-Setup.exe` |
| Windows portable | 584598740 | `.tools/phase03-ee1647be/windows/VOID-Browser-Portable.exe` |
| Rust native host | 1721344 | `.tools/phase03-ee1647be/prototype/void2/target/release/void-smart-tools-host.exe` |
| Firefox developer XPI | 38817 | `.tools/phase03-ee1647be/prototype/.tools/void-smart-tools.xpi` |

[Windows EXE artifact](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52784484244/artifacts/18255750897), [Rust/XPI/OCR prototype artifact](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52784484244/artifacts/18255450687), [Firefox evidence](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52784484244/artifacts/18253898557).

Артефакты скачаны, общий SHA-256 проверен по GitHub metadata. Оба EXE отдельно сверены с SHA-256 файлами из CI, проверены PE headers и целостность NSIS. Установка, запуск, навигация, вкладки, AI panel, restart persistence, обновление и удаление проверены на одноразовом Windows runner. Profile sentinel сохранён. Локальный запуск неизменённого portable ee1647be в свежей отдельной папке прошёл — настоящий HWND появился, профиль создан, тестовый процесс закрыт. Реальные пользовательские профили не использовались.

Локальные receipts — `.tools/phase03-ee1647be/verification.json`, `portable-smoke.json`, `native-local.json`, `SHA256SUMS.txt`. Снимки обычного и узкого Smart Tools UI из финального Firefox run скачаны и просмотрены. Production GitHub Release не создан.

## Архитектура

- src/smart-tools/firefox — единый WebExtension, MV2 event page, все 15 модулей выключены по умолчанию.
- Системные QR/OCR операции — void2/crates/smart-tools-host в существующем Rust workspace.
- Участие страницы — Firefox isolated content scripts, только после activeTab/user action или явного разрешения origin. Удаление listeners/styles при отключении.
- Native host принимает только framed JSON с whitelist операций. Нет произвольных команд ОС, путей или сетевых запросов. Лимит сообщения 8 MiB, изображения до 4096×4096/16 MP, один запрос на процесс.
- OCR вызывает локальный Tesseract с whitelist eng/rus/ukr и timeout 30 секунд. PNG передаётся через stdin, результат читается через stdout, временные изображения и текстовые файлы не создаются. Windows binary и три модели теперь упакованы рядом с host в prototype artifact. Без runtime переключатель OCR не включается.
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
| Auto Privacy Cleaner | browser.alarms, browsingData для истории/кэша/форм, адресный cookies.remove | Явное согласие; cookies только разрешённых сайтов в обычных stores и containers, private cookies исключены. До 2000 cookies/store за запуск |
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

Разрешения сайта предоставляются явно через optional host permissions. По умолчанию нет all_urls. browser.permissions.onRemoved очищает уже подключённые модули для отозванного origin. Отдельные downloads/bookmarks/browsingData/nativeMessaging permissions запрашиваются при включении соответствующего инструмента. Media Catcher запрашивает cookies permission для определения cookieStoreId исходной вкладки, не читает содержимое cookies. Auto Privacy Cleaner запрашивает cookies permission только при выборе очистки cookies, без обязательного all_urls.

Очистка данных требует подтверждения. Не показывать blocked counts или OCR confidence без фактических событий. Private страницы не сохраняются в собственную историю инструментов. Доступ расширения к инкогнито требует отдельного разрешения Firefox пользователя.

## Проверки

- tools/test-smart-host.py — настоящий Rust native framing, QR roundtrip, invalid inputs, локальные OCR fixtures на eng/rus/ukr.
- tools/test-smart-tools-gecko.mjs — WebDriver/официальный Firefox, temporary test addon, native messaging, DOM fixtures и очистка модулей.
- tools/register-smart-tools-host.ps1 создаёт manifest. Registry HKCU меняется только при явном -Register; существующая регистрация не перезаписывается.
- Gecko fixture добавляет собственные разрешения в отдельную тестовую копию addon, не расширяет production manifest. google.test принудительно разрешается в localhost только в тестовом Firefox профиле.
- CI stage 303 собирает Windows installer/portable существующего приложения и отдельные native host/XPI prototype artifacts. Новый installer содержит файлы модулей в src, но НЕ означает автоматическую работоспособность Firefox APIs в Electron.
- XPI пока unsigned, предназначен для временной developer установки. Подпись не отключается. Production embedding/installation возможны только после настоящего Gecko runtime integration.

Подтверждён Linux native тест в [Actions 52777051713](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52777051713), исходники 92a77f99. Настоящий Rust host выполнил QR roundtrip, отклонил неизвестную операцию и повреждённое изображение, распознал HELLO VOID, ПРИВЕТ МИР и ПРИВІТ СВІТ через локальный Tesseract. Проверен вариант без временных OCR файлов.

Одиночные измерения этого runner, без сравнения с другими браузерами

| Операция | Время, мс | CPU дочерних процессов, мс |
|---|---:|---:|
| QR encode | 1,84 | 1,55 |
| QR decode | 9,76 | 9,49 |
| OCR eng | 203,82 | 114,51 |
| OCR rus | 53,11 | 46,86 |
| OCR ukr | 53,05 | 46,74 |

Максимальный ru_maxrss дочерних процессов за серию 36 284 KiB. Это cumulative high-water, не PSS всего Firefox и не отдельная RAM каждого модуля. Длительное профилирование UI и idle CPU не выполнено.

Firefox 162.0.2 уже выполнил DOM media detection, Search Filter, Font Control, ввод Quick Text настоящими WebDriver keystrokes, Cookie Cleaner с подтверждением, Image Preview с очисткой, Area Zoom после настоящего mouse drag, Bookmark Dividers и native QR encode/decode. Подписанный uBlock Origin 1.78.2 установлен рядом в тестовом профиле. Установка расширения не доказывает отсутствие любых конфликтов его фильтрации со всеми инструментами.

Полная текущая серия Firefox прошла в [Actions 52778171116](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52778171116), исходники df7e2264. Дополнительно подтверждены QR из видеокадра, контейнерный Font Control, изоляция container cookies, отсутствие cookies при Link Preview, приватные Media Catcher и Smart New Tab, отсутствие сохранения приватных заметок, создание/снятие privacy alarm, реальное удаление тестового cookie, очистка Font Control после отключения, настоящий Alt+drag назад, 15 секций настроек и восстановление заметки при открытии новой вкладки.

Исправлена реальная ошибка обработки сообщений. Собственные moz-extension страницы, открытые вкладкой, больше не ошибочно попадают в ветку сообщений content script. Проверка sender.id и собственного URL сохранена; HTTP(S) страницы не получают привилегии настроек.

Непройденный тест QR-видеокадра в 92a77f99 зафиксировал запрет чтения canvas другого источника. В df7e2264 используется собственное same-origin тестовое изображение и настоящий canvas.captureStream/video frame. Защита CORS не отключается.

Wikipedia загрузилась, Media Catcher обнаружил один ресурс, Font Control применён. YouTube загрузился, однако Shorts в DOM не обнаружены. Это не успешное подтверждение скрытия естественной Shorts выдачи. В следующую серию добавлены отдельная проверка синтетического Shorts элемента, его восстановления при отключении, автоочистка по событию alarm и повторное открытие заметок после input handler. Синтетический элемент не выдаётся за настоящий блок Shorts.

Снимки options и newtab из df7e2264 скачаны и просмотрены. По ним исправлены короткое поисковое поле, тесные отступы и слипшиеся кнопки. Добавлена проверка переполнения и отдельные снимки узкого окна.

WebDriver не получает доступ к privileged DOM страницы расширения. Диагностика приватных заметок добавляется только в временную копию XPI и вызывает реальный input handler с синтетическим событием. Её нельзя выдавать за тест настоящего набора текста человеком. UI screenshot использует официальный [tabs.captureVisibleTab](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/captureVisibleTab), с разрешением только в тестовом manifest. Production manifest не получает all_urls или диагностические scripts.

Обязательные открытые проверки — реальные пользовательские сценарии каждого инструмента на нескольких сайтах, полный перезапуск Firefox, отзыв разрешений, все 11 VOID интерфейсов, длительные ресурсные замеры и installer lifecycle native host. Не заявлять Phase 03 завершённым.

## Что не входит в подтверждённый результат

- Desktop Gecko embedding не реализован. Текущий Windows EXE запускает прежнее Electron приложение, сохраняет его функции и содержит исходные файлы инструментов. Он не исполняет Firefox bundle автоматически.
- Работоспособный прототип поставляется отдельно как Rust native host и временно устанавливаемый developer XPI. XPI не подписан для постоянной production установки.
- Windows prototype artifact теперь готовится с Tesseract 5.5.6 и закреплёнными eng/rus/ukr моделями. Скрипт `tools/prepare-smart-ocr-windows.ps1` проверяет SHA-256 и извлекает официальный installer через 7-Zip, не запускает установку, не меняет Registry/PATH и отказывается перезаписывать существующий output. Это не включение OCR в основной Electron installer.
- Native host регистрация проверена на одноразовом runner. Полная установка/обновление/удаление native host пользовательским установщиком ещё не реализованы.
- Нет объективного замера idle CPU и RAM каждого из 15 инструментов во всех сочетаниях. Нет утверждения о полной совместимости со всеми Firefox расширениями.
- Поддержка GeckoView/Android Containers и конкретных private API требует отдельного адаптера и проверки на устройстве. Успех desktop Firefox не означает автоматическую готовность Android.

## Дополнительный проверенный блок

[Actions 52779340843](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52779340843), исходники 8ac9b31c — расширенные Firefox и Linux проверки прошли. Проверены запрет чтения настроек со стороны HTTP(S) страницы, выделение результатов, реальная очистка cookies по событию alarm, синтетическое скрытие Shorts на origin YouTube и восстановление после отключения, autosave заметок через input handler и повторное открытие, отсутствие горизонтального переполнения options/newtab. Запрошено окно 420 px, Firefox ограничил фактический viewport до 500 px; проверка и просмотр снимков относятся именно к 500 px. Снимки обычного и узкого окна скачаны и просмотрены.

Локально на Windows проверен Rust host из df7e2264 с извлечённым Tesseract 5.5.6. Настоящие результаты OCR — HELLO VOID, ПРИВЕТ МИР и ПРИВІТ СВІТ. Одиночные wall times 244/139/137 мс соответственно. Это тестовые растровые изображения, не оценка точности для произвольных фотографий. Пользовательские изображения не передавались в сеть. Регистрация host на пользовательском ПК не выполнялась.

Runtime взят из [официального Tesseract 5.5.6](https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.6), installer SHA-256 `094084a2c183be3b2d834ae5e15a942ebb85695ea164b1364e50d650c931d7e8`. Модели закреплены на tessdata_fast commit `88169441a5a6de8aa40939d709b3db1ab4270774`, у каждой свой SHA-256. В artifact сохраняются AUTHORS, LICENSE, README, SBOM, модельная LICENSE и ссылки на исходники. Installer upstream не подписан, проверка SHA-256 не выдаётся за цифровую подпись. Перед production распространением требуется завершить проверку обязательств всех зависимостей.

Rust Windows вызов указывает свой `--tessdata-dir`, чтобы переменная TESSDATA_PREFIX пользователя не подменяла закреплённые модели. Финальный Windows Firefox прогон проверил OCR трёх языков через native messaging. В ee1647be получены HELLO VOID, ПРИВЕТ МИР и ПРИВІТ СВІТ за 178/101/103 мс соответственно. Тот же скачанный native EXE локально распознал три фразы за 215/113/114 мс. Это одиночные wall times в разных условиях, сравнение скорости между средами не проводится.

## Контекст скачивания и безопасная очистка cookies

Скачивание Media Catcher перенесено в background. Перед загрузкой повторно проверяется, что URL всё ещё обнаруживается на исходной странице. Firefox download получает её настоящий cookieStoreId и incognito flag. При отсутствии контекста загрузка отклоняется, переход к обычной сессии не допускается. Сохранение файла по-прежнему требует пользовательского действия и системного выбора пути.

Массовый `browsingData.remove({cookies:true})` заменён адресным cookies API. [Mozilla предупреждает](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/browsingData/removeCookies), что массовая операция способна очищать localStorage других расширений. Новый вариант удаляет только доступные по предоставленным host permissions cookies, сохраняет partitionKey/firstPartyDomain и пропускает firefox-private. История, кэш и формы остаются глобальными категориями и отдельно описаны в подтверждении. При большом количестве cookies выполняется до 2000 удалений на store за запуск; UI показывает фактический счётчик и ограничение, остаток обрабатывается в следующий запуск.

Настоящие HTTP download тесты контейнерных и приватных cookies прошли в 249621f0 и повторно в ee1647be. Сохранение extension localStorage canary и приватного cookie после auto cleanup тоже подтверждено.

## Проверка готовых EXE и найденная регрессия первого запуска

Actions 52781633940, исходники 249621f0 — Firefox, Linux native и Windows installer jobs прошли. Подтверждены скачивание с cookies контейнера и приватной вкладки, сохранение приватных cookies и extension localStorage при очистке, Windows OCR eng/rus/ukr. Артефакты скачаны и их SHA-256 сверены с GitHub. Основной EXE, извлечённый из portable, исследован в отдельном тестовом профиле.

Обычный локальный запуск portable обнаружил регрессию Phase 02. Новый профиль имеет welcomed=false. В render() ветка onboarding вызывала welcome() и делала return до signalStartupPaint(), поэтому главное окно оставалось скрытым. Это не проблема Gecko и не ошибка Smart Tools. Исправление добавляет настоящий paint handshake перед выходом из этой ветки, без таймеров, отключения защиты или показа пустого окна.

tools/test-stage9-packaged.mjs теперь проверяет видимость настоящего ui.html окна до программного пропуска обучения. Старый тест нажимал skip через API скрытой страницы и мог маскировать эту регрессию. Сборка 249621f0 не считается успешно запущенной portable на локальном ПК. Исправленная ee1647be прошла новый CI тест и обычный локальный portable запуск с новым профилем.

## Первичные API источники

- [Firefox scripting permissions и isolated execution](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/executeScript)
- [Containers/cookieStoreId](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities)
- [Локальные OCR файлы, без CDN по умолчанию в выбранной реализации](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md)

Tesseract.js исследован как WASM вариант; текущий прототип использует native Tesseract под контролем Rust. Его скрытая загрузка языков из CDN не применяется.
