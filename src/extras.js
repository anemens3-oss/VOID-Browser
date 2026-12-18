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
  const list = s.extensions;
  if (detail && !art) {
    let x = list.find((x) => x.id === detail);
    return (
      action("detail", "Каталог", "arrow-left") +
      "<h2>" +
      esc(x.name) +
      '</h2>' + (x.custom ? '' : '<img class="preview" alt="Пример действия" src="samples/' + x.id + '.png">') + '<p>' +
      esc(x.desc) +
      "</p><p>VOID · " +
      esc(x.version) +
      (x.custom ? ' · Локальное расширение Chromium' : ' · Встроенный пакет MV3') + '</p><p>Доступ определяется разрешениями в манифесте. Доступность API зависит от Electron.</p><div class="flex">' +
      (x.installed
        ? action(
            "ext",
            x.enabled ? "Отключить" : x.update ? "Обновить" : "Включить",
            "",
            x.enabled ? "disable" : x.update ? "update" : "enable",
          ) +
          action("ext", "Удалить", "", "remove") +
          (x.enabled && !x.custom ? action("ext", "Настройки", "settings", "options") : "")
        : action("ext", "Установить", "plus", "install", "primary")) +
      "</div><p>Перезагрузите открытые страницы после изменения.</p>"
    );
  }
  let cats = ["", ...new Set(list.map((x) => x.cat)), "Установлены"];
  return (
    '<div class="flex"><input type="search" aria-label="Поиск по каталогу" id="catalogQuery" value="' +
    esc(query) +
    '" placeholder="Поиск"><select aria-label="Категория" id="category">' +
    cats
      .map(
        (x) =>
          '<option value="' +
          esc(x) +
          '" ' +
          (category === x ? "selected" : "") +
          ">" +
          (x || "Все категории") +
          "</option>",
      )
      .join("") +
    "</select></div><div class=\"actionRow\">" + action("extImport", "Установить из папки", "plus") + "</div>" +
    "<h3>Расширения</h3>" +
    '<div class="gallery">' +
    list
      .map(
        (x) =>
          '<div class="tile" data-cat="' +
          esc(x.cat) +
          '" data-extra="' +
          x.installed +
          '" data-q="' +
          esc(x.name.toLowerCase()) +
          '"><button data-act="' +
          "detail" +
          '" data-val="' +
          "" +
          esc(x.id) +
          '" class="tileBtn"><img alt="" src="' +
          (x.custom ? "void-mark.png" : "samples/" + x.id + ".png") +
          '"><strong>' +
          esc(x.name) +
          "</strong><small>" +
          esc(x.installed ? (x.enabled ? "Включено" : "Выключено") : x.desc) +
          "</small></button>" +
          "</div>",
      )
      .join("") +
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
          "VOID " + m,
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
  const sp = s.spaces[s.space],
    bg = sp.wall || "",
    art = bg.startsWith("art-");
  return (
    '<div id="wall" class="wall" style="background-size:' +
    p.fit +
    ";background-position:" +
    p.position +
    ";" +
    (art
      ? "background-image:url(photos/" + catalog[Number(bg.slice(4))].file + ")"
      : bg.startsWith("#")
        ? "background-color:" + bg
        : "") +
    '"></div><div class="home ' +
    (bg ? "illustrated" : "") +
    '">' +
    '<div class="profileHomeLabel" aria-hidden="true">' + (p.designProfile === "zen" ? "Zen" : "VOID") + '</div>' +
    (!sideDesignProfile(p) ? '<div class="word brandWord" aria-label="VOID">VOID</div>' : "") +
    '<div class="widgets ' + esc(p.widgetSize) + ' ' + esc(p.widgetOrder) + '">' +
    (p.clock ? '<div class="clockWidget"><time id="time"></time>' + (p.date ? '<div class="date" id="date"></div>' : '') + '</div>' : '') +
    (p.weather && !t.private ? '<div class="weatherWidget" id="weather" aria-live="polite"></div>' : '') +
    '</div>' +
    '<form class="search box">' +
    icons.search +
    '<input aria-label="Поиск в интернете" autocomplete="off" placeholder="' +
    (t.private
      ? "Инкогнито · " + p.secret
      : p.designProfile === "zen" ? "Search with " + p.engine + " or enter address" : "Поиск в " + p.engine + " или адрес сайта") +
    '"><button aria-label="Перейти">' +
    icons["arrow-right"] +
    "</button></form>" +
    (t.private
      ? "<p>История этой вкладки не сохраняется</p>"
      : (p.links
          ? '<div class="shortcuts">' +
            [
              ...s.bookmarks.slice(0, 4),
              { title: "Wikipedia", url: "https://www.wikipedia.org" },
              { title: "GitHub", url: "https://github.com" },
            ]
              .filter(
                (link, i, list) =>
                  list.findIndex(
                    (x) => new URL(x.url).href === new URL(link.url).href,
                  ) === i,
              )
              .map(
                (x) =>
                  '<button data-act="go" data-val="' +
                  esc(x.url) +
                  '"><b>' +
                  esc((x.title || x.url)[0].toUpperCase()) +
                  '</b><span class="cut">' +
                  esc(x.title) +
                  "</span></button>",
              )
              .join("") +
            btn("panel", "bookmark", "Закладки", "Закладки", "bookmarks") +
            "</div>"
          : "") +
        (p.recent && s.history.length
          ? '<div class="recent">Недавно открыты' +
            rows(s.history.slice(0, 3)) +
            "</div>"
          : "") +
        (p.downloads && s.downloads.length
          ? panel("downloads", s.downloads[0].name, "download")
          : "")) +
    "</div>" +
    btn("panel", "image", "Обои", "Обои", "walls", "customize")
  );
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
