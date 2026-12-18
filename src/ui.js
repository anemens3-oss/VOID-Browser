const $ = (id) => document.getElementById(id),
  cmd = window.void.command;
// The supplied animation is ten seconds long. Show its first three seconds on every launch.
const launch = $("launch"), launchVideo = $("launchVideo");
const finishLaunch = () => { launch.remove(); };
launchVideo.play().catch(finishLaunch);
setTimeout(finishLaunch, 3000);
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
  const control = (op, icon, title, enabled = true) => enabled
    ? btn("player", icon, title, "", m.tabId + "|" + op + "|0")
    : '<button type="button" disabled title="' + esc(title) + '" aria-label="' + esc(title) + '">' + (icons[icon] || "") + '</button>';
  return '<section class="miniPlayer" aria-label="Воспроизведение">' +
    '<div class="miniHead">' +
    (m.artwork ? '<img class="miniArtwork" src="' + esc(m.artwork) + '" alt="Обложка">' : '') +
    (m.icon ? '<img class="miniFavicon" src="' + esc(m.icon) + '" alt="">' : '') +
    '<div><strong>' + esc(mediaLabel(m)) + '</strong><small>' + esc(m.artist || m.source) + '</small></div>' +
    (sources.length > 1 ? btn("mediaSources", "chevron-down", "Выбрать источник", "", "") : "") +
    '</div>' +
    (mediaSourcesOpen && sources.length > 1 ? '<div class="miniSources">' + sources.map(item =>
      '<button data-act="chooseMedia" data-val="' + item.tabId + '" aria-label="Источник: ' + esc(item.title || item.site || item.source) + '" aria-current="' + (item.tabId === m.tabId ? 'true' : 'false') + '">' +
      (item.icon ? '<img src="' + esc(item.icon) + '" alt="">' : '<span class="sourceDot ' + (item.playing ? 'playing' : '') + '"></span>') +
      '<span><strong class="cut">' + esc(item.title || item.site || item.source) + '</strong><small class="cut">' + esc(item.source) + '</small></span></button>'
    ).join('') + '</div>' : '') +
    (m.duration ? '<progress class="miniProgress" value="' + Math.min(m.time || 0, m.duration) + '" max="' + m.duration + '"></progress>' : '') +
    '<div class="miniLive">' + (m.playing ? 'Воспроизведение' : 'Пауза') + (m.duration ? ' · ' + stamp(m.time || 0) + ' / ' + stamp(m.duration) : '') + '</div>' +
    '<div class="miniControls">' + control("prev", "skip-back", "Предыдущая", m.prev) + control("toggle", m.playing ? "pause" : "play", m.playing ? "Пауза" : "Играть") + control("next", "skip-forward", "Следующая", m.next) + '</div></section>';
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
  const live = bar.querySelector(".miniLive");
  if (live && selected)
    live.textContent = (selected.playing ? "Воспроизведение" : "Пауза") +
      (selected.duration ? " · " + stamp(selected.time || 0) + " / " + stamp(selected.duration) : "");
  const progress = bar.querySelector(".miniProgress");
  if (progress && selected) progress.value = Math.min(selected.time || 0, selected.duration);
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
  qr;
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
  ["style", "VOID Studio", "Выберите тему и фон для каждого пространства."],
  [
    "privacy",
    "Приватность",
    "Ctrl+Shift+N открывает вкладку с временным хранилищем.",
  ],
];
function welcome() {
  let l = lessons[step - 1];
  $("welcome").innerHTML =
    "<article>" +
    (step === 0
      ? '<img class="welcomeMark" src="void-mark.png" alt="VOID"><h1 class="welcomeTitle">Привет<br><span>Это браузер<br>все в одном</span></h1><p>Ваш интернет. Ваше пространство.</p>'
      : l
        ? '<img src="guide/' +
          l[0] +
          (p.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches
            ? ".gif"
            : ".png") +
          '"><h2>' +
          step +
          " / 5 · " +
          l[1] +
          "</h2><div>" +
          l[2] +
          "</div>"
        : "<h2>Настройка VOID</h2>" +
          quick() +
          action("import", "Импорт закладок")) +
    "<footer>" +
    (step ? action("prev", "Назад") : "") +
    action("welcome", "Пропустить") +
    action(
      step === 6 ? "welcome" : "nextStep",
      step === 6 ? "Начать пользоваться VOID" : "Далее",
      "",
      "",
      "primary",
    ) +
    "</footer></article>";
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
function tabList() {
  let a = s.tabs
    .filter((x) => x.space === s.space)
    .sort(
      (a, b) =>
        Number(!!b.pin) - Number(!!a.pin) ||
        (a.group || "").localeCompare(b.group || ""),
    );
  let group = "";
  return (
    '<div class="tabs">' +
    a
      .map((x) => {
        const tabIcon = x.loading ? icons["rotate-cw"]
          : !x.url ? '<span class="voidTabIcon"><img src="void-mark.png" alt=""></span>'
          : x.favicon ? '<img class="favicon" alt="" src="' + esc(x.favicon) + '">'
          : x.private ? icons.glasses : icons.globe;
        let g =
          x.group && x.group !== group
            ? '<button type="button" class="group" data-act="toggleGroup" data-val="' + esc(x.group) +
              '" aria-expanded="' + !collapsedGroups.has(x.group) + '" title="Свернуть или развернуть группу">' +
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
          btn("select", "", x.url || "Новая вкладка", x.title || x.url || "Новая вкладка", x.id)
            .replace('<span class="cut">', tabIcon + '<span class="cut">') +
          btn("close", "x", "Закрыть", "", x.id) +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function profileTools(design) {
  if (!design.rail || design.layout === "side") return "";
  const tools = design.rail === "panels"
    ? [["history", "История", "history"], ["bookmarks", "Закладки", "bookmark"], ["downloads", "Загрузки", "download"]]
    : [["spaces", "Пространства", "folder"], ["bookmarks", "Закладки", "bookmark"], ["media", "Медиа", "audio-lines"]];
  return '<div class="profileTools" aria-label="Быстрые панели">' +
    tools.map(([key, title, icon]) => btn("panel", icon, title, "", key)).join("") +
    "</div>" + '<div class="dockFoot">' +
    btn("panel", "palette", "VOID Studio", "", "studio") +
    btn("panel", "settings", "Настройки", "", "settings") + '</div>';
}
function toolbarButton(key) {
  const buttons = {
    bookmark: ["bookmark", "star", "Закладка"],
    media: ["panel", "audio-lines", "Media Center", "media"],
    private: ["private", "glasses", "Инкогнито"],
    downloads: ["panel", "download", "Загрузки", "downloads"],
    store: ["panel", "puzzle", "VOID Store", "store"],
    profile: ["panel", "user-round", "Профиль", "profile"],
    menu: ["panel", "ellipsis", "Меню", "menu"],
  };
  const [action, icon, title, value = ""] = buttons[key];
  return btn(action, icon, title, "", value);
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
  document.body.className = [
    s.dark ? "dark" : "",
    side ? "vertical" : "horizontal",
    "profile-" + p.designProfile,
    sp.style,
    mini ? "compact" : "",
    p.designProfile === "zen" && p.collapsed ? "zenCompact" : "",
    p.designProfile === "zen" && t.url && !s.panel && !t.error ? "zenWeb" : "",
    p.motion ? "" : "still",
    s.material === "Acrylic" ? "acrylic" : "",
    t.private ? "stealth" : "",
  ].join(" ");
  let css = {
    "--tint": p.tint,
    "--side": (p.designProfile === "zen" ? (p.collapsed ? 0 : Math.min(p.width, 188)) : (mini ? 56 : p.width)) + "px",
    "--density": p.density + "px",
    "--r": p.radius + "px",
    "--accent": p.accent,
    "--alpha": p.alpha + "%",
    "--fs": p.font + "px",
    "--blur": p.blur + "px",
    "--opacity": (100 - p.dim) / 100,
    "--custom-bg": p.customBg,
    "--custom-bar": p.customBar,
    "--custom-card": p.customCard,
    "--custom-ink": p.customInk,
    "--custom-line": p.customLine,
    "--custom-accent": p.customAccent,
  };
  for (let k in css) document.body.style.setProperty(k, css[k]);
  $("welcome").hidden = s.welcomed;
  if (!s.welcomed) {
    if (!$("welcome").innerHTML || force) welcome();
    return;
  }
  $("welcome").innerHTML = "";
  let logo =
    '<button class="logo" data-act="' + (p.designProfile === "zen" ? "panel" : "home") + '"' + (p.designProfile === "zen" ? ' data-val="menu" aria-label="Меню"' : "") + '><img src="void-mark.png" alt="VOID">' +
    (mini ? "" : "VOID" + (t.private ? '<small class="stealthBadge">STEALTH</small>' : "")) +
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
          : miniPlayer() + '<div class="railFoot">' +
            btn("panel", "audio-lines", "Media Center", "", "media") +
            btn("panel", "history", "История", "", "history") +
            btn("panel", "bookmark", "Закладки", "", "bookmarks") +
            btn("panel", "palette", "VOID Studio", "", "studio") +
            btn("panel", "settings", "Настройки", "", "settings") +
            "</div>")
      : btn("panel", "chevron-down", "Поиск по вкладкам", "", "tabs") +
        tabList() +
        btn("new", "plus", "Новая вкладка") +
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
      if (previous !== t.id)
        bar
          .querySelector(".active")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
  updateMiniPlayer(side, mini, bar);
  let n = $("nav");
  let mode = side && !mini ? "side" : "top";
  if (n.dataset.mode !== mode + ":" + p.designProfile) {
    n.dataset.mode = mode + ":" + p.designProfile;
    n.innerHTML =
      (mode === "top"
        ? arrows
        : btn("panel", "list-filter", "Поиск по вкладкам", "", "tabs")) +
      (design.menu === "privacy" ? btn("panel", "shield", "Privacy Center", "", "privacy") : "") +
      '<form><span id="security" class="flex"></span><input id="address" placeholder="' + (p.designProfile === "zen" ? "Search..." : "Поиск или адрес") + '" spellcheck="false" autocomplete="off" aria-controls="suggest"><div id="suggest" class="suggestBox" role="listbox" hidden></div></form>' +
      (profileToolbar[p.designProfile] || profileToolbar.void).map(toolbarButton).join("");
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
  n.querySelector("[data-act=bookmark]").classList.toggle(
    "on",
    s.bookmarks.some((x) => x.url === t.url),
  );
  let key = [
    s.panel === "media" ? JSON.stringify(s.media) : "",
    JSON.stringify(s.extensions),
    s.favorites.join(),
    s.panel === "tabs" ? JSON.stringify(s.tabs) : "",
    s.panel === "spaces" ? JSON.stringify(s.spaces) : "",
    s.panel === "privacy" ? s.blocked : "",
    !s.panel && !t.url ? s.downloads[0]?.id : "",
    s.panel,
    t.id,
    t.url,
    t.error,
    s.space,
    s.split,
    s.bookmarks.length,
    s.history.length,
    sp.wall,
    sp.style,
    JSON.stringify(p),
    s.allowed.length,
  ].join("|");
  if (force || key !== $("surface").dataset.key || s.panel === "downloads") {
    let y = $("surface").scrollTop,
      old = $("surface").dataset.panel;
    const samePanel = old === s.panel;
    const controlScroll = samePanel ? $("surface").querySelector(".control")?.scrollTop : 0;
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
          : startPage();
    arrangeHome(design);
    filterTiles();
    if ($("metrics")) updateMetrics();
    $("surface").scrollTop = samePanel ? y : 0;
    if (samePanel) {
      const control = $("surface").querySelector(".control");
      const sections = $("surface").querySelector(".sections");
      if (control) control.scrollTop = controlScroll || 0;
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
    if ($("wall")) {
      let el = $("wall");
      if (sp.wall?.startsWith("wall-"))
        cmd("wallData").then(
          (url) => (el.style.backgroundImage = 'url("' + url + '")'),
        );
    }
    if ($("weather")) weatherNow();
    if ($("filter") || $("find")) ($("filter") || $("find")).focus();
    if ($("reader"))
      $("reader").textContent = article?.text || "Текст статьи не найден";
    tick();
  }
  if (previous !== t.id && !t.url && !s.panel) $("address").focus();
  previous = t.id;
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
  if (!p.weatherCity) { el.textContent = "Укажите город в VOID Studio"; return; }
  el.textContent = "Проверяем погоду…";
  const result = await cmd("weather");
  if (!el.isConnected) return;
  if (!result || result.error) { el.textContent = result?.error || "Погода недоступна. Проверьте соединение."; return; }
  const unit = p.weatherUnit === "F" ? "°F" : "°C";
  const icon = result.code === 0 ? "sun" : result.code <= 3 ? "cloud-sun" : result.code <= 48 ? "cloud-fog" : result.code <= 82 ? "cloud-rain" : result.code <= 86 ? "cloud-snow" : "cloud-lightning";
  el.innerHTML = '<strong>' + icons[icon] + esc(result.city) + ' · ' + esc(result.temperature) + unit + '</strong><span>' + esc(result.description) + (result.stale ? ' · сохранённые данные' : '') + '</span><small>Ощущается ' + esc(result.feels) + unit + ' · Влажность ' + esc(result.humidity) + '% · Ветер ' + esc(result.wind) + ' км/ч</small>' + (p.widgetSize === "expanded" ? '<small>Ближайшие часы: ' + result.forecast.map(x => esc(x) + unit).join(' · ') + '</small>' : '');
}
setInterval(() => {
  if (!document.hidden && $("time")) tick();
}, 30000);
function rows(a, del = false) {
  return (
    a
      .map(
        (x) =>
          '<div class="row">' +
          btn("go", "globe", x.url, x.title || x.url, x.url, "grow") +
          (del ? btn("remove", "trash-2", "Удалить", "", x.url) : "") +
          "</div>",
      )
      .join("") || '<p class="muted">Список пуст</p>'
  );
}

function panels() {
  let title = {
    media: "Media Center",
    menu: "VOID",
    studio: "VOID Studio",
    tabs: "Вкладки",
    spaces: "Пространства",
    privacy: "Privacy Center",
    downloads: "Загрузки",
    bookmarks: "Закладки",
    history: "История",
    group: "Группа",
    find: "Поиск на странице",
    reader: article?.title || "Чтение",
    qr: "QR-код",
    settings: "Основные",
    store: "VOID Store",
    walls: "Wallpapers",
    profile: "Профиль",
    keys: "Сочетания клавиш",
  }[s.panel];
  let body = "";
  switch (s.panel) {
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
    case "perf":
      body =
        '<div id="metrics"></div>' +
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
          ["studio", "VOID Studio", "palette"],
          ["walls", "Обои", "image"],
          ["store", "VOID Store", "puzzle"],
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
      let labels = {
        address: "Адресная строка",
        new: "Новая вкладка",
        close: "Закрыть вкладку",
        reload: "Обновить",
        find: "Поиск на странице",
        downloads: "Загрузки",
        history: "История",
        bookmark: "Закладка",
        private: "Инкогнито",
        undo: "Вернуть закрытую вкладку",
        tabs: "Поиск по вкладкам",
        studio: "VOID Studio",
        next: "Следующая вкладка",
      };
      body =
        field("smooth", "Плавное колесо") +
        field("scrollMs", "Длительность, мс", [50, 450]) +
        field("scrollPower", "Интенсивность, %", [40, 180]) +
        field("gestures", "ПКМ влево и вправо на панелях — назад и вперёд") +
        '<p>Выберите поле и нажмите Ctrl с буквой, цифрой, запятой или Tab. Можно добавить Shift.</p><div id="keyError" role="status"></div>' +
        Object.entries(labels)
          .map(
            ([id, label]) =>
              '<label class="row"><span>' +
              label +
              '</span><input readonly data-bind="' +
              id +
              '" value="' +
              p.keys[id]
                .replace("Key", "")
                .replace("Digit", "")
                .replace("Comma", ",") +
              '"></label>',
          )
          .join("") +
        action("resetKeys", "По умолчанию");
      break;
    }
    case "studio":
      body =
        modeControl() +
        field("theme", "Режим", ["system", "light", "dark"]) +
        field("style", "Тема", styles) +
        (s.spaces[s.space].style === "Custom" ? '<h3>Своя палитра</h3>' + field("customBg", "Фон") + field("customBar", "Панели") + field("customCard", "Контролы") + field("customInk", "Текст") + field("customLine", "Границы") + field("customAccent", "Акцент") : "") +
        field("glass", "Windows Glass · " + s.material) +
        field("tint", "Оттенок") +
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
        field("alpha", "Непрозрачность Glass", [45, 100]) +
        '<h3>Фон пространства</h3><div class="flex">' +
        action("wall", "Выбрать файл") +
        action("noWall", "Убрать") +
        "</div>" +
        field("blur", "Размытие", [0, 30]) +
        field("dim", "Затемнение", [0, 95]) +
        field("fit", "Масштаб", ["cover", "contain", "auto"]) +
        "<h3>Стартовая страница</h3>" +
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
    case "settings":
      body =
        field("start", "Начальная страница") +
        field("restore", "Восстанавливать вкладки") +
        '<div class="actionRow">' + action("tutorial", "Обучение") +
        panel("studio", "Внешний вид", "palette") + '</div>';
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
        action("reset", "Сбросить параметры") +
        action("backup", "Сохранить без вкладок") +
        action("backupTabs", "Сохранить с вкладками") +
        action("restore", "Восстановить") +
        "";
      break;
    case "privacy":
      body =
        '<div id="siteInfo"></div>' +
        field("tracking", "Блокировать известные домены трекеров") +
        field("cookies", "Разрешить HTTP cookies") +
        "<p>За этот запуск заблокировано запросов в обычных вкладках — " +
        s.blocked +
        "</p><h3>Разрешения до выхода</h3>" +
        (s.allowed
          .map((x) => action("revoke", "Отозвать · " + x, "", x))
          .join("") || "Нет разрешений") +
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
        '">' +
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
    case "downloads":
      body =
        action("folder", s.folder || "Папка загрузок", "folder") +
        s.downloads
          .map((d) => {
            let a = (op, l) => action("dl", l, "", d.id + " " + op);
            return (
              '<div class="row"><span class="cut">' +
              esc(d.name) +
              "<br><small>" +
              esc(
                {
                  completed: "Завершено",
                  cancelled: "Отменено",
                  interrupted: "Прервано",
                }[d.status] || d.status,
              ) +
              " · " +
              d.bytes +
              " / " +
              (d.total > 0 ? d.total : "?") +
              " Б " +
              (d.speed && !d.path ? Math.round(d.speed / 1024) + " КБ/с" : "") +
              "</small></span>" +
              (d.path
                ? a("show", "Папка")
                : ["cancelled", "interrupted"].includes(d.status)
                  ? a("retry", "Повторить")
                  : a("pause", d.paused ? "Продолжить" : "Пауза")) +
              a("remove", "Удалить") +
              "</div>"
            );
          })
          .join("");
      break;
    case "history":
      body = action("clearHistory", "Очистить") + rows(s.history);
      break;
    case "bookmarks":
      body =
        '<div class="actionRow">' + action("import", "Импорт HTML") +
        action("export", "Экспорт HTML") + '</div>' +
        rows(s.bookmarks, true);
      break;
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
      body = '<img src="' + esc(qr) + '">';
      break;
  }
  if (sections.some((x) => x[0] === s.panel) || s.panel === "amo")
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
  if (a === "metrics") return updateMetrics();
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
    return cmd("browserMenu", { x:r.left, y:r.bottom + 3 });
  }
  if (a === "panel" && v === "media") {
    const r = b.getBoundingClientRect();
    return cmd("mediaMenu", { x:r.x, y:r.y, height:r.height });
  }
  if (a === "panel" && b.closest("#nav,#rail,#strip,#dock") && ["history","bookmarks","downloads","tabs","studio","settings","profile","store"].includes(v)) {
    const r = b.getBoundingClientRect();
    return cmd("quickPanel", {name:v, x:r.x, y:r.y, height:r.height});
  }
  if (a === "suggestion") { closeSuggest(); $("address").value = v; cmd("go", v); return; }
  if (a === "mediaSources") { mediaSourcesOpen = !mediaSourcesOpen; render(s); return; }
  if (a === "chooseMedia") { selectedMediaId = +v; mediaSourcesOpen = false; render(s); return; }
  if (a === "hideMedia") { hiddenMedia.add(+v); $("rail")._key = null; render(s, true); return; }
  if (a === "player") {
    let [id, op, value] = v.split("|");
    return cmd("mediaAction", { id: +id, op, value: +value });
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
  if (a === "extImport") {
    try { await cmd("addon", { op: "import" }); }
    catch (error) { alert(error.message || String(error)); }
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
  if (a === "nextStep" || a === "prev") {
    step += a === "prev" ? -1 : 1;
    welcome();
    return;
  }
  if (a === "tutorial") step = 0;
  if (a === "collapse") return cmd("prefs", { collapsed: !p.collapsed });
  if (a === "backupTabs") return cmd("backup", true);
  if (a === "backup") return cmd("backup", false);
  if (a === "import") {
    let raw = await cmd("import");
    if (!raw) return;
    let doc = new DOMParser().parseFromString(raw, "text/html");
    let links = [...doc.querySelectorAll("a[href]")]
      .filter((a) => /^https?:\/\//i.test(a.getAttribute("href")))
      .map((a) => ({ url: a.href, title: a.textContent }));
    await cmd("merge", links);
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
    qr = await cmd("qr");
    return cmd("panel", "qr");
  }
  if (a === "dl") {
    let [id, op] = v.split(" ");
    return cmd("download", { id: +id, op });
  }
  if (a === "group") {
    await cmd("group", { id: t.id, name: $("name").value });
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
  const id = e.target.dataset.bind;
  if (
    !id ||
    !e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    !/^(Key[A-Z]|Digit[0-9]|Comma|Tab)$/.test(e.code)
  )
    return;
  e.preventDefault();
  let key = "Ctrl+" + (e.shiftKey ? "Shift+" : "") + e.code;
  if (Object.values(p.keys).includes(key)) {
    $("keyError").textContent = "Сочетание уже используется";
    return;
  }
  cmd("prefs", { keys: { ...p.keys, [id]: key } });
};
document.onchange = (e) => {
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
          : el.type === "range"
            ? +el.value
            : el.value,
    });
  else if (el.id === "spaces") cmd("space", +el.value);
};
document.onsubmit = (e) => {
  e.preventDefault();
  let i = e.target.querySelector("input");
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
  if (e.target.type === "range") {
    const r = e.target;
    r.style.setProperty("--fill", (100 * (r.value - r.min) / (r.max - r.min)) + "%");
    const output = r.nextElementSibling;
    if (output?.classList.contains("rangeValue")) output.value = r.value;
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
  if (e.target.id === "filter")
    for (let x of document.querySelectorAll("[data-text]"))
      x.hidden = !x.dataset.text
        .toLowerCase()
        .includes(e.target.value.toLowerCase());
  if (e.target.id === "address") suggestNow(e.target.value);
};
const tab = (e) => Number(e.target.closest("[data-tab]")?.dataset.tab);
document.oncontextmenu = (e) => {
  if (tab(e)) {
    e.preventDefault();
    cmd("context", tab(e));
  }
};
document.ondragstart = (e) => (drag = tab(e));
document.ondragover = (e) => {
  if (tab(e)) e.preventDefault();
};
document.ondrop = (e) => {
  e.preventDefault();
  if (drag && tab(e)) cmd("move", [drag, tab(e)]);
  drag = null;
};
window.void.onFocus(() => {
  $("address")?.focus();
  $("address")?.select();
});
window.void.onState((x) => {
  if (!s && (!x.history || !x.bookmarks)) return;
  render({ ...s, ...x });
});
cmd("state").then((x) => render(x));
