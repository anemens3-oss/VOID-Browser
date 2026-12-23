/* Real Windows Multi-Browser Importer — supports Chromium (Chrome, Edge, Brave,
 * Vivaldi, Yandex, Opera, Opera GX including nested custom_root) AND Gecko
 * (Mozilla Firefox, Zen Browser places.sqlite via Node 24 built-in node:sqlite).
 * Always copies SQLite DBs to a temp file first so locked live profiles work.
 * Passwords & encrypted cookies are intentionally NOT copied for OS security. */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { safe } = require("./profile");

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require("node:sqlite"));
} catch {}

function collectChromiumBookmarks(node, out, key = "", folder = "") {
  if (!node || typeof node !== "object" || key === "trash") return;
  if (node.type === "url" && node.url && safe(node.url)) {
    out.push({ url: safe(node.url), title: String(node.name || node.url).slice(0, 300), favicon: "", folder });
    return;
  }
  if (Array.isArray(node.children)) {
    const next = [folder, node.name].filter(Boolean).join(" / ").slice(0,300);
    for (const child of node.children) collectChromiumBookmarks(child, out, "", next);
  } else {
    for (const [k, v] of Object.entries(node)) {
      if (v && typeof v === "object") collectChromiumBookmarks(v, out, k, folder);
    }
  }
}

function withTempSqlite(dbPath, fn) {
  if (!DatabaseSync || !dbPath || !fs.existsSync(dbPath)) return null;
  const tmp = path.join(os.tmpdir(), `void-imp-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  try {
    fs.copyFileSync(dbPath, tmp);
    for (const ext of ["-wal", "-shm"]) {
      if (fs.existsSync(dbPath + ext)) {
        try { fs.copyFileSync(dbPath + ext, tmp + ext); } catch {}
      }
    }
    const db = new DatabaseSync(tmp, { readOnly: true });
    try {
      return fn(db);
    } finally {
      try { db.close(); } catch {}
    }
  } catch {
    return null;
  } finally {
    for (const ext of ["", "-wal", "-shm"]) {
      try { if (fs.existsSync(tmp + ext)) fs.unlinkSync(tmp + ext); } catch {}
    }
  }
}

function readChromiumHistory(histPath, limit = 500) {
  return withTempSqlite(histPath, (db) => {
    const rows = db.prepare("SELECT url, title FROM urls WHERE url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT ?").all(limit);
    return rows.map((r) => ({ url: safe(r.url), title: String(r.title || r.url).slice(0, 300) })).filter((x) => x.url);
  }) || [];
}

function readChromiumHistoryCount(histPath) {
  return withTempSqlite(histPath, (db) => {
    const row = db.prepare("SELECT COUNT(*) AS cnt FROM urls WHERE url LIKE 'http%'").get();
    return Number(row?.cnt || 0);
  }) || 0;
}

function readGeckoPlaces(placesPath, histLimit = 500) {
  return withTempSqlite(placesPath, (db) => {
    const bmRows = db.prepare(
      "WITH RECURSIVE tree(id,folder,depth) AS (" +
      "SELECT id,'',0 FROM moz_bookmarks WHERE parent=0 UNION ALL " +
      "SELECT b.id, CASE WHEN b.type=2 THEN substr(CASE WHEN tree.folder='' THEN coalesce(b.title,'') ELSE tree.folder || ' / ' || coalesce(b.title,'') END,1,300) ELSE tree.folder END, tree.depth+1 " +
      "FROM moz_bookmarks b JOIN tree ON b.parent=tree.id WHERE tree.depth<32) " +
      "SELECT p.url AS url, COALESCE(NULLIF(b.title,''), NULLIF(p.title,''), p.url) AS title, tree.folder AS folder " +
      "FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id JOIN tree ON tree.id=b.id " +
      "WHERE b.type = 1 AND p.url LIKE 'http%' ORDER BY b.dateAdded DESC LIMIT 2000"
    ).all();
    const hRows = db.prepare(
      "SELECT url, COALESCE(NULLIF(title,''), url) AS title FROM moz_places " +
      "WHERE url LIKE 'http%' AND last_visit_date IS NOT NULL ORDER BY last_visit_date DESC LIMIT ?"
    ).all(histLimit);
    return {
      bookmarks: bmRows.map((r) => ({ url: safe(r.url), title: String(r.title || r.url).slice(0, 300), favicon: "", folder: String(r.folder || "").slice(0,300) })).filter((x) => x.url),
      history: hRows.map((r) => ({ url: safe(r.url), title: String(r.title || r.url).slice(0, 300) })).filter((x) => x.url),
    };
  }) || { bookmarks: [], history: [] };
}

function countGeckoPlaces(placesPath) {
  return withTempSqlite(placesPath, (db) => {
    const bm = db.prepare("SELECT COUNT(*) AS c FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id WHERE b.type = 1 AND p.url LIKE 'http%'").get();
    const hi = db.prepare("SELECT COUNT(*) AS c FROM moz_places WHERE url LIKE 'http%' AND last_visit_date IS NOT NULL").get();
    return { bmCount: Number(bm?.c || 0), histCount: Number(hi?.c || 0) };
  }) || { bmCount: 0, histCount: 0 };
}

function readChromiumPrefs(prefsPath) {
  if (!prefsPath || !fs.existsSync(prefsPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(prefsPath, "utf8"));
    const homepage = safe(raw.homepage || "");
    const searchUrl = String(raw.default_search_provider_data?.template_url_data?.url || "");
    const searchName = String(raw.default_search_provider_data?.template_url_data?.short_name || "");
    const out = {};
    if (homepage) out.homepage = homepage;
    if (searchName && /google|duckduckgo|bing|brave|yahoo|ecosia|startpage/i.test(searchName)) {
      const hit = ["Google", "DuckDuckGo", "Bing", "Brave", "Yahoo", "Ecosia", "Startpage"].find((n) => n.toLowerCase() === searchName.toLowerCase());
      if (hit) out.engine = hit;
    } else if (searchUrl) {
      if (/google\./i.test(searchUrl)) out.engine = "Google";
      else if (/duckduckgo\./i.test(searchUrl)) out.engine = "DuckDuckGo";
      else if (/bing\./i.test(searchUrl)) out.engine = "Bing";
      else if (/brave\./i.test(searchUrl)) out.engine = "Brave";
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

function makeNote(bmCount, histCount, hasPrefs = false) {
  const parts = [];
  if (bmCount > 0) parts.push(`Закладки: ${bmCount}`);
  if (histCount > 0) parts.push(`История: ${histCount}`);
  if (hasPrefs) parts.push("Настройки");
  return parts.length ? parts.join(" · ") : "Нет данных";
}

function scanChromiumDir(id, name, logo, baseDir, flat = false) {
  if (!fs.existsSync(baseDir)) {
    return [{ id, browser: id, name, profile: "", logo, type: "chromium", available: false, note: "Браузер не найден" }];
  }
  const profDirs = flat ? [""] : [];
  if (!flat) {
    try {
      const entries = fs.readdirSync(baseDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && (d.name === "Default" || /^Profile \d+$/i.test(d.name)))
        .map((d) => d.name)
        .sort((a, b) => (a === "Default" ? -1 : b === "Default" ? 1 : a.localeCompare(b, undefined, { numeric: true })));
      profDirs.push(...entries);
    } catch {}
  } else {
    if (fs.existsSync(path.join(baseDir, "Default"))) profDirs.unshift("Default");
  }

  const found = [];
  for (const prof of profDirs) {
    const pDir = prof ? path.join(baseDir, prof) : baseDir;
    const bmPath = path.join(pDir, "Bookmarks");
    const histPath = path.join(pDir, "History");
    const prefsPath = path.join(pDir, "Preferences");
    let bmCount = 0;
    if (fs.existsSync(bmPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(bmPath, "utf8"));
        const tmp = [];
        collectChromiumBookmarks(raw.roots, tmp);
        bmCount = tmp.length;
      } catch {}
    }
    const histCount = fs.existsSync(histPath) ? Math.min(9999, readChromiumHistoryCount(histPath)) : 0;
    const hasPrefs = !!readChromiumPrefs(prefsPath);
    if (bmCount > 0 || histCount > 0 || hasPrefs) {
      const label = !prof || prof === "Default" ? name : `${name} (${prof})`;
      found.push({
        id: `${id}:${prof || "root"}`,
        browser: id,
        name: label,
        profile: prof || "Default",
        logo,
        type: "chromium",
        bmPath: fs.existsSync(bmPath) ? bmPath : null,
        histPath: fs.existsSync(histPath) ? histPath : null,
        prefsPath: hasPrefs ? prefsPath : null,
        available: true,
        bmCount,
        histCount,
        hasPrefs,
        note: makeNote(bmCount, histCount, hasPrefs),
      });
    }
  }
  if (!found.length) {
    return [{ id, browser: id, name, profile: "", logo, type: "chromium", available: false, note: "Закладки и история пусты" }];
  }
  return found;
}

function scanGeckoDir(id, name, logo, profilesRoot) {
  if (!fs.existsSync(profilesRoot)) {
    return [{ id, browser: id, name, profile: "", logo, type: "gecko", available: false, note: "Браузер не найден" }];
  }
  const found = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(profilesRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {}
  for (const prof of dirs) {
    const placesPath = path.join(profilesRoot, prof, "places.sqlite");
    if (!fs.existsSync(placesPath)) continue;
    const { bmCount, histCount } = countGeckoPlaces(placesPath);
    if (bmCount > 0 || histCount > 0) {
      const shortProf = prof.includes(".") ? prof.split(".").slice(1).join(".") : prof;
      found.push({
        id: `${id}:${prof}`,
        browser: id,
        name: `${name} (${shortProf})`,
        profile: shortProf,
        logo,
        type: "gecko",
        placesPath,
        available: true,
        bmCount,
        histCount,
        note: makeNote(bmCount, histCount),
      });
    }
  }
  if (!found.length) {
    return [{ id, browser: id, name, profile: "", logo, type: "gecko", available: false, note: DatabaseSync ? "Нет данных" : "Экспорт в HTML" }];
  }
  return found;
}

function getBrowserCandidates() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const roaming = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
  return [
    ...scanChromiumDir("chrome", "Google Chrome", "assets/brands/chrome_logo.svg", path.join(local, "Google", "Chrome", "User Data")),
    ...scanChromiumDir("edge", "Microsoft Edge", "assets/brands/edge_logo.svg", path.join(local, "Microsoft", "Edge", "User Data")),
    ...scanChromiumDir("opera", "Opera", "assets/brands/opera_logo.svg", path.join(roaming, "Opera Software", "Opera Stable"), true),
    ...scanChromiumDir("opera-gx", "Opera GX", "assets/brands/operagx_logo.svg", path.join(roaming, "Opera Software", "Opera GX Stable"), true),
    ...scanGeckoDir("firefox", "Mozilla Firefox", "assets/brands/firefox_logo.svg", path.join(roaming, "Mozilla", "Firefox", "Profiles")),
    ...scanGeckoDir("zen", "Zen Browser", "assets/brands/zen_logo.svg", path.join(roaming, "zen", "Profiles")),
    ...scanChromiumDir("brave", "Brave", "assets/brands/brave_simple_icon.svg", path.join(local, "BraveSoftware", "Brave-Browser", "User Data")),
    ...scanChromiumDir("vivaldi", "Vivaldi", "assets/brands/vivaldi_logo.svg", path.join(local, "Vivaldi", "User Data")),
    ...scanChromiumDir("yandex", "Яндекс Браузер", "", path.join(local, "Yandex", "YandexBrowser", "User Data")),
  ];
}

exports.detectBrowsers = () => {
  return getBrowserCandidates().map(({ bmPath, histPath, placesPath, prefsPath, ...rest }) => rest);
};

exports.importFromBrowser = (browserId, cats = {}) => {
  const wantBm = cats.bookmarks !== false;
  const wantHist = cats.history !== false;
  const wantPrefs = !!cats.settings;
  const candidates = getBrowserCandidates();
  const target =
    candidates.find((b) => b.id === browserId) ||
    candidates.find((b) => b.browser === browserId && b.available) ||
    candidates.find((b) => b.browser === browserId);
  if (!target) return { ok: false, error: "Браузер не найден" };
  if (!target.available) return { ok: false, error: target.note || `Данные ${target.name} не найдены` };

  try {
    if (target.type === "gecko") {
      const { bookmarks, history } = readGeckoPlaces(target.placesPath, 500);
      return {
        ok: true,
        name: target.name,
        bookmarks: wantBm ? bookmarks : [],
        history: wantHist ? history : [],
        settings: null,
        warnings: wantPrefs ? ["Импорт настроек из Firefox/Zen не поддерживается напрямую"] : [],
      };
    }
    const bookmarks = [];
    if (wantBm && target.bmPath && fs.existsSync(target.bmPath)) {
      const raw = JSON.parse(fs.readFileSync(target.bmPath, "utf8"));
      collectChromiumBookmarks(raw.roots, bookmarks);
    }
    const history = wantHist && target.histPath ? readChromiumHistory(target.histPath, 500) : [];
    const settings = wantPrefs && target.prefsPath ? readChromiumPrefs(target.prefsPath) : null;
    return { ok: true, name: target.name, bookmarks, history, settings, warnings: [] };
  } catch (e) {
    return { ok: false, error: "Не удалось прочитать данные: " + e.message };
  }
};
