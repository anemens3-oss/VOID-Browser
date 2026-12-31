const widgetState = require("./widget-state");
const hotkeys = {
  // Вкладки
  new: "Ctrl+KeyT",
  close: "Ctrl+KeyW",
  undo: "Ctrl+Shift+KeyT",
  next: "Ctrl+Tab",
  prev: "Ctrl+Shift+Tab",
  pin: "Alt+KeyP",
  duplicate: "Ctrl+Shift+KeyD",
  tabs: "Ctrl+Shift+KeyA",
  tab1: "Ctrl+Digit1",
  tab2: "Ctrl+Digit2",
  tab3: "Ctrl+Digit3",
  tab4: "Ctrl+Digit4",
  tab5: "Ctrl+Digit5",
  tab6: "Ctrl+Digit6",
  tab7: "Ctrl+Digit7",
  tab8: "Ctrl+Digit8",
  tab9: "Ctrl+Digit9",
  // Окна
  newWindow: "Ctrl+KeyN",
  fullscreen: "F11",
  bossKey: "Ctrl+Shift+KeyB",
  // Навигация
  address: "Ctrl+KeyL",
  reload: "Ctrl+KeyR",
  hardReload: "Ctrl+Shift+KeyR",
  back: "Alt+ArrowLeft",
  forward: "Alt+ArrowRight",
  home: "Alt+Home",
  find: "Ctrl+KeyF",
  // Загрузки и изображения
  downloads: "Ctrl+KeyJ",
  openDownloadsFolder: "Ctrl+Alt+KeyJ",
  cancelActiveDownload: "",
  saveActiveImage: "Alt+Shift+KeyS",
  // Закладки
  bookmark: "Ctrl+KeyD",
  bookmarks: "Ctrl+Shift+KeyO",
  // История
  history: "Ctrl+KeyH",
  // Скриншоты
  screenshot: "Ctrl+Shift+KeyS",
  // P · A · E · S AI
  ai: "Ctrl+Shift+KeyI",
  aiVoice: "Ctrl+Shift+KeyV",
  // Режимы Classic и Zen
  modeClassic: "",
  modeZen: "",
  toggleMode: "Ctrl+Shift+KeyZ",
  spacePrev: "Ctrl+Alt+ArrowLeft",
  spaceNext: "Ctrl+Alt+ArrowRight",
  studio: "Ctrl+Comma",
  // Приватность
  private: "Ctrl+Shift+KeyN",
  clearData: "Ctrl+Shift+Delete",
  // Дополнительные инструменты
  commands: "Ctrl+Shift+KeyP",
  settings: "Alt+Comma",
  devtools: "F12",
};
const { designProfiles } = require("./design-profiles/profiles");
const defaults = {
  theme: "dark",
  style: "Graphite",
  colorScheme: "default",
  zen: false,
  designProfile: "void",
  collapsed: false,
  width: 236,
  radius: 5,
  density: 40,
  alpha: 58,
  grain: 3,
  blur: 16,
  dim: 28,
  fit: "cover",
  accent: "#aeb4bc",
  customBg: "#0b0c0e",
  customBar: "#17191c",
  customCard: "#22252a",
  customInk: "#edf0f2",
  customLine: "#44494f",
  customAccent: "#b8bdc4",
  motion: true,
  ecoMode: false,
  globalPrivacyControl: true,
  cleanTrackingParams: false,
  referrerPolicy: "strict-origin",
  protectionProfile: "standard",
  engine: "Google",
  secret: "DuckDuckGo",
  custom: "",
  start: "",
  suggest: true,
  network: false,
  restore: true,
  smooth: true,
  scrollMs: 170,
  scrollPower: 100,
  glass: true,
  tint: "#6a819b",
  position: "center",
  gestures: false,
  tracking: true,
  cookies: true,
  thirdPartyCookies: false,
  webRtcPolicy: "default_public_interface_only",
  secureDns: "automatic",
  proxyMode: "system",
  proxyAddress: "",
  blockedHosts: "",
  gameMode: false,
  clock: true,
  clock24: true,
  date: true,
  weather: false,
  weatherCity: "",
  weatherUnit: "C",
  widgetSize: "compact",
  widgetOrder: "clock-first",
  links: true,
  recent: true,
  downloads: true,
  readSize: 20,
  readWidth: 740,
  font: 14,
  language: "ru",
  startupMode: "restore",
  verticalTabs: false,
  braveToolbarHidden: false,
  tabPreview: true,
  bookmarksBar: false,
  adblockEnabled: true,
  adblockLevel: "standard",
  doNotTrack: true,
  httpsOnly: true,
  blockPopups: true,
  safeBrowsing: true,
  clearOnExit: false,
  spellcheck: true,
  highContrast: false,
  reducedMotion: false,
  defaultZoom: 100,
  mediaPipButton: true,
  mediaCompact: false,
  askDownloadLocation: false,
  sidebarSide: "left",
  gxCpuLimit: 0,
  gxRamLimit: 0,
  gxNetLimit: 0,
  gxSounds: false,
  voidLogo: 1,
  launchAnim: 1,
  launchSplash: false,
  launchSound: false,
  launchVolume: 70,
  voidHomeFont: "system",
  voidHomeShape: "round",
  voidHomeScale: 100,
  voidHomeDensity: 100,
  voidOutlineWidth: 1,
  voidOutlineEnabled: false,
  voidOutlineBright: 70,
  voidOutlineAngle: 110,
  voidOutlineMotion: false,
  voidOutlineSpeed: 6,
  voidOutlineDirection: "forward",
  voidHomeLogo: false,
  voidWeatherVisible: true,
  tabStyle: "standard",
  tabRadius: 8,
  voidTabWidth: 210,
  voidTabHeight: 32,
  tabCompact: false,
  tabPosition: "top",
  hideTabSearch: false,
  hideTabSeparators: false,
  tabWheelScroll: true,
  tabRmbWheelScroll: true,
  tabDoubleClickClose: true,
  tabRightClickClose: false,
  tabHoverSwitch: false,
  tabAutoSleepMin: 0,
  bmAutoHide: false,
  bmAlign: "left",
  bmIconsOnly: false,
  bmMaxWidth: 160,
  bmHideExtras: false,
  bmHoverExpand: true,
  bmOpenNewTab: false,
  bmEdgeSidebar: false,
  autoCopySelection: false,
  middleClickPaste: false,
  altClickSaveImage: true,
  videoToolbar: true,
  siteDarkMode: false,
  siteDarkIntensity: 85,
  siteDarkExclude: "",
  eyeCareMode: false,
  eyeCareStrength: 28,
  userScriptsEnabled: false,
  dlAutoRename: true,
  dlSound: "none",
  dlParallel: 4,
  dlExternalPath: "",
  superDrag: false,
  superDragLinkDir: "right",
  superDragTextDir: "left",
  superDragImgAction: "open",
  chromiumFlags: "",
  launchArgs: "",
  presetProfile: "custom",
  aiEnabled: true,
  aiProvider: "openai",
  aiModel: "",
  aiEndpoint: "",
  aiAllowNav: true,
  aiAllowPageRead: true,
  aiConfirmRisky: true,
};
const engines = {
  Google: "https://www.google.com/search?q=",
  DuckDuckGo: "https://duckduckgo.com/?q=",
  Bing: "https://www.bing.com/search?q=",
  Brave: "https://search.brave.com/search?q=",
  Yahoo: "https://search.yahoo.com/search?p=",
  Ecosia: "https://www.ecosia.org/search?q=",
  Startpage: "https://www.startpage.com/sp/search?query=",
};
function safe(s) {
  try {
    let u = new URL(s);
    return ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      s.length < 32768
      ? u.href
      : "";
  } catch {
    return "";
  }
}
function address(s, p, priv) {
  s = s.trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return safe(s);
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#]|$)/i.test(s))
    return safe("http://" + s);
  if (/^[^\s/:]+\.[^\s/:]+(:\d+)?([/?#]|$)/.test(s))
    return safe("https://" + s);
  if (/^[\w+.-]+:/.test(s)) return "";
  let engine = priv ? p.secret : p.engine;
  let shortcut = s.match(/^!(\w+) (.+)$/);
  if (shortcut) {
    let name = Object.keys(engines).find((n) =>
      n.toLowerCase().startsWith(shortcut[1].toLowerCase()),
    );
    if (name) {
      engine = name;
      s = shortcut[2];
    }
  }
  let q = encodeURIComponent(s);
  return safe(
    engine === "Custom" ? p.custom.replace("%s", () => q) : engines[engine] + q,
  );
}
function clean(p = {}) {
  const obj = { ...defaults };
  for (const [k, v] of Object.entries(defaults))
    if (typeof p[k] === typeof v) obj[k] = p[k];
  for (let [k, min, max] of [
    ["scrollMs", 50, 450],
    ["scrollPower", 40, 180],
    ["width", 170, 340],
    ["density", 32, 50],
    ["radius", 0, 30],
    ["dim", 0, 95],
    ["blur", 0, 30],
    ["alpha", 0, 100],
    ["grain", 0, 16],
    ["readWidth", 450, 1100],
    ["readSize", 14, 36],
    ["font", 12, 18],
    ["defaultZoom", 50, 200],
    ["gxCpuLimit", 0, 100],
    ["gxRamLimit", 0, 16],
    ["gxNetLimit", 0, 100],
    ["tabRadius", 0, 18],
    ["voidTabWidth", 110, 320],
    ["voidTabHeight", 24, 36],
    ["tabAutoSleepMin", 0, 120],
    ["bmMaxWidth", 60, 280],
    ["siteDarkIntensity", 20, 100],
    ["eyeCareStrength", 5, 70],
    ["dlParallel", 1, 8],
    ["voidLogo", 1, 4],
    ["launchAnim", 1, 4],
    ["launchVolume", 0, 100],
    ["voidHomeScale", 70, 130],
    ["voidHomeDensity", 50, 150],
    ["voidOutlineWidth", 0, 4],
    ["voidOutlineBright", 0, 100],
    ["voidOutlineAngle", 0, 360],
    ["voidOutlineSpeed", 2, 20],
  ])
    obj[k] = Math.max(min, Math.min(max, Math.round(obj[k])));
  for (let [k, allowed] of Object.entries({
    theme: ["system", "light", "dark"],
    designProfile: Object.keys(designProfiles),
    weatherUnit: ["C", "F"],
    voidHomeFont: ["system", "serif", "mono"],
    voidHomeShape: ["round", "soft", "square"],
    voidOutlineDirection: ["forward", "reverse"],
    widgetSize: ["compact", "expanded"],
    widgetOrder: ["clock-first", "weather-first"],
    style: ["Dark", "Light", "Monochrome", "Graphite", "Custom", "Minimal", "Glass", "Loft", "Classic", "Night", "Paper"],
    colorScheme: ["default", "obsidian", "ocean", "amethyst", "emerald", "amber", "ruby", "sunset", "nord", "paper-light", "custom"],
    fit: ["cover", "contain", "auto"],
    engine: [...Object.keys(engines), "Custom"],
    secret: [...Object.keys(engines), "Custom"],
    language: ["ru", "en"],
    startupMode: ["restore", "home", "blank"],
    adblockLevel: ["standard", "aggressive", "maximum"],
    webRtcPolicy: ["default", "default_public_interface_only", "disable_non_proxied_udp"],
    secureDns: ["system", "automatic", "secure"],
    proxyMode: ["system", "direct", "custom"],
    sidebarSide: ["left", "right"],
    tabStyle: ["standard", "floating", "square"],
    tabPosition: ["top", "bottom"],
    bmAlign: ["left", "center", "right"],
    dlSound: ["none", "chime", "ping", "soft", "crystal"],
    superDragLinkDir: ["right", "left", "up", "down"],
    superDragTextDir: ["left", "right", "up", "down"],
    superDragImgAction: ["open", "save", "copy"],
    presetProfile: ["custom", "minimal", "productivity", "privacy", "developer"],
    aiProvider: ["openai", "openrouter", "deepseek", "groq", "ollama", "anthropic", "gemini", "custom"],
  }))
    if (!allowed.includes(obj[k])) obj[k] = defaults[k];
  obj.proxyAddress = String(obj.proxyAddress || "").slice(0, 250);
  obj.blockedHosts = String(obj.blockedHosts || "").slice(0, 12000);
  obj.siteDarkExclude = String(obj.siteDarkExclude || "").slice(0, 500);
  obj.dlExternalPath = String(obj.dlExternalPath || "").slice(0, 260);
  obj.chromiumFlags = String(obj.chromiumFlags || "").slice(0, 500);
  obj.launchArgs = String(obj.launchArgs || "").slice(0, 500);
  obj.aiModel = String(obj.aiModel || "").slice(0, 120);
  obj.aiEndpoint = obj.aiEndpoint ? (safe(obj.aiEndpoint) || "") : "";
  if (!/^#[a-f\d]{6}$/i.test(obj.accent)) obj.accent = defaults.accent;
  for (const key of ["customBg", "customBar", "customCard", "customInk", "customLine", "customAccent"])
    if (!/^#[a-f\d]{6}$/i.test(obj[key])) obj[key] = defaults[key];
  if (
    !obj.custom.startsWith("https://") ||
    !obj.custom.includes("%s") ||
    !safe(obj.custom)
  )
    obj.custom = "";
  for (let k of ["engine", "secret"])
    if (obj[k] === "Custom" && !obj.custom) obj[k] = defaults[k];
  obj.start = safe(obj.start);
  obj.weatherCity = /^[\p{L}\p{M} .'-]{2,60}$/u.test(obj.weatherCity.trim()) ? obj.weatherCity.trim() : "";
  if (!/^#[a-f0-9]{6}$/i.test(obj.tint)) obj.tint = defaults.tint;
  if (!["top", "center", "bottom", "left", "right"].includes(obj.position))
    obj.position = "center";
  obj.keys = { ...hotkeys };
  const KEY_RE = /^(?:(?:Ctrl|Shift|Alt|Win)\+)+(?:Key[A-Z]|Digit[0-9]|Comma|Period|Slash|Minus|Equal|BracketLeft|BracketRight|Space|Tab|Home|End|Delete|Backspace|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|F(?:[1-9]|1[0-2]))$|^F(?:[1-9]|1[0-2])$/;
  if (p.keys && typeof p.keys === "object") {
    const merged = { ...hotkeys };
    for (const k of Object.keys(hotkeys)) {
      if (p.keys[k] === "") merged[k] = "";
      else if (typeof p.keys[k] === "string" && KEY_RE.test(p.keys[k])) merged[k] = p.keys[k];
    }
    obj.keys = merged;
  }
  obj.altKeys = {};
  if (p.altKeys && typeof p.altKeys === "object") {
    for (const k of Object.keys(hotkeys)) {
      if (typeof p.altKeys[k] === "string" && KEY_RE.test(p.altKeys[k])) obj.altKeys[k] = p.altKeys[k];
    }
  }
  const ALLOWED_VOID_CMDS = ["adblock", "media", "downloads", "history", "bookmarks", "ai", "settings", "studio", "privacy", "snapshot", "split", "tabs", "commands", "private"];
  obj.customHotkeys = [];
  if (Array.isArray(p.customHotkeys)) {
    for (const item of p.customHotkeys.slice(0, 40)) {
      if (!item || typeof item !== "object") continue;
      const actionType = ["openUrl", "newTab", "switchTabIndex", "voidCommand"].includes(item.actionType) ? item.actionType : "";
      if (!actionType) continue;
      let target = "";
      if (actionType === "openUrl") {
        target = safe(String(item.target || "").trim());
        if (!target) continue;
      } else if (actionType === "switchTabIndex") {
        const n = Math.max(1, Math.min(9, Number(item.target) || 1));
        target = String(n);
      } else if (actionType === "voidCommand") {
        if (!ALLOWED_VOID_CMDS.includes(item.target)) continue;
        target = item.target;
      }
      const shortcut = typeof item.shortcut === "string" && KEY_RE.test(item.shortcut) ? item.shortcut : "";
      const altShortcut = typeof item.altShortcut === "string" && KEY_RE.test(item.altShortcut) ? item.altShortcut : "";
      const id = String(item.id || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 32) || ("ch_" + obj.customHotkeys.length);
      const label = String(item.label || target || actionType).trim().slice(0, 60);
      obj.customHotkeys.push({ id, label, actionType, target, shortcut, altShortcut });
    }
  }
  obj.launchSplash = false;
  if (!["default","strict-origin","no-referrer"].includes(obj.referrerPolicy)) obj.referrerPolicy="strict-origin";
  if (!["standard","strict","custom"].includes(obj.protectionProfile)) obj.protectionProfile="custom";
  return obj;
}
const items = (a) =>
  Array.isArray(a)
    ? a
        .filter((t) => safe(t?.url))
        .slice(0, 10000)
        .map((t) => ({
          url: safe(t.url),
          title: String(t.title || t.url).slice(0, 300),
          favicon: /^data:image\/(png|svg\+xml|x-icon|jpeg|webp);base64,[A-Za-z0-9+/=]{1,30000}$/.test(t?.favicon || "") ? t.favicon : "",
            folder: String(t.folder || "").trim().slice(0, 300),
        }))
    : [];
function cleanGradient(g) {
  if (!g || typeof g !== "object") return null;
  const type = ["mesh", "linear", "radial"].includes(g.type) ? g.type : "mesh";
  const bounded = (value,max,fallback) => Number.isFinite(Number(value)) ? Math.max(0,Math.min(max,Math.round(Number(value)))) : fallback;
  const angle = bounded(g.angle,360,135);
  const brightness = Math.max(20, Math.min(160, Math.round(Number(g.brightness) || 100)));
  const softness = Math.max(20, Math.min(95, Math.round(Number(g.softness) || 58)));
  const base = /^#[a-f\d]{6}$/i.test(g.base || "") ? g.base : "#091124";
  const rawPts = Array.isArray(g.points) ? g.points.slice(0, 6) : [];
  const points = rawPts
    .filter((pt) => pt && /^#[a-f\d]{6}$/i.test(pt.color || ""))
    .map((pt) => ({
      x: bounded(pt.x,100,50),
      y: bounded(pt.y,100,50),
      color: pt.color,
    }));
  if (points.length < 2) return null;
  return { type, angle, brightness, softness, base, points };
}
function profile(data = {}) {
  let spaces = (Array.isArray(data.spaces) ? data.spaces : [])
    .slice(0, 40)
    .map((s) => ({
      name: String(s.name).slice(0, 48),
      wall: s.wall === "gradient"
        ? "gradient"
        : /^(?:art-(?:[0-9]|[1-3][0-9]|4[0-3])|#[0-9a-f]{6})$/.test(s.wall)
          ? s.wall
          : /^wall-[a-f0-9-]+\.png$/.test(s.wall)
            ? s.wall
            : "",
      gradient: cleanGradient(s.gradient),
      style: clean(s).style,
    }));
  if (!spaces.length)
    spaces = [
      { name: "Личное", wall: "art-0", style: "Graphite" },
      { name: "Работа", wall: "art-1", style: "Graphite" },
    ];
  return {
    recentWalls: Array.isArray(data.recentWalls)
      ? data.recentWalls.filter(Number.isInteger)
      : [],
    favorites: Array.isArray(data.favorites)
      ? data.favorites.filter(Number.isInteger)
      : [],
    prefs: clean(data.prefs || data),
    widgets: widgetState.clean(data.widgets),
    spaces,
    space: spaces[data.space] ? Number(data.space) : 0,
    bookmarks: items(data.bookmarks),
    history: items(data.history),
    userStyles: Array.isArray(data.userStyles)
      ? data.userStyles.slice(0, 50).filter((x) => x && typeof x.host === "string" && typeof x.css === "string").map((x) => ({
          host: x.host.trim().toLowerCase().slice(0, 120),
          css: x.css.slice(0, 20000),
          enabled: x.enabled !== false,
        }))
      : [],
    userScripts: Array.isArray(data.userScripts)
      ? data.userScripts.slice(0, 30).filter((x) => x && typeof x.host === "string" && typeof x.js === "string").map((x) => ({
          host: x.host.trim().toLowerCase().slice(0, 120),
          js: x.js.slice(0, 20000),
          enabled: !!x.enabled,
        }))
      : [],
    welcomed: !!data.welcomed,
    tutorial: {
      version: 2,
      completed: !!data.tutorial?.completed,
      skipped: !!data.tutorial?.skipped,
      lastStep: Math.max(0, Math.min(7, Number(data.tutorial?.lastStep) || 0)),
      seenVersion: Math.max(0, Number(data.tutorial?.seenVersion) || 0),
      dismissedUpdate: Math.max(0, Number(data.tutorial?.dismissedUpdate) || 0),
    },
    tabs: (Array.isArray(data.tabs) ? data.tabs : [])
      .slice(0, 300)
      .map((t) => ({
        url: safe(typeof t === "string" ? t : t?.url),
        title: String(t?.title || "").slice(0, 300),
        favicon: /^data:image\/png;base64,[A-Za-z0-9+/=]{1,20000}$/.test(t?.favicon || "") ? t.favicon : "",
        space: spaces[t?.space] ? Number(t.space) : 0,
        last: !!t?.last,
        pin: !!t?.pin,
        group: String(t?.group || "").slice(0, 30),
        groupColor: ["#8ab4f8", "#e57373", "#ffb74d", "#81c784", "#ba91e8", "#80cbc4"].includes(t?.groupColor) ? t.groupColor : "",
        active: !!t?.active,
      })),
  };
}
module.exports = { profile, clean, cleanGradient, safe, address, items, engines, hotkeys };
