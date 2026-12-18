# VOID Browser 0.4.0 для Windows и Android

Тестовая версия для Windows x64 и Android 12+. На Windows используются Electron 45.7.0 и Chromium 156.0.8078.129. Приложение для Android написано на Kotlin с GeckoView 162.0.20261214154921. 

Изменения интерфейса и известные ограничения приведены в CHANGELOG.md, AUDIT.md, EXTENSIONS_REPORT.md и SITE_COMPATIBILITY_REPORT.md. В release/Documentation актуальный отчёт называется TEST_REPORT.md.

## Восстановление 0.4.0

Итоговые сведения — TEST_REPORT.md и RECOVERY_PROGRESS.md. Ctrl+Shift+P открывает команды. В меню настроек ищите blur, tabs, VPN или mouse wheel. Сетевые подсказки Google требуют явного включения. Media Center открывается кнопкой волны. Встроенные фотографии уже включены, атрибуция — assets/wallpapers/LICENSES.md. В Android поддерживается выбранный список дополнений AMO. На Windows каталог Mozilla доступен для просмотра.

## Как запустить

В release/Windows находятся установщик NSIS и отдельный Portable. В release/Android лежит APK для тестирования. Инструкции, список функций, проверка безопасности и результаты тестирования собраны в release/Documentation. В этой папке после экспорта пути к соседним каталогам начинаются с ../.

## Структура

- src/main.js управляет окнами, жизненным циклом WebContentsView, навигацией, разрешениями, загрузками и файлом профиля. Обычные вкладки используют persist:void, приватные разделяют временную сессию до закрытия последней приватной вкладки. При перезапуске загружается только активная страница.
- src/profile.js проверяет адреса и состояние, формирует запросы к поисковикам. Совместим со списком URL прототипа 0.1.
- src/preload.js предоставляет интерфейсу команды и события. Страницы сайтов загружаются без этого preload. src/ui.* рисует элементы браузера, Studio и локальную начальную страницу.
- src/guide содержит кадры интерфейса и GIF. tools/guide.js генерирует их из запущенного приложения. tools/assets.js подготавливает локальные значки Lucide, файлы лицензий, Mozilla Readability и значок приложения.
- android/app/src/main/java/space/voidbrowser/MainActivity.kt связывает AndroidX Activity, один GeckoRuntime и GeckoSession для каждой вкладки. Файлы сохраняются через MediaStore, обычные URL и закладки через SharedPreferences.
- tools/test.js, tools/features.js и tools/acceptance.js проверяют Windows через Playwright. tools/mobile.js рассчитан на одноразовый тестовый AVD 1080 × 2340 с серийным номером emulator-5576 и русским интерфейсом приложения.

- src/extras.js формирует галерею, локальный профиль и витрину. src/store.js проверяет файлы каталога и регистрирует распакованные расширения в обычной сессии. src/photos содержит локальные JPG. tools/extensions.js собирает комплект и контрольные суммы. Все эти ресурсы уже включены в исходный код.
- Для повторения проверок укажите путь к EXE вторым аргументом, например `node tools/redesign.js "C:\Users\albina\AppData\Local\Programs\VOID Browser\VOID Browser.exe"`. Предварительно создайте папку release/Build-Logs для протоколов и снимков.

## Сборка из исходников

Для Windows нужны Node.js от 22.12, npm и сеть. Здесь использованы Node 24.24.0 в .tools и npm 10.5.0. Системный Node 21 не менялся. На этой машине откройте PowerShell в корне проекта, выполните `. ./tools/env.ps1`, затем `Invoke-VoidNpm ci`. На другой машине с подходящим Node используйте `npm ci`. Далее выполните `node tools/assets.js`, `npm start` и `npm run dist`. После сборки скопируйте .tools/dist/VOID-Browser-*.exe в release/Windows. При использовании локального Electron можно передать electron-builder параметр --config.electronDist=.tools/electron. В экспорт исходников не включены кэши, node_modules и окружение .tools.

Для Android укажите JAVA_HOME на JDK 17, ANDROID_HOME на Android SDK с платформой android-37.2 и build-tools 36.0.0. Из каталога android запустите `.\gradlew.bat assembleDebug`. Переименуйте app/build/outputs/apk/debug/app-debug.apk в VOID-Browser.apk. Проверяйте через apksigner verify --verbose. Gradle 9.4.1, AGP 9.2.1, Kotlin 2.4.21, compileSdk 37.2, targetSdk 34, minSdk 31. Ключ отладочной подписи хранится за пределами проекта. Для публикации создайте свой постоянный ключ и защищённую конфигурацию подписи.

## Дальнейшая разработка

В первую очередь следует изолировать права камеры и микрофона по отдельности, проверить восстановление после аварии и обновления движков, провести тесты на Windows 11 и физическом Android. Для релиза потребуются подпись, проверенные обновления и аудит сторонних зависимостей. Собственный форк Chromium имеет смысл оценивать при необходимости поддержки API расширений и полной интеграции с ОС. Сетевой синхронизации сейчас нет. Возможной основой локальной синхронизации служит сериализация профиля без истории и приватных вкладок. Перед реализацией потребуются устойчивые идентификаторы, журнал версий и разрешение конфликтов.
