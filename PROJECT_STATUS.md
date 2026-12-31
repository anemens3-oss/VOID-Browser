# P · A · E · S — текущий статус

Статус продукта: **IN_PROGRESS**. Финальная приёмка всех платформ не проводилась.

- Phase 05 — `codex/paes-phase05`, проверенный код `74dce809`, Actions 52912953962 SUCCESS. Ребрендинг P · A · E · S, SVG/PNG/ICO, обновлённый Electron 45.8.3, дизайн-токены, читаемые widgets/pagination, Eco для CSS/pseudo/JS wheel/waveform, GPC/Referrer/GET tracking cleanup и Standard/Strict/Custom. Сохранённые widget edits проверены и включены, ничего не отброшено. Windows packaged QA + установка/обновление/удаление, 11 profiles, Rust/Gecko regressions прошли. EXE: `.tools/phase05-74dce809/windows/`, SHA-256/7-Zip, ASAR и локальный portable проверены. Старые logos/videos не включены, из key files только update-public-key.pem. Runtime npm audit 0 известных advisories. EXE без Authenticode. Все security/visual gaps и точная точка продолжения — `PAES_PREMIUM_UI_SECURITY.md`; Gecko host и полный Brave parity не реализованы. E: недоступен. Production Release не создавался.

- Текущий блок VOID 2.0 Phase 04 — `codex/void2-containers`, проверенный код `8fc2eaed`, Actions 52907596387 SUCCESS. Rust policy + отдельный Firefox-компонент используют настоящие contextualIdentities. Прошли 35 web assertions, restart и read-only проверка удаления cookies/IDB/localStorage/cache records/bodies с сохранением другого контейнера. Пустая cache schema/quota metadata остаётся; forensic стирание не обещается. NSIS 293693665 bytes и portable 584652709 bytes сохранены в `.tools/phase04-8fc2eaed/windows/`; SHA-256/7-Zip, CI install/update/uninstall и локальный portable window с отдельным профилем прошли. EXE без Authenticode. Main desktop остаётся Electron, контейнеры не подключены к 11 VOID интерфейсам. Состояние и ограничения — `VOID_CONTAINERS_ARCHITECTURE.md`. Незавершённые правки виджетов не включены в этот блок.

- Текущий блок VOID 2.0 Phase 03 — ветка `codex/void2-smart-tools`, последняя проверенная исходная сборка `ee1647be`, Actions 52784484244 SUCCESS. Реальные Firefox WebExtension модули для 15 Smart Tools, Rust QR/OCR host и закреплённый Windows OCR runtime. Проверены eng/rus/ukr, контейнерные/приватные загрузки, адресная очистка cookies без повреждения extension localStorage, заметки и узкий UI. Исправлена скрытая onboarding ветка первого запуска. NSIS/portable скачаны, хеши и запуск проверены, `.tools/phase03-ee1647be/`. Текущий Windows продукт остаётся Electron; desktop Gecko и подключение инструментов ко всем 11 VOID режимам не завершены. Подробности `VOID_SMART_TOOLS.md`. Незавершённые изменения виджетов сохранены отдельно.

- Stage 3 — дизайн профилей. VOID Original получил горизонтальную компоновку по умолчанию, часы, поиск, быстрые действия, настраиваемую погоду и параметры оформления. Сравнение с приложенным изображением сохранено локально в `.tools/visual-captures/stage3/void-reference-comparison.png`.
- Electron проверил 11 профилей, стартовые страницы, навигацию, настройки, меню и боковые панели. Снимки находятся в `.tools/visual-captures/stage3/`. Проверены сохранение параметров VOID и действия поиска и настройки погоды. Подробное сравнение каждого элемента остальных профилей с оригиналами остаётся открытым.

- Рабочая ветка: `codex/product-development`, PR #2. Последний опубликованный коммит перед текущим блоком: `06581111`.
- Текущий приоритет: только Windows. Android, Linux, сайт и iOS отложены по запросу пользователя.
- Текущий блок: Stage 1 вкладок — различия Chrome/Brave/Opera, исправление двойного клика и восстановления пустой вкладки.
- Проверка текущего блока: Electron с 5 вкладками в 11 профилях и 20 вкладками при ширине 790 px в Chrome/Brave/Opera; создание, закрытие, двойной клик, восстановление, перетаскивание, закрепление. Снимки: `.tools/visual-captures/stage1/`. `tools/verify-all-11.js` прошёл 11/11, проверил панели, блокировку тестовых трекеров и сохранение выбранного профиля.
- Предыдущие EXE из `.tools/dist-ai-voice-final` не содержат исправлений текущего блока.
- Реальный микрофон, качество голоса и фактические 10 минут непрерывного распознавания не проверены. Wake word не включён.
- Комплексная производительность на текущем ПК и сравнение с Firefox ещё не измерены; старый `VOID_PERFORMANCE.md` относится к прежней среде.
- Приватные вкладки используют отдельную временную сессию; полная проверка блокировки сторонних cookies и разрешений сайтов ещё не выполнена. Проект остаётся IN_PROGRESS.
- Stage 1 не завершён: требуется функциональная проверка закладок, загрузок, поиска истории, групп и клавиш, а также дополнительное визуальное сопоставление всех состояний вкладок с оригиналами.
- Дополнительно проверены локальным HTTP-тестом навигация, назад/вперёд, история и её поиск, подсказки, закладки, Ctrl+T/W/Shift+T/L/H/J. Переименование и цвет группы проверены в Electron, как и дублирование через контекстное меню. Перенос между уже открытыми окнами и полный цикл загрузки остаются непроверенными.

Локальные материалы и несвязанные незакоммиченные файлы сохранять без перезаписи.

- Stage 2: фильтрация, приватность и сон вкладок обновлены; тесты и одиночные замеры приведены в VOID_STAGE2_SECURITY_PERFORMANCE.md. Проверка репутации в реальном времени и длительное профилирование остаются открытыми.

- Stage 4: виджеты новой вкладки реализованы и проверены в 11 профилях. Результаты в VOID_STAGE4_WIDGETS.md.
- Stage 5: проверка подписи CRX3, безопасное обновление и откат, управление значками. Проверены пять пакетов Chrome Web Store. Ограничения API Electron и uBlock указаны в VOID_STAGE5_EXTENSIONS.md. Проект остаётся IN_PROGRESS.

- Stage 6: локальное распознавание whisper.cpp, настройки системной озвучки и подтверждение действий AI реализованы. Проверены AI Core и Electron с синтетическим микрофоном. Физический микрофон и качество голоса остаются на проверку. См. VOID_STAGE6_AI_SPEECH.md.

- Stage 7: обновлены медиапанель, управление источниками, сохранение страниц и разрешения уведомлений. Локальные Electron-тесты прошли; YouTube недоступен из-за DNS. См. VOID_STAGE7_MEDIA.md.

- Stage 8: обновлены значки Windows, импорт паролей через защищённое хранилище, проверка конфликтов клавиш и проверка обновлений. Локальная сборка NSIS и тесты подписи прошли. Проверка установки выполняется в Windows workflow. Ограничения описаны в VOID_STAGE8_SYSTEM_INTEGRATION.md.

- Stage 9: Android Mobile и TV собраны в debug, улучшено меню TV и обработка загрузок. Добавлены проверка упакованного Windows UI и проверка Linux-пакетов в CI. Ограничения в VOID_STAGE9_CROSS_PLATFORM.md.

- VOID 2.0 Phase 01 — архитектурное исследование перенесено в codex/void2-rust-gecko-phase01. Документ VOID_2_RUST_GECKO_ARCHITECTURE.md содержит карту компонентов и критерии Gecko/native UI. Desktop embedding ещё не подтверждён. Rust process probe тестируется отдельно, действующий Electron продукт не заменяется. Незавершённые правки виджетов сохранены вне архитектурного коммита.
- VOID 2.0 process/render probe прошёл в Windows Actions 52757299355 (6567fb93). Снимок Gecko 800×600 скачан и визуально проверен: VOID Gecko: 42. Это подтверждает внешний запуск движка Rust-программой, не desktop embedding.

- VOID 2.0 Phase 02 — устранён повторный startup parse профиля. 20 локальных запусков до/после и 20 page loads VOID/Chrome/Brave сохранены в research/phase02. Полная готовность Gecko, Firefox comparison, cold startup и длительные traces не проверены. См. VOID_2_EXTREME_PERFORMANCE.md. Статус IN_PROGRESS.
- Phase 02 build — Windows Actions 52758682948 SUCCESS, source 91129a2d; installer/portable и 20 packaged startups проверены. CI runner median 504,2 мс / P95 532,5 мс относится к другому оборудованию. Установка/обновление/удаление сохранили тестовый sentinel. Полный Gecko performance gate остаётся открытым.

- Instant Cold Start block — startup video удалено, legacy launchSplash=true нормализуется в false, окно скрыто до UI paint handshake, добавлены opt-in milestones и postboot candidate collector. Не выдавать UI gate за Gecko/context readiness. HDD и 20 reboot traces отсутствуют. Документ VOID_2_INSTANT_COLD_START.md, статус IN_PROGRESS.
- Instant startup build — d7527dd7, Actions 52761864937 SUCCESS. 20 packaged launches и startup всех 11 профилей прошли, installer upgrade/uninstall smoke успешен. CI warm median 1655 мс/P95 2637 мс, полный cold/Gecko target не подтверждён. Эксперименты с throttling/capturePage отклонены и не входят в EXE.
