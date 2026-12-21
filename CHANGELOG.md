# Текущая разработка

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
