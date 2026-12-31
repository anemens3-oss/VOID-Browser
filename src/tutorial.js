/* P · A · E · S — Interactive First-Launch Tutorial (RU + EN, 8 real-feature lessons)
 * Minimalist black-and-white Apple-style onboarding integrated into #welcome. */

const VOID_TUTORIAL_VERSION = 2;

function voidTutFmtKey(raw) {
  return String(raw || "")
    .replaceAll("Key", "")
    .replaceAll("Digit", "")
    .replace("Comma", ",")
    .replace("Period", ".")
    .replace("Slash", "/")
    .replace("Minus", "-")
    .replace("Equal", "=")
    .replace("BracketLeft", "[")
    .replace("BracketRight", "]");
}

function voidTutLessons(lang, keys = {}) {
  const k = (id, fb) => voidTutFmtKey(keys[id] || fb);
  const en = lang === "en";
  return [
    {
      id: "address-bar",
      gif: "assets/tutorial/address-bar.gif",
      eyebrow: en ? "Navigation" : "Навигация",
      title: en ? "Address Bar" : "Адресная строка",
      desc: en
        ? "One unified bar to open websites, search the web, and jump to suggestions from your history and bookmarks."
        : "Единая строка для открытия сайтов, поиска в интернете и мгновенных подсказок из истории и закладок.",
      steps: en
        ? [
            "Focus the centered bar or press the shortcut.",
            "Type a domain (e.g. github.com) or any search query.",
            "Use Up / Down arrows to pick live suggestions.",
            "Press Enter to open the site or run your search engine.",
          ]
        : [
            "Активируйте строку поиска или нажмите горячую клавишу.",
            "Введите адрес сайта (например, github.com) или поисковый запрос.",
            "Выбирайте подсказки стрелками Вверх / Вниз.",
            "Нажмите Enter, чтобы перейти на сайт или выполнить поиск.",
          ],
      shortcuts: [
        [k("address", "Ctrl+L"), en ? "Focus bar" : "Фокус на строку"],
        [k("reload", "Ctrl+R"), en ? "Reload" : "Обновить"],
        [k("back", "Alt+ArrowLeft"), en ? "Back" : "Назад"],
      ],
      caption: en
        ? "Live search bar with instant suggestions from history & bookmarks"
        : "Живая строка поиска с подсказками из истории и закладок",
    },
    {
      id: "tabs",
      gif: "assets/tutorial/tabs.gif",
      eyebrow: en ? "Multitasking" : "Многозадачность",
      title: en ? "Tabs & Spaces" : "Вкладки и пространства",
      desc: en
        ? "Switch smoothly between pages, pin frequent sites, restore closed tabs, and organize work with spaces."
        : "Быстро переключайтесь между страницами, закрепляйте важные сайты, восстанавливайте закрытые вкладки и разделяйте их по пространствам.",
      steps: en
        ? [
            "Open a new tab or close the active one with keyboard shortcuts.",
            "Cycle tabs with Ctrl+Tab or jump directly using Ctrl+1–9.",
            "Pin essential tabs so they stay compact and accessible.",
            "Switch spaces or split the window for side-by-side browsing.",
          ]
        : [
            "Создавайте и закрывайте вкладки одним сочетанием клавиш.",
            "Переключайтесь через Ctrl+Tab или сразу на вкладку 1–9.",
            "Закрепляйте нужные вкладки в компактном виде.",
            "Используйте пространства или разделение экрана на два сайта.",
          ],
      shortcuts: [
        [k("new", "Ctrl+T"), en ? "New tab" : "Новая вкладка"],
        [k("close", "Ctrl+W"), en ? "Close tab" : "Закрыть"],
        [k("pin", "Alt+P"), en ? "Pin tab" : "Закрепить"],
        [k("undo", "Ctrl+Shift+T"), en ? "Reopen closed" : "Восстановить"],
      ],
      caption: en
        ? "Per-browser tab styles with quick + and space folder controls"
        : "Стили вкладок с кнопками + и папкой пространства сразу рядом",
    },
    {
      id: "image-saving",
      gif: "assets/tutorial/image-saving.gif",
      eyebrow: en ? "Quick Capture" : "Быстрое сохранение",
      title: en ? "Quick Image Saving" : "Сохранение изображений",
      desc: en
        ? "Save original-quality images straight from any site — including YouTube thumbnails behind overlays — via Windows Save As."
        : "Сохраняйте изображения в исходном качестве с любого сайта (включая превью YouTube под слоями) через окно Windows «Сохранить как».",
      steps: en
        ? [
            "Move the mouse cursor over an image.",
            "Hold the ALT key.",
            "Click the left mouse button (links will not navigate).",
            "Choose a folder and confirm in the Windows «Save As» dialog — original filename and format are pre-filled.",
          ]
        : [
            "Наведите курсор мыши на нужное изображение.",
            "Зажмите клавишу ALT.",
            "Нажмите левую кнопку мыши (перехода по ссылке не будет).",
            "Выберите папку в окне Windows «Сохранить как» и подтвердите — исходное имя и формат подставятся автоматически.",
          ],
      shortcuts: [
        ["Alt + LMB", en ? "Open Save As dialog" : "Окно «Сохранить как»"],
        [k("saveActiveImage", "Alt+Shift+S"), en ? "Hovered image" : "Под курсором"],
      ],
      caption: en
        ? "Note: P · A · E · S asks for folder confirmation via native Save As rather than writing silently."
        : "Примечание: для безопасности P · A · E · S открывает «Сохранить как», а не пишет файл вслепую.",
    },
    {
      id: "downloads",
      gif: "assets/tutorial/downloads.gif",
      eyebrow: en ? "Files" : "Файлы",
      title: en ? "Downloads Manager" : "Менеджер загрузок",
      desc: en
        ? "Track active transfers, auto-rename duplicates, open files, or jump straight to your Windows Downloads folder."
        : "Следите за прогрессом загрузок, открывайте файлы, отменяйте активные скачивания и переименовывайте дубликаты автоматически.",
      steps: en
        ? [
            "Open the Downloads panel anytime from the toolbar or shortcut.",
            "Monitor progress, file size, and completion status.",
            "Click a completed item to open it or reveal it in Explorer.",
            "Use Ctrl+Alt+J to open the Downloads folder directly.",
          ]
        : [
            "Открывайте панель загрузок с панели или по горячей клавише.",
            "Контролируйте прогресс, размер и статус каждого файла.",
            "Нажмите на готовый файл, чтобы открыть его или показать в папке.",
            "Используйте Ctrl+Alt+J для быстрого перехода в папку загрузок.",
          ],
      shortcuts: [
        [k("downloads", "Ctrl+J"), en ? "Downloads panel" : "Панель загрузок"],
        [k("openDownloadsFolder", "Ctrl+Alt+J"), en ? "Open folder" : "Открыть папку"],
      ],
      caption: en
        ? "Saved by default in your system Downloads folder with duplicate protection"
        : "Файлы сохраняются в системную папку «Загрузки» с защитой от перезаписи",
    },
    {
      id: "bookmarks-history",
      gif: "assets/tutorial/bookmarks-history.gif",
      eyebrow: en ? "Library" : "Библиотека",
      title: en ? "Bookmarks & History" : "Закладки и история",
      desc: en
        ? "Save favorite sites with real site icons and folders, import from other browsers, and search your browsing history."
        : "Сохраняйте любимые сайты с настоящими иконками и папками, импортируйте данные из других браузеров и ищите по истории.",
      steps: en
        ? [
            "Bookmark the active page with Ctrl+D or the star icon.",
            "Organize links into folders inside the Bookmarks manager.",
            "Import bookmarks and history from installed browsers in one flow.",
            "Open History to filter visited pages or remove entries.",
          ]
        : [
            "Добавляйте страницу в закладки через Ctrl+D или значок звезды.",
            "Раскладывайте ссылки по папкам в менеджере закладок.",
            "Импортируйте закладки и историю из установленных браузеров.",
            "Открывайте историю, чтобы быстро найти или удалить нужные сайты.",
          ],
      shortcuts: [
        [k("bookmark", "Ctrl+D"), en ? "Add / remove bookmark" : "В закладки"],
        [k("bookmarks", "Ctrl+Shift+O"), en ? "Bookmarks" : "Менеджер закладок"],
        [k("history", "Ctrl+H"), en ? "History" : "История"],
      ],
      caption: en
        ? "Folders, favicons, inline editing, and cross-browser import"
        : "Папки, иконки сайтов, редактирование и импорт из других браузеров",
    },
    {
      id: "void-ai",
      gif: "assets/tutorial/void-ai.gif",
      eyebrow: en ? "Assistant" : "Ассистент",
      title: en ? "P · A · E · S AI" : "P · A · E · S AI",
      desc: en
        ? "Connect your own key across 28 cloud and local AI providers — including Ollama — with DPAPI encryption and browser commands."
        : "Подключайте любые из 28 облачных и локальных AI-провайдеров (включая Ollama) с шифрованием ключей DPAPI и командами браузера.",
      steps: en
        ? [
            "Open the slide-over P · A · E · S AI drawer with Ctrl+Shift+I.",
            "Summarize, translate, or explain the active page with one click.",
            "Use built-in intents like opening sites or searching YouTube videos.",
            "Configure providers, routing, Local Only mode, and keys in Settings.",
          ]
        : [
            "Откройте боковую панель P · A · E · S AI сочетанием Ctrl+Shift+I.",
            "Пересказывайте, переводите и разбирайте текущую страницу в один клик.",
            "Выполняйте реальные команды: открытие сайтов и поиск видео на YouTube.",
            "Настраивайте провайдеры, режим Local Only и ключи в настройках AI.",
          ],
      shortcuts: [
        [k("ai", "Ctrl+Shift+I"), en ? "Open P · A · E · S AI" : "Открыть P · A · E · S AI"],
        [k("aiVoice", "Ctrl+Shift+V"), en ? "Voice input" : "Голосовой ввод"],
      ],
      caption: en
        ? "Keys stay encrypted locally (Windows DPAPI). No key is required for local intents."
        : "Ключи шифруются локально (Windows DPAPI). Базовые команды работают и без ключа.",
    },
    {
      id: "privacy",
      gif: "assets/tutorial/privacy.gif",
      eyebrow: en ? "Protection" : "Защита",
      title: en ? "Privacy & Security" : "Приватность и безопасность",
      desc: en
        ? "Isolated private windows, built-in Ghostery AdBlock rules, tracker controls, and quick site data clearing."
        : "Изолированные приватные окна, встроенный блокировщик рекламы Ghostery (253K+ правил), защита от трекеров и быстрая очистка данных.",
      steps: en
        ? [
            "Launch a separate Private Window with temporary session storage.",
            "Manage AdBlock level (Standard / Aggressive) and site allowlists.",
            "Clear cookies, cache, or site storage whenever needed.",
            "Pages run sandboxed with context isolation enabled.",
          ]
        : [
            "Открывайте отдельное приватное окно с временным хранилищем.",
            "Управляйте уровнем AdBlock (Стандартный / Агрессивный) и исключениями.",
            "Очищайте cookies, кэш и данные сайтов в любой момент.",
            "Сайты работают в изолированной песочнице с contextIsolation.",
          ],
      shortcuts: [
        [k("private", "Ctrl+Shift+N"), en ? "Private window" : "Приватное окно"],
        [k("clearData", "Ctrl+Shift+Delete"), en ? "Clear data" : "Очистить данные"],
      ],
      caption: en
        ? "Real protections built on Electron sandbox & EasyList / RUAdList filters"
        : "Реальные механизмы: песочница Electron и списки EasyList / RUAdList",
    },
    {
      id: "customization",
      gif: "assets/tutorial/customization.gif",
      eyebrow: en ? "Personalization" : "Персонализация",
      title: en ? "Customization" : "Настройка под себя",
      desc: en
        ? "Switch between 11 browser interface modes, Classic & Zen layouts, a single product identity, wallpapers, and custom hotkeys."
        : "Выбирайте из 11 режимов интерфейсов, режимы Classic и Zen, единый фирменный знак, обои и собственные горячие клавиши.",
      steps: en
        ? [
            "Switch Classic ↔ Zen layouts without losing any open tabs.",
            "Pick one of 11 browser modes (Chrome, Firefox, Opera GX, Zen, P · A · E · S…).",
            "Adjust appearance, spacing and motion in Settings.",
            "Edit primary/alternative shortcuts or add custom safe actions.",
          ]
        : [
            "Переключайте Classic ↔ Zen без потери открытых вкладок.",
            "Выбирайте любой из 11 режимов (Chrome, Firefox, Opera GX, Zen, P · A · E · S…).",
            "Настраивайте оформление и Eco Mode без заставки при запуске.",
            "Настраивайте основные/альтернативные хоткеи и свои безопасные действия.",
          ],
      shortcuts: [
        [k("toggleMode", "Ctrl+Shift+Z"), en ? "Classic ↔ Zen" : "Classic ↔ Zen"],
        [k("studio", "Ctrl+,"), en ? "P · A · E · S Studio" : "P · A · E · S Studio"],
        [k("settings", "Alt+,"), en ? "Settings" : "Настройки"],
      ],
      caption: en
        ? "Reopen this tutorial anytime from Settings → Appearance / General"
        : "Открыть обучение повторно можно в любой момент через Настройки",
    },
  ];
}

function renderVoidTutorial(el, state, stepIdx, langOverride) {
  if (!el || !state) return;
  const prefs = state.prefs || {};
  const lang = langOverride || (prefs.language === "en" ? "en" : "ru");
  const en = lang === "en";
  const lessons = voidTutLessons(lang, prefs.keys || {});
  const total = lessons.length;
  const safeIdx = Math.max(0, Math.min(total - 1, Number(stepIdx) || 0));
  const l = lessons[safeIdx];
  const pct = Math.round(((safeIdx + 1) / total) * 100);
  const logoNum = Math.max(1, Math.min(4, Number(prefs.voidLogo || 1)));
  const isLast = safeIdx === total - 1;
  const escHtml = (x) => String(x || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  el.className = "voidTut";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", en ? "P · A · E · S Tutorial" : "Обучение P · A · E · S");
  el.innerHTML =
    '<div class="vtShell">' +
      '<header class="vtTop">' +
        '<div class="vtBrand">' +
          '<img src="branding/paes-mark.svg" alt="P · A · E · S" />' +
          '<span>P · A · E · S</span>' +
          '<span class="vtSep"></span>' +
          '<span class="vtCount">' + String(safeIdx + 1).padStart(2, "0") + " / " + String(total).padStart(2, "0") + "</span>" +
        "</div>" +
        '<div class="vtTopRight">' +
          '<div class="vtLang" role="group" aria-label="Language">' +
            '<button type="button" data-act="tutLang" data-val="ru" class="' + (!en ? "on" : "") + '">RU</button>' +
            '<button type="button" data-act="tutLang" data-val="en" class="' + (en ? "on" : "") + '">EN</button>' +
          "</div>" +
          '<button type="button" class="vtGhost" data-act="tutSkip">' + (en ? "Skip tutorial" : "Пропустить") + "</button>" +
        "</div>" +
      "</header>" +

      '<div class="vtBody" key="' + escHtml(l.id) + '">' +
        '<div class="vtLeft">' +
          '<span class="vtEyebrow">' + escHtml(l.eyebrow) + "</span>" +
          '<h1 class="vtTitle">' + escHtml(l.title) + "</h1>" +
          '<p class="vtDesc">' + escHtml(l.desc) + "</p>" +
          '<ol class="vtSteps">' +
            l.steps.map((txt, idx) =>
              '<li><span class="vtNum">' + (idx + 1) + "</span><span>" + escHtml(txt) + "</span></li>"
            ).join("") +
          "</ol>" +
          '<div class="vtKeys">' +
            l.shortcuts.map(([combo, label]) =>
              '<div class="vtKeyChip"><kbd>' + escHtml(combo) + "</kbd><span>" + escHtml(label) + "</span></div>"
            ).join("") +
          "</div>" +
        "</div>" +
        '<div class="vtRight">' +
          '<div class="vtStage">' +
            '<img src="' + escHtml(l.gif) + '" alt="' + escHtml(l.title) + '" class="vtGif" draggable="false" />' +
          "</div>" +
          '<div class="vtCap">' +
            '<span class="vtPulse" aria-hidden="true"></span>' +
            '<span>' + escHtml(l.caption) + "</span>" +
          "</div>" +
        "</div>" +
      "</div>" +

      '<footer class="vtFoot">' +
        '<div class="vtProgWrap">' +
          '<div class="vtProgTrack"><div class="vtProgFill" style="width:' + pct + '%"></div></div>' +
          '<div class="vtDots" role="tablist">' +
            lessons.map((item, idx) =>
              '<button type="button" role="tab" aria-selected="' + (idx === safeIdx) + '" aria-label="' + escHtml(item.title) + '" data-act="tutJump" data-val="' + idx + '" class="vtDot' + (idx === safeIdx ? " on" : idx < safeIdx ? " done" : "") + '"></button>'
            ).join("") +
          "</div>" +
        "</div>" +
        '<div class="vtNav">' +
          '<button type="button" class="vtBtn" data-act="tutPrev"' + (safeIdx === 0 ? " disabled" : "") + ">" + (en ? "Back" : "Назад") + "</button>" +
          '<button type="button" class="vtBtn vtPrimary" data-act="' + (isLast ? "tutFinish" : "tutNext") + '">' + (isLast ? (en ? "Start using P · A · E · S" : "Завершить") : (en ? "Next" : "Далее")) + "</button>" +
        "</div>" +
      "</footer>" +
    "</div>";
}

function tutorialUpdateNoticeHtml(state) {
  const tut = state?.tutorial;
  if (!state?.welcomed || !tut) return "";
  if ((tut.seenVersion || 0) >= VOID_TUTORIAL_VERSION) return "";
  if ((tut.dismissedUpdate || 0) >= VOID_TUTORIAL_VERSION) return "";
  const en = state?.prefs?.language === "en";
  return (
    '<div class="vtUpdateBanner" role="status">' +
      '<span>' + (en ? "New interactive tutorial is available (8 lessons)." : "Доступно обновлённое интерактивное обучение (8 уроков).") + "</span>" +
      '<div>' +
        '<button type="button" data-act="tutorial">' + (en ? "Open" : "Открыть") + "</button>" +
        '<button type="button" data-act="tutDismissUpdate" aria-label="Dismiss">×</button>' +
      "</div>" +
    "</div>"
  );
}
