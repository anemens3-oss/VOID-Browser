# VOID 2.0 — Instant Cold Start

Статус — IN_PROGRESS. Этот блок удаляет задерживающую заставку, предотвращает показ пустого UI-окна и добавляет проверяемые этапы запуска. Полный холодный запуск Rust + Gecko за 1–2 секунды пока не подтверждён.

## Что установлено на стенде

Текущий VOID — Electron/Chromium. Phase 01 подтвердил внешний запуск Firefox из Rust; собственной desktop Gecko integration ещё нет. Rust Core lifecycle и Gecko readiness нельзя измерить по запуску существующего Electron UI.

Read-only Get-PhysicalDisk обнаружил PC SN530 NVMe WDC 512GB и ARDOR GAMING m.2 NVME 1024Gb AL1288. Оба имеют MediaType SSD. HDD не обнаружен. WPR присутствует в Windows system32. Перезагрузка, очистка standby cache, изменение Fast Startup, дефрагментация и автозагрузка не выполнялись.

Старые 20 before/after runs в VOID_2_EXTREME_PERFORMANCE.md имеют тёплый OS cache. Ни эти измерения, ни данные GitHub runner нельзя называть запуском после включения компьютера. Пользовательские 17,5 сек Chrome являются наблюдением пользователя, не результатом нашего контролируемого теста.

## Реализовано

- Удалены startup video DOM и обработчик воспроизведения с таймером 4600 мс.
- launchSplash нормализуется в false, включая импорт старого профиля с true.
- Переключатели включения startup video удалены. Ролики остаются только явным предпросмотром в уже открытых настройках.
- Основной BrowserWindow создаётся show:false. Окно показывается после доверенного IPC из главного UI frame.
- UI ждёт активные stylesheet, document.fonts.ready, запрос пользовательских обоев, decode текущих DOM images и два requestAnimationFrame.
- Конечные стартовые CSS animations/transitions принудительно завершаются перед показом. Бесконечные внутренние анимации не используются как readiness gate.
- IPC валидирует отправителя и frame, допускает только один initial show. Неуспех подготовки стилей сообщает об ошибке, не выдаёт скрытый UI за готовый.
- Опциональная VOID_STARTUP_TRACE сохраняет только этапы и CPU/resource counters. В обычном запуске файл не создаётся.
- Убранное ранее повторное чтение state.json сохранено.

Это устраняет конкретные задержки UI и пустое окно текущей версии. Это не свидетельство инициализации первого Gecko context.

## Карта старта и определения времени

| Этап | Источник | Что означает |
|---|---|---|
| Вызов launch | внешний monotonic timer benchmark/launcher | Программный запуск, не физический клик по ярлыку |
| mainEntryMs | process.uptime() в начале main.js | Node runtime uptime, не OS-level timestamp создания процесса |
| profileLoadedMs | после profile normalization | Доступны настройки, история, закладки |
| extensionsReadyMs | после store.init | Завершилась существующая загрузка расширений |
| protectionReadyMs | после adblock init/configure | Критичная защита не отложена за первый показ |
| windowCreatedMs | после конструктора hidden window | Окно ещё не показано |
| uiPaintedMs | trusted renderer callback | CSS/fonts/images readiness + два кадра, не аппаратный scanout дисплея |
| windowShownMs | после win.show | API показа вернулся; OS compositor не инструментирован |
| Gecko ready | null | Gecko в действующем приложении отсутствует |
| First content context ready | null | Отдельный content milestone пока не реализован |
| Address input | Playwright fill + native window visibility | Проверяется реальный ввод |
| First navigation | отдельный page benchmark прошлого блока | Не входит в объявление полной готовности этого блока |

process.resourceUsage относится только к main process. fsRead/fsWrite — runtime/OS counters; это не количество физических HDD операций. Для физического I/O и hard faults требуется ETW/WPA. Данные не содержат URL, cookie, истории, credentials или содержимого страниц.

## Найденные издержки и выбранный путь

Фактическая startup video ветка могла оставлять overlay до завершения видео или таймера 4600 мс. Старый benchmark отключал её настройкой, поэтому старую median нельзя использовать как before/after удаления заставки для обычного пользователя.

Из предварительных 20 warm runs до последнего ожидания image decode — median Node milestones main entry 67,81 мс, profile 298,27 мс, extensions 332,35 мс, protection 386,55 мс, window creation 433,12 мс, UI callback 784,51 мс, show API 815,38 мс. Разность двух медиан — ориентир, не median длительности операции. Сырые данные — research/phase02/startup-painted.json. Это показывает значимость UI/scripts/CSS и этапа до profile ready, но не раскладывает disk I/O, defender, Node require и engine startup по отдельности.

Выбран вариант без постоянного фонового процесса — удаление заставки, единый parsed profile и явный paint/show gate. Новый gate повышает честность наблюдения, а не обязан уменьшать время первой видимой поверхности.

## Архитектурные варианты

| Вариант | Применимость | Ограничения и решение |
|---|---|---|
| Обычный запуск без helper | Текущий основной режим | Нет предзагрузки и постоянной RAM overhead; основной объект cold тестов |
| Чтение ограниченного набора файлов после logon | Кандидат для HDD | Улучшает только file-cache; не инициализирует Gecko. Требует 20 A/B runs и измерения диск/CPU. Не реализован и не включён |
| Фоновый engine host | Только после настоящего Gecko embedding | Может держать runtime/context готовым, но расходует RAM и усложняет security/update lifecycle. Не реализован |
| Mozilla startup cache и packaging | Для pinned Gecko source build | Сохранять поддерживаемые механизмы cache invalidation; не переносить cache между несовместимыми engine builds |
| Native/PGO/LTO build и linker layout | После измеряемой source build | Проверить release toolchain и cold fault trace, не делать вывод по debug executable |
| Ленивые AI/settings providers | После trace критического пути | Не откладывать protection, нужные extensions и profile доступ до первой навигации |
| Отключение функций/защиты | Не применяется | Нарушает условия задачи |

Предлагаемый предел будущего опционального file warmer — один короткоживущий процесс, ограниченные allowlisted install files, не более 32 MiB чтения и 500 мс wall budget, buffer 1 MiB, без открытия user profile/сети и без удержания engine. Это проектные лимиты, не измеренные или гарантированные свойства существующего модуля. По умолчанию off, с отменой и отключением при battery/pressure. Для engine-host нельзя обещать те же лимиты, бюджет нужно измерять отдельно. Подготовленный запуск всегда маркировать отдельно от cold.

## HDD

Установленная версия уже использует Electron ASAR; повторная упаковка всех JS в «ещё один архив» не гарантирует уменьшения faults. Portable EXE имеет отдельную стоимость распаковки runtime и speech resources; её нельзя исключать из времени клика по portable. Для установленного приложения ярлык должен указывать на установленный browser executable.

Следующий HDD эксперимент должен измерять random/sequential reads, hard faults и файлы на критическом пути. Сначала сравнить installed и portable на одном HDD, затем текущий archive layout и изменённый layout. Сохранять source maps для анализа отдельно от критичных runtime files. Не применять UPX/дефрагментацию/глобальное изменение антивируса без отдельного основания и проверки.

HDD throughput не эмулируется тайм-аутами. Скопировать файл на другой SSD не эквивалентно HDD.

## Настоящий cold-start протокол

1. Выделить тестовый компьютер или согласованное окно перезагрузок. Записать OS build, firmware, модель и media type диска, приложение и engine revision, профиль, extensions, power mode.
2. Отделить полную загрузку ОС от hybrid Fast Startup. Не менять настройку пользователя автоматически. После загрузки не запускать браузер заранее и не обращаться к его ресурсам диагностикой до измерения.
3. Собирать boot/process/disk ETW и точно отмечать запуск ярлыка. Фиксировать prefetch/SysMain и защитные сканирования как условия, не отключать их ради результата.
4. Один cold candidate на конкретный браузер в boot. Рандомизировать browser order по boot cycles. 20 повторов каждого statistically compared сценария, отдельные серии SSD/HDD и prepared/unprepared.
5. Boot ID сам по себе не доказывает cold cache или отсутствие предыдущего процесса. Для этого нужны процессные/файловые трассы. Потерянные ETW events делают вывод неполным.
6. Повторный запуск в той же загрузке маркировать repeat/warm. Явно подготовленный запуск маркировать prepared.
7. Останавливать общий таймер только после всех engine/context/profile/input/navigation milestones. Если хотя бы один не измерен, итоговая full readiness — NOT VERIFIED.
8. Не обрывать пользовательские сессии, не очищать глобальные кэши и не перезагружать рабочую машину автоматически.

tools/measure-postboot-start.ps1 — однократный collector с boot timestamp, launch PID, внешним временем ожидания trace и внутренними milestones. Он не регистрирует автозагрузку и не перезагружает Windows. Scenario postboot-candidate не выставляет coldStartAccepted=true. cacheState остаётся UNVERIFIED. Запускать с NEW output directory. Аргументы могут задавать отдельный профиль. Сам collector не чистит и не перезаписывает пользовательский профиль.

## Проверки и незавершённое

tools/test-instant-start.mjs проверяет все 11 профилей — сохранённый launchSplash=true, отсутствие startup video, native visibility после paint и реальный ввод. tools/bench-phase02-startup.mjs дополнен проверкой native visibility и сохраняет startup trace каждого из 20 запусков.

Collector протестирован в режиме repeat на отдельном профиле, измерено 932,74 мс до trace; coldStartAccepted=false, geckoReady=false. Это одиночная проверка работоспособности инструмента, не статистический результат.

Пользовательские незавершённые widgets.css/widgets.js/test-stage16-widgets.mjs сохраняются отдельно и не входят в startup commit. Локальные warm измерения включают эти одинаковые фоновые правки; чистый snapshot проверяется отдельным Windows build workflow.

Открытые блокеры — нет собственной desktop Gecko интеграции, нет HDD, нет 20 контролируемых boot cycles и ETW данных физического I/O. Firefox comparison на этом компьютере не выполнен. Фоновая подготовка только исследована, два её сценария не измерены. 60/120 FPS, длительная RAM/CPU стабильность и 1–2 секунды настоящего cold full readiness не приняты.

## Источники

- [Electron BrowserWindow, show:false и ready-to-show](https://www.electronjs.org/docs/latest/api/browser-window/)
- [Microsoft, Fast Startup и полная загрузка](https://learn.microsoft.com/en-us/windows/win32/power/system-power-states)
- [Microsoft, disk/memory profiling](https://learn.microsoft.com/en-us/windows/apps/performance/disk-memory)
- [WPR, CPU/DiskIO/HardFaults/Loader](https://learn.microsoft.com/en-us/windows-hardware/test/wpt/recording-for-basic-system-diagnosis)
- [Firefox tree и startupcache](https://source.firefox.dev/docs/contributing/directory_structure.html)

## Локальные результаты нового UI gate

20 warm/fresh-profile запусков с native visibility check дали median 1056,93 мс и P95 1155,09 мс. Сырые данные — research/phase02/startup-painted-final.json. Серия выполнена после image decode/animation finishing, до исправления atomic trace publication и добавления CSS-background decode. Это близкий диагностический вариант, не измерение окончательного packaged snapshot и не cold старт. Последний snapshot измеряется в CI отдельно.

При повторной проверке обнаружена гонка чтения частично записанного trace JSON. Исправлена записью в уникальный temp file и атомарным rename. Все 11 startup profiles после этого прошли тест, дополнительная проверка окончательного кода выполняется в packaged workflow.

Дополнительная локальная проверка tools/test-startup-resource-failure.cjs подтвердила, что отсутствие CSS передаётся из preload как startup-failed до показа окна. Для ранних resource failures и render-process-gone добавлено явное сообщение об ошибке. Проверка не повреждает исходники или установку — используется отдельная HTML fixture в .tools.

## Итоговая production-проверка блока

[Windows Actions 52761864937](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52761864937) завершился SUCCESS, код приложения d7527dd7, версия 0.8.0-alpha.2. Собраны installer/portable. Прошли 20 packaged запусков, startup checks всех 11 профилей и installation/upgrade/uninstall smoke test с сохранением тестового sentinel.

Runner — Windows 10.0.26100, INTEL XEON PLATINUM 8573C, 4 logical CPUs, около 16 GB RAM. Median готовности ввода с native visibility check — 1655,16 мс, P95 — 2636,76 мс. Это хуже целевого P95 2 секунды даже для данного warm сценария. Эти цифры нельзя сравнивать как before/after с предыдущим AMD EPYC runner. Сырые данные — research/phase02/startup-instant-packaged.json.

В этой серии подробный startup trace сохранён только в 2/20 samples: benchmark читал файл слишком рано после async publication. Общие input/visibility timestamps и process metrics есть во всех 20 samples. Сам trace writer уже атомарен. В tools/bench-phase02-startup.mjs добавлено ожидание существования trace ПОСЛЕ фиксации interactiveMs; это исправление сбора данных не ускоряет измеряемое приложение.

## Отклонённые эксперименты

Локальный проверочный запуск 11 профилей с временно отключённым backgroundThrottling скрытого UI в большинстве случаев показал ожидание около 2–3 секунд. Этот вариант не принят. Отдельный эксперимент с capturePage перед win.show добавлял существенный readback overhead (обычно сотни миллисекунд) и тоже отклонён. Это exploratory observations, не сравнительная серия из 20 повторов и не доказательство одинакового эффекта на любом устройстве.

В итоговом коде остаются стандартный throttling и два requestAnimationFrame. Принудительный screenshot и временное отключение throttling в production EXE не включены. Запланированный отдельный CI A/B для отклонённых вариантов не запускался. Приложение совпадает с проверенным d7527dd7; последующие изменения касаются документации и benchmark tools.

Локальные EXE скачаны из run 52761864937 и проверены распаковкой artifact, PE header и SHA-256.

| Файл | Байт | SHA-256 |
|---|---:|---|
| .tools/instant-start-windows/VOID-Browser-Setup.exe | 293636657 | 9C747FDEBC34E300ABB5B318EF8BBC3D139FBB2387A3D100460EFF1CDBD4F8AB |
| .tools/instant-start-windows/VOID-Browser-Portable.exe | 584526097 | A082DCCE9CB550AD7078AA95DD7ECCF059BAF4E58B38798CD4AA79911BE459F4 |

Installer и установленное приложение проверены на CI runner. Portable launcher отдельно локально не запускался. Новые ролики, startup helper, preload service или production GitHub Release не создавались. Phase 02 остаётся IN_PROGRESS.
