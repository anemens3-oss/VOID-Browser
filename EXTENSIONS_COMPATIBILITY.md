# Дополнения 0.4.0

В Electron Windows доступны три локальных пакета MV3. Каталог Mozilla через официальный API v5 открывается в Control Center через «Расширения → Каталог Firefox». Запрос только после действия пользователя. Отображаются название, описание, автор, версия, дата, рейтинг, счётчик отзывов, права и ссылка на страницу Mozilla. Изображения и полное описание доступны на сайте. По тематическим пунктам выполняется текстовый поиск, они не равнозначны официальной классификации. XPI нельзя устанавливать в Electron.

На Android доступны шесть вариантов в меню «Расширения». Установка через WebExtensionController.install после проверки HTTPS-источника Mozilla и наличия метаданных Android. Разрешения показываются до подтверждения. Пользователь не даёт разрешения для приватного режима. Dark Reader успешно установлен из AMO на тестовый эмулятор, виден после обновления APK, открыты его действия. Остальные не устанавливались. Совпадение флага Android не доказывает совместимость. Обновление, изменение отдельных разрешений и полноценные панели сторонних дополнений не реализованы. CyberGhost — браузерное дополнение, действие на систему не подразумевается.

## Запросы 16.12.2026

Восемь из 13 ответов содержали compatibility.android. Исходный журнал amo04.log.

- ublock-origin 1.77.4 android=True https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/
- privacy-badger17 2026.9.15 android=True https://addons.mozilla.org/en-US/firefox/addon/privacy-badger17/
- adguard-adblocker 5.6.3.12 android=True https://addons.mozilla.org/en-US/firefox/addon/adguard-adblocker/
- bitwarden-password-manager 2026.11.1 android=False https://addons.mozilla.org/en-US/firefox/addon/bitwarden-password-manager/
- ghostery 10.6.17 android=True https://addons.mozilla.org/en-US/firefox/addon/ghostery/
- sponsorblock 6.1.7 android=True https://addons.mozilla.org/en-US/firefox/addon/sponsorblock/
- darkreader 4.9.137 android=True https://addons.mozilla.org/en-US/firefox/addon/darkreader/
- tampermonkey 5.5.1 android=True https://addons.mozilla.org/en-US/firefox/addon/tampermonkey/
- languagetool 11.3.1 android=False https://addons.mozilla.org/en-US/firefox/addon/languagetool/
- violentmonkey 2.50.0 android=True https://addons.mozilla.org/en-US/firefox/addon/violentmonkey/
- cyberghost-vpn-free-proxy 10.0.0.2092 android=False https://addons.mozilla.org/en-US/firefox/addon/cyberghost-vpn-free-proxy/
- video-downloadhelper 10.7.9.2 android=False https://addons.mozilla.org/en-US/firefox/addon/video-downloadhelper/
- enhancer-for-youtube 2.0.136 android=False https://addons.mozilla.org/en-US/firefox/addon/enhancer-for-youtube/
