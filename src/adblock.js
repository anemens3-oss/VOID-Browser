/* VOID Real AdBlock Engine — 253,000+ real rules (EasyList + EasyPrivacy + RUAdList + Peter Lowe)
 * powered by @ghostery/adblocker-electron with real fromElectronDetails(),
 * per-site cosmetic CSS filtering, allowlist, custom rules & live update. */
const fs = require("node:fs");
const path = require("node:path");
const { net } = require("electron");

let ElectronBlocker = null;
let fromElectronDetails = null;
let Request = null;
try {
  ({ ElectronBlocker, fromElectronDetails, Request } = require("@ghostery/adblocker-electron"));
} catch (err) {
  console.warn("Adblocker package unavailable:", err.message);
}

const FILTER_LIST_URLS = [
  "https://easylist.to/easylist/easylist.txt",
  "https://easylist.to/easylist/easyprivacy.txt",
  "https://easylist-downloads.adblockplus.org/ruadlist+easylist.txt",
  "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext",
];

const EXTRA_FALLBACK_RE = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.com|an\.yandex\.ru|yabs\.yandex\.ru|yandexadexchange\.net|adfox\.ru|bs\.yandex\.ru|awaps\.yandex\.net|mc\.yandex\.(ru|com)|relap\.io|smi2\.ru|begun\.ru|marketgid\.com|lentainform\.com|directadvert\.ru|admixer\.net|adriver\.ru|soloway\.ru|hybrid\.ai|ads\.vk\.com|rs\.mail\.ru|top-fwz1\.mail\.ru|target\.my\.com|google-analytics\.com|googletagmanager\.com|connect\.facebook\.net|taboola\.com|outbrain\.com|mgid\.com|criteo\.(com|net)|pubmatic\.com|rubiconproject\.com|adnxs\.com|openx\.net|popads\.net|propellerads\.com)$/i;

const hostCache = new Map();
function extractHost(url) {
  if (!url) return "";
  const hit = hostCache.get(url);
  if (hit !== undefined) return hit;
  let h = "";
  const m = /^https?:\/\/([^/:?#]+)/i.exec(url);
  if (m) h = m[1].toLowerCase();
  if (hostCache.size > 600) hostCache.clear();
  hostCache.set(url, h);
  return h;
}
function extractDomain(host) {
  const parts = String(host || "").split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  return parts.slice(-2).join(".");
}

class VoidAdBlocker {
  constructor(userDataDir, onUpdate) {
    this.userDataDir = userDataDir;
    this.onUpdate = onUpdate || (() => {});
    this.cacheFile = path.join(userDataDir, "adblock-engine.bin");
    this.metaFile = path.join(userDataDir, "adblock-meta.json");
    this.bundledBin = path.join(__dirname, "assets", "adblock-engine.bin");
    this.bundledMeta = path.join(__dirname, "assets", "adblock-meta.json");
    this.engine = null;
    this.enabled = true;
    this.level = "standard";
    this.whitelist = new Set();
    this.customRules = [];
    this.cosmeticCache = new Map();
    this.verdictCache = new Map();
    this.stats = {
      blockedTotal: 0,
      blockedSession: 0,
      bytesSavedKB: 0,
      lastUpdated: "",
      rulesCount: 0,
      source: "easylist+easyprivacy+ruadlist",
      perHost: {},
    };
    this._saveTimer = null;
    this._emitLast = 0;
    this._emitTimer = null;
    this.loadMeta();
  }

  _scheduleSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.saveMeta();
    }, 2500);
  }

  _scheduleUpdate() {
    const now = Date.now();
    if (now - this._emitLast >= 450) {
      this._emitLast = now;
      this.onUpdate();
      return;
    }
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      this._emitLast = Date.now();
      this.onUpdate();
    }, 450);
  }

  loadMeta() {
    try {
      const bm = JSON.parse(fs.readFileSync(this.bundledMeta, "utf8"));
      if (Number.isFinite(bm.rulesCount)) this.stats.rulesCount = bm.rulesCount;
      if (bm.source) this.stats.source = bm.source;
      if (bm.compiledAt) this.stats.lastUpdated = bm.compiledAt;
    } catch {}
    try {
      const m = JSON.parse(fs.readFileSync(this.metaFile, "utf8"));
      if (Array.isArray(m.whitelist)) this.whitelist = new Set(m.whitelist.filter((x) => typeof x === "string"));
      if (Array.isArray(m.customRules)) this.customRules = m.customRules.filter((x) => typeof x === "string");
      if (Number.isFinite(m.blockedTotal)) this.stats.blockedTotal = m.blockedTotal;
      if (Number.isFinite(m.bytesSavedKB)) this.stats.bytesSavedKB = m.bytesSavedKB;
      if (m.rulesCount > this.stats.rulesCount) this.stats.rulesCount = m.rulesCount;
      if (typeof m.lastUpdated === "string" && m.lastUpdated) this.stats.lastUpdated = m.lastUpdated;
      if (typeof m.source === "string" && m.source) this.stats.source = m.source;
    } catch {}
  }

  saveMeta() {
    try {
      fs.writeFileSync(
        this.metaFile,
        JSON.stringify({
          whitelist: [...this.whitelist],
          customRules: this.customRules,
          blockedTotal: this.stats.blockedTotal,
          bytesSavedKB: this.stats.bytesSavedKB,
          lastUpdated: this.stats.lastUpdated,
          source: this.stats.source,
          rulesCount: this.stats.rulesCount,
        }),
      );
    } catch {}
  }

  async init() {
    if (!ElectronBlocker) return;
    // Prefer user-updated cache if newer & valid, otherwise load bundled 253K-rule binary
    const candidates = [this.cacheFile, this.bundledBin];
    for (const file of candidates) {
      try {
        if (fs.existsSync(file)) {
          const buf = fs.readFileSync(file);
          if (buf.byteLength > 100000) {
            this.engine = ElectronBlocker.deserialize(buf);
            if (file === this.bundledBin) {
              try {
                const bm = JSON.parse(fs.readFileSync(this.bundledMeta, "utf8"));
                this.stats.rulesCount = bm.rulesCount || this.stats.rulesCount;
                this.stats.source = bm.source || "easylist+easyprivacy+ruadlist";
                this.stats.lastUpdated = bm.compiledAt || this.stats.lastUpdated;
              } catch {}
            }
            console.log(`AdBlock ready: ${this.stats.rulesCount} rules from ${path.basename(file)}`);
            return;
          }
        }
      } catch (e) {
        console.warn("AdBlock load failed for", file, e.message);
      }
    }
  }

  configure({ enabled, level }) {
    const previousEnabled = this.enabled, previousLevel = this.level;
    if (typeof enabled === "boolean") this.enabled = enabled;
    if (["standard", "aggressive", "maximum"].includes(level)) this.level = level;
    if (previousEnabled !== this.enabled || previousLevel !== this.level) {
      this.cosmeticCache.clear();
      this.verdictCache.clear();
    }
  }

  isWhitelisted(urlOrHost) {
    if (!urlOrHost) return false;
    const host = urlOrHost.includes("://") ? extractHost(urlOrHost) : String(urlOrHost).toLowerCase();
    if (!host) return false;
    for (const entry of this.whitelist) {
      if (host === entry || host.endsWith("." + entry)) return true;
    }
    return false;
  }

  toggleSite(urlOrHost) {
    const host = urlOrHost.includes("://") ? extractHost(urlOrHost) : String(urlOrHost).toLowerCase();
    if (!host) return false;
    this.whitelist.has(host) ? this.whitelist.delete(host) : this.whitelist.add(host);
    this.cosmeticCache.clear();
    this.verdictCache.clear();
    this.saveMeta();
    this.onUpdate();
    return !this.whitelist.has(host);
  }

  addCustomRule(rule) {
    const clean = String(rule || "").trim();
    if (!clean || clean.length > 240) return false;
    if (!this.customRules.includes(clean)) {
      this.customRules.push(clean);
      this.verdictCache.clear();
      this.saveMeta();
    }
    this.onUpdate();
    return true;
  }

  removeCustomRule(rule) {
    this.customRules = this.customRules.filter((r) => r !== rule);
    this.verdictCache.clear();
    this.saveMeta();
    this.onUpdate();
  }

  shouldBlock(details) {
    if (!this.enabled) return false;
    if (!details || details.resourceType === "mainFrame") return false;
    const url = details.url || "";
    if (!/^https?:/i.test(url)) return false;

    const topUrl = details.referrer || details.webContents?.getURL?.() || "";
    const topHost = extractHost(topUrl);
    if (topHost && this.isWhitelisted(topHost)) return false;

    const targetHost = extractHost(url);
    if (targetHost && this.isWhitelisted(targetHost)) return false;

    const cacheKey = `${topHost}|${details.resourceType || ""}|${url}`;
    const cached = this.verdictCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let blocked = false;
    // 1. Custom user rules
    for (const rule of this.customRules) {
      const m = rule.match(/^\|\|([a-z0-9.-]+)\^?$/i);
      if (m && (targetHost === m[1].toLowerCase() || targetHost.endsWith("." + m[1].toLowerCase()))) { blocked = true; break; }
      if (!rule.startsWith("#") && !rule.startsWith("!") && rule.length > 3 && url.includes(rule)) { blocked = true; break; }
    }

    // 2. Ghostery ElectronBlocker (253K+ rules including RUAdList for Yandex Direct / gdz.ru!)
    if (!blocked && this.engine) {
      try {
        const req = fromElectronDetails
          ? fromElectronDetails(details)
          : Request.fromRawDetails({ url, type: details.resourceType || "other", sourceUrl: topUrl || url });
        const res = this.engine.match(req);
        if (res?.match) blocked = true;
      } catch {}
    }

    // 3. Fast fallback regex for Russian + global ad networks
    if (!blocked && EXTRA_FALLBACK_RE.test(targetHost)) blocked = true;
    if (!blocked && /(\/yandex\.ru\/ads\/|\/get-direct\/|\/get-adfox\/|\/safeframe-bundles\/|\/partner-code-bundles\/|\/pagead\/|\/adserver\/|\/ads\/banner)/i.test(url)) {
      blocked = true;
    }
    if (!blocked && this.level !== "standard" && /(\/tracking\/pixel|\/beacon\.js|\/metrika\/|\/telemetry\/)/i.test(url)) {
      blocked = true;
    }
    if (!blocked && this.level === "maximum" && (details.resourceType === "ping" || details.resourceType === "cspReport")) blocked = true;
    if (this.verdictCache.size > 1500) this.verdictCache.clear();
    this.verdictCache.set(cacheKey, blocked);
    return blocked;
  }

  recordBlock(details) {
    this.stats.blockedSession++;
    this.stats.blockedTotal++;
    const topHost = extractHost(details.referrer || details.webContents?.getURL?.() || "") || "general";
    this.stats.perHost[topHost] = (this.stats.perHost[topHost] || 0) + 1;
    this._scheduleSave();
    this._scheduleUpdate();
  }

  getCosmeticCSS(url) {
    if (!this.enabled || !url || !/^https?:/i.test(url) || this.isWhitelisted(url)) return "";
    const host = extractHost(url);
    if (!host) return "";
    if (this.cosmeticCache.has(host)) return this.cosmeticCache.get(host);
    const domain = extractDomain(host);
    let css = "";
    if (this.engine) {
      try {
        const res = this.engine.getCosmeticsFilters({ url, hostname: host, domain });
        if (res?.styles) css = res.styles;
      } catch {}
    }
    // Always append core Russian & global overlay killers so Yandex RTB / AdFox fullscreen ads vanish
    const extra = `
      [id^="yandex_rtb"], [id^="adfox_"], yatag, .yap-yandex_rtb,
      .adsbygoogle, ins.adsbygoogle, div[id^="google_ads_iframe"],
      div[data-ad-slot], .taboola-widget, .outbrain-widget,
      div[class*="DirectBanner"], div[class*="yandex-adaptive"] {
        display: none !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
    `;
    const combined = (css ? css + "\n" : "") + extra;
    if (this.cosmeticCache.size > 120) this.cosmeticCache.delete(this.cosmeticCache.keys().next().value);
    this.cosmeticCache.set(host, combined);
    return combined;
  }

  async updateLists() {
    if (!ElectronBlocker) return { ok: false, error: "AdBlocker engine unavailable" };
    if (this._updating) return { ok: false, error: "Обновление уже выполняется" };
    this._updating = true;
    try {
      const texts = [];
      let fetched = 0;
      for (const url of FILTER_LIST_URLS) {
        try {
          const res = await net.fetch(url, { credentials: "omit", signal: AbortSignal.timeout(25000) });
          if (res.ok && Number(res.headers.get("content-length") || 0) <= 25000000) {
            const body = await res.text();
            if (body.length > 1000 && body.length <= 25000000 && !/^\s*<(!doctype|html)/i.test(body)) { texts.push(body); fetched++; }
          }
        } catch {}
      }
      if (fetched !== FILTER_LIST_URLS.length) return { ok: false, error: "Не удалось загрузить списки фильтров (проверьте интернет)" };
      const allRules = texts.join("\n");
      const nextEngine = ElectronBlocker.parse(allRules, {
        enableCompression: true,
        loadCosmeticFilters: true,
        loadNetworkFilters: true,
      });
      const serialized = nextEngine.serialize();
      const temporary = this.cacheFile + ".tmp";
      fs.writeFileSync(temporary, serialized);
      fs.renameSync(temporary, this.cacheFile);
      this.engine = nextEngine;
      this.cosmeticCache.clear();
      this.verdictCache.clear();
      this.stats.source = "easylist+easyprivacy+ruadlist";
      this.stats.lastUpdated = new Date().toISOString().slice(0, 16).replace("T", " ");
      this.stats.rulesCount = allRules.split(/\r?\n/).filter((l) => l && !l.startsWith("!") && !l.startsWith("[")).length;
      this.saveMeta();
      this.onUpdate();
      return { ok: true, rulesCount: this.stats.rulesCount, lastUpdated: this.stats.lastUpdated };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    } finally { this._updating = false; }
  }

  info(activeUrl = "") {
    const host = extractHost(activeUrl);
    return {
      enabled: this.enabled,
      level: this.level,
      siteHost: host,
      siteBlocked: host ? (this.stats.perHost[host] || 0) : 0,
      siteProtected: host ? !this.isWhitelisted(host) : this.enabled,
      blockedSession: this.stats.blockedSession,
      blockedTotal: this.stats.blockedTotal,
      bytesSavedKB: this.stats.bytesSavedKB,
      rulesCount: this.stats.rulesCount,
      lastUpdated: this.stats.lastUpdated || "Встроенная база",
      source: this.stats.source,
      whitelist: [...this.whitelist],
      customRules: [...this.customRules],
    };
  }
}

module.exports = VoidAdBlocker;
