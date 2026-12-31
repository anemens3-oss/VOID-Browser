# Текущая разработка

- Phase 05, `74dce809` — P · A · E · S identity и Windows metadata/иконки, Electron 45.8.3, shared control tokens, widget pagination без scroll, Eco/reduced-motion, GPC/Referrer/GET tracking cleanup и реальные Standard/Strict/Custom presets. Исправлены пустые hotkey conflicts и brand-aware consent fixture. Legacy profile/extension/native/signing IDs сохранены. Старые logo videos исключены из пакета. Actions 52912953962 SUCCESS, Windows/Gecko/Rust QA и локальный portable прошли. Файлы `.tools/phase05-74dce809/`; полный продукт/Phase 05 остаются IN_PROGRESS.

- Phase 04: добавлены Rust policy compiler и Gecko Containers adapter с шестью начальными контейнерами, CRUD, временными сессиями, domain routing до сети и подтверждением переходов. В `8fc2eaed` проверены 35 web assertions, restart, отсутствие cookies/IDB/localStorage/cache records/bodies после удаления и сохранность другого контейнера. POST не переигрывается; отмена освобождает pending request. Исправлен контраст оригинальных иконок. Actions 52907596387 SUCCESS; NSIS/portable проверены и сохранены в `.tools/phase04-8fc2eaed/`. Desktop Gecko integration остаётся открытой; основной Windows продукт не заменён.

- Phase 03 проверенный блок ee1647be — переносимый Windows OCR eng/rus/ukr, адресная очистка cookies без удаления extension localStorage, скачивание с cookieStoreId/incognito исходной вкладки, безопасные private notes и адаптация utility UI. Исправлен невидимый экран обучения при первом запуске. Actions 52784484244 SUCCESS; NSIS и portable проверены, локальные файлы `.tools/phase03-ee1647be/`. Основной продукт остаётся Electron, Gecko-интеграция IN_PROGRESS.

- VOID 2.0 Phase 03 — Firefox Smart Tools и Rust QR/OCR host. Исправлены собственные extension tabs, приватные заметки и выбор языка OCR. OCR работает через stdin/stdout без временных изображений. Настройки и utility newtab получили корректные отступы и поисковое поле. Подтверждённая Firefox серия df7e2264 и Linux OCR описаны в VOID_SMART_TOOLS.md. Desktop Gecko интеграция остаётся IN_PROGRESS.

- Исправлено отображение QR-кода страницы из всплывающего меню и при смене вкладки.

- Stage 9: меню Android TV, загрузки, конфигурация Linux-пакетов и проверка упакованной Windows-версии.

- Stage 8: единый значок VOID №1 для Windows, защищённый импорт паролей, проверка горячих клавиш и подписанных обновлений, проверка установки в CI.

- Stage 5: проверка подписи CRX3, сохранение предыдущей версии расширения, откат и настройка порядка значков.

- Stage 4: мировые часы, таймер, секундомер, календарь и заметки с настройкой панели новой вкладки.

- Stage 2: настройки приватности, уровни фильтрации, локальный список блокировки и восстановление истории спящих вкладок.

- Stage 3: обновлена стартовая страница VOID Original по изображению пользователя, добавлены настройки её оформления и Electron-проверка 11 профилей. Исправлен логотип поисковой системы на странице Chrome.

- Вкладки: Chrome, Brave и Opera получили разные формы активных и фоновых вкладок, размеры, разделители и кнопку добавления Opera по референсам с диска E:.
- Вкладки: двойной клик по поверхности работает после перерисовки вкладки; закрытие пустой обычной вкладки теперь можно отменить. Перетаскиваемые элементы панели не попадают в область перетаскивания окна.
- Добавлен Electron-тест 11 профилей с пятью вкладками, а также узкого окна с 20 вкладками для Chrome, Brave и Opera. Проверены закрытие, восстановление, перетаскивание и закрепление.
- Локальный Electron-тест проверяет переходы между страницами, назад/вперёд, заголовки, историю, поиск по истории, подсказки адресной строки, закладки и основные горячие клавиши.
- Группы вкладок: переименование обновляет всех участников группы, добавлен выбор одного из шести цветов; проверены палитра и дублирование вкладки через контекстное меню.
- AI HUB: выбор модели для чата сохраняется после перезапуска, при удалении провайдера сбрасывается; ошибка HTTP 503 добавлена в проверку классификации.
- Safari: вкладки имеют ограниченную ширину, крестик справа; проверены состояния от одной до двадцати вкладок.
- Вертикальная компоновка: правая группа кнопок больше не накладывается на адресную строку; проверены 11 профилей при четырёх размерах окна.
- AI: распознавание продолжается после остановки сервиса Chromium, сохраняет итоговые и промежуточные слова, показывает время записи и прекращается по ручной команде, после настраиваемой паузы или через 10 минут.
- AI: длинные ответы озвучиваются частями; выбор по умолчанию предпочитает доступный русский мужской голос, сохранённый выбор пользователя не меняется.
- AI: ползунки настроек голоса исправлены; собраны и проверены Windows installer и portable EXE из отдельной папки.
- AI: локальные команды открытия и закрытия вкладок, перехода назад и вперёд и открытия известных сайтов работают без модели; закрытие сохраняет подтверждение.
- AI: ручной голосовой ввод оставляет редактируемый текст; запуск требует согласия на возможное сетевое распознавание Chromium.
- AI: озвучка ответов с выбором локального системного голоса, образцом, скоростью, громкостью, остановкой и сохранением настроек.
- Тесты AI Core используют отдельный зашифрованный тестовый backend вместо недоступного в Node Electron safeStorage; production-хранилище не изменено.
- Edge: меню расширено до ширины референса, команды создания вкладки и окна переставлены.
- Chrome и Edge: импорт браузера доступен во вложенных инструментах; проверка обновлений Chrome перенесена в справку.
- Добавлены захват отдельных меню и проверка их команд в запущенном Electron.
- Safari: вкладки используют доступную ширину полосы; проверено на пяти вкладках в Electron.
- Brave: активная вкладка без яркой верхней полосы.
- Opera GX и Arc: русские подписи на стартовых страницах.
- Добавлен повторяемый захват экранов профилей через CDP для визуальной проверки.

# 0.6.0 — исправления интерфейса и виджеты

- Сохранение и кэширование favicon, поддержка HTTPS CDN и fallback `/favicon.ico`.
- Палитры Dark, Light, Monochrome, Graphite и Custom с общими токенами; фото из боковой панели убрано.
- Круглый значок Windows в четырёх размерах; часы 12/24 часа и погода по выбранному городу.
- Media Center показывает доступную обложку Media Session; кнопка добавлена в нижнюю панель Zen.
- Каталог AMO на Windows больше не предлагает переход как способ установки XPI. Ограничения описаны в `docs/VOID_UI_FIXES_REPORT.md`.

# 0.5.0 — два видеореференса и бренд VOID

- Переработаны Classic по `videoplayback (8).mp4` и Zen по `videoplayback (7).mp4`.
- При каждом запуске первые три секунды воспроизводится предоставленное видео логотипа.
- Переработаны кнопки, переключатели, ползунки и шкалы настроек.
- Windows всё ещё использует Electron/Chromium. Миграция на Firefox требует отдельной сборки настольного Firefox.

# 0.4.0

Добавлены Control Center, команда Ctrl+Shift+P, события проигрывателей, поиск AMO, фотообои, обновлённые подсказки, системный материал на поддерживаемых версиях Windows и прокрутка панелей. Android получил новый домашний экран, нижнюю навигацию, сетку, настройки и установку выбранных дополнений.

# VOID 0.3.0 для Windows

- Classic с горизонтальной полосой и отдельной адресной строкой. Zen с переходами в боковой панели и переносом управления наверх при сворачивании. Новый выбор режима в настройках, обновлённые уроки и стартовые страницы.
- Вкладки запоминают последний выбор в каждом пространстве. Добавлены индикатор загрузки, получение значков с того же origin, восстановление из контекстного меню.
- 24 локальные векторные иллюстрации для восьми категорий. Все созданы для проекта средствами tools/art.js. Чужие фотографии и фирменные изображения не использованы. Избранное, поиск, фильтрация, однотонный фон и случайный выбор.
- Локальный VOID Store из трёх расширений Manifest V3 и управление ими. Подробности в EXTENSIONS_REPORT.md.
- Диагностика YouTube, повторное разрешение адреса и поддержка полного экрана HTTPS.
- Android 0.2.0 пересобран из текущего Kotlin-проекта. Новый интерфейс Windows и Store на Android не перенесены.


## 0.8.0-alpha.2

- Integrate updated Android architecture from main while preserving R6 desktop work
- Preserve R6 extension filtering, profile polish, Android TV and iOS preparation
- docs: redesign README with platform download guides
- Build new VOID mobile version
- Fix Android startup crash (DecorView WindowInsetsController NPE) and harden GeckoRuntime lifecycle
- Add interactive 8-lesson first-launch tutorial with real GIFs (Windows + Android)
- Build full VOID Browser Android (GeckoView, AI, Classic/Zen, branding, hotkeys)
- Improve tab designs, YouTube speed, Alt+Click Save As, and custom hotkeys
- Add 4 VOID logos, 4 startup animations, centered nav bar, extensions in menu, 11-category hotkeys
- Build AI Hub onboarding, guard AI routes and refine profile menus, tabs and extension windows

- Stage 6 — локальная диктовка, управление системной озвучкой и подтверждение действий AI с формами.

- Stage 7 — обновлена медиапанель, управление источниками и действия со страницами.

## VOID 2.0 Phase 01 — architecture research

- Added Rust + Gecko migration architecture, component compatibility map, platform and licensing constraints.
- Added isolated Rust Gecko process/rendering probe and manual Windows workflow path.
- Existing browser and in-progress widget edits remain separate. Desktop embedding and native UI are not yet implemented.

## VOID 2.0 Phase 02 — measured startup work

- Reuse the initial parsed profile during startup and release the cached reference after initialization.
- Add raw startup/page benchmarks and document limitations and slower local page results against Chrome/Brave.
- Gecko readiness and full performance acceptance remain unverified.

## Instant startup UI gate

- Remove startup splash/video and normalize legacy launchSplash to false.
- Show the main window after trusted UI paint acknowledgement, with opt-in atomic startup traces.
- Add 11-profile startup tests and a postboot candidate collector that keeps cold-cache status unverified.
