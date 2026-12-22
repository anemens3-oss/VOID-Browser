/* Dedicated per-profile HTML surface renderers for Start Pages & Private Pages.
 * All 11 browser modes render their own authentic DOM structure — NOT a single shuffled template. */

function getProfileShortcuts(s, limit = 8) {
  const defaults = [
    { title: "Wikipedia", url: "https://www.wikipedia.org" },
    { title: "GitHub", url: "https://github.com" },
    { title: "YouTube", url: "https://www.youtube.com" },
    { title: "Reddit", url: "https://www.reddit.com" },
    { title: "MDN", url: "https://developer.mozilla.org" },
    { title: "Stack Overflow", url: "https://stackoverflow.com" },
  ];
  const merged = [...(s.bookmarks || []).slice(0, 6), ...defaults];
  const seen = new Set();
  const seenOrigins = new Set();
  const out = [];
  for (const x of merged) {
    try {
      const u = new URL(x.url);
      const href = u.href;
      const org = u.hostname.replace(/^www\./i, "").toLowerCase();
      if (!seen.has(href) && !seenOrigins.has(org)) {
        seen.add(href);
        seenOrigins.add(org);
        out.push({ title: x.title || org, url: href, favicon: x.favicon || "" });
      }
    } catch {}
    if (out.length >= limit) break;
  }
  return out;
}

function tileColor(title) {
  const palette = ["#3b82f6", "#8b5cf6", "#ec4899", "#f97316", "#10b981", "#06b6d4", "#eab308", "#ef4444"];
  let h = 0;
  for (const ch of String(title || "A")) h = (h * 31 + ch.charCodeAt(0)) & 0xffff;
  return palette[h % palette.length];
}

function buildGradientCss(g) {
  if (!g || !Array.isArray(g.points) || g.points.length < 2) return null;
  const soft = Math.max(20, Math.min(95, Number(g.softness) || 58));
  const bright = Math.max(20, Math.min(160, Number(g.brightness) || 100));
  const angle = Math.max(0, Math.min(360, Number(g.angle ?? 135)));
  const base = g.base || "#091124";
  let image = "";
  if (g.type === "linear") {
    const stops = [...g.points].sort((a,b)=>a.x-b.x)
      .map(pt => `${pt.color} ${pt.x}%`)
      .join(", ");
    image = `linear-gradient(${angle}deg, ${stops})`;
  } else if (g.type === "radial") {
    const p0 = g.points[0];
    const stops = g.points
      .map((pt, i) => `${pt.color} ${Math.round((i / (g.points.length - 1)) * 100)}%`)
      .join(", ");
    image = `radial-gradient(circle at ${p0.x}% ${p0.y}%, ${stops})`;
  } else {
    const layers = g.points.map(
      (pt) => `radial-gradient(circle at ${pt.x}% ${pt.y}%, ${pt.color} 0%, transparent ${soft}%)`
    );
    image = layers.join(", ");
  }
  return { image, color: base, brightness: bright };
}
function wallStyle(s, p, catalog) {
  const sp = s.spaces[s.space] || {};
  const bg = sp.wall || "";
  if (bg === "gradient" && sp.gradient) {
    const g = buildGradientCss(sp.gradient);
    if (g) return `background-color:${g.color};background-image:${g.image};filter:brightness(${g.brightness}%)`;
  }
  if (bg.startsWith("art-")) {
    const item = catalog[Number(bg.slice(4))];
    if (item) return `background-size:${p.fit};background-position:${p.position};background-image:url(photos/${item.file})`;
  }
  if (bg.startsWith("#")) return `background-color:${bg}`;
  return "";
}

function renderPrivateHero(profileId, s, p) {
  switch (profileId) {
    case "chrome":
      return (
        `<div class="privPage priv-chrome">` +
        `<div class="privBadge">${icons.glasses}</div>` +
        `<h1>Вы перешли в режим инкогнито</h1>` +
        `<p>Теперь другие пользователи этого устройства не увидят историю ваших действий. Закладки и скачанные файлы сохранятся.</p>` +
        `<div class="privCols">` +
        `<div><h3>Chrome не сохраняет:</h3><ul><li>Историю браузера</li><li>Файлы cookie и данные сайтов</li><li>Сведения, указанные в формах</li></ul></div>` +
        `<div><h3>Ваши действия могут быть видны:</h3><ul><li>Сайтам, которые вы посещаете</li><li>Системному администратору</li><li>Интернет-провайдеру</li></ul></div>` +
        `</div>` +
        `<div class="privNote">${icons["shield-check"]}<span>Встроенный AdBlock и защита от трекеров активны (${s.adblock?.blockedTotal || 0} заблокировано).</span></div>` +
        `</div>`
      );
    case "firefox":
      return (
        `<div class="privPage priv-firefox">` +
        `<img class="privLogo" src="assets/brands/firefox_logo.svg" alt="">` +
        `<h1>Вы в приватном окне</h1>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в ${esc(p.secret)} или адрес"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<p>Firefox очищает историю поиска и посещений, когда вы закрываете все приватные окна. Это не делает вас анонимным в сети.</p>` +
        `</div>`
      );
    case "edge":
      return (
        `<div class="privPage priv-edge">` +
        `<div class="privPill">InPrivate</div>` +
        `<h1>Просмотр InPrivate</h1>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск InPrivate с ${esc(p.secret)}"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="privCols">` +
        `<div><h3>Что делает InPrivate</h3><ul><li>Удаляет историю и файлы cookie после закрытия</li><li>Блокирует сторонние трекеры</li></ul></div>` +
        `<div><h3>Что не делает InPrivate</h3><ul><li>Не скрывает адрес от провайдера</li><li>Не удаляет скачанные файлы</li></ul></div>` +
        `</div></div>`
      );
    case "safari":
      return (
        `<div class="privPage priv-safari">` +
        `<div class="privCard">` +
        `<div class="privPill">${icons.glasses} Частный доступ</div>` +
        `<h1>Частный доступ включён</h1>` +
        `<p>Safari не запоминает посещённые страницы, историю поиска и данные автозаполнения после закрытия вкладки.</p>` +
        `</div></div>`
      );
    case "brave":
      return (
        `<div class="privPage priv-brave">` +
        `<div class="privTitleRow"><img class="privLogo" src="assets/brands/brave_simple_icon.svg" alt=""><h1>Приватное окно</h1></div>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Конфиденциальный поиск в Интернете"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="privCards3">` +
        `<div>${icons.glasses}<b>Не оставляет следов</b><span>История, cookie и кэш удаляются при закрытии.</span></div>` +
        `<div>${icons["shield-check"]}<b>Brave Shields</b><span>Блокировка рекламы и трекеров включена.</span></div>` +
        `<div>${icons["lock-keyhole"]}<b>Локальная приватность</b><span>Сайты не видят данные обычных вкладок.</span></div>` +
        `</div></div>`
      );
    case "opera-gx":
      return (
        `<div class="privPage priv-gx">` +
        `<div class="privPill">GX STEALTH</div>` +
        `<h1>Приватный режим GX</h1>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Скрытый поиск GX…"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<p>Временная сессия изолирована. После закрытия всех приватных вкладок данные удаляются.</p></div>`
      );
    case "zen":
      return (
        `<div class="privPage priv-zen">` +
        `<div class="zenBrand"><img src="assets/brands/zen_logo.svg" alt=""><span>Private</span></div>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Search privately…"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `</div>`
      );
    default:
      return (
        `<div class="privPage priv-void">` +
        `<div class="privBadge">${icons.glasses}</div>` +
        `<h1>${profileId === "opera" ? "Приватный просмотр" : "Stealth Mode"}</h1>` +
        `<form class="search box privSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в ${esc(p.secret)} или адрес"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<p>История, cookie и локальные данные этой вкладки не сохраняются после закрытия.</p></div>`
      );
  }
}

function renderProfileStartPage(design, s, p, t, catalog) {
  const sp = s.spaces[s.space] || {};
  const bg = sp.wall || "";
  const wStyle = wallStyle(s, p, catalog);
  const id = design.id;
  const shortcuts = getProfileShortcuts(s, id === "firefox" ? 8 : 6);
  const ab = s.adblock || {};

  if (t.private) {
    return `<div id="wall" class="wall"></div><div class="home start-${id} is-private">${renderPrivateHero(id, s, p)}</div>`;
  }

  const wallDiv = `<div id="wall" class="wall" data-default="${bg==="art-0"}" style="${wStyle}"></div>`;
  const dlPill = p.downloads && s.downloads?.length
    ? `<div class="startDownload">${panel("downloads", s.downloads[0].name, "download")}</div>`
    : "";
  const recentBlock = p.recent && s.history?.length
    ? `<div class="recent"><div class="recentHead">${typeof tr === "function" ? tr("recent") : "Недавно открыты"}</div>${rows(s.history.slice(0, 3))}</div>`
    : "";
  const customBtn = btn("panel", "image", typeof tr === "function" ? tr("wallpapers") : "Настроить", id === "chrome" ? "Настроить Chrome" : id === "safari" ? "Изменить" : (typeof tr === "function" ? tr("wallpapers") : "Обои"), "walls", "customize");

  switch (id) {
    case "chrome":
      return (
        `${wallDiv}<div class="home start-chrome ${bg ? "illustrated" : ""}">` +
        (/^Google$/i.test(p.engine) ? `<div class="chromeWordmark googleWordmark" aria-label="Google"><span>G</span><span>o</span><span>o</span><span>g</span><span>l</span><span>e</span></div>` : `<div class="chromeWordmark">${esc(p.engine)}</div>`) +
        `<form class="search box chromeSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в ${esc(p.engine)} или URL"><button class="searchTrail" type="submit" aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        (p.links
          ? `<div class="chromeTiles">` +
            shortcuts.map((x) =>
              `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "chromeCircle")}<span class="cut">${esc(x.title)}</span></button>`
            ).join("") +
            `<button type="button" data-act="quickAddBookmark"><span class="chromeCircle chromePlus">${icons.plus}</span><span class="cut">Добавить</span></button>` +
            `</div>`
          : "") +
        dlPill +
        `</div>${customBtn}`
      );

    case "firefox": {
      const ffGlyph = /google/i.test(p.engine || "Google")
        ? `<span class="ffSearchGlyph" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.35Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.24-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.92a5.98 5.98 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.98 14.7 2 12 2A10 10 0 0 0 3.07 7.49l3.34 2.59C7.2 7.72 9.4 5.96 12 5.96Z"/></svg></span>`
        : `<span class="ffSearchGlyph ffSearchGlyphMono" aria-hidden="true">${icons.search}</span>`;
      return (
        `${wallDiv}<div class="home start-firefox ${bg ? "illustrated" : ""}">` +
        `<div class="ffTopRow">` +
        `<div class="ffBrand"><img src="assets/brands/firefox_logo.svg" alt=""><strong>Firefox</strong></div>` +
        `</div>` +
        `<form class="search box ffSearch">${ffGlyph}<input aria-label="Поиск" autocomplete="off" placeholder="Search with ${esc(p.engine)} or enter address"></form>` +
        (p.links
          ? `<div class="ffTiles">` +
            shortcuts.slice(0, 6).map((x) =>
              `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "ffTileCard")}<span class="cut">${esc(x.title)}</span></button>`
            ).join("") +
            `<button type="button" data-act="quickAddBookmark"><span class="ffTileCard ffAddTile">${icons.plus}</span><span class="cut">Добавить</span></button>` +
            `</div>`
          : "") +
        `</div>${customBtn}`
      );
    }

    case "edge":
      return (
        `${wallDiv}<div class="home start-edge ${bg ? "illustrated" : ""}">` +
        `<div class="edgeHero">` +
        `<div class="edgeTopMeta"><img src="assets/brands/edge_logo.svg" alt=""><span>Microsoft Edge</span>` +
        (p.clock ? `<span class="edgeClock"><time id="time"></time></span>` : "") +
        `</div>` +
        `<form class="search box edgeSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в Интернете · ${esc(p.engine)}"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        (p.links
          ? `<div class="edgeTiles">` +
            shortcuts.map((x) =>
              `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "edgeTileIco")}<span class="cut">${esc(x.title)}</span></button>`
            ).join("") +
            `<button type="button" data-act="quickAddBookmark"><span class="edgeTileIco edgePlus">${icons.plus}</span><span class="cut">Добавить</span></button>` +
            `</div>`
          : "") +
        `</div>` +
        recentBlock +
        dlPill +
        `</div>${customBtn}`
      );

    case "safari":
      return (
        `${wallDiv}<div class="home start-safari ${bg ? "illustrated" : ""}">` +
        `<div class="safariStartWrap">` +
        `<section class="safariSection"><h2>Избранное</h2>` +
        `<div class="safariGrid">` +
        shortcuts.map((x) =>
          `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "safariTile")}<span class="cut">${esc(x.title)}</span></button>`
        ).join("") +
        `<button type="button" data-act="panel" data-val="bookmarks"><span class="safariTile safariAdd">${icons.plus}</span><span class="cut">Все</span></button>` +
        `</div></section>` +
        `<section class="safariSection"><h2>Отчёт о конфиденциальности</h2>` +
        `<button type="button" class="safariPrivacyCard" data-act="panel" data-val="adblock">` +
        `${icons["shield-check"]}<div class="spCount">${ab.blockedTotal || 0}</div>` +
        `<div class="spText"><strong>Заблокировано трекеров и рекламы: ${ab.blockedTotal || 0}</strong><span>Сэкономлено трафика: ${esc(ab.savedText || "0 КБ")} · Правил: ${ab.rulesCount || 0}</span></div>` +
        `</button></section>` +
        (s.history?.length ? `<section class="safariSection"><h2>Недавние</h2>${recentBlock}</section>` : "") +
        `</div></div>${customBtn}`
      );

    case "opera":
      return (
        `${wallDiv}<div class="home start-opera ${bg ? "illustrated" : ""}">` +
        `<form class="search box operaSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в ${esc(p.engine)} или введите URL"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="operaDial">` +
        shortcuts.map((x) =>
          `<button type="button" class="operaCard" data-act="go" data-val="${esc(x.url)}"><span class="operaCardTop">${renderSiteLogo(x, "operaCardLogo")}</span><span class="cut">${esc(x.title)}</span></button>`
        ).join("") +
        `<button type="button" class="operaCard operaAddCard" data-act="panel" data-val="bookmarks">${icons.plus}<span>Добавить сайт</span></button>` +
        `</div>` +
        dlPill +
        `</div>${customBtn}`
      );

    case "opera-gx":
      return (
        `${wallDiv}<div class="home start-opera-gx start-gx ${bg ? "illustrated" : ""}">` +
        `<form class="search box gxSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="ПОИСК // ${esc(p.engine.toUpperCase())}"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="gxDial">` +
        shortcuts.map((x) =>
          `<button type="button" class="gxCard" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "gxCardMark")}<span class="cut">${esc(x.title)}</span></button>`
        ).join("") +
        `<button type="button" class="gxCard gxAdd" data-act="panel" data-val="bookmarks">${icons.plus}<span>ДОБАВИТЬ</span></button>` +
        `</div>` +
        `<div class="gxCornerStrip">` +
        `<button type="button" data-act="panel" data-val="perf">${icons.cpu}<span>GX CONTROL</span></button>` +
        `<button type="button" data-act="panel" data-val="adblock">${icons["shield-check"]}<span>БЛОКИРОВКА: ${ab.blockedTotal || 0}</span></button>` +
        `<button type="button" data-act="panel" data-val="studio">${icons.sparkles}<span>GX MODS</span></button>` +
        `<button type="button" data-act="panel" data-val="media">${icons["audio-lines"]}<span>GX ПЛЕЕР</span></button>` +
        `</div>` +
        `</div>${customBtn}`
      );

    case "brave":
      return (
        `${wallDiv}<div class="home start-brave ${bg ? "illustrated" : ""}">` +
        `<form class="search box braveSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Спросите что угодно или введите адрес…"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        (p.links
          ? `<div class="braveTiles">` +
            shortcuts.map((x) =>
              `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "braveTileIco")}<span class="cut">${esc(x.title)}</span></button>`
            ).join("") +
            `</div>`
          : "") +
        `<div class="braveStats">` +
        `<div><b>${ab.blockedTotal || 0}</b><span>Трекеры и реклама</span></div>` +
        `<div><b>${esc(ab.savedText || "0 КБ")}</b><span>Трафик сэкономлен</span></div>` +
        `<div><b>${esc(ab.timeSavedText || "0 с")}</b><span>Время сэкономлено</span></div>` +
        `</div>` +
        `</div>${customBtn}`
      );

    case "vivaldi":
      return (
        `${wallDiv}<div class="home start-vivaldi ${bg ? "illustrated" : ""}">` +
        `<div class="vivFolders">` +
        `<button type="button" class="on" data-act="panel" data-val="spaces">${esc(sp.name || "Главная")}</button>` +
        `<button type="button" data-act="panel" data-val="bookmarks">Закладки</button>` +
        `<button type="button" data-act="panel" data-val="history">История</button>` +
        `<button type="button" data-act="panel" data-val="tabs">Вкладки</button>` +
        `</div>` +
        `<form class="search box vivSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск в ${esc(p.engine)}…"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="vivDial">` +
        shortcuts.map((x) =>
          `<button type="button" class="vivCard" data-act="go" data-val="${esc(x.url)}"><span class="vivCardPreview">${renderSiteLogo(x, "vivLogo")}</span><span class="cut">${esc(x.title)}</span></button>`
        ).join("") +
        `<button type="button" class="vivCard vivAdd" data-act="panel" data-val="bookmarks">${icons.plus}</button>` +
        `</div></div>${customBtn}`
      );

    case "arc":
      return (
        `${wallDiv}<div class="home start-arc">` +
        `<div class="arcCanvas">` +
        `<div class="arcSpaceBadge">${esc(sp.name || "Пространство")}</div>` +
        `<img class="arcMark" src="assets/brands/arc_logo.svg" alt="">` +
        `<form class="search box arcSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск или адрес…"><button aria-label="Найти">${icons["arrow-right"]}</button></form>` +
        `<div class="arcFavs">` +
        shortcuts.slice(0, 4).map((x) =>
          `<button type="button" data-act="go" data-val="${esc(x.url)}">${renderSiteLogo(x, "arcFavIco")}<small class="cut">${esc(x.title)}</small></button>`
        ).join("") +
        `</div></div></div>`
      );

    case "zen":
      return (
        `${wallDiv}<div class="home start-zen ${bg ? "illustrated" : ""}">` +
        `<div class="zenCenterBrand"><span class="zenConcentric"></span><span>Zen</span></div>` +
        `<form class="search box zenSearch">${icons.search}<input aria-label="Поиск" autocomplete="off" placeholder="Поиск или адрес"></form>` +
        `</div>${btn("panel", "image", "Customize", "", "walls", "customize zenCust")}`
      );

    case "void":
      return (
        `<div id="wall" class="wall" data-default="${bg === "art-0" || !bg}" style="${bg && bg !== "art-0" ? wStyle : ""}"></div><div class="home start-void">` +
        `<div class="voidHero">` +
        (p.voidHomeLogo ? `<span class="voidHomeName">VOID</span>` : "") +
        (p.clock ? `<div class="clockWidget"><time id="time"></time>${p.date ? `<div class="date" id="date"></div>` : ""}</div>` : "") +
        `<form class="search box voidSearch">${icons.search}<input aria-label="Поиск в интернете" autocomplete="off" placeholder="Поиск в интернете или адрес сайта"><button aria-label="Перейти">${icons["arrow-right"]}</button></form>` +
        (p.links
          ? `<div class="voidQuickActions">` +
            [["search", "Поиск", "focus", ""], ["code", "Код", "go", "https://github.com"], ["audio-lines", "Музыка", "go", "https://music.youtube.com"], ["cpu", "ИИ", "panel", "ai"], ["palette", "Дизайн", "panel", "studio"], ["settings", "Настройки", "panel", "settings"]].map(([icon, label, act, val]) =>
              `<button type="button" data-act="${act}" data-val="${esc(val)}"><span class="voidQuickIcon">${icons[icon] || icons["search"]}</span><span>${label}</span></button>`
            ).join("") +
            `</div>`
          : "") +
        `</div>` +
        (p.voidWeatherVisible ? `<aside class="voidWeather" aria-label="Погода">` +
        (p.weather ? `<div class="weatherWidget" id="weather" aria-live="polite"></div>` :
          `<button type="button" class="voidWeatherSetup" data-act="weatherSetup">${icons["cloud-sun"] || icons.search}<strong>Погода</strong><span>Выбрать город</span></button>`) +
        `</aside>` : "") +
        `</div>${customBtn}`
      );
  }
}
