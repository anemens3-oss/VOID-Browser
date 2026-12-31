# VOID Containers — Phase 04

Статус IN_PROGRESS. Текущий desktop VOID остаётся Electron. Реальная Gecko реализация находится в отдельном компоненте `src/containers/firefox` и проверяется на официальном Firefox, а не подменяется Electron partition или цветом вкладки. Подключение к собственному Gecko host и всем 11 VOID интерфейсам ещё не реализовано.

## Разделение ответственности

| Слой | Реальная ответственность |
|---|---|
| Rust `void-containers-core` | Схема политики, проверка имён/ID/store bindings, доменов, конфликтов, default container и обязательного подтверждения cross-container. Компиляция детерминированных правил с приоритетом длинного домена |
| Существующий Rust native host | Операция `containersCompile`; нет доступа к cookies или пользовательским файлам, нет запуска нового постоянного Windows процесса на контейнер |
| Gecko contextualIdentities | Настоящие `cookieStoreId` и origin attributes; хранение и изоляция веб-данных принадлежат движку |
| Gecko adapter | CRUD identity, метаданные/описания в extension storage, восстановление, управление вкладками, pre-request routing, временные контейнеры, UI |
| UI | Собственная панель управления, menu links, Gecko native tab color/name/icon, address-bar page action и toolbar badge |

Отдельный компонент не расширяет host permissions Smart Tools. Это предотвращает случайное включение его content scripts на всех сайтах после выдачи Containers разрешения webRequest/all_urls. Существующий Smart Tools не переписан и работает в Gecko контейнерах через их native tab context. Native host разрешает только два фиксированных extension ID — Smart Tools и Containers.

Rust workspace дополнен одним crate без новых внешних зависимостей. Native operation вызывается при изменении настроек, не на каждый запрос страницы. Скомпилированные правила и метаданные сохраняются атомарным storage.local API Firefox. При старте используется сохранённая политика. Изоляция не зависит от Rust JSON: её обеспечивает Gecko.

## Жизненный цикл

- После явного включения создаются Personal, Work, Shopping, Social, Banking и Custom. Чужие/существующие Firefox containers не присваиваются модулю и не удаляются.
- Поддержано до 256 собственных контейнеров, по 100 доменов на список, общий native payload до 1 MiB. Это защитные пределы, не обещание бесконечного количества.
- Изменяемы имя, описание, цвет, иконка, точные домены и поддомены, блокируемые домены. Поддерживаются канонические ASCII/IDNA имена и IPv4. IPv6 literal rules в первой схеме не поддержаны, обычное открытие IPv6 сайтов этим не ограничивается.
- Новая вкладка сначала получает настоящий store, затем адрес. Явное открытие может использовать другой аккаунт вопреки автоматической привязке домена.
- Перенос создаёт новую вкладку с новым store, затем закрывает старую после подтверждения. Не переносятся cookies, формы, sessionStorage и история переходов.
- Удаление запоминает tombstone до закрытия вкладок и вызова native identity removal; после сбоя очистка возобновляется. Чужие identities не удаляются.
- Временный контейнер открывается сразу; удаляется после закрытия последней вкладки. После сбоя пустые временные identities удаляются при старте.
- Контейнеры не используются в incognito. Firefox private store не превращается в обычный container и не копируется туда.

## Правила и защита запросов

Ручное управление не требует all_urls. Automatic routing отдельно запрашивает webRequest, webRequestBlocking и host access. Блокирующий обработчик устанавливается до первой отправки HTTP main-frame запроса. При перезапуске event page синхронный listener ждёт загрузки политики. Если разрешение отозвано, автоматические правила не показываются активными.

Обычная сессия может автоматически открыть GET в назначенном контейнере. Переход между двумя контейнерами останавливается и требует выбора на внутренней странице. URL не отправляется в целевой сайт до подтверждения. POST не переигрывается как GET; пользователь возвращается к исходной форме. Внутренние страницы используют token запроса, данные выводятся через textContent. Внешние content scripts не получают API управления.

Первый выбор относится к первому посещению домена в текущем браузерном сеансе. Только явная настройка «запомнить» создаёт постоянное правило. Блокируемые домены работают через request cookieStoreId для своего контейнера; это не отдельный Gecko ETP profile. Default ETP/DoH/proxy и ряд разрешений сайтов остаются общими.

Явный выбор другого аккаунта сохраняется внутри домена и его поддоменов, если правило включает поддомены. Поэтому redirect на www/auth того же назначенного домена не пересоздаёт текущую вкладку и не теряет sessionStorage. За пределами этой domain boundary снова применяются подтверждения. Для проверки удаления тест сначала подтверждает заполненные IndexedDB/Cache Storage в точно заданном тестовом Firefox profile, затем проверяет отсутствие cookies, баз localStorage/IndexedDB, записей Cache Storage и тел ответов удалённых stores.

Ошибки blocking callback обрабатываются fail-closed с сообщением в менеджере. Закрытие страницы выбора или отмена удаляют pending token, чтобы повторный переход не оставался заблокированным скрытым старым запросом.

## Границы изоляции и интеграции

- Cookies, local/session storage, IndexedDB, Cache Storage, Service Worker registry и auth проверяются реальными страницами, а не присвоением фиктивных значений в настройках.
- Shared browser history/bookmarks являются глобальными в Firefox. Полная маркировка и фильтрация истории/закладок в собственном VOID UI ещё требует интеграции с Gecko host. Это не готовая изолированная history database.
- Downloads и Smart Tools уже используют cookieStoreId/incognito из Phase 03. Совместимость с контейнерами этого компонента проверяется дополнительно; не заявлять совместимость всех расширений.
- Привилегированное расширение с cookies/all_urls может обращаться к нескольким stores. WebExtension не может запретить это другому разрешённому расширению. Для строгого per-container extension broker нужен собственный Gecko host. Нельзя обещать защиту от любого установленного расширения.
- Не обещается отдельное разрешение камеры/геолокации для каждого контейнера. Не создаются переключатели с фиктивной изоляцией permission manager.
- Контейнеры не скрывают IP и не устраняют fingerprinting. Нативная модель Gecko сама выбирает content processes; отдельная копия Firefox на контейнер не запускается.
- Developer XPI не подписан для production установки. Не отключаются addon signature validation, TLS, sandbox или site isolation.

## Проверки

`cargo test -p void-containers-core` проверяет границы доменов, конфликты, недопустимые stores и defaults. `tools/test-containers-gecko.mjs` запускает Firefox с отдельным тестовым профилем, две последовательные настоящие browser sessions и localhost страницы. Данные не читаются из пользовательского профиля.

Assertions — cookies/auth, local/session storage, IndexedDB, Cache Storage, SW, popup context, move without auth transfer, automatic pre-request route, redirect, first-visit chooser, temporary cleanup, browser restart и removal. Прогон Smart Tools повторно используется как regression check. Результат каждого сценария фиксируется отдельно.

Первый прогон [52789749245](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52789749245), df8c803e — Rust tests и Phase 03 regression прошли. В контейнерах прошли все storage isolation checks, два одновременных локальных аккаунта, popup inheritance, перенос без авторизации источника, временная очистка, routing до отправки cookies, подтверждённый cross-container и metadata restart. Проверка cookies после полного quit остановилась: тестовый cookie был session-only и закономерно истёк. Исправлен fixture с явным Max-Age=86400 для проверки постоянной авторизации. Сессионные cookies не сериализуются модулем и их срок жизни не продлевается скрытно. Итоговый повторный результат приведён ниже.

В [52906315973](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52906315973), d97f5d3a, прошли все web assertions обеих browser sessions, включая сохранение двух постоянных аккаунтов и storage после quit, POST refusal, отмену, блокировку домена только своего контейнера и ручной выбор аккаунта при subdomain redirect. Manager визуально просмотрен на 1366 и 500 px; исправлен контраст оригинальных иконок. Измерены initialize 183 ms и две локальные fixture tabs 355 ms; это не cold-start benchmark всего браузера и не RAM/CPU measurement.

Проверка каталогов остановилась: [52906945800](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52906945800) показал, что после асинхронного удаления Gecko оставляет quota metadata и SQLite schema Cache Storage с пустой morgue. IndexedDB исчезла. Поэтому усилена проверка содержимого: до удаления должны существовать заполненные caches/IDB, после удаления проверяются счётчики семи таблиц кеша, отсутствие тел ответов/IDB/localStorage и cookies удалённых userContextId. Проверка выполняется read-only, не удаляет файлы и не заменяет очистку Gecko. Пустая схема не считается пользовательскими данными; гарантированное forensic стирание файлов с диска не обещается. Итоговый прогон этой проверки приведён ниже.

Два реальных Google login не проверены — тестовые аккаунты/ручной вход не предоставлены. Локальные ACCOUNT_A/ACCOUNT_B являются проверкой движка, не Google authentication. Производительность всего Gecko/VOID и работа на всех 11 собственных layouts остаются открытыми.

## Проверенный блок 8fc2eaed

[Actions 52907596387](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52907596387) — SUCCESS. Rust/Linux, настоящий Firefox и Windows packaging/install jobs прошли. 35 web assertions в двух последовательных Firefox sessions и read-only проверка физического состояния хранилищ прошли. До удаления: три cache entries и заполненные IDB/localStorage; после удаления: семь cache tables по нулю, нет IDB/localStorage/тел ответов и cookies удалённых обычного/временного контейнеров. Пустая quota metadata/schema остаётся. Данные второго контейнера сохранены.

В этом прогоне initialize занял 937 ms, открытие двух локальных fixture pages — 272 ms. Эти единичные значения не доказывают оптимизацию запуска или низкое потребление RAM. Smart Tools regression и четыре Rust unit tests прошли. Скачанный native host отдельно проверен локально: containersCompile, отказ default/private stores, обязательное подтверждение.

Скриншоты manager, cards и 500 px страницы скачаны и просмотрены. Чёрные iconUrl Gecko на тёмном фоне исправлены CSS invert; повторный снимок подтверждает контраст. В XPI отсутствуют fixture/test scripts. Компонент XPI имеет developer-статус; production подпись Mozilla ещё не подготовлена.

Артефакты того же commit:
- [Gecko evidence](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52907596387/artifacts/18306760653)
- [Containers XPI](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52907596387/artifacts/18306377201)
- [Rust native host + OCR runtime](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52907596387/artifacts/18305848950)
- [Windows NSIS/portable 0.8.0-alpha.2](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52907596387/artifacts/18305344267)

Windows CI подтвердил install/launch/update/uninstall/profile preservation. Эта Windows сборка остаётся Electron и не является готовым desktop Gecko Containers продуктом. Production Release не создавался, PR не объединялся, ключи не менялись.

Для разработки компонент загружается временно через Firefox `about:debugging` → «Этот Firefox» → «Загрузить временное дополнение», файл `void-containers.xpi`. Native host подключается существующим `tools/register-smart-tools-host.ps1` к проверенному `void-smart-tools-host.exe`; `-Register` изменяет только HKCU и отказывается перезаписывать существующую регистрацию. На пользовательском ПК регистрация автоматически не выполнялась. После разрешений и явного «Включить контейнеры» создаются шесть owned identities. Это developer workflow, не бесшовная установка в VOID EXE.

## Локальная поставка и следующая точка продолжения

Версия EXE 0.8.0-alpha.2, build commit `8fc2eaedc8d6b6218b2b3aba3e8b47777e8f97b0`. Последующий commit документации не меняет эти EXE.

| Файл относительно проекта | Размер, bytes | SHA-256 |
|---|---:|---|
| `.tools/phase04-8fc2eaed/windows/VOID-Browser-Setup.exe` | 293693665 | `8169E71D1086D5A78D6D5244C9100D3AAF047C96B04909C3A3DBBFF16C90DC59` |
| `.tools/phase04-8fc2eaed/windows/VOID-Browser-Portable.exe` | 584652709 | `CA60939C99CC55B246FDADE910B65B8065B46CF62F17C43678274027347D85A7` |

Архив скачан целиком и проверен по GitHub artifact SHA-256 `34a8697b12a29a06733745f1c19bc03d122cba1a11139c7938fef4844ad87072`. Хеши отдельных EXE совпали с CI; `7z t` обоих файлов прошёл. EXE не имеют Authenticode подписи. Windows CI проверил чистую установку/запуск/обновление/удаление с сохранением профиля. Локально portable запущен с новым профилем: running/windowCreated/isolatedProfileCreated=true. Результат в `.tools/portable-smoke-60e7a492-0f63-446b-871a-16d87fbb6f5a/result.json`. Начальная попытка локального smoke не смогла прочитать список процессов; повтор с доступным системным API завершился успешно. Работающий пользовательский экземпляр не закрывался.

Список изменённых модулей: `void2/crates/containers-core`, workspace/lockfile, Rust native host, `src/containers/firefox`, native-host registration, Gecko fixture/driver, существующий `windows-stage.yml`, этот документ и PROJECT_STATUS/TASKS/CHANGELOG. Применены frontend-design и electron; доступный собственный Firefox WebDriver workflow использован вместо недоступного Chrome DevTools MCP. Пользовательские widget edits не включены.

Следующий незавершённый блок: настоящий desktop Gecko host и интеграция с 11 интерфейсами VOID. Нужны также scoped history/bookmarks/permission/extension broker, production подписанный XPI/native installer, отдельная проверка удаления SW registry, permissions revoke/upgrade/crash recovery, реальные Google accounts и длительные RAM/CPU measurements. Наличие работающего prototype не закрывает эти требования. Phase 04 и весь продукт остаются IN_PROGRESS.

## Первичные источники

- [Mozilla contextual identities и cookieStoreId](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Work_with_contextual_identities)
- [Contextual identity removal](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/contextualIdentities/remove)
- [Ограничения cookieStoreId в browsingData и глобальная очистка cache](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/browsingData/RemovalOptions)
- [Mozilla Multi-Account Containers о пересоздании вкладки](https://github.com/mozilla/multi-account-containers/issues/1029)
