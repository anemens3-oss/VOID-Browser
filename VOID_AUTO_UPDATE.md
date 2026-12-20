# Выпуск и обновления VOID

Подготовлена ветка codex/release-automation. В ней сохранена предыдущая работа R6 и объединён актуальный origin/main e4585864. Основная ветка не перезаписана. [Черновик PR № 1](https://github.com/anemens3-oss/VOID-Browser/pull/1).

## Проверено

- Test Manifest успешно завершился на GitHub Actions, запуск 50662587803. Создан отдельный draft automation-test-50662587803. Четыре файла загружены и скачаны обратно с побайтовым сравнением. В тесте применён временный Ed25519-ключ. Такой манифест помечен test и отвергается приложением.
- Локальные тесты обнаруживают неверную подпись, изменение содержимого и порядок alpha/beta/rc/stable.
- npm audit --omit=dev не обнаружил уязвимостей на момент проверки. Полный аудит devDependencies не завершён.
- CI запущен через PR для Windows, Linux, Android Mobile/TV и iOS Simulator. Результат каждого запуска нужно сверить до слияния.
- Production Release остановится до сборок при отсутствии секретов подписи. Опубликованные версии никогда не перезаписываются. Сначала загружается draft, проверяются скачанные файлы, затем публикуется. Сбой оставляет draft для диагностики.
- Версия 0.8.0-alpha.2 и versionCode 9 записаны в release-config.json. tools/release.mjs version синхронизирует package.json, package-lock.json, Gradle, Xcode и CHANGELOG. У iOS MARKETING_VERSION содержит только числовую часть, CURRENT_PROJECT_VERSION соответствует Android.
- В меню Chrome добавлена проверка обновлений. Она проверяет подпись до использования содержимого, отбрасывает тестовые манифесты и открывает подтверждённый релиз. Фоновая проверка, скачивание с прогрессом, автоматическая установка, откат и обновление Android ещё не реализованы. Обновление между двумя установленными версиями не подтверждено.

## Одноразовая настройка

Для постоянного подписания выполнить node tools/release-key.mjs. Он создаст открытый ключ src/update-public-key.pem и закрытый .tools/release-secrets/update-signing.pem. Второй файл исключён из Git. В Settings → Secrets and variables → Actions → New repository secret добавить UPDATE_SIGNING_KEY с содержимым закрытого файла. Сохранить резервную копию закрытого ключа. Не отправлять его в чат и не менять после выпуска клиентских приложений без процедуры ротации.

Для Android нужны секреты ANDROID_KEYSTORE (base64 существующего ключа релизной подписи), ANDROID_STORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD. Использовать тот же ключ, которым подписывались ранее устанавливаемые release APK. Debug-ключ не подходит для production. Замена ключа может запретить обновление существующих установок. Автоматически новый Android-ключ не создавался.

GITHUB_TOKEN выдаёт Actions, PAT в workflow не нужен. Права по умолчанию contents:read, только задания публикации имеют contents:write. Production workflow запускается вручную после слияния проверенного PR. Для новой версии сначала выбрать номер выше последней опубликованной и увеличить androidVersionCode, выполнить tools/release.mjs version, проверить diff, тесты, commit и push. В дальнейшем этот процесс выполняет Codex по запросу.

## Ограничения

Подпись манифеста не заменяет Authenticode, notarization или Android signing. Windows EXE пока без Authenticode. iOS собирается без подписи для Simulator, IPA и TestFlight не публикуются. Linux AppImage/deb ещё не прошли удалённую сборку. APK публикуются только при наличии постоянного Android-ключа.

Стандартные hosted runners публичных репозиториев бесплатны согласно [правилам GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Используются стандартные windows-latest, ubuntu-latest, macos-latest, без larger runners и расписаний. Временные build artifacts хранятся один день. Платные услуги не включались.

Release нельзя считать готовым, пока CI, проверка runtime и реальное обновление не пройдены на заявленных платформах. Оставшийся ручной шаг относится к постоянным ключам подписи. Черновики тестовых релизов не удаляются автоматически.
