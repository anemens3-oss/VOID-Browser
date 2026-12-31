# P · A · E · S — Phase 05

Статус **IN_PROGRESS**. Это первый проверяемый блок ребрендинга/UI/сетевой приватности, а не заявление о готовой защите уровня Brave. Основной desktop всё ещё Electron; существующие Rust/Gecko Containers и Smart Tools остаются отдельными проверяемыми компонентами.

## Что изменено

- Новый словесный знак P · A · E · S и SVG-монограмма P. PNG/многоразмерный ICO воспроизводятся `tools/build-paes-icons.ps1`. Обновлены UI, AI, меню, onboarding, системные уведомления, product metadata, EXE/installer configuration и Gecko component names.
- Убраны выбор четырёх старых логотипов и проигрыватель startup videos. Старые логотипные media исключены из Windows distribution. Исторические исходные файлы пока сохранены на диске для совместимости старых тестов; их полная архивация ещё не выполнена. Старый ролик при запуске не используется и не заменён новым.
- Сохранены appId, extension/native IDs, ключи подписи, backup format `VOID-1`, каталоги `VOID Browser`/`VOID Profile` и namespace настроек. Это внутренние совместимые идентификаторы; их переименование потеряло бы пользовательские данные. Новые EXE называются PAES, а update verifier принимает только два явно разрешённых имени установщика (новое и прежнее) с прежней проверкой Ed25519/SHA-256 и фиксированным origin.
- `paes-premium.css`: spacing 4/8/12/16/24/32, контролы 32–34 px, радиусы 6/8/12, focus-visible, контраст disabled и размеры SVG. Сохранены индивидуальные layouts 11 профилей. Виджеты получили единые заголовки, значения с tabular numbers, кнопки и поля; плотные 3px controls убраны. Существующие незакоммиченные widget changes не перезаписывались.
- Исправлено ложное предупреждение о конфликте hotkeys: несколько пустых назначений больше не считаются дубликатами.
- После проверки включены ранее сохранённые правки widget pagination: страницы по две/одной карточке, погода на первой странице. Добавлена минимальная читаемая ширина карточек, рабочее закрытие/повторное открытие и непрозрачный фон явно открытой панели, если свободный угол отсутствует. Widgets не двигают основной layout и не получают scrollbar. Все 11 профилей прошли borderless/no-scroll тест. Минимальный размер окна приложения остаётся 790×520; размеры ниже этого не заявляются проверенными.
- Electron обновлён с 45.7.0 до закреплённого 45.8.3, текущего stable patch по npm. [Release notes](https://github.com/electron/electron/releases/tag/v45.8.3) включают Windows input fix, исправление выхода protocol source за root и upstream Chromium backports. Это не доказательство отсутствия всех уязвимостей; числовые CVE-утверждения QA CLI не используются без отдельной проверки. Финальная сборка проверяется на новой версии; прежние локальные результаты относятся к 45.7.0.

## Motion и Eco Mode

Контекстные переходы — 120/180 ms, opacity/transform или изменение цвета, без анимации геометрии соседей. Eco Mode — отдельная сохраняемая настройка: CSS transition/animation отключаются, включая pseudo-elements; выполняющиеся WAAPI/CSS effects завершаются/отменяются, JS smooth wheel RAF отменяется и больше не запускается. Отключена декоративная speech waveform при Eco/reduced-motion; распознавание не отключается. Layout RAF для корректного позиционирования не является декоративной анимацией и сохраняется. Тики часов/таймера продолжают выполнять функцию, новые постоянные процессы не добавлены.

Системное prefers-reduced-motion учитывается CSS и JS. Выход из Eco восстанавливает обычные настройки motion; пользовательское reduced-motion по-прежнему имеет приоритет. Popup получает тот же режим по prefs.

## Реальная защита и ограничения

| Область | Реально работает | Осталось |
|---|---|---|
| Профили | Standard/Strict/Custom, сброс Standard, ручное изменение включает Custom | Тонкая политика исключений по каждому механизму |
| Реклама/трекеры | Существующий сетевой adblock, фильтры, статистика, whitelist и обновление | Новая полная проверка внешних сайтов/совместимости uBlock |
| URL/сигналы | Sec-GPC, DNT; очистка известных UTM/click IDs только GET main-frame до финального запроса | navigator.globalPrivacyControl API, расширенные списки URL rules |
| Referrer | Совместимый режим, cross-origin только origin, no-referrer; HTTPS→HTTP удаляет Referrer | Полный per-site policy editor |
| Cookies | Блокировка Cookie/Set-Cookie сторонних запросов по контексту top-level, управление существующими разрешениями | Точное ETP/TCP/bounce tracking уровня Gecko |
| HTTPS/TLS | Upgrade публичных адресов, штатная TLS-проверка без обхода сертификатов | Собственный HTTPS-only interstitial/mixed-content UI |
| Сеть | Существующий WebRTC IP policy, DoH с перезапуском, системный/настраиваемый proxy | Измерения DNS/WebRTC в разных сетях |
| Fingerprinting | Штатная изоляция движка; случайная подмена не добавлена | Canvas/WebGL/AudioContext и полноценная engine protection |
| Опасные сайты | Локальный denylist и предупреждения credentialed/IDN URL | Репутационный сервис/Safe Browsing и AV/download reputation |
| Разрешения | Существующие запросы чувствительных permissions и управление доступом | Полный UI для USB/Bluetooth/MIDI/датчиков/фоновых разрешений |
| Очистка | Существующая очистка выбранных данных и cache-on-exit | Очистка при закрытии вкладки/расписание основного приложения |
| Расширения/обновления | CRX integrity/signature, enable/disable, подписанный update manifest/SHA-256 | Per-permission revoke, уязвимости extensions, production signing |

Tracking cleaner сохраняет подписанные, OAuth/SAML URLs byte-for-byte, не меняет POST, URL credentials, неподдерживаемые схемы и кодирование остальных параметров. GPC — сигнал серверу, не гарантия его соблюдения. IP не скрывается. Нереализованные механизмы явно описаны в Settings, без декоративных переключателей.

Standard: стандартные фильтры, cookies first-party, GPC/DNT, strict-origin Referrer, HTTPS upgrade и стандартный WebRTC policy. Strict: maximum filters, no-referrer, GET tracking cleanup и non-proxied UDP restriction. Cookies blocking может влиять на вход и embedded-сервисы. Старые настройки сохраняются; изменение профиля применяется только явно, defaults относятся к новым установкам.

## QA

Skills: frontend-design, ui-ux-pro-max, modern-web-guidance (`motion`), electron, playwright-interactive, agent-browser и dogfood. Python launcher отсутствует, поэтому ui-ux-pro-max использован через установленную инструкцию/локальные CSV и pro-rules; не заявляется запуск его Python search. Modern Web Guidance доступен в QA CLI, отдельный дубликат Skill не установлен. Playwright persistent CDP и agent-browser действительно подключены к тестовому Electron, меню открыто через accessibility ref. QA CLI установлен из agent-browser package в игнорируемую `.tools/paes-qa`, не в runtime dependencies.

`tools/test-paes-privacy.cjs` проверяет signed/auth URL сохранность, encoding, Referrer, GPC, cookie boundary и нормализацию prefs. `tools/test-paes-phase05.cjs` проверяет title, Eco on/off, reduced-motion и настоящий localhost HTTP request, Strict/Custom, screenshots в 11 layouts/узком окне и page errors. Прошли существующие AI 15/15, speech, media registry и update/vault/signature tests. Новые UI tests прошли локально; packaged CI запускается отдельно. Наличие snapshots не означает pixel parity оригиналам.

Снимки и сырые результаты: `.tools/paes-phase05-evidence/`. Baseline Core Web Vitals до изменений не снимался: не заявляются улучшения CLS/startup/RAM. На текущем ПК E: недоступен. Сохранённое repo-local сравнение из Stage 3 и изображение из беседы дают композиционную основу; новая численная reference-diff проверка не выполнена.

Первые Windows jobs 856d8df2/c8ecd61c прошли packaging и installation; полный run остановился в Gecko consent test: harness ожидал старый заголовок `VOID Smart Tools:` и не принимал подтверждение с новым брендом. Исправлен только точный ожидаемый заголовок теста, без автоматического согласия на другие диалоги или изменения защиты продукта. ID Opera GX в новом screenshot test исправлен на `opera-gx`; тест теперь проверяет, что реально активирован запрошенный профиль. Снимки делаются после естественного завершения конечных анимаций, без их искусственного завершения для теста.

## Следующий блок

Проверить новую Windows NSIS/portable сборку, установку/обновление и отсутствие старого брендинга внутри пакета. Затем завершать перечисленные security gaps и полную визуальную переработку экранов; не считать Phase 05 готовой по одному build. Не публиковать production release и не менять ключи. Для Gecko/native integration сохраняется архитектурный gate Phase 01/04.

## Источники решений

- [Brave Shields](https://brave.com/shields/) — список классов защиты, а не утверждение о паритете реализации.
- [Brave debouncing](https://brave.com/privacy-updates/11-debouncing/) — bounce tracking отличается от удаления UTM; этот механизм не объявляется реализованным.
- [Electron Session API](https://www.electronjs.org/docs/latest/api/session) — существующие session/request handlers и permissions.
- Modern Web Guidance `motion` — retrieved via CLI; применены compositor-friendly transitions и проверка reduced motion. Требование полного отсутствия переходов в Eco имеет приоритет над сохранением цветовых переходов из общей рекомендации.
