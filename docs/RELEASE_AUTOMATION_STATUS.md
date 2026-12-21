# Проверка автоматизации релиза

Ветка codex/release-automation, черновик PR № 1. Основная ветка сохранена. Тест Manifest run 50662587803 успешен. Черновик automation-test-50662587803 содержит SHA256SUMS.txt, update-manifest.json, update-manifest.sig и test-public-key.pem. Проверены загрузка и скачивание каждого файла через GitHub API.

Реальные EXE/APK/AppImage этим тестом не публиковались. Production workflow блокирует публикацию до наличия постоянных ключей и прохождения платформенных заданий. Постоянный Ed25519-ключ создан локально. Открытый ключ включён в исходники. Закрытый .tools/release-secrets/update-signing.pem исключён из Git. Передача в GitHub Secret отклонена automatic approval review как чувствительный экспорт, запрошено отдельное подтверждение пользователя. Передача не выполнялась. Android release keystore не найден.

Последняя проверка npm audit --omit=dev дала 0 уязвимостей. Локальные тесты signature/tampering/version пройдены. В первом CI Windows и Linux прошли, Android setup-android искал удалённый SDK tools. Исправление packages: platform-tools отправлено. Повторный запуск 50662938816 проверяет четыре задания, Android Mobile/TV собираются в одном задании.

CI не подтверждает полную визуальную точность, реальную установку на всех устройствах, подпись iOS или обновление с предыдущей версии. Эти пункты остаются открытыми. Существующие неподписанные сборки R6 находятся отдельно и не объявлены production релизом.

Повторный CI 50663114992 завершился success. Все четыре задания successful — desktop Windows, desktop Ubuntu, Android (assembleMobileDebug и assembleTvDebug), iOS Simulator. Подтверждены сборки, тесты AI Core в desktop заданиях и локальные тесты выпуска. Инсталляция обновления между версиями на устройствах по-прежнему не проверена. Production релиз не опубликован.

## Постоянная подпись — повторная проверка

Пользователь самостоятельно добавил UPDATE_SIGNING_KEY. В коммите 78f9c1e0 тест использует этот Secret только на шаге подписи, затем проверяет подпись закреплённым src/update-public-key.pem. Шаг загрузки файлов не получает закрытый ключ.

Manifest test 50708605562 завершился success. Черновик automation-test-50708605562 содержит непустой automation-fixture.txt, update-manifest.json, update-manifest.sig и SHA256SUMS.txt. После скачивания через GitHub API независимо проверены подпись закреплённым ключом, test=true, размер файла и SHA-256 по манифесту и SHA256SUMS.txt. Приватный ключ и его строки не обнаружены в логе задания. Значение секрета не выводилось.

Production workflow не запускался. Android signing key не изменялся. PR № 1 открыт и не объединён.

CI 50708610680 для коммита 78f9c1e0 завершён успешно. Windows, Ubuntu Linux, Android (assembleMobileDebug и assembleTvDebug) и iOS Simulator — success. Проверка относится к сборкам CI, а не к production signing или установке обновлений на устройства.
