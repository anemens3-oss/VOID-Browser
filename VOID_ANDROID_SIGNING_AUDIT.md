# Аудит подписи Android перед production release

Проверено на коммите `77d489e0`, ветка `codex/release-automation`, PR #1. Ключи, пароли и содержимое keystore не открывались. Production Release не запускался.

## Конфигурация

В `android/app/build.gradle` оба flavor (`mobile` и `tv`) используют общий `signingConfigs.release`, но только если существует `android/keystore.properties`. Этот файл локально отсутствует. Без него release APK остаются **неподписанными**; debug APK подписываются стандартным debug-ключом Gradle. Текущие идентификаторы: release Mobile `space.voidbrowser`, release TV `space.voidbrowser.tv`; debug Mobile `space.voidbrowser.debug`, debug TV `space.voidbrowser.tv.debug` благодаря `applicationIdSuffix '.debug'`. Текущий `versionCode` — 9.

Постоянный Android Keystore в проекте, истории Git и проверенных локальных расположениях не найден. Найден только `C:\Users\albina\.android\debug.keystore` — это debug-ключ, не production-ключ. `android/keystore.properties.example` содержит лишь пример создания нового ключа, не свидетельство ранее использовавшегося постоянного ключа. `VOID_AUTO_UPDATE.md` прямо указывает, что production-ключ автоматически не создавался. Файл `.tools/release-secrets/update-signing.pem` предназначен для подписи манифеста обновлений и не является Android Keystore.

## Имеющиеся APK и сертификаты

Локально проверены через `apksigner verify --print-certs` 9 APK: `release/Android/VOID-Browser.apk` и 8 APK в `release/R6-Android/` (четыре архитектуры Mobile и четыре TV). Все прошли проверку подписи и имеют один сертификат:

`CN=Android Debug, O=Android, C=US`
SHA-256: `e885d3b0b7024baf183c4feb69e2d34e2f8ac5f24b96d4e7b23b9de1086153b0`

`aapt dump badging` подтвердил для старого Mobile `space.voidbrowser` (versionCode 5 и 6), для старого TV `space.voidbrowser.tv` (versionCode 6). Текущие локальные APK в `android/app/build/outputs/apk/` также имеют имена debug и тот же сертификат на проверенных универсальных Mobile/TV вариантах. Документ `VOID_ANDROID_TEST_REPORT.md` описывает ранее собранный `app-release-unsigned.apk` (versionCode 7), то есть release по типу сборки, но **без подписи**. Подписанного постоянным release-ключом APK локально не обнаружено. В GitHub Releases обнаружены только два черновых тестовых релиза с манифестами/контрольными суммами, без APK; доказательств ранее опубликованного production APK в этом репозитории нет. Распространение APK вне проверенных мест исключить нельзя.

## Возможность обновления

При установке поверх прежнего APK Android требует тот же application ID и совместимую подпись; новая версия должна иметь более высокий `versionCode` ([Android Developers](https://developer.android.com/studio/publish/app-signing), [application ID](https://developer.android.com/build/configure-app-module)). Будущий APK с новым production-ключом **не сможет обновить** найденные debug-подписанные установки Mobile/TV на месте, несмотря на совпадающие release application ID. Текущие debug-сборки также имеют новые ID с `.debug` и поэтому устанавливаются отдельно от старых debug APK. Сохранение пользовательских данных при переходе на production требует отдельного сценария экспорта/импорта либо подтверждённого ранее постоянного ключа с совпадающим сертификатом. Для неподписанного release APK обновление вообще невозможно.

Mobile и TV — разные приложения по ID. В текущей конфигурации они должны подписываться **одним и тем же** `signingConfigs.release` и, следовательно, одним сертификатом после корректной настройки. Уже найденные старые Mobile и TV APK имеют одинаковый debug-сертификат. Между разными ID Android не выполняет обновление одного приложения другим; общий сертификат полезен для единой политики подписи, но не заменяет совпадение ID.

## Блокеры и действия

1. В `.github/workflows/release.yml` keystore записывается в `android/release.jks`, но `android/keystore.properties` получает `storeFile=../release.jks`. `rootProject.file(...)` в Gradle отсчитывает путь от `android/`, поэтому он указывает на файл **в корне репозитория**, которого workflow не создаёт. Путь надо согласовать и проверить в непубликуемой release-сборке до production запуска. Этот аудит не меняет конфигурацию.
2. Workflow проверяет наличие `ANDROID_KEYSTORE` в preflight, но не проверяет наличие трёх остальных Android-секретов до сборки. Нужна проверка всех значений без их вывода и `apksigner verify` для обеих release APK перед публикацией.
3. Нужны GitHub Actions Secrets `ANDROID_KEYSTORE` (base64 существующего постоянного keystore), `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. По метаданным GitHub все четыре сейчас отсутствуют. `UPDATE_SIGNING_KEY` присутствует, но он подписывает манифест обновлений, а не Android APK. Значения секретов не читались.
4. От владельца проекта требуется выяснить, распространялся ли Mobile/TV release APK вне GitHub и сохранился ли **его исходный постоянный Android Keystore**. Если да, нужно предоставить для локальной сверки сертификат или путь к исходному keystore и затем самостоятельно добавить четыре Android-секрета в GitHub Settings, не отправляя ключ и пароли в чат. Если постоянного ключа не было, требуется отдельное решение о первом production-ключе и миграции существующих debug-установок. В рамках аудита новый ключ не создавался.
