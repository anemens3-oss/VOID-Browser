let searchTimer,
  seq = 0, suggestIndex = -1;
const resultCache = new Map();
function closeSuggest() {
  const el = $("suggest");
  if (!el) return;
  el.hidden = true;
  el.innerHTML = "";
  suggestIndex = -1;
  $("nav")?.classList.remove("suggesting");
  cmd("suggestPopup", 0);
}
function suggestNow(q) {
  clearTimeout(searchTimer);
  const n = ++seq;
  const el = $("suggest");
  q = q.trim();
  if (!p.suggest || t.private || !q) { closeSuggest(); return; }
  const term = q.toLocaleLowerCase();
  const entries = [{value:q, title:'Искать «' + q + '»', detail:p.engine, icon:'search'}];
  const urls = new Set();
  for (const [a, icon] of [[s.tabs,"panels-top-left"], [s.bookmarks,"bookmark"], [s.history,"history"]]) {
    for (const x of a) {
      if (!x.private && x.url && (x.url + " " + x.title).toLocaleLowerCase().includes(term) && !urls.has(x.url)) {
        urls.add(x.url);
        entries.push({value:x.url,title:x.title || new URL(x.url).hostname,detail:x.url,icon});
      }
      if (urls.size >= 7) break;
    }
    if (urls.size >= 7) break;
  }
  const draw = (extra) => {
    if (seq !== n || !el.isConnected) return;
    const list = [...entries, ...extra.slice(0, Math.max(0, 8 - entries.length)).map(x=>({value:x,title:x,detail:'Предложение поиска',icon:'search'}))].slice(0,8);
    el.innerHTML = list.map((x,i) => '<button type="button" class="suggestRow" data-act="suggestion" data-val="' + esc(x.value) + '" data-index="' + i + '">' + (icons[x.icon] || icons.search) + '<span><strong>' + esc(x.title) + '</strong><small>' + esc(x.detail) + '</small></span></button>').join("");
    el.hidden = false;
    $("nav").classList.add("suggesting");
    const h = Math.min(380, list.length * 52 + 14);
    $("nav").style.setProperty("--suggest-height", h + "px");
    cmd("suggestPopup", h);
    suggestIndex = -1;
  };
  draw([]);
  if (!q || !p.network || q.includes(".") || q.includes("/") || q.includes("@"))
    return;
  searchTimer = setTimeout(async () => {
    let r = resultCache.get(q) || (await cmd("suggest", q));
    if (seq !== n || !r || t.private) return;
    if (resultCache.size > 25)
      resultCache.delete(resultCache.keys().next().value);
    resultCache.set(q, r);
    draw(r);
  }, 220);
}
const stamp = (x) =>
  Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
function players() {
  return (
    s.media
      .map((m) => {
        let b = (op, i, title, v = "") =>
          btn("player", i, title, i ? "" : title, m.tabId + "|" + op + "|" + v);
        return (
          '<article class="player"><div class="flex">' +
          (m.artwork || m.icon ? '<img class="mediaArtwork" alt="" src="' + esc(m.artwork || m.icon) + '">' : "") +
          btn("select", "", m.source, m.source, m.tabId, "grow") +
          b(
            "mute",
            m.muted ? "volume-x" : "volume-2",
            m.muted ? "Включить звук" : "Выключить звук",
          ) +
          "</div><strong>" +
          esc(m.title || m.site || m.source) +
          "</strong><div>" +
          esc(m.artist || "") +
          "</div><small>" +
          (m.playing ? "Играет" : "Пауза") +
          " · " +
          stamp(m.time) +
          (m.duration ? " / " + stamp(m.duration) : "") +
          "</small>" +
          (m.duration
            ? '<progress max="' +
              m.duration +
              '" value="' +
              m.time +
              '"></progress>'
            : "") +
          '<div class="flex">' +
          (m.prev ? b("prev", "skip-back", "Предыдущая") : "") +
          (m.duration ? b("seek", "", "−10 с", m.time - 10) : "") +
          b(
            "toggle",
            m.playing ? "pause" : "play",
            m.playing ? "Пауза" : "Играть",
          ) +
          (m.duration ? b("seek", "", "+10 с", m.time + 10) : "") +
          (m.next ? b("next", "skip-forward", "Следующая") : "") +
          b("solo", "", "Звук только здесь") +
          "</div></article>"
        );
      })
      .join("") || "<p>Запустите видео или аудио в одной из вкладок.</p>"
  );
}

const sections = [
  ["studio", "Appearance", "palette", "appearance внешний вид blur glass zen classic обои шрифт тема режимы splash"],
  ["tabPrefs", "Tabs", "layers", "tabs вкладки вертикальные закреплённые группы плавающие скругление компактные прокрутка сон память"],
  ["bookmarks", "Bookmarks", "bookmark", "bookmarks закладки панель автоскрытие папки выравнивание иконки край"],
  ["spaces", "Workspace", "folder", "workspace пространства группы работа личное"],
  ["downloads", "Downloads", "download", "downloads загрузки файлы папка звук дубликаты параллельно менеджер"],
  ["webtools", "Web Tools", "zap", "web tools инструменты тёмная тема защита зрения видео pip суперперетаскивание drag автокопирование css js"],
  ["store", "Extensions", "puzzle", "extensions расширения xpi crx mozilla chrome web store mv2 mv3"],
  ["ai", "P · A · E · S AI", "sparkles", "ai ии ассистент openai claude gemini ollama deepseek youtube ключ api"],
  ["perf", "Performance", "cpu", "performance производительность память ram gpu cpu gx сон вкладок"],
  ["privacy", "Privacy & Security", "shield-check", "privacy security приватность безопасность adblock реклама трекеры cookie камера микрофон https popups"],
  ["advanced", "Advanced", "settings", "advanced дополнительно клавиши hotkeys boss key chromium flags directwrite сброс"],
  ["sync", "Sync", "rotate-cw", "sync синхронизация резервная копия backup restore импорт экспорт html json"],
];
function detectSettingConflicts() {
  const issues = [];
  if (typeof p === "undefined" || !p) return issues;
  const exts = (typeof s !== "undefined" && Array.isArray(s?.extensions)) ? s.extensions : [];
  if (p.siteDarkMode && exts.some((x) => x.enabled && /darkmode|dark reader/i.test(x.id + " " + x.name))) {
    issues.push("Встроенная тёмная тема сайтов и расширение Dark Mode включены одновременно — возможна двойная инверсия.");
  }
  if (p.glass && p.alpha === 0 && p.highContrast) {
    issues.push("Высокий контраст включён при нулевой непрозрачности стекла (alpha = 0%).");
  }
  if (p.userScriptsEnabled && p.presetProfile === "privacy") {
    issues.push("User Scripts разрешены при профиле «Privacy» — запускайте только проверенные скрипты.");
  }
  if (p.tabRightClickClose && p.gestures) {
    issues.push("«Закрытие вкладки ПКМ» может конфликтовать с контекстным меню или жестами на панели.");
  }
  const keyVals = Object.values(p.keys || {}).filter(Boolean);
  if (keyVals.length !== new Set(keyVals).size) {
    issues.push("Обнаружен конфликт горячих клавиш — две команды назначены на одно сочетание.");
  }
  return issues;
}
function control(title, body) {
  const dp = typeof currentDesignProfile === "function" ? currentDesignProfile(p) : { name: "P · A · E · S", brandLogo: "branding/paes-mark.svg" };
  const presets = [
    ["minimal", "Minimal"],
    ["productivity", "Productivity"],
    ["privacy", "Privacy"],
    ["developer", "Developer"],
    ["custom", "Custom"],
  ];
  const conflicts = detectSettingConflicts();
  const labelRu = {
    studio: "Внешний вид", tabPrefs: "Вкладки", bookmarks: "Закладки", spaces: "Пространства",
    downloads: "Загрузки", webtools: "Веб-инструменты", store: "Расширения", ai: "AI HUB",
    perf: "Производительность", privacy: "Приватность", advanced: "Дополнительно", sync: "Синхронизация",
  };
  const isEn = typeof p !== "undefined" && p?.language === "en";
  return (
    '<div class="control"><section class="sections">' +
    '<div style="display:flex;align-items:center;gap:8px;padding:4px 10px 10px">' +
    '<img src="' + esc(dp.brandLogo || "branding/paes-mark.svg") + '" alt="" style="width:20px;height:20px;object-fit:contain">' +
    '<b style="padding:0">' + esc(dp.name) + '</b></div>' +
    '<input type="search" id="settingsSearch" aria-label="Поиск по настройкам" placeholder="' + (typeof tr === "function" ? tr("findSettings") : "Найти настройку") + '">' +
    sections
      .map(([key, label, icon, tags]) => {
        const text = isEn ? label : (labelRu[key] || label);
        const on = s.panel === key || (key === "privacy" && ["adblock", "security"].includes(s.panel)) || (key === "advanced" && ["keys", "language", "accessibility", "search", "startup", "settings"].includes(s.panel)) || (key === "sync" && s.panel === "import");
        return '<div data-keywords="' +
          (label + " " + text + " " + tags).toLowerCase() +
          '">' +
          action("panel", text, icon, key, on ? "on" : "") +
          "</div>";
      })
      .join("") +
    '</section><div class="wrap"><div class="flex"><h2 class="grow">' +
    esc(title) +
    "</h2>" +
    btn("panel", "ellipsis", "Меню", "", "menu") +
    btn("panel", "x", typeof tr === "function" ? tr("close") : "Закрыть") +
    "</div>" +
    '<div class="presetStrip" aria-label="Профили конфигурации">' +
    presets.map(([id, label]) =>
      '<button type="button" class="presetChip' + ((p.presetProfile || "custom") === id ? " on" : "") + '" data-act="applyPreset" data-val="' + id + '">' + label + '</button>'
    ).join("") +
    '</div>' +
    (conflicts.length
      ? '<div class="conflictBanner" role="status"><strong>' + (icons["triangle-alert"] || "") + ' Проверка конфликтов:</strong> ' + conflicts.map(esc).join(" · ") + '</div>'
      : "") +
    body +
    "</div></div>"
  );
}
function photoShelf() {
  return (
    '<h3>Конструктор градиентных обоев</h3>' +
    (typeof renderGradientEditor === "function" ? renderGradientEditor() : "") +
    '<h3>Фотографии и обои</h3>' +
    '<div class="flex"><input type="search" id="catalogQuery" placeholder="Поиск" aria-label="Поиск обоев" value="' +
    esc(query) +
    '"><select id="category" aria-label="Категория"><option value="">Все категории</option>' +
    options(
      [...new Set(catalog.map((x) => x.cat)), "Избранное", "Недавние"],
      category,
    ) +
    '</select><select id="colors" aria-label="Цвет"><option value="">Все цвета</option>' +
    options(["Синий", "Зелёный", "Тёплый", "Серый"], colorFilter) +
    '</select></div><div class="flex tools">' +
    action("wall", "Свои обои", "image") +
    action("random", "Случайные", "shuffle") +
    action("noWall", "Без обоев") +
    '<input id="solid" type="color" aria-label="Цвет фона">' +
    panel("studio", "Эффекты", "palette") +
    '</div><div class="gallery">' +
    catalog
      .map(
        (x) =>
          '<div class="tile" data-color="' +
          x.color +
          '" data-recent="' +
          s.recentWalls.includes(x.id) +
          '" data-q="' +
          esc(
            (
              x.name +
              " " +
              x.title +
              " " +
              x.author +
              " " +
              x.cat
            ).toLowerCase(),
          ) +
          '" data-extra="' +
          s.favorites.includes(x.id) +
          '" data-cat="' +
          x.cat +
          '"><button class="tileBtn" data-act="background" data-val="art-' +
          x.id +
          '"><img loading="lazy" src="photos/' +
          x.file +
          '" alt=""><strong>' +
          esc(x.name) +
          "</strong><small>" +
          esc(x.author) +
          " · " +
          esc(x.license) +
          "</small></button>" +
          btn(
            "favorite",
            "heart",
            "В избранное",
            "",
            x.id,
            s.favorites.includes(x.id) ? "fav on" : "fav",
          ) +
          btn(
            "previewWall",
            "search",
            "Предпросмотр",
            "",
            x.id,
            "previewWall",
          ) +
          "</div>",
      )
      .join("") +
    '</div><p id="none" hidden>Ничего не найдено</p>'
  );
}
let colorFilter = "";
function exploreAmo() {
  const popular = ["uBlock Origin", "AdGuard AdBlocker", "Dark Reader", "SponsorBlock", "Bitwarden", "Privacy Badger", "ClearURLs", "Tampermonkey", "Enhancer for YouTube", "Violentmonkey"];
  return (
    '<div class="adblockHero"><div><strong>Каталог расширений Mozilla (addons.mozilla.org)</strong><br><small style="color:var(--muted)">Текущий движок Windows — Electron/Chromium. Подписанные пакеты Firefox <code>.xpi</code> требуют движка Gecko (Android APK использует GeckoView и поддерживает AMO напрямую). В Windows доступны встроенный AdBlock (Ghostery/EasyList) и распакованные Chromium-расширения MV2/MV3.</small></div></div>' +
    '<form id="amoForm" class="flex"><input aria-label="Поиск Mozilla" type="search" placeholder="Название дополнения"><button class="btn">Искать на AMO</button></form>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">' +
    popular.map((n) => '<button type="button" class="btn" style="font-size:11.5px;padding:4px 10px" data-act="amoQuick" data-val="' + esc(n) + '">' + esc(n) + '</button>').join("") +
    '</div>' +
    '<select id="amoCat" aria-label="Тематика"><option value="">По теме</option>' +
    options(
      [
        "Ad Blocking",
        "VPN & Privacy",
        "Security",
        "Password Managers",
        "Productivity",
        "Developer Tools",
        "Downloads",
        "Appearance",
        "Media",
        "Translation",
        "AI Tools",
        "Shopping",
        "Utilities",
      ],
      "",
    ) +
    '</select><div id="amoResults"></div>'
  );
}
async function amo(q) {
  const el = $("amoResults");
  el.textContent = "Поиск на addons.mozilla.org…";
  const id = (el.dataset.req = String(performance.now()));
  let list = await cmd("amo", q);
  if (!el.isConnected || id !== el.dataset.req) return;
  el.innerHTML = !list
    ? "Сервис недоступен"
    : list
        .map(
          (x) =>
            '<article class="player"><strong>' +
            esc(x.name) +
            "</strong><p>" +
            esc(x.desc) +
            "</p><small>" +
            esc(
              x.author +
                " · " +
                x.version +
                " · " +
                x.date +
                " · ★ " +
                x.stars +
                " (" +
                x.reviews +
                ")",
            ) +
            "</small><p>" +
            (x.android
              ? "Заявлена поддержка Firefox Android"
              : "Поддержка Android не заявлена") +
            "</p><details><summary>Разрешения</summary>" +
            esc(x.permissions.join(", ")) +
            "</details>" +
            '<p class="muted">Windows: XPI недоступен в текущем движке. Android: установку поддерживаемых дополнений выполняйте в каталоге внутри приложения.</p>' +
            "</article>",
        )
        .join("") || "Ничего не найдено";
}
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === "KeyP") {
    e.preventDefault();
    cmd("panel", "commands");
  }
  if (e.key === "Enter" && e.target.id === "settingsSearch")
    document.querySelector("[data-keywords]:not([hidden]) button")?.click();
});
let wheelFrame, lastPane, goal, gesture;
document.addEventListener(
  "wheel",
  (e) => {
    if (
      !p?.smooth || p.ecoMode || p.gameMode || p.reducedMotion ||
      !p.motion ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      e.ctrlKey ||
      Math.abs(e.deltaY) < 45 ||
      e.deltaX ||
      e.target.closest("select,input")
    )
      return;
    let pane = e.target.closest(".tabs,.sections,.control,#surface");
    if (!pane) return;
    let horizontal = pane.closest("#strip"),
      prop = horizontal ? "scrollLeft" : "scrollTop";
    const max = horizontal
      ? pane.scrollWidth - pane.clientWidth
      : pane.scrollHeight - pane.clientHeight;
    if (max <= 0) return;
    e.preventDefault();
    let start = pane[prop],
      begin = performance.now();
    goal = Math.max(
      0,
      Math.min(
        max,
        (wheelFrame && pane === lastPane ? goal : start) +
          (e.deltaY * (e.deltaMode === 1 ? 18 : 1) * p.scrollPower) / 100,
      ),
    );
    lastPane = pane;
    cancelAnimationFrame(wheelFrame);
    function step(now) {
      if (p.ecoMode || p.gameMode || p.reducedMotion || !p.motion || matchMedia("(prefers-reduced-motion: reduce)").matches) { wheelFrame = null; return; }
      let k = Math.min(1, (now - begin) / p.scrollMs);
      pane[prop] = start + (goal - start) * (1 - (1 - k) ** 3);
      wheelFrame = k === 1 ? null : requestAnimationFrame(step);
    }
    wheelFrame = requestAnimationFrame(step);
  },
  { passive: false },
);
document.addEventListener("pointerdown", (e) => {
  gesture = p?.gestures && e.button === 2 ? e.clientX : null;
});
document.addEventListener(
  "contextmenu",
  (e) => {
    if (gesture != null && Math.abs(e.clientX - gesture) > 65) {
      e.preventDefault();
      e.stopImmediatePropagation();
      cmd(e.clientX > gesture ? "forward" : "back");
    }
    gesture = null;
  },
  true,
);

addEventListener("paes-motion-change",()=>{if(document.body.classList.contains("still")){cancelAnimationFrame(wheelFrame);wheelFrame=null;for(const a of document.getAnimations()){try{if(a.effect?.getComputedTiming().iterations!==Infinity)a.finish();else a.cancel()}catch{a.cancel()}}}});
