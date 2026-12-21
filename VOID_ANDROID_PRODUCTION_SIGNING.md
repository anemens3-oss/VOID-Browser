# Постоянная подпись Android Mobile и TV

Сейчас постоянного Android Keystore нет. Ранее собранные APK использовали Android Debug сертификат и не распространялись другим людям. После выбора нового production-ключа сохраните его на весь срок обновления приложения. Новый production APK не обновит старую debug-установку поверх неё.

## Создание и хранение

Создавайте ключ **вручную**, один раз, в безопасном локальном расположении. Пример для PowerShell из корня проекта (папка `.tools/` исключена из Git):

```powershell
New-Item -ItemType Directory -Force .tools/release-secrets | Out-Null
keytool -genkeypair -v -storetype PKCS12 -keystore .tools/release-secrets/void-android-release.jks -alias void-release -keyalg RSA -keysize 4096 -validity 10000
```

`keytool` запросит пароли интерактивно. Не передавайте пароли через аргументы командной строки, файлы в Git или чат. Можно выбрать другой безопасный путь; workflow не зависит от пути на вашем компьютере. Сохраните резервную копию keystore в отдельном защищённом месте и запишите alias и пароли в менеджере паролей. Убедитесь, что резервная копия читается. Потеря ключа или паролей может сделать обновление установленных APK невозможным.

## Четыре GitHub Actions Secrets

Откройте настройки **именно** [anemens3-oss/VOID-Browser](https://github.com/anemens3-oss/VOID-Browser/settings/secrets/actions) → *New repository secret*. Значения вводите только в GitHub, не отправляйте их в чат.

| Имя | Значение |
| --- | --- |
| `ANDROID_KEYSTORE` | Base64 полного файла keystore, одной строкой |
| `ANDROID_STORE_PASSWORD` | Пароль хранилища |
| `ANDROID_KEY_ALIAS` | Alias ключа (`void-release` в примере) |
| `ANDROID_KEY_PASSWORD` | Пароль ключа |

В PowerShell получите Base64 так, чтобы команда вывела его **только в буфер обмена**, а не в консоль или логи:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .tools/release-secrets/void-android-release.jks))) | Set-Clipboard
```

Вставьте буфер в значение `ANDROID_KEYSTORE` в GitHub и затем очистите буфер обмена. Не храните Base64 в исходниках: это тот же приватный ключ, только в другой кодировке. `UPDATE_SIGNING_KEY` — отдельный Ed25519-ключ для манифеста обновлений; его не меняйте.

## Безопасная проверка

До добавления секретов можно проверить пути и синтаксис без записи ключей:

```powershell
node --check tools/android-signing.mjs
node tools/android-signing.mjs paths
```

Команда `node tools/android-signing.mjs check` на GitHub Actions проверяет наличие всех четырёх переменных и выводит только имена отсутствующих. `prepare` выполняется лишь в production workflow после preflight, пишет keystore и `keystore.properties` в игнорируемые файлы `android/` и не перезаписывает существующие файлы. Gradle всегда ищет `android/keystore.properties` и разрешает `storeFile=release.jks` относительно Android-проекта, независимо от текущего каталога запуска. Android CI собирает только debug-варианты и не использует production-секреты.

Публичный отпечаток сертификата можно посмотреть без вывода приватного ключа:

```powershell
keytool -list -v -keystore .tools/release-secrets/void-android-release.jks -alias void-release
```

Команда интерактивно запросит пароль. Сохраните SHA-256 отпечаток для будущих сверок. После **непубликуемой** release-сборки проверьте каждый APK командой `apksigner verify --print-certs <путь-к-apk>`: Mobile и TV должны показывать один SHA-256 и не должны содержать `CN=Android Debug`. Скрипт `node tools/android-signing.mjs verify-apks` выполняет эти проверки и проверяет package ID обоих APK автоматически в release workflow до публикации.

Не запускайте Production Release до готовности всех четырёх секретов, проверки резервной копии и успешной непубликуемой сборки с новым ключом.
