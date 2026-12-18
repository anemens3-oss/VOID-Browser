# Решение 16.12.2026

Для выпуска 0.4 оставляем два движка. На Windows нужны WebContentsView, изолированный профиль, события медиаплееров и DWM. Полная совместимость с AMO требует Firefox. Рекомендую проверять отдельную ветку Firefox до переноса оболочки. В этом выпуске миграция Windows не начата. Android остаётся на GeckoView и служит местом проверки WebExtensionController.

|Область|Electron + Chromium|Форк Chromium|Firefox + GeckoView|
|---|---|---|---|
|Chrome / Firefox / AMO|часть Chrome API, нет XPI|Chrome MV3 при сохранении подсистемы, нет AMO|WebExtensions и подписанные XPI, нет прямой установки CRX|
|MV2 / MV3|MV3 проверен для 3 пакетов, MV2 не гарантирован|Chrome завершил MV2, фоновые workers MV3|оба манифеста в Firefox, иной механизм фоновых скриптов|
|Content scripts / блокировка / прокси|инъекции проверены, нет гарантии API proxy и блокировщиков|контент и declarativeNetRequest, proxy по конфигурации|content scripts, webRequest, proxy с учётом платформы и разрешений|
|Сайты и видео|Chromium, WebM проверен, DRM отдельно|Blink, лицензии кодеков и DRM отдельно|Gecko, платформенные декодеры, DRM отдельно|
|RAM / скорость|измеряется далее, накладные расходы IPC и процессов|потенциал штатной заморозки вкладок, нет замеров|штатное управление процессами, нет сопоставимого замера|
|Безопасность и обновления|sandbox, IPC и обновления пакета на нас|самостоятельные патчи, подпись, большая инфраструктура|на десктопе также нужен цикл обновлений форка, на Android замена AAR|
|Платформы и стоимость|Windows доступен, Android отсутствует|Windows и Android, дорогой форк браузера, расширения Android отдельно|Windows через Firefox, Android GeckoView, интерфейсы разные|

Условие перехода — воспроизводимая сборка, проверка изоляции, навигации и подписанного XPI на Windows, затем тесты обновления и миграции данных. Встраивание GeckoView в Windows не предусмотрено. Сохранена .tools/recovery-original.zip.

Источники: https://www.electronjs.org/docs/latest/api/extensions , https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline , https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/ , https://mozilla.github.io/geckoview/javadoc/mozilla-central/org/mozilla/geckoview/WebExtensionController.html
