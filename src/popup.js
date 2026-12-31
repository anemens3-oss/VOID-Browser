const root = document.getElementById("root");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const ic = (name) => (typeof icons !== "undefined" && icons[name]) || '<span class="p-ico-placeholder"></span>';
const stamp = (x) => {
  const n = Math.max(0, Math.floor(Number(x) || 0));
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
};

let state = null;
let filterText = "";
let selectedMedia = 0;
const mediaName = m => [m.title, m.site].find(x => x && !/^(?:https?:\/\/|www\.)/i.test(x)) || m.source || "Медиа";

function row(op, val, icon, label, key = "", opts = {}) {
  const cls = "p-item" + (opts.danger ? " p-danger" : "") + (opts.accent ? " p-accent" : "");
  return (
    `<button type="button" class="${cls}" data-op="${esc(op)}" data-val="${esc(val)}"${opts.disabled ? " disabled" : ""}>` +
    (icon ? ic(icon) : '<span class="p-ico-placeholder"></span>') +
    `<span class="p-label">${esc(label)}</span>` +
    (key ? `<span class="p-key">${esc(key)}</span>` : "") +
    (opts.chev ? `<span class="p-chev">${ic("chevron-right")}</span>` : "") +
    `</button>`
  );
}
const sep = () => '<div class="p-sep"></div>';
const zoomRow = (zoom, fullBtn = true) =>
  `<div class="p-zoom">` +
  `<span class="p-zoom-lbl">${ic("search")}<span>Масштаб</span></span>` +
  `<div class="p-zoom-pill">` +
  `<button type="button" data-op="zoom" data-val="-0.1" data-keep="1" title="Уменьшить">${ic("minus")}</button>` +
  `<span class="p-zoom-val" id="zoomVal">${zoom}%</span>` +
  `<button type="button" data-op="zoom" data-val="0.1" data-keep="1" title="Увеличить">${ic("plus")}</button>` +
  `</div>` +
  (fullBtn ? `<button type="button" class="p-icon-btn" data-op="fullscreen" title="Полный экран">${ic("maximize-2")}</button>` : "") +
  `</div>`;

function buildMainMenu(d) {
  const menu = buildProfileMainMenu(d);
  if (menu.includes('data-op="qr"')) return menu;
  return menu + sep() + row("qr", "", "qr-code", "QR-код страницы", "", {
    disabled: !/^https?:\/\//i.test(d.activeUrl || "")
  });
}

function buildProfileMainMenu(d) {
  const p = d.profile;
  const z = d.zoom || 100;
  const hasUrl = !!d.activeUrl;
  const commonTail =
    sep() +
    row("panel", "import", "download", "Импорт из браузера…") +
    row("panel", "settings", "settings", "Настройки", "") +
    row("panel", "keys", "info", "Клавиши и справка");

  switch (p) {
    case "chrome":
      return (
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("newWindow", "", "external-link", "Новое окно","Ctrl+N") +
        row("private", "", "glasses", "Окно инкогнито", "Ctrl+Shift+N") +
        sep() +
        '<div class="chromeAccount">' + row("panel","profile","user-round","Ваш профиль",d.isPrivate?"Инкогнито":"Локальный",{chev:true}) + '</div>' +
        row("panel", "history", "history", "История", "", {chev:true}) +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "bookmarks", "star", "Закладки и списки", "", {chev:true}) +
        row("panel", "tabs", "layers", "Группы вкладок", "", {chev:true}) +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("panel", "privacy", "trash-2", "Данные браузера", "Ctrl+Shift+Del") +
        sep() + zoomRow(z,true) + sep() +
        row("print", "", "printer", "Печать…", "Ctrl+P", {disabled:!hasUrl}) +
        row("translatePage", "", "languages", "Перевести…", "", {disabled:!hasUrl}) +
        row("panel", "find", "search", "Найти на странице", "Ctrl+F", {disabled:!hasUrl}) +
        row("qr", "", "qr-code", "Поделиться QR-кодом", "", {disabled:!hasUrl}) +
        row("sub","tools","layers","Другие инструменты","",{chev:true}) +
        sep() + row("sub","help","info","Справка","",{chev:true}) +
        row("panel","settings","settings","Настройки") +
        row("quit","","log-out","Выход")
      );

    case "firefox":
      return (
        row("panel","profile","user-round","Профиль","",{chev:true}) + sep() +
        row("newWindow","","external-link","Новое окно","Ctrl+N") +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Новое приватное окно", "Ctrl+Shift+N") +
        sep() +
        row("panel", "bookmarks", "bookmark", "Закладки", "", { chev: true }) +
        row("panel", "history", "history", "История", "Ctrl+H", { chev: true }) +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "store", "puzzle", "Дополнения и темы", "Ctrl+Shift+A") +
        row("panel", "amo", "sparkles", "Каталог Mozilla AMO") +
        sep() +
        zoomRow(z, true) +
        sep() +
        row("print", "", "printer", "Печать…", "Ctrl+P", { disabled: !hasUrl }) +
        row("read", "", "book-open", "Вид для чтения", "", { disabled: !hasUrl }) +
        row("panel", "find", "search", "Найти на странице", "Ctrl+F", { disabled: !hasUrl }) +
        row("panel", "studio", "palette", "Темы и профили браузеров") +
        row("devtools", "", "code", "Инструменты веб-разработчика", "", { disabled: !hasUrl }) +
        commonTail +
        row("quit", "", "log-out", "Выход")
      );

    case "edge":
      return (
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("newWindow","","external-link","Новое окно","Ctrl+N") +
        row("private", "", "glasses", "Новое окно InPrivate", "Ctrl+Shift+N") +
        sep() +
        zoomRow(z, true) +
        sep() +
        row("panel", "bookmarks", "star", "Избранное", "Ctrl+Shift+O", { chev: true }) +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "tabs", "layers", "Группы вкладок", "", { chev: true }) +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("toggleVertical", "", "panel-left", d.verticalTabs ? "Горизонтальные вкладки" : "Вертикальные вкладки") +
        sep() +
        row("panel", "privacy", "shield-check", "Удалить данные браузера") +
        row("print", "", "printer", "Печать", "Ctrl+P", { disabled: !hasUrl }) +
        row("splitToggle", "", "columns-2", "Разделить экран", "") +
        row("snapshot", "", "camera", "Снимок экрана", "") +
        row("panel", "find", "search", "Найти на странице", "Ctrl+F", { disabled: !hasUrl }) +
        row("sub", "tools", "layers", "Дополнительные инструменты", "", { chev: true }) +
        sep() +
        row("panel", "settings", "settings", "Настройки") +
        row("sub", "help", "info", "Справка и отзывы", "", { chev: true }) +
        sep() +
        row("quit", "", "log-out", "Закрыть Edge")
      );

    case "safari":
      return (
        `<div class="p-head"><img class="p-brand" src="assets/brands/safari_logo.svg" alt=""><strong>Safari</strong></div>` +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Новое окно частного доступа", "Ctrl+Shift+N") +
        sep() +
        row("panel", "bookmarks", "book-open", "Закладки", "") +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "privacy", "shield", `Отчёт: заблокировано ${d.adblock?.blockedTotal || 0}`) +
        row("panel", "store", "puzzle", "Расширения Safari") +
        sep() +
        row("read", "", "book-open", "Показать режим чтения", "", { disabled: !hasUrl }) +
        row("qr", "", "share", "Поделиться страницей", "", { disabled: !hasUrl }) +
        zoomRow(z, false) +
        row("print", "", "printer", "Напечатать…", "Ctrl+P", { disabled: !hasUrl }) +
        row("panel", "studio", "palette", "Настроить дизайн…") +
        commonTail
      );

    case "opera":
      return (
        `<div class="p-head"><img class="p-brand" src="assets/brands/opera_logo.svg" alt=""><strong>Opera</strong><span class="p-head-badge">Menu</span></div>` +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Новое приватное окно", "Ctrl+Shift+N") +
        sep() +
        zoomRow(z, true) +
        sep() +
        row("snapshot", "", "camera", "Снимок экрана") +
        row("panel", "spaces", "folder", "Рабочие пространства", "", { chev: true }) +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "bookmarks", "bookmark", "Закладки", "", { chev: true }) +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("panel", "adblock", "shield-check", "Блокировка рекламы") +
        sep() +
        row("panel", "studio", "palette", "Быстрая настройка (Easy Setup)") +
        row("devtools", "", "code", "Разработчику", "", { disabled: !hasUrl }) +
        commonTail +
        row("quit", "", "log-out", "Выход")
      );

    case "opera-gx":
      return (
        `<div class="p-head"><img class="p-brand" src="assets/brands/operagx_logo.svg" alt=""><strong>Opera GX // Control</strong><span class="p-head-badge">GX</span></div>` +
        `<div class="p-section-label">GX Действия</div>` +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Приватное окно", "Ctrl+Shift+N") +
        row("panel", "perf", "cpu", "GX Control · Ограничители", "", { accent: true }) +
        row("panel", "studio", "sparkles", "GX Моды и темы") +
        sep() +
        zoomRow(z, true) +
        sep() +
        `<div class="p-section-label">Навигация</div>` +
        row("panel", "spaces", "gamepad", "Пространства GX") +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "bookmarks", "bookmark", "Закладки") +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("panel", "adblock", "shield-check", "Блокировщик рекламы") +
        row("panel", "media", "audio-lines", "GX Плеер") +
        commonTail +
        row("quit", "", "log-out", "Закрыть GX")
      );

    case "brave":
      return (
        row("newWindow","","external-link","Новое окно","Ctrl+N") +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Новое приватное окно", "Ctrl+Shift+N") +
        sep() +
        row("panel", "adblock", "shield", "Brave Shields и блокировка", "", { accent: true }) +
        row("panel", "commands", "sparkles", "Быстрые команды", "Ctrl+Shift+P") +
        `<div class="p-seg"><span>${ic("panel-left")}<span>Панель</span></span><div class="p-seg-group">` +
        `<button type="button" class="${!d.collapsed ? "on" : ""}" data-op="setCollapsed" data-val="false" data-keep="1">Вкл</button>` +
        `<button type="button" class="${d.collapsed ? "on" : ""}" data-op="setCollapsed" data-val="true" data-keep="1">Скрыть</button>` +
        `</div></div>` +
        sep() +
        row("panel", "history", "history", "История", "Ctrl+H", { chev: true }) +
        row("panel", "bookmarks", "bookmark", "Закладки и списки", "", { chev: true }) +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("panel", "privacy", "trash-2", "Удалить данные браузера…") +
        sep() +
        zoomRow(z, true) +
        row("print", "", "printer", "Печать…", "Ctrl+P", { disabled: !hasUrl }) +
        row("panel", "find", "search", "Найти и изменить", "Ctrl+F", { disabled: !hasUrl }) +
        row("panel", "studio", "palette", "Внешний вид и режимы") +
        commonTail +
        row("quit", "", "log-out", "Выход")
      );

    case "vivaldi":
      return [["file","Файл"],["edit","Изменить"],["view","Вид"],["favorites","Закладки"],
        ["tools","Инструменты"],["window","Окно"],["help","Справка"]]
        .map(([id,label])=>row("sub",id,"",label,"",{chev:true})).join("")+
        sep()+row("panel","settings","settings","Настройки…","Ctrl+F12")+sep()+row("quit","","","Выход");

    case "arc":
      return (
        `<div class="p-head"><img class="p-brand" src="assets/brands/arc_logo.svg" alt=""><strong>Arc</strong><span class="p-head-badge">${esc(d.spaceName || "Space")}</span></div>` +
        row("new", "", "plus", "New Tab", "Ctrl+T") +
        row("private", "", "glasses", "New Incognito Window", "Ctrl+Shift+N") +
        row("panel", "commands", "search", "Command Bar", "Ctrl+Shift+P") +
        sep() +
        row("panel", "spaces", "folder", "Spaces & Themes") +
        row("splitToggle", "", "columns-2", "Add Split View") +
        row("panel", "media", "audio-lines", "Mini Player") +
        sep() +
        row("panel", "bookmarks", "pin", "Pinned & Library") +
        row("panel", "history", "history", "Archive / History") +
        row("panel", "downloads", "download", "Downloads") +
        row("panel", "store", "puzzle", "Extensions") +
        row("panel", "adblock", "shield-check", "Ad & Tracker Shield") +
        sep() +
        zoomRow(z, false) +
        row("panel", "studio", "palette", "Theme & Browser Modes") +
        commonTail
      );

    case "zen":
      return (
        `<div class="p-head"><img class="p-brand" src="assets/brands/zen_logo.svg" alt=""><strong>Zen</strong><span class="p-head-badge">${d.collapsed ? "Compact" : "Sidebar"}</span></div>` +
        row("new", "", "plus", "Новая вкладка", "Ctrl+T") +
        row("private", "", "glasses", "Приватное окно", "Ctrl+Shift+N") +
        row("panel", "spaces", "folder", "Пространства") +
        row("splitToggle", "", "columns-2", "Разделить экран") +
        row("toggleCollapsed", "", "panel-left", d.collapsed ? "Показать панель" : "Компактный режим") +
        sep() +
        row("panel", "studio", "sparkles", "Zen Mods и режимы") +
        row("panel", "amo", "puzzle", "Дополнения Firefox (AMO)") +
        row("extManage", "", "layout-grid", "Менеджер расширений") +
        row("panel", "adblock", "shield-check", "Блокировка рекламы") +
        sep() +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "bookmarks", "bookmark", "Закладки") +
        row("panel", "media", "audio-lines", "Zen Медиаплеер") +
        sep() +
        zoomRow(z, true) +
        commonTail
      );

    default: // void
      return (
        `<div class="p-head"><strong>P · A · E · S</strong></div>` +
        `<div class="p-chip-grid">` +
        `<button type="button" class="p-chip" data-op="new">${ic("plus")}<span>Вкладка</span></button>` +
        `<button type="button" class="p-chip" data-op="private">${ic("glasses")}<span>Stealth</span></button>` +
        `<button type="button" class="p-chip" data-op="panel" data-val="commands">${ic("zap")}<span>Команды</span></button>` +
        `</div>` +
        sep() +
        row("panel", "spaces", "folder", "Пространства", "", { chev: true }) +
        row("panel", "tabs", "layers", "Вкладки и Split View", "", { chev: true }) +
        row("panel", "history", "history", "История", "Ctrl+H") +
        row("panel", "bookmarks", "bookmark", "Закладки") +
        row("panel", "downloads", "download", "Загрузки", "Ctrl+J") +
        row("sub", "store", "puzzle", "Расширения", "", { chev: true }) +
        row("panel", "adblock", "shield-check", "AdBlock и приватность") +
        row("panel", "media", "audio-lines", "Media Center") +
        sep() +
        zoomRow(z, true) +
        row("panel", "studio", "palette", "P · A · E · S Studio · 11 режимов", "", { accent: true }) +
        row("read", "", "book-open", "Режим чтения", "", { disabled: !hasUrl }) +
        row("qr", "", "qr-code", "QR-код страницы", "", { disabled: !hasUrl }) +
        row("devtools", "", "code", "DevTools", "", { disabled: !hasUrl }) +
        commonTail +
        row("quit", "", "log-out", "Выход")
      );
  }
}

function buildDownloads(d) {
  const list = d.downloads || [];
  const items = list.length
    ? list.slice(0, 8).map((x) => {
        const pct = x.total > 0 ? Math.min(100, Math.round((x.bytes / x.total) * 100)) : 0;
        const done = x.status === "completed";
        const active = !done && !["cancelled", "interrupted"].includes(x.status);
        const statusTxt = { completed: "Завершено", cancelled: "Отменено", interrupted: "Прервано" }[x.status] || x.status;
        return (
          `<div class="p-list-item">` +
          ic(done ? "check" : "download") +
          `<div class="p-list-main" data-op="${done ? "dlShow" : "panel"}" data-val="${done ? x.id : "downloads"}">` +
          `<strong>${esc(x.name)}</strong>` +
          `<small>${esc(statusTxt)}${x.total > 0 ? ` · ${pct}%` : ""}</small>` +
          (active ? `<div class="p-prog"><i style="width:${pct}%"></i></div>` : "") +
          `</div>` +
          (done ? `<button type="button" class="p-icon-btn" data-op="dlShow" data-val="${x.id}" title="Показать в папке">${ic("folder-open")}</button>` : "") +
          (active ? `<button type="button" class="p-icon-btn" data-op="dlPause" data-val="${x.id}" data-keep="1" title="${x.paused ? "Продолжить" : "Пауза"}">${ic(x.paused ? "play" : "pause")}</button>` : "") +
          `<button type="button" class="p-icon-btn" data-op="dlRemove" data-val="${x.id}" data-keep="1" title="Удалить">${ic("x")}</button>` +
          `</div>`
        );
      }).join("")
    : `<div class="p-empty">${ic("download")}<br>Загрузок пока нет</div>`;
  return (
    `<div class="p-head">${ic("download")}<strong>Загрузки</strong><button type="button" class="p-icon-btn" data-op="openFolder" title="Папка загрузок">${ic("folder")}</button></div>` +
    `<div class="p-scroll">${items}</div>` +
    `<div class="p-foot"><button type="button" data-op="panel" data-val="downloads">Все загрузки</button></div>`
  );
}

function buildHistory(d) {
  const q = filterText.toLowerCase();
  const list = (d.history || []).filter((x) => !q || (x.title + " " + x.url).toLowerCase().includes(q));
  const items = list.length
    ? list.slice(0, 14).map((x) =>
        `<div class="p-list-item">` +
        (x.favicon ? `<img src="${esc(x.favicon)}" style="width:14px;height:14px;border-radius:3px;object-fit:contain;flex:none" alt="">` : ic("globe")) +
        `<div class="p-list-main" data-op="go" data-val="${esc(x.url)}"><strong>${esc(x.title || x.url)}</strong><small>${esc(x.url)}</small></div>` +
        `</div>`
      ).join("")
    : `<div class="p-empty">Ничего не найдено</div>`;
  return (
    `<div class="p-head">${ic("history")}<strong>История</strong><button type="button" class="p-icon-btn" data-op="clearHistory" data-keep="1" title="Очистить">${ic("trash-2")}</button></div>` +
    `<div style="padding:0 6px 6px"><input type="search" id="pFilter" placeholder="Поиск по истории…" value="${esc(filterText)}"></div>` +
    `<div class="p-scroll">${items}</div>` +
    `<div class="p-foot"><button type="button" data-op="panel" data-val="history">Вся история</button></div>`
  );
}

function buildBookmarks(d) {
  const q = filterText.toLowerCase();
  const list = (d.bookmarks || []).filter((x) => !q || (x.title + " " + x.url).toLowerCase().includes(q));
  const items = list.length
    ? list.slice(0, 14).map((x) =>
        `<div class="p-list-item">` +
        (x.favicon ? `<img src="${esc(x.favicon)}" style="width:14px;height:14px;border-radius:3px;object-fit:contain;flex:none" alt="">` : ic("globe")) +
        `<div class="p-list-main" data-op="go" data-val="${esc(x.url)}"><strong>${esc(x.title || x.url)}</strong><small>${esc(x.url)}</small></div>` +
        `<button type="button" class="p-icon-btn" data-op="removeBookmark" data-val="${esc(x.url)}" data-keep="1" title="Удалить">${ic("x")}</button>` +
        `</div>`
      ).join("")
    : `<div class="p-empty">Закладок нет</div>`;
  return (
    `<div class="p-head">${ic("bookmark")}<strong>Закладки</strong>` +
    (d.activeUrl && !d.isPrivate ? `<button type="button" class="p-icon-btn" data-op="bookmark" data-keep="1" title="Сохранить текущую страницу">${ic("bookmark-plus")}</button>` : "") +
    `</div>` +
    `<form id="pBmAdd" style="display:flex;flex-direction:column;gap:5px;padding:0 6px 8px">` +
    `<input type="text" id="pBmTitle" placeholder="Название закладки…">` +
    `<div style="display:flex;gap:4px"><input type="text" id="pBmUrl" placeholder="https://example.com" style="flex:1"><button type="submit" class="p-icon-btn" style="background:var(--p-accent);color:#0f1116;border-radius:6px;width:28px;min-width:28px;height:28px" title="Добавить">${ic("plus")}</button></div>` +
    `</form>` +
    `<div style="padding:0 6px 6px"><input type="search" id="pFilter" placeholder="Поиск по закладкам…" value="${esc(filterText)}"></div>` +
    `<div class="p-scroll">${items}</div>` +
    `<div class="p-foot"><button type="button" data-op="panel" data-val="bookmarks">Все закладки</button></div>`
  );
}

function buildExtensions(d) {
  const list = d.extensions || [];
  const items = list.length
    ? list.map((x) => {
        const pinned = x.pinned !== false;
        return (
          `<div class="p-list-item">` +
          (x.iconData ? `<img src="${esc(x.iconData)}" style="width:18px;height:18px;border-radius:4px;object-fit:contain;flex:none" alt="">` : ic("puzzle")) +
          `<div class="p-list-main" data-op="${x.enabled && x.popup ? "extOpenPopup" : "extManage"}" data-val="${esc(x.id)}"><strong>${esc(x.name)}</strong><small>${esc(x.version ? "v" + x.version : "")}${x.author ? " · " + esc(x.author) : ""} · ${x.enabled ? "Вкл" : x.installed ? "Выкл" : "Каталог"}</small></div>` +
          (x.installed
            ? `<button type="button" class="p-icon-btn" data-op="extPin" data-val="${esc(x.id)}" data-keep="1" title="${pinned ? "Открепить с панели" : "Закрепить на панели"}" style="${pinned ? "color:var(--p-accent)" : ""}">${ic("pin")}</button>` +
              `<button type="button" class="p-ext-sw ${x.enabled ? "on" : ""}" data-op="extToggle" data-val="${esc(x.id)}" data-keep="1" aria-label="Переключить"></button>`
            : `<button type="button" class="p-icon-btn" data-op="extInstall" data-val="${esc(x.id)}" title="Установить">${ic("plus")}</button>`) +
          `</div>`
        );
      }).join("")
    : `<div class="p-empty">Нет расширений</div>`;
  return (
    `<div class="p-head">${ic("puzzle")}<strong>Расширения</strong><span class="p-head-badge">MV3/MV2</span></div>` +
    `<div class="p-scroll">${items}</div>` +
    `<div class="p-foot"><button type="button" data-op="extManage">Центр расширений</button><button type="button" data-op="panel" data-val="amo">AMO</button></div>`
  );
}

function buildShield(d) {
  const ab = d.adblock || {};
  const title = d.profile === "brave" ? "Brave Shields" : d.profile === "safari" ? "Отчёт конфиденциальности" : d.profile === "firefox" ? "Защита от отслеживания" : "P · A · E · S AdBlock";
  const host = ab.siteHost || "Все сайты";
  const on = ab.enabled && ab.siteProtected !== false;
  return (
    `<div class="p-head">${ic(on ? "shield-check" : "shield-off")}<strong>${title}</strong><span class="p-head-badge">${on ? "Вкл" : "Выкл"}</span></div>` +
    `<div class="p-shield-hero">` +
    `<div><div class="p-shield-count">${ab.siteBlocked || 0}</div><small style="color:var(--p-muted)">заблокировано на ${esc(host)}</small></div>` +
    `<button type="button" class="p-shield-toggle ${on ? "on" : ""}" data-op="${ab.siteHost ? "toggleSiteAdblock" : "toggleAdblock"}" data-val="${esc(ab.siteHost || "")}" data-keep="1" aria-label="Переключить защиту"></button>` +
    `</div>` +
    `<div class="p-stat-row">` +
    `<div class="p-stat"><b>${ab.blockedTotal || 0}</b><span>Всего</span></div>` +
    `</div>` +
    `<div class="p-seg"><span>Уровень</span><div class="p-seg-group">` +
    `<button type="button" class="${ab.level === "standard" ? "on" : ""}" data-op="adblockLevel" data-val="standard" data-keep="1">Стандарт</button>` +
    `<button type="button" class="${ab.level === "aggressive" ? "on" : ""}" data-op="adblockLevel" data-val="aggressive" data-keep="1">Строгий</button>` +
    `<button type="button" class="${ab.level === "maximum" ? "on" : ""}" data-op="adblockLevel" data-val="maximum" data-keep="1">Максимальный</button>` +
    `</div></div>` +
    sep() +
    row("updateAdblock", "", "rotate-cw", `Обновить фильтры (${ab.rulesCount || 0})`, "", { disabled: false }) +
    `<div class="p-foot"><button type="button" data-op="panel" data-val="adblock">Настройки AdBlock</button></div>`
  );
}

function buildGxControl(d) {
  const p = d.prefs || {};
  const m = d.metrics || {};
  return (
    `<div class="p-head"><img class="p-brand" src="assets/brands/operagx_logo.svg" alt=""><strong>GX Control</strong><span class="p-head-badge">LIVE</span></div>` +
    `<div class="p-stat-row">` +
    `<div class="p-stat"><b>${m.working || 0} МБ</b><span>RAM</span></div>` +
    `<div class="p-stat"><b>${m.cpu || 0}%</b><span>CPU</span></div>` +
    `<div class="p-stat"><b>${m.processes || 0}</b><span>Проц.</span></div>` +
    `</div>` +
    `<div class="p-gx-row"><label><span>Лимит RAM</span><span id="gxRamVal">${p.gxRamLimit ? p.gxRamLimit + " ГБ" : "Выкл"}</span></label><input type="range" min="0" max="16" value="${p.gxRamLimit || 0}" data-pref="gxRamLimit"></div>` +
    `<div class="p-gx-row"><label><span>Лимит CPU</span><span id="gxCpuVal">${p.gxCpuLimit ? p.gxCpuLimit + "%" : "Выкл"}</span></label><input type="range" min="0" max="100" value="${p.gxCpuLimit || 0}" data-pref="gxCpuLimit"></div>` +
    `<div class="p-gx-row"><label><span>Лимит Сети</span><span id="gxNetVal">${p.gxNetLimit ? p.gxNetLimit + " Мб/с" : "Выкл"}</span></label><input type="range" min="0" max="100" value="${p.gxNetLimit || 0}" data-pref="gxNetLimit"></div>` +
    `<div class="p-foot"><button type="button" class="p-primary" data-op="panel" data-val="perf">Диспетчер задач</button></div>`
  );
}

function buildMedia(d) {
  const sources = d.media || [];
  if (!sources.length) {
    return (
      `<div class="p-head">${ic("audio-lines")}<strong>Медиаплеер</strong></div>` +
      `<div class="p-empty">${ic("audio-lines")}<br>Запустите видео или аудио<br>в любой вкладке</div>`
    );
  }
  const m = sources.find(x => x.tabId === selectedMedia) || sources.find(x => x.playing) || sources[0];
  selectedMedia = m.tabId;
  const label = m.title && !/^https?:/i.test(m.title) ? m.title : (m.site || m.source || "Медиа");
  return (
    `<div class="p-head">${ic("audio-lines")}<strong>${d.profile === "zen" ? "Zen Медиаплеер" : "Media Center"}</strong>` +
    `<button type="button" class="p-icon-btn" data-op="selectTab" data-val="${m.tabId}" title="Перейти к вкладке">${ic("external-link")}</button></div>` +
    `<div class="p-media-card">` +
    `<div class="p-media-top">` +
    (m.artwork ? `<img class="p-media-art" src="${esc(m.artwork)}" alt="">` : `<div class="p-media-art">${ic("audio-lines")}</div>`) +
    `<div class="p-media-meta"><strong>${esc(label)}</strong><small>${esc(m.artist || m.source || "")}</small></div>` +
    `</div>` +
    (m.duration ? `<input type="range" class="p-media-seek" min="0" max="${Math.round(m.duration)}" value="${Math.min(Math.round(m.time || 0), Math.round(m.duration))}" data-media-seek="${m.tabId}"><div class="p-media-times"><span>${stamp(m.time)}</span><span>${stamp(m.duration)}</span></div>` : "") +
    `<div class="p-media-controls">` +
    `<button type="button" data-op="mediaCmd" data-val="${m.tabId}|prev|0" data-keep="1" ${m.prev ? "" : "disabled"} title="Назад">${ic("skip-back")}</button>` +
    `<button type="button" class="p-play" data-op="mediaCmd" data-val="${m.tabId}|toggle|0" data-keep="1" title="${m.playing ? "Пауза" : "Играть"}">${ic(m.playing ? "pause" : "play")}</button>` +
    `<button type="button" data-op="mediaCmd" data-val="${m.tabId}|next|0" data-keep="1" ${m.next ? "" : "disabled"} title="Вперёд">${ic("skip-forward")}</button>` +
    `<button type="button" data-op="mediaCmd" data-val="${m.tabId}|pip|0" data-keep="1" title="Картинка в картинке">${ic("picture-in-picture-2")}</button>` +
    `</div>` +
    `<div class="p-media-vol">` +
    `<button type="button" class="p-icon-btn" data-op="mediaCmd" data-val="${m.tabId}|mute|0" data-keep="1" title="Звук">${ic(m.muted ? "volume-x" : "volume-2")}</button>` +
    `<input type="range" min="0" max="1" step="0.05" value="${m.muted ? 0 : (m.volume ?? 1)}" data-media-vol="${m.tabId}">` +
    `</div>` +
    (d.mediaError ? `<div class="p-media-message" role="status">${esc(d.mediaError)}</div>` : "") +
    (sources.length > 1 ? `<div class="p-media-sources" aria-label="Источники">` + sources.map(s =>
      `<button type="button" class="p-media-source" data-op="mediaChoose" data-val="${s.tabId}" aria-current="${s.tabId === m.tabId}">` +
      ic(s.playing ? "play" : "pause") + `<span><strong>${esc(mediaName(s))}</strong><small>${esc(s.source)}${s.active ? " · Активная вкладка" : ""}</small></span></button>`
    ).join("") + `</div><button type="button" class="p-media-solo" data-op="mediaCmd" data-val="${m.tabId}|pauseOthers|0" data-keep="1">Остановить остальные</button>` : "") +
    `</div>`
  );
}

function buildTabs(d) {
  const list = d.tabs || [];
  return (
    `<div class="p-head">${ic("layers")}<strong>Открытые вкладки (${list.length})</strong><button type="button" class="p-icon-btn" data-op="new" title="Новая">${ic("plus")}</button></div>` +
    `<div class="p-scroll">` +
    list.map((t) =>
      `<div class="p-list-item">` +
      (t.favicon ? `<img src="${esc(t.favicon)}" style="width:14px;height:14px;border-radius:3px" alt="">` : ic(t.private ? "glasses" : "globe")) +
      `<div class="p-list-main" data-op="selectTab" data-val="${t.id}"><strong>${esc(t.title || t.url || "Новая вкладка")}</strong><small>${esc(t.active ? "Активная вкладка" : (t.url || "Стартовая"))}</small></div>` +
      `<button type="button" class="p-icon-btn" data-op="closeTab" data-val="${t.id}" data-keep="1" title="Закрыть">${ic("x")}</button>` +
      `</div>`
    ).join("") +
    `</div>` +
    `<div class="p-foot"><button type="button" data-op="panel" data-val="tabs">Все вкладки и Split</button></div>`
  );
}

function buildContext(d) {
  const items = d.items || [];
  return items.map((x) => {
    if (x.type === "separator") return sep();
    if (x.type === "label") return `<div class="p-section-label">${esc(x.label)}</div>`;
    return row(x.op, x.val ?? "", x.icon || "", x.label, x.key || "", { disabled: x.disabled, danger: x.danger });
  }).join("");
}

function renderPopup(d) {
  state = d;
  root.dataset.kind = d.kind;
  const scheme = ["obsidian","ocean","amethyst","emerald","amber","ruby","sunset","nord","paper-light"].includes(d.prefs?.colorScheme)
    ? d.prefs.colorScheme : "default";
  document.body.className = `profile-${d.profile} ${d.light ? "light" : "dark"} scheme-${scheme}`;
  document.body.classList.toggle('still',!!(d.prefs?.ecoMode||d.prefs?.gameMode||d.prefs?.reducedMotion||d.prefs?.motion===false));
  let html = "";
  switch (d.kind) {
    case "menu": html = buildMainMenu(d); break;
    case "downloads": html = buildDownloads(d); break;
    case "history": html = buildHistory(d); break;
    case "bookmarks": html = buildBookmarks(d); break;
    case "store": html = buildExtensions(d); break;
    case "shield": html = buildShield(d); break;
    case "gxcontrol": html = buildGxControl(d); break;
    case "media": html = buildMedia(d); break;
    case "tabs": html = buildTabs(d); break;
    case "context": html = buildContext(d); break;
    default: html = buildMainMenu(d);
  }
  root.innerHTML = html;
  const f = document.getElementById("pFilter");
  if (f) {
    f.focus();
    f.setSelectionRange(f.value.length, f.value.length);
  }
  requestAnimationFrame(() => {
    const rect = root.getBoundingClientRect();
    window.voidPopup.resize(Math.ceil(rect.width), Math.max(root.scrollHeight,Math.ceil(rect.height)));
  });
}

root.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-op]");
  if (!el || el.disabled) return;
  const op = el.dataset.op;
  const val = el.dataset.val;
  if (op === "mediaChoose") {
    selectedMedia = Number(val);
    renderPopup(state);
    return;
  }
  if (op === "sub") {
    if (val==="back") return renderPopup({...state,kind:"menu"});
    if (val==="store") {
      root.dataset.kind="store";
      root.innerHTML=row("sub","back","chevron-left","Назад")+sep()+buildExtensions(state);
      requestAnimationFrame(() => {
        const rect = root.getBoundingClientRect();
        window.voidPopup.resize(Math.ceil(rect.width), Math.max(root.scrollHeight, Math.ceil(rect.height)));
      });
      return;
    }
    const groups={
      file:[["new","","Новая вкладка"],["newWindow","","Новое окно"],["private","","Приватное окно"],["savePage","","Сохранить страницу как…"],["print","","Печать…"],["translatePage","","Перевести страницу…"],["siteNotifications","","Уведомления сайта…"],["panel","import","Импорт…"]],
      edit:[["edit","undo","Отменить"],["edit","copy","Копировать"],["edit","paste","Вставить"],["panel","find","Найти на странице"]],
      view:[["fullscreen","","Полный экран"],["panel","studio","Внешний вид"],["panel","history","История"]],
      favorites:[["panel","bookmarks","Все закладки"],["panel","import","Импорт…"]],
      tools:[["panel","commands","Быстрые команды"],["panel","store","Расширения"],["panel","downloads","Загрузки"],["panel","import","Импорт из браузера…"],["panel","studio","Темы оформления"],["panel","adblock","Блокировка рекламы"],["snapshot","","Захват страницы"],["devtools","","Для разработчиков"]],
      window:[["panel","spaces","Рабочие пространства"],["panel","tabs","Группы вкладок"],["splitToggle","","Разделить вкладки"]],
      help:[["panel","keys","Клавиши и справка"],["checkUpdates","","Проверить обновления"],["rollbackUpdate","","Вернуть предыдущую версию"]]
    };
    if(!groups[val]) return;
    root.dataset.kind="submenu";
    root.innerHTML=row("sub","back","chevron-left","Назад")+sep()+
      groups[val].map(([action,value,label])=>row(action,value,"",label)).join("")+
      (val==="view"?zoomRow(state.zoom||100,false):"");
    window.voidPopup.resize(root.offsetWidth,root.scrollHeight);
    root.querySelector("button")?.focus();
    return;
  }
  const keep = el.dataset.keep === "1";
  const result = await window.voidPopup.action(op, val);
  if (keep) {
    if (op === "zoom" && result?.zoom) {
      const zv = document.getElementById("zoomVal");
      if (zv) zv.textContent = result.zoom + "%";
    } else if (result?.state) {
      renderPopup({ ...state, ...result.state });
    }
  } else {
    window.voidPopup.close();
  }
});

root.addEventListener("input", (e) => {
  if (e.target.id === "pFilter") {
    filterText = e.target.value;
    renderPopup(state);
    return;
  }
  if (e.target.dataset.pref) {
    const k = e.target.dataset.pref;
    const v = Number(e.target.value);
    const map = { gxRamLimit: ["gxRamVal", v ? v + " ГБ" : "Выкл"], gxCpuLimit: ["gxCpuVal", v ? v + "%" : "Выкл"], gxNetLimit: ["gxNetVal", v ? v + " Мб/с" : "Выкл"] };
    if (map[k]) {
      const out = document.getElementById(map[k][0]);
      if (out) out.textContent = map[k][1];
    }
    window.voidPopup.action("pref", { [k]: v });
    return;
  }
  if (e.target.dataset.mediaVol) {
    window.voidPopup.action("mediaCmd", `${e.target.dataset.mediaVol}|volume|${e.target.value}`);
  }
});

root.addEventListener("submit", async (e) => {
  if (e.target.id === "pBmAdd") {
    e.preventDefault();
    const title = document.getElementById("pBmTitle")?.value?.trim() || "";
    const url = document.getElementById("pBmUrl")?.value?.trim() || "";
    if (!url) return;
    const result = await window.voidPopup.action("addBookmark", { title, url });
    if (result?.state) renderPopup({ ...state, ...result.state });
  }
});

root.addEventListener("change", (e) => {
  if (e.target.dataset.mediaSeek) {
    window.voidPopup.action("mediaCmd", `${e.target.dataset.mediaSeek}|seek|${e.target.value}`);
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") window.voidPopup.close();
});

window.voidPopup.onInit((payload) => {
  filterText = "";
  if (payload.kind === "media") selectedMedia = 0;
  renderPopup(payload);
});

window.voidPopup.onMedia((sources) => {
  if (state?.kind !== "media" || !Array.isArray(sources)) return;
  const shape = list => JSON.stringify(list.map(({time, ...item}) => item));
  const changed = shape(state.media || []) !== shape(sources);
  state.media = sources;
  if (changed) {
    if (!sources.some(s => s.tabId === selectedMedia)) selectedMedia = 0;
    renderPopup(state);
  } else {
    const m = sources.find(s => s.tabId === selectedMedia);
    if (!m) return;
    const seek = root.querySelector("[data-media-seek]");
    if (seek && document.activeElement !== seek) seek.value = Math.min(m.time || 0, m.duration);
    const times = root.querySelector(".p-media-times");
    if (times) times.firstElementChild.textContent = stamp(m.time);
  }
});
