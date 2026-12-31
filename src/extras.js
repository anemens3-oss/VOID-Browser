let category = "",
  query = "",
  detail = "";
function extras(kind) {
  const art = kind === "walls";
  if (art) return photoShelf();
  if (kind === "profile")
    return (
      "<h3>Локальный профиль</h3><p>" +
      s.bookmarks.length +
      " закладок, пространств — " +
      s.spaces.length +
      '</p><div class="flex">' +
      panel("spaces", "Пространства", "folder") +
      panel("advanced", "Резервные копии", "settings") +
      action("private", "Инкогнито", "glasses") +
      "</div>"
    );
  const list = s.extensions || [];
  const extIconMap = {
    darkmode: ["sun", "#6366f1"],
    clearurls: ["shield-check", "#10b981"],
    speedcontrol: ["zap", "#f59e0b"],
    anticookie: ["ban", "#ef4444"],
    focus: ["book-open", "#06b6d4"],
    links: ["external-link", "#3b82f6"],
    contrast: ["palette", "#8b5cf6"],
  };
  if (detail && !art) {
    let x = list.find((x) => x.id === detail);
    if (!x) { detail = ""; return extras(kind); }
    const [icoName, icoBg] = extIconMap[x.id] || ["puzzle", "#64748b"];
    const iconHtml = x.iconData
      ? '<span class="extCardIcon" style="background:rgba(255,255,255,0.08)"><img src="' + esc(x.iconData) + '" alt="" style="width:26px;height:26px;object-fit:contain"></span>'
      : '<span class="extCardIcon" style="background:' + icoBg + '">' + (icons[icoName] || icons.puzzle) + '</span>';
    return (
      action("detail", "Каталог", "arrow-left") +
      '<div class="extDetailHero">' + iconHtml + '<div><h2>' +
      esc(x.name) + '</h2><small>' + esc(x.cat) + ' · v' + esc(x.version) + (x.source === "cws" ? ' · Chrome Web Store' : x.custom ? ' · Локальное Chromium' : ' · Встроенное') + ' · MV' + (x.manifestVersion || 3) + '</small></div></div>' +
      '<p>' + esc(x.desc) + '</p>' +
      (x.permissions?.some(p=>p.startsWith("declarativeNetRequest"))
        ? '<p role="status">Расширению нужна фильтрация запросов Chrome. В этой версии P · A · E · S её работа не гарантирована. Проверьте защиту в разделе «Блокировка рекламы».</p>' : '') +
      (x.permissions?.length
        ? '<h3>Разрешения</h3><div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:12px">' +
          x.permissions.map((pm) => '<span class="ruleTag">' + esc(pm) + '</span>').join("") +
          '</div>'
        : '') +
      '<div class="actionRow">' +
      (x.installed
        ? action("ext", x.enabled ? "Отключить" : x.loadError && x.source === "cws" ? "Загрузить заново" : "Включить", "", x.enabled ? "disable" : x.loadError && x.source === "cws" ? "updateCws" : "enable", x.enabled ? "btn" : "primary") +
          (x.source === "cws" ? action("ext", "Обновить из CWS", "rotate-cw", "updateCws") : "") +
          (x.rollback ? action("ext", "Вернуть предыдущую версию", "rotate-ccw", "rollbackCws") : "") +
          (x.enabled && x.popup ? action("ext", "Открыть панель", "external-link", "popup") : "") +
          (x.enabled && x.optionsPage ? action("ext", "Настройки", "settings", "options") : "") +
          action("ext", "Удалить", "trash-2", "remove")
        : action("ext", "Скачать и включить", "download", "install", "primary")) +
      '</div><p class="muted">Совместимость расширений Chrome зависит от разрешений и доступных в Electron функций. Проверьте работу расширения на открытой странице.</p>'
    );
  }
  let cats = ["", "Блокировка", "Внешний вид", "Продуктивность", "Медиа", "Разработка", "Установлены"];
  const cwsPopular = [
    ["ddkjiahejlhfcafbddmgiahcphecmpfh", "uBlock Origin Lite", "Блокировка рекламы MV3", "Блокировка", "Raymond Hill", "shield-check", "#b91c1c"],
    ["eimadpbcbfnmbkopoojfekhnkhdbieeh", "Dark Reader", "Тёмная тема для любых сайтов", "Внешний вид", "Alexander Shutau", "sun", "#4f46e5"],
    ["mnjggcdmjocbbbhaepdhchncahnbgone", "SponsorBlock", "Пропуск рекламы в YouTube", "Медиа", "Ajayyy", "zap", "#d97706"],
    ["lckanjgmijmafbedllaakclkaicjfmnk", "ClearURLs", "Очистка трекинг-меток из ссылок", "Блокировка", "Kevin Röbert", "shield", "#059669"],
    ["nngceckbapebfimnlniiiahkandclblb", "Bitwarden", "Менеджер паролей", "Продуктивность", "Bitwarden Inc.", "lock-keyhole", "#2563eb"],
    ["jinjaccalgkegednnccohejagnlnfdag", "Violentmonkey", "Пользовательские скрипты", "Разработка", "Gerald", "code", "#7c3aed"],
    ["pkehgijcmpdhfbdbbnkijodmdjhbjlgp", "Privacy Badger", "Защита от скрытых трекеров", "Блокировка", "EFF", "eye-off", "#ea580c"],
    ["dhdgffkkebhmkfjojejmpbldmpobfkfo", "Tampermonkey", "Менеджер userscript-скриптов", "Разработка", "Jan Biniok", "terminal", "#334155"],
  ];
  const installedCount = list.filter((x) => x.installed).length;
  const enabledCount = list.filter((x) => x.enabled).length;
  return (
    '<div class="cwsBox">' +
    '<strong>Центр расширений · ' + installedCount + ' уст. · ' + enabledCount + ' вкл.</strong>' +
    '<small>Вставьте ссылку со страницы Chrome Web Store или 32-символьный ID — P · A · E · S скачает CRX с clients2.google.com, распакует и подключит. ПКМ по иконке расширения на панели открывает его меню.</small>' +
    '<div class="flex" style="margin-top:8px"><input type="text" id="cwsInput" placeholder="https://chromewebstore.google.com/detail/... или ID"><button type="button" class="primary" data-act="cwsInstallInput">Установить</button></div>' +
    '<div id="cwsStatus" class="cwsStatus"></div>' +
    '</div>' +
    '<div class="extToolbarRow">' +
    '<input type="search" aria-label="Поиск по каталогу" id="catalogQuery" value="' + esc(query) + '" placeholder="Поиск расширений по названию, автору или описанию…">' +
    action("extImport", "Из папки", "plus") +
    action("panel", "AMO", "sparkles", "amo") +
    '<button type="button" class="btn" data-act="go" data-val="https://chromewebstore.google.com/">' + icons["external-link"] + '<span>Магазин</span></button>' +
    '</div>' +
    '<div class="extCatBar" role="tablist">' +
    cats.map((c) => '<button type="button" class="extCatBtn' + (category === c ? " on" : "") + '" data-act="extCat" data-val="' + esc(c) + '">' + (c || "Все") + '</button>').join("") +
    '</div>' +
    '<h3>Chrome Web Store</h3>' +
    '<div class="extGrid">' +
    cwsPopular.map(([eid, name, desc, cat, author, ico, bg]) => {
      const done = list.some((x) => x.id === "cws-" + eid);
      return (
        '<article class="extCard tile" data-cat="' + esc(cat) + '" data-extra="' + done + '" data-q="' + esc((name + " " + desc + " " + author).toLowerCase()) + '">' +
        '<div class="extCardTop"' + (done ? ' data-act="detail" data-val="cws-' + eid + '"' : '') + '>' +
        '<span class="extCardIcon" style="background:' + bg + '">' + (icons[ico] || icons.puzzle) + '</span>' +
        '<div class="extCardMeta"><strong>' + esc(name) + '</strong><small>' + esc(author) + ' · ' + esc(cat) + '</small></div>' +
        '<span class="extBadge ' + (done ? "on" : "") + '">' + (done ? "Уст." : "CRX") + '</span>' +
        '</div>' +
        '<p class="extCardDesc">' + esc(desc) + '</p>' +
        '<div class="extCardFoot">' +
        (done
          ? '<button type="button" class="btn" data-act="detail" data-val="cws-' + eid + '">Управление</button>'
          : '<button type="button" class="primary" data-act="cwsInstall" data-val="' + eid + '">Установить</button>') +
        '</div></article>'
      );
    }).join("") +
    '</div>' +
    '<h3>Установленные и встроенные</h3>' +
    '<div class="extGrid">' +
    list.map((x) => {
      const [icoName, icoBg] = extIconMap[x.id] || ["puzzle", "#64748b"];
      const icoEl = x.iconData
        ? '<span class="extCardIcon" style="background:rgba(255,255,255,0.08)"><img src="' + esc(x.iconData) + '" alt="" style="width:24px;height:24px;object-fit:contain"></span>'
        : '<span class="extCardIcon" style="background:' + icoBg + '">' + (icons[icoName] || icons.puzzle) + '</span>';
      const pinned = x.pinned !== false;
      return (
        '<article class="extCard tile" data-cat="' + esc(x.cat) + '" data-extra="' + x.installed + '" data-q="' + esc((x.name + " " + x.desc + " " + (x.author || "")).toLowerCase()) + '">' +
        '<div class="extCardTop" data-act="detail" data-val="' + esc(x.id) + '">' +
        icoEl +
        '<div class="extCardMeta"><strong>' + esc(x.name) + '</strong><small>' + esc(x.author || x.cat) + ' · v' + esc(x.version || "1.0") + '</small></div>' +
        (x.installed
          ? '<button type="button" class="extPinBtn' + (pinned ? " on" : "") + '" data-act="extPin" data-val="' + esc(x.id) + '" title="' + (pinned ? "Открепить с панели" : "Закрепить на панели") + '">' + (icons.pin || icons.bookmark) + '</button>'
          : '<span class="extBadge">MV' + (x.manifestVersion || 3) + '</span>') +
        '</div>' +
        '<p class="extCardDesc">' + esc(x.desc) + '</p>' +
        '<div class="extCardFoot">' +
        (x.installed
          ? '<button type="button" class="btn" data-act="extQuick" data-val="' + esc(x.id) + '|' + (x.enabled ? "disable" : "enable") + '">' + (x.enabled ? "Выкл" : "Вкл") + '</button>' +
            (x.enabled && x.popup ? '<button type="button" class="btn" data-act="extToolbarOpen" data-val="' + esc(x.id) + '">Панель</button>' : '') +
            '<button type="button" class="btn" data-act="extQuick" data-val="' + esc(x.id) + '|remove">Удалить</button>'
          : '<button type="button" class="primary" data-act="extQuick" data-val="' + esc(x.id) + '|install">Установить</button>') +
        '</div></article>'
      );
    }).join("") +
    '</div><p id="none" hidden>Ничего не найдено</p>'
  );
}
function filterTiles() {
  let n = 0;
  for (let el of document.querySelectorAll(".tile")) {
    el.hidden =
      (s.panel === "walls" &&
        colorFilter &&
        el.dataset.color !== colorFilter) ||
      !el.dataset.q.includes(query.toLowerCase()) ||
      (!!category &&
        el.dataset.cat !== category &&
        !(
          (category === "Недавние" && el.dataset.recent === "true") ||
          (["Избранное", "Установлены"].includes(category) &&
            el.dataset.extra === "true")
        ));
    if (!el.hidden) n++;
  }
  if ($("none")) $("none").hidden = !!n;
}
function modeControl() {
  return (
    '<label class="row"><span>Дизайн браузера</span><select data-pref="designProfile" aria-label="Дизайн браузера">' +
    Object.entries(designProfiles).map(([id, profile]) =>
      '<option value="' + id + '"' + (p.designProfile === id ? ' selected' : '') + '>' + esc(profile.name) + '</option>'
    ).join('') + '</select></label>' +
    (p.designProfile === "void" ? '<div class="row"><span>Расположение вкладок</span>' +
    ["Classic", "Zen"]
      .map((m, i) =>
        action(
          "mode",
          "P · A · E · S " + m,
          i ? "panel-left" : "panels-top-left",
          i,
          i === +p.zen ? "on" : "btn",
        ),
      )
      .join("") +
    "</div>" : "")
  );
}
function startPage() {
  return renderProfileStartPage(currentDesignProfile(p), s, p, t, catalog);
}
async function updateMetrics() {
  let el = $("metrics");
  let m = await cmd("stats");
  el.textContent =
    m.processes +
    " процессов · " +
    m.working +
    " МиБ working set · CPU " +
    m.cpu +
    "% · GPU " +
    m.gpu;
}
