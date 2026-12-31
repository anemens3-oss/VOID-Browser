const $ = (id) => document.getElementById(id),
  cmd = window.void.command;
let cachedWallName = "", cachedWallRequest;
function wallpaperData(name) {
  if (name !== cachedWallName) {
    cachedWallName = name;
    cachedWallRequest = cmd("wallData").catch(() => "");
  }
  return cachedWallRequest;
}
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (a, icon, title, label = "", val = "", cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  a +
  '" data-val="' +
  esc(val) +
  '" title="' +
  esc(title) +
  '" aria-label="' +
  esc(title) +
  '">' +
  (icons[icon] || "") +
  (label ? '<span class="cut">' + esc(label) + "</span>" : "") +
  "</button>";
const action = (a, text, icon = "", v = "", cls = "btn") =>
  btn(a, icon, text, text, v, cls);
const hiddenMedia = new Set();
const collapsedGroups = new Set();
let selectedMediaId = 0;
let mediaSourcesOpen = false;
const mediaLabel = (m) => [m.title, m.site].find(value =>
  typeof value === "string" && value.trim() && !/^(?:https?:\/\/|www\.)/i.test(value.trim())) ||
  (m.source || "Медиа").replace(/^www\./i, "");
function miniPlayer() {
  const sources = (s.media || []).filter((item) => !hiddenMedia.has(item.tabId));
  const m = sources.find((item) => item.tabId === selectedMediaId) ||
    sources.find((item) => item.playing) || sources[0];
  if (!m) return "";
  selectedMediaId = m.tabId;
  const pct = m.duration > 0 ? Math.min(100, Math.round(((m.time || 0) / m.duration) * 100)) : 0;
  const control = (op, icon, title, cls = "") =>
    '<button type="button" class="' + cls + '" data-act="player" data-val="' + m.tabId + '|' + op + '|0" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + (icons[icon] || "") + '</button>';
  return '<section class="miniPlayer' + (p.designProfile === "zen" ? ' isZenPlayer' : '') + '" aria-label="Воспроизведение">' +
    (m.duration ? '<div class="miniTopProg"><i style="width:' + pct + '%"></i></div>' : '') +
    '<div class="miniHead">' +
    (m.artwork
      ? '<img class="miniArtwork" src="' + esc(m.artwork) + '" alt="">'
      : '<span class="miniArtworkFallback">' + (icons["audio-lines"] || "") + '</span>') +
    '<div class="miniMeta"><strong>' + esc(mediaLabel(m)) + '</strong><small>' + esc(m.artist || m.source) + '</small></div>' +
    '<div class="miniHeadActions">' +
    (sources.length > 1 ? btn("mediaSources", "chevron-down", "Выбрать источник", "", "") : "") +
    btn("select", "external-link", "Перейти к вкладке", "", m.tabId) +
    btn("hideMedia", "x", "Скрыть", "", m.tabId) +
    '</div>' +
    '</div>' +
    (mediaSourcesOpen && sources.length > 1 ? '<div class="miniSources">' + sources.map(item =>
      '<button type="button" data-act="chooseMedia" data-val="' + item.tabId + '" aria-label="Источник: ' + esc(item.title || item.site || item.source) + '" aria-current="' + (item.tabId === m.tabId ? 'true' : 'false') + '">' +
      (item.icon ? '<img src="' + esc(item.icon) + '" alt="">' : '<span class="sourceDot ' + (item.playing ? 'playing' : '') + '"></span>') +
      '<span><strong class="cut">' + esc(item.title || item.site || item.source) + '</strong><small class="cut">' + esc(item.source) + '</small></span></button>'
    ).join('') + '</div>' : '') +
    '<div class="miniExpand">' +
    (m.duration ? '<input type="range" class="miniSeek" data-id="' + m.tabId + '" min="0" max="' + Math.round(m.duration) + '" value="' + Math.min(Math.round(m.time || 0), Math.round(m.duration)) + '" style="--pct:' + pct + '%" aria-label="Позиция воспроизведения">' : '') +
    '<div class="miniLive"><span>' + stamp(m.time || 0) + '</span><span>' + (m.duration ? stamp(m.duration) : (m.playing ? 'Live' : 'Пауза')) + '</span></div>' +
    '</div>' +
    '<div class="miniControls">' +
    control("prev", "skip-back", "Предыдущая") +
    control("toggle", m.playing ? "pause" : "play", m.playing ? "Пауза" : "Играть", "zenPlayBtn") +
    control("next", "skip-forward", "Следующая") +
    control("mute", m.muted ? "volume-x" : "volume-2", m.muted ? "Включить звук" : "Выключить звук") +
    (p.mediaPipButton !== false ? control("pip", "picture-in-picture-2", "Картинка в картинке", "miniPipBtn") : '') +
    '</div></section>';
}
function updateMiniPlayer(side, mini, bar) {
  if (!side || mini) return;
  const sources = (s.media || []).filter((item) => !hiddenMedia.has(item.tabId));
  const selected = sources.find((item) => item.tabId === selectedMediaId) ||
    sources.find((item) => item.playing) || sources[0];
  const signature = JSON.stringify({
    open: mediaSourcesOpen,
    selected: selected?.tabId,
    sources: sources.map(({time, ...item}) => item),
  });
  if (bar.dataset.media !== signature) {
    const markup = miniPlayer();
    const existing = bar.querySelector(".miniPlayer");
    if (existing) existing.outerHTML = markup;
    else if (markup) bar.querySelector(".railFoot")?.insertAdjacentHTML("beforebegin", markup);
    bar.dataset.media = signature;
  }
  const topProg = bar.querySelector(".miniTopProg i");
  if (topProg && selected) {
    const dur = Math.round(selected.duration || 0);
    const cur = Math.min(Math.round(selected.time || 0), dur);
    topProg.style.width = (dur > 0 ? Math.round((cur / dur) * 100) : 0) + "%";
  }
  const live = bar.querySelector(".miniLive");
  if (live && selected) {
    const spans = live.querySelectorAll("span");
    if (spans[0]) spans[0].textContent = stamp(selected.time || 0);
    if (spans[1]) spans[1].textContent = selected.duration ? stamp(selected.duration) : (selected.playing ? "Live" : "Пауза");
  }
  const seek = bar.querySelector(".miniSeek");
  if (seek && selected && document.activeElement !== seek) {
    const dur = Math.round(selected.duration || 0);
    const cur = Math.min(Math.round(selected.time || 0), dur);
    seek.max = dur;
    seek.value = cur;
    seek.style.setProperty("--pct", (dur > 0 ? Math.round((cur / dur) * 100) : 0) + "%");
  }
}
const options = (a, v) =>
  a
    .map(
      (x) =>
        "<option " + (x === v ? "selected" : "") + ">" + esc(x) + "</option>",
    )
    .join("");
let s,
  p,
  t,
  step = 0,
  previous = "",
  drag,
  wall = "",
  article,
  qr = "",
  zenPeeking = false,
  zenHideTimer = null;
let qrUrl = "", qrRequest = 0;
function loadPageQr() {
  const image = $("pageQrImage"), status = $("pageQrStatus");
  if (!image || !status) return;
  const url = t?.url || "";
  const request = ++qrRequest;
  if (!/^https?:\/\//i.test(url)) { status.textContent = "QR доступен для страниц HTTP и HTTPS."; return; }
  const display = (data) => {
    if (request !== qrRequest || $("pageQrImage") !== image || t?.url !== url) return;
    if (typeof data !== "string" || !data.startsWith("data:image/png;base64,")) {
      status.textContent = "Не удалось создать QR-код.";
      return;
    }
    qr = data; qrUrl = url;
    image.src = data; image.hidden = false; status.textContent = "";
  };
  if (qrUrl === url && qr) { display(qr); return; }
  cmd("qr").then(display).catch(() => {
    if (request === qrRequest) status.textContent = "Не удалось создать QR-код.";
  });
}
const lessons = [
  [
    "tabs",
    "Вкладки",
    "Откройте вкладку с Ctrl+T. Верните закрытую с Ctrl+Shift+T.",
  ],
  [
    "zen",
    "Режим Zen",
    "Сверните боковую панель или выберите горизонтальные вкладки в Studio.",
  ],
  [
    "spaces",
    "Пространства",
    "Переключайтесь между работой и личными страницами.",
  ],
  ["style", "P · A · E · S Studio", "Выберите тему и фон для каждого пространства."],
  [
    "privacy",
    "Приватность",
    "Ctrl+Shift+N открывает вкладку с временным хранилищем.",
  ],
];
let tutLangOverride = "";
function welcome() {
  if (typeof renderVoidTutorial === "function" && s) {
    renderVoidTutorial($("welcome"), s, step, tutLangOverride);
  }
}
const styles = ["Dark", "Light", "Monochrome", "Graphite", "Custom", "Minimal", "Glass", "Loft", "Classic", "Night", "Paper"];
function quick() {
  return (
    field("engine", "Поиск", [...s.engines, "Custom"]) +
    modeControl() +
    field("theme", "Режим", ["system", "light", "dark"]) +
    field("style", "Тема", styles) +
    field("start", "Начальная страница")
  );
}
function field(key, title, values) {
  let value = key === "style" ? s.spaces[s.space].style : p[key],
    attr = ' data-pref="' + key + '" aria-label="' + title + '"';
  return (
    '<label class="row"><span>' +
    title +
    "</span>" +
    (values && typeof values[0] === "string"
      ? "<select" + attr + ">" + options(values, value) + "</select>"
      : "<input" +
        attr +
        (typeof value === "boolean"
          ? ' type="checkbox" role="switch" ' + (value ? "checked" : "")
          : values
            ? ' type="range" min="' + values[0] + '" max="' + values[1] + '" style="--fill:' + Math.round(100 * (value - values[0]) / (values[1] - values[0])) + '%"'
            : ' type="' +
              (["accent", "tint", "customBg", "customBar", "customCard", "customInk", "customLine", "customAccent"].includes(key) ? "color" : "text") +
              '"') +
        ' value="' +
        esc(value) +
        '">' + (values && typeof values[0] === "number" ? '<output class="rangeValue">' + esc(value) + '</output>' : '')) +
    "</label>"
  );
}
const panel = (k, label, icon) => btn("panel", icon, label, label, k, "btn");
function fitStrip() {
  const strip = $("strip"), list = strip.querySelector(".tabs");
  if (strip.hidden || !list) {
    const railList = $("rail").querySelector(".tabs");
    const selected = railList?.querySelector(".tab.active");
    if (selected && railList.clientHeight) {
      const box = railList.getBoundingClientRect(), row = selected.getBoundingClientRect();
      if (row.bottom > box.bottom) railList.scrollTop += Math.ceil(row.bottom-box.bottom);
      else if (row.top < box.top) railList.scrollTop -= Math.ceil(box.top-row.top);
    }
    return;
  }
  const arrows = strip.querySelectorAll(".tabScrollBtn");
  arrows.forEach(el => el.hidden = true);
  const overflow = list.scrollWidth > list.clientWidth + 1;
  arrows.forEach(el => el.hidden = !overflow);
  list.dataset.overflow = String(overflow);
  if (!overflow) list.scrollLeft = 0;
  if (overflow) list.querySelector(".active")?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
}
new ResizeObserver(fitStrip).observe($("strip"));
const railObserver = new ResizeObserver(fitStrip);
$("designProfileStyle").addEventListener("load",fitStrip);
function tabList() {
  let a = s.tabs
    .filter((x) => x.space === s.space)
    .sort(
      (a, b) => Number(!!b.pin) - Number(!!a.pin),
    );
  // Keep each group contiguous in its first-seen position.
  const groupOrder = new Map();
  a.forEach((x, i) => { if (x.group && !x.pin && !groupOrder.has(x.group)) groupOrder.set(x.group, i); });
  const originalOrder = new Map(a.map((x, i) => [x.id, i]));
  a.sort((x, y) => Number(!!y.pin) - Number(!!x.pin) ||
    (x.pin ? originalOrder.get(x.id) : groupOrder.get(x.group) ?? originalOrder.get(x.id)) -
    (y.pin ? originalOrder.get(y.id) : groupOrder.get(y.group) ?? originalOrder.get(y.id)) ||
    originalOrder.get(x.id) - originalOrder.get(y.id));
  let group = "";
  return (
    '<div class="tabs">' +
    a
      .map((x) => {
        const voidHome = p.designProfile === "void" && !x.url && !x.private;
        const tabIcon = x.loading ? icons["rotate-cw"]
          : voidHome ? '<span class="newTabGlyph">' + icons.house + '</span>'
          : !x.url ? '<span class="newTabGlyph">' + (icons.compass || icons.globe) + '</span>'
          : x.favicon ? '<img class="favicon" alt="" src="' + esc(x.favicon) + '">'
          : x.private ? icons.glasses : icons.globe;
        let g =
          x.group && x.group !== group
            ? '<button type="button" draggable="true" class="group" data-drag-group="' + esc(x.group) + '" data-act="toggleGroup" data-val="' + esc(x.group) +
              '" style="--group-color:' + (["#8ab4f8", "#e57373", "#ffb74d", "#81c784", "#ba91e8", "#80cbc4"].includes(x.groupColor) ? x.groupColor : "#8ab4f8") + '" aria-expanded="' + !collapsedGroups.has(x.group) + '" title="Свернуть или развернуть группу">' +
              (collapsedGroups.has(x.group) ? icons["chevron-right"] : icons["chevron-down"]) +
              '<span class="cut">' + esc(x.group) + '</span></button>'
            : "";
        group = x.group;
        if (x.group && collapsedGroups.has(x.group) && x.id !== t.id) return g;
        return (
          g +
          '<div draggable="true" data-pin="' + !!x.pin + '" data-tab="' +
          x.id +
          '" class="tab ' +
          (x.id === t.id ? "active" : "") +
          (x.loading ? " loading" : "") +
          '">' +
          btn("select", "", x.url || (voidHome ? "Главная" : "Новая вкладка"), voidHome ? "Главная" : x.title || x.url || "Новая вкладка", x.id)
            .replace("<button",'<button aria-pressed="'+(x.id===t.id)+'"')
            .replace('<span class="cut">', tabIcon + '<span class="cut">') +
          btn("close", "x", "Закрыть", "", x.id).replace("<button",'<button aria-label="Закрыть вкладку '+esc(x.title||"Новая вкладка")+'"') +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function profileTools(design) {
  if (!design.rail || sideDesignProfile(p)) return "";
  const tools = design.rail === "panels"
    ? [["bookmarks", "Закладки", "bookmark"], ["downloads", "Загрузки", "download"], ["history", "История", "history"], ["tabs", "Вкладки", "layers"], ["media", "Медиа", "audio-lines"]]
    : design.rail === "gx"
      ? [["perf", "GX Control", "cpu"], ["spaces", "GX Пространства", "gamepad"], ["media", "GX Плеер", "audio-lines"], ["bookmarks", "Закладки", "bookmark"], ["history", "История", "history"]]
      : [["spaces", "Пространства", "folder"], ["bookmarks", "Закладки", "bookmark"], ["history", "История", "history"], ["downloads", "Загрузки", "download"], ["media", "Медиа", "audio-lines"]];
  return '<div class="profileTools" aria-label="Быстрые панели">' +
    tools.map(([key, title, icon]) => btn("panel", icon, title, "", key)).join("") +
    "</div>" + '<div class="dockFoot">' +
    btn("panel", "shield", "AdBlock", "", "adblock") +
    btn("panel", "palette", "Темы", "", "studio") +
    btn("panel", "settings", "Настройки", "", "settings") + '</div>';
}
function toolbarButton(key, design) {
  const menuIcon = design?.menuIcon || "ellipsis";
  if (key === "shield") {
    const cnt = s?.adblock?.blockedSession || s?.blocked || 0;
    return '<button type="button" class="shieldBtn" data-act="shieldPopup" title="AdBlock и защита" aria-label="AdBlock и защита">' +
      icons[s?.adblock?.enabled === false ? "shield-off" : "shield"] +
      (cnt > 0 ? '<span class="shieldBadge">' + (cnt > 99 ? "99+" : cnt) + '</span>' : '') +
      '</button>';
  }
  const buttons = {
    bookmark: ["bookmark", "star", "Закладка"],
    media: ["panel", "audio-lines", "Media Center", "media"],
    private: ["private", "glasses", "Инкогнито"],
    downloads: ["panel", "download", "Загрузки", "downloads"],
    store: ["openCws", "puzzle", "Магазин расширений Chrome (ПКМ — управление)"],
    profile: ["panel", "user-round", "Профиль", "profile"],
    menu: ["panel", menuIcon, "Меню", "menu"],
    verticalToggle: ["toggleVertical", "panel-left", "Вертикальные вкладки"],
    split: ["splitToggle", "columns-2", "Разделить экран"],
    copilot: ["aiToggleDrawer", "sparkles", "P · A · E · S AI"],
    ai: ["aiToggleDrawer", "sparkles", "P · A · E · S AI (Ctrl+Shift+I)"],
    share: ["qr", "share", "Поделиться"],
    new: ["new", "plus", "Новая вкладка"],
    tabs: ["panel", "layout-grid", "Вкладки", "tabs"],
    snapshot: ["snapshot", "camera", "Снимок экрана"],
    gxcontrol: ["gxPopup", "cpu", "GX Control"],
  };
  const cfg = buttons[key];
  if (!cfg) return "";
  const [act, icon, title, value = ""] = cfg;
  return btn(act, icon, title, "", value);
}
let activeBmFolder = "";
let dragBmUrl = "";
function renderBookmarksBar(side) {
  const bar = $("bookmarksBar");
  if (!bar) return;
  const show = !!(p.bookmarksBar && !t.private && !s.panel && p.designProfile !== "zen");
  bar.hidden = !show;
  if (!show) { bar.innerHTML = ""; bar.dataset.sig = ""; return; }
  bar.classList.toggle("bmAutoHide", !!p.bmAutoHide);
  bar.classList.toggle("bmIconsOnly", !!p.bmIconsOnly);
  bar.classList.toggle("bmHideExtras", !!p.bmHideExtras);
  bar.classList.toggle("bmAlignCenter", p.bmAlign === "center");
  bar.classList.toggle("bmAlignRight", p.bmAlign === "right");
  bar.style.setProperty("--bm-max-w", (p.bmMaxWidth || 160) + "px");
  const bms = s.bookmarks || [];
  const sig = bms.map((b) => b.url + "|" + (b.title || "") + "|" + (b.folder || "") + "|" + (b.favicon ? 1 : 0)).join(";;") + "::" + activeBmFolder + "::" + !!p.bmOpenNewTab + "::" + !!p.bmIconsOnly + "::" + !!p.bmHideExtras;
  if (bar.dataset.sig === sig) return;
  bar.dataset.sig = sig;
  const folders = [...new Set(bms.map((b) => b.folder || "").filter(Boolean))].sort();
  const visible = bms.filter((b) => !activeBmFolder || (b.folder || "") === activeBmFolder);
  const bmAct = p.bmOpenNewTab ? "openUrlNewTab" : "go";
  bar.innerHTML =
    '<div class="bmScroll">' +
    (folders.length && !p.bmHideExtras
      ? '<button type="button" class="bmChip bmFolderChip' + (!activeBmFolder ? " on" : "") + '" data-act="bmFolder" data-val="">' + (icons.folder || "") + '<span>Все</span></button>' +
        folders.map((f) => '<button type="button" class="bmChip bmFolderChip' + (activeBmFolder === f ? " on" : "") + '" data-act="bmFolder" data-val="' + esc(f) + '">' + (icons.folder || "") + '<span class="cut">' + esc(f) + '</span></button>').join("") +
        '<span class="bmSep"></span>'
      : '') +
    (visible.length
      ? visible.slice(0, 40).map((b) =>
          '<button type="button" class="bmChip" draggable="true" data-bm-url="' + esc(b.url) + '" data-act="' + bmAct + '" data-val="' + esc(b.url) + '" title="' + esc((b.title || b.url) + "\n" + b.url + "\nПКМ — меню") + '">' +
          (typeof renderSiteLogo === "function" ? renderSiteLogo(b, "bmFav") : icons.globe) +
          (p.bmIconsOnly ? '' : '<span class="cut">' + esc(b.title || b.url) + '</span>') + '</button>'
        ).join("")
      : '<span class="bmEmptyHint">Нажмите + чтобы добавить закладку</span>') +
    '</div>' +
    (p.bmHideExtras ? '' : '<button type="button" class="bmAddBtn" data-act="quickAddBookmark" title="Добавить закладку" aria-label="Добавить закладку">' + (icons.plus || "+") + '</button>');
}
function openEditBookmarkModal(url) {
  const bm = (s?.bookmarks || []).find((x) => x.url === url);
  if (!bm) return;
  document.querySelector("dialog.quickBmDlg")?.remove();
  const dlg = document.createElement("dialog");
  dlg.className = "quickBmDlg";
  const folders = [...new Set((s?.bookmarks || []).map((b) => b.folder || "").filter(Boolean))].sort();
  dlg.innerHTML =
    '<h3>Изменить закладку</h3>' +
    '<form method="dialog">' +
    '<label for="ebmTitle">Название</label>' +
    '<input id="ebmTitle" type="text" value="' + esc(bm.title || "") + '" autocomplete="off">' +
    '<label for="ebmUrl">Ссылка (URL)</label>' +
    '<input id="ebmUrl" type="text" value="' + esc(bm.url || "") + '" autocomplete="off" required>' +
    '<label for="ebmFolder">Папка</label>' +
    '<input id="ebmFolder" type="text" list="ebmFolders" placeholder="Без папки" value="' + esc(bm.folder || "") + '" autocomplete="off">' +
    '<datalist id="ebmFolders">' + folders.map((f) => '<option value="' + esc(f) + '">').join("") + '</datalist>' +
    '<div id="ebmErr" style="color:#ff6b6b;font-size:12px;margin-top:8px;min-height:14px"></div>' +
    '<div class="dlgBtns">' +
    '<button type="button" class="btn" id="ebmCancel">Отмена</button>' +
    '<button type="submit" class="primary">Сохранить</button>' +
    '</div></form>';
  dlg.querySelector("#ebmCancel").onclick = () => dlg.close();
  dlg.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const res = await cmd("editBookmark", {
      oldUrl: bm.url,
      title: dlg.querySelector("#ebmTitle").value.trim(),
      url: dlg.querySelector("#ebmUrl").value.trim(),
      folder: dlg.querySelector("#ebmFolder").value.trim(),
    });
    if (res && res.ok === false) {
      dlg.querySelector("#ebmErr").textContent = res.error || "Проверьте адрес ссылки";
      return;
    }
    dlg.close();
    render(await cmd("state"), true);
  };
  dlg.onclose = () => dlg.remove();
  document.body.append(dlg);
  dlg.showModal();
  dlg.querySelector("#ebmTitle")?.focus();
}
const WIN_RESERVED_KEYS = {
  "Win+KeyL": "блокировка экрана Windows",
  "Win+KeyD": "показать рабочий стол Windows",
  "Win+KeyE": "проводник Windows",
  "Win+KeyR": "окно «Выполнить» Windows",
  "Win+KeyX": "системное меню Windows",
  "Win+Tab": "представление задач Windows",
  "Alt+Tab": "переключение окон Windows",
  "Alt+F4": "закрытие окна Windows",
  "Ctrl+Alt+Delete": "экран безопасности Windows",
};
const CUSTOM_VOID_CMDS = [
  ["adblock", "Открыть панель AdBlock"],
  ["media", "Открыть медиаплеер"],
  ["downloads", "Открыть загрузки"],
  ["history", "Открыть историю"],
  ["bookmarks", "Открыть закладки"],
  ["ai", "Открыть P · A · E · S AI"],
  ["settings", "Открыть настройки"],
  ["studio", "Открыть P · A · E · S Studio"],
  ["privacy", "Открыть приватность"],
  ["snapshot", "Сделать скриншот"],
  ["split", "Разделить экран"],
  ["tabs", "Поиск по вкладкам"],
  ["commands", "Командная палитра"],
  ["private", "Новое приватное окно"],
];
function fmtKeyLabel(raw) {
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
function captureShortcutFromEvent(e) {
  if (
    !/^(Key[A-Z]|Digit[0-9]|Comma|Period|Slash|Minus|Equal|BracketLeft|BracketRight|Space|Tab|Home|End|Delete|Backspace|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|F(?:[1-9]|1[0-2]))$/.test(e.code) ||
    (!e.ctrlKey && !e.altKey && !e.metaKey && !/^F(?:[1-9]|1[0-2])$/.test(e.code))
  ) return "";
  return (e.ctrlKey ? "Ctrl+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + (e.metaKey ? "Win+" : "") + e.code;
}
function buildHotkeyOwners(prefs) {
  const owners = {};
  const push = (k, label) => { if (k) (owners[k] ||= []).push(label); };
  for (const [kid, kval] of Object.entries(prefs?.keys || {})) push(kval, kid);
  for (const [kid, kval] of Object.entries(prefs?.altKeys || {})) push(kval, kid + ":alt");
  for (const ch of (prefs?.customHotkeys || [])) {
    if (ch.shortcut) push(ch.shortcut, "custom:" + ch.id);
    if (ch.altShortcut) push(ch.altShortcut, "custom:" + ch.id + ":alt");
  }
  return owners;
}
function openCustomHotkeyModal(editId = "") {
  document.querySelector("dialog.customHkDlg")?.remove();
  const list = Array.isArray(p?.customHotkeys) ? p.customHotkeys : [];
  const ex = editId ? list.find((x) => x.id === editId) : null;
  const dlg = document.createElement("dialog");
  dlg.className = "aiDlg narrow customHkDlg";
  const curType = ex?.actionType || "openUrl";
  dlg.innerHTML =
    '<div class="aiDlgHead"><h3>' + (ex ? "Изменить пользовательское действие" : "Добавить собственное действие") + '</h3>' +
    '<button type="button" class="btn sm" id="chkClose" aria-label="Закрыть">✕</button></div>' +
    '<form method="dialog" class="aiDlgBody">' +
    '<p class="muted" style="margin-top:0;font-size:11.5px">Поддерживаются только безопасные действия браузера (URL, новая вкладка, номер вкладки, команды P · A · E · S). Произвольные команды ОС и скрипты запрещены.</p>' +
    '<div class="aiFormGrid">' +
    '<label class="aiSpan2">Название действия<input id="chkLabel" type="text" maxlength="60" placeholder="Например: Открыть YouTube" value="' + esc(ex?.label || "") + '" required></label>' +
    '<label class="aiSpan2">Тип действия<select id="chkType">' +
    '<option value="openUrl"' + (curType === "openUrl" ? " selected" : "") + '>Открыть сайт (URL)</option>' +
    '<option value="newTab"' + (curType === "newTab" ? " selected" : "") + '>Открыть новую вкладку</option>' +
    '<option value="switchTabIndex"' + (curType === "switchTabIndex" ? " selected" : "") + '>Переключить на вкладку (1–9)</option>' +
    '<option value="voidCommand"' + (curType === "voidCommand" ? " selected" : "") + '>Команда P · A · E · S</option>' +
    '</select></label>' +
    '<label class="aiSpan2" id="chkUrlWrap">Адрес (https://… или http://localhost…)<input id="chkUrl" type="text" placeholder="https://www.youtube.com" value="' + esc(curType === "openUrl" ? (ex?.target || "") : "") + '"></label>' +
    '<label class="aiSpan2" id="chkIdxWrap">Номер вкладки (1–9)<input id="chkIdx" type="number" min="1" max="9" value="' + esc(curType === "switchTabIndex" ? (ex?.target || "1") : "1") + '"></label>' +
    '<label class="aiSpan2" id="chkCmdWrap">Команда P · A · E · S<select id="chkCmd">' + CUSTOM_VOID_CMDS.map(([id, lbl]) => '<option value="' + esc(id) + '"' + (curType === "voidCommand" && ex?.target === id ? " selected" : "") + '>' + esc(lbl) + '</option>').join("") + '</select></label>' +
    '<label>Основное сочетание<div class="hkCtrl"><input id="chkKey1" readonly data-bind-custom="primary" data-raw="' + esc(ex?.shortcut || "") + '" placeholder="Нажмите клавиши" value="' + esc(fmtKeyLabel(ex?.shortcut || "")) + '"><button type="button" class="btn sm" id="chkKey1Clear" title="Очистить">×</button></div></label>' +
    '<label>Альтернативное сочетание<div class="hkCtrl"><input id="chkKey2" readonly data-bind-custom="alt" data-raw="' + esc(ex?.altShortcut || "") + '" placeholder="Необязательно" value="' + esc(fmtKeyLabel(ex?.altShortcut || "")) + '"><button type="button" class="btn sm" id="chkKey2Clear" title="Очистить">×</button></div></label>' +
    '</div>' +
    '<div id="chkWarn" class="hkWarnNote" role="status"></div>' +
    '<div id="chkErr" style="color:#ff8080;font-size:12px;margin-top:6px;min-height:14px"></div>' +
    '<div class="dlgBtns" style="margin-top:12px">' +
    '<button type="button" class="btn" id="chkCancel">Отмена</button>' +
    '<button type="submit" class="primary">Сохранить</button>' +
    '</div></form>';
  const syncType = () => {
    const t = dlg.querySelector("#chkType").value;
    dlg.querySelector("#chkUrlWrap").hidden = t !== "openUrl";
    dlg.querySelector("#chkIdxWrap").hidden = t !== "switchTabIndex";
    dlg.querySelector("#chkCmdWrap").hidden = t !== "voidCommand";
  };
  const refreshWarn = () => {
    const warn = [];
    const k1 = dlg.querySelector("#chkKey1").dataset.raw || "";
    const k2 = dlg.querySelector("#chkKey2").dataset.raw || "";
    const owners = buildHotkeyOwners(p);
    for (const [lbl, k] of [["Основное", k1], ["Альтернативное", k2]]) {
      if (!k) continue;
      if (WIN_RESERVED_KEYS[k]) warn.push(`${lbl} (${fmtKeyLabel(k)}) зарезервировано Windows: ${WIN_RESERVED_KEYS[k]}.`);
      const others = (owners[k] || []).filter((o) => !ex || !o.startsWith("custom:" + ex.id));
      if (others.length) warn.push(`${lbl} (${fmtKeyLabel(k)}) пересекается с существующей командой (${others.length}).`);
    }
    if (k1 && k2 && k1 === k2) warn.push("Основное и альтернативное сочетания совпадают.");
    dlg.querySelector("#chkWarn").textContent = warn.join(" ");
  };
  dlg.querySelector("#chkType").onchange = syncType;
  dlg.querySelector("#chkKey1Clear").onclick = () => { const el = dlg.querySelector("#chkKey1"); el.dataset.raw = ""; el.value = ""; refreshWarn(); };
  dlg.querySelector("#chkKey2Clear").onclick = () => { const el = dlg.querySelector("#chkKey2"); el.dataset.raw = ""; el.value = ""; refreshWarn(); };
  dlg.querySelector("#chkClose").onclick = () => dlg.close();
  dlg.querySelector("#chkCancel").onclick = () => dlg.close();
  dlg._refreshWarn = refreshWarn;
  dlg.querySelector("form").onsubmit = async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const errEl = dlg.querySelector("#chkErr");
    errEl.textContent = "";
    const label = dlg.querySelector("#chkLabel").value.trim().slice(0, 60);
    const actionType = dlg.querySelector("#chkType").value;
    let target = "";
    if (actionType === "openUrl") {
      const rawUrl = dlg.querySelector("#chkUrl").value.trim();
      const full = /^https?:\/\//i.test(rawUrl) ? rawUrl : (rawUrl ? "https://" + rawUrl : "");
      try {
        const u = new URL(full);
        if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) throw new Error();
        target = u.href;
      } catch {
        errEl.textContent = "Введите корректный http:// или https:// адрес.";
        return;
      }
    } else if (actionType === "switchTabIndex") {
      const n = Math.max(1, Math.min(9, Number(dlg.querySelector("#chkIdx").value) || 1));
      target = String(n);
    } else if (actionType === "voidCommand") {
      target = dlg.querySelector("#chkCmd").value;
    }
    const shortcut = dlg.querySelector("#chkKey1").dataset.raw || "";
    const altShortcut = dlg.querySelector("#chkKey2").dataset.raw || "";
    if (!shortcut && !altShortcut) {
      errEl.textContent = "Назначьте хотя бы одно сочетание клавиш.";
      return;
    }
    const owners = buildHotkeyOwners(p);
    if ((shortcut && shortcut === altShortcut) || [shortcut, altShortcut].some(k =>
      k && (WIN_RESERVED_KEYS[k] || (owners[k] || []).some(id => !ex || ![ "custom:" + ex.id, "custom:" + ex.id + ":alt" ].includes(id))))) {
      errEl.textContent = "Сочетание занято или зарезервировано. Выберите другое.";
      return;
    }
    const nextItem = {
      id: ex?.id || ("ch_" + Date.now().toString(36)),
      label: label || target || actionType,
      actionType,
      target,
      shortcut,
      altShortcut,
    };
    const nextList = ex ? list.map((x) => x.id === ex.id ? nextItem : x) : [...list, nextItem];
    await cmd("prefs", { customHotkeys: nextList });
    dlg.close();
    render(await cmd("state"), true);
  };
  dlg.onclose = () => dlg.remove();
  document.body.append(dlg);
  syncType();
  refreshWarn();
  dlg.showModal();
  dlg.querySelector("#chkLabel")?.focus();
}
function renderStatusBar(design) {
  const bar = $("statusBar");
  if (!bar) return;
  const show = statusBarDesignProfile(p);
  bar.hidden = !show;
  if (!show) { bar.innerHTML = ""; return; }
  const clockStr = new Date().toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
  bar.innerHTML =
    btn("panel", "panel-left", "Панели", "", "bookmarks") +
    btn("panel", "shield", "AdBlock: " + (s.adblock?.blockedTotal || 0), String(s.adblock?.blockedTotal || 0), "adblock") +
    btn("snapshot", "camera", "Снимок", "", "") +
    btn("panel", "zap", "Команды", "", "commands") +
    '<span class="sbSpacer"></span>' +
    btn("panel", "clock-3", "Время", clockStr, "settings") +
    btn("zoomOut", "minus", "Уменьшить", "", "") +
    '<span>' + (s.zoom || 100) + '%</span>' +
    btn("zoomIn", "plus", "Увеличить", "", "");
}
function arrangeHome(design) {
  const home = document.querySelector("#surface .home");
  if (!home) return;
  const blocks = {
    brand: [home.querySelector(".profileHomeLabel"), home.querySelector(".brandWord")],
    widgets: [home.querySelector(".widgets")],
    search: [home.querySelector(".search")],
    notice: [home.querySelector(":scope > p")],
    shortcuts: [home.querySelector(".shortcuts")],
    recent: [home.querySelector(".recent")],
    download: [home.querySelector('[data-act="panel"][data-val="downloads"]')],
  };
  for (const section of design.homeOrder)
    for (const element of blocks[section] || [])
      if (element) home.append(element);
}
function render(next, force = false) {
  s = next;
  for (const id of hiddenMedia)
    if (!s.media?.some((m) => m.tabId === id)) hiddenMedia.delete(id);
  p = s.prefs;
  t = s.tabs.find((x) => x.id === s.activeId);
  const design = currentDesignProfile(p), side = sideDesignProfile(p);
  const profileStyle = $("designProfileStyle");
  const desiredStyle = "design-profiles/" + p.designProfile + "/profile.css";
  if (profileStyle.getAttribute("href") !== desiredStyle) profileStyle.setAttribute("href", desiredStyle);
  const sp = s.spaces[s.space],
    mini = side && p.collapsed && p.designProfile !== "zen";
  const wallBg = sp.wall || "";
  const appBg = $("appBg");
  if (appBg) {
    const wallChanged = appBg.dataset.wallName !== wallBg;
    appBg.dataset.wallName = wallBg;
    appBg.style.filter = "";
    if (wallBg === "gradient" && sp.gradient && typeof buildGradientCss === "function") {
      const gCss = buildGradientCss(sp.gradient);
      if (gCss) {
        appBg.style.backgroundImage = gCss.image;
        appBg.style.backgroundColor = gCss.color;
        appBg.style.filter = `blur(var(--blur, 0px)) brightness(${Math.round(gCss.brightness * ((100 - (p.dim || 0)) / 100))}%)`;
      }
    } else if (wallBg.startsWith("art-")) {
      const item = catalog[Number(wallBg.slice(4))];
      appBg.style.backgroundImage = item ? 'url("photos/' + item.file + '")' : "";
      appBg.style.backgroundColor = "#0b1120";
    } else if (wallBg.startsWith("#")) {
      appBg.style.backgroundImage = "";
      appBg.style.backgroundColor = wallBg;
    } else if (wallBg.startsWith("wall-")) {
      appBg.style.backgroundColor = "#0b1120";
      if (wallChanged) wallpaperData(wallBg).then((u) => {
        if (u && s.spaces[s.space].wall === wallBg) appBg.style.backgroundImage = 'url("' + u + '")';
      });
    } else {
      // Rich default aurora/twilight gradient for Start Page backdrop (desktop shows through Acrylic chrome when Glass is ON)
      appBg.style.backgroundImage =
        "radial-gradient(circle at 12% 22%, rgba(37,99,235,0.85) 0%, transparent 52%), " +
        "radial-gradient(circle at 88% 78%, rgba(190,24,93,0.68) 0%, transparent 54%), " +
        "linear-gradient(135deg, #07152e 0%, #0f172a 46%, #2b0f2f 100%)";
      appBg.style.backgroundColor = "#091124";
    }
  }
  const isLightStyle = p.theme === "light" || (p.theme === "system" && !s.dark) || ["Light", "Paper"].includes(sp.style) || p.colorScheme === "paper-light";
  const isGlass = Boolean(p.glass);
  const topChromeMap = { chrome: 76, firefox: 76, edge: 76, safari: 76, opera: 76, "opera-gx": 76, brave: 76, vivaldi: 76, void: 76 };
  document.body.className = [
    isLightStyle ? "" : "dark",
    side ? "vertical" : unifiedDesignProfile(p) ? "unified" : "horizontal",
    "profile-" + p.designProfile,
    p.designProfile === "void" && (!wallBg || wallBg === "art-0") ? "voidDefaultWall" : "",
    "scheme-" + (p.colorScheme || "default"),
    sp.style,
    isGlass ? "Glass" : "",
    isGlass && p.alpha === 0 && p.blur === 0 ? "zeroGlass" : "",
    wallBg ? "hasWall" : "",
    mini ? "compact" : "",
    p.designProfile === "zen" && p.collapsed ? "zenCompact" : "",
    p.designProfile === "zen" && p.collapsed && zenPeeking ? "zenPeek" : "",
    p.designProfile === "zen" && t.url && !s.panel && !t.error ? "zenWeb" : "",
    p.motion && !p.reducedMotion && !p.gameMode && !p.ecoMode && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "" : "still",
    p.highContrast ? "highContrast" : "",
    String(s.material || "").startsWith("Acrylic") ? "acrylic" : "",
    t.private ? "stealth" : "",
    p.tabStyle === "floating" ? "tabStyle-floating" : p.tabStyle === "square" ? "tabStyle-square" : "",
    p.tabCompact ? "tabCompact" : "",
    !side && p.tabPosition === "bottom" && p.designProfile === "void" ? "tabPosBottom" : "",
    p.hideTabSearch ? "hideTabSearch" : "",
    p.hideTabSeparators ? "hideTabSeparators" : "",
    p.designProfile === "brave" && p.braveToolbarHidden ? "braveToolbarHidden" : "",
  ].filter(Boolean).join(" ");
  let css = {
    "--tint": p.tint,
    "--top-chrome": (side ? 0 : (p.designProfile === "brave" && p.braveToolbarHidden ? 38 : (topChromeMap[p.designProfile] || 76))) + "px",
    "--side": (p.designProfile === "zen" ? (p.collapsed ? 0 : Math.min(p.width, 188)) : (mini ? 56 : p.width)) + "px",
    "--density": p.density + "px",
    "--r": p.radius + "px",
    "--tab-radius": (p.tabRadius ?? 8) + "px",
    "--void-tab-width": (p.voidTabWidth ?? 210) + "px",
    "--void-tab-height": (p.voidTabHeight ?? 32) + "px",
    "--accent": p.accent,
    "--alpha": p.alpha + "%",
    "--grain": String(p.grain / 100),
    "--fs": p.font + "px",
    "--blur": p.blur + "px",
    "--opacity": (100 - p.dim) / 100,
    "--custom-bg": p.customBg,
    "--custom-bar": p.customBar,
    "--custom-card": p.customCard,
    "--custom-ink": p.customInk,
    "--custom-line": p.customLine,
    "--custom-accent": p.customAccent,
    "--void-scale": String(p.voidHomeScale / 100),
    "--void-density": String(p.voidHomeDensity / 100),
    "--void-outline-width": p.voidOutlineWidth + "px",
    "--void-outline-bright": p.voidOutlineBright + "%",
    "--void-outline-angle": p.voidOutlineAngle + "deg",
    "--void-outline-speed": p.voidOutlineSpeed + "s",
    "--void-outline-direction": p.voidOutlineDirection === "reverse" ? "reverse" : "normal",
    "--void-font": p.voidHomeFont === "serif" ? "Georgia, serif" : p.voidHomeFont === "mono" ? "Consolas, monospace" : '"Segoe UI Variable", "Segoe UI", sans-serif',
    "--void-home-radius": p.voidHomeShape === "round" ? "999px" : p.voidHomeShape === "soft" ? "12px" : "2px",
  };
  document.body.classList.toggle("voidOutlineMotion", !!(p.voidOutlineMotion && p.motion && !p.reducedMotion && !p.ecoMode && !p.gameMode && !matchMedia("(prefers-reduced-motion: reduce)").matches));
  window.dispatchEvent(new Event("paes-motion-change"));
  document.body.classList.toggle("voidOutlineEnabled", !!p.voidOutlineEnabled);
  for (let k in css) document.body.style.setProperty(k, css[k]);
  $("welcome").hidden = s.welcomed;
  if (!s.welcomed) {
    if (!$("welcome").innerHTML || force) {
      if (!$("welcome").innerHTML && Number.isInteger(s.tutorial?.lastStep)) {
        step = Math.max(0, Math.min(7, s.tutorial.lastStep));
      }
      welcome();
    }
    void signalStartupPaint();
    return;
  }
  $("welcome").innerHTML = "";
  let logo =
    '<button class="logo" data-act="' + (p.designProfile === "zen" ? "panel" : "home") + '"' + (p.designProfile === "zen" ? ' data-val="menu" aria-label="Меню"' : "") + '><img src="branding/paes-mark.svg" alt="P · A · E · S">' +
    (mini ? "" : "P · A · E · S" + (t.private ? '<small class="stealthBadge">STEALTH</small>' : "")) +
    "</button>";
  let spaces =
    '<div class="space">' +
    (mini
      ? ""
      : '<select id="spaces" aria-label="Пространство">' +
        s.spaces
          .map(
            (x, i) =>
              '<option value="' +
              i +
              '" ' +
              (i === s.space ? "selected" : "") +
              ">" +
              esc(x.name) +
              "</option>",
          )
          .join("") +
        "</select>") +
    btn("panel", "folder", "Пространства", "", "spaces") +
    "</div>";
  let bar = side ? $("rail") : $("strip");
  let other = side ? $("strip") : $("rail");
  if (other.innerHTML) {
    other.innerHTML = "";
    other.dataset.mark = "";
    other._key = null;
  }
  $("rail").hidden = !side;
  $("strip").hidden = side;
  $("dock").hidden = !dockDesignProfile(p);
  if (dockDesignProfile(p)) $("dock").innerHTML = profileTools(design);
  else $("dock").innerHTML = "";
  let offset = bar.querySelector(".tabs");
  let scroll = [offset?.scrollLeft || 0, offset?.scrollTop || 0];
  const arrows =
    btn("back", "arrow-left", "Назад") +
    btn("forward", "arrow-right", "Вперёд") +
    btn("reload", "rotate-cw", "Обновить") +
    btn("home", "house", "Стартовая");
  const railKey = JSON.stringify([
    p.designProfile,
    p.braveToolbarHidden,
    p.voidLogo || 1,
    side,
    [...collapsedGroups],
    mini,
    s.space,
    s.spaces,
    t.id,
    s.tabs.map((x) => [
      x.id,
      x.space,
      x.group,
      x.pin,
      x.title,
      x.url,
      x.loading,
      x.favicon,
    ]),
  ]);
  if (bar._key !== railKey) {
    bar._key = railKey;
    let rail = side
      ? '<div class="flex">' +
        logo +
        (mini ? "" : btn("collapse", "panel-left-close", "Свернуть")) +
        "</div>" +
        (mini ? "" : '<div class="arrows">' + arrows + "</div>") +
        spaces +
        btn(
          "new",
          "plus",
          "Новая вкладка",
          mini ? "" : "Новая вкладка",
          "",
          "addTab",
        ) +
        tabList() +
        (mini
          ? btn("collapse", "panel-left-open", "Развернуть")
          : miniPlayer() + '<div class="railExtStrip" id="railExtStrip"></div><div class="railFoot">' +
            btn("aiToggleDrawer", "sparkles", "P · A · E · S AI (Ctrl+Shift+I)") +
            btn("panel", "audio-lines", "Media Center", "", "media") +
            btn("panel", "history", "История", "", "history") +
            btn("panel", "bookmark", "Закладки", "", "bookmarks") +
            btn("panel", "palette", "P · A · E · S Studio", "", "studio") +
            btn("panel", "settings", "Настройки", "", "settings") +
            "</div>")
      : btn("panel", "chevron-down", "Поиск по вкладкам", "", "tabs") +
        btn("scrollTabs", "chevron-left", "Прокрутить влево", "", "-180", "tabScrollBtn") +
        tabList() +
        btn("scrollTabs", "chevron-right", "Прокрутить вправо", "", "180", "tabScrollBtn") +
        btn("new", "plus", tr("newTab")) +
        (p.designProfile === "brave"
          ? btn("toggleBraveToolbar", p.braveToolbarHidden ? "chevron-down" : "arrow-up", p.braveToolbarHidden ? "Показать панель Brave" : "Скрыть панель Brave", "", "", "braveToolbarToggle")
          : "") +
        btn(
          "panel",
          "folder",
          "Пространства",
          sp.name,
          "spaces",
          "classicSpace",
        );
    if (bar.dataset.mark !== rail) {
      bar.innerHTML = rail;
      bar.dataset.mark = rail;
      bar.dataset.media = "";
      bar.querySelector(".tabs").scrollTo(...scroll);
      railObserver.disconnect();
      if (side) railObserver.observe(bar.querySelector(".tabs"));
      requestAnimationFrame(fitStrip);
      if (previous !== t.id)
        bar
          .querySelector(".active")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
  updateMiniPlayer(side, mini, bar);
  let n = $("nav");
  // A collapsed vertical rail still needs the side-toolbar layout. Switching to
  // the horizontal toolbar spreads controls across the page during collapse.
  let mode = side ? "side" : "top";
  const langKey = p.language || "ru";
  if (n.dataset.mode !== mode + ":" + p.designProfile + ":" + langKey) {
    n.dataset.mode = mode + ":" + p.designProfile + ":" + langKey;
    const formHtml = '<form><span id="security" class="flex"></span><input id="address" placeholder="' + tr("searchPlaceholder") + '" spellcheck="false" autocomplete="off" aria-controls="suggest"><div id="suggest" class="suggestBox" role="listbox" hidden></div></form>';
    const tbHtml = (profileToolbar[p.designProfile] || profileToolbar.void).map((k) => toolbarButton(k, design)).join("");
    if (mode === "side") {
      n.innerHTML =
        '<div class="navLeft">' + btn("panel", "list-filter", "Поиск по вкладкам", "", "tabs") + '</div>' +
        formHtml +
        '<div class="navRight">' + tbHtml + '</div>';
    } else {
      n.innerHTML = arrows + formHtml + '<span id="extToolbar" class="extToolbar"></span>' + tbHtml;
    }
  }
  const pinnedExts = (s.extensions || []).filter((x) => x.enabled && x.pinned !== false);
  const extSig = pinnedExts.map((x) => x.id + ":" + (x.iconData ? 1 : 0)).join("|");
  const extMarkup = pinnedExts.map((x) =>
    '<button type="button" class="extTbBtn" data-act="extToolbarOpen" data-val="' + esc(x.id) + '" data-ext-ctx="' + esc(x.id) + '" title="' + esc(x.name + " · ПКМ — меню") + '" aria-label="' + esc(x.name) + '">' +
    (x.iconData ? '<img src="' + esc(x.iconData) + '" alt="">' : icons.puzzle) +
    '</button>'
  ).join("");
  const extTb = n.querySelector("#extToolbar");
  if (extTb && extTb.dataset.sig !== extSig) {
    extTb.dataset.sig = extSig;
    extTb.innerHTML = extMarkup;
  }
  const railExt = $("railExtStrip");
  if (railExt && railExt.dataset.sig !== extSig) {
    railExt.dataset.sig = extSig;
    railExt.innerHTML = extMarkup;
  }
  const shieldEl = n.querySelector(".shieldBtn");
  if (shieldEl) {
    const cnt = s.adblock?.blockedSession || s.blocked || 0;
    let badge = shieldEl.querySelector(".shieldBadge");
    if (cnt > 0) {
      if (!badge) { badge = document.createElement("span"); badge.className = "shieldBadge"; shieldEl.append(badge); }
      badge.textContent = cnt > 99 ? "99+" : String(cnt);
    } else if (badge) badge.remove();
  }
  renderStatusBar(design);
  renderBookmarksBar(side);
  const splitBar = $("splitBar");
  if (splitBar) {
    const splitTab = s.split ? s.tabs.find((x) => x.id === s.split) : null;
    const showSplit = !!(splitTab && !s.panel);
    splitBar.hidden = !showSplit;
    if (showSplit) {
      splitBar.innerHTML =
        '<div class="splitNames">' +
        icons["columns-2"] +
        '<span class="splitPill" title="' + esc(t.title || t.url) + '">' + esc(t.title || t.url || "Вкладка 1") + '</span>' +
        '<span>/</span>' +
        '<span class="splitPill" title="' + esc(splitTab.title || splitTab.url) + '">' + esc(splitTab.title || splitTab.url || "Вкладка 2") + '</span>' +
        '</div>' +
        '<button type="button" data-act="swapSplit" title="Поменять вкладки местами">⇄ Поменять</button>' +
        '<button type="button" class="splitExit" data-act="split" data-val="0" title="Вернуться к одной вкладке">× Выйти из разделения</button>';
    } else {
      splitBar.innerHTML = "";
    }
  }
  const storeBar = $("storeBar");
  if (storeBar) {
    const cwsMatch = /^https:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/[^?#]*\/([a-p]{32})(?:[/?#]|$)/i.exec(t.url || "");
    const showStore = !!(cwsMatch && !s.panel);
    storeBar.hidden = !showStore;
    if (showStore) {
      const extId = cwsMatch[1];
      const installed = (s.extensions || []).some((x) => x.id === "cws-" + extId);
      storeBar.innerHTML =
        icons.puzzle +
        '<span class="grow cut">Chrome Web Store · ID <code>' + esc(extId) + '</code> — официальная кнопка Chrome недоступна в Electron</span>' +
        (installed
          ? '<span class="storeBarDone">' + (s.extensions.find(x=>x.id==="cws-"+extId)?.permissions?.some(pm=>pm.startsWith("declarativeNetRequest")) ? "Установлено · фильтрация не подтверждена" : "✓ Установлено в P · A · E · S") + '</span>'
          : '<button type="button" class="storeBarBtn" data-act="cwsInstall" data-val="' + esc(extId) + '">Установить в P · A · E · S</button>');
    } else {
      storeBar.innerHTML = "";
    }
  }
  if (previous !== t.id) {
    clearTimeout(searchTimer);
    $("suggest").innerHTML = "";
  }
  if (previous !== t.id || document.activeElement !== $("address"))
    $("address").value = t.url;
  $("security").innerHTML =
    (t.private ? icons.glasses : "") +
    (t.url.startsWith("http:")
      ? icons["triangle-alert"] + " HTTP"
      : t.url && !t.error && !t.loading
        ? icons["lock-keyhole"]
        : icons.search);
  for (let [a, disabled] of Object.entries({
    back: !s.back,
    forward: !s.forward,
    reload: !t.url,
    bookmark: !t.url || t.private,
  }))
    document
      .querySelectorAll('[data-act="' + a + '"]')
      .forEach((b) => (b.disabled = disabled));
  n.querySelector("[data-act=bookmark]")?.classList.toggle(
    "on",
    s.bookmarks.some((x) => x.url === t.url),
  );
  let key = [
    s.panel === "media" ? JSON.stringify(s.media) : "",
    s.panel === "adblock" ? JSON.stringify(s.adblock) : "",
    s.adblock?.blockedTotal || 0,
    JSON.stringify(s.extensions),
    s.favorites.join(),
    s.panel === "tabs" ? JSON.stringify(s.tabs) : "",
    s.panel === "spaces" ? JSON.stringify(s.spaces) : "",
    s.panel === "privacy" ? s.blocked : "",
    !s.panel && !t.url ? s.downloads[0]?.id : "",
    s.panel,
    t.id,
    t.url,
    t.private,
    t.error,
    s.space,
    s.split,
    s.bookmarks.length,
    s.history.length,
    sp.wall,
    JSON.stringify(sp.gradient || null),
    sp.style,
    JSON.stringify(p),
    s.allowed.length,
  ].join("|");
  if (force || key !== $("surface").dataset.key || s.panel === "downloads") {
    let y = $("surface").scrollTop,
      old = $("surface").dataset.panel;
    const samePanel = old === s.panel;
    const controlScroll = samePanel ? $("surface").querySelector(".control")?.scrollTop : 0;
    const wrapScroll = samePanel ? $("surface").querySelector(".control .wrap")?.scrollTop : 0;
    const sectionScroll = samePanel ? $("surface").querySelector(".sections")?.scrollTop : 0;
    const settingsQuery = samePanel ? $("settingsSearch")?.value : "";
    const focusedPref = samePanel ? document.activeElement?.dataset?.pref : "";
    const focusedSearch = samePanel && document.activeElement?.id === "settingsSearch";
    $("surface").dataset.key = key;
    $("surface").dataset.panel = s.panel;
    $("surface").classList.toggle("landing", !s.panel && !t.url && !t.error);
    $("surface").innerHTML = s.panel
      ? panels()
      : t.error
        ? '<div class="wrap"><h2>Не удалось открыть страницу</h2><p>' +
          esc(
            t.error === "ERR_NAME_NOT_RESOLVED"
              ? "Не удалось найти адрес сайта. Проверьте написание адреса и доступность DNS."
              : t.error,
          ) +
          "</p>" +
          action("reload", "Повторить") +
          "</div>"
        : t.url
          ? ""
          : renderProfileStartPage(design, s, p, t, catalog) + (typeof tutorialUpdateNoticeHtml === "function" ? tutorialUpdateNoticeHtml(s) : "");
    if (s.panel === "qr") loadPageQr();
    filterTiles();
    if ($("wall") && wallBg.startsWith("wall-")) {
      wallpaperData(wallBg).then((u) => {
        const wEl = $("wall");
        if (wEl && u && s.spaces[s.space].wall === wallBg) {
          wEl.style.backgroundSize = p.fit || "cover";
          wEl.style.backgroundPosition = p.position || "center";
          wEl.style.backgroundImage = 'url("' + u + '")';
        }
      });
    }
    if ($("metrics")) updateMetrics();
    $("surface").scrollTop = samePanel ? y : 0;
    if (samePanel) {
      const control = $("surface").querySelector(".control");
      const wrap = $("surface").querySelector(".control .wrap");
      const sections = $("surface").querySelector(".sections");
      if (control) control.scrollTop = controlScroll || 0;
      if (wrap) wrap.scrollTop = wrapScroll || 0;
      if (sections) sections.scrollTop = sectionScroll || 0;
      if ($("settingsSearch") && settingsQuery) {
        $("settingsSearch").value = settingsQuery;
        for (const item of document.querySelectorAll("[data-keywords]"))
          item.hidden = !item.dataset.keywords.includes(settingsQuery.toLowerCase());
      }
      const focusTarget = focusedPref
        ? $("surface").querySelector('[data-pref="' + CSS.escape(focusedPref) + '"]')
        : focusedSearch ? $("settingsSearch") : null;
      focusTarget?.focus({preventScroll:true});
    }
    if ($("siteInfo")) {
      const el = $("siteInfo");
      cmd("siteInfo").then((site) => {
        if (site)
          el.innerHTML =
            '<h3 class="cut">' +
            esc(site.origin) +
            "</h3><p>Доступных для адреса cookies — " +
            site.count +
            "</p>" +
            action("clearSite", "Очистить данные сайта");
      });
    }
    if ($("weather")) weatherNow();
    if ($("gradCanvas") && typeof initGradientEditor === "function") initGradientEditor();
    if ($("settingsImportList")) loadBrowserImporter($("settingsImportList"));
    if ($("importPanelList")) loadBrowserImporter($("importPanelList"));
    if (s.panel === "ai" && !window._aiLoadedOnce && typeof refreshAiStatus === "function") {
      window._aiLoadedOnce = true;
      refreshAiStatus().then(() => { if (s.panel === "ai") render(s, true); });
    } else if (s.panel !== "ai") {
      window._aiLoadedOnce = false;
    }
    if ($("filter") || $("find")) ($("filter") || $("find")).focus();
    if ($("reader"))
      $("reader").textContent = article?.text || "Текст статьи не найден";
    tick();
  }
  VoidWidgets.mount();
  tick();
  if (previous !== t.id && !t.url && !s.panel) $("address").focus();
  previous = t.id;
  void signalStartupPaint();
}
function tick() {
  if ($("time"))
    $("time").textContent = new Date().toLocaleTimeString(p.clock24 ? "ru" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: !p.clock24,
    });
  if ($("date")) $("date").textContent = new Date().toLocaleDateString("ru", {weekday:"long", day:"numeric", month:"long"});
}
async function weatherNow() {
  const el = $("weather");
  if (!el) return;
  if (!p.weatherCity) { el.textContent = "Укажите город в P · A · E · S Studio"; return; }
  el.textContent = "Проверяем погоду…";
  const result = await cmd("weather");
  if (!el.isConnected) return;
  if (!result || result.error) {
    el.textContent = result?.error || "Погода недоступна. Проверьте соединение.";
    const retry = document.createElement("button");
    retry.type = "button"; retry.textContent = "Повторить";
    retry.onclick = () => { void weatherNow(); };
    el.append(retry); return;
  }
  const unit = p.weatherUnit === "F" ? "°F" : "°C";
  const icon = result.code === 0 ? "sun" : result.code <= 3 ? "cloud-sun" : result.code <= 48 ? "cloud-fog" : result.code <= 82 ? "cloud-rain" : result.code <= 86 ? "cloud-snow" : "cloud-lightning";
  if (p.designProfile === "void") {
    el.innerHTML = '<div class="voidWeatherMain"><strong>' + esc(result.temperature) + unit + '</strong>' + (icons[icon] || icons["cloud-sun"] || "") + '</div><span>' + esc(result.description) + '</span><small>Ощущается ' + esc(result.feels) + unit + (result.stale ? ' · сохранённые данные' : '') + '</small><button type="button" class="voidCity" data-act="weatherSetup">' + esc(result.city) + ' · Изменить</button>' +
      (result.forecast?.length ? '<div class="voidForecast" aria-label="Ближайшие часы">' + result.forecast.map(n => '<span>' + (icons["cloud"] || "") + esc(n) + unit + '</span>').join("") + '</div>' : "");
    return;
  }
  el.innerHTML = '<strong>' + icons[icon] + esc(result.city) + ' · ' + esc(result.temperature) + unit + '</strong><span>' + esc(result.description) + (result.stale ? ' · сохранённые данные' : '') + '</span><small>Ощущается ' + esc(result.feels) + unit + ' · Влажность ' + esc(result.humidity) + '% · Ветер ' + esc(result.wind) + ' км/ч</small>' + (p.widgetSize === "expanded" ? '<small>Ближайшие часы: ' + result.forecast.map(x => esc(x) + unit).join(' · ') + '</small>' : '');
}
setInterval(() => {
  if (!document.hidden && $("time")) tick();
}, 30000);
let lastImportMsg = null;
const importCats = { bookmarks: true, history: true, settings: false };
async function loadBrowserImporter(box) {
  if (!box) return;
  box.innerHTML = '<p class="muted" style="font-size:12px">Поиск установленных браузеров…</p>';
  const list = await cmd("detectBrowsers");
  if (!box.isConnected) return;
  box.innerHTML =
    '<div class="importCard">' +
    '<strong>Импорт данных из другого браузера</strong>' +
    '<div class="importCats">' +
    '<label><input type="checkbox" data-imp-cat="bookmarks"' + (importCats.bookmarks ? ' checked' : '') + '><span>Закладки</span></label>' +
    '<label><input type="checkbox" data-imp-cat="history"' + (importCats.history ? ' checked' : '') + '><span>История</span></label>' +
    '<label><input type="checkbox" data-imp-cat="settings"' + (importCats.settings ? ' checked' : '') + '><span>Поисковик и старт</span></label>' +
    '</div>' +
    '<small style="color:var(--muted);display:block;margin:6px 0 8px">Данные добавляются без перезаписи. Для паролей используйте экспорт CSV из исходного браузера.</small>' +
    '<div class="importGrid">' +
    (list || []).map((b) =>
      '<button type="button" class="importBrowserBtn" data-act="doBrowserImport" data-val="' + esc(b.id) + '"' + (b.available ? '' : ' disabled') + ' title="' + esc(b.note || '') + '">' +
      (b.logo ? '<img src="' + esc(b.logo) + '" alt="">' : icons.globe) +
      '<span class="impMeta"><strong>' + esc(b.name) + '</strong><small>' + esc(b.note || (b.available ? 'Готов к импорту' : 'Не найден')) + '</small></span>' +
      '</button>'
    ).join("") +
    '</div>' +
    '<div class="importProg" id="importProg" hidden><i style="width:0%"></i></div>' +
    '<div class="importStatus" style="margin-top:8px;font-size:12px;display:flex;flex-wrap:wrap;align-items:center;gap:8px">' +
    (lastImportMsg
      ? '<span style="color:' + (lastImportMsg.ok ? 'var(--accent)' : '#ff6b6b') + '">' + esc(lastImportMsg.text) + '</span>' +
        (lastImportMsg.ok
          ? '<button type="button" class="btn" style="min-height:26px;padding:0 10px;font-size:11.5px" data-act="panel" data-val="history">Открыть историю</button>' +
            '<button type="button" class="btn" style="min-height:26px;padding:0 10px;font-size:11.5px" data-act="panel" data-val="bookmarks">Открыть закладки</button>'
          : '')
      : '') +
    '</div>' +
    '</div>';
}
function openPasswordVault() {
  document.querySelector("dialog.passwordVaultDlg")?.remove();
  const dlg=document.createElement("dialog");dlg.className="aiDlg narrow passwordVaultDlg";
  dlg.innerHTML='<div class="aiDlgBody"><h3>Пароли P · A · E · S</h3><input type="search" placeholder="Поиск сайта или имени"><div class="vaultRows" style="max-height:45vh;overflow:auto"></div><p role="status"></p><button type="button" class="btn">Закрыть</button></div>';
  const search=dlg.querySelector("input"),rows=dlg.querySelector(".vaultRows"),status=dlg.querySelector("[role=status]");
  let generation=0,timer;
  async function refresh(){
    const n=++generation,res=await cmd("vaultList",search.value);
    if(n!==generation)return;
    rows.replaceChildren();
    if(!res.ok){status.textContent=res.error;return;}
    status.textContent=res.items.length ? "Показано: "+res.items.length : "Записей нет";
    for(const item of res.items){
      const row=document.createElement("div");row.className="row";
      const label=document.createElement("span");label.className="grow";label.textContent=item.url+" · "+item.username;
      const copy=document.createElement("button");copy.type="button";copy.className="btn sm";copy.textContent="Копировать";
      copy.onclick=async()=>{const r=await cmd("vaultCopy",item.id);status.textContent=r.ok?"Пароль скопирован на 30 секунд.":"Не удалось скопировать.";};
      row.append(label,copy);rows.append(row);
    }
  }
  search.oninput=()=>{clearTimeout(timer);timer=setTimeout(refresh,200);};
  dlg.querySelector("button").onclick=()=>dlg.close();
  dlg.onclose=()=>{clearTimeout(timer);dlg.remove();};
  document.body.append(dlg);dlg.showModal();refresh();
}
function rows(a, del = false, searchable = false) {
  return (
    a
      .map(
        (x) =>
          '<div class="row"' + (searchable ? ' data-history-row data-history-text="' + esc((x.title || "") + " " + (x.url || "")) + '"' : '') + '>' +
          '<button type="button" class="grow rowSiteBtn" data-act="go" data-val="' + esc(x.url) + '" title="' + esc(x.url) + '">' +
          (typeof renderSiteLogo === "function" ? renderSiteLogo(x, "rowSiteLogo") : icons.globe) +
          '<span class="cut">' + esc(x.title || x.url) + '</span></button>' +
          (del ? btn("remove", "trash-2", "Удалить", "", x.url) : "") +
          "</div>",
      )
      .join("") || '<p class="muted">Список пуст</p>'
  );
}

function panels() {
  let title = {
    media: tr("media"),
    mediaPrefs: tr("media"),
    tabPrefs: tr("tabs"),
    startup: tr("startup"),
    adblock: tr("adblock"),
    security: tr("security"),
    language: tr("language"),
    accessibility: tr("accessibility"),
    menu: "P · A · E · S",
    studio: tr("appearance"),
    tabs: tr("tabs"),
    spaces: "Пространства",
    privacy: tr("privacy"),
    downloads: tr("downloads"),
    bookmarks: tr("bookmarks"),
    import: "Импорт из браузера",
    history: tr("history"),
    group: "Группа",
    find: "Поиск на странице",
    reader: article?.title || "Чтение",
    qr: "QR-код",
    settings: tr("settings"),
    search: tr("search"),
    perf: tr("perf"),
    advanced: tr("advanced"),
    store: tr("extensions"),
    amo: "Каталог Mozilla AMO",
    walls: tr("wallpapers"),
    profile: "Профиль",
    keys: tr("keys"),
    commands: "Команды",
    ai: "AI HUB",
    webtools: "Веб-инструменты и Super Drag",
    sync: "Синхронизация и резервные копии",
  }[s.panel] || "P · A · E · S";
  let body = "";
  switch (s.panel) {
    case "ai":
      body = typeof renderAiSettingsPanel === "function" ? renderAiSettingsPanel() : "<p>P · A · E · S AI недоступен</p>";
      break;
    case "webtools":
      body =
        '<h3>Удобство веб-страниц</h3>' +
        field("autoCopySelection", "Автокопирование выделенного текста (кроме паролей)") +
        field("middleClickPaste", "Вставка текста средней кнопкой мыши") +
        field("altClickSaveImage", "Сохранение изображения по Alt + клик") +
        field("videoToolbar", "Плавающая панель HTML5-видео (PiP, скорость, полный экран, сохранение прямых видео)") +
        '<h3>Тёмная тема сайтов и защита зрения</h3>' +
        field("siteDarkMode", "Встроенная тёмная тема сайтов") +
        field("siteDarkIntensity", "Интенсивность затемнения, %", [20, 100]) +
        field("siteDarkExclude", "Исключения (домены через запятую)") +
        field("eyeCareMode", "Режим защиты зрения (тёплый фильтр)") +
        field("eyeCareStrength", "Сила тёплого фильтра, %", [5, 70]) +
        '<h3>Суперперетаскивание (Super Drag & Drop)</h3>' +
        '<p class="muted">Не жесты мышью: срабатывает при перетаскивании ссылки, выделенного текста или изображения внутри страницы.</p>' +
        field("superDrag", "Включить Super Drag & Drop") +
        field("superDragLinkDir", "Направление для ссылки → фоновая вкладка", ["right", "left", "up", "down"]) +
        field("superDragTextDir", "Направление для текста → поиск", ["left", "right", "up", "down"]) +
        field("superDragImgAction", "Действие для изображения", ["open", "save", "copy"]) +
        '<h3>Пользовательские CSS-стили</h3>' +
        '<div class="flex"><input id="usHost" placeholder="example.com или *"><input id="usCss" placeholder="body { font-size: 16px; }"><button type="button" class="btn" data-act="addUserStyle">Добавить CSS</button></div>' +
        ((s.userStyles || []).map((st) => '<div class="row"><code class="grow cut">' + esc(st.host) + ' · ' + esc(st.css.slice(0, 60)) + '</code>' + action("toggleUserStyle", st.enabled !== false ? "Вкл" : "Выкл", "", st.host) + btn("removeUserStyle", "trash-2", "Удалить", "", st.host) + '</div>').join("") || '<p class="muted">Пользовательских стилей нет.</p>') +
        '<h3>Пользовательские JS-скрипты (opt-in)</h3>' +
        field("userScriptsEnabled", "Разрешить выполнение User Scripts в изолированном мире") +
        '<div class="flex"><input id="ujsHost" placeholder="example.com"><input id="ujsCode" placeholder="console.log(location.hostname)"><button type="button" class="btn" data-act="addUserScript">Добавить JS</button></div>' +
        ((s.userScripts || []).map((sc) => '<div class="row"><code class="grow cut">' + esc(sc.host) + ' · ' + esc(sc.js.slice(0, 60)) + '</code>' + action("toggleUserScript", sc.enabled ? "Вкл" : "Выкл", "", sc.host) + btn("removeUserScript", "trash-2", "Удалить", "", sc.host) + '</div>').join("") || '<p class="muted">Пользовательских скриптов нет.</p>') +
        '<div class="actionRow" style="margin-top:10px">' + action("resetCat", "Сбросить раздел Web Tools", "rotate-cw", "webtools") + '</div>';
      break;
    case "sync":
      body =
        '<div class="adblockHero"><div><strong>Синхронизация профиля (локальные копии)</strong><br><small style="color:var(--muted)">Облачной учётной записи P · A · E · S пока нет — ваши данные никуда не отправляются. Используйте JSON-резервные копии, автокопии или импорт из других браузеров.</small></div></div>' +
        '<div class="actionRow">' +
        action("backup", "Сохранить настройки без вкладок", "download") +
        action("backupTabs", "Сохранить полную копию с вкладками", "download", "", "primary") +
        action("createRollingBackup", "Создать быструю автокопию", "rotate-cw") +
        action("restore", "Восстановить из JSON", "folder-open") +
        '</div>' +
        '<h3>Импорт закладок и истории из браузеров</h3>' +
        '<div id="importPanelList"></div>' +
        '<div class="actionRow" style="margin-top:10px">' +
        action("import", tr("importHtml"), "folder-open") +
        action("export", tr("exportHtml"), "share") +
        action("vaultImport", "Импорт паролей CSV", "lock-keyhole") +
        action("vaultView", "Пароли P · A · E · S", "lock-keyhole") +
        panel("bookmarks", "Открыть закладки", "bookmark") +
        '</div>';
      break;
    case "media":
      body = players();
      break;
    case "commands":
      body =
        '<input id="filter" placeholder="Команда" aria-label="Команда">' +
        [
          ...sections,
          ["media", "Media Center", "audio-lines"],
          ["tabs", "Вкладки", "globe"],
          ["walls", "Обои", "image"],
        ]
          .map(
            ([k, l, i]) =>
              '<div class="row" data-text="' +
              l +
              '">' +
              panel(k, l, i) +
              "</div>",
          )
          .join("");
      break;
    case "tabPrefs":
      body =
        field("tabStyle", "Форма вкладок", p.designProfile === "void" ? ["standard", "floating", "square"] : ["standard", "floating"]) +
        field("tabRadius", "Скругление вкладок, px", [0, 18]) +
        field("tabCompact", "Компактный режим вкладок") +
        field("tabPosition", "Положение полосы вкладок (P · A · E · S Classic)", ["top", "bottom"]) +
        field("hideTabSearch", "Скрыть кнопку поиска вкладок") +
        field("hideTabSeparators", "Скрыть разделители вкладок") +
        field("verticalTabs", "Вертикальные вкладки (Edge)") +
        field("tabPreview", "Предпросмотр вкладок при наведении") +
        '<h3>Управление мышью и памятью</h3>' +
        field("tabWheelScroll", "Прокрутка вкладок колёсиком мыши") +
        field("tabRmbWheelScroll", "Прокрутка/переключение при удержании ПКМ + колесо") +
        field("tabDoubleClickClose", "Закрывать вкладку двойным кликом") +
        field("tabRightClickClose", "Закрывать вкладку кликом ПКМ") +
        field("tabHoverSwitch", "Переключать вкладку при наведении курсора") +
        field("tabAutoSleepMin", "Автовыгрузка неактивных вкладок, мин (0 — выкл)", [0, 120]) +
        field("density", "Высота вкладок", [32, 50]) +
        field("width", "Ширина боковой панели", [170, 340]) +
        field("sidebarSide", "Сторона панели", ["left", "right"]) +
        '<div class="actionRow">' +
        panel("tabs", "Управление открытыми вкладками", "layers") +
        action("autoSleepNow", "Выгрузить фоновые вкладки", "clock-3") +
        action("resetCat", "Сбросить раздел", "rotate-cw", "tabs") +
        '</div>';
      break;
    case "startup":
      body =
        field("startupMode", "При запуске", ["restore", "home", "blank"]) +
        field("restore", "Восстанавливать вкладки предыдущей сессии") +
        field("start", "Домашняя страница (HTTPS)");
      break;
    case "adblock": {
      const ab = s.adblock || {};
      body =
        '<div class="adblockHero">' +
        '<div><strong>Встроенный AdBlock (Ghostery / EasyList)</strong><br><small style="color:var(--muted)">База: ' + esc(ab.source || "builtin") + ' · Правил: ' + (ab.rulesCount || 0) + ' · Обновлено: ' + esc(ab.lastUpdated || "встроенная") + '</small></div>' +
        action("adblockUpdate", "Обновить фильтры", "rotate-cw", "", "primary") +
        '</div>' +
        '<div class="adblockStatsGrid">' +
        '<div class="adblockStatCard"><b>' + (ab.blockedSession || 0) + '</b><span>За сессию</span></div>' +
        '<div class="adblockStatCard"><b>' + (ab.blockedTotal || 0) + '</b><span>Всего заблокировано</span></div>' +
        '</div>' +
        field("adblockEnabled", "Включить блокировку рекламы и трекеров") +
        field("adblockLevel", "Уровень фильтрации", ["standard", "aggressive", "maximum"]) +
        '<h3>Белый список сайтов</h3>' +
        ((ab.whitelist || []).length
          ? (ab.whitelist || []).map((h) => '<span class="ruleTag">' + esc(h) + ' <button type="button" data-act="adblockToggleSite" data-val="' + esc(h) + '" aria-label="Убрать">' + icons.x + '</button></span>').join("")
          : '<p class="muted">Белый список пуст — защита активна на всех сайтах.</p>') +
        '<h3>Пользовательские правила</h3>' +
        '<div class="flex"><input id="adRuleInput" placeholder="||example-ads.com^"><button type="button" class="btn" data-act="adblockAddRule">Добавить</button></div>' +
        '<div style="margin-top:8px">' + ((ab.customRules || []).map((r) => '<span class="ruleTag">' + esc(r) + ' <button type="button" data-act="adblockRemoveRule" data-val="' + esc(r) + '" aria-label="Удалить">' + icons.x + '</button></span>').join("") || '') + '</div>';
      break;
    }
    case "security":
      body =
        '<p class="securityIntro">Управляйте защитой запросов, данными сайтов и разрешениями. Изменения действуют в обычных и приватных вкладках. Настройки движка Gecko появятся после его подключения; сейчас работает Electron.</p>' +
        field("protectionProfile", "Профиль защиты", ["standard", "strict", "custom"]) +
        '<p class="securityStatus">Standard: совместимость сайтов. Strict: усиленная блокировка, меньше данных Referrer и очистка tracking-параметров; отдельные сайты могут работать некорректно. Ручное изменение защиты включает Custom.</p>' +
        '<details class="securityGroup" open><summary>Общая защита и HTTPS</summary>' +
        field("httpsOnly", "Переходить на HTTPS вместо HTTP") +
        field("blockPopups", "Блокировать всплывающие окна") +
        '<p>Проверка TLS-сертификатов обязательна. Обход ошибок сертификатов не предусмотрен. Полный HTTPS-Only interstitial и предупреждение о mixed content в собственном UI ещё не реализованы.</p></details>' +
        '<details class="securityGroup" open><summary>Реклама, трекеры и сигналы приватности</summary>' +
        field("globalPrivacyControl", "Отправлять Global Privacy Control (Sec-GPC)") +
        field("cleanTrackingParams", "Удалять известные tracking-параметры из адреса") +
        field("referrerPolicy", "Данные об исходной странице (Referrer)", ["default", "strict-origin", "no-referrer"]) +
        field("doNotTrack", "Отправлять заголовок Do Not Track") +
        panel("adblock", "Фильтры, исключения и статистика", "shield") +
        '<p>GPC — сигнал серверу, а не гарантия его соблюдения. Очистка адреса действует только на GET-навигацию; ссылки с авторизационными параметрами и подписями сохраняются.</p></details>' +
        '<details class="securityGroup"><summary>Cookies и хранилища</summary>' +
        field("cookies", "Разрешать cookies сайтов") +
        field("thirdPartyCookies", "Разрешать сторонние cookies") +
        '<p>Блокировка сторонних cookies основана на контексте верхней страницы. Контейнеры Gecko пока работают отдельным компонентом и не подменяются этими переключателями.</p>' +
        panel("privacy", "Разрешения и данные сайтов", "shield-check") + '</details>' +
        '<details class="securityGroup"><summary>WebRTC, DNS и прокси</summary>' +
        field("webRtcPolicy", "WebRTC: доступ к сетевым интерфейсам", ["default", "default_public_interface_only", "disable_non_proxied_udp"]) +
        field("secureDns", "DNS over HTTPS (после перезапуска)", ["system", "automatic", "secure"]) +
        field("proxyMode", "Прокси (system учитывает VPN)", ["system", "direct", "custom"]) +
        field("proxyAddress", "Прокси URL без пароля, например socks5://host:1080") + '</details>' +
        '<details class="securityGroup"><summary>Подозрительные адреса и загрузки</summary>' +
        field("safeBrowsing", "Предупреждать о подозрительных адресах и учитывать локальный список") +
        field("blockedHosts", "Локальный список опасных доменов через запятую") +
        '<p>Проверяются учётные данные в URL, IDN и локальный список доменов. Это не подключённая база Google Safe Browsing, не антивирус и не полная защита загрузок.</p></details>' +
        '<details class="securityGroup"><summary>Очистка данных</summary>' +
        field("clearOnExit", "Очищать кэш при выходе") +
        panel("privacy", "Очистить выбранные данные", "trash-2") +
        '<p>Очистка при закрытии отдельной вкладки и расписание в основном приложении ещё не поддерживаются.</p></details>' +
        '<details class="securityGroup"><summary>Fingerprinting и cross-site tracking</summary><p>Изоляция сайтов обеспечивается движком. Отдельная защита Canvas, WebGL, AudioContext и bounce tracking в этом приложении не реализована. Случайная подмена параметров устройства не применяется.</p></details>' +
        '<details class="securityGroup"><summary>Расширения и обновления</summary><p>Для расширений магазина проверяются подпись CRX и целостность установленной версии; доступны разрешения и отключение. Обновления браузера проверяются по подписи манифеста и SHA-256. Ключи подписи сохранены. Отзыв каждого permission и база уязвимых расширений ещё не подключены.</p>' +
        panel("store", "Управление расширениями", "puzzle") + '</details>';
      break;
    case "language":
      body =
        field("language", "Язык интерфейса", ["ru", "en"]) +
        field("spellcheck", "Проверка орфографии в полях ввода");
      break;
    case "accessibility":
      body =
        field("font", "Размер шрифта интерфейса", [12, 18]) +
        field("defaultZoom", "Масштаб страниц по умолчанию, %", [50, 200]) +
        field("highContrast", "Повышенный контраст") +
        field("reducedMotion", "Уменьшить анимации") +
        field("readSize", "Шрифт режима чтения", [14, 36]) +
        field("readWidth", "Ширина режима чтения", [450, 1100]);
      break;
    case "mediaPrefs":
      body =
        field("mediaPipButton", "Кнопка Picture-in-Picture в плеере") +
        field("mediaCompact", "Компактный вид медиаплеера") +
        panel("media", "Открыть Media Center", "audio-lines");
      break;
    case "perf":
      body =
        '<div id="metrics"></div>' +
        field("ecoMode", "Eco Mode — полностью отключить движение интерфейса") +
        field("gameMode", "Игровой режим: меньше анимаций, сон фоновых вкладок через 5 минут") +
        field("gxRamLimit", "Лимит RAM (Opera GX Control), ГБ (0 — выкл)", [0, 16]) +
        field("gxCpuLimit", "Лимит CPU (Opera GX Control), % (0 — выкл)", [0, 100]) +
        field("gxNetLimit", "Лимит сети (Opera GX Control), Мб/с (0 — выкл)", [0, 100]) +
        '<div class="actionRow">' + action("metrics", "Обновить") +
        panel("tabs", "Выгрузка вкладок", "clock-3") + '</div>';
      break;
    case "amo":
      body = exploreAmo();
      break;
    case "store":
      body = extras("store");
      break;
    case "walls":
    case "profile":
      body = extras(s.panel);
      break;
    case "menu":
      body =
        '<div class="links">' +
        action("normal", "Обычная вкладка", "plus") +
        [
          ["commands", "Команды · Ctrl+Shift+P", "keyboard"],
          ["tabs", "Вкладки", "panels-top-left"],
          ["spaces", "Пространства", "folder"],
          ["history", "История", "history"],
          ["bookmarks", "Закладки", "bookmark"],
          ["downloads", "Загрузки", "download"],
          ["studio", "P · A · E · S Studio", "palette"],
          ["walls", "Обои", "image"],
          ["store", "P · A · E · S Store", "puzzle"],
          ["privacy", "Privacy Center", "shield-check"],
          ["settings", "Настройки", "settings"],
          ["keys", "Сочетания клавиш", "list-filter"],
        ]
          .map((x) => panel(...x))
          .join("") +
        action("undo", "Вернуть вкладку", "rotate-cw") +
        (t.url
          ? panel("find", "Найти", "search") +
            action("read", "Чтение", "book-open") +
            action("pip", "Видео поверх окон", "picture-in-picture-2") +
            action("qr", "QR-код", "qr-code") +
            (s.split
              ? action("split", "Отключить разделение")
              : panel("tabs", "Разделить экран", "columns-2"))
          : "") +
        "</div>";
      break;
    case "keys": {
      const keyGroups = [
        ["Вкладки", [
          ["new", "Новая вкладка"],
          ["close", "Закрыть вкладку"],
          ["undo", "Восстановить закрытую вкладку"],
          ["next", "Следующая вкладка"],
          ["prev", "Предыдущая вкладка"],
          ["pin", "Закрепить / открепить вкладку"],
          ["duplicate", "Дублировать вкладку"],
          ["tabs", "Поиск по вкладкам"],
          ["tab1", "Вкладка 1"],
          ["tab2", "Вкладка 2"],
          ["tab3", "Вкладка 3"],
          ["tab4", "Вкладка 4"],
          ["tab5", "Вкладка 5"],
          ["tab6", "Вкладка 6"],
          ["tab7", "Вкладка 7"],
          ["tab8", "Вкладка 8"],
          ["tab9", "Вкладка 9"],
        ]],
        ["Окна", [
          ["newWindow", "Новое окно"],
          ["fullscreen", "Полноэкранный режим"],
          ["bossKey", "Boss Key (скрыть окна и звук)"],
        ]],
        ["Навигация", [
          ["address", "Адресная строка"],
          ["reload", "Обновить страницу"],
          ["hardReload", "Обновить без кэша"],
          ["back", "Назад"],
          ["forward", "Вперёд"],
          ["home", "Стартовая страница"],
          ["find", "Поиск на странице"],
        ]],
        ["Загрузки и изображения", [
          ["downloads", "Менеджер загрузок"],
          ["openDownloadsFolder", "Открыть папку загрузок"],
          ["cancelActiveDownload", "Отменить активную загрузку"],
          ["saveActiveImage", "Сохранить изображение под курсором…"],
        ]],
        ["Закладки", [
          ["bookmark", "Добавить / убрать закладку"],
          ["bookmarks", "Менеджер закладок"],
        ]],
        ["История", [
          ["history", "Открыть историю"],
        ]],
        ["Скриншоты", [
          ["screenshot", "Скриншот страницы"],
        ]],
        ["P · A · E · S AI", [
          ["ai", "Открыть P · A · E · S AI"],
          ["aiVoice", "Голосовой ввод P · A · E · S AI"],
        ]],
        ["Режимы Classic и Zen", [
          ["toggleMode", "Переключить Classic ↔ Zen"],
          ["modeClassic", "Включить режим Classic"],
          ["modeZen", "Включить режим Zen"],
          ["spacePrev", "Предыдущее пространство"],
          ["spaceNext", "Следующее пространство"],
          ["studio", "P · A · E · S Studio (темы и логотип)"],
        ]],
        ["Приватность", [
          ["private", "Новое приватное окно"],
          ["clearData", "Очистка данных и приватность"],
        ]],
        ["Дополнительные инструменты", [
          ["commands", "Командная палитра"],
          ["settings", "Настройки браузера"],
          ["devtools", "Инструменты разработчика"],
        ]],
      ];
      const flatLabels = Object.fromEntries(keyGroups.flatMap(([, rows]) => rows));
      const customList = Array.isArray(p.customHotkeys) ? p.customHotkeys : [];
      const customLabelMap = Object.fromEntries(customList.map((c) => ["custom:" + c.id, c.label]));
      const ownerLabel = (tag) => {
        const base = tag.replace(/:alt$/, "");
        const suffix = tag.endsWith(":alt") ? " (альт.)" : "";
        return (flatLabels[base] || customLabelMap[base] || base) + suffix;
      };
      const owners = buildHotkeyOwners(p);
      const conflictTotal = Object.values(owners).filter((a) => a.length > 1).length;
      const hkQ = String(window._hkQuery || "").trim().toLowerCase();
      const cmdTypeLabel = (c) => {
        if (c.actionType === "openUrl") return "URL · " + c.target;
        if (c.actionType === "newTab") return "Новая вкладка";
        if (c.actionType === "switchTabIndex") return "Вкладка #" + c.target;
        const found = CUSTOM_VOID_CMDS.find(([id]) => id === c.target);
        return "P · A · E · S · " + (found ? found[1] : c.target);
      };
      const customVis = customList.filter((c) => !hkQ || `${c.label} ${c.target} ${fmtKeyLabel(c.shortcut)} ${fmtKeyLabel(c.altShortcut)}`.toLowerCase().includes(hkQ));
      body =
        field("smooth", "Плавное колесо") +
        field("scrollMs", "Длительность, мс", [50, 450]) +
        field("scrollPower", "Интенсивность, %", [40, 180]) +
        field("gestures", "ПКМ влево/вправо на панелях — назад/вперёд") +
        '<h3>Настраиваемые сочетания клавиш (11 категорий + альтернативы + свои действия)</h3>' +
        '<p class="muted">Для каждой команды можно задать основное и альтернативное сочетание (Ctrl, Alt, Shift, Win, стрелки, Home/End/Delete, Space, F1–F12). Системные комбинации Windows (<code>Win+L</code>, <code>Win+D</code>, <code>Alt+Tab</code>, <code>Alt+F4</code>, <code>Ctrl+Alt+Del</code>) перехватываются самой ОС.</p>' +
        '<div class="hkFilterBar"><input id="hkSearch" type="search" placeholder="Поиск команды или сочетания…" value="' + esc(window._hkQuery || "") + '">' +
        '<button type="button" class="primary sm" data-act="addCustomHotkey">+ Добавить собственное действие</button>' +
        '<button type="button" class="btn sm" data-act="resetKeys">По умолчанию</button>' +
        '<button type="button" class="btn sm" data-act="applyBossKey">Проверить Boss Key</button></div>' +
        (conflictTotal ? '<div class="conflictBanner" role="status">⚠ Обнаружены конфликты сочетаний (основные / альтернативные / свои): ' + conflictTotal + '. Измените или очистите дубликаты.</div>' : '') +
        '<div id="keyError" role="status" style="color:#fde68a;font-size:12px;margin-bottom:6px"></div>' +
        '<div class="hkCatTitle">Пользовательские действия (' + customList.length + ')</div>' +
        (customVis.length
          ? customVis.map((c) => {
              const dup1 = c.shortcut ? (owners[c.shortcut] || []).filter((x) => x !== "custom:" + c.id) : [];
              const dup2 = c.altShortcut ? (owners[c.altShortcut] || []).filter((x) => x !== "custom:" + c.id + ":alt") : [];
              const dup = [...dup1, ...dup2];
              const resv = [c.shortcut, c.altShortcut].filter((x) => x && WIN_RESERVED_KEYS[x]);
              return '<div class="hkRow hkCustomRow' + (dup.length ? " conflict" : "") + '">' +
                '<div class="hkMeta"><strong>' + esc(c.label) + '</strong>' +
                '<span class="muted" style="font-size:11px">' + esc(cmdTypeLabel(c)) + '</span>' +
                (dup.length ? '<small>Конфликт с: ' + esc(dup.map(ownerLabel).join(", ")) + '</small>' : '') +
                (resv.length ? '<small class="hkWarnInline">Windows: ' + esc(resv.map((x) => `${fmtKeyLabel(x)} — ${WIN_RESERVED_KEYS[x]}`).join("; ")) + '</small>' : '') +
                '</div>' +
                '<div class="hkCtrl">' +
                '<span class="hkChip">' + esc(fmtKeyLabel(c.shortcut) || "—") + '</span>' +
                (c.altShortcut ? '<span class="hkChip alt">' + esc(fmtKeyLabel(c.altShortcut)) + '</span>' : '') +
                '<button type="button" class="btn sm" data-act="editCustomHotkey" data-val="' + esc(c.id) + '" title="Изменить">✎</button>' +
                '<button type="button" class="btn sm" data-act="delCustomHotkey" data-val="' + esc(c.id) + '" title="Удалить">×</button>' +
                '</div></div>';
            }).join("")
          : '<p class="muted" style="font-size:12px;margin:0 0 8px">Пока нет собственных действий. Нажмите «+ Добавить собственное действие», чтобы привязать сайт, вкладку или команду P · A · E · S.</p>') +
        keyGroups.map(([cat, rows]) => {
          const vis = rows.filter(([id, lbl]) => !hkQ || `${cat} ${lbl} ${id} ${fmtKeyLabel(p.keys[id])} ${fmtKeyLabel(p.altKeys?.[id])}`.toLowerCase().includes(hkQ));
          if (!vis.length) return "";
          return '<div class="hkCatTitle">' + esc(cat) + '</div>' + vis.map(([id, label]) => {
            const curVal = p.keys[id] || "";
            const altVal = p.altKeys?.[id] || "";
            const dup1 = curVal ? (owners[curVal] || []).filter((x) => x !== id) : [];
            const dup2 = altVal ? (owners[altVal] || []).filter((x) => x !== id + ":alt") : [];
            const dup = [...dup1, ...dup2];
            const resv = [curVal, altVal].filter((x) => x && WIN_RESERVED_KEYS[x]);
            const conflictNote = dup.length
              ? '<small>Конфликт с: ' + esc(dup.map(ownerLabel).join(", ")) + '</small>'
              : "";
            const resvNote = resv.length
              ? '<small class="hkWarnInline">Windows: ' + esc(resv.map((x) => `${fmtKeyLabel(x)} — ${WIN_RESERVED_KEYS[x]}`).join("; ")) + '</small>'
              : "";
            return '<div class="hkRow' + (dup.length ? " conflict" : "") + '">' +
              '<div class="hkMeta"><strong>' + esc(label) + '</strong>' + conflictNote + resvNote + '</div>' +
              '<div class="hkCtrl hkDual">' +
              '<input readonly data-bind="' + esc(id) + '" placeholder="Основное" value="' + esc(fmtKeyLabel(curVal)) + '">' +
              '<button type="button" class="btn sm hkMini" data-act="hkClear" data-val="' + esc(id) + '" title="Очистить основное">×</button>' +
              '<input readonly data-bind-alt="' + esc(id) + '" placeholder="Альт." value="' + esc(fmtKeyLabel(altVal)) + '">' +
              '<button type="button" class="btn sm hkMini" data-act="hkAltClear" data-val="' + esc(id) + '" title="Очистить альтернативное">×</button>' +
              '<button type="button" class="btn sm hkMini" data-act="hkResetOne" data-val="' + esc(id) + '" title="Вернуть стандартное">↺</button>' +
              '</div></div>';
          }).join("");
        }).join("");
      break;
    }
    case "studio": {
      const schemes = [
        ["default", "По умолчанию", "#8aa4ff"],
        ["obsidian", "Обсидиан", "#a1a1aa"],
        ["ocean", "Океан", "#38bdf8"],
        ["amethyst", "Аметист", "#a78bfa"],
        ["emerald", "Изумруд", "#34d399"],
        ["amber", "Янтарь", "#fbbf24"],
        ["ruby", "Рубин", "#fb7185"],
        ["sunset", "Закат", "#fb923c"],
        ["nord", "Nord", "#88c0d0"],
        ["paper-light", "Светлая бумага", "#6366f1"],
      ];
      body = modeControl() +
        '<div class="brandSignature"><img src="branding/paes-mark.svg" alt=""><div><strong>P · A · E · S</strong><small>Ваш интернет. Ваше пространство.</small></div></div>' +
        '<p class="muted">Без заставки и ролика при запуске. Единый знак во всех элементах приложения.</p>' +
        '<button type="button" class="btn" data-act="updateShortcutIcon">Обновить значок ярлыка Windows</button><div id="shortcutIconStatus" role="status"></div>' +
        '<h3>Цветовая гамма</h3><div class="schemeGrid">' +
        schemes.map(([id, label, color]) =>
          '<button type="button" class="schemeChip' + ((p.colorScheme || "default") === id ? ' on' : '') + '" data-act="colorScheme" data-val="' + id + '">' +
          '<i style="background:' + color + '"></i><span>' + label + '</span></button>'
        ).join("") +
        '</div>' +
        field("theme", "Режим", ["system", "light", "dark"]) +
        field("style", "Тема", styles) +
        ((s.spaces[s.space].style === "Custom" || p.colorScheme === "custom") ? '<h3>Своя палитра</h3>' + field("customBg", "Фон") + field("customBar", "Панели") + field("customCard", "Контролы") + field("customInk", "Текст") + field("customLine", "Границы") + field("customAccent", "Акцент") : "") +
        field("glass", "Эффект стекла (Glass / Acrylic)") +
        field("alpha", "Непрозрачность Glass, % (0 — прозрачно)", [0, 100]) +
        field("grain", "Зернистость стекла, %", [0, 16]) +
        field("blur", "Размытие фона, px (0 — без блюра)", [0, 30]) +
        field("dim", "Затемнение обоев, %", [0, 95]) +
        field("tint", "Оттенок стекла") +
        field("position", "Положение", [
          "center",
          "top",
          "bottom",
          "left",
          "right",
        ]) +
        panel("walls", "Галерея обоев", "image") +
        field("radius", "Скругления", [0, 30]) +
        field("accent", "Акцент") +
        field("density", "Высота вкладок", [32, 50]) +
        field("font", "Шрифт", [12, 18]) +
        field("width", "Ширина панели", [170, 340]) +
        field("motion", "Анимации") +
        '<h3>Конструктор градиентных обоев</h3>' +
        (typeof renderGradientEditor === "function" ? renderGradientEditor() : "") +
        '<h3>Фон пространства</h3><div class="flex">' +
        action("wall", "Выбрать файл") +
        action("noWall", "Убрать") +
        "</div>" +
        field("fit", "Масштаб", ["cover", "contain", "auto"]) +
        "<h3>Стартовая страница</h3>" +
        '<button type="button" class="btn" data-w-action="settings">Настроить виджеты</button>' +
        field("voidHomeFont", "Шрифт P · A · E · S Original", ["system", "serif", "mono"]) +
        field("voidTabWidth", "Ширина вкладок P · A · E · S Original, px", [110, 320]) +
        field("voidTabHeight", "Высота вкладок P · A · E · S Original, px", [24, 36]) +
        field("voidHomeShape", "Форма поиска и быстрых кнопок P · A · E · S", ["round", "soft", "square"]) +
        field("voidHomeScale", "Размер элементов P · A · E · S, %", [70, 130]) +
        field("voidHomeDensity", "Плотность фона P · A · E · S, %", [50, 150]) +
        field("voidHomeLogo", "Название P · A · E · S на стартовой странице") +
        field("voidWeatherVisible", "Показывать погоду в P · A · E · S Original") +
        field("voidOutlineEnabled", "Контур поиска P · A · E · S") +
        field("voidOutlineWidth", "Толщина контура P · A · E · S, px", [0, 4]) +
        field("voidOutlineBright", "Яркость контура P · A · E · S, %", [0, 100]) +
        field("voidOutlineAngle", "Угол контура P · A · E · S", [0, 360]) +
        field("voidOutlineMotion", "Анимация контура P · A · E · S") +
        field("voidOutlineSpeed", "Период анимации P · A · E · S, с", [2, 20]) +
        field("voidOutlineDirection", "Направление анимации P · A · E · S", ["forward", "reverse"]) +
        field("clock", "Время и дата") +
        field("clock24", "24-часовой формат") +
        field("date", "Показывать дату") +
        field("weather", "Погода на новой вкладке") +
        field("weatherCity", "Город для погоды") +
        field("weatherUnit", "Единицы температуры", ["C", "F"]) +
        field("widgetSize", "Размер виджетов", ["compact", "expanded"]) +
        field("widgetOrder", "Порядок виджетов", ["clock-first", "weather-first"]) +
        field("links", "Быстрые ссылки") +
        field("recent", "Недавно открыты") +
        field("downloads", "Последняя загрузка");
      break;
    }
    case "settings":
      body =
        field("start", "Начальная страница") +
        field("restore", "Восстанавливать вкладки") +
        '<div class="actionRow">' + action("tutorial", p.language === "en" ? "Tutorial" : "Обучение") +
        panel("studio", "Внешний вид", "palette") +
        action("import", tr("importHtml"), "folder-open") + '</div>' +
        '<h3>Импорт из другого браузера</h3>' +
        '<div id="settingsImportList"></div>';
      break;
    case "import":
      body =
        '<p class="muted">Импортируйте закладки из установленных браузеров в один клик (включая дополнительные профили Chrome / Edge / Brave / Vivaldi).</p>' +
        '<div id="importPanelList"></div>' +
        '<div class="actionRow" style="margin-top:10px">' +
        action("import", tr("importHtml"), "folder-open") +
        action("export", tr("exportHtml"), "share") +
        panel("bookmarks", "Открыть закладки", "bookmark") +
        '</div>';
      break;
    case "search":
      body =
        field("network", "Сетевые подсказки Google · передавать ввод") +
        field("custom", "Свой поиск · HTTPS с %s") +
        field("engine", "Обычные вкладки", [...s.engines, "Custom"]) +
        field("secret", "Инкогнито", [...s.engines, "Custom"]) +
        field("suggest", "Локальные подсказки") +
        '<p>Сокращения поисковиков — !g, !d, !br, !bi, !y, !e, !s.</p><div class="flex">' +
        "</div>";
      break;
    case "advanced":
      body =
        '<div class="actionRow" style="margin-bottom:10px">' +
        panel("keys", "Горячие клавиши и Boss Key", "keyboard") +
        panel("search", "Поиск", "search") +
        panel("startup", "Запуск", "app-window") +
        panel("language", "Язык", "languages") +
        panel("accessibility", "Доступность", "accessibility") +
        panel("mediaPrefs", "Медиаплеер", "audio-lines") +
        '</div>' +
        '<h3>Шрифты и DirectWrite</h3>' +
        '<div class="adblockHero"><div><strong>DirectWrite (Chromium 156)</strong><br><small style="color:var(--muted)">В Chromium 156 отрисовка шрифтов DirectWrite жёстко встроена (GDI/<code>--disable-direct-write</code> удалены апстримом Chromium). Поэтому фиктивного переключателя здесь нет — используйте масштаб шрифта или реальные флаги ниже.</small></div></div>' +
        '<h3>Пользовательские Chromium Flags и параметры запуска</h3>' +
        '<small style="color:var(--muted);display:block;margin-bottom:6px">Применяются после перезапуска браузера. Опасные флаги (<code>--no-sandbox</code>, <code>--disable-web-security</code> и т. п.) автоматически игнорируются.</small>' +
        field("chromiumFlags", "Chromium Flags (например: --disable-lcd-text)") +
        field("launchArgs", "Доп. параметры запуска (например: --disable-gpu-vsync)") +
        '<h3>Сброс отдельных категорий</h3>' +
        '<div class="actionRow">' +
        action("resetCat", "Внешний вид", "rotate-cw", "appearance") +
        action("resetCat", "Вкладки", "rotate-cw", "tabs") +
        action("resetCat", "Закладки", "rotate-cw", "bookmarks") +
        action("resetCat", "Web Tools", "rotate-cw", "webtools") +
        action("resetCat", "Загрузки", "rotate-cw", "downloads") +
        action("resetCat", "Приватность", "rotate-cw", "privacy") +
        action("resetCat", "P · A · E · S AI", "rotate-cw", "ai") +
        '</div>' +
        '<h3>Резервные копии и полный сброс</h3>' +
        '<div class="actionRow">' +
        action("backup", "Сохранить без вкладок") +
        action("backupTabs", "Сохранить с вкладками") +
        action("createRollingBackup", "Автокопия (до 5)") +
        action("restore", "Восстановить") +
        action("reset", "Сбросить все параметры") +
        '</div>';
      break;
    case "privacy":
      body =
        '<div class="actionRow" style="margin-bottom:10px">' +
        panel("adblock", "Блокировка рекламы (253K+ правил)", "shield") +
        panel("security", "Безопасность и HTTPS", "lock-keyhole") +
        '</div>' +
        '<div id="siteInfo"></div>' +
        field("tracking", "Блокировать известные домены трекеров") +
        field("cookies", "Разрешить HTTP cookies") +
        field("thirdPartyCookies", "Разрешить сторонние cookies") +
        "<p>За этот запуск заблокировано запросов в обычных вкладках — " +
        s.blocked +
        "</p><h3>Разрешения до выхода (камера/микрофон раздельно)</h3>" +
        (s.allowed
          .map((x) => action("revoke", "Отозвать · " + x, "", x))
          .join("") || "Нет разрешений") +
        '<h3>Заблокированные уведомления</h3>' +
        ((s.blockedNotifications || []).map(x => action("unblockNotification", "Сбросить · " + x, "", x)).join("") || "Нет блокировок") +
        '<h3>Локальные данные</h3><div class="flex">' +
        action("clearHistory", "Удалить историю") +
        action("clear", "Очистить данные сайтов") +
        action("private", "Инкогнито", "glasses") +
        "</div>";
      break;
    case "spaces":
      body =
        (s.space
          ? btn("shiftSpace", "arrow-up", "Переместить выше", "", -1)
          : "") +
        (s.space < s.spaces.length - 1
          ? btn("shiftSpace", "arrow-down", "Переместить ниже", "", 1)
          : "") +
        s.spaces
          .map((x, i) =>
            action("space", x.name, "folder", i, i === s.space ? "on" : "btn"),
          )
          .join("") +
        '<p><input id="name" maxlength="48" placeholder="Название"></p><div class="flex">' +
        action("create", "Создать") +
        action("rename", "Переименовать") +
        (s.spaces.length > 1 ? action("deleteSpace", "Удалить текущее") : "") +
        "</div>";
      break;
    case "group":
      body =
        '<input id="name" placeholder="Название группы" value="' +
        esc(t.group) +
        '"><div class="groupPalette" role="radiogroup" aria-label="Цвет группы">' +
        ["#8ab4f8", "#e57373", "#ffb74d", "#81c784", "#ba91e8", "#80cbc4"].map((color, index) =>
          '<label title="Цвет ' + (index + 1) + '"><input type="radio" name="groupColor" value="' + color + '"' +
          (color === (t.groupColor || "#8ab4f8") ? ' checked' : '') +
          '><span style="background:' + color + '"></span></label>').join("") + '</div>' +
        action("group", "Применить");
      break;
    case "tabs":
      body =
        '<input id="filter" type="text" placeholder="Найти вкладку">' +
        s.tabs
          .map(
            (x) =>
              '<div class="row" data-text="' +
              esc(x.title + " " + x.url) +
              '">' +
              btn(
                "select",
                "globe",
                x.url,
                s.spaces[x.space].name +
                  " · " +
                  (x.title || x.url || "Новая вкладка"),
                x.id,
                "grow",
              ) +
              (x.space === s.space &&
              t.url &&
              x.url &&
              x !== t &&
              x.private === t.private
                ? btn("split", "columns-2", "Показать рядом", "", x.id)
                : "") +
              (x.url && x !== t && !x.pin && !x.sleeping && !x.loading
                ? btn("sleep", "clock-3", "Выгрузить из памяти", "", x.id)
                : "") +
              btn("pin", "pin", "Закрепить", "", x.id) +
              btn("close", "x", "Закрыть", "", x.id) +
              "</div>",
          )
          .join("");
      break;
    case "downloads": {
      const q = (dlSearchQuery || "").toLowerCase();
      const dlRows = (s.downloads || []).filter((d) => !q || (d.name + " " + (d.url || "")).toLowerCase().includes(q));
      body =
        '<div class="actionRow">' +
        action("folder", s.folder || "Папка загрузок", "folder") +
        action("pickExtDm", p.dlExternalPath ? "Внешний DM: выбран" : "Выбрать внешний DM", "external-link") +
        action("testDlSound", "Тест звука", "volume-2") +
        '</div>' +
        '<div class="flex" style="margin:8px 0"><input id="dlUrlInput" placeholder="Параллельное скачивание прямой HTTPS ссылки…"><button type="button" class="primary" data-act="dlParallelStart">Скачать (' + (p.dlParallel || 4) + ' пот.)</button>' +
        (p.dlExternalPath ? '<button type="button" class="btn" data-act="dlExternalStart">Во внешнем DM</button>' : '') + '</div>' +
        '<input type="search" id="dlSearchInput" placeholder="Поиск по загрузкам…" value="' + esc(dlSearchQuery || "") + '" style="margin-bottom:8px">' +
        '<div class="dlList">' +
        (dlRows.map((d) => {
          let a = (op, l) => action("dl", l, "", d.id + " " + op);
          const pct = d.total > 0 ? Math.min(100, Math.round((d.bytes / d.total) * 100)) : (d.status === "completed" ? 100 : 0);
          return (
            '<div class="dlRow"><div class="grow" style="min-width:0"><strong class="cut">' + esc(d.name) + '</strong>' +
            '<small>' + esc({ completed: "Завершено", cancelled: "Отменено", interrupted: "Прервано" }[d.status] || d.status) +
            ' · ' + d.bytes + ' / ' + (d.total > 0 ? d.total : '?') + ' Б ' +
            (d.speed && !d.path ? '· ' + Math.round(d.speed / 1024) + ' КБ/с' : '') + '</small>' +
            '<div class="dlBar"><i style="width:' + pct + '%"></i></div></div>' +
            (d.path ? a("show", "Папка") : ["cancelled", "interrupted"].includes(d.status) ? a("retry", "Повторить") : a("pause", d.paused ? "Продолжить" : "Пауза")) +
            a("remove", "Удалить") + '</div>'
          );
        }).join("") || '<p class="muted">Загрузок нет.</p>') +
        '</div>' +
        '<h3>Настройки менеджера загрузок</h3>' +
        field("askDownloadLocation", "Спрашивать место сохранения") +
        field("dlAutoRename", "Автопереименование дубликатов (файл (1).ext)") +
        field("dlParallel", "Параллельных соединений (Range), 1–8", [1, 8]) +
        field("dlSound", "Звуковое уведомление", ["none", "chime", "ping", "soft", "crystal"]) +
        field("dlExternalPath", "Путь к внешнему менеджеру загрузок (.exe)");
      break;
    }
    case "history":
      body = '<label class="historySearchLabel" for="historyFilter">' + (p.language === "en" ? "Search history" : "Найти в истории") + '</label>' +
        '<input id="historyFilter" type="search" placeholder="' + (p.language === "en" ? "Title or address" : "Название или адрес") + '" autocomplete="off">' +
        action("clearHistory", p.language === "en" ? "Clear history" : "Очистить") + rows(s.history, false, true) +
        '<p id="historyFilterEmpty" class="muted" hidden>' + (p.language === "en" ? "No matching pages" : "Совпадений нет") + '</p>';
      break;
    case "bookmarks": {
      const folders = [...new Set((s.bookmarks || []).map((b) => b.folder || "").filter(Boolean))].sort();
      const shown = (s.bookmarks || []).filter((b) => !activeBmFolder || (b.folder || "") === activeBmFolder);
      body =
        '<h3>Панель и боковое меню закладок</h3>' +
        field("bookmarksBar", "Показывать панель закладок") +
        field("bmAutoHide", "Автоскрытие панели закладок (появляется при наведении)") +
        field("bmAlign", "Выравнивание", ["left", "center", "right"]) +
        field("bmIconsOnly", "Только значки сайтов") +
        field("bmMaxWidth", "Макс. ширина закладки, px", [60, 280]) +
        field("bmHideExtras", "Скрыть лишние элементы (папки и «+»)") +
        field("bmHoverExpand", "Автораскрытие папок при наведении") +
        field("bmOpenNewTab", "Открывать закладки в новой вкладке") +
        field("bmEdgeSidebar", "Боковое меню закладок у левого края страницы") +
        '<div class="addBookmarkBox">' +
        '<h3>' + tr("addBookmark") + '</h3>' +
        '<div class="flex"><input id="bmTitle" placeholder="' + tr("bookmarkTitle") + '" aria-label="Название"><input id="bmUrl" placeholder="' + tr("bookmarkUrl") + '" aria-label="Ссылка"><input id="bmFolderInput" placeholder="Папка (необязательно)" aria-label="Папка" value="' + esc(activeBmFolder) + '"><button type="button" class="primary" data-act="addBookmarkForm">' + tr("add") + '</button></div>' +
        '</div>' +
        (folders.length
          ? '<div class="extCatBar" style="margin-bottom:8px">' +
            '<button type="button" class="extCatBtn' + (!activeBmFolder ? " on" : "") + '" data-act="bmFolder" data-val="">Все (' + s.bookmarks.length + ')</button>' +
            folders.map((f) => '<button type="button" class="extCatBtn' + (activeBmFolder === f ? " on" : "") + '" data-act="bmFolder" data-val="' + esc(f) + '">' + esc(f) + '</button>').join("") +
            '</div>'
          : '') +
        '<div class="actionRow">' +
        action("openBrowserImport", tr("importBrowser"), "download") +
        action("import", tr("importHtml"), "folder-open") +
        action("export", tr("exportHtml"), "share") +
        action("vaultImport", "Импорт паролей CSV", "lock-keyhole") +
        action("vaultView", "Пароли P · A · E · S", "lock-keyhole") +
        '</div>' +
        '<div id="browserImportList"></div>' +
        '<div class="bmCards">' +
        (shown.length
          ? shown.map((x) =>
              '<div class="bmCardRow" draggable="true" data-bm-url="' + esc(x.url) + '">' +
              '<button type="button" class="grow rowSiteBtn" data-act="go" data-val="' + esc(x.url) + '" title="' + esc(x.url) + '">' +
              (typeof renderSiteLogo === "function" ? renderSiteLogo(x, "rowSiteLogo") : icons.globe) +
              '<span class="bmCardMeta"><strong class="cut">' + esc(x.title || x.url) + '</strong><small class="cut">' + esc(x.folder ? x.folder + " · " : "") + esc(x.url) + '</small></span></button>' +
              btn("editBmBtn", "settings", "Изменить", "", x.url) +
              btn("remove", "trash-2", "Удалить", "", x.url) +
              '</div>'
            ).join("")
          : '<p class="muted">Список пуст</p>') +
        '</div>';
      break;
    }
    case "find":
      body =
        '<form><input id="find" placeholder="Текст"><button class="btn">Найти</button></form>';
      break;
    case "reader":
      body =
        field("readSize", "Шрифт", [14, 36]) +
        field("readWidth", "Ширина", [450, 1100]) +
        '<div id="story" style="max-width:' +
        p.readWidth +
        "px;font-size:" +
        p.readSize +
        'px"><p id="reader"></p></div>';
      break;
    case "qr":
      body = '<div class="pageQr"><img id="pageQrImage" alt="QR-код страницы" hidden><p id="pageQrStatus" role="status">Создание QR-кода…</p>' +
        '<p class="pageQrUrl">' + esc(t?.url || "") + '</p><div class="actionRow">' +
        action("qrZoom","Увеличить") + action("qrSave","Сохранить PNG") + action("qrCopy","Копировать ссылку") +
        '</div><dialog id="pageQrDialog" class="pageQrDialog"><img alt="Увеличенный QR-код"><button type="button" class="btn" data-act="qrClose">Закрыть</button></dialog></div>';
      break;
  }
  if (sections.some((x) => x[0] === s.panel) || ["amo", "adblock", "security", "keys", "search", "startup", "language", "accessibility", "mediaPrefs", "settings", "import"].includes(s.panel))
    return control(title, body);
  return (
    '<div class="wrap"><div class="flex"><h2 class="grow">' +
    esc(title) +
    "</h2>" +
    (s.panel === "menu" ? "" : btn("panel", "ellipsis", "Меню", "", "menu")) +
    btn("panel", "x", "Закрыть") +
    "</div>" +
    body +
    "</div>"
  );
}
document.onclick = async (e) => {
  let b = e.target.closest("[data-act]");
  if (!b) return;
  let { act: a, val: v } = b.dataset;
  if (a === "focus") { $("surface").querySelector(".home .search input")?.focus(); return; }
  if (a === "weatherSetup") {
    const dialog = document.createElement("dialog");
    dialog.className = "quickBmDlg";
    dialog.innerHTML = '<h3>Погода</h3><form><label for="voidWeatherCity">Город</label><input id="voidWeatherCity" required minlength="2" maxlength="60" placeholder="Например, Берлин" value="' + esc(p.weatherCity || "") + '"><p>Для прогноза название города передаётся Open-Meteo.</p><div class="flex"><button type="button" class="btn">Отмена</button><button type="submit" class="btn">Сохранить</button></div></form>';
    dialog.querySelector('button[type="button"]').onclick = () => dialog.close();
    dialog.querySelector("form").onsubmit = async (event) => {
      event.preventDefault();
      const city = dialog.querySelector("input").value.trim();
      if (!/^[\p{L}\p{M} .'-]{2,60}$/u.test(city)) { dialog.querySelector("input").setCustomValidity("Введите название города"); dialog.querySelector("input").reportValidity(); return; }
      await cmd("prefs", { weather: true, weatherCity: city });
      dialog.close();
    };
    dialog.querySelector("input").oninput = (event) => event.target.setCustomValidity("");
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog); dialog.showModal(); return;
  }
  if (a === "metrics") return updateMetrics();
  if (a === "aiToggleDrawer") { if (typeof toggleAiDrawer === "function") toggleAiDrawer(); return; }
  if (a === "aiOpenSettings") { if (typeof toggleAiDrawer === "function") toggleAiDrawer(false); cmd("panel", "ai"); return; }
  if (a === "aiVoiceSettings") { if (typeof showAiVoiceSettings === "function") showAiVoiceSettings(); return; }
  if (a === "aiVoiceStop") { window.voidVoice?.stop(); return; }
  if (a === "aiCloseDrawer") { if (typeof toggleAiDrawer === "function") toggleAiDrawer(false); return; }
  if (a === "aiQuick") { if (typeof sendAiPrompt === "function") sendAiPrompt(v); return; }
  if (a === "aiTaskQuick") {
    const prompts = {
      summarize: "Кратко перескажи основное содержание этой страницы по пунктам.",
      translate: "Переведи основной текст этой страницы на русский язык (или на английский, если он уже на русском).",
      analyze: "Объясни простыми словами, о чём эта страница и какие ключевые выводы стоит вынести.",
    };
    if (typeof sendAiPrompt === "function") sendAiPrompt(prompts[v] || prompts.analyze, { task: v });
    return;
  }
  if (a === "aiTab") { aiSettingsTab = v || "providers"; render(s, true); return; }
  if (a === "aiOpenAddProv") { if (typeof openAiProviderModal === "function") openAiProviderModal(null); return; }
  if (a === "aiEditProv") {
    const pr = (aiState.providers || []).find((x) => x.id === v);
    if (pr && typeof openAiProviderModal === "function") openAiProviderModal(pr);
    return;
  }
  if (a === "aiDelProv") {
    const res = await cmd("aiRemoveProvider", v);
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiToggleProv") {
    const res = await cmd("aiToggleProvider", { id: v, enabled: !!b.checked });
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiTestProv") {
    aiLastTestMsg[v] = { ok: true, text: "Проверка реальной генерации…" };
    render(s, true);
    const r = await cmd("aiTest", { providerId: v });
    if (r?.coreStatus) aiState = r.coreStatus;
    else await refreshAiStatus();
    aiLastTestMsg[v] = r?.ok
      ? { ok: true, text: `✓ ${r.status || "Connected"} (${r.model || ""}${Number.isFinite(r.latencyMs) ? `, ${r.latencyMs} ms` : ""}): ${r.reply || "OK"}` }
      : { ok: false, text: `✕ ${r?.status || "Ошибка"}: ${r?.error || "нет ответа"}` };
    render(s, true);
    return;
  }
  if (a === "aiRefreshProv") {
    aiLastTestMsg[v] = { ok: true, text: "Загрузка списка моделей…" };
    render(s, true);
    const r = await cmd("aiRefreshModels", v);
    if (r?.status && typeof r.status === "object") aiState = r.status;
    else if (r?.coreStatus && typeof r.coreStatus === "object") aiState = r.coreStatus;
    else await refreshAiStatus();
    aiLastTestMsg[v] = r?.ok
      ? { ok: true, text: `Найдено моделей: ${r.models?.length || 0}` }
      : { ok: false, text: `✕ ${r?.status || "Ошибка"}: ${r?.error || "список моделей недоступен"}` };
    render(s, true);
    return;
  }
  if (a === "aiOpenAddModel") { if (typeof openAiModelModal === "function") openAiModelModal(); return; }
  if (a === "aiDelModel") {
    const sep = String(v || "").indexOf("::");
    if (sep > 0) {
      const res = await cmd("aiRemoveModel", { providerId: v.slice(0, sep), id: v.slice(sep + 2) });
      if (res?.status) aiState = res.status;
      render(s, true);
    }
    return;
  }
  if (a === "aiFbAdd") {
    const pid = $("aiFbAddProv")?.value;
    const mod = $("aiFbAddModel")?.value?.trim() || "";
    if (!pid) return;
    const next = [...(aiState.router?.fallbackChain || []), { providerId: pid, model: mod }];
    const res = await cmd("aiUpdateSettings", { router: { fallbackChain: next } });
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiFbUp" || a === "aiFbDown" || a === "aiFbDel") {
    const idx = Number(v);
    const next = [...(aiState.router?.fallbackChain || [])];
    if (a === "aiFbDel") next.splice(idx, 1);
    else if (a === "aiFbUp" && idx > 0) [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    else if (a === "aiFbDown" && idx < next.length - 1) [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
    const res = await cmd("aiUpdateSettings", { router: { fallbackChain: next } });
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiToggleLocalOnly") {
    const res = await cmd("aiUpdateSettings", { localOnly: !!b.checked });
    if (res?.status) aiState = res.status;
    renderAiDrawer();
    render(s, true);
    return;
  }
  if (a === "aiToggleStreaming") {
    const res = await cmd("aiUpdateSettings", { streaming: !!b.checked });
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiToggleFbAuto") {
    const res = await cmd("aiUpdateSettings", { router: { allowAutoFallback: !!b.checked } });
    if (res?.status) aiState = res.status;
    return;
  }
  if (a === "aiToggleFbConfirm") {
    const res = await cmd("aiUpdateSettings", { router: { confirmCrossProviderFallback: !!b.checked } });
    if (res?.status) aiState = res.status;
    return;
  }
  if (a === "aiScanLocal") {
    aiLocalScanning = true;
    render(s, true);
    aiLocalScanResults = await cmd("aiScanLocal");
    aiLocalScanning = false;
    render(s, true);
    return;
  }
  if (a === "aiConnectLocal") {
    const srv = (aiLocalScanResults || []).find((x) => x.id === v);
    if (srv) {
      const res = await cmd("aiSaveProvider", {
        templateId: srv.id,
        name: srv.name,
        type: "local",
        localKind: srv.localKind,
        apiFormat: "openai",
        authType: "none",
        baseUrl: srv.baseUrl,
        modelsEndpoint: srv.id === "ollama" ? srv.baseUrl.replace(/\/v1\/?$/i, "") + "/api/tags" : "/models",
        defaultModel: typeof srv.models?.[0] === "string" ? srv.models[0] : (srv.models?.[0]?.id || srv.models?.[0]?.name || ""),
      });
      if (res?.status) aiState = res.status;
      aiSettingsTab = "providers";
      render(s, true);
    } else if (typeof openAiProviderModal === "function") {
      openAiProviderModal(null, v);
    }
    return;
  }
  if (a === "updateShortcutIcon") {
    const out = $("shortcutIconStatus");
    if (out) out.textContent = "Обновление иконки…";
    const res = await cmd("updateShortcutIcon", p.voidLogo || 1);
    if (out) out.textContent = res?.note || (res?.ok ? "Иконка обновлена." : "Не удалось обновить ярлык.");
    return;
  }
  if (a === "hkClear") {
    await cmd("prefs", { keys: { ...p.keys, [v]: "" } });
    render(await cmd("state"), true);
    return;
  }
  if (a === "hkAltClear") {
    const nextAlt = { ...(p.altKeys || {}) };
    delete nextAlt[v];
    await cmd("prefs", { altKeys: nextAlt });
    render(await cmd("state"), true);
    return;
  }
  if (a === "hkResetOne") {
    const nextKeys = { ...p.keys };
    delete nextKeys[v];
    const nextAlt = { ...(p.altKeys || {}) };
    delete nextAlt[v];
    await cmd("prefs", { keys: nextKeys, altKeys: nextAlt });
    render(await cmd("state"), true);
    return;
  }
  if (a === "addCustomHotkey") { openCustomHotkeyModal(""); return; }
  if (a === "editCustomHotkey") { openCustomHotkeyModal(v); return; }
  if (a === "delCustomHotkey") {
    const nextList = (p.customHotkeys || []).filter((x) => x.id !== v);
    await cmd("prefs", { customHotkeys: nextList });
    render(await cmd("state"), true);
    return;
  }
  if (a === "aiResetUsage") {
    const res = await cmd("aiResetUsage");
    if (res?.status) aiState = res.status;
    render(s, true);
    return;
  }
  if (a === "aiStopRun") { await cmd("aiStop"); if (typeof refreshAiStatus === "function") { await refreshAiStatus(); renderAiDrawer(); } return; }
  if (a === "aiClearHist") { await cmd("aiClear"); if (typeof refreshAiStatus === "function") { await refreshAiStatus(); renderAiDrawer(); } if (s.panel === "ai") render(s, true); return; }
  if (a === "aiSaveKey") {
    const inp = $("aiKeyInput");
    if (!inp?.value?.trim()) return;
    await cmd("aiSetKey", { provider: p.aiProvider || "openai", key: inp.value.trim() });
    inp.value = "";
    await refreshAiStatus();
    render(s, true);
    return;
  }
  if (a === "aiDelKey") { await cmd("aiSetKey", { provider: p.aiProvider || "openai", key: "" }); await refreshAiStatus(); render(s, true); return; }
  if (a === "aiSaveYtKey") {
    const inp = $("aiYtKeyInput");
    if (!inp?.value?.trim()) return;
    await cmd("aiSetYtKey", { key: inp.value.trim() });
    inp.value = "";
    await refreshAiStatus();
    render(s, true);
    return;
  }
  if (a === "aiDelYtKey") { await cmd("aiSetYtKey", { key: "" }); await refreshAiStatus(); render(s, true); return; }
  if (a === "aiTestConn") {
    const out = $("aiTestResult");
    if (out) out.textContent = "Проверка соединения…";
    const r = await cmd("aiTest");
    if (out) out.textContent = r?.ok ? `✓ Подключено (${r.provider} · ${r.model}): ${r.reply}` : `✕ Ошибка: ${r?.error || "нет ответа"}`;
    return;
  }
  if (a === "resetCat") { await cmd("resetCategory", v); render(await cmd("state"), true); return; }
  if (a === "applyPreset") { await cmd("applyPreset", v); render(await cmd("state"), true); return; }
  if (a === "createRollingBackup") { const r = await cmd("createRollingBackup"); alert(r?.ok ? `Создана автокопия (${r.count}/5): ${r.path}` : (r?.error || "Ошибка")); return; }
  if (a === "autoSleepNow") { const r = await cmd("autoSleepNow"); alert(`Выгружено неактивных вкладок: ${r?.slept || 0}`); render(await cmd("state"), true); return; }
  if (a === "applyBossKey") { await cmd("applyBossKey"); return; }
  if (a === "pickExtDm") { await cmd("pickExe"); render(await cmd("state"), true); return; }
  if (a === "testDlSound") { if (typeof playDownloadSound === "function") playDownloadSound(p.dlSound && p.dlSound !== "none" ? p.dlSound : "chime"); return; }
  if (a === "dlParallelStart") { const u = $("dlUrlInput")?.value?.trim(); if (u) { await cmd("dlParallel", { url: u }); $("dlUrlInput").value = ""; } return; }
  if (a === "dlExternalStart") { const u = $("dlUrlInput")?.value?.trim(); if (u) { const r = await cmd("dlExternal", u); if (!r?.ok) alert(r?.error || "Не удалось запустить менеджер"); } return; }
  if (a === "addUserStyle") {
    const h = $("usHost")?.value?.trim(), c = $("usCss")?.value?.trim();
    if (h && c) { await cmd("addUserStyle", { host: h, css: c }); render(await cmd("state"), true); }
    return;
  }
  if (a === "toggleUserStyle") { await cmd("toggleUserStyle", v); render(await cmd("state"), true); return; }
  if (a === "removeUserStyle") { await cmd("removeUserStyle", v); render(await cmd("state"), true); return; }
  if (a === "addUserScript") {
    const h = $("ujsHost")?.value?.trim(), j = $("ujsCode")?.value?.trim();
    if (h && j) { await cmd("addUserScript", { host: h, js: j }); render(await cmd("state"), true); }
    return;
  }
  if (a === "toggleUserScript") { await cmd("toggleUserScript", v); render(await cmd("state"), true); return; }
  if (a === "removeUserScript") { await cmd("removeUserScript", v); render(await cmd("state"), true); return; }
  if (a === "openUrlNewTab") { await cmd("openUrlNewTab", v); return; }
  if (a === "toggleGroup") {
    if (collapsedGroups.has(v)) collapsedGroups.delete(v);
    else collapsedGroups.add(v);
    render(s, true);
    return;
  }
  if (a === "previewWall") {
    let x = catalog[+v],
      d = document.createElement("dialog");
    d.innerHTML =
      '<img src="photos/' +
      x.file +
      '"><div class="flex"><span class="grow">' +
      esc(x.name + " · " + x.author + " · " + x.license) +
      "</span>" +
      action("background", "Применить", "", "art-" + v) +
      action("dismiss", "Назад") +
      "</div>";
    d.onclose = () => d.remove();
    d.onclick = (ev) => {
      if (ev.target.closest("button")) d.close();
    };
    document.body.append(d);
    d.showModal();
    return;
  }
  if (a === "dismiss") return;
  if (a === "panel" && v === "menu") {
    const r = b.getBoundingClientRect();
    return cmd("browserMenu", { x:r.left, y:r.top, height:r.height, width:r.width });
  }
  if (a === "shieldPopup") {
    const r = b.getBoundingClientRect();
    return cmd("quickPanel", { name:"shield", x:r.left, y:r.top, height:r.height, width:r.width });
  }
  if (a === "gxPopup") {
    const r = b.getBoundingClientRect();
    return cmd("quickPanel", { name:"gxcontrol", x:r.left, y:r.top, height:r.height, width:r.width });
  }
  if (a === "scrollTabs") {
    const tabsEl = document.querySelector("#strip .tabs");
    if (tabsEl) tabsEl.scrollBy({ left: Number(v) || 180, behavior: "smooth" });
    return;
  }
  if (a === "openCws") {
    return cmd("openUrlNewTab", "https://chromewebstore.google.com/");
  }
  if (a === "quickAddBookmark") {
    document.querySelector("dialog.quickBmDlg")?.remove();
    const dlg = document.createElement("dialog");
    dlg.className = "quickBmDlg";
    const curUrl = t.url && /^https?:\/\//i.test(t.url) ? t.url : "";
    const curTitle = curUrl ? (t.title || "") : "";
    dlg.innerHTML =
      '<h3>Добавить закладку</h3>' +
      '<form method="dialog">' +
      '<label for="qbmTitle">Название</label>' +
      '<input id="qbmTitle" type="text" placeholder="Например: YouTube" value="' + esc(curTitle) + '" autocomplete="off">' +
      '<label for="qbmUrl">Ссылка (URL)</label>' +
      '<input id="qbmUrl" type="text" placeholder="https://example.com" value="' + esc(curUrl) + '" autocomplete="off" required>' +
      '<div class="dlgErr" id="qbmErr" style="color:#ff6b6b;font-size:12px;margin-top:8px;min-height:14px"></div>' +
      '<div class="dlgBtns">' +
      '<button type="button" class="btn" id="qbmCancel">Отмена</button>' +
      '<button type="submit" class="primary">Сохранить</button>' +
      '</div></form>';
    dlg.querySelector("#qbmCancel").onclick = () => dlg.close();
    dlg.querySelector("form").onsubmit = async (ev) => {
      ev.preventDefault();
      const title = dlg.querySelector("#qbmTitle").value.trim();
      const url = dlg.querySelector("#qbmUrl").value.trim();
      const res = await cmd("addBookmark", { title, url });
      if (res && res.ok === false) {
        dlg.querySelector("#qbmErr").textContent = res.error || "Проверьте адрес ссылки";
        return;
      }
      dlg.close();
      render(await cmd("state"), true);
    };
    dlg.onclose = () => dlg.remove();
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector(curUrl ? "#qbmTitle" : "#qbmUrl")?.focus();
    return;
  }
  if (a === "addBookmarkForm") {
    const title = $("bmTitle")?.value?.trim() || "";
    const url = $("bmUrl")?.value?.trim() || "";
    const folder = $("bmFolderInput")?.value?.trim() || "";
    const res = await cmd("addBookmark", { title, url, folder });
    if (res && res.ok === false) { alert(res.error || "Проверьте ссылку"); return; }
    if ($("bmTitle")) $("bmTitle").value = "";
    if ($("bmUrl")) $("bmUrl").value = "";
    render(await cmd("state"), true);
    return;
  }
  if (a === "openBrowserImport") {
    const box = $("browserImportList");
    if (box) loadBrowserImporter(box);
    return;
  }
  if (a === "vaultImport") {
    const r=await cmd("vaultImport");
    if(!r.canceled)alert(r.ok ? "Добавлено: "+r.added+". Пропущено: "+r.skipped+"." : r.error || "Ошибка импорта");
    return;
  }
  if (a === "vaultView") { openPasswordVault(); return; }
  if (a === "doBrowserImport") {
    const prog = $("importProg");
    if (prog) { prog.hidden = false; prog.querySelector("i").style.width = "35%"; }
    const res = await cmd("importBrowser", { id: v, categories: { ...importCats } });
    if (prog) prog.querySelector("i").style.width = "100%";
    if (res?.ok) {
      const parts = [];
      if (importCats.bookmarks) parts.push("Закладки: " + (res.added || 0) + " новых (всего " + (res.total || 0) + ")");
      if (importCats.history) parts.push("История: " + (res.histAdded || 0) + " новых (всего " + (res.histTotal || 0) + ")");
      if (res.settingsApplied) parts.push("Настройки применены");
      if (res.warnings?.length) parts.push(res.warnings.join("; "));
      lastImportMsg = { ok: true, text: "Импортировано из " + res.name + " — " + (parts.join(" · ") || "готово") + "." };
      render(await cmd("state"), true);
    } else {
      lastImportMsg = { ok: false, text: res?.error || "Ошибка импорта" };
      const statusBox = b.closest(".importCard")?.querySelector(".importStatus");
      if (statusBox) statusBox.innerHTML = '<span style="color:#ff6b6b">' + esc(lastImportMsg.text) + '</span>';
    }
    return;
  }
  if (a === "extToolbarOpen") {
    const r = b.getBoundingClientRect();
    const ok = await cmd("addon", {
      id: v,
      op: "popup",
      anchor: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
    });
    if (!ok) { detail = v; cmd("panel", "store"); }
    return;
  }
  if (a === "bmFolder") {
    activeBmFolder = v || "";
    render(s, true);
    return;
  }
  if (a === "editBmBtn") {
    openEditBookmarkModal(v);
    return;
  }
  if (a === "extPin") {
    await cmd("addon", { id: v, op: "pin" });
    render(await cmd("state"), true);
    return;
  }
  if (a === "extCat") {
    category = v || "";
    render(s, true);
    return;
  }
  if (a === "colorScheme") {
    const schemeAccent = {
      default: "", obsidian: "#a1a1aa", ocean: "#38bdf8", amethyst: "#a78bfa",
      emerald: "#34d399", amber: "#fbbf24", ruby: "#fb7185", sunset: "#fb923c",
      nord: "#88c0d0", "paper-light": "#4f46e5",
    }[v];
    const patch = { colorScheme: v };
    if (schemeAccent) patch.accent = schemeAccent;
    if (v === "paper-light") { patch.theme = "light"; patch.style = "Paper"; }
    else if (p.theme === "light" && v !== "default") { patch.theme = "dark"; patch.style = "Dark"; }
    await cmd("prefs", patch);
    render(await cmd("state"), true);
    return;
  }
  if (a === "amoQuick") { amo(v); return; }
  if (a === "adblockUpdate") {
    b.disabled = true;
    b.textContent = "Обновление…";
    const res = await cmd("adblockUpdate");
    render(await cmd("state"), true);
    if (res && !res.ok) alert(res.error || "Ошибка обновления");
    return;
  }
  if (a === "adblockAddRule") {
    const inp = $("adRuleInput");
    if (inp?.value?.trim()) { await cmd("adblockAddRule", inp.value.trim()); inp.value = ""; render(await cmd("state"), true); }
    return;
  }
  if (a === "adblockRemoveRule") { await cmd("adblockRemoveRule", v); render(await cmd("state"), true); return; }
  if (a === "adblockToggleSite") { await cmd("adblockToggleSite", v); render(await cmd("state"), true); return; }
  if (a === "toggleVertical") return cmd("prefs", { verticalTabs: !p.verticalTabs });
  if (a === "toggleBraveToolbar" && p.designProfile === "brave") return cmd("prefs", { braveToolbarHidden: !p.braveToolbarHidden });
  if (a === "splitToggle") return cmd("split", s.tabs.find((x) => x.space === s.space && x.id !== t.id && x.url)?.id || 0);
  if (a === "panel" && v === "media") {
    const r = b.getBoundingClientRect();
    return cmd("mediaMenu", { x:r.x, y:r.y, width:r.width, height:r.height });
  }
  if (a === "panel" && b.closest("#nav,#rail,#strip,#dock") && ["history","bookmarks","downloads","tabs","studio","settings","profile","store"].includes(v)) {
    const r = b.getBoundingClientRect();
    return cmd("quickPanel", {name:v, x:r.x, y:r.y, height:r.height, width:r.width});
  }
  if (a === "suggestion") { closeSuggest(); $("address").value = v; cmd("go", v); return; }
  if (a === "mediaSources") { mediaSourcesOpen = !mediaSourcesOpen; render(s); return; }
  if (a === "chooseMedia") { selectedMediaId = +v; mediaSourcesOpen = false; render(s); return; }
  if (a === "hideMedia") { hiddenMedia.add(+v); $("rail")._key = null; render(s, true); return; }
  if (a === "player") {
    let [id, op, value] = v.split("|");
    const result = await cmd("mediaAction", { id: +id, op, value: +value });
    if (op === "pip" && result === false) alert("Картинка в картинке недоступна на этой странице.");
    return;
  }
  if (a === "panel") {
    colorFilter = "";
    detail = "";
    query = "";
    category = "";
  }
  if (a === "detail") {
    detail = v || "";
    render(s, true);
    return;
  }
  if (a === "cwsInstall" || a === "cwsInstallInput") {
    const targetVal = a === "cwsInstallInput" ? ($("cwsInput")?.value || "").trim() : v;
    if (!targetVal) return;
    const statusEl = $("cwsStatus");
    const prevTxt = b.textContent;
    b.disabled = true;
    b.textContent = "Загрузка CRX…";
    if (statusEl) statusEl.textContent = "Скачивание и распаковка расширения…";
    try {
      const res = await cmd("installCws", targetVal);
      if (res?.ok) {
        if (statusEl) statusEl.innerHTML = '<span style="color:var(--accent)">✓ Установлено: ' + esc(res.name) + ' v' + esc(res.version) + '</span>';
        render(await cmd("state"), true);
      } else if (res?.canceled) {
        b.disabled = false;
        b.textContent = prevTxt;
        if (statusEl) statusEl.textContent = "";
      } else {
        b.disabled = false;
        b.textContent = prevTxt;
        if (statusEl) statusEl.innerHTML = '<span style="color:#ff6b6b">' + esc(res?.error || "Ошибка установки") + '</span>';
        else alert(res?.error || "Ошибка установки");
      }
    } catch (err) {
      b.disabled = false;
      b.textContent = prevTxt;
      if (statusEl) statusEl.innerHTML = '<span style="color:#ff6b6b">' + esc(err.message || String(err)) + '</span>';
      else alert(err.message || String(err));
    }
    return;
  }
  if (a === "extImport") {
    try { await cmd("addon", { op: "import" }); }
    catch (error) { alert(error.message || String(error)); }
    render(await cmd("state"), true);
    return;
  }
  if (a === "extQuick") {
    const [eid, eop] = v.split("|");
    await cmd("addon", { id: eid, op: eop });
    render(await cmd("state"), true);
    return;
  }
  if (a === "ext") {
    await cmd("addon", { id: detail, op: v });
    render(await cmd("state"), true);
    return;
  }
  if (a === "mode") {
    await cmd("prefs", { zen: v === "1", designProfile: "void" });
    render(await cmd("state"), true);
    return;
  }
  if (a === "favorite") return cmd("favorite", +v);
  if (a === "random")
    return cmd(
      "background",
      "art-" + Math.floor(Math.random() * catalog.length),
    );
  if (a === "noWall") {
    await cmd(a);
    return cmd("panel", "");
  }
  if (a === "tutPrev" || a === "tutNext" || a === "nextStep" || a === "prev") {
    const dir = (a === "tutPrev" || a === "prev") ? -1 : 1;
    step = Math.max(0, Math.min(7, step + dir));
    cmd("tutorialProgress", step);
    welcome();
    return;
  }
  if (a === "tutJump") {
    step = Math.max(0, Math.min(7, Number(v) || 0));
    cmd("tutorialProgress", step);
    welcome();
    return;
  }
  if (a === "tutLang") {
    tutLangOverride = v === "en" ? "en" : "ru";
    welcome();
    return;
  }
  if (a === "tutSkip") {
    tutLangOverride = "";
    step = 0;
    return cmd("welcome", { reason: "skipped" });
  }
  if (a === "tutFinish") {
    tutLangOverride = "";
    step = 0;
    return cmd("welcome", { reason: "completed" });
  }
  if (a === "tutDismissUpdate") return cmd("tutorialDismissUpdate");
  if (a === "tutorial") { step = 0; tutLangOverride = ""; }
  if (a === "collapse") return cmd("prefs", { collapsed: !p.collapsed });
  if (a === "backupTabs") return cmd("backup", true);
  if (a === "backup") return cmd("backup", false);
  if (a === "import") {
    try {
      const raw = await cmd("import");
      if (!raw) return;
      const parsed = parseBookmarkExport(raw);
      const result = await cmd("importBookmarks", parsed);
      lastImportMsg = {ok:true,text:"Добавлено: " + result.added + ". Пропущено: " + result.skipped + ". Ошибок: " + result.failed + "."};
    } catch (e) {
      lastImportMsg = {ok:false,text:"Не удалось импортировать файл: " + (e.message || "неверный формат")};
    }
    render(await cmd("state"), true);
    const status = document.querySelector(".importStatus");
    if (status) status.textContent = lastImportMsg.text;
    else alert(lastImportMsg.text);
    return;
  }
  if (a === "pip") {
    await cmd("panel", "");
    if (!(await cmd("pip"))) alert("На странице нет доступного видео");
    return;
  }
  if (a === "read") {
    article = await cmd("read");
    return cmd("panel", "reader");
  }
  if (a === "qr") {
    return cmd("panel", "qr");
  }
  if (a === "qrZoom") {
    const image = $("pageQrImage"), dlg = $("pageQrDialog");
    if (image?.src && !image.hidden && dlg) { dlg.querySelector("img").src = image.src; dlg.showModal(); }
    return;
  }
  if (a === "qrClose") { $("pageQrDialog")?.close(); return; }
  if (a === "qrSave" || a === "qrCopy") {
    const result = await cmd(a);
    if (!result?.canceled && $("pageQrStatus")) $("pageQrStatus").textContent =
      result?.ok ? (a === "qrCopy" ? "Ссылка скопирована." : "QR-код сохранён.") : result?.error || "Действие недоступно.";
    return;
  }
  if (a === "dl") {
    let [id, op] = v.split(" ");
    return cmd("download", { id: +id, op });
  }
  if (a === "group") {
    await cmd("group", { id: t.id, name: $("name").value, color: document.querySelector('input[name="groupColor"]:checked')?.value });
    return cmd("panel", "");
  }
  if (["rename", "create"].includes(a)) {
    await cmd(a, $("name").value);
    render(await cmd("state"), true);
    return;
  }
  await cmd(
    a,
    [
      "select",
      "space",
      "close",
      "pin",
      "split",
      "shiftSpace",
      "sleep",
    ].includes(a)
      ? Number(v)
      : v,
  );
};
document.onkeydown = (e) => {
  if ($("welcome") && !$("welcome").hidden) {
    if (e.code === "ArrowRight" || e.code === "Enter") {
      e.preventDefault();
      if (step >= 7) { tutLangOverride = ""; step = 0; cmd("welcome", { reason: "completed" }); }
      else { step++; cmd("tutorialProgress", step); welcome(); }
    } else if (e.code === "ArrowLeft") {
      e.preventDefault();
      if (step > 0) { step--; cmd("tutorialProgress", step); welcome(); }
    } else if (e.code === "Escape") {
      e.preventDefault();
      tutLangOverride = ""; step = 0; cmd("welcome", { reason: "skipped" });
    }
    return;
  }
  if (e.target.id === "address" && !$("suggest").hidden) {
    const rows = [...$("suggest").querySelectorAll(".suggestRow")];
    if (e.key === "Escape") { e.preventDefault(); closeSuggest(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      suggestIndex = (suggestIndex + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((row,i)=>row.classList.toggle("selected", i === suggestIndex));
      return;
    }
    if (e.key === "Enter" && suggestIndex >= 0) {
      e.preventDefault();
      rows[suggestIndex]?.click();
      return;
    }
  }
  const customSlot = e.target.dataset.bindCustom;
  if (customSlot) {
    if (e.code === "Escape") { e.target.blur(); return; }
    if (e.code === "Backspace" && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      e.target.dataset.raw = "";
      e.target.value = "";
      e.target.closest("dialog")?._refreshWarn?.();
      return;
    }
    const key = captureShortcutFromEvent(e);
    if (!key) return;
    e.preventDefault();
    e.target.dataset.raw = key;
    e.target.value = fmtKeyLabel(key);
    e.target.closest("dialog")?._refreshWarn?.();
    return;
  }
  const id = e.target.dataset.bind || e.target.dataset.bindAlt;
  const isAlt = !!e.target.dataset.bindAlt;
  if (!id) return;
  if (e.code === "Escape") { e.target.blur(); return; }
  if (e.code === "Backspace" && !e.ctrlKey && !e.altKey && !e.metaKey) {
    e.preventDefault();
    if (isAlt) {
      const nextAlt = { ...(p.altKeys || {}) };
      delete nextAlt[id];
      cmd("prefs", { altKeys: nextAlt });
    } else {
      cmd("prefs", { keys: { ...p.keys, [id]: "" } });
    }
    return;
  }
  const key = captureShortcutFromEvent(e);
  if (!key) return;
  e.preventDefault();
  const owners = buildHotkeyOwners(p);
  const selfTag = isAlt ? id + ":alt" : id;
  const dup = (owners[key] || []).filter((x) => x !== selfTag);
  const msgs = [];
  if (WIN_RESERVED_KEYS[key]) msgs.push(`Сочетание ${fmtKeyLabel(key)} зарезервировано Windows (${WIN_RESERVED_KEYS[key]}).`);
  if (dup.length) msgs.push(`Сочетание ${fmtKeyLabel(key)} уже назначено (${dup.length}). Выберите другое.`);
  if ($("keyError")) $("keyError").textContent = msgs.length ? "⚠ " + msgs.join(" ") : "";
  if (msgs.length) return;
  if (isAlt) {
    cmd("prefs", { altKeys: { ...(p.altKeys || {}), [id]: key } });
  } else {
    cmd("prefs", { keys: { ...p.keys, [id]: key } });
  }
};
document.onchange = async (e) => {
  if (e.target.id === "aiModelFilterSelect") {
    aiModelFilter = e.target.value;
    render(s, true);
    return;
  }
  if (e.target.dataset.aiRouter) {
    const key = e.target.dataset.aiRouter;
    const res = await cmd("aiUpdateSettings", { router: { [key]: e.target.value } });
    if (res?.status) aiState = res.status;
    renderAiDrawer();
    if (key === "primaryProviderId" || key === "primaryModel") render(s, true);
    return;
  }
  if (e.target.dataset.aiTaskProv || e.target.dataset.aiTaskModel) {
    const taskId = e.target.dataset.aiTaskProv || e.target.dataset.aiTaskModel;
    const nextRoutes = { ...(aiState.router?.taskRoutes || {}) };
    const cur = { ...(nextRoutes[taskId] || {}) };
    if (e.target.dataset.aiTaskProv) cur.providerId = e.target.value;
    if (e.target.dataset.aiTaskModel) cur.model = e.target.value.trim();
    if (!cur.providerId && !cur.model) delete nextRoutes[taskId];
    else nextRoutes[taskId] = cur;
    const res = await cmd("aiUpdateSettings", { router: { taskRoutes: nextRoutes } });
    if (res?.status) aiState = res.status;
    return;
  }
  if (e.target.dataset.impCat) {
    importCats[e.target.dataset.impCat] = !!e.target.checked;
    return;
  }
  if (e.target.classList.contains("miniSeek")) {
    cmd("mediaAction", { id: +e.target.dataset.id, op: "seek", value: +e.target.value });
    return;
  }
  if (e.target.id === "amoCat" && e.target.value) amo(e.target.value);
  if (e.target.id === "colors") {
    colorFilter = e.target.value;
    filterTiles();
  }
  if (e.target.id === "category") {
    category = e.target.value;
    filterTiles();
  }
  if (e.target.id === "solid") cmd("background", e.target.value);
  let el = e.target,
    k = el.dataset.pref;
  if (k)
    cmd("prefs", {
      [k]:
        el.type === "checkbox"
          ? el.checked
          : el.type === "range" || k === "launchAnim" || k === "voidLogo"
            ? +el.value
            : el.value,
    });
  else if (el.id === "spaces") cmd("space", +el.value);
};
document.onsubmit = (e) => {
  if (e.target.closest?.("dialog") || e.target.id === "aiProvForm" || e.target.id === "aiModelForm") return;
  e.preventDefault();
  let i = e.target.querySelector("input");
  if (e.target.id === "aiForm") {
    if (typeof aiRecognitionSession !== "undefined" && aiRecognitionSession) return;
    i = $("aiInput");
    const q = i?.value || "";
    if (i) i.value = "";
    if (typeof sendAiPrompt === "function") sendAiPrompt(q);
    return;
  }
  if (e.target.id === "amoForm") return amo(i.value);
  if (i.id === "address") closeSuggest();
  i.blur();
  cmd(i.id === "find" ? "find" : "go", i.value);
};
document.addEventListener("focusout", (e) => {
  if (e.target.id === "address")
    setTimeout(() => {
      if (document.activeElement !== e.target && !$("suggest")?.contains(document.activeElement)) {
        e.target.value = t.url;
        closeSuggest();
      }
    }, 0);
});
document.onfocusin = (e) => {
  if (e.target.id === "address") {
    e.target.select();
    suggestNow("");
  }
};
document.oninput = (e) => {
  if (e.target.id === "historyFilter") {
    const query = e.target.value.trim().toLocaleLowerCase(p.language === "en" ? "en" : "ru");
    let visible = 0;
    for (const row of document.querySelectorAll("[data-history-row]")) {
      row.hidden = !row.dataset.historyText.toLocaleLowerCase(p.language === "en" ? "en" : "ru").includes(query);
      if (!row.hidden) visible++;
    }
    const empty = document.querySelector("#historyFilterEmpty");
    if (empty) empty.hidden = !!visible || !query;
    return;
  }
  if (e.target.classList.contains("miniSeek")) {
    const pct = e.target.max > 0 ? Math.round((e.target.value / e.target.max) * 100) : 0;
    e.target.style.setProperty("--pct", pct + "%");
    return;
  }
  if (e.target.type === "range") {
    const r = e.target;
    r.style.setProperty("--fill", (100 * (r.value - r.min) / (r.max - r.min)) + "%");
    const output = r.nextElementSibling;
    if (output?.classList.contains("rangeValue")) output.value = r.value;
    if (r.dataset.pref === "grain") document.body.style.setProperty("--grain",String(Number(r.value)/100));
    if (r.dataset.pref === "alpha") {
      document.body.style.setProperty("--alpha", r.value + "%");
      const blurNow = Number(document.querySelector('[data-pref="blur"]')?.value ?? p.blur);
      document.body.classList.toggle("zeroGlass", !!p.glass && Number(r.value) === 0 && blurNow === 0);
    }
    if (r.dataset.pref === "blur") {
      document.body.style.setProperty("--blur", r.value + "px");
      const alphaNow = Number(document.querySelector('[data-pref="alpha"]')?.value ?? p.alpha);
      document.body.classList.toggle("zeroGlass", !!p.glass && alphaNow === 0 && Number(r.value) === 0);
    }
    if (r.dataset.pref === "dim") document.body.style.setProperty("--opacity", String((100 - Number(r.value)) / 100));
  }
  if (e.target.id === "settingsSearch")
    for (let item of document.querySelectorAll("[data-keywords]"))
      item.hidden = !item.dataset.keywords.includes(
        e.target.value.toLowerCase(),
      );
  if (e.target.id === "catalogQuery") {
    query = e.target.value;
    filterTiles();
  }
  if (e.target.id === "hkSearch") {
    window._hkQuery = e.target.value;
    const pos = e.target.selectionStart;
    render(s, true);
    const ni = $("hkSearch");
    if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch {} }
    return;
  }
  if (e.target.id === "aiModelSearchInput") {
    aiModelSearch = e.target.value;
    const pos = e.target.selectionStart;
    render(s, true);
    const ni = $("aiModelSearchInput");
    if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch {} }
    return;
  }
  if (e.target.id === "dlSearchInput") {
    dlSearchQuery = e.target.value;
    render(s, true);
    const inp = $("dlSearchInput");
    if (inp) { inp.focus(); inp.setSelectionRange(dlSearchQuery.length, dlSearchQuery.length); }
  }
  if (e.target.id === "filter")
    for (let x of document.querySelectorAll("[data-text]"))
      x.hidden = !x.dataset.text
        .toLowerCase()
        .includes(e.target.value.toLowerCase());
  if (e.target.id === "address") suggestNow(e.target.value);
};
const tab = (e) => Number(e.target.closest("[data-tab]")?.dataset.tab);
document.oncontextmenu = (e) => {
  const storeBtn = e.target.closest('[data-act="openCws"]');
  if (storeBtn) {
    e.preventDefault();
    const r = storeBtn.getBoundingClientRect();
    cmd("quickPanel", { name: "store", x: r.left, y: r.top, height: r.height, width: r.width });
    return;
  }
  const extBtn = e.target.closest("[data-ext-ctx]");
  if (extBtn) {
    e.preventDefault();
    const r = extBtn.getBoundingClientRect();
    cmd("extContextMenu", { id: extBtn.dataset.extCtx, x: r.left, y: r.top, width: r.width, height: r.height });
    return;
  }
  const bmEl = e.target.closest("[data-bm-url]");
  if (bmEl) {
    e.preventDefault();
    const r = bmEl.getBoundingClientRect();
    cmd("bmContextMenu", { url: bmEl.dataset.bmUrl, x: r.left, y: r.top, width: r.width, height: r.height });
    return;
  }
  if (tab(e)) {
    e.preventDefault();
    if (p?.tabRightClickClose) { cmd("close", tab(e)); return; }
    cmd("context", { id: tab(e), x: e.clientX, y: e.clientY });
  }
};
let lastTabClick = null;
let tabPointerDown = null;
document.addEventListener("pointerdown", (e) => {
  tabPointerDown = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
}, true);
document.addEventListener("pointerup", (e) => {
  if (!p?.tabDoubleClickClose || e.button !== 0 || e.target.closest('[data-act="close"]')) {
    lastTabClick = null;
    return;
  }
  const tid = tab(e);
  if (!tid || !tabPointerDown || Math.abs(e.clientX - tabPointerDown.x) > 6 ||
      Math.abs(e.clientY - tabPointerDown.y) > 6) { lastTabClick = null; return; }
  const now = performance.now();
  if (lastTabClick && lastTabClick.id === tid && now - lastTabClick.time < 400 &&
      Math.abs(e.clientX - lastTabClick.x) < 6 && Math.abs(e.clientY - lastTabClick.y) < 6) {
    lastTabClick = null;
    e.preventDefault();
    e.stopImmediatePropagation();
    cmd("close", tid).then(() => cmd("state")).then(next => render(next)).catch(() => {});
    return;
  }
  lastTabClick = { id: tid, time: now, x: e.clientX, y: e.clientY };
}, true);
let tabHoverTimer = null;
document.addEventListener("mouseover", (e) => {
  if (!p?.tabHoverSwitch) return;
  const el = e.target.closest("[data-tab]");
  if (!el) return;
  const tid = Number(el.dataset.tab);
  if (!tid || tid === t?.id) return;
  clearTimeout(tabHoverTimer);
  tabHoverTimer = setTimeout(() => { if (el.matches(":hover")) cmd("select", tid); }, 220);
});
document.addEventListener("mouseout", (e) => {
  if (e.target.closest("[data-tab]")) clearTimeout(tabHoverTimer);
});
let rmbHeld = false;
document.addEventListener("mousedown", (e) => { if (e.button === 2) rmbHeld = true; });
document.addEventListener("mouseup", (e) => { if (e.button === 2) rmbHeld = false; });
let dragDropped = false;
let draggedGroup = "";
document.ondragstart = (e) => {
  const groupEl = e.target.closest("[data-drag-group]");
  if (groupEl) {
    draggedGroup = groupEl.dataset.dragGroup;
    drag = null;
    dragDropped = false;
    if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", draggedGroup); }
    return;
  }
  const bmEl = e.target.closest("[data-bm-url]");
  if (bmEl) {
    dragBmUrl = bmEl.dataset.bmUrl;
    dragDropped = false;
    if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    return;
  }
  drag = tab(e);
  dragDropped = false;
  if (drag && e.dataTransfer) e.dataTransfer.effectAllowed = "move";
};
document.ondragover = (e) => {
  if (draggedGroup && e.target.closest("#strip .tabs, #rail .tabs")) { e.preventDefault(); return; }
  if (dragBmUrl && e.target.closest("[data-bm-url]")) { e.preventDefault(); return; }
  if (tab(e)) e.preventDefault();
};
document.ondrop = (e) => {
  e.preventDefault();
  dragDropped = true;
  if (draggedGroup) {
    const groupTarget = e.target.closest("[data-drag-group]")?.dataset.dragGroup;
    const beforeId = tab(e) || s.tabs.find(x => x.space === s.space && x.group === groupTarget)?.id || null;
    cmd("moveGroup", { name: draggedGroup, beforeId });
    draggedGroup = "";
    return;
  }
  const targetBm = e.target.closest("[data-bm-url]")?.dataset.bmUrl;
  if (dragBmUrl && targetBm && dragBmUrl !== targetBm) {
    cmd("moveBookmark", [dragBmUrl, targetBm]);
    dragBmUrl = "";
    return;
  }
  dragBmUrl = "";
  if (drag && tab(e) && drag !== tab(e)) cmd("move", [drag, tab(e)]);
  drag = null;
};
document.ondragend = (e) => {
  draggedGroup = "";
  const id = drag;
  drag = null;
  if (!id || dragDropped || (s?.tabs?.length || 0) < 2) return;
  const outViewport =
    e.clientX < -24 || e.clientX > window.innerWidth + 24 ||
    e.clientY < -24 || e.clientY > window.innerHeight + 24;
  const outWindow =
    e.screenX < window.screenX - 16 ||
    e.screenX > window.screenX + window.outerWidth + 16 ||
    e.screenY < window.screenY - 16 ||
    e.screenY > window.screenY + window.outerHeight + 16;
  if (outViewport || outWindow) cmd("detachTab", id);
};
document.addEventListener("wheel", (e) => {
  const stripTabs = e.target.closest("#strip .tabs");
  if (rmbHeld && p?.tabRmbWheelScroll && (stripTabs || e.target.closest("#strip, #rail"))) {
    e.preventDefault();
    const list = (s?.tabs || []).filter((x) => x.space === s.space);
    if (list.length > 1) {
      const idx = list.findIndex((x) => x.id === t?.id);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length;
      cmd("select", list[nextIdx].id);
    }
    return;
  }
  if (stripTabs?.dataset.overflow === "true" && p?.tabWheelScroll !== false && Math.abs(e.deltaY) > 0) {
    e.preventDefault();
    stripTabs.scrollLeft += e.deltaY;
  }
}, { passive: false });
window.void.onUiAction?.((payload) => {
  if (!payload) return;
  if (payload.op === "editBm") openEditBookmarkModal(payload.value);
  if (payload.op === "extManage") { detail = payload.value || ""; render(s, true); }
  if (payload.op === "aiSelection" && typeof sendAiPrompt === "function") {
    sendAiPrompt(payload.prompt || "Объясни этот текст:", { task: payload.task || "selection", selectedText: payload.text || "" });
  }
  if (payload.op === "aiVoice" && typeof startAiVoiceInput === "function") {
    startAiVoiceInput();
  }
});
window.void.onPlaySound?.((kind) => {
  if (typeof playDownloadSound === "function") playDownloadSound(kind);
});
window.void.onAiLog?.((entry) => {
  if (typeof aiState !== "undefined" && entry) {
    aiState.actionLog = [...(aiState.actionLog || []), entry].slice(-40);
  }
});
window.void.onAiStream?.((payload) => {
  if (typeof handleAiStreamChunk === "function") handleAiStreamChunk(payload);
});
window.void.onFocus(() => {
  $("address")?.focus();
  $("address")?.select();
});
window.void.onState((x) => {
  if (!s && (!x.history || !x.bookmarks)) return;
  render({ ...s, ...x });
});
// Smooth JS hover controller for Zen Compact Mode — NEVER closes while moving over #rail or #nav!
function setZenPeek(next) {
  if (zenPeeking === next) return;
  zenPeeking = next;
  document.body.classList.toggle("zenPeek", next && p?.designProfile === "zen" && !!p?.collapsed);
  if (p?.designProfile === "zen" && p?.collapsed) cmd("zenPeek", next);
}
function isInsideZenBar(el, clientX) {
  if (clientX <= 12) return true;
  if (zenPeeking && clientX <= 204) return true;
  if (el?.closest?.("#rail") || el?.closest?.("#nav")) return true;
  return false;
}
document.addEventListener("mousemove", (e) => {
  if (p?.bmEdgeSidebar && !sideDesignProfile(p)) {
    const inside = e.clientX <= 8 || e.target?.closest?.("#bmEdgeDrawer");
    if (inside) { clearTimeout(bmEdgeTimer); renderBmEdgeDrawer(true); }
    else if (!$("bmEdgeDrawer")?.hidden && !bmEdgeTimer) {
      bmEdgeTimer = setTimeout(() => { bmEdgeTimer = null; renderBmEdgeDrawer(false); }, 320);
    }
  }
  if (p?.designProfile !== "zen" || !p?.collapsed) return;
  if (isInsideZenBar(e.target, e.clientX)) {
    clearTimeout(zenHideTimer);
    zenHideTimer = null;
    setZenPeek(true);
  } else if (zenPeeking && !zenHideTimer) {
    zenHideTimer = setTimeout(() => {
      zenHideTimer = null;
      if (document.activeElement?.matches?.("#rail input, #rail select, #nav input, #nav select")) return;
      setZenPeek(false);
    }, 280);
  }
});
document.addEventListener("mouseleave", () => {
  if (p?.designProfile !== "zen" || !p?.collapsed || !zenPeeking) return;
  clearTimeout(zenHideTimer);
  zenHideTimer = setTimeout(() => {
    zenHideTimer = null;
    if (document.activeElement?.matches?.("#rail input, #rail select, #nav input, #nav select")) return;
    setZenPeek(false);
  }, 320);
});
cmd("state").then((x) => render(x));

let startupPaintPromise;
function signalStartupPaint() {
  if (startupPaintPromise) return startupPaintPromise;
  startupPaintPromise = (async () => {
    await Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(link =>
      link.sheet?.href === link.href ? Promise.resolve() : new Promise((resolve, reject) => {
        link.addEventListener("load", resolve, {once:true});
        link.addEventListener("error", () => reject(new Error("Stylesheet failed")), {once:true});
      })));
    await document.fonts.ready;
    await cachedWallRequest;
    const startupBackground = $("appBg")?.style.backgroundImage || "";
    const backgroundUrl = startupBackground.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
    if (backgroundUrl) {
      const image = new Image();
      image.src = backgroundUrl;
      await image.decode().catch(() => {});
    }
    await Promise.allSettled([...document.images].map(image => image.decode()));
    for (const animation of document.getAnimations()) {
      if (animation.effect?.getComputedTiming().iterations !== Infinity) {
        try { animation.finish(); } catch { animation.cancel(); }
      }
    }
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await window.void.startupReady();
  })().catch(() => window.void.startupFailed());
  return startupPaintPromise;
}
