const startupTrace = { engine: "Electron/Chromium", geckoReadyMs: null, firstContentReadyMs: null,
  milestones: { mainEntryMs: process.uptime() * 1000 } };
const startupMark = name => { startupTrace.milestones[name] = process.uptime() * 1000; };
const services = require("./services");
const store = require("./store");
const localSpeech = require("./local-speech");
const { inspectForm } = require("./ai-form");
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
  globalShortcut,
  Notification,
} = require("electron");
const {
  safe,
  address,
  profile,
  items,
  clean,
  cleanGradient,
  engines,
  hotkeys,
} = require("./profile");
const {
  designProfiles,
  sideDesignProfile,
  dockDesignProfile,
  unifiedDesignProfile,
  statusBarDesignProfile,
} = require("./design-profiles/profiles");
const widgetState = require("./widget-state");
const VoidAdBlocker = require("./adblock");
const privacyPolicy = require("./privacy-policy");
const importer = require("./importer");
const downloader = require("./downloader");
const { VoidAI } = require("./ai");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  { spawn } = require("node:child_process"),
  { randomUUID } = require("node:crypto");
const privateProcess = process.argv.includes("--void-private");
const detachedProcess = process.argv.includes("--void-detached");
const argUrl = (process.argv.find((a) => a.startsWith("--void-url=")) || "").slice(11);
const argProfile = (process.argv.find((a) => a.startsWith("--void-profile=")) || "").slice(15);
const argScheme = (process.argv.find((a) => a.startsWith("--void-scheme=")) || "").slice(14);
// Preserve existing data identity across the product rename.
if (!process.argv.some(a=>a==="--user-data-dir"||a.startsWith("--user-data-dir="))) app.setPath("userData", path.join(app.getPath("appData"), "VOID Browser"));
app.setName("P · A · E · S");
const privateDataRoot = privateProcess ? fs.mkdtempSync(path.join(os.tmpdir(), "void-stealth-")) : "";
if (privateProcess) app.setPath("userData", privateDataRoot);
if (process.env.PORTABLE_EXECUTABLE_DIR) {
  const folder = path.join(process.env.PORTABLE_EXECUTABLE_DIR, "VOID Profile");
  fs.mkdirSync(folder, { recursive: true });
  app.setPath("userData", folder);
}
if (process.platform === "win32") app.setAppUserModelId("space.void.browser");
app.enableSandbox();
app.commandLine.appendSwitch("site-per-process");
app.commandLine.appendSwitch("enable-transparent-visuals");
// Performance optimizations for YouTube & heavy media sites (zero security weakened)
app.commandLine.appendSwitch("enable-quic");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-parallel-downloading");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
app.commandLine.appendSwitch("enable-features", "BackForwardCache,CanvasOopRasterization,ParallelDownloading");
app.commandLine.appendSwitch("enable-tcp-fast-open");
const FORBIDDEN_FLAGS = /^(?:--no-sandbox|--disable-web-security|--disable-site-isolation-trials|--allow-running-insecure-content|--ignore-certificate-errors|--remote-debugging-port)/i;
let startupSavedState;
try {
  const early = JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "state.json"), "utf8"));
  startupSavedState = early;
  const rawFlags = [early?.prefs?.chromiumFlags || "", early?.prefs?.launchArgs || ""].join(" ");
  for (const tok of rawFlags.split(/\s+/).filter(Boolean).slice(0, 12)) {
    if (!FORBIDDEN_FLAGS.test(tok) && /^--[a-z0-9-]+(?:=[a-z0-9.,:_-]+)?$/i.test(tok)) {
      const [k, v] = tok.slice(2).split("=");
      if (v !== undefined) app.commandLine.appendSwitch(k, v);
      else app.commandLine.appendSwitch(k);
    }
  }
} catch {}
const file = (n) => path.join(app.getPath("userData"), n);
const stateFile = file("state.json");
const speechConfigFile = file("local-speech.json");
function readSpeechConfig() {
  try { return JSON.parse(fs.readFileSync(speechConfigFile,"utf8")); } catch {}
  const dir=app.isPackaged ? path.join(process.resourcesPath,"speech") : path.join(__dirname,"..",".tools","void-speech","runtime");
  return {exe:path.join(dir,"whisper-cli.exe"),model:path.join(dir,"ggml-base.bin")};
}
let speechBusy = false;
let data,
  win,
  popupWin,
  adblocker,
  ai,
  active,
  split,
  panel = "",
  next = 0,
  timer,
  quitting = false,
  zenPeeking = false,
  aiOpen = false,
  bmEdgeOpen = false,
  bossHidden = false,
  privateSession,
  blocked = 0,
  chromePopupHeight = 0,
  folder = "",
  readabilityCache = "",
  persistQueue = false,
  persistWriting = false,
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
const blockedNotifications = new WeakMap();
const grantedNotifications = new WeakMap();
function notificationBlocks(s) {
  if (!blockedNotifications.has(s)) blockedNotifications.set(s, new Set());
  return blockedNotifications.get(s);
}
function notificationGrants(s) {
  if (!grantedNotifications.has(s)) grantedNotifications.set(s, new Set());
  return grantedNotifications.get(s);
}
const web = (t) => t?.view?.webContents;
let extensionTabs;
function incomingLink(argv) {
  return argv.slice(1).map(safe).find(Boolean);
}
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
function serializeState() {
  return JSON.stringify({
    ...backup(),
    history: data.history,
    folder,
    savedFiles: downloads
      .filter((d) => !d.private && d.path)
      .slice(0, 100)
      .map(({ path: pth, bytes, url }) => ({ path: pth, bytes, url: url || "" })),
  });
}
function persistSync() {
  clearTimeout(timer);
  if (detachedProcess || !data) return;
  try {
    fs.writeFileSync(stateFile + ".tmp", serializeState());
    fs.renameSync(stateFile + ".tmp", stateFile);
  } catch (e) {
    console.error(e.message);
  }
}
async function persist() {
  clearTimeout(timer);
  if (detachedProcess || !data) return;
  if (persistWriting) { persistQueue = true; return; }
  persistWriting = true;
  try {
    const payload = serializeState();
    await fs.promises.writeFile(stateFile + ".tmp", payload);
    await fs.promises.rename(stateFile + ".tmp", stateFile);
  } catch (e) {
    console.error(e.message);
  } finally {
    persistWriting = false;
    if (persistQueue) { persistQueue = false; persist(); }
  }
}
function getPageConfig() {
  const p = data?.prefs || {};
  return {
    autoCopySelection: !!p.autoCopySelection,
    middleClickPaste: !!p.middleClickPaste,
    altClickSaveImage: p.altClickSaveImage !== false,
    videoToolbar: p.videoToolbar !== false,
    siteDarkMode: !!p.siteDarkMode,
    siteDarkIntensity: p.siteDarkIntensity ?? 85,
    siteDarkExclude: p.siteDarkExclude || "",
    eyeCareMode: !!p.eyeCareMode,
    eyeCareStrength: p.eyeCareStrength ?? 28,
    superDrag: !!p.superDrag,
    superDragLinkDir: p.superDragLinkDir || "right",
    superDragTextDir: p.superDragTextDir || "left",
    superDragImgAction: p.superDragImgAction || "open",
  };
}
function pushPageConfig() {
  const cfg = getPageConfig();
  for (const t of tabs) {
    const wc = web(t);
    if (wc && !wc.isDestroyed()) {
      try { wc.send("void-page-config", cfg); } catch {}
    }
  }
}
function voidLogoIconPath(num) {
  const raw = path.join(__dirname, "branding", "paes-mark.ico");
  const unpacked = raw.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
  if (fs.existsSync(unpacked)) return unpacked;
  return fs.existsSync(raw) ? raw : path.join(__dirname, "branding", "paes-mark.ico");
}
function applyAppLogoIcon(num) {
  try {
    const ico = voidLogoIconPath(1);
    if (win && !win.isDestroyed()) win.setIcon(ico);
    if (process.platform === "win32") app.setAppUserModelId("space.void.browser");
    return ico;
  } catch {
    return path.join(__dirname, "branding", "paes-mark.ico");
  }
}
function toElectronAccel(combo) {
  return String(combo || "")
    .replace(/\bComma\b/g, ",")
    .replace(/\bPeriod\b/g, ".")
    .replace(/\bSlash\b/g, "/")
    .replace(/\bMinus\b/g, "-")
    .replace(/\bEqual\b/g, "=")
    .replace(/\bBracketLeft\b/g, "[")
    .replace(/\bBracketRight\b/g, "]")
    .replace(/\bKey([A-Z])\b/g, "$1")
    .replace(/\bDigit([0-9])\b/g, "$1")
    .replace(/\bArrowLeft\b/g, "Left")
    .replace(/\bArrowRight\b/g, "Right")
    .replace(/\bArrowUp\b/g, "Up")
    .replace(/\bArrowDown\b/g, "Down")
    .replace(/\bCtrl\+/g, "CommandOrControl+")
    .replace(/\bWin\+/g, "Super+");
}
function toggleBossKey() {
  if (!win || win.isDestroyed()) return;
  bossHidden = !bossHidden;
  if (bossHidden) {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.hide();
    }
    for (const t of tabs) {
      const wc = web(t);
      if (wc && !wc.isDestroyed()) {
        t._bossMuted = wc.isAudioMuted();
        wc.setAudioMuted(true);
      }
    }
  } else {
    win.show();
    win.focus();
    for (const t of tabs) {
      const wc = web(t);
      if (wc && !wc.isDestroyed() && t._bossMuted === false) wc.setAudioMuted(false);
    }
  }
}
let registeredBoss = "";
function registerBossKey() {
  try {
    if (registeredBoss) { globalShortcut.unregister(registeredBoss); registeredBoss = ""; }
    const accel = toElectronAccel(data?.prefs?.keys?.bossKey || "Ctrl+Shift+KeyB");
    if (accel && globalShortcut.register(accel, toggleBossKey)) registeredBoss = accel;
  } catch {}
}
function getReadabilitySource() {
  if (!readabilityCache) {
    readabilityCache = fs.readFileSync(path.join(__dirname, "Readability.js"), "utf8");
  }
  return readabilityCache;
}
function injectUserAssets(t) {
  const wc = web(t);
  const url = wc?.getURL() || "";
  if (!wc || wc.isDestroyed() || !safe(url)) return;
  const host = new URL(url).hostname.toLowerCase();
  const styles = (data.userStyles || []).filter((x) => x.enabled !== false && x.host && (x.host === "*" || host === x.host || host.endsWith("." + x.host)));
  for (const st of styles) {
    wc.insertCSS(st.css, { cssOrigin: "user" }).catch(() => {});
  }
  if (data.prefs.userScriptsEnabled) {
    const scripts = (data.userScripts || []).filter((x) => x.enabled && x.host && (x.host === "*" || host === x.host || host.endsWith("." + x.host)));
    for (const sc of scripts) {
      wc.executeJavaScriptInIsolatedWorld(1004, [{ code: sc.js }]).catch(() => {});
    }
  }
}
let lastHistory, lastBookmarks, pendingFrame, wallCache, remoteSearch, lastTitlebarKey = "";
const faviconCache = new Map();
const getFaviconCacheFile = () => path.join(app.getPath("userData"), "favicon-cache.json");
let favSaveTimer = null;
function loadFaviconCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(getFaviconCacheFile(), "utf8"));
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw).slice(0, 300)) {
        if (typeof v === "string" && v.startsWith("data:image/")) faviconCache.set(k, v);
      }
    }
  } catch {}
}
function saveFaviconCache() {
  if (favSaveTimer) return;
  favSaveTimer = setTimeout(() => {
    favSaveTimer = null;
    try {
      const obj = {};
      for (const [k, v] of [...faviconCache.entries()].slice(-300)) obj[k] = v;
      fs.writeFileSync(getFaviconCacheFile(), JSON.stringify(obj));
    } catch {}
  }, 1500);
}
function applyCachedFavicon(url, dataUrl) {
  if (!url || !dataUrl || !safe(url)) return;
  const origin = new URL(url).origin;
  faviconCache.set(origin, dataUrl);
  if (faviconCache.size > 300) faviconCache.delete(faviconCache.keys().next().value);
  saveFaviconCache();
  let changedBm = false, changedHist = false;
  for (const bm of data.bookmarks) {
    if (!bm.favicon && safe(bm.url) && new URL(bm.url).origin === origin) { bm.favicon = dataUrl; changedBm = true; }
  }
  for (const h of data.history) {
    if (!h.favicon && safe(h.url) && new URL(h.url).origin === origin) { h.favicon = dataUrl; changedHist = true; }
  }
  if (changedBm) lastBookmarks = null;
  if (changedHist) lastHistory = null;
}
const media = new (require("./media"))(
  () => tabs,
  () => emit(),
);
function snapshot() {
  const nav = web(active)?.navigationHistory;
  return {
    ...data,
    material: services.material(),
    media: media.list(active.private, active.id),
    adblock: adblocker ? adblocker.info(active?.url || "") : { blockedTotal: blocked, blockedSession: blocked, enabled: data.prefs.tracking },
    zoom: Math.round((web(active)?.getZoomFactor() || 1) * 100),
    extensions: store.list(),
    activeId: active.id,
    split: split?.id,
    panel,
    blocked,
    folder,
    engines: Object.keys(engines),
    allowed: [...allowed.keys()],
    blockedNotifications: [...notificationBlocks(normal)],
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
      if (popupWin && !popupWin.isDestroyed() && popupWin.isVisible() && lastPopupKind === "media") {
        const signature = JSON.stringify(frame.media);
        if (signature !== lastMediaPopupSignature) {
          lastMediaPopupSignature = signature;
          popupWin.webContents.send("popup-media-state", frame.media);
        }
      }
    }
  }, 48);
  if (save) {
    clearTimeout(timer);
    timer = setTimeout(persist, 350);
  }
}
function layout() {
  if (quitting || !win || !active) return;
  const p = data.prefs,
    id = p.designProfile,
    [width, height] = win.getContentSize(),
    side = sideDesignProfile(p),
    left = (side
      ? (id === "zen" ? (p.collapsed ? (zenPeeking ? Math.min(p.width, 188) : 6) : Math.min(p.width, 188)) : (p.collapsed ? 56 : p.width))
      : (dockDesignProfile(p) ? 44 : 0)) + (bmEdgeOpen && !side && !panel ? 252 : 0),
    topHeights = {
      chrome: 76, firefox: 82, edge: side ? 42 : 80, safari: 76,
      opera: 80, "opera-gx": 80, brave: p.braveToolbarHidden ? 38 : 82, vivaldi: 74,
      arc: 44, zen: active?.url && !panel && !active.error ? 32 : 0,
      void: side ? 47 : 92,
    };
  const cwsMatch = /^https:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/[^?#]*\/([a-p]{32})(?:[/?#]|$)/i.exec(active?.url || "");
  const storeBarH = cwsMatch && !panel ? 38 : 0;
  const bmBarH = p.bookmarksBar && !active?.private && !p.bmAutoHide && !panel && id !== "zen" ? 32 : 0;
  const bottomStripH = !side && p.tabPosition === "bottom" && id === "void" ? 40 : 0;
  const top = (id === "zen"
      ? ((split || storeBarH) && !panel ? 32 : topHeights.zen) + storeBarH
      : (topHeights[id] ?? 80) - bottomStripH + bmBarH + (split && !panel ? 32 : 0) + storeBarH) + chromePopupHeight,
    bottom = (statusBarDesignProfile(p) ? 24 : (id === "arc" ? 8 : (id === "zen" && active?.url && !panel ? 6 : 0))) + bottomStripH,
    insetRight = (id === "arc" ? 8 : (id === "zen" && active?.url && !panel ? 6 : 0)) + (aiOpen && !panel ? Math.min(404, Math.floor(width * 0.45)) : 0);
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
    const availW = Math.max(100, width - left - insetRight);
    const availH = Math.max(100, height - top - bottom);
    let w = Math.floor(availW / visible.length);
    const nextBounds = fullPage === t
      ? { x: 0, y: 0, width, height }
      : {
          x: left + i * w,
          y: top,
          width: w - (i === 0 && split ? 2 : 0),
          height: availH,
        };
    const bKey = `${nextBounds.x},${nextBounds.y},${nextBounds.width},${nextBounds.height}`;
    if (t._boundsKey !== bKey) {
      t._boundsKey = bKey;
      t.view.setBounds(nextBounds);
    }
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
    lastActiveAt: Date.now(),
  };
  tabs.push(t);
  return t;
}
function select(t) {
  if (!t) return;
  store.closeExtensionPopup();
  if (active && tabs.includes(active)) { active.last = true; active.lastActiveAt = Date.now(); }
  for (let other of tabs) if (other.space === t.space) other.last = other === t;
  remoteSearch?.abort();
  active = t;
  t.lastActiveAt = Date.now();
  data.space = t.space;
  panel = "";
  split = null;
  if (t.url && !t.view) {
    t.sleeping = false;
    navigate(t, t.url);
  }
  if (!t.private && web(t)) extensionTabs?.selectTab(web(t));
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
  if (!t.private) {
    closed.unshift(snapshotTab(t));
    closed.length = Math.min(25, closed.length);
  }
  tabs = tabs.filter((x) => x !== t);
  dispose(t);
  if ((privateProcess || detachedProcess) && !tabs.length) { win.close(); return; }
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
async function fetchBookmarkFavicon(url) {
  try {
    if (!safe(url) || !normal) return "";
    const host = new URL(url).hostname;
    const candidates = [
      `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host)}`,
      new URL("/favicon.ico", url).href,
    ];
    for (const iconUrl of candidates) {
      try {
        const res = await normal.fetch(iconUrl, {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        if (!buf.length || buf.length > 262144) continue;
        const img = nativeImage.createFromBuffer(buf);
        if (img.isEmpty()) continue;
        return img.resize({ width: 32, height: 32 }).toDataURL();
      } catch {}
    }
  } catch {}
  return "";
}
function ensureBookmarkFavicons() {
  for (const bm of data.bookmarks) {
    if (!bm.favicon && safe(bm.url)) {
      fetchBookmarkFavicon(bm.url).then((icon) => {
        if (icon && data.bookmarks.includes(bm) && !bm.favicon) {
          bm.favicon = icon;
          lastBookmarks = null;
          emit(true);
        }
      }).catch(() => {});
    }
  }
}
function show(name) {
  panel = name;
  layout();
  emit();
  if (name) win.webContents.focus();
}
const isGlassActive = () => Boolean(data?.prefs?.glass);
function updateTitlebar() {
  const glassOn = isGlassActive();
  const light = data.prefs.theme === "light" ||
    (data.prefs.theme === "system" && !nativeTheme.shouldUseDarkColors) ||
    ["Light","Paper"].includes(data.prefs.style);
  const chromeColors = {
    zen: "#121013", chrome: "#1f2228", firefox: "#1c1b22", brave: "#17181c",
    opera: "#1a1c22", "opera-gx": "#0d0c11", vivaldi: "#232429",
    edge: "#202020", arc: "#a97387", safari: light ? "#eef0f3" : "#262629",
    void: light ? "#ebeef3" : "#0f1218",
  };
  const styleColors = {Dark:"#121416",Night:"#121416",Graphite:"#252a2e",Loft:"#252a2e",Monochrome:"#101010",Light:"#e5e7e8",Paper:"#e5e7e8"};
  const color = glassOn
    ? "#00000000"
    : chromeColors[data.prefs.designProfile] ||
      (data.prefs.style === "Custom" ? data.prefs.customBar : styleColors[data.prefs.style]) ||
      (light ? "#e5e7e8" : "#20242b");
  const isSide = data.prefs.designProfile === "zen" || data.prefs.designProfile === "arc" || (data.prefs.designProfile === "void" && data.prefs.zen) || (data.prefs.designProfile === "edge" && data.prefs.verticalTabs);
  const height = isSide ? 44 : 36;
  const symbolColor = light ? "#1f242b" : "#e9edf4";
  const tbKey = `${color}|${symbolColor}|${glassOn ? 1 : 0}|${height}`;
  if (lastTitlebarKey === tbKey) return;
  lastTitlebarKey = tbKey;
  win?.setTitleBarOverlay({ color, symbolColor, height });
}
let lastPopupKind = "";
let lastMediaPopupSignature = "";
let lastPopupClosedAt = 0;
let popupAnchor = null;
let extensionMenuAnchor = null;
function closePopup() {
  if (popupWin && !popupWin.isDestroyed() && popupWin.isVisible()) {
    lastPopupClosedAt = Date.now();
    popupWin.hide();
  }
}
function ensurePopup() {
  if (popupWin && !popupWin.isDestroyed()) return popupWin;
  popupWin = new BrowserWindow({
    parent: win,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: false,
    thickFrame: false,
    paintWhenInitiallyHidden: true,
    backgroundColor: "#00000000",
    width: 320,
    height: 460,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "popup-preload.js"),
    },
  });
  popupWin.on("blur", () => {
    if (popupWin && !popupWin.isDestroyed() && popupWin.isVisible()) {
      lastPopupClosedAt = Date.now();
      popupWin.hide();
    }
  });
  popupWin.loadFile(path.join(__dirname, "popup.html"));
  return popupWin;
}
function buildPopupPayload(kind, extra = {}) {
  const w = web(active);
  const light = data.prefs.theme === "light" ||
    (data.prefs.theme === "system" && !nativeTheme.shouldUseDarkColors) ||
    ["Light", "Paper"].includes(data.prefs.style);
  return {
    kind,
    profile: data.prefs.designProfile,
    light,
    isPrivate: !!active?.private,
    activeUrl: active?.url || "",
    spaceName: data.spaces[data.space]?.name || "Space",
    collapsed: !!data.prefs.collapsed,
    verticalTabs: !!data.prefs.verticalTabs,
    zoom: Math.round((w?.getZoomFactor() || 1) * 100),
    prefs: data.prefs,
    metrics: kind === "gxcontrol" ? services.stats() : undefined,
    adblock: adblocker ? adblocker.info(active?.url || "") : { blockedTotal: blocked, blockedSession: blocked, enabled: true },
    media: media.list(active.private, active.id),
    extensions: store.list(),
    history: data.history.slice(0, 60),
    bookmarks: data.bookmarks.slice(0, 80),
    downloads: downloads.filter((d) => d.private === active.private).slice(0, 30).map(({ item, ...d }) => d),
    tabs: tabs.filter((x) => x.private === active.private).map(({ view, ...t }) => ({ ...t, active: t.id === active.id })),
    ...extra,
  };
}
function openPopup(kind, pos = {}, extra = {}) {
  if (!win || win.isDestroyed() || !active) return;
  const pw = ensurePopup();
  // Clicking the same button while open — OR immediately after blur fired from that same click — toggles CLOSED!
  if (pw.isVisible() && lastPopupKind === kind) {
    closePopup();
    return;
  }
  if (!pw.isVisible() && lastPopupKind === kind && Date.now() - lastPopupClosedAt < 380) {
    lastPopupClosedAt = 0;
    return;
  }
  lastPopupKind = kind;
  if (kind === "media") lastMediaPopupSignature = "";
  const bounds = win.getContentBounds();
  const menuWidth = {chrome:300,edge:420,vivaldi:206}[data.prefs.designProfile] || 310;
  const estW = kind === "context" ? 255 : kind === "menu" ? menuWidth : 330;
  const estH = kind === "menu" ? 620 : 420;
  const hasPos = Number.isFinite(pos.x) && Number.isFinite(pos.y);
  const rawX = hasPos ? Math.round(pos.x) : bounds.width - estW - 10;
  const rawY = hasPos ? Math.round(pos.y) : 48;
  const btnH = Number.isFinite(pos.height) ? Math.round(pos.height) : 0;
  const btnW = Number.isFinite(pos.width) ? Math.round(pos.width) : 0;
  const beside = kind === "media" && hasPos && sideDesignProfile(data.prefs) && rawX < 220 && rawX + btnW + estW + 12 < bounds.width;
  popupAnchor = { rawX, rawY, btnW, btnH, kind, hasPos, beside };
  const openUp = rawY > bounds.height * 0.55;
  const x = bounds.x + Math.max(6, Math.min(beside ? rawX + btnW + 6 : rawX, bounds.width - estW - 6));
  const y = bounds.y + (beside ? Math.max(6, Math.min(rawY, bounds.height - estH - 6)) : openUp
    ? Math.max(6, rawY - estH - 8)
    : Math.max(6, Math.min(rawY + btnH + 4, bounds.height - estH - 6)));
  pw.setBounds({ x, y, width: estW, height: estH });
  const send = () => {
    if (!pw.isDestroyed()) {
      pw.webContents.send("popup-init", buildPopupPayload(kind, extra));
      pw.show();
      pw.focus();
    }
  };
  if (pw.webContents.isLoading()) pw.webContents.once("did-finish-load", send);
  else send();
}
function showCompactMenu(position = {}) {
  openPopup("menu", { x: position.x, y: position.y, width: position.width || 0, height: position.height || 0 });
}
function showMediaMenu(pos = {}) {
  openPopup("media", { x: pos.x, y: pos.y, width: pos.width || 0, height: pos.height || 0 });
}
function showQuickPanel({ name, x, y, width, height } = {}) {
  if (["history", "bookmarks", "downloads", "tabs", "store", "shield", "gxcontrol", "media"].includes(name)) {
    openPopup(name, { x, y, width: width || 0, height: height || 0 });
    return;
  }
  show(name || "");
}
function permissionKey(url, perm) {
  return safe(url) ? new URL(url).origin + " · " + perm : "";
}
function secureFullscreenUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || (u.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(u.hostname));
  } catch { return false; }
}
function applyProxy(s) {
  if (!s) return Promise.resolve();
  const config = privacyPolicy.proxyConfig(data.prefs.proxyMode, data.prefs.proxyAddress);
  if (!config) return Promise.resolve(false);
  return s.setProxy(config).then(() => s.closeAllConnections()).catch(err => console.warn("Proxy configuration failed:", err.message));
}
const cosmeticRefresh = new WeakMap();
const sleepingHistory = new WeakMap();
function refreshCosmetics() {
  for (const tab of tabs) cosmeticRefresh.get(tab)?.();
}
function configure(s, priv) {
  void applyProxy(s);
  s.setPermissionCheckHandler(
    (wc, perm, origin) =>
      (perm === "notifications" && notificationGrants(s).has(permissionKey(origin, perm)) &&
        permissionKey(origin, perm) === permissionKey(wc?.getURL(), perm)) ||
      (perm === "fullscreen" &&
        wc === web(active) &&
        !!wc &&
        secureFullscreenUrl(wc.getURL()) &&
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
          secureFullscreenUrl(wc.getURL()),
      );
    const url = wc.getURL();
    const mediaTypes = Array.isArray(info.mediaTypes) ? info.mediaTypes : [];
    const permLabel = perm === "media"
      ? (mediaTypes.includes("video") && !mediaTypes.includes("audio") ? "камера" : mediaTypes.includes("audio") && !mediaTypes.includes("video") ? "микрофон" : "камера и микрофон")
      : perm;
    const permId = perm === "media" && mediaTypes.length === 1 ? `media:${mediaTypes[0]}` : perm;
    const key = permissionKey(url, permId);
    if (perm === "notifications" && notificationBlocks(s).has(key)) return cb(false);
    if (perm === "notifications" && notificationGrants(s).has(key) && info.isMainFrame &&
        permissionKey(info.requestingUrl || url, perm) === key) return cb(true);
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
      detail: new URL(url).origin + " · " + permLabel,
      buttons: ["Запретить", "Разрешить"],
      cancelId: 0,
    });
    let ok = res.response === 1 && !wc.isDestroyed() && wc.getURL() === url;
    if (ok && !priv) allowed.set(key, true);
    cb(ok);
    emit();
  });
  // Strip Electron/void-browser tokens so YouTube & Google serve native Chromium desktop bundles
  try {
    const appVersion=app.getVersion().replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const cleanUa = s.getUserAgent().replace(/\s*Electron\/[^\s]+/i, "").replace(/\s*void-browser\/[^\s]+/i, "").replace(new RegExp('\\s+[^\\s()/]+/'+appVersion+'(?=\\s|$)','g'),'');
    s.setUserAgent(cleanUa);
  } catch {}
  const TRACK_FAST_RE = /^https?:\/\/(?:[^/]+\.)?(doubleclick\.net|google-analytics\.com|googletagmanager\.com|mc\.yandex\.ru|connect\.facebook\.net)(?:[/:?#]|$)/i;
  s.webRequest.onBeforeRequest((d, cb) => {
    const reqUrl = d.url || "";
    if(d.resourceType==='mainFrame'&&d.method==='GET'){
      const cleanUrl=privacyPolicy.cleanTracking(reqUrl,data.prefs.cleanTrackingParams);
      if(cleanUrl!==reqUrl)return cb({redirectURL:cleanUrl});
    }
    if (data.prefs.safeBrowsing && privacyPolicy.blockedHost(reqUrl, data.prefs.blockedHosts)) return cb({ cancel: true });
    // Fast-path non-HTTP(S) & mainFrame requests so Ghostery engine isn't invoked needlessly
    if (d.resourceType === "mainFrame" || !reqUrl.startsWith("http")) {
      return cb({ cancel: false });
    }
    if (!priv && store.blockByExtension(d)) return cb({cancel:true});
    let cancel = false;
    if (adblocker && adblocker.shouldBlock(d)) {
      cancel = true;
      if (!priv) adblocker.recordBlock(d);
    } else if (data.prefs.tracking && !adblocker?.isWhitelisted(d.webContents?.getURL?.() || d.referrer || "") && TRACK_FAST_RE.test(reqUrl)) {
      cancel = true;
      if (!priv) adblocker?.recordBlock(d);
    }
    if (cancel && !priv) blocked++;
    cb({ cancel });
  });
  // Only attach header-rewriting listeners when needed — removes hundreds of empty IPC hops on YouTube!
  const applyHeaderHooks = () => {
    if (data.prefs.doNotTrack || data.prefs.globalPrivacyControl || data.prefs.referrerPolicy !== 'default' || !data.prefs.cookies || !data.prefs.thirdPartyCookies) {
      s.webRequest.onBeforeSendHeaders((d, cb) => {
        cb({ requestHeaders: privacyPolicy.requestHeaders(d,data.prefs) });
      });
    } else {
      s.webRequest.onBeforeSendHeaders(null);
    }
    if (!data.prefs.cookies || !data.prefs.thirdPartyCookies) {
      s.webRequest.onHeadersReceived((d, cb) => {
        if (!data.prefs.cookies || privacyPolicy.thirdParty(d)) privacyPolicy.stripHeader(d.responseHeaders, "set-cookie");
        cb({ responseHeaders: d.responseHeaders });
      });
    } else {
      s.webRequest.onHeadersReceived(null);
    }
  };
  s._applyHeaderHooks = applyHeaderHooks;
  applyHeaderHooks();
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
    const targetDir = folder || app.getPath("downloads");
    const autoPath = data.prefs.dlAutoRename !== false
      ? downloader.uniqueSavePath(targetDir, d.name)
      : path.join(targetDir, d.name);
    d.name = path.basename(autoPath);
    if (!data.prefs.askDownloadLocation) {
      try { item.setSavePath(autoPath); d.status = "Загрузка"; } catch {}
    } else {
      item.setSaveDialogOptions({ defaultPath: autoPath });
    }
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
      if (state === "completed" && data.prefs.dlSound && data.prefs.dlSound !== "none" && win && !win.isDestroyed()) {
        win.webContents.send("play-sound", data.prefs.dlSound);
      }
      emit(!priv);
    });
    emit();
  });
  return s;
}
function sleepTab(tab) {
  const history = web(tab)?.navigationHistory;
  try {
    const entries = history?.getAllEntries();
    const index = history?.getActiveIndex();
    if (entries?.length && entries.every(entry => safe(entry.url))) sleepingHistory.set(tab, { entries, index, url: tab.url });
  } catch {}
  dispose(tab);
  tab.sleeping = true;
}
async function canAutoSleep(tab) {
  const wc = web(tab);
  if (!wc || wc.isDestroyed() || tab === active || tab === split || tab.pin || tab.loading || wc.isCurrentlyAudible()) return false;
  const dirty = await wc.executeJavaScriptInIsolatedWorld(1002, [{ code: "!!document.querySelector('input,textarea,select,[contenteditable],iframe,video,audio,canvas')" }]).catch(() => true);
  return !dirty && tab !== active && tab !== split && !!tab.view && !wc.isDestroyed() && !wc.isCurrentlyAudible();
}
function checkSuspiciousUrl(url) {
  if (data.prefs.safeBrowsing && privacyPolicy.blockedHost(url, data.prefs.blockedHosts)) {
    dialog.showMessageBoxSync(win, { type: "warning", message: "Адрес заблокирован локальным списком защиты" });
    return false;
  }
  if (!data.prefs.safeBrowsing || !privacyPolicy.suspiciousUrl(url)) return true;
  return dialog.showMessageBoxSync(win, {
    type: "warning", buttons: ["Отмена", "Продолжить"], defaultId: 0, cancelId: 0,
    message: "Подозрительный адрес",
    detail: "Адрес содержит данные входа или домен в формате Punycode. Проверьте адрес перед переходом.",
  }) === 1;
}
function navigate(t, url) {
  url = privacyPolicy.upgradeUrl(url, data.prefs.httpsOnly);
  if (!safe(url) || !checkSuspiciousUrl(url)) return;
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
    wc.setWebRTCIPHandlingPolicy(data.prefs.webRtcPolicy);
    wc.setBackgroundThrottling(true);
    if (!t.private && extensionTabs) {
      extensionTabs.addTab(wc, win);
      if (t === active) extensionTabs.selectTab(wc);
    }
    wc.setWindowOpenHandler(({ url }) => {
      if (safe(url))
        setImmediate(() => {
          if (tabs.includes(t)) select(add(url, t.private, { space: t.space }));
        });
      return { action: "deny" };
    });
    for (let event of ["will-navigate", "will-redirect"])
      wc.on(event, (e, url) => {
        const upgraded = privacyPolicy.upgradeUrl(url, data.prefs.httpsOnly);
        if (!safe(url) || !checkSuspiciousUrl(url)) { e.preventDefault(); return; }
        if (upgraded !== url) { e.preventDefault(); wc.loadURL(upgraded).catch(() => {}); }
      });
    const updateFavicon = async (_, urls) => {
      const page = wc.getURL();
      if (!safe(page)) return;
      const origin = new URL(page).origin;
      const pageHost = new URL(page).hostname.replace(/^www\./i, "").toLowerCase();
      const originCached = faviconCache.get(origin);
      if (originCached && !t.favicon) {
        t.favicon = originCached;
        emit(false);
      }
      const cleanUrls = (urls || []).filter((u) => {
        try {
          const h = new URL(u).hostname.replace(/^www\./i, "").toLowerCase();
          // Guard against YouTube/other sites accidentally picking up Google's "G" favicon during consent/auth redirects
          if (pageHost.endsWith("youtube.com") && (h === "google.com" || h === "accounts.google.com")) return false;
          return true;
        } catch { return false; }
      });
      const candidates = [...new Set([
        ...cleanUrls,
        origin + "/favicon.ico",
      ])];
      if (!t.private && !data.prefs.gameMode) candidates.push(`https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(pageHost)}`);
      for (const iconUrl of candidates) try {
        if (!safe(iconUrl)) continue;
        let cached = faviconCache.get(origin + "::" + iconUrl);
        if (cached) {
          if (!wc.isDestroyed() && wc.getURL() === page) {
            t.favicon = cached;
            applyCachedFavicon(page, cached);
            emit(true);
          }
          return;
        }
        const img = await wc.session.fetch(iconUrl, {
          credentials: "omit",
          redirect: "follow",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(4000),
        });
        if (!img.ok || Number(img.headers.get("content-length")) > 262144) continue;
        const ct = (img.headers.get("content-type") || "").toLowerCase();
        let parts = [], n = 0;
        for await (let chunk of img.body) {
          n += chunk.length;
          if (n > 262144) { parts = []; break; }
          parts.push(chunk);
        }
        if (!parts.length) continue;
        const buf = Buffer.concat(parts);
        let dataUrl = "";
        if (ct.includes("svg") || iconUrl.toLowerCase().endsWith(".svg")) {
          const txt = buf.toString("utf8");
          if (txt.includes("<svg") && !/<script|on\w+\s*=/i.test(txt)) {
            dataUrl = "data:image/svg+xml;base64," + buf.toString("base64");
          }
        } else {
          const icon = nativeImage.createFromBuffer(buf);
          if (!icon.isEmpty()) dataUrl = icon.resize({ width: 32, height: 32 }).toDataURL();
        }
        if (dataUrl && !wc.isDestroyed() && wc.getURL() === page) {
          t.favicon = dataUrl;
          faviconCache.set(origin + "::" + iconUrl, dataUrl);
          applyCachedFavicon(page, dataUrl);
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
    wc.on("context-menu", (_, params) => {
      const items = [];
      if (safe(params.linkURL)) {
        items.push({ label: "Открыть ссылку в новой вкладке", icon: "plus", op: "openLink", val: params.linkURL });
        items.push({ label: "Копировать адрес ссылки", icon: "copy", op: "copyText", val: params.linkURL });
        items.push({ type: "separator" });
      }
      if (params.selectionText) {
        items.push({ label: "Копировать", icon: "copy", op: "copyText", val: params.selectionText, key: "Ctrl+C" });
        items.push({ label: "Искать выделенное", icon: "search", op: "searchText", val: params.selectionText });
        items.push({ label: "Перевести выделенное…", icon: "languages", op: "translateSelection", val: String(params.selectionText).slice(0,6000) });
        if (data.prefs.aiEnabled !== false) {
          items.push({ type: "separator" });
          items.push({ label: "Объяснить через P · A · E · S AI", icon: "sparkles", op: "aiSelection", val: JSON.stringify({ task: "selection", prompt: "Объясни этот текст простыми словами:", text: String(params.selectionText).slice(0, 6000) }) });
          items.push({ label: "Перевести через P · A · E · S AI", icon: "globe", op: "aiSelection", val: JSON.stringify({ task: "translate", prompt: "Переведи этот текст на русский язык (или на английский, если он уже на русском):", text: String(params.selectionText).slice(0, 6000) }) });
          items.push({ label: "Улучшить через P · A · E · S AI", icon: "sparkles", op: "aiSelection", val: JSON.stringify({ task: "write", prompt: "Улучши стиль и ясность этого текста:", text: String(params.selectionText).slice(0, 6000) }) });
        }
        items.push({ type: "separator" });
      }
      if (params.hasImageContents && safe(params.srcURL)) {
        items.push({ label: "Открыть изображение", icon: "image", op: "openLink", val: params.srcURL });
        items.push({ label: "Копировать адрес изображения", icon: "copy", op: "copyText", val: params.srcURL });
        items.push({ type: "separator" });
      }
      items.push({ label: "Назад", icon: "arrow-left", op: "back", disabled: !wc.navigationHistory.canGoBack() });
      items.push({ label: "Вперёд", icon: "arrow-right", op: "forward", disabled: !wc.navigationHistory.canGoForward() });
      items.push({ label: "Обновить", icon: "rotate-cw", op: "reload", key: "Ctrl+R" });
      items.push({ type: "separator" });
      items.push({ label: "Печать…", icon: "printer", op: "print", key: "Ctrl+P" });
      items.push({ label: "Сохранить страницу как…", icon: "download", op: "savePage" });
      items.push({ label: "Уведомления сайта…", icon: "bell", op: "siteNotifications" });
      items.push({ label: "Снимок страницы", icon: "camera", op: "snapshot" });
      items.push({ label: "Инструменты разработчика", icon: "code", op: "devtools" });
      const b = t.view.getBounds();
      openPopup("context", { x: b.x + params.x, y: b.y + params.y }, { items });
    });
    let cssKey = "", cssGeneration = 0;
    const injectAdblockCSS = async (refresh = false) => {
      const cur = wc.getURL();
      if (!refresh && t._lastCssUrl === cur) return;
      const generation = ++cssGeneration;
      if (cssKey) { const old = cssKey; cssKey = ""; await wc.removeInsertedCSS(old).catch(() => {}); }
      t._lastCssUrl = cur;
      if (!adblocker || !data.prefs.adblockEnabled || !safe(cur)) return;
      const css = adblocker.getCosmeticCSS(cur);
      if (!css) return;
      const key = await wc.insertCSS(css, { cssOrigin: "user" }).catch(() => "");
      if (generation !== cssGeneration) { if (key) await wc.removeInsertedCSS(key).catch(() => {}); }
      else cssKey = key;
    };
    cosmeticRefresh.set(t, () => { void injectAdblockCSS(true); });
    wc.on("dom-ready", () => {
      void injectAdblockCSS(true);
      injectUserAssets(t);
      try { wc.send("void-page-config", getPageConfig()); } catch {}
    });
    wc.on("did-start-loading", () => {
      t.loading = true;
      t.error = "";
      emit();
    });
    wc.on("did-stop-loading", () => {
      t.loading = false;
      emit();
      injectAdblockCSS();
      setTimeout(() => {
        if (wc.isDestroyed() || t.favicon || !safe(wc.getURL())) return;
        wc.executeJavaScriptInIsolatedWorld(1003, [{
          code: 'Array.from(document.querySelectorAll(\'link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="shortcut icon"]\')).map(x=>x.href).filter(Boolean).slice(0,12)'
        }]).then((found) => {
          if (!wc.isDestroyed() && !t.favicon)
            updateFavicon(null, [...(Array.isArray(found) ? found : []), new URL("/favicon.ico", wc.getURL()).href]);
        }).catch(() => updateFavicon(null, [new URL("/favicon.ico", wc.getURL()).href]));
      }, 600);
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
      const newOrigin = new URL(url).origin;
      if (safe(t.url) && new URL(t.url).origin !== newOrigin) {
        t.favicon = faviconCache.get(newOrigin) || "";
        t._lastCssUrl = "";
      } else if (!t.favicon && faviconCache.has(newOrigin)) {
        t.favicon = faviconCache.get(newOrigin);
      }
      t.url = url;
      t.error = "";
      t.title = wc.getTitle() || new URL(url).hostname;
      if (!t.private) {
        data.history = [
          { url, title: t.title, favicon: t.favicon || "" },
          ...data.history.filter((x) => x.url !== url),
        ].slice(0, 1000);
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
  const savedHistory = sleepingHistory.get(t);
  sleepingHistory.delete(t);
  if (savedHistory && savedHistory.url === url) {
    wc.navigationHistory.restore(savedHistory).catch(() => { if (!wc.isDestroyed()) load(); });
  } else load();
  layout();
  emit(true);
}

let normal;
let fullPage;
function newBrowserWindow() {
  const flags=["--void-detached","--void-profile="+data.prefs.designProfile,"--void-scheme="+data.prefs.colorScheme];
  if(active.private) flags.push("--void-private");
  spawn(process.execPath,app.isPackaged?flags:[app.getAppPath(),...flags],{detached:true,stdio:"ignore"}).unref();
}
function shortcut(e, k) {
  if (k.type !== "keyDown") return;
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
  let key = (k.control ? "Ctrl+" : "") + (k.alt ? "Alt+" : "") + (k.shift ? "Shift+" : "") + (k.meta ? "Win+" : "") + k.code;
  const customHit = (data.prefs.customHotkeys || []).find((c) => c.shortcut === key || c.altShortcut === key);
  let cmd =
    key === "Escape"
      ? "escape"
      : key === "F5"
        ? "reload"
        : Object.keys(hotkeys).find((id) => (data.prefs.keys[id] && data.prefs.keys[id] === key) || (data.prefs.altKeys?.[id] && data.prefs.altKeys[id] === key));
  if (!cmd && customHit) {
    e.preventDefault();
    if (customHit.actionType === "openUrl" && safe(customHit.target)) {
      select(add(safe(customHit.target), active?.private || false, { space: data.space }));
    } else if (customHit.actionType === "newTab") {
      command("new").catch(console.error);
    } else if (customHit.actionType === "switchTabIndex") {
      const list = local();
      const idx = Math.max(0, Math.min(list.length - 1, Number(customHit.target) - 1));
      if (list[idx]) select(list[idx]);
    } else if (customHit.actionType === "voidCommand") {
      if (customHit.target === "snapshot") command("snapshot").catch(console.error);
      else if (customHit.target === "private") command("private").catch(console.error);
      else if (customHit.target === "split") {
        const other = local().find((x) => x !== active);
        command("split", split ? 0 : (other?.id || 0)).catch(console.error);
      } else show(customHit.target);
    }
    return;
  }
  if (!cmd && key==="Ctrl+KeyN" && !Object.values(data.prefs.keys).includes("Ctrl+KeyN")) {e.preventDefault();newBrowserWindow();return;}
  if (!cmd && key==="Ctrl+F12" && data.prefs.designProfile==="vivaldi") {e.preventDefault();show("settings");return;}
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
  if (/^tab[1-9]$/.test(cmd)) {
    const list = local();
    const idx = Number(cmd.slice(3)) - 1;
    if (list[idx]) select(list[idx]);
    return;
  }
  if (cmd === "hardReload") { web(active)?.reloadIgnoringCache(); return; }
  if (cmd === "openDownloadsFolder") { shell.openPath(app.getPath("downloads")); return; }
  if (cmd === "cancelActiveDownload") {
    const act = downloads.find((d) => d.item && !["completed", "cancelled", "interrupted"].includes(d.status));
    if (act) { try { act.item.cancel(); } catch {} }
    return;
  }
  if (cmd === "saveActiveImage") {
    try { web(active)?.send("void-request-save-image"); } catch {}
    return;
  }
  if (cmd === "aiVoice") {
    win.webContents.send("ui-action", { op: "aiVoice" });
    return;
  }
  if (cmd === "modeClassic") { command("prefs", { zen: false, designProfile: "void" }).catch(console.error); return; }
  if (cmd === "modeZen") { command("prefs", { zen: true, designProfile: "void" }).catch(console.error); return; }
  if (cmd === "bossKey") { toggleBossKey(); return; }
  if (cmd === "screenshot") { command("snapshot").catch(console.error); return; }
  if (cmd === "ai") { show(panel === "ai" ? "" : "ai"); return; }
  if (cmd === "newWindow") { newBrowserWindow(); return; }
  if (cmd === "fullscreen") { win.setFullScreen(!win.isFullScreen()); return; }
  if (cmd === "devtools") { web(active)?.toggleDevTools(); return; }
  if (cmd === "settings") { show("settings"); return; }
  if (cmd === "commands") { show("commands"); return; }
  if (cmd === "bookmarks") { show("bookmarks"); return; }
  if (cmd === "clearData") { show("privacy"); return; }
  if (cmd === "pin") { if (active) command("pin", active.id).catch(console.error); return; }
  if (cmd === "duplicate") { if (active) select(add(active.url, active.private)); return; }
  if (cmd === "prev") {
    const list = local();
    if (list.length > 1) {
      const i = list.findIndex((x) => x.id === active?.id);
      select(list[(i - 1 + list.length) % list.length]);
    }
    return;
  }
  if (cmd === "toggleMode") {
    command("prefs", { zen: !data.prefs.zen, designProfile: "void" }).catch(console.error);
    return;
  }
  if (cmd === "spacePrev") {
    const idx = (data.space - 1 + data.spaces.length) % data.spaces.length;
    command("space", idx).catch(console.error);
    return;
  }
  if (cmd === "spaceNext") {
    const idx = (data.space + 1) % data.spaces.length;
    command("space", idx).catch(console.error);
    return;
  }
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
  if (detachedProcess) {
    nativeTheme.themeSource = data.prefs.theme;
    select(add(safe(argUrl) || data.prefs.start, false));
    return;
  }
  tabs = data.tabs.map((t) => ({ ...t, id: ++next, private: false }));
  let selected = local().find((t) => t.active) || local()[0] || add();
  for (let t of tabs) delete t.active;
  nativeTheme.themeSource = data.prefs.theme;
  const incoming = incomingLink(process.argv);
  select(incoming ? add(incoming, false) : selected);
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
async function siteNotifications(w) {
  if (!w || w.isDestroyed() || !w.getURL().startsWith("https:")) return;
  const url = w.getURL(), origin = new URL(url).origin;
  const key = permissionKey(url, "notifications"), blocks = notificationBlocks(w.session);
  const result = await dialog.showMessageBox(win, {
    message: "Уведомления сайта", detail: origin + "\nВыберите разрешение до выхода из браузера.",
    buttons: ["Запретить", "Разрешить", "Сбросить", "Отмена"], cancelId: 3
  });
  if (result.response === 3 || w.isDestroyed() || w.getURL() !== url) return;
  if (w.session === normal) allowed.delete(key);
  blocks.delete(key);
  notificationGrants(w.session).delete(key);
  if (result.response === 0) blocks.add(key);
  if (result.response === 1) {
    notificationGrants(w.session).add(key);
    if (w.session === normal) allowed.set(key, true);
  }
  emit();
}
async function saveWebPage(w) {
  if (!w || w.isDestroyed() || !safe(w.getURL())) return;
  const url = w.getURL();
  const result = await dialog.showSaveDialog(win, {
    title: "Сохранить страницу", defaultPath: "page.html",
    filters: [{name:"HTML", extensions:["html"]}]
  });
  if (result.canceled || !result.filePath || w.isDestroyed() || w.getURL() !== url) return;
  try { await w.savePage(result.filePath, "HTMLComplete"); }
  catch { await message("Не удалось сохранить страницу."); }
}
async function pick(ext) {
  let x = await dialog.showOpenDialog(win, {
    properties: ["openFile"],
    filters: [{ name: "P · A · E · S", extensions: ext }],
  });
  if (!x.canceled) {
    let f = x.filePaths[0];
    if (fs.statSync(f).size > 16777216)
      throw Error("Размер файла превышает 16 МБ");
    return f;
  }
}
let widgetAlarm;
function scheduleWidgetAlarm() {
  clearTimeout(widgetAlarm);
  const timer = data?.widgets?.timer;
  if (!timer || timer.status !== "running") return;
  widgetAlarm = setTimeout(() => {
    if (data.widgets.timer.status !== "running") return;
    if (widgetState.remaining(data.widgets.timer) > 0) return scheduleWidgetAlarm();
    data.widgets.timer = { ...data.widgets.timer, remaining: 0, deadline: 0, status: "done" };
    try { if (Notification.isSupported()) new Notification({ title: "P · A · E · S", body: "Таймер завершён", icon: voidLogoIconPath(1) }).show(); } catch {}
    emit(true);
  }, Math.min(2147483647, Math.max(0, widgetState.remaining(timer))));
}
function updateWidgets(patch = {}) {
  const current = data.widgets;
  data.widgets = widgetState.clean({ ...current, ...patch, enabled: { ...current.enabled, ...patch.enabled } });
  scheduleWidgetAlarm();
  emit(true);
  return data.widgets;
}
function widgetAction(action, value) {
  const now = Date.now(), t = { ...data.widgets.timer }, sw = { ...data.widgets.stopwatch };
  switch (action) {
    case "timerDuration": {
      const ms = Math.max(1000, Math.min(86400000, Number(value) || 1500000));
      return updateWidgets({ timer: { duration: ms, remaining: ms, deadline: 0, status: "idle" } });
    }
    case "timerStart":
      if (t.status === "running") return data.widgets;
      t.remaining = t.status === "paused" ? t.remaining : t.duration;
      t.deadline = now + t.remaining; t.status = "running"; return updateWidgets({ timer: t });
    case "timerPause":
      if (t.status !== "running") return data.widgets;
      t.remaining = widgetState.remaining(t, now); t.deadline = 0; t.status = "paused"; return updateWidgets({ timer: t });
    case "timerReset": return updateWidgets({ timer: { duration: t.duration, remaining: t.duration, deadline: 0, status: "idle" } });
    case "stopwatchStart":
      if (!sw.started) sw.started = now;
      return updateWidgets({ stopwatch: sw });
    case "stopwatchPause":
      sw.elapsed = widgetState.elapsed(sw, now); sw.started = 0; return updateWidgets({ stopwatch: sw });
    case "stopwatchReset": return updateWidgets({ stopwatch: { elapsed: 0, started: 0 } });
    default: return data.widgets;
  }
}
async function command(c, v) {
  const t = active,
    w = web(t),
    p = data.prefs,
    target = tabs.find((x) => x.id === v) || t;
  switch (c) {
    case "widgetUpdate": return updateWidgets(v && typeof v === "object" ? v : {});
    case "widgetAction": return widgetAction(v?.action, v?.value);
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
      return await media.act(v, t.private);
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
    case "openCws":
      select(add("https://chromewebstore.google.com/", t.private));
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
        const flags = [
          "--void-private",
          "--void-profile=" + data.prefs.designProfile,
          "--void-scheme=" + (data.prefs.colorScheme || "default"),
        ];
        const args = app.isPackaged ? flags : [app.getAppPath(), ...flags];
        const child = spawn(process.execPath, args, { detached: true, stdio: "ignore" });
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
      if (x) {
        const name = String(v.name || "").trim().slice(0, 30);
        const colors = new Set(["#8ab4f8", "#e57373", "#ffb74d", "#81c784", "#ba91e8", "#80cbc4"]);
        const color = colors.has(v.color) ? v.color : (colors.has(x.groupColor) ? x.groupColor : "#8ab4f8");
        const members = x.group ? tabs.filter((tab) => tab.space === x.space && tab.group === x.group) : [x];
        for (const member of members) {
          member.group = name;
          member.groupColor = name ? color : "";
        }
      }
      break;
    }
    case "moveGroup": {
      const members = tabs.filter(x => x.space === active.space && x.group && x.group === v.name);
      if (!members.length) break;
      const target = tabs.find(x => x.id === v.beforeId && x.space === active.space);
      if (target && members.includes(target)) break;
      const first = target?.group ? tabs.find(x => x.space === active.space && x.group === target.group) : target;
      for (const member of members) tabs.splice(tabs.indexOf(member), 1);
      const index = first ? tabs.indexOf(first) : tabs.length;
      tabs.splice(index < 0 ? tabs.length : index, 0, ...members);
      break;
    }
    case "move": {
      let a = tabs.findIndex((x) => x.id === v[0]),
        b = tabs.findIndex((x) => x.id === v[1]);
      if (a >= 0 && b >= 0) tabs.splice(b, 0, ...tabs.splice(a, 1));
      break;
    }
    case "context": {
      const tabId = typeof v === "object" ? v.id : v;
      const cx = typeof v === "object" ? v.x : undefined;
      const cy = typeof v === "object" ? v.y : undefined;
      const tgt = tabs.find((x) => x.id === tabId) || t;
      const designId = data.prefs.designProfile;
      const page = web(tgt);
      const items = [
        { label: tgt.pin ? "Открепить вкладку" : (designId === "arc" ? "В избранное" : "Закрепить вкладку"), icon: "pin", op: "tabPin", val: tgt.id },
        { label: "Дублировать вкладку", icon: "copy", op: "tabDup", val: tgt.id },
        { label: "Вынести в новое окно", icon: "external-link", op: "detachTab", val: tgt.id, disabled: tabs.length < 2 },
        { label: "Группа вкладок…", icon: "layers", op: "tabGroup", val: tgt.id },
        { label: split === tgt ? "Выйти из разделения" : "Разделить экран", icon: "columns-2", op: "tabSplit", val: tgt.id, disabled: tgt === active || !tgt.url || tgt.space !== active.space },
      ];
      if (tgt.url) items.push({ label: "Копировать адрес", icon: "copy", op: "copyText", val: tgt.url });
      if (page) items.push({ label: page.isAudioMuted() ? "Включить звук" : "Отключить звук", icon: page.isAudioMuted() ? "volume-2" : "volume-x", op: "tabMute", val: tgt.id });
      items.push({ type: "separator" });
      items.push({ label: "Вернуть закрытую", icon: "rotate-cw", op: "undo", disabled: !closed.length });
      items.push({ label: "Закрыть вкладку", icon: "x", op: "closeTab", val: tgt.id, danger: true });
      openPopup("context", { x: cx, y: cy }, { items });
      break;
    }
    case "detachTab": {
      if (tabs.length < 2) return { ok: false };
      const tgt = tabs.find((x) => x.id === v) || t;
      const flags = [
        "--void-detached",
        "--void-url=" + (tgt.url || ""),
        "--void-profile=" + data.prefs.designProfile,
        "--void-scheme=" + (data.prefs.colorScheme || "default"),
      ];
      if (tgt.private) flags.push("--void-private");
      const args = app.isPackaged ? flags : [app.getAppPath(), ...flags];
      const child = spawn(process.execPath, args, { detached: true, stdio: "ignore" });
      child.unref();
      close(tgt);
      return { ok: true, url: tgt.url || "" };
    }
    case "swapSplit":
      if (split && active) {
        const prev = active;
        active = split;
        split = prev;
        layout();
        emit();
      }
      return;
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
        services.backdrop(win, { ...data.prefs, glass: isGlassActive() });
        updateTitlebar();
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
            { url: t.url, title: t.title || t.url, favicon: t.favicon || "" },
            ...data.bookmarks,
          ];
        else data.bookmarks = data.bookmarks.filter((_, index) => index !== i);
      }
      break;
    case "openUrlNewTab": {
      const targetUrl = safe(v || "");
      if (!targetUrl) return;
      panel = "";
      split = null;
      const nt = add(targetUrl, t.private);
      select(nt);
      navigate(nt, targetUrl);
      web(nt)?.focus();
      break;
    }
    case "addBookmark": {
      const url = safe(v?.url || "");
      const title = String(v?.title || "").trim().slice(0, 200) || url;
      const folder = String(v?.folder || "").trim().slice(0, 60);
      if (!url) return { ok: false, error: "Введите корректную ссылку (https://…)" };
      if (!data.bookmarks.some((b) => b.url === url)) {
        const entry = { url, title, favicon: "", folder };
        data.bookmarks = [entry, ...data.bookmarks];
        lastBookmarks = null;
        fetchBookmarkFavicon(url).then((icon) => {
          if (icon && data.bookmarks.includes(entry)) {
            entry.favicon = icon;
            lastBookmarks = null;
            emit(true);
          }
        }).catch(() => {});
      }
      break;
    }
    case "editBookmark": {
      const oldUrl = String(v?.oldUrl || "");
      const newUrl = safe(v?.url || oldUrl);
      if (!newUrl) return { ok: false, error: "Введите корректную ссылку (https://…)" };
      const title = String(v?.title || "").trim().slice(0, 200) || newUrl;
      const folder = String(v?.folder || "").trim().slice(0, 60);
      const bm = data.bookmarks.find((b) => b.url === oldUrl);
      if (bm) {
        bm.url = newUrl;
        bm.title = title;
        bm.folder = folder;
        lastBookmarks = null;
      }
      break;
    }
    case "moveBookmark": {
      const [fromUrl, toUrl] = Array.isArray(v) ? v : [];
      const fromIdx = data.bookmarks.findIndex((b) => b.url === fromUrl);
      const toIdx = data.bookmarks.findIndex((b) => b.url === toUrl);
      if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
        const [item] = data.bookmarks.splice(fromIdx, 1);
        data.bookmarks.splice(toIdx, 0, item);
        lastBookmarks = null;
      }
      break;
    }
    case "bmContextMenu": {
      const bm = data.bookmarks.find((b) => b.url === v?.url);
      if (!bm) return;
      const items = [
        { type: "label", label: bm.title || bm.url },
        { op: "openBmNewTab", val: bm.url, icon: "external-link", label: "Открыть в новой вкладке" },
        { op: "editBm", val: bm.url, icon: "settings", label: "Изменить закладку…" },
        { type: "separator" },
        { op: "removeBookmark", val: bm.url, icon: "trash-2", label: "Удалить закладку", danger: true },
      ];
      openPopup("context", { x: v.x, y: v.y, width: v.width || 0, height: v.height || 0 }, { items });
      return;
    }
    case "detectBrowsers":
      return importer.detectBrowsers();
    case "vaultImport": {
      try {
        const selected=await dialog.showOpenDialog(win,{properties:["openFile"],filters:[{name:"CSV",extensions:["csv"]}]});
        if(selected.canceled || !selected.filePaths[0])return {ok:false,canceled:true};
        if(!await confirm("Импортировать пароли из выбранного CSV в защищённое хранилище? Существующие записи сохранятся."))return {ok:false,canceled:true};
        const vault=new (require("./password-vault").Vault)(app.getPath("userData"));
        return {ok:true,...vault.importFile(selected.filePaths[0])};
      } catch(e) { return {ok:false,error:String(e.message||"Ошибка импорта")}; }
    }
    case "vaultList":
      try { return {ok:true,items:new (require("./password-vault").Vault)(app.getPath("userData")).list(v)}; }
      catch { return {ok:false,error:"Защищённое хранилище недоступно"}; }
    case "vaultCopy": {
      try {
        const password=new (require("./password-vault").Vault)(app.getPath("userData")).password(String(v));
        if(!password)return {ok:false};
        clipboard.writeText(password);
        const timeout=setTimeout(()=>{if(clipboard.readText()===password)clipboard.clear();},30000);
        timeout.unref();
        return {ok:true};
      } catch { return {ok:false}; }
    }
    case "importBrowser": {
      const browserId = typeof v === "object" ? v.id : v;
      const cats = typeof v === "object" ? (v.categories || {}) : {};
      const res = importer.importFromBrowser(browserId, cats);
      if (!res.ok) return res;
      const seenBm = new Set(data.bookmarks.map((b) => b.url));
      const added = (res.bookmarks || []).filter((b) => !seenBm.has(b.url) && seenBm.add(b.url));
      data.bookmarks = [...added, ...data.bookmarks].slice(0, 10000);
      const seenH = new Set(data.history.map((h) => h.url));
      const histAdded = (res.history || []).filter((h) => !seenH.has(h.url) && seenH.add(h.url));
      data.history = [...histAdded, ...data.history].slice(0, 1000);
      let settingsApplied = false;
      if (cats.settings && res.settings) {
        const patch = {};
        if (res.settings.engine && engines[res.settings.engine]) patch.engine = res.settings.engine;
        if (res.settings.homepage && safe(res.settings.homepage)) patch.start = res.settings.homepage;
        if (Object.keys(patch).length) {
          data.prefs = clean({ ...data.prefs, ...patch });
          settingsApplied = true;
        }
      }
      lastBookmarks = null;
      lastHistory = null;
      ensureBookmarkFavicons();
      emit(true);
      return {
        ok: true,
        name: res.name,
        added: added.length,
        total: (res.bookmarks || []).length,
        histAdded: histAdded.length,
        histTotal: (res.history || []).length,
        settingsApplied,
        warnings: res.warnings || [],
      };
    }
    case "zenPeek":
      zenPeeking = !!v;
      layout();
      return;
    case "aiDrawerOpen":
      aiOpen = !!v;
      layout();
      return;
    case "bmEdgeOpen":
      bmEdgeOpen = !!v;
      layout();
      return;
    case "translatePage": {
      if (!t.url || !safe(t.url)) return { ok: false };
      if (!await confirm("Передать адрес страницы в Google Translate?")) return {ok:false};
      const lang = data.prefs.language === "en" ? "en" : "ru";
      const translateUrl = `https://translate.google.com/translate?sl=auto&tl=${lang}&u=${encodeURIComponent(t.url)}`;
      select(add(translateUrl, t.private, { space: t.space }));
      return { ok: true };
    }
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
        for (const key of notificationGrants(w.session))
          if (key.startsWith(origin + " · ")) notificationGrants(w.session).delete(key);
        for (const key of notificationBlocks(w.session))
          if (key.startsWith(origin + " · ")) notificationBlocks(w.session).delete(key);
        show("");
      }
      break;
    }
    case "resetKeys":
      data.prefs.keys = { ...hotkeys };
      data.prefs.altKeys = {};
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
        notificationGrants(normal).clear();
        notificationBlocks(normal).clear();
      }
      break;
    case "revoke":
      allowed.delete(v);
      notificationGrants(normal).delete(String(v));
      break;
    case "unblockNotification":
      notificationBlocks(normal).delete(String(v));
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
    case "welcome": {
      const reason = typeof v === "object" && v?.reason === "skipped" ? "skipped" : "completed";
      data.welcomed = true;
      data.tutorial = {
        version: 2,
        completed: reason === "completed",
        skipped: reason === "skipped",
        lastStep: 0,
        seenVersion: 2,
        dismissedUpdate: 2,
      };
      show("");
      break;
    }
    case "tutorial":
      data.welcomed = false;
      data.tutorial = {
        ...(data.tutorial || {}),
        version: 2,
        lastStep: 0,
      };
      show("");
      break;
    case "tutorialProgress":
      data.tutorial = {
        ...(data.tutorial || {}),
        version: 2,
        lastStep: Math.max(0, Math.min(7, Number(v) || 0)),
      };
      break;
    case "tutorialDismissUpdate":
      data.tutorial = {
        ...(data.tutorial || {}),
        dismissedUpdate: 2,
      };
      break;
    case "prefs":
      if (v.designProfile && v.designProfile !== data.prefs.designProfile) closePopup();
      {
        const preset=v.protectionProfile&&privacyPolicy.protectionPresets[v.protectionProfile];
        const next = clean({ ...p, ...v, ...(preset||{}) });
        const protectionKeys=['tracking','adblockEnabled','adblockLevel','cookies','thirdPartyCookies','globalPrivacyControl','referrerPolicy','cleanTrackingParams','blockPopups','doNotTrack','httpsOnly','webRtcPolicy'];
        if(!preset&&protectionKeys.some(k=>k in v))next.protectionProfile='custom';
        if ("keys" in v || "altKeys" in v || "customHotkeys" in v) {
          const conflicts = require("./hotkey-conflicts").newConflicts(p, next);
          if (conflicts.length) {
            await message("Сочетание занято или зарезервировано: " + conflicts[0].key);
            return {ok:false,error:"Конфликт сочетаний"};
          }
        }
        if (next.proxyMode === "custom" && !privacyPolicy.proxyConfig(next.proxyMode, next.proxyAddress)) {
          await message("Укажите корректный URL прокси с портом без учётных данных.");
          return { ok: false };
        }
        data.prefs = next;
      }
      if (adblocker) adblocker.configure({ enabled: data.prefs.adblockEnabled, level: data.prefs.adblockLevel });
      if ("adblockEnabled" in v || "adblockLevel" in v || "protectionProfile" in v) refreshCosmetics();
      if (v.style === "Light") data.prefs.theme = "light";
      else if (["Dark", "Graphite", "Monochrome"].includes(v.style)) data.prefs.theme = "dark";
      if (v.style === "Glass") data.prefs.glass = true;
      if (v.style) data.spaces[data.space].style = data.prefs.style;
      services.backdrop(win, { ...data.prefs, glass: isGlassActive() });
      updateTitlebar();
      nativeTheme.themeSource = data.prefs.theme;
      pushPageConfig();
      if (v.keys) registerBossKey();
      if (v.voidLogo) applyAppLogoIcon(data.prefs.voidLogo);
      if (v.proxyMode || "proxyAddress" in v) await Promise.all([applyProxy(normal), applyProxy(privateSession)]);
      if (v.webRtcPolicy || v.protectionProfile) for (const tab of tabs) { try { web(tab)?.setWebRTCIPHandlingPolicy(data.prefs.webRtcPolicy); } catch {} }
      if (['doNotTrack','cookies','thirdPartyCookies','globalPrivacyControl','referrerPolicy','protectionProfile'].some(k=>k in v)) {
        normal?._applyHeaderHooks?.();
        privateSession?._applyHeaderHooks?.();
      }
      break;
    case "updateShortcutIcon": {
      if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return {ok:false,note:"Исправление ярлыков доступно для установленной версии."};
      applyAppLogoIcon(1);
      const result = await require("./windows-branding").repairShortcuts(process.execPath);
      return {...result,note:result.ok ? "Проверено ярлыков P · A · E · S. Обновлено: " + result.count + ". При необходимости обновите рабочий стол клавишей F5." : "Не удалось проверить ярлыки Windows."};
    }
    case "aiStatus":
      return ai ? ai.getStatus() : { enabled: false, providers: [], catalog: [], models: [], messages: [], actionLog: [] };
    case "speechConfig": {
      const cfg=readSpeechConfig();
      return {configured:!!(cfg.exe && cfg.model && fs.existsSync(cfg.exe) && fs.existsSync(cfg.model)),
        exe:cfg.exe ? path.basename(cfg.exe) : "", model:cfg.model ? path.basename(cfg.model) : ""};
    }
    case "speechSelect": {
      if (!["exe","model"].includes(v)) return {ok:false};
      const result=await dialog.showOpenDialog(win,{title:v==="exe" ? "Выберите доверенный whisper-cli.exe" : "Выберите модель Whisper",
        properties:["openFile"],filters:[{name:v==="exe" ? "Whisper CLI" : "Модель GGML",extensions:v==="exe" ? ["exe"] : ["bin"]}]});
      if (result.canceled) return {ok:false};
      const selected=result.filePaths[0];
      if (v==="exe" && path.basename(selected).toLowerCase()!=="whisper-cli.exe") return {ok:false,error:"Выберите whisper-cli.exe"};
      if (v==="exe" && (await dialog.showMessageBox(win,{message:"Доверять выбранной программе?",
        detail:"P · A · E · S будет запускать этот файл для распознавания. Выбирайте только проверенную сборку whisper.cpp.",
        buttons:["Отмена","Доверять"],cancelId:0,defaultId:0})).response!==1) return {ok:false};
      const cfg=readSpeechConfig(); cfg[v]=selected;
      fs.writeFileSync(speechConfigFile,JSON.stringify(cfg));
      return {ok:true};
    }
    case "speechTranscribe": {
      if (speechBusy || typeof v?.wav!=="string" || v.wav.length>1300000) return {ok:false,error:"Очередь распознавания занята или запись слишком длинная"};
      speechBusy=true;
      try { return {ok:true,text:await localSpeech.transcribe(readSpeechConfig(),Buffer.from(v.wav,"base64"),v.lang)}; }
      catch { return {ok:false,error:"Локальный Whisper не смог обработать запись. Проверьте программу и модель."}; }
      finally { speechBusy=false; }
    }
    case "aiSend":
      if (!ai) return { ok: false, error: "P · A · E · S AI не инициализирован" };
      if (v && typeof v === "object") return await ai.send(v.prompt, { task: v.task, selectedText: v.selectedText });
      return await ai.send(v);
    case "aiStop":
      return ai ? ai.stop() : { ok: false };
    case "aiTest":
      if (!ai) return { ok: false, error: "P · A · E · S AI не инициализирован" };
      if (v && typeof v === "object") return await ai.testConnection(v.providerId, v.model);
      return await ai.testConnection(v);
    case "aiSetKey":
      return ai ? ai.setKey(v?.provider, v?.key) : { ok: false };
    case "aiSetYtKey":
      return ai ? ai.setYtKey(v?.key) : { ok: false };
    case "aiClear":
      return ai ? ai.clearHistory() : { ok: false };
    case "checkUpdates":
      return require("./update-check").check();
    case "rollbackUpdate":
      return require("./update-check").rollback();
    case "aiUseForChat":
      return typeof v==="string"?ai?.useForChat(v):ai?.useForChat(v?.id,v?.model);
    case "aiConnectHub":
      return ai ? ai.connectHub(v) : {ok:false};
    case "aiSaveProvider":
      return ai ? ai.saveProvider(v) : { ok: false };
    case "aiRemoveProvider":
      return ai ? ai.removeProvider(String(v || "")) : { ok: false };
    case "aiToggleProvider":
      return ai ? ai.toggleProvider(v?.id, v?.enabled) : { ok: false };
    case "aiRefreshModels":
      return ai ? await ai.refreshModels(String(v || "")) : { ok: false };
    case "aiAddModel":
      return ai ? ai.addManualModel(v) : { ok: false };
    case "aiRemoveModel":
      return ai ? ai.removeManualModel(v?.providerId, v?.id) : { ok: false };
    case "aiUpdateSettings":
      return ai ? ai.updateSettings(v) : { ok: false };
    case "aiScanLocal":
      return ai ? await ai.scanLocalServers() : [];
    case "aiResetUsage":
      return ai ? ai.resetUsage() : { ok: false };
    case "pickExe": {
      const picked = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [{ name: "Executable", extensions: ["exe"] }],
      });
      if (!picked.canceled && picked.filePaths[0]) {
        data.prefs = clean({ ...p, dlExternalPath: picked.filePaths[0] });
      }
      return data.prefs.dlExternalPath;
    }
    case "dlExternal": {
      const url = safe(v || "");
      if (!url) return { ok: false, error: "Некорректная ссылка" };
      return await downloader.launchExternalDownloader(p.dlExternalPath, url, folder || app.getPath("downloads"));
    }
    case "dlParallel": {
      const url = safe(v?.url || "");
      if (!url) return { ok: false, error: "Введите корректную HTTPS ссылку" };
      const targetDir = folder || app.getPath("downloads");
      let fname = "download.bin";
      try { fname = path.basename(new URL(url).pathname) || "download.bin"; } catch {}
      const dest = downloader.uniqueSavePath(targetDir, fname);
      const entry = { id: ++next, item: null, private: t.private, name: path.basename(dest), url, total: 0, bytes: 0, status: "Загрузка", speed: 0 };
      downloads.unshift(entry);
      emit();
      downloader.downloadParallel(url, dest, {
        fetchFn: (u, o) => (t.private ? privateSession || normal : normal).fetch(u, o),
        connections: p.dlParallel || 4,
        onProgress: ({ bytes, total, speed }) => { entry.bytes = bytes; entry.total = total; entry.speed = speed; emit(); },
      }).then((res) => {
        entry.status = "completed"; entry.path = res.path; entry.bytes = res.bytes; entry.total = res.total;
        if (p.dlSound && p.dlSound !== "none" && win && !win.isDestroyed()) win.webContents.send("play-sound", p.dlSound);
        emit(!t.private);
      }).catch((err) => {
        entry.status = "interrupted"; entry.error = err.message; emit();
      });
      return { ok: true, id: entry.id };
    }
    case "addUserStyle": {
      const host = String(v?.host || "").trim().toLowerCase().slice(0, 120);
      const css = String(v?.css || "").slice(0, 20000);
      if (!host || !css) return { ok: false, error: "Укажите домен и CSS" };
      data.userStyles = [...(data.userStyles || []).filter((x) => x.host !== host), { host, css, enabled: true }].slice(0, 50);
      for (const tabItem of tabs) injectUserAssets(tabItem);
      break;
    }
    case "toggleUserStyle":
      data.userStyles = (data.userStyles || []).map((x) => x.host === v ? { ...x, enabled: !x.enabled } : x);
      break;
    case "removeUserStyle":
      data.userStyles = (data.userStyles || []).filter((x) => x.host !== v);
      break;
    case "addUserScript": {
      const host = String(v?.host || "").trim().toLowerCase().slice(0, 120);
      const js = String(v?.js || "").slice(0, 20000);
      if (!host || !js) return { ok: false, error: "Укажите домен и JavaScript" };
      if (!(await confirm(`Добавить пользовательский скрипт для «${host}»? Скрипты выполняются только при включённом режиме User Scripts.`))) return { ok: false };
      data.userScripts = [...(data.userScripts || []).filter((x) => x.host !== host), { host, js, enabled: true }].slice(0, 30);
      break;
    }
    case "toggleUserScript":
      data.userScripts = (data.userScripts || []).map((x) => x.host === v ? { ...x, enabled: !x.enabled } : x);
      break;
    case "removeUserScript":
      data.userScripts = (data.userScripts || []).filter((x) => x.host !== v);
      break;
    case "resetCategory": {
      const def = clean();
      const map = {
        appearance: ["theme", "style", "colorScheme", "glass", "alpha", "blur", "dim", "radius", "accent", "font", "motion", "designProfile", "zen", "collapsed", "width"],
        tabs: ["tabStyle", "tabRadius", "tabCompact", "tabPosition", "hideTabSearch", "hideTabSeparators", "tabWheelScroll", "tabRmbWheelScroll", "tabDoubleClickClose", "tabRightClickClose", "tabHoverSwitch", "tabAutoSleepMin", "verticalTabs", "tabPreview"],
        bookmarks: ["bookmarksBar", "bmAutoHide", "bmAlign", "bmIconsOnly", "bmMaxWidth", "bmHideExtras", "bmHoverExpand", "bmOpenNewTab", "bmEdgeSidebar"],
        webtools: ["autoCopySelection", "middleClickPaste", "altClickSaveImage", "videoToolbar", "siteDarkMode", "siteDarkIntensity", "siteDarkExclude", "eyeCareMode", "eyeCareStrength", "userScriptsEnabled", "superDrag", "superDragLinkDir", "superDragTextDir", "superDragImgAction"],
        downloads: ["dlAutoRename", "dlSound", "dlParallel", "dlExternalPath", "askDownloadLocation"],
        privacy: ["tracking", "cookies", "doNotTrack", "httpsOnly", "blockPopups", "safeBrowsing", "clearOnExit", "adblockEnabled", "adblockLevel"],
        ai: ["aiEnabled", "aiProvider", "aiModel", "aiEndpoint", "aiAllowNav", "aiAllowPageRead", "aiConfirmRisky"],
      };
      const keysToReset = map[v];
      if (!keysToReset) return { ok: false };
      const patch = {};
      for (const k of keysToReset) patch[k] = def[k];
      data.prefs = clean({ ...data.prefs, ...patch });
      services.backdrop(win, { ...data.prefs, glass: isGlassActive() });
      updateTitlebar();
      pushPageConfig();
      break;
    }
    case "applyPreset": {
      const presets = {
        minimal: { presetProfile: "minimal", bookmarksBar: false, tabCompact: true, hideTabSearch: true, hideTabSeparators: true, clock: false, weather: false, recent: false, links: true, eyeCareMode: false, siteDarkMode: false, glass: true, alpha: 42, blur: 14 },
        productivity: { presetProfile: "productivity", bookmarksBar: true, bmEdgeSidebar: true, tabAutoSleepMin: 30, tabWheelScroll: true, superDrag: true, autoCopySelection: false, videoToolbar: true, aiEnabled: true, restore: true },
        privacy: { presetProfile: "privacy", adblockEnabled: true, adblockLevel: "aggressive", tracking: true, doNotTrack: true, httpsOnly: true, clearOnExit: true, network: false, suggest: false, aiAllowPageRead: false, aiConfirmRisky: true, userScriptsEnabled: false },
        developer: { presetProfile: "developer", bookmarksBar: true, tabStyle: "floating", tabCompact: true, tabDoubleClickClose: true, middleClickPaste: true, autoCopySelection: true, altClickSaveImage: true, videoToolbar: true, aiEnabled: true },
      };
      const patch = presets[v];
      if (!patch) return { ok: false };
      data.prefs = clean({ ...data.prefs, ...patch });
      if (adblocker) adblocker.configure({ enabled: data.prefs.adblockEnabled, level: data.prefs.adblockLevel });
      refreshCosmetics();
      services.backdrop(win, { ...data.prefs, glass: isGlassActive() });
      updateTitlebar();
      pushPageConfig();
      break;
    }
    case "createRollingBackup": {
      try {
        const dir = file("backups");
        fs.mkdirSync(dir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const dest = path.join(dir, `void-backup-${stamp}.json`);
        fs.writeFileSync(dest, JSON.stringify({ ...backup(), format: "VOID-1" }));
        const files = fs.readdirSync(dir).filter((f) => f.startsWith("void-backup-")).sort();
        while (files.length > 5) {
          const old = files.shift();
          try { fs.unlinkSync(path.join(dir, old)); } catch {}
        }
        return { ok: true, path: dest, count: files.length };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    }
    case "autoSleepNow": {
      let slept = 0;
      for (const x of tabs) {
        if (await canAutoSleep(x)) {
          sleepTab(x);
          slept++;
        }
      }
      return { ok: true, slept };
    }
    case "applyBossKey":
      toggleBossKey();
      return { ok: true };
    case "adblockUpdate": {
      const result = adblocker ? await adblocker.updateLists() : { ok: false, error: "AdBlock недоступен" };
      if (result.ok) refreshCosmetics();
      return result;
    }
    case "adblockToggleSite":
      if (adblocker) adblocker.toggleSite(v || t.url);
      refreshCosmetics();
      break;
    case "adblockAddRule":
      if (adblocker) adblocker.addCustomRule(v);
      break;
    case "adblockRemoveRule":
      if (adblocker) adblocker.removeCustomRule(v);
      break;
    case "zoomIn":
      if (w) w.setZoomFactor(Math.min(3, (w.getZoomFactor() || 1) + 0.1));
      break;
    case "zoomOut":
      if (w) w.setZoomFactor(Math.max(0.5, (w.getZoomFactor() || 1) - 0.1));
      break;
    case "snapshot": {
      const targetWin = w || win.webContents;
      const img = await targetWin.capturePage();
      const savePath = path.join(folder || app.getPath("downloads"), `PAES-snap-${Date.now()}.png`);
      fs.writeFileSync(savePath, img.toPNG());
      shell.showItemInFolder(savePath);
      return { path: savePath };
    }
    case "debugPopup":
      openPopup(v?.kind || "menu", v?.pos || {}, v?.extra || {});
      return;
    case "addon": {
      const r = await store.manage(win, v);
      if (v?.op === "popup" || v?.op === "options") return r;
      if (r?.ok === false && !r.canceled) await message(r.error || "Ошибка расширения");
      emit(true);
      return r;
    }
    case "extContextMenu": {
      const ex = store.list().find((x) => x.id === v?.id);
      if (!ex) return;
      extensionMenuAnchor = { x: v.x, y: v.y, width: v.width, height: v.height };
      const items = [
        { type: "label", label: ex.name },
        ...(ex.enabled && ex.popup ? [{ op: "extOpenPopup", val: ex.id, icon: "external-link", label: "Открыть панель" }] : []),
        ...(ex.enabled && ex.optionsPage ? [{ op: "extOptions", val: ex.id, icon: "settings", label: "Настройки расширения" }] : []),
        { op: "extManage", val: ex.id, icon: "shield-check", label: "Управление и разрешения" },
        { op: "extPin", val: ex.id, icon: "pin", label: ex.pinned !== false ? "Открепить с панели" : "Закрепить на панели" },
        ...(ex.source === "cws" ? [{ op: "extUpdateCws", val: ex.id, icon: "rotate-cw", label: "Обновить из CWS" }] : []),
        ...(ex.rollback ? [{ op: "extRollback", val: ex.id, icon: "rotate-ccw", label: "Вернуть предыдущую версию" }] : []),
        { op: "extMoveUp", val: ex.id, icon: "arrow-up", label: "Переместить выше" },
        { op: "extMoveDown", val: ex.id, icon: "arrow-down", label: "Переместить ниже" },
        { type: "separator" },
        { op: "extToggle", val: ex.id, icon: ex.enabled ? "pause" : "play", label: ex.enabled ? "Отключить" : "Включить" },
        { op: "extRemove", val: ex.id, icon: "trash-2", label: "Удалить", danger: true },
      ];
      openPopup("context", { x: v.x, y: v.y, width: v.width || 0, height: v.height || 0 }, { items });
      return;
    }
    case "installCws": {
      const res = await store.installFromWebStore(win, v?.url || v);
      layout();
      emit(true);
      return res;
    }
    case "favorite":
      if (Number.isInteger(v) && v >= 0 && v < 44)
        data.favorites = data.favorites.includes(v)
          ? data.favorites.filter((i) => i !== v)
          : [...data.favorites, v];
      break;
    case "setGradient": {
      const cleaned = cleanGradient(v);
      if (!cleaned) return { ok: false };
      data.spaces[data.space].gradient = cleaned;
      data.spaces[data.space].wall = "gradient";
      break;
    }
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
      panel = "";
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
    case "qr": {
      const url = safe(t.url || "");
      return url ? require("qrcode").toDataURL(url, {width:768, margin:4, errorCorrectionLevel:"M"}) : "";
    }
    case "qrCopy": {
      const url = safe(t.url || "");
      if (!url) return {ok:false};
      clipboard.writeText(url);
      return {ok:true};
    }
    case "qrSave": {
      try {
        const url = safe(t.url || "");
        if (!url) return {ok:false,error:"Адрес страницы не поддерживается"};
        const png = await require("qrcode").toDataURL(url, {width:768, margin:4, errorCorrectionLevel:"M"});
        const result = await dialog.showSaveDialog(win, {defaultPath:"void-page-qr.png",filters:[{name:"PNG",extensions:["png"]}]});
        if (result.canceled || !result.filePath) return {ok:false,canceled:true};
        await fs.promises.writeFile(result.filePath, Buffer.from(png.split(",")[1],"base64"));
        return {ok:true};
      } catch { return {ok:false,error:"Не удалось сохранить QR-код"}; }
    }
    case "read":
      if (w)
        return w.executeJavaScriptInIsolatedWorld(1001, [
          {
            code:
              "(()=>{" +
              getReadabilitySource() +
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
          defaultPath: html ? "PAES.html" : "PAES.json",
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
      let f = await pick(["html", "htm", "json"]);
      if (f) return fs.readFileSync(f, "utf8");
      return "";
    }
    case "importBookmarks": {
      const input = Array.isArray(v?.entries) ? v.entries : [];
      const cleanEntries = items(input);
      const seen = new Set(data.bookmarks.map(b => b.url));
      const added = [];
      for (const b of cleanEntries) if (!seen.has(b.url)) { seen.add(b.url); added.push(b); }
      const room = Math.max(0, 10000 - data.bookmarks.length);
      const accepted = added.slice(0, room);
      data.bookmarks = [...data.bookmarks, ...accepted];
      lastBookmarks = null;
      emit(true);
      return {ok:true, added:accepted.length, skipped:cleanEntries.length-added.length,
        failed:Math.max(0, Number(v?.invalid)||0) + input.length-cleanEntries.length + added.length-accepted.length};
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
if (!privateProcess && !detachedProcess && !app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(async () => {

    try {
      const saved = startupSavedState ?? JSON.parse(await fs.promises.readFile(stateFile, "utf8"));
      startupSavedState = undefined;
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
      startupSavedState = undefined;
      data = profile();
    }
    startupMark("profileLoadedMs");
    app.configureHostResolver({ enableBuiltInResolver: true, enableHappyEyeballs: true,
      secureDnsMode: data.prefs.secureDns === "system" ? "off" : data.prefs.secureDns,
      secureDnsServers: ["https://cloudflare-dns.com/dns-query", "https://dns.google/dns-query"] });
    if (privateProcess) {
      data = profile();
      data.welcomed = true;
      data.prefs.designProfile = argProfile && designProfiles[argProfile] ? argProfile : "void";
      data.prefs.colorScheme = argScheme || "default";
      data.prefs.theme = "dark";
      data.prefs.style = "Dark";
      data.prefs.network = false;
      data.prefs.restore = false;
    }
    if (detachedProcess) {
      data.welcomed = true;
      if (argProfile && designProfiles[argProfile]) data.prefs.designProfile = argProfile;
      if (argScheme) data.prefs.colorScheme = argScheme;
    }
    if (!data.prefs.restore) data.tabs = data.tabs.filter((t) => t.pin);
    scheduleWidgetAlarm();
    adblocker = new VoidAdBlocker(app.getPath("userData"), () => emit());
    normal = configure(session.fromPartition("persist:void"), false);
    loadFaviconCache();
    if (!privateProcess) {
      const { ElectronChromeExtensions } = require("electron-chrome-extensions");
      const findTab = wc => tabs.find(tab => !tab.private && web(tab) === wc);
      extensionTabs = new ElectronChromeExtensions({
        session: normal,
        selectTab(wc) { const tab = findTab(wc); if (tab && tab !== active) select(tab); },
        removeTab(wc) { const tab = findTab(wc); if (tab) close(tab); },
        async createTab(details) {
          const url = safe(details.url);
          if (!url || !win || !active) throw Error("Only HTTP(S) tabs are supported");
          const tab = add(url, false);
          if (details.active === false) navigate(tab,url);
          else select(tab);
          return [web(tab),win];
        },
      });
      await store.init(normal);
    }
    startupMark("extensionsReadyMs");
    await Promise.all([
      adblocker.init().then(() => adblocker.configure({ enabled: data.prefs.adblockEnabled, level: data.prefs.adblockLevel })),

    ]);
    startupMark("protectionReadyMs");
    ai = new VoidAI(app.getPath("userData"), {
      getPrefs: () => data.prefs,
      listTabs: () => tabs.map((x) => ({ id: x.id, title: x.title || x.url || "Новая вкладка", url: x.url, active: x === active })),
      newTab: () => {
        const nt = add("", active?.private || false, { space: data.space });
        select(nt);
        return { id: nt.id };
      },
      goBack: () => {
        const history = web(active)?.navigationHistory;
        if (!history?.canGoBack()) return false;
        history.goBack();
        return true;
      },
      goForward: () => {
        const history = web(active)?.navigationHistory;
        if (!history?.canGoForward()) return false;
        history.goForward();
        return true;
      },
      openTab: (url, makeActive = true) => {
        const nt = add(url, active?.private || false, { space: data.space });
        if (makeActive) select(nt);
        else navigate(nt, url);
        emit(true);
        return { id: nt.id, url };
      },
      navigate: (url) => { if (active) { panel = ""; split = null; navigate(active, url); } },
      switchTab: (id) => {
        const tgt = tabs.find((x) => x.id === id);
        if (!tgt) return false;
        select(tgt);
        return true;
      },
      closeTab: (id) => {
        const tgt = tabs.find((x) => x.id === id);
        if (!tgt) return false;
        close(tgt);
        return true;
      },
      searchWeb: (q) => {
        const url = address(q, data.prefs, active?.private || false);
        if (url) select(add(url, active?.private || false, { space: data.space }));
        return url;
      },
      getFormFields: async () => {
        const w=web(active);
        if(!w || w.isDestroyed() || !/^https?:/.test(w.getURL()))return null;
        const result=await w.executeJavaScriptInIsolatedWorld(1001,[{code:"("+inspectForm.toString()+")()"}]);
        return result;
      },
      fillForm: async (url,fields) => {
        const w=web(active);
        if(!w || w.isDestroyed() || w.getURL()!==url)return 0;
        const result=await w.executeJavaScriptInIsolatedWorld(1001,[{
          code:"("+inspectForm.toString()+")("+JSON.stringify({url,fields})+")"
        }]);
        return result?.count || 0;
      },
      getPageText: async () => {
        const w = web(active);
        if (!w || !active?.url) return null;
        try {
          const r = await w.executeJavaScriptInIsolatedWorld(1001, [{
            code: `(()=>{${getReadabilitySource()}\n;const r=new Readability(document.cloneNode(true)).parse();return r?{title:r.title,text:r.textContent.slice(0,15000)}:{title:document.title,text:(document.body?.innerText||'').slice(0,15000)}})()`,
          }]);
          return { ...r, url: active.url };
        } catch {
          return null;
        }
      },
      confirm: (msg) => confirm(msg),
      onLog: (entry) => {
        if (win && !win.isDestroyed()) win.webContents.send("ai-log", entry);
      },
      onStream: (chunk) => {
        if (win && !win.isDestroyed()) win.webContents.send("ai-stream", chunk);
      },
    });
    // Warm up DNS/TLS connections for YouTube & Google media (deferred 250ms so first paint stays fast)
    setTimeout(() => {
      for (const host of [
        "https://www.youtube.com",
        "https://i.ytimg.com",
        "https://yt3.ggpht.com",
        "https://www.gstatic.com",
      ]) {
        try { normal.preconnect({ url: host, numSockets: 2 }); } catch {}
      }
    }, 250);
    setImmediate(() => ensureBookmarkFavicons());
    win = new BrowserWindow({
      show: false,
      width: 1260,
      height: 810,
      minWidth: 790,
      minHeight: 520,
      backgroundColor: isGlassActive() ? "#00000000" : "#111318",
      backgroundMaterial: isGlassActive() && process.platform === "win32" ? "acrylic" : "none",
      titleBarStyle: "hidden",
      titleBarOverlay: { color: isGlassActive() ? "#00000000" : "#20242b", symbolColor:"#e9edf4", height: (data.prefs.designProfile === "zen" || data.prefs.designProfile === "arc" || (data.prefs.designProfile === "void" && data.prefs.zen) || (data.prefs.designProfile === "edge" && data.prefs.verticalTabs)) ? 44 : 36 },
      icon: voidLogoIconPath(1),
      webPreferences: { ...prefs, preload: path.join(__dirname, "preload.js") },
    });
    startupMark("windowCreatedMs");
    if (process.platform === "win32" && app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR) {
      const marker=path.join(app.getPath("userData"),"branding-repair-paes-v1.json");
      const identity=process.execPath+"|"+app.getVersion()+"|"+fs.statSync(process.execPath).mtimeMs;
      let previous=""; try { previous=fs.readFileSync(marker,"utf8"); } catch {}
      if(previous!==identity) require("./windows-branding").repairShortcuts(process.execPath).then(r=>{
        if(r.ok)try{fs.writeFileSync(marker,identity);}catch{}
      });
    }
    services.backdrop(win, { ...data.prefs, glass: isGlassActive() });
    updateTitlebar();
    registerBossKey();
    const autoSleepTimer = setInterval(async () => {
      const mins = Number(data?.prefs?.tabAutoSleepMin || (data?.prefs?.gameMode ? 5 : 0));
      if (!mins || quitting) return;
      const cutoff = Date.now() - mins * 60000;
      let changed = false;
      for (const x of tabs) {
        if ((x.lastActiveAt || 0) < cutoff && await canAutoSleep(x)) {
          sleepTab(x);
          changed = true;
        }
      }
      if (changed) emit();
    }, 60000);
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
    let startupShown = false;
    ipcMain.handle("startup-ready", async e => {
      if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame || startupShown) return;
      startupShown = true;
      startupMark("uiPaintedMs");
      if (!bossHidden) win.show();
      startupMark("windowShownMs");
      startupTrace.cpuMicroseconds = process.cpuUsage();
      startupTrace.mainProcessResourceUsage = process.resourceUsage();
      if (process.env.VOID_STARTUP_TRACE) {
        const traceTmp = process.env.VOID_STARTUP_TRACE + ".tmp-" + randomUUID();
        try {
          await fs.promises.writeFile(traceTmp, JSON.stringify(startupTrace, null, 2), {flag:"wx"});
          await fs.promises.rename(traceTmp, process.env.VOID_STARTUP_TRACE);
        } catch { await fs.promises.unlink(traceTmp).catch(() => {}); }
      }
    });
    ipcMain.on("startup-failed", e => {
      if (e.sender !== win.webContents || e.senderFrame !== win.webContents.mainFrame || startupShown) return;
      dialog.showErrorBox("P · A · E · S", "Не удалось подготовить интерфейс. Перезапустите браузер.");
      app.quit();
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
    ipcMain.on("cws-page-install", async (e, extId) => {
      try {
        if (e.senderFrame !== e.sender.mainFrame || !tabs.some((x) => web(x) === e.sender)) return;
        const senderUrl = e.sender.getURL() || "";
        if (
          typeof extId !== "string" ||
          !/^[a-p]{32}$/.test(extId) ||
          !/^https:\/\/(?:chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\//i.test(senderUrl)
        ) return;
        const res = await store.installFromWebStore(win, extId);
        e.sender.send("cws-install-done", !!res?.ok, !!res?.already);
        emit(true);
      } catch (err) {
        e.sender.send("cws-install-done", false, false);
        await message(err.message || String(err));
      }
    });
    ipcMain.on("page-tool-ready", (e) => {
      if (e.senderFrame !== e.sender.mainFrame || !tabs.some((x) => web(x) === e.sender)) return;
      try { e.sender.send("void-page-config", getPageConfig()); } catch {}
    });
    async function saveImageWithDialog(wc, rawUrl, suggestedAlt = "", isPriv = false) {
      try {
        const src = String(rawUrl || "").trim();
        if (!src) throw new Error("Изображение не найдено на странице.");
        if (src.startsWith("blob:")) throw new Error("Это временное защищённое изображение (blob:). Откройте оригинал или сделайте скриншот.");
        let buf, mime = "";
        if (/^data:image\/([a-z0-9+.-]+);base64,/i.test(src)) {
          const m = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(src);
          mime = m[1].toLowerCase();
          buf = Buffer.from(m[2], "base64");
        } else if (/^data:image\/svg\+xml[^,]*,/i.test(src)) {
          const idx = src.indexOf(",");
          mime = "image/svg+xml";
          buf = Buffer.from(decodeURIComponent(src.slice(idx + 1)), "utf8");
        } else if (safe(src)) {
          const res = await (wc?.session || normal).fetch(src, { credentials: "include", signal: AbortSignal.timeout(15000) });
          if (!res.ok) throw new Error(`Сервер отказал в загрузке (HTTP ${res.status}). Изображение может быть защищено.`);
          mime = String(res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
          if (mime && !mime.startsWith("image/") && mime !== "application/octet-stream") {
            throw new Error(`Сервер вернул не изображение (${mime}). Возможно, сработала защита от скачивания.`);
          }
          buf = Buffer.from(await res.arrayBuffer());
        } else {
          throw new Error("Неподдерживаемый адрес изображения.");
        }
        const extMap = { "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif", "image/svg+xml": "svg", "image/bmp": "bmp", "image/x-icon": "ico" };
        let baseName = "image";
        let ext = extMap[mime] || "";
        if (!src.startsWith("data:")) {
          try {
            const pName = path.basename(new URL(src).pathname);
            const dot = pName.lastIndexOf(".");
            if (pName && pName !== "/") {
              baseName = (dot > 0 ? pName.slice(0, dot) : pName).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 80) || "image";
              if (!ext && dot > 0) {
                const candidate = pName.slice(dot + 1).toLowerCase();
                if (/^(png|jpe?g|webp|gif|avif|svg|bmp|ico)$/.test(candidate)) ext = candidate;
              }
            }
          } catch {}
        }
        if (baseName === "image" && suggestedAlt) {
          const cleaned = String(suggestedAlt).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().slice(0, 60);
          if (cleaned) baseName = cleaned;
        }
        if (!ext) ext = "png";
        const defaultName = `${baseName}.${ext}`;
        const picked = await dialog.showSaveDialog(win, {
          title: "Сохранить изображение",
          defaultPath: path.join(app.getPath("downloads"), defaultName),
          filters: [
            { name: "Изображения", extensions: [...new Set([ext, "png", "jpg", "jpeg", "webp", "gif", "avif", "svg", "bmp"])] },
            { name: "Все файлы", extensions: ["*"] },
          ],
        });
        if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
        await fs.promises.writeFile(picked.filePath, buf);
        downloads.unshift({
          id: ++next,
          private: !!isPriv,
          name: path.basename(picked.filePath),
          url: src.startsWith("data:") ? "" : safe(src),
          path: picked.filePath,
          total: buf.byteLength,
          bytes: buf.byteLength,
          status: "completed",
        });
        emit(true);
        return { ok: true, path: picked.filePath };
      } catch (err) {
        await dialog.showMessageBox(win, {
          type: "warning",
          title: "Не удалось сохранить изображение",
          message: err.message || "Изображение недоступно или защищено сайтом.",
          buttons: ["ОК"],
        });
        return { ok: false, error: err.message };
      }
    }
    ipcMain.on("page-tool", (e, msg) => {
      if (e.senderFrame !== e.sender.mainFrame || !msg || typeof msg !== "object") return;
      const srcTab = tabs.find((x) => web(x) === e.sender);
      if (!srcTab) return;
      const op = msg.op;
      if (op === "copy" && typeof msg.text === "string" && msg.text.length <= 50000) {
        if (data.prefs.autoCopySelection || data.prefs.superDrag) clipboard.writeText(msg.text);
      } else if (op === "paste" && data.prefs.middleClickPaste) {
        e.sender.paste();
      } else if (op === "altSaveImage") {
        if (data.prefs.altClickSaveImage !== false) {
          saveImageWithDialog(e.sender, msg.url, msg.alt || "", srcTab.private).catch(() => {});
        }
      } else if (op === "download" && safe(msg.url)) {
        (srcTab.private ? privateSession || normal : normal)?.downloadURL(safe(msg.url));
      } else if (op === "openBgTab" && safe(msg.url)) {
        const nt = add(safe(msg.url), srcTab.private, { space: srcTab.space });
        navigate(nt, safe(msg.url));
        emit(true);
      } else if (op === "search" && typeof msg.text === "string" && msg.text.trim()) {
        const u = address(msg.text.trim().slice(0, 200), data.prefs, srcTab.private);
        if (u) select(add(u, srcTab.private, { space: srcTab.space }));
      }
    });
    const isPopupSender = (e) =>
      !!popupWin && !popupWin.isDestroyed() &&
      e.sender === popupWin.webContents &&
      e.senderFrame === popupWin.webContents.mainFrame;
    ipcMain.on("popup-close", (e) => { if (isPopupSender(e)) closePopup(); });
    ipcMain.on("popup-resize", (e, size) => {
      if (!isPopupSender(e) || !size) return;
      const b = popupWin.getBounds();
      const wb = win.getContentBounds();
      const w = Math.max(200, Math.min(440, Math.round(size.width || b.width)));
      const h = Math.max(80, Math.min(wb.height - 16, Math.round(size.height || b.height)));
      let x = b.x;
      let y = b.y;
      if (popupAnchor) {
        const { rawX, rawY, btnH, btnW, beside } = popupAnchor;
        const openUp = rawY > wb.height * 0.55;
        x = wb.x + Math.max(6, Math.min(beside ? rawX + btnW + 6 : rawX, wb.width - w - 6));
        y = wb.y + (beside ? Math.max(6, Math.min(rawY, wb.height - h - 6)) : openUp
          ? Math.max(6, Math.min(rawY - h - 8, wb.height - h - 6))
          : Math.max(6, Math.min(rawY + btnH + 4, wb.height - h - 6)));
      } else {
        x = Math.max(wb.x + 6, Math.min(b.x, wb.x + wb.width - w - 6));
        y = Math.max(wb.y + 6, Math.min(b.y, wb.y + wb.height - h - 6));
      }
      popupWin.setBounds({ x, y, width: w, height: h });
    });
    ipcMain.handle("popup-action", async (e, { op, value } = {}) => {
      if (!isPopupSender(e)) return;
      const w = web(active);
      switch (op) {
        case "new": select(add(data.prefs.start, active.private)); break;
        case "private": await command("private"); break;
        case "panel":
          if (value === "store") await command("openCws");
          else show(value || "");
          break;
        case "go": if (safe(value)) { panel = ""; navigate(active, value); } break;
        case "bookmark": await command("bookmark"); return { state: buildPopupPayload("bookmarks") };
        case "addBookmark": await command("addBookmark", value); return { state: buildPopupPayload("bookmarks") };
        case "openBmNewTab":
          if (safe(value)) { panel = ""; const nt = add(value, active.private); select(nt); navigate(nt, value); }
          break;
        case "editBm":
          win.webContents.send("ui-action", { op: "editBm", value: String(value || "") });
          break;
        case "removeBookmark": await command("remove", value); return { state: buildPopupPayload("bookmarks") };
        case "clearHistory": await command("clearHistory"); return { state: buildPopupPayload("history") };
        case "selectTab": { const tgt = tabs.find((x) => x.id === Number(value)); if (tgt) select(tgt); break; }
        case "closeTab": { const tgt = tabs.find((x) => x.id === Number(value)); if (tgt) close(tgt); return { state: buildPopupPayload("tabs") }; }
        case "tabPin": await command("pin", Number(value)); break;
        case "tabDup": { const tgt = tabs.find((x) => x.id === Number(value)); if (tgt) select(add(tgt.url, tgt.private)); break; }
        case "edit":
          if (["undo","copy","paste"].includes(value)) w?.[value]();
          break;
        case "checkUpdates": {
          const result=await require("./update-check").check();
          if(!result.ok)await message(result.error);
          break;
        }
        case "rollbackUpdate": {
          const result=await require("./update-check").rollback();
          if(!result.ok) await message(result.error);
          break;
        }
        case "newWindow": newBrowserWindow(); break;
        case "detachTab": await command("detachTab", Number(value)); break;
        case "tabGroup": { const tgt = tabs.find((x) => x.id === Number(value)); if (tgt) { select(tgt); show("group"); } break; }
        case "tabSplit": await command("split", Number(value)); break;
        case "tabMute": { const tgt = tabs.find((x) => x.id === Number(value)); const pw = web(tgt); if (pw) pw.setAudioMuted(!pw.isAudioMuted()); break; }
        case "undo": await command("undo"); break;
        case "openLink": if (safe(value)) select(add(value, active.private)); break;
        case "copyText": if (value) clipboard.writeText(String(value)); break;
        case "searchText": if (value) { const u = address(String(value), data.prefs, active.private); if (u) select(add(u, active.private)); } break;
        case "aiSelection":
          if (value) {
            try {
              const payload = JSON.parse(String(value));
              if (payload?.text && win && !win.isDestroyed()) {
                win.webContents.send("ui-action", { op: "aiSelection", task: payload.task, prompt: payload.prompt, text: payload.text });
              }
            } catch {}
          }
          break;
        case "back": await command("back"); break;
        case "forward": await command("forward"); break;
        case "reload": await command("reload"); break;
        case "zoom":
          if (w) {
            const nz = Math.max(0.5, Math.min(3, (w.getZoomFactor() || 1) + Number(value || 0)));
            w.setZoomFactor(nz);
            emit();
            return { zoom: Math.round(nz * 100) };
          }
          break;
        case "fullscreen": win.setFullScreen(!win.isFullScreen()); break;
        case "print": w?.print(); break;
        case "savePage": await saveWebPage(w); break;
        case "siteNotifications": await siteNotifications(w); break;
        case "translateSelection": {
          const text = String(value || "").slice(0,6000);
          if (text && await confirm("Передать выделенный текст в Google Translate?"))
            select(add("https://translate.google.com/?sl=auto&tl=ru&text=" + encodeURIComponent(text) + "&op=translate", active.private));
          break;
        }
        case "devtools": w?.openDevTools({ mode: "detach" }); break;
        case "read": { const art = await command("read"); if (art) show("reader"); break; }
        case "qr": show("qr"); break;
        case "translatePage": await command("translatePage"); break;
        case "snapshot": await command("snapshot"); break;
        case "toggleVertical": await command("prefs", { verticalTabs: !data.prefs.verticalTabs }); break;
        case "toggleCollapsed": await command("prefs", { collapsed: !data.prefs.collapsed }); break;
        case "setCollapsed": await command("prefs", { collapsed: value === "true" }); return { state: buildPopupPayload("menu") };
        case "splitToggle": {
          const other = tabs.find((x) => x.space === data.space && x.id !== active.id && x.url);
          await command("split", other?.id || 0);
          break;
        }
        case "toggleAdblock": await command("prefs", { adblockEnabled: !data.prefs.adblockEnabled }); return { state: buildPopupPayload("shield") };
        case "toggleSiteAdblock": if (adblocker) adblocker.toggleSite(value || active.url); refreshCosmetics(); emit(); return { state: buildPopupPayload("shield") };
        case "adblockLevel": await command("prefs", { adblockLevel: value }); return { state: buildPopupPayload("shield") };
        case "updateAdblock": if (adblocker) await adblocker.updateLists(); refreshCosmetics(); emit(); break;
        case "extToggle": {
          const ex = store.list().find((x) => x.id === value);
          if (ex) await store.manage(win, { id: value, op: ex.enabled ? "disable" : "enable" });
          emit();
          return { state: buildPopupPayload("store") };
        }
        case "extPin":
          await store.manage(win, { id: value, op: "pin" });
          emit();
          return { state: buildPopupPayload("store") };
        case "extOpenPopup":
          await store.manage(win, { id: value, op: "popup", anchor: extensionMenuAnchor });
          break;
        case "extOptions":
          await store.manage(win, { id: value, op: "options" });
          break;
        case "extManage":
          show("store");
          win.webContents.send("ui-action", { op: "extManage", value: String(value || "") });
          break;
        case "extUpdateCws":
          await store.manage(win, { id: value, op: "updateCws" });
          emit();
          break;
        case "extRollback":
          await store.manage(win, { id: value, op: "rollbackCws" }); emit(); break;
        case "extMoveUp":
        case "extMoveDown":
          await store.manage(win, { id: value, op: "move", input: op === "extMoveUp" ? "up" : "down" }); emit(); break;
        case "extRemove":
          await store.manage(win, { id: value, op: "remove" });
          emit();
          return { state: buildPopupPayload("store") };
        case "extInstall":
          await store.manage(win, { id: value, op: "install" });
          emit();
          break;
        case "dlShow": { const d = downloads.find((x) => x.id === Number(value)); if (d?.path) shell.showItemInFolder(d.path); break; }
        case "dlPause": await command("download", { id: Number(value), op: "pause" }); return { state: buildPopupPayload("downloads") };
        case "dlRemove": await command("download", { id: Number(value), op: "remove" }); return { state: buildPopupPayload("downloads") };
        case "openFolder": shell.openPath(folder || app.getPath("downloads")); break;
        case "mediaCmd": {
          const [id, mop, mv] = String(value || "").split("|");
          const result = await media.act({ id: Number(id), op: mop, value: Number(mv) }, active.private);
          return { state: buildPopupPayload("media", { mediaError: mop === "pip" && result === false ? "Картинка в картинке недоступна на этой странице." : "" }) };
        }
        case "pref": if (value && typeof value === "object") await command("prefs", value); break;
        case "quit": app.quit(); break;
      }
      emit(true);
    });
    win.on("resize", () => { closePopup(); store.closeExtensionPopup(); layout(); });
    win.on("move", () => { closePopup(); store.closeExtensionPopup(); });
    nativeTheme.on("updated", () => { updateTitlebar(); emit(); });
    win.on("close", () => {
      quitting = true;
      clearInterval(autoSleepTimer);
      try { globalShortcut.unregisterAll(); } catch {}
      ai?.stop();
      closePopup();
      store.closeExtensionPopup();
      if (popupWin && !popupWin.isDestroyed()) popupWin.destroy();
      adblocker?.saveMeta();
      try {
        const obj = {};
        for (const [k, v] of [...faviconCache.entries()].slice(-300)) obj[k] = v;
        fs.writeFileSync(getFaviconCacheFile(), JSON.stringify(obj));
      } catch {}
      if (data.prefs.clearOnExit) normal?.clearCache().catch(() => {});
      persistSync();
      for (let t of tabs) dispose(t);
    });
    app.on("second-instance", (_,argv) => {
      const incoming = incomingLink(argv);
      if (incoming) select(add(incoming,false));
      if (win.isMinimized()) win.restore();
      win.focus();
    });
    init();
    session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>{
      const types=details.mediaTypes || [];
      callback(wc===win.webContents && wc.getURL().startsWith("file:") &&
        permission==="media" && types.length>0 && types.every(t=>t==="audio"));
    });
    session.defaultSession.setPermissionCheckHandler((wc,permission,_origin,details)=>
      wc===win.webContents && wc.getURL().startsWith("file:") && permission==="media" && details.mediaType==="audio");
    win.webContents.on("render-process-gone", () => {
      if (!startupShown && !quitting) {
        dialog.showErrorBox("P · A · E · S", "Не удалось запустить интерфейс. Перезапустите браузер.");
        app.quit();
      }
    });
    win.loadFile(path.join(__dirname, "ui.html")).catch(() => {
      if (!quitting) {
        dialog.showErrorBox("P · A · E · S", "Не удалось загрузить интерфейс.");
        app.quit();
      }
    });
  });
app.on("window-all-closed", () => app.quit());
if (privateProcess) app.on("quit", () => {
  const helper = spawn(process.execPath, [path.join(__dirname, "clean-private.js"), privateDataRoot], {
    env:{ ...process.env, ELECTRON_RUN_AS_NODE:"1" },
    detached:true, windowsHide:true, stdio:"ignore"
  });
  helper.unref();
});
