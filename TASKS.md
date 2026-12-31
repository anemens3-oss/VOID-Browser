# Следующие задачи P · A · E · S

- Phase 05, `codex/paes-phase05`: код `74dce809`, Actions 52912953962 SUCCESS; итоговые NSIS/portable и evidence в `.tools/phase05-74dce809/`. Не повторять пройденные тесты без изменения кода. Продолжить полный visual audit меню/диалогов/всех состояний по восстановленным E: references, отдельно переход с прежнего VOID installer на новое имя, и security gaps из `PAES_PREMIUM_UI_SECURITY.md`. Приоритет архитектуры — desktop Gecko host перед engine-level fingerprinting/TCP/bounce protection. Нужны Safe Browsing/download reputation, per-site policies, очистка по расписанию и длительные CPU/RAM. Старые исходные logo media не удалены с диска; исключение из дистрибутива проверено. Не публиковать production release и не менять ключи.

- Phase 04 — `codex/void2-containers`, код `8fc2eaed`, Actions 52907596387 SUCCESS. Проверка удаления содержимого хранилищ и stage 404 EXE завершена, артефакты `.tools/phase04-8fc2eaed/`. Следующий блок — собственный desktop Gecko host и подключение Containers к VOID UI, scoped history/bookmarks/permissions/extension broker. Дополнительно проверить реальные Google accounts, registry очистку SW, отзыв разрешений/upgrade/сбой восстановления и длительные CPU/RAM. Не повторять пройденные storage и Windows install проверки без изменения кода. См. `VOID_CONTAINERS_ARCHITECTURE.md`.

- VOID 2.0 Phase 03, `codex/void2-smart-tools` — ee1647be проверен и собран, Actions 52784484244 SUCCESS, EXE и prototype сохранены в `.tools/phase03-ee1647be/`. Следующий обязательный блок — настоящий desktop Gecko host перед подключением Smart Tools к 11 интерфейсам. Затем production установка XPI/native host и лицензионная проверка OCR dependencies, Firefox restart/permissions lifecycle, реальные сайты каждого инструмента и длительные CPU/RAM тесты. Windows OCR runtime/models и дефект onboarding первого запуска уже исправлены; их аудит не повторять. Продолжение в `VOID_SMART_TOOLS.md`. Сохранять отдельные незакоммиченные правки виджетов.

- Stage 3: продолжить визуальную сверку меню и панелей профилей с оригинальными браузерами. Скриншоты Electron доступны в `.tools/visual-captures/stage3/`. Проверить погодный виджет с реальным городом и сохранение пользовательских обоев после перезапуска.

1. Продолжить Stage 1: проверить перенос вкладок между окнами, загрузки, расширенные операции закладок, остальные контекстные меню и горячие клавиши в Electron. Исправить обнаруженные дефекты.
2. Сравнить вкладки всех 11 профилей с оригинальными снимками при нормальной и узкой ширине, включая длинные заголовки, favicon и закреплённые вкладки. Снимки текущего блока: `.tools/visual-captures/stage1/`.
3. Проверить приватность на реальных сайтах: разрешения, изоляцию и очистку приватной сессии, поведение cookies и совместимость входа на сайты. Реализацию блокировки сторонних cookies добавлять только с проверкой контекста сайта верхнего уровня.
4. Измерить холодный и тёплый запуск, YouTube и GitHub на текущем ПК; найти доступный Firefox и провести сравнение в одинаковых условиях. Затем исправить следующий измеренный узкий участок. Исправление дублированных запросов обоев описано в `VOID_PERFORMANCE_REPORT.md`.
5. Проверить голосовой ввод с реальным микрофоном на русском и английском, длительную сессию и качество Microsoft Pavel. Wake word не включать без отдельного согласия и проверки расхода ресурсов.
6. Расширить безопасные браузерные инструменты AI: закладки, чтение, прокрутка, DOM-элементы, подтверждения опасных действий и отмена.
7. Продолжить остальные незавершённые функции Windows. Другие платформы сейчас не разрабатывать.

Проект остаётся **IN_PROGRESS** до выполнения обязательных требований.

- Stage 2: проверить системные VPN и DNS на целевых сетях, подключить источник репутации и провести длительное профилирование.

- Stage 4: проверить длительную работу таймеров и системные уведомления на других конфигурациях Windows.
- Stage 5: проверить расширения на реальных сайтах, разрешения отдельных сайтов и фактическую фильтрацию uBlock. Electron не предоставил API declarativeNetRequest в тестовой странице.

- [ ] Проверить Stage 6 на физическом микрофоне с длинной русской диктовкой и оценить системный голос на слух.

- [ ] Проверить YouTube и внешние уведомления на сети с доступным DNS, длительное воспроизведение и системную печать.

- [ ] Проверить закреплённый значок VOID в интерактивной панели задач Windows после обновления оболочки.

- VOID 2.0 Phase 01 — после process probe требуется pinned Mozilla source build с Rust XPCOM модулем. Отдельно подтвердить native Windows UI surface, Fission, signed XPI и данные профиля. Описание находится в VOID_2_RUST_GECKO_ARCHITECTURE.md. Не считать внешний запуск Firefox готовым embedding.

- Phase 02 next — после desktop Gecko gate добавить внутренние monotonic readiness milestones, 20 cold/warm runs и Firefox adapter на том же стенде. Профилировать store/adblock critical path до новых оптимизаций. Raw measurements в research/phase02.

- Cold start next — требуется pinned desktop Gecko + first context milestone, HDD стенд и согласованная серия 20 reboot/ETW измерений каждого сценария. Не подменять cold запуском fresh profile, file warmer или CI runner. Collector не выполняет reboot/autostart/cache clearing.
