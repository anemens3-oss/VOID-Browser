# VOID 2.0 — Phase 02, производительность

Статус — IN_PROGRESS. Выполнен первый измеренный блок для текущего Electron приложения. VOID на Gecko ещё не интегрирован, поэтому полная готовность Rust Core + Gecko за 1,5 сек НЕ подтверждена.

## Реальная исходная точка

Phase 01 подтвердил только внешний Rust process/render probe Firefox. Нельзя использовать время screenshot этого probe как время готовности браузера. Рабочее приложение остаётся Electron/Chromium. Локально Rust и Firefox не установлены; Chrome и Brave доступны.

Архитектурные источники — main.js startup, emit/snapshot, store.init, adblock.init, profile.js, ui.js render, существующие bench-compare.js и bench-wallpaper-ipc.mjs. Старый bench-compare содержит путь другого пользователя к Firefox и называет fresh-profile запуск cold, поэтому для этого блока добавлены отдельные сценарии с явным описанием условий.

## Изменение

main.js раньше дважды синхронно читал и JSON.parse одного state.json — для early flags и для загрузки профиля после app.ready. Теперь сохраняется результат первого чтения до инициализации профиля, затем ссылка сбрасывается. При неудаче первого чтения используется асинхронный повтор. Sandbox, TLS, фильтрация флагов, расширения и блокировщик сохраняются.

Это небольшое сокращение работы на критическом пути. Нового Rust Core, Gecko lifecycle scheduler и memory manager в этом блоке не создано.

## Методика и оборудование

Windows 10.0.19045, Intel Core i7-10750H, 12 logical CPUs, около 16 GB RAM. 20 повторов до и 20 после, отдельные тестовые user-data-dir, одинаковый синтетический профиль с 5000 записями истории, без расширений. Splash выключен в тестовом профиле, поэтому результат не включает выбранную пользователем загрузочную анимацию.

Это fresh-profile запуск с тёплым кэшем ОС. Настоящий OS-cold запуск не измерен. Не очищались системные кэши, не закрывались приложения пользователя. Время считается от вызова автоматизации до успешного ввода в адресную строку, включает overhead Playwright. Наблюдение первого окна через driver не равно точному native show event. Готовность content engine для полноценной навигации и Gecko readiness отдельно не инструментированы.

Локальные измерения выполнены с сохранёнными незакоммиченными правками widgets.css/widgets.js/test-stage16-widgets.mjs, одинаковыми в обеих сериях. Они не входят в performance commit. Следовательно, локальные цифры не являются точным тестом чистого CI snapshot. Для чистого snapshot запускается packaged benchmark отдельно.

## Измерения

| Метрика | До | После |
|---|---:|---:|
| Наблюдаемая готовность ввода, median, 20 запусков | 1222,7 мс | 1190,5 мс |
| Наблюдаемая готовность ввода, P95 | 1917,1 мс | 1325,3 мс |
| Максимум наблюдаемой готовности ввода | 7812,6 мс | 1759,5 мс |
| Сумма working set процессов Electron при готовности, median | 388,50 МиБ | 389,08 МиБ |
| Два чтения/parse против одного, isolated median, 20 пар | 16,00 мс | 7,92 мс |

Улучшение median полного запуска около 32 мс не следует считать доказанным эффектом только этой правки. Серии выполнялись последовательно, OS cache и фоновая нагрузка не контролировались. Микрозамер чередует порядок before/after, файл 462966 байт; он запускался во время части серии after и мог влиять на неё. Это дополнительное ограничение интерпретации. Сокращение повторной работы подтверждено кодом и isolated sample, превосходство по общему времени запуска не установлено.

Рабочие множества могут включать разделяемые страницы. Их сумма не является PSS или уникальной физической памятью. CPU samples сохранены в raw JSON, не используются для утверждения о снижении CPU. Утечки и длительная RAM/CPU стабильность пока не проверены.

## Предварительное сравнение страниц

Одинаковая HTML/JS fixture на локальном HTTP server, 2000 DOM элементов и проверка ввода. По 20 загрузок, без установленных расширений, один компьютер. Это протокольные page navigation + input measurements, включая overhead автоматизации; не browser startup и не интернет-сайты.

| Браузер | Median | P95 |
|---|---:|---:|
| VOID Electron | 356,95 мс | 406,25 мс |
| Chrome | 272,73 мс | 324,73 мс |
| Brave | 273,44 мс | 328,83 мс |
| Firefox | Не установлен | Не измерено |

VOID в этом сценарии медленнее. Сопоставление desktop engines дополнительно ограничено разными production конфигурациями и способом подключения Playwright. Chrome/Brave запускаются с настройками автоматизации, VOID сохраняет свой startup. Это предварительный диагностический тест, не рейтинг браузеров.

Сохранены rAF интервалы по 30 кадров на загрузку. Статическая страница и интервалы rAF не подтверждают 60/120 FPS реальных анимаций, скроллинга и видео. Нужен отдельный trace со workload и display refresh rate.

## Сценарии и исходные данные

- tools/bench-phase02-startup.mjs — 20 запусков, raw timings, engine version, process working set/CPU samples.
- tools/bench-phase02-profile-read.mjs — paired microbenchmark чтения/parse профиля.
- tools/bench-phase02-pages.mjs — 20 page loads VOID/Chrome/Brave, Firefox явно отмечается отсутствующим.
- research/phase02/startup-before.json и startup-after.json — все повторы.
- research/phase02/profile-read.json — paired samples.
- research/phase02/pages.json — page timings, rAF и фактические user agents.

## Очередь следующего измеряемого блока

1. Сначала пройти Phase 01 desktop engine gate. Пока собственного Gecko browser нет, пять milestones требуемой готовности для VOID 2.0 недоступны.
2. Ввести monotonic timestamps внутри процесса — window shown, UI painted, profile loaded, engine session ready, first tab ready, successful first navigation и input acknowledgement. Считать полную готовность по последнему обязательному событию.
3. Зафиксировать engine revision, Rust compiler, build type, профиль и workload. Выполнить 20 OS-cold и 20 warm запусков. OS-cold требует контролируемых reboot/cache условий, не переименования fresh profile.
4. Профилировать store/adblock init до создания окна. Параллелить только независимые операции после trace, не выпускать навигацию без защитных политик.
5. Снять traces 1/10/50 вкладок, p50/p95 input и frame times при переключениях, scroll, workspace/menu, видео. Фоновые вкладки с audio/WebRTC/downloads/form state не выгружать.
6. Проверить Rust allocations и Gecko process/PSS по отдельности. Повторить idle и длительное воспроизведение, crash recovery и tab restoration.
7. Добавить Firefox на тот же стенд и полноценный сравнительный adapter. Не переносить результаты CI runner в таблицу локального сравнения.
8. Проверить production installer/portable. Не объявлять весь Phase 02 завершённым по одному улучшению чтения файла.

## Проверки блока

40 локальных запусков с проверкой реального ввода выполнены. Все три доступных браузера прошли по 20 page navigations. Node syntax check main.js прошёл. AI core — 15/15, Stage 8 signature/integrity/vault/shortcut tests прошли. Новая Windows-сборка проверяется workflow на точном коммите отдельно.

Проект и Phase 02 остаются IN_PROGRESS. Цель ≤1,5 сек полной готовности Gecko, сравнение всех конкурентов, холодный запуск, долгие RAM/CPU замеры и 60/120 FPS пока не приняты.

## Windows production build verification

Собранный коммит — 91129a2d, версия 0.8.0-alpha.2. [Windows Actions](https://github.com/anemens3-oss/VOID-Browser/actions/runs/52758682948) выполнил 20 запусков упакованного EXE. Median observed input readiness — 504,20 мс, P95 — 532,46 мс. Raw data сохранены в research/phase02/startup-packaged-runner.json.

Runner — Windows 10.0.26100, AMD EPYC 9V45, 4 logical CPUs, около 16 GB RAM. Эти значения нельзя сравнивать с локальным Intel стендом как before/after. Gecko не используется. Измерение не доказывает ≤1,5 сек для полной Gecko-ready версии.

Workflow завершился SUCCESS. На runner прошли установка, запуск, packaged smoke test, повторная установка/обновление и удаление. Тестовый sentinel профиля сохранился после обновления и удаления. Доказательства ярлыков/иконок скачаны в .tools/phase02-install-evidence. Это проверка тестового профиля, не полный тест миграции реальных пользовательских данных.

Дополнительно локальный tools/test-phase02-fallback.mjs подтвердил загрузку default profile при отсутствующем и повреждённом state.json.

Локально скачаны оба EXE из Actions и проверены PE header, распаковка artifact ZIP и SHA-256.

| Файл | Размер, байт | SHA-256 |
|---|---:|---|
| .tools/phase02-windows/VOID-Browser-Setup.exe | 293636587 | FBA75839A211AB6588339E30CAAF0938E058654F61AB7259EF6BF604502565D4 |
| .tools/phase02-windows/VOID-Browser-Portable.exe | 584524143 | ACEA6D6A8BD3B60940E7FC4D3B98042E5C5DB613ADAC29B54474C1DC956E5B64 |

Installer и установленное приложение проверены на CI runner. Portable launcher отдельно локально не запускался. Публичный GitHub Release не создавался. Документационные коммиты после 91129a2d не меняют код упакованного приложения.
