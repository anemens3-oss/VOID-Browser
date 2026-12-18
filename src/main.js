const services = require("./services");
const store = require("./store");
const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  session,
  nativeTheme,
  shell,
  dialog,
  Menu,
  nativeImage,
  clipboard,
} = require("electron");
const {
  safe,
  address,
  profile,
  items,
  clean,
  engines,
  hotkeys,
} = require("./profile");
const { sideDesignProfile, dockDesignProfile } = require("./design-profiles/profiles");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  { spawn } = require("node:child_process"),
  { randomUUID } = require("node:crypto");
const privateProcess = process.argv.includes("--void-private");
const privateDataRoot = privateProcess ? fs.mkdtempSync(path.join(os.tmpdir(), "void-stealth-")) : "";
if (privateProcess) app.setPath("userData", privateDataRoot);
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const folder = path.join(process.env.PORTABLE_EXECUTABLE_DIR, "VOID Profile");
  fs.mkdirSync(folder, { recursive: true });
  app.setPath("userData", folder);
}
app.enableSandbox();
app.commandLine.appendSwitch("site-per-process");
const file = (n) => path.join(app.getPath("userData"), n);
const stateFile = file("state.json");
let data,
  win,
  active,
  split,
  panel = "",
  next = 0,
  timer,
  quitting = false,
  privateSession,
  blocked = 0,
  chromePopupHeight = 0,
  folder = "",
  allowed = new Map();
let tabs = [],
  closed = [],
  downloads = [];
const prefs = {
  sandbox: true,
  contextIsolation: true,
  nodeIntegration: false,
  webSecurity: true,
};
const web = (t) => t?.view?.webContents;
const local = () => tabs.filter((t) => t.space === data.space);
const snapshotTab = ({
  view,
  error,
  loading,
  private: priv,
  id,
  ...t
}) => ({
  ...t,
  active: active?.id === id,
});
function backup() {
  return {
    ...data,
    history: [],
    tabs: tabs.filter((t) => !t.private).map(snapshotTab),
  };
}
function persist() {
  clearTimeout(timer);
  try {
    fs.writeFileSync(
      stateFile + ".tmp",
      JSON.stringify({
        ...backup(),
        history: data.history,
        folder,
        savedFiles: downloads
          .filter((d) => !d.private && d.path)
          .slice(0, 100)
          .map(({ path, bytes }) => ({ path, bytes })),
      }),
    );
    fs.renameSync(stateFile + ".tmp", stateFile);
  } catch (e) {
    console.error(e.message);
  }
}
let lastHistory, lastBookmarks, pendingFrame, wallCache, remoteSearch;
const faviconCache = new Map();
const media = new (require("./media"))(
  () => tabs,
  () => emit(),
);
function snapshot() {
  const nav = web(active)?.navigationHistory;
  return {
    ...data,
    material: services.material(),
    media: media.list(active.private),
    extensions: store.list(),
    activeId: active.id,
    split: split?.id,
    panel,
    blocked,
    folder,
    engines: Object.keys(engines),
    allowed: [...allowed.keys()],
    dark: nativeTheme.shouldUseDarkColors,
    tabs: tabs.map(({ view, ...t }) => t),
    downloads: downloads
      .filter((d) => d.private === active.private)
      .map(({ item, ...d }) => d),
    back: !!nav?.canGoBack(),
    forward: !!nav?.canGoForward(),
  };
}
function emit(save = false) {
  if (quitting || !win || win.isDestroyed() || !active) return;
  pendingFrame ??= setTimeout(() => {
    pendingFrame = null;
    if (!quitting && win && !win.isDestroyed()) {
      const frame = snapshot();
      if (lastHistory === data.history) delete frame.history;
      if (lastBookmarks === data.bookmarks) delete frame.bookmarks;
      lastHistory = data.history;
      lastBookmarks = data.bookmarks;
      win.webContents.send("state", frame);
    }
  }, 12);
  if (save) {
    clearTimeout(timer);
    timer = setTimeout(persist, 350);
  }
}
function layout() {
  if (quitting || !win || !active) return;
  const p = data.prefs,
    [width, height] = win.getContentSize(),
    side = sideDesignProfile(p),
    left = side ? (p.designProfile === "zen" ? (p.collapsed ? 0 : Math.min(p.width, 188)) : (p.collapsed ? 56 : p.width)) : (dockDesignProfile(p) ? 44 : 0),
    top = (p.designProfile === "zen" ? (active?.url && !panel && !active.error ? 32 : 0) : (side ? 47 : 32 + 37)) + chromePopupHeight;
  const visible =
    panel || !data.welcomed || active.error
      ? []
      : [active, split].filter((t) => t?.view);
  if (fullPage && (fullPage !== active || !visible.includes(active))) {
    const old = fullPage;
    fullPage = null;
    web(old)
      ?.executeJavaScript(
        "document.fullscreenElement && document.exitFullscreen()",
      )
      .catch(() => {});
    win.setFullScreen(false);
  }
  for (let v of win.contentView.children)
    if (tabs.some((t) => t.view === v) && !visible.some((t) => t.view === v))
      win.contentView.removeChildView(v);
  visible.forEach((t, i) => {
    if (!win.contentView.children.includes(t.view))
      win.contentView.addChildView(t.view);
    let w = Math.floor((width - left) / visible.length);
    t.view.setBounds(
      fullPage === t
        ? { x: 0, y: 0, width, height }
        : {
            x: left + i * w,
            y: top,
            width: w - (i === 0 && split ? 2 : 0),
            height: height - top,
          },
    );
  });
}
function add(url = "", priv = false, meta = {}) {
  let t = {
    ...meta,
    id: ++next,
    space: meta.space ?? data.space,
    url: safe(url),
    private: priv,
    title: meta.title || "",
    loading: false,
  };
  tabs.push(t);
  return t;
}
function select(t) {
  if (!t) return;
  if (active && tabs.includes(active)) active.last = true;
  for (let other of tabs) if (other.space === t.space) other.last = other === t;
  remoteSearch?.abort();
  active = t;
  data.space = t.space;
  panel = "";
  split = null;
  if (t.url && !t.view) {
    t.sleeping = false;
    navigate(t, t.url);
  }
  layout();
  emit(true);
}
function dispose(t) {
  media.remove(t);
  if (!t.view) return;
  let v = t.view;
  delete t.view;
  if (win.contentView.children.includes(v)) win.contentView.removeChildView(v);
  v.webContents.close();
}
function clearPrivate() {
  const s = privateSession;
  privateSession = null;
  for (let d of downloads.filter((d) => d.private)) d.item?.cancel();
  downloads = downloads.filter((d) => !d.private);
  if (s)
    Promise.allSettled([
      s.clearStorageData(),
      s.clearCache(),
      s.clearAuthCache(),
      s.closeAllConnections(),
    ]);
}
function close(t) {
  if (!t) return;
  if (!t.private && t.url) {
    closed.unshift(snapshotTab(t));
    closed.length = Math.min(25, closed.length);
  }
  tabs = tabs.filter((x) => x !== t);
  dispose(t);
  if (privateProcess && !tabs.length) { win.close(); return; }
  if (t === split) split = null;
  if (t.private && !tabs.some((x) => x.private)) {
    clearPrivate();
  }
  if (active === t) select(local().at(-1) || add());
  else {
    layout();
    emit(true);
  }
}
function show(name) {
  panel = name;
  layout();
  emit();
  if (name) win.webContents.focus();
}
function updateTitlebar() {
  const light = data.prefs.theme === "light" ||
    (data.prefs.theme === "system" && !nativeTheme.shouldUseDarkColors) ||
    ["Light","Paper"].includes(data.prefs.style);
  const chromeColors = {
    zen:"#121013", chrome:"#292c35", firefox:"#202028", brave:"#1f1b28",
    opera:"#1c1f24", "opera-gx":"#141118", vivaldi:"#333a3e",
    edge:"#2c363d", arc:"#b98284"
  };
  const styleColors = {Dark:"#121416",Night:"#121416",Graphite:"#252a2e",Loft:"#252a2e",Monochrome:"#101010",Light:"#e5e7e8",Paper:"#e5e7e8"};
  const color = chromeColors[data.prefs.designProfile] ||
    (data.prefs.style === "Custom" ? data.prefs.customBar : styleColors[data.prefs.style]) ||
    (light ? "#e5e7e8" : "#20242b");
  win?.setTitleBarOverlay({
    color,
    symbolColor:light ? "#252b32" : "#e9edf4",
    height:32
  });
}
function showCompactMenu(position = {}) {
  const action = (label, run, accelerator) => ({ label, accelerator, click: run });
  const section = (label, key) => action(label, () => show(key));
  const w = web(active);
  const zoom = Math.round((w?.getZoomFactor() || 1) * 100);
  const designNames = {
    void: "VOID Original", zen: "Zen", chrome: "Chrome", firefox: "Firefox",
    opera: "Opera", "opera-gx": "Opera GX", vivaldi: "Vivaldi",
    arc: "Arc", brave: "Brave", edge: "Edge"
  };
  const profile = data.prefs.designProfile;
  const signature = {
    zen: [section("Пространства", "spaces"), action("Разделить экран", () => split ? command("split") : show("tabs"))],
    chrome: [section("Группы и вкладки", "tabs")],
    firefox: [section("Библиотека", "bookmarks"), section("История", "history")],
    opera: [section("Пространства", "spaces")],
    "opera-gx": [section("Пространства", "spaces"), section("Производительность", "perf")],
    vivaldi: [section("Команды", "commands"), section("Группы вкладок", "tabs")],
    arc: [section("Пространства", "spaces"), section("Закреплённые вкладки", "tabs")],
    brave: [section("Privacy Center", "privacy")],
    edge: [section("Пространства", "spaces"), action("Разделить экран", () => split ? command("split") : show("tabs"))],
  }[profile] || [];
  const template = [
    action("Новая вкладка", () => select(add(data.prefs.start, active.private)), "CmdOrCtrl+T"),
    action("Инкогнито", () => command("private")),
    ...signature,
    { type:"separator" },
    section("История", "history"), section("Загрузки", "downloads"),
    section("Закладки", "bookmarks"), section("Расширения", "store"),
    section("Приватность и данные", "privacy"),
    { type:"separator" },
    { label:"Масштаб", submenu:[
      action("−", () => w?.setZoomFactor(Math.max(.5, (w.getZoomFactor() || 1) - .1))),
      {label:zoom + "%", enabled:false},
      action("+", () => w?.setZoomFactor(Math.min(3, (w.getZoomFactor() || 1) + .1))),
      action("100 %", () => w?.setZoomFactor(1))
    ]},
    action("Полный экран", () => win.setFullScreen(!win.isFullScreen())),
    action("Печать", () => w?.print(), "CmdOrCtrl+P"),
    section("Найти на странице", "find"),
    section("VOID Studio", "studio"),
    { label:"Дизайн браузера", submenu:Object.entries(designNames).map(([id,label]) => ({
      label, type:"radio", checked:profile === id,
      click:()=>command("prefs", {designProfile:id}).catch(console.error)
    })) },
    { type:"separator" },
    section("Настройки", "settings"), section("Справка", "keys")
  ];
  const width = win.getContentBounds().width;
  const x = Number.isFinite(position.x) ? Math.max(0, Math.min(Math.round(position.x), width - 220)) : Math.max(0, width - 220);
  const y = Number.isFinite(position.y) ? Math.max(0, Math.round(position.y)) : 60;
  Menu.buildFromTemplate(template).popup({ window:win, x, y });
}
function showMediaMenu(pos = {}) {
  const rows = media.list(active.private);
  const items = rows.length ? rows.slice(0,8).map((m) => ({
    label: (m.playing ? "▶ " : "Ⅱ ") + (m.title || m.site || m.source).slice(0,65),
    submenu: [
      {label:"Перейти к вкладке",click:()=>select(tabs.find(t=>t.id===m.tabId))},
      {label:m.playing?"Пауза":"Играть",click:()=>media.act({id:m.tabId,op:"toggle"},active.private)},
      {label:m.muted?"Включить звук":"Выключить звук",click:()=>media.act({id:m.tabId,op:"mute"},active.private)},
      {label:"Звук только здесь",click:()=>media.act({id:m.tabId,op:"solo"},active.private)},
    ]
  })) : [{label:"Нет активных источников",enabled:false}];
  const x = Number.isFinite(pos.x) ? Math.max(0,Math.round(pos.x)) : 18;
  const y = Number.isFinite(pos.y) ? Math.max(0,Math.round(pos.y + (pos.height || 0))) : 60;
  Menu.buildFromTemplate(items).popup({window:win,x,y});
}
function showQuickPanel({ name, x, y, height } = {}) {
  const open = (label, key) => ({label,click:()=>show(key)});
  const go = (item) => ({
    label:(item.title || item.url || "Страница").slice(0,65),
    click:()=>{ if (safe(item.url)) select(add(item.url,active.private)); }
  });
  let items;
  switch (name) {
    case "history":
      items = data.history.slice(0,8).map(go);
      break;
    case "bookmarks":
      items = data.bookmarks.slice(0,8).map(go);
      break;
    case "downloads":
      items = downloads.filter(d=>d.private===active.private).slice(0,6).map(d=>({
        label:(d.name || "Загрузка").slice(0,55) + " · " + (d.status || ""),
        click:()=>{ if(d.path) shell.showItemInFolder(d.path); }
      }));
      break;
    case "tabs":
      items = tabs.filter(t=>t.private===active.private).slice(-12).map(t=>({
        label:(t.title || t.url || "Новая вкладка").slice(0,60),
        click:()=>select(t)
      }));
      break;
    case "studio":
      items = ["Dark","Light","Graphite","Monochrome"].map(style=>({
        label:style, type:"radio", checked:data.prefs.style===style,
        click:()=>command("prefs",{style})
      }));
      break;
    case "settings":
      items = ["settings","studio","search","privacy","perf"].map(key=>open({
        settings:"Основные",studio:"Внешний вид",search:"Поиск",
        privacy:"Приватность",perf:"Быстродействие"
      }[key],key));
      break;
    case "profile":
      items = [open("Пространства","spaces"),open("Резервные копии","advanced"),{label:"Инкогнито",click:()=>command("private")}];
      break;
    case "store":
      items = store.list().filter(a=>a.enabled).slice(0,5).map(a=>({label:a.name,enabled:false}));
      break;
    default:
      show(name || "");
      return;
  }
  if (!items.length) items=[{label:"Пока пусто",enabled:false}];
  items.push({type:"separator"},open("Открыть раздел",name));
  Menu.buildFromTemplate(items).popup({
    window:win,
    x:Number.isFinite(x)?Math.max(0,Math.round(x)):18,
    y:Number.isFinite(y)?Math.max(0,Math.round(y+(height||0))):60
  });
}
function permissionKey(url, perm) {
  return safe(url) ? new URL(url).origin + " · " + perm : "";
}
function configure(s, priv) {
  s.setPermissionCheckHandler(
    (wc, perm, origin) =>
      (perm === "fullscreen" &&
        wc === web(active) &&
        !!wc &&
        wc.getURL().startsWith("https:") &&
        permissionKey(origin, perm) === permissionKey(wc.getURL(), perm)) ||
      (!priv &&
        allowed.has(permissionKey(origin, perm)) &&
        permissionKey(origin, perm) === permissionKey(wc?.getURL(), perm)),
  );
  s.setPermissionRequestHandler(async (wc, perm, cb, info) => {
    if (perm === "fullscreen")
      return cb(
        wc === web(active) &&
          !panel &&
          !split &&
          info.isMainFrame &&
          wc.getURL().startsWith("https:"),
      );
    const url = wc.getURL(),
      key = permissionKey(url, perm);
    if (
      !key ||
      !url.startsWith("https:") ||
      !info.isMainFrame ||
      web(active) !== wc ||
      !["media", "geolocation", "notifications"].includes(perm)
    )
      return cb(false);
    if (!priv && allowed.has(key)) return cb(true);
    let res = await dialog.showMessageBox(win, {
      message: "Разрешить доступ?",
      detail:
        new URL(url).origin +
        " · " +
        (perm === "media" ? "камера и микрофон" : perm),
      buttons: ["Запретить", "Разрешить"],
      cancelId: 0,
    });
    let ok = res.response === 1 && !wc.isDestroyed() && wc.getURL() === url;
    if (ok && !priv) allowed.set(key, true);
    cb(ok);
    emit();
  });
  s.webRequest.onBeforeRequest((d, cb) => {
    let cancel = false;
    if (data.prefs.tracking && d.resourceType !== "mainFrame" && safe(d.url))
      cancel =
        /(^|\.)(doubleclick\.net|google-analytics\.com|googletagmanager\.com|mc\.yandex\.ru|connect\.facebook\.net)$/i.test(
          new URL(d.url).hostname,
        );
    if (cancel && !priv) blocked++;
    cb({ cancel });
  });
  s.webRequest.onBeforeSendHeaders((d, cb) => {
    if (!data.prefs.cookies)
      for (let k in d.requestHeaders)
        if (k.toLowerCase() === "cookie") delete d.requestHeaders[k];
    cb({ requestHeaders: d.requestHeaders });
  });
  s.webRequest.onHeadersReceived((d, cb) => {
    if (!data.prefs.cookies)
      for (let k in d.responseHeaders)
        if (k.toLowerCase() === "set-cookie") delete d.responseHeaders[k];
    cb({ responseHeaders: d.responseHeaders });
  });
  s.on("will-download", (_, item, source) => {
    let origin = source && tabs.find((x) => web(x) === source);
    if (origin && origin.url === item.getURL()) {
      origin.url = safe(source.getURL());
      origin.loading = false;
      if (!origin.url)
        setImmediate(() => {
          if (!origin.url) {
            dispose(origin);
            layout();
            emit();
          }
        });
      layout();
      emit(true);
    }
    let d = {
      id: ++next,
      item,
      private: priv,
      name: path.basename(item.getFilename()),
      url: safe(item.getURL()),
      total: item.getTotalBytes(),
      bytes: 0,
      status: "Выбор файла",
    };
    downloads.unshift(d);
    item.setSaveDialogOptions({
      defaultPath: path.join(folder || app.getPath("downloads"), d.name),
    });
    let prev = Date.now(),
      bytes = 0;
    item.on("updated", () => {
      if (Date.now() - prev < 300) return;
      d.bytes = item.getReceivedBytes();
      d.speed = Math.round(((d.bytes - bytes) * 1000) / (Date.now() - prev));
      prev = Date.now();
      bytes = d.bytes;
      d.paused = item.isPaused();
      d.status = d.paused ? "Пауза" : "Загрузка";
      emit();
    });
    item.once("done", (_, state) => {
      d.item = null;
      d.bytes = item.getReceivedBytes();
      d.status = state;
      d.path = state === "completed" ? item.getSavePath() : "";
      emit(!priv);
    });
    emit();
  });
  return s;
}
function navigate(t, url) {
  if (!safe(url)) return;
  const urlChanged = t.url !== url;
  t.error = "";
  t.url = url;
  t.title = "";
  if (urlChanged) t.favicon = "";
  if (!t.view) {
    const ses = t.private
      ? (privateSession ??= configure(
          session.fromPartition("private-" + randomUUID()),
          true,
        ))
      : normal;
    t.view = new WebContentsView({
      webPreferences: {
        ...prefs,
        session: ses,
        preload: path.join(__dirname, "media-page.js"),
      },
    });
    const wc = web(t);
    wc.setWindowOpenHandler(({ url }) => {
      if (safe(url))
        setImmediate(() => {
          if (tabs.includes(t)) select(add(url, t.private, { space: t.space }));
        });
      return { action: "deny" };
    });
    for (let event of ["will-navigate", "will-redirect"])
      wc.on(event, (e, url) => {
        if (!safe(url)) e.preventDefault();
      });
    const updateFavicon = async (_, urls) => {
      const page = wc.getURL();
      for (const iconUrl of [...new Set(urls || [])]) try {
        if (!safe(iconUrl) || !(iconUrl.startsWith("https:") || (safe(page) && new URL(iconUrl).origin === new URL(page).origin))) continue;
        let cached = faviconCache.get(iconUrl);
        if (cached) {
          if (!wc.isDestroyed() && wc.getURL() === page) { t.favicon = cached; emit(true); }
          return;
        }
        const img = await wc.session.fetch(iconUrl, {
          credentials: "omit",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(3500),
        });
        if (!img.ok || Number(img.headers.get("content-length")) > 262144)
          continue;
        let parts = [],
          n = 0;
        for await (let chunk of img.body) {
          n += chunk.length;
          if (n > 262144) { parts = []; break; }
          parts.push(chunk);
        }
        if (!parts.length) continue;
        const icon = nativeImage.createFromBuffer(Buffer.concat(parts));
        if (!wc.isDestroyed() && wc.getURL() === page && !icon.isEmpty()) {
          t.favicon = icon.resize({ width: 16, height: 16 }).toDataURL();
          faviconCache.set(iconUrl, t.favicon);
          if (faviconCache.size > 150) faviconCache.delete(faviconCache.keys().next().value);
          emit(true);
          return;
        }
      } catch {}
    };
    wc.on("page-favicon-updated", updateFavicon);
    wc.on("enter-html-full-screen", () => {
      if (t === active) {
        fullPage = t;
        wc.executeJavaScriptInIsolatedWorld(1003, [
          {
            code: `(()=>{
          if(globalThis.voidEscape)return;
          globalThis.voidEscape=true;
          window.addEventListener('keydown',e=>{
            if(e.isTrusted && e.key==='Escape' && document.fullscreenElement)document.exitFullscreen()
          },true)
        })()`,
          },
        ]).catch(() => {});
        win.setFullScreen(true);
        layout();
      }
    });
    wc.on("leave-html-full-screen", () => {
      if (fullPage === t) {
        fullPage = null;
        win.setFullScreen(false);
        layout();
      }
    });
    wc.on("before-input-event", shortcut);
    wc.on("context-menu", (_, p) => {
      let menu = [{ role: "copy" }, { role: "paste" }, { role: "selectAll" }];
      if (safe(p.linkURL))
        menu.unshift(
          {
            label: "Открыть ссылку в новой вкладке",
            click: () => select(add(p.linkURL, t.private)),
          },
          {
            label: "Копировать ссылку",
            click: () => clipboard.writeText(p.linkURL),
          },
        );
      Menu.buildFromTemplate(menu).popup({ window: win });
    });
    wc.on("did-start-loading", () => {
      t.loading = true;
      t.error = "";
      emit();
    });
    wc.on("did-stop-loading", () => {
      t.loading = false;
      emit();
      setTimeout(() => {
        if (wc.isDestroyed() || t.favicon || !safe(wc.getURL())) return;
        wc.executeJavaScriptInIsolatedWorld(1003, [{
          code: 'Array.from(document.querySelectorAll(\'link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]\')).map(x=>x.href).filter(Boolean).slice(0,12)'
        }]).then((found) => {
          if (!wc.isDestroyed() && !t.favicon)
            updateFavicon(null, [...(Array.isArray(found) ? found : []), new URL("/favicon.ico", wc.getURL()).href]);
        }).catch(() => updateFavicon(null, [new URL("/favicon.ico", wc.getURL()).href]));
      }, 1100);
    });
    wc.on("page-title-updated", (_, title) => {
      t.title = title.slice(0, 250);
      if (!t.private && data.history[0]?.url === t.url) {
        data.history[0].title = t.title;
        lastHistory = null;
      }
      emit(true);
    });
    function visited(_, url, main = true) {
      if (main === false || !safe(url)) return;
      if (safe(t.url) && new URL(t.url).origin !== new URL(url).origin) t.favicon = "";
      t.url = url;
      t.error = "";
      t.title = wc.getTitle() || new URL(url).hostname;
      if (!t.private) {
        data.history = [
          { url, title: t.title },
          ...data.history.filter((x) => x.url !== url),
        ].slice(0, 500);
      }
      layout();
      emit(true);
    }
    wc.on("did-navigate", () => media.remove(t));
    wc.on("did-navigate", visited);
    wc.on("did-navigate-in-page", visited);
    wc.on("did-fail-load", (_, code, msg, url, main) => {
      if (main && code !== -3) {
        t.error = msg;
        t.url = safe(url) || t.url;
        layout();
        emit();
      }
    });
    wc.on("render-process-gone", () => {
      t.error = "Страница остановлена";
      layout();
      emit();
    });
  }
  const wc = web(t);
  const load = () =>
    wc.loadURL(url).catch(async (e) => {
      if (e.code !== "ERR_ABORTED" && web(t) && t.url === url) {
        t.error = e.code || "Ошибка загрузки";
        layout();
        emit();
      }
    });
  load();
  layout();
  emit(true);
}

let normal;
let fullPage;
function shortcut(e, k) {
  if (k.type !== "keyDown") return;
  if (k.control && k.shift && k.code === "KeyP") {
    e.preventDefault();
    show("commands");
    return;
  }
  if (k.code?.startsWith("Media") && panel === "media") {
    const m = media.list(active.private);
    let row = m.find((x) => x.playing) || m[0];
    const op = {
      MediaPlayPause: "toggle",
      MediaTrackNext: "next",
      MediaTrackPrevious: "prev",
    }[k.code];
    if (row && op) {
      e.preventDefault();
      media.act({ id: row.tabId, op }, active.private);
    }
    return;
  }
  let key = (k.control ? "Ctrl+" : "") + (k.shift ? "Shift+" : "") + k.code;
  if (k.alt || k.meta) return;
  let cmd =
    key === "Escape"
      ? "escape"
      : key === "F5"
        ? "reload"
        : Object.keys(hotkeys).find((id) => data.prefs.keys[id] === key);
  if (!cmd) return;
  if (cmd === "escape" && fullPage) {
    e.preventDefault();
    web(fullPage)
      ?.executeJavaScriptInIsolatedWorld(1003, [
        { code: "document.fullscreenElement && document.exitFullscreen()" },
      ])
      .catch(() => {});
    return;
  }
  if (cmd === "escape" && !panel) return;
  e.preventDefault();
  if (cmd === "address") {
    win.webContents.focus();
    win.webContents.send("focus-address");
    return;
  }
  if (["downloads", "history", "studio", "tabs", "find"].includes(cmd))
    show(cmd);
  else command(cmd).catch(console.error);
}
function init() {
  if (privateProcess) { select(add("", true)); return; }
  tabs = data.tabs.map((t) => ({ ...t, id: ++next, private: false }));
  let selected = local().find((t) => t.active) || local()[0] || add();
  for (let t of tabs) delete t.active;
  nativeTheme.themeSource = data.prefs.theme;
  select(selected);
}
const message = (msg) => dialog.showMessageBox(win, { message: msg });
const confirm = async (msg) =>
  (
    await dialog.showMessageBox(win, {
      message: msg,
      buttons: ["Отмена", "Продолжить"],
      cancelId: 0,
    })
  ).response === 1;
async function pick(ext) {
  let x = await dialog.showOpenDialog(win, {
    properties: ["openFile"],
    filters: [{ name: "VOID", extensions: ext }],
  });
  if (!x.canceled) {
    let f = x.filePaths[0];
    if (fs.statSync(f).size > 16777216)
      throw Error("Размер файла превышает 16 МБ");
    return f;
  }
}
async function command(c, v) {
  const t = active,
    w = web(t),
    p = data.prefs,
    target = tabs.find((x) => x.id === v) || t;
  switch (c) {
    case "stats":
      return services.stats();
    case "weather":
      return t.private ? {error:"Погода недоступна в инкогнито"} : services.weather(p.weatherCity, p.weatherUnit);
    case "amo":
      return services.amo(v);
    case "reset":
      if (await confirm("Вернуть стандартные параметры интерфейса и поиска?")) {
        data.prefs = clean();
        nativeTheme.themeSource = "system";
        services.backdrop(win, data.prefs);
      }
      break;
    case "mediaAction":
      media.act(v, t.private);
      return;
    case "suggest": {
      remoteSearch?.abort();
      if (
        !p.network ||
        t.private ||
        typeof v !== "string" ||
        !v.trim() ||
        v.length > 120 ||
        /[:/@]/.test(v)
      )
        return [];
      remoteSearch = new AbortController();
      try {
        const res = await require("electron").net.fetch(
          "https://suggestqueries.google.com/complete/search?client=firefox&q=" +
            encodeURIComponent(v),
          {
            credentials: "omit",
            signal: AbortSignal.any([
              remoteSearch.signal,
              AbortSignal.timeout(3000),
            ]),
          },
        );
        return (await res.json())[1]
          .slice(0, 6)
          .filter((x) => typeof x === "string");
      } catch {
        return [];
      }
    }
    case "state":
      return snapshot();
    case "mediaMenu":
      showMediaMenu(v);
      return;
    case "quickPanel":
      showQuickPanel(v);
      return;
    case "suggestPopup":
      chromePopupHeight = Number.isFinite(v) ? Math.max(0, Math.min(380, Math.round(v))) : 0;
      layout();
      return;
    case "new":
      select(add(p.start, t.private));
      break;
    case "normal":
      select(add(p.start, privateProcess));
      break;
    case "private":
      if (privateProcess) select(add("", true));
      else {
        const args = app.isPackaged ? ["--void-private"] : [app.getAppPath(), "--void-private"];
        const child = spawn(process.execPath, args, { detached:true, stdio:"ignore", windowsHide:true });
        child.unref();
      }
      break;
    case "next":
      select(local()[(local().indexOf(t) + 1) % local().length]);
      break;
    case "select":
      select(target);
      break;
    case "sleep":
      if (
        target !== t &&
        !target.pin &&
        target.view &&
        !target.loading &&
        !web(target).isCurrentlyAudible()
      ) {
        const dirty = await web(target)
          .executeJavaScriptInIsolatedWorld(1002, [
            {
              code: "!!document.querySelector('input,textarea,select,[contenteditable],iframe,video,audio,canvas')",
            },
          ])
          .catch(() => true);
        if (dirty) {
          await message(
            "Вкладка содержит поля ввода, встроенную страницу или медиа. Она останется открытой.",
          );
          return;
        }
        if (
          (await confirm(
            "Выгрузить вкладку? При открытии сайт загрузится заново. Несохранённое состояние страницы будет потеряно.",
          )) &&
          target !== active
        ) {
          if (split === target) split = null;
          dispose(target);
          target.sleeping = true;
        }
      }
      break;
    case "close":
      close(target);
      break;
    case "undo": {
      let x = closed.shift();
      if (x) select(add(x.url, false, x));
      break;
    }
    case "pin":
      target.pin = !target.pin;
      break;
    case "group": {
      let x = tabs.find((x) => x.id === v.id);
      if (x) x.group = String(v.name).slice(0, 30);
      break;
    }
    case "move": {
      let a = tabs.findIndex((x) => x.id === v[0]),
        b = tabs.findIndex((x) => x.id === v[1]);
      if (a >= 0 && b >= 0) tabs.splice(b, 0, ...tabs.splice(a, 1));
      break;
    }
    case "context": {
      const designId = data.prefs.designProfile;
      const page = web(target);
      const extras = [];
      if (["zen", "opera-gx", "edge"].includes(designId)) extras.push({
        label: "Разделить экран с этой вкладкой",
        enabled: target !== active && !!target.url && target.space === active.space,
        click: () => command("split", target.id),
      });
      if (["chrome", "firefox", "opera", "opera-gx", "vivaldi", "brave", "edge"].includes(designId)) extras.push({
        label: "Копировать адрес вкладки", enabled: !!target.url,
        click: () => clipboard.writeText(target.url),
      });
      if (["firefox", "opera", "opera-gx", "vivaldi", "brave"].includes(designId)) extras.push({
        label: page?.isAudioMuted() ? "Включить звук вкладки" : "Отключить звук вкладки",
        enabled: !!page, click: () => page.setAudioMuted(!page.isAudioMuted()),
      });
      Menu.buildFromTemplate([
        {
          label: target.pin ? "Открепить" : (designId === "arc" ? "Закрепить в избранном" : "Закрепить"),
          click: () => command("pin", v),
        },
        {
          label: "Дублировать",
          click: () => select(add(target.url, target.private)),
        },
        {
          label: "Группа вкладок…",
          click: () => {
            select(target);
            show("group");
          },
        },
        {
          label: "Переместить в",
          submenu: data.spaces.map((sp, i) => ({
            label: sp.name,
            enabled: i !== target.space,
            click: () => {
              target.space = i;
              select(target);
            },
          })),
        },
        ...extras,
        {
          label: "Вернуть закрытую вкладку",
          enabled: !!closed.length,
          click: () => command("undo"),
        },
        { label: "Закрыть", click: () => close(target) },
      ]).popup({ window: win });
      break;
    }
    case "split":
      if (split) {
        split = null;
        break;
      }
      if (
        !w ||
        !target.url ||
        target === t ||
        target.private !== t.private ||
        target.space !== t.space
      )
        return;
      split = target;
      panel = "";
      if (!target.view) navigate(target, target.url);
      break;
    case "space":
      if (data.spaces[v]) {
        data.space = v;
        select(local().find((x) => x.last) || local()[0] || add());
      }
      break;
    case "shiftSpace": {
      let i = data.space,
        j = i + v;
      if (!data.spaces[j]) return;
      [data.spaces[i], data.spaces[j]] = [data.spaces[j], data.spaces[i]];
      for (let x of [...tabs, ...closed])
        x.space = x.space === i ? j : x.space === j ? i : x.space;
      data.space = j;
      break;
    }
    case "create":
      if (v.trim() && data.spaces.length < 40) {
        data.spaces.push({ name: v.trim().slice(0, 48), style: p.style });
        data.space = data.spaces.length - 1;
        select(add());
      }
      break;
    case "rename":
      if (v.trim()) data.spaces[data.space].name = v.trim().slice(0, 48);
      break;
    case "deleteSpace":
      if (
        data.spaces.length > 1 &&
        (await confirm(
          "Удалить пространство и переместить вкладки в первое оставшееся?",
        ))
      ) {
        let old = data.space;
        data.spaces.splice(old, 1);
        for (let x of [...tabs, ...closed])
          x.space = x.space === old ? 0 : x.space > old ? x.space - 1 : x.space;
        select(t);
      }
      break;
    case "go": {
      let url = address(v, p, t.private);
      if (!url)
        return message(
          "Проверьте адрес. Разрешены HTTP и HTTPS без пароля.",
        ).then(() => {});
      panel = "";
      split = null;
      navigate(t, url);
      web(t).focus();
      break;
    }
    case "back":
      if (w?.navigationHistory.canGoBack()) w.navigationHistory.goBack();
      break;
    case "forward":
      if (w?.navigationHistory.canGoForward()) w.navigationHistory.goForward();
      break;
    case "reload":
      if (t.error) navigate(t, t.url);
      else w?.reload();
      break;
    case "home":
      select(add(p.start, t.private));
      break;
    case "bookmark":
      if (t.url && !t.private) {
        let i = data.bookmarks.findIndex((x) => x.url === t.url);
        if (i < 0)
          data.bookmarks = [
            { url: t.url, title: t.title || t.url },
            ...data.bookmarks,
          ];
        else data.bookmarks = data.bookmarks.filter((_, index) => index !== i);
      }
      break;
    case "remove":
      data.bookmarks = data.bookmarks.filter((b) => b.url !== v);
      break;
    case "clearHistory":
      data.history = [];
      closed = [];
      break;
    case "siteInfo": {
      if (!w || !safe(w.getURL())) return;
      const url = w.getURL();
      return {
        origin: new URL(url).origin,
        count: (await w.session.cookies.get({ url })).length,
      };
    }
    case "clearSite": {
      if (!w || !safe(w.getURL())) return;
      const origin = new URL(w.getURL()).origin;
      if (
        await confirm(
          "Очистить локальные данные " +
            origin +
            "? Cookies других поддоменов этого сайта также могут удалиться.",
        )
      ) {
        if (w.isDestroyed()) return;
        await w.session.clearStorageData({ origin });
        for (const key of allowed.keys())
          if (key.startsWith(origin + " · ")) allowed.delete(key);
        show("");
      }
      break;
    }
    case "resetKeys":
      data.prefs.keys = { ...hotkeys };
      break;
    case "clear":
      if (
        await confirm(
          "Очистить cookies, кэш и локальные данные обычных сайтов? Потребуется снова войти в аккаунты.",
        )
      ) {
        await normal.clearStorageData();
        await normal.clearCache();
        await normal.clearAuthCache();
        allowed.clear();
      }
      break;
    case "revoke":
      allowed.delete(v);
      break;
    case "panel":
      if (v === "menu") { showCompactMenu(); return; }
      show(v === panel ? "" : v);
      return;
    case "browserMenu":
      showCompactMenu(v);
      return;
    case "escape":
      w?.stopFindInPage("clearSelection");
      show("");
      return;
    case "welcome":
      data.welcomed = true;
      show("");
      break;
    case "tutorial":
      data.welcomed = false;
      show("");
      break;
    case "prefs":
      data.prefs = clean({ ...p, ...v });
      if (v.style === "Light") data.prefs.theme = "light";
      else if (["Dark", "Graphite", "Monochrome"].includes(v.style)) data.prefs.theme = "dark";
      services.backdrop(win, data.prefs);
      updateTitlebar();
      nativeTheme.themeSource = data.prefs.theme;
      if (v.style) data.spaces[data.space].style = data.prefs.style;
      break;
    case "addon":
      await store.manage(win, v);
      break;
    case "favorite":
      if (Number.isInteger(v) && v >= 0 && v < 44)
        data.favorites = data.favorites.includes(v)
          ? data.favorites.filter((i) => i !== v)
          : [...data.favorites, v];
      break;
    case "background":
      if (/^art-([0-9]|[1-3][0-9]|4[0-3])$|^#[0-9a-f]{6}$/.test(v)) {
        data.spaces[data.space].wall = v;
        if (v.startsWith("art-"))
          data.recentWalls = [
            +v.slice(4),
            ...data.recentWalls.filter((x) => x !== +v.slice(4)),
          ].slice(0, 12);
        panel = "";
      }
      break;
    case "wall": {
      let f = await pick(["jpg", "jpeg", "png", "webp"]);
      if (!f) return;
      let img = nativeImage.createFromPath(f);
      if (img.isEmpty()) throw Error("Ошибка изображения");
      let name = "wall-" + randomUUID() + ".png";
      fs.writeFileSync(
        file(name),
        img.resize({ width: Math.min(img.getSize().width, 2400) }).toPNG(),
      );
      data.spaces[data.space].wall = name;
      break;
    }
    case "noWall":
      data.spaces[data.space].wall = "";
      break;
    case "wallData": {
      let name = data.spaces[data.space].wall;
      if (!name?.startsWith("wall-")) return "";
      if (wallCache?.name !== name) {
        let bytes = await fs.promises.readFile(file(name)).catch(() => null);
        if (!bytes) return "";
        wallCache = {
          name,
          url: "data:image/png;base64," + bytes.toString("base64"),
        };
      }
      return wallCache.url;
    }
    case "folder": {
      let d = await dialog.showOpenDialog(win, {
        properties: ["openDirectory"],
      });
      if (!d.canceled) folder = d.filePaths[0];
      break;
    }
    case "download": {
      let d = downloads.find((d) => d.id === v.id);
      if (!d) return;
      if (v.op === "pause" && d.item) {
        if (d.item.isPaused()) d.item.resume();
        else d.item.pause();
        d.paused = d.item.isPaused();
      }
      if (v.op === "show" && d.path) shell.showItemInFolder(d.path);
      if (v.op === "retry" && d.url && d.private === t.private)
        (d.private ? privateSession : normal)?.downloadURL(d.url);
      if (v.op === "remove") {
        d.item?.cancel();
        downloads = downloads.filter((x) => x !== d);
      }
      break;
    }
    case "find":
      if (w && v) {
        w.findInPage(v);
        show("");
      }
      return;
    case "qr":
      return t.url ? require("qrcode").toDataURL(t.url) : "";
    case "read":
      if (w)
        return w.executeJavaScriptInIsolatedWorld(1001, [
          {
            code:
              "(()=>{" +
              fs.readFileSync(path.join(__dirname, "Readability.js"), "utf8") +
              "\n;const r=new Readability(document.cloneNode(true)).parse();return r&&{title:r.title,text:r.textContent.slice(0,1000000)}})()",
          },
        ]);
      return;
    case "pip":
      if (w)
        return w.executeJavaScriptInIsolatedWorld(
          1001,
          [
            {
              code: "(async()=>{try{let v=document.querySelector('video');if(!v)return false;if(document.pictureInPictureElement)await document.exitPictureInPicture();else await v.requestPictureInPicture();return true}catch{return false}})()",
            },
          ],
          true,
        );
      return false;
    case "export":
    case "backup": {
      let html = c === "export",
        x = await dialog.showSaveDialog(win, {
          defaultPath: html ? "VOID.html" : "VOID.json",
        });
      if (!x.canceled) {
        const esc = (s) =>
          s
            .replaceAll("&", "&amp;")
            .replaceAll('"', "&quot;")
            .replaceAll("<", "&lt;");
        fs.writeFileSync(
          x.filePath,
          html
            ? '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<DL><p>\n' +
                data.bookmarks
                  .map(
                    (b) =>
                      '<DT><A HREF="' +
                      esc(b.url) +
                      '">' +
                      esc(b.title) +
                      "</A>",
                  )
                  .join("\n") +
                "\n</DL>"
            : JSON.stringify({
                ...backup(),
                tabs: v ? backup().tabs : [],
                format: "VOID-1",
              }),
        );
      }
      break;
    }
    case "restore": {
      let f = await pick(["json"]);
      if (!f) return;
      let input = JSON.parse(fs.readFileSync(f, "utf8"));
      if (input.format !== "VOID-1") throw Error("Неизвестный формат");
      let restored = profile(input);
      if (
        await confirm(
          "Заменить текущие вкладки и настройки? Закладок в копии — " +
            restored.bookmarks.length,
        )
      ) {
        for (let x of tabs) dispose(x);
        clearPrivate();
        closed = [];
        data = { ...restored, history: data.history, welcomed: true };
        init();
      }
      break;
    }
    case "import": {
      let f = await pick(["html", "htm"]);
      if (f) return fs.readFileSync(f, "utf8");
      return "";
    }
    case "merge": {
      let urls = new Set(data.bookmarks.map((b) => b.url));
      let list = items(v).filter((b) => !urls.has(b.url) && urls.add(b.url));
      if (!list.length) {
        await message("Новых закладок в HTML нет");
        return;
      }
      if (
        await confirm(
          "Добавить закладки из HTML без повторов? Всего " +
            list.length +
            "\n" +
            list
              .slice(0, 4)
              .map((x) => x.title.slice(0, 80))
              .join("\n"),
        )
      )
        data.bookmarks = data.bookmarks.concat(list);
      break;
    }
    default:
      return;
  }
  layout();
  emit(true);
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(async () => {
    app.configureHostResolver({
      enableBuiltInResolver: true,
      enableHappyEyeballs: true,
      secureDnsMode: "automatic",
      secureDnsServers: ["https://cloudflare-dns.com/dns-query", "https://dns.google/dns-query"],
    });
    try {
      const saved = JSON.parse(fs.readFileSync(stateFile, "utf8"));
      data = profile(saved);
      if (
        typeof saved.folder === "string" &&
        /^[a-z]:[\\/]/i.test(saved.folder)
      )
        folder = saved.folder;
      if (Array.isArray(saved.savedFiles))
        downloads = saved.savedFiles
          .slice(0, 100)
          .filter(
            (d) =>
              typeof d?.path === "string" &&
              /^[a-z]:[\\/]/i.test(d.path) &&
              Number.isSafeInteger(d.bytes),
          )
          .map((d) => ({
            id: ++next,
            private: false,
            path: d.path,
            bytes: d.bytes,
            total: d.bytes,
            status: "completed",
            name: path.basename(d.path),
          }));
    } catch {
      data = profile();
    }
    if (privateProcess) {
      data = profile();
      data.welcomed = true;
      data.prefs.theme = "dark";
      data.prefs.style = "Monochrome";
      data.prefs.network = false;
      data.prefs.restore = false;
    }
    if (!data.prefs.restore) data.tabs = data.tabs.filter((t) => t.pin);
    normal = configure(session.fromPartition("persist:void"), false);
    await store.init(normal);
    win = new BrowserWindow({
      width: 1260,
      height: 810,
      minWidth: 790,
      minHeight: 520,
      backgroundColor: "#1a2021",
      titleBarStyle: "hidden",
      titleBarOverlay: { color:"#20242b", symbolColor:"#e9edf4", height:32 },
      icon: path.join(__dirname, "void.ico"),
      webPreferences: { ...prefs, preload: path.join(__dirname, "preload.js") },
    });
    services.backdrop(win, data.prefs);
    updateTitlebar();
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    ipcMain.on("ui-key", (e, key) => {
      if (
        e.sender === win.webContents &&
        e.senderFrame === win.webContents.mainFrame &&
        data.welcomed
      )
        shortcut(e, key);
    });
    ipcMain.handle("command", async (e, c, v) => {
      if (
        e.sender !== win.webContents ||
        e.senderFrame !== win.webContents.mainFrame
      )
        return;
      try {
        return await command(c, v);
      } catch (err) {
        console.error(err.message);
        await message(err.message);
      }
    });
    win.on("resize", layout);
    nativeTheme.on("updated", () => { updateTitlebar(); emit(); });
    win.on("close", () => {
      quitting = true;
      persist();
      for (let t of tabs) dispose(t);
    });
    app.on("second-instance", () => {
      win.restore();
      win.focus();
    });
    init();
    win.loadFile(path.join(__dirname, "ui.html"));
  });
app.on("window-all-closed", () => app.quit());
if (privateProcess) app.on("quit", () => {
  const helper = spawn(process.execPath, [path.join(__dirname, "clean-private.js"), privateDataRoot], {
    env:{ ...process.env, ELECTRON_RUN_AS_NODE:"1" },
    detached:true, windowsHide:true, stdio:"ignore"
  });
  helper.unref();
});
