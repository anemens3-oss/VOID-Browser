# Исправление подготовки Android production-подписи

Работа выполнена в ветке `codex/release-automation` для PR #1. Production Release не запускался, PR не объединялся, ключи и пароли не создавались и не добавлялись в GitHub.

## Изменённые файлы

- `.github/workflows/release.yml`: preflight проверяет наличие всех четырёх Android-секретов до сборки; подготовка keystore выполняется скриптом; после release-сборки проверяются подпись, сертификат и package ID обоих APK перед загрузкой артефактов и публикацией.
- `.github/workflows/ci.yml`: Android CI проверяет синтаксис и пути скрипта, затем собирает оба debug flavor.
- `tools/android-signing.mjs`: путь вычисляется от расположения скрипта, а не от текущего каталога; секреты не выводятся; существующие файлы подписи не перезаписываются. Файл `android/release.jks` и свойство `storeFile=release.jks` теперь указывают на один путь. Проверка APK отклоняет неподписанные и Android Debug сертификаты и требует одинаковый SHA-256 у Mobile/TV.
- `VOID_ANDROID_PRODUCTION_SIGNING.md`: ручное создание и резервное хранение ключа, четыре GitHub Secrets, локальные команды проверки.
- `VOID_ANDROID_SIGNING_AUDIT.md`: ранее выполненный аудит включён в PR для истории решения.

## Проверки

- `node --check tools/android-signing.mjs` — успешно.
- `node tools/android-signing.mjs paths` из корня проекта и из другого каталога — оба раза указан один и тот же `android/release.jks`.
- `node tools/android-signing.mjs check` и `prepare` без секретов — ожидаемый отказ с именами четырёх отсутствующих секретов; файлы `android/release.jks` и `android/keystore.properties` не созданы.
- `node tools/release-test.mjs` — успешно.
- Локальная `assembleMobileDebug assembleTvDebug --offline` не дошла до сборки: в локальном Gradle-кеше нет Android Gradle Plugin 9.2.1 и Kotlin plugin 2.4.21; также Gradle сообщил об ошибке записи отчёта по пути с кириллицей. Проверка Android-сборки переносится на GitHub CI.
- [GitHub CI, запуск 50710559536](https://github.com/anemens3-oss/VOID-Browser/actions/runs/50710559536): Android job **success**. Внутри успешно выполнены `node --check`, проверка путей и `assembleMobileDebug :app:assembleTvDebug`. iOS Simulator, Windows и Linux jobs также завершились успешно. Production release-сборка не запускалась, поскольку четыре Android-секрета пока отсутствуют.

## Осталось

Владелец вручную создаёт один постоянный Android Keystore, проверяет и сохраняет резервную копию, затем добавляет `ANDROID_KEYSTORE`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` в GitHub Actions Secrets по инструкции. `UPDATE_SIGNING_KEY` не меняется. После этого нужна непубликуемая release-сборка с `apksigner verify --print-certs` для Mobile и TV; Production Release до её успешной проверки не запускать. Старые debug-установки не будут обновляться новым production-ключом, что подтверждено владельцем как допустимое.
