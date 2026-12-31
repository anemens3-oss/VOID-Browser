<!--
  P · A · E · S — project README
  When the official website is launched, replace the "Website coming soon" link below.
-->

<div align="center">

# P · A · E · S

### Your web. Your space.

**Один браузер. Одиннадцать способов пользоваться интернетом.**

[![Windows](https://img.shields.io/badge/Windows-in%20development-111111?style=flat-square&logo=windows)](https://github.com/anemens3-oss/VOID-Browser)
[![Android](https://img.shields.io/badge/Android-in%20development-111111?style=flat-square&logo=android)](https://github.com/anemens3-oss/VOID-Browser)
[![Android TV](https://img.shields.io/badge/Android%20TV-in%20development-111111?style=flat-square&logo=androidtv)](https://github.com/anemens3-oss/VOID-Browser)
[![License](https://img.shields.io/badge/License-see%20repository-333333?style=flat-square)](THIRD_PARTY_LICENSES.md)

[**Исходный код**](https://github.com/anemens3-oss/VOID-Browser) · [**Загрузки**](https://github.com/anemens3-oss/VOID-Browser/releases) · **Официальный сайт — скоро**

</div>

---

## Текущая разработка

Phase 05 остаётся **IN_PROGRESS**. Проверенный Windows-код: "74dce809", Electron 45.8.3. [Установщик и portable — GitHub Actions](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52912953962/artifacts/18307849422). Production Release этого блока не публиковался. [Что работает и что ещё не реализовано](PAES_PREMIUM_UI_SECURITY.md). Внутренние IDs и каталоги прежнего VOID сохранены для совместимости данных.

## Загрузки

Опубликованные сборки доступны на [странице GitHub Releases](https://github.com/anemens3-oss/VOID-Browser/releases). Шаблон центра загрузок находится в [docs/downloads.html](docs/downloads.html). При размещении на статическом сайте он получает реальные файлы и размеры из GitHub API. iOS пока не распространяется.

Workflow Release по умолчанию только собирает артефакты. Публикация выпуска требует отдельного запуска с параметром `publish` и настроенных ключей подписи. Для тестовых Windows-сборок используйте Windows stage artifacts.

> **Статус проекта: Alpha.** P · A · E · S активно разрабатывается. Интерфейсы и платформенные версии находятся на разных этапах готовности. Не все функции могут быть доступны или стабильно работать во всех сборках.

## ✦ Что такое P · A · E · S?

P · A · E · S — экспериментальный браузер, который объединяет разные подходы к работе с интернетом в одном приложении. Выбирай интерфейс, который тебе нравится, и настраивай браузер под себя.

В проекте предусмотрено **11 дизайн-профилей**:

| Профиль | Идея интерфейса |
|---|---|
| Chrome | Знакомая компактная навигация |
| Firefox | Акцент на приватность и управление |
| Edge | Инструменты и быстрые действия |
| Safari | Минимализм и нижняя панель |
| Opera | Быстрый доступ и визуальные карточки |
| Brave | Приватность и блокировка трекеров |
| Vivaldi | Гибкая организация вкладок |
| Opera GX | Тёмный игровой стиль |
| Arc | Пространства и фокус |
| Zen | Минимализм и концентрация |
| VOID Original | Собственный фирменный интерфейс VOID |

Профили вдохновлены знакомыми браузерами и не являются официальными версиями или продуктами Google, Mozilla, Microsoft, Apple, Opera, Brave, Vivaldi, The Browser Company или Zen Browser.

## ✦ Возможности проекта

В зависимости от платформы и текущей сборки:

- Несколько дизайн-профилей в одном приложении.
- Вкладки и управление ими.
- Закладки и история.
- Загрузки файлов.
- Приватный режим.
- Защита от рекламы и трекеров.
- Управление разрешениями сайтов.
- Дополнения и расширения — с учётом совместимости платформы.
- VOID AI и подключение AI-провайдеров.
- Отдельная концепция интерфейса для Android TV.

Список реализованных функций и ограничений может меняться. Подробности смотри в [отчёте о возможностях Android](VOID_ANDROID_FEATURES.md), [аудите проекта](VOID_MULTIPLATFORM_AUDIT.md) и [журнале изменений](CHANGELOG.md).

## ✦ Интерфейсы

Ниже — скриншоты мобильных профилей из проекта.

<div align="center">
  <img src="android-profile-screenshots/profile-picker.png" alt="P · A · E · S — выбор профиля" width="31%">
  <img src="android-profile-screenshots/profile-safari.png" alt="Safari-inspired profile" width="31%">
  <img src="android-profile-screenshots/profile-chrome.png" alt="Chrome-inspired profile" width="31%">
</div>
<div align="center">
  <img src="android-profile-screenshots/profile-firefox.png" alt="Firefox-inspired profile" width="31%">
  <img src="android-profile-screenshots/profile-arc.png" alt="Arc-inspired profile" width="31%">
  <img src="android-profile-screenshots/profile-void.png" alt="VOID Original profile" width="31%">
</div>

## ↓ Скачать P · A · E · S

Все готовые публичные сборки будут размещаться на GitHub в разделе **Releases**.

<div align="center">

### [ОТКРЫТЬ РАЗДЕЛ ЗАГРУЗОК →](https://github.com/anemens3-oss/VOID-Browser/releases)

</div>

**Пока в Releases нет опубликованных установочных файлов.** Когда появится первый релиз, выбирай файл для своего устройства по инструкции ниже.

### 🖥️ Windows — компьютер и ноутбук

Для Windows планируются два варианта:

- **Installer (.exe)** — обычная установка P · A · E · S в Windows.
- **Portable (.exe)** — запуск без стандартной установки.

**Как установить:**

1. Открой [страницу Releases](https://github.com/anemens3-oss/VOID-Browser/releases).
2. Найди последнюю стабильную или предварительную версию.
3. В разделе Assets скачай `VOID-Browser-Setup.exe`.
4. Запусти установщик и следуй инструкциям.
5. После установки открой P · A · E · S через меню «Пуск».

Если хочешь вариант без установки, скачай `VOID-Browser-Portable.exe` и запусти его.

*Эти имена соответствуют настройкам сборки проекта. Ссылки на сами файлы появятся после публикации Windows-релиза.*

### 📱 Android — смартфон и планшет

Для Android будет отдельный APK-файл.

**Как установить APK:**

1. Открой [страницу Releases](https://github.com/anemens3-oss/VOID-Browser/releases) на телефоне.
2. Скачай файл мобильной версии P · A · E · S с пометкой **Android / Mobile APK**.
3. Открой скачанный APK.
4. Если Android попросит разрешение, разреши установку приложений из этого источника.
5. Нажми «Установить» и дождись завершения.
6. Запусти P · A · E · S.

**Важно:** скачивай APK только из официального репозитория P · A · E · S. Android может показать предупреждение для приложения, установленного не через Google Play.

### 📺 Android TV — телевизор и TV-приставка

Для телевизоров предусмотрена отдельная сборка с интерфейсом для большого экрана и управления пультом.

**Как установить:**

1. Открой [страницу Releases](https://github.com/anemens3-oss/VOID-Browser) на компьютере.
2. После публикации TV-релиза скачай файл с пометкой **Android TV APK**.
3. Перенеси APK на телевизор через USB-накопитель или доступный способ передачи файлов.
4. Открой APK на телевизоре и подтверди установку.

Также APK можно установить с компьютера через ADB, если на телевизоре включена отладка по сети или USB:

```bash
adb install VOID-Browser-TV.apk
```

Для установки через ADB компьютер должен видеть телевизор как подключённое Android-устройство.

*Мобильный APK и TV APK — разные варианты сборки. Для Android TV используй именно TV-версию.*

### 🍎 iPhone и iPad — в будущем

iOS-версия находится на этапе подготовки исходного кода. Для её сборки, подписи и распространения потребуются macOS и Xcode. Готового IPA и публикации в App Store пока нет.

Следи за обновлениями проекта — информация появится здесь после подготовки версии.

## ✦ Установка из исходного кода

Если хочешь самостоятельно собрать приложение, используй инструкции ниже. Это способ для разработчиков, а не обычная установка.

### Windows

Требуется Node.js 22.12 или новее и npm.

```powershell
git clone https://github.com/anemens3-oss/VOID-Browser.git
cd VOID-Browser
npm ci
npm start
```

Чтобы собрать установщик и Portable-версию:

```powershell
npm run dist
```

Результаты сборки создаются в каталоге `.tools/dist`.

### Android Mobile

Требуется JDK 17, Android SDK и Android Build Tools, настроенные для Gradle.

```powershell
git clone https://github.com/anemens3-oss/VOID-Browser.git
cd VOID-Browser/android
.\gradlew.bat assembleMobileDebug
```

### Android TV

Для отдельной TV-сборки:

```powershell
.\gradlew.bat assembleTvDebug
```

APK-файлы Gradle помещает в подкаталоги:

```
android/app/build/outputs/apk/
```

Debug-сборки предназначены для тестирования. Для публичного релиза необходима корректная release-подпись.

## ✦ Документация

| Документ | Описание |
|---|---|
| [CHANGELOG.md](CHANGELOG.md) | История изменений |
| [VOID_ANDROID_FEATURES.md](VOID_ANDROID_FEATURES.md) | Возможности Android-версии |
| [VOID_ANDROID_ARCHITECTURE.md](VOID_ANDROID_ARCHITECTURE.md) | Архитектура Android |
| [VOID_ANDROID_TEST_REPORT.md](VOID_ANDROID_TEST_REPORT.md) | Результаты тестирования Android |
| [VOID_MULTIPLATFORM_AUDIT.md](VOID_MULTIPLATFORM_AUDIT.md) | Аудит Windows, Android, TV и iOS |
| [EXTENSIONS_COMPATIBILITY.md](EXTENSIONS_COMPATIBILITY.md) | Совместимость расширений |
| [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) | Сторонние компоненты и лицензии |

## ✦ Официальный сайт

**Сайт P · A · E · S находится в планах.**

Позже здесь появится ссылка на официальный сайт с:
- описанием браузера и его возможностей;
- скриншотами и видео;
- страницей загрузок для всех платформ;
- инструкциями и документацией;
- новостями и журналом обновлений.

До запуска сайта используй этот GitHub-репозиторий как основной источник информации и загрузок.

## ✦ Обратная связь

Нашёл ошибку или хочешь предложить улучшение?

- [Сообщить об ошибке](https://github.com/anemens3-oss/VOID-Browser/issues)
- [Предложить идею](https://github.com/anemens3-oss/VOID-Browser/issues)
- [Посмотреть исходный код](https://github.com/anemens3-oss/VOID-Browser)

---

<div align="center">

**P · A · E · S**<br>
*Your web. Your space.*

© P · A · E · S — проект находится в активной разработке.

</div>
