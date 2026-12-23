const { app, dialog, BrowserWindow, net, screen } = require("electron"),
  fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const catalog = require("./addons.json");
const crx = require("./crx");
const domains = require("./extension-domains");
const { managedDirectory, treeHash } = require("./extension-integrity");
function syncRules(key) {
  const ext = loaded.get(key);
  if(key!=="cws-"+domains.ubol || !ext)return;
  return domains.refresh(ext,session);
}
const getFile = () => path.join(app.getPath("userData"), "addons.json");
const getCrxRoot = () => path.join(app.getPath("userData"), "crx-extensions");
let saved = {},
  loaded = new Map(),
  session;
let custom = [];

function readManifestMeta(dir) {
  try {
    const mf = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
    const iconMap = mf.icons || mf.action?.default_icon || mf.browser_action?.default_icon || {};
    let iconFile = "";
    if (typeof iconMap === "string") iconFile = iconMap;
    else if (iconMap && typeof iconMap === "object") {
      const sizes = ["48", "64", "32", "128", "16"];
      for (const sz of sizes) {
        if (iconMap[sz]) { iconFile = iconMap[sz]; break; }
      }
      if (!iconFile) iconFile = Object.values(iconMap)[0] || "";
    }
    let iconData = "";
    if (iconFile) {
      const p = path.resolve(dir, String(iconFile));
      if (p.startsWith(path.resolve(dir) + path.sep) && fs.existsSync(p)) {
        const ext = path.extname(p).toLowerCase();
        const mime = ext === ".svg" ? "image/svg+xml" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png";
        const buf = fs.readFileSync(p);
        if (buf.length > 0 && buf.length <= 131072) {
          iconData = `data:${mime};base64,${buf.toString("base64")}`;
        }
      }
    }
    const popup = String(mf.action?.default_popup || mf.browser_action?.default_popup || "");
    const optionsPage = String(mf.options_page || mf.options_ui?.page || "");
    const permissions = [
      ...(Array.isArray(mf.permissions) ? mf.permissions : []),
      ...(Array.isArray(mf.host_permissions) ? mf.host_permissions : []),
    ].slice(0, 40).map(String);
    const rawAuthor = mf.author;
    const author = typeof rawAuthor === "string" ? rawAuthor : rawAuthor?.name || rawAuthor?.email || "";
    const homepageUrl = typeof mf.homepage_url === "string" ? mf.homepage_url : "";
    return { iconData, popup, optionsPage, permissions, author, homepageUrl, manifestVersion: mf.manifest_version || 3 };
  } catch {
    return { iconData: "", popup: "", optionsPage: "", permissions: [], author: "", homepageUrl: "", manifestVersion: 3 };
  }
}

function verifyInstalled(x) {
  if (x.source !== "cws") return;
  if (!managedDirectory(getCrxRoot(), x.dir) || !x.hash || treeHash(x.dir) !== x.hash)
    throw Error("Целостность расширения не подтверждена. Загрузите его заново из магазина.");
}
function removeManaged(dir) {
  if (managedDirectory(getCrxRoot(), dir)) fs.rmSync(dir, {recursive:true, force:true});
}
async function loadCustom(x) {
  verifyInstalled(x);
  const mfPath = path.join(x.dir, "manifest.json");
  if (!fs.existsSync(mfPath)) throw Error("Папка расширения больше недоступна");
  const ext = await session.extensions.loadExtension(x.dir, { allowFileAccess: false });
  if (x.source === "cws" && ext.id !== x.extId) { session.extensions.removeExtension(ext.id); throw Error("ID расширения не совпадает с подписью"); }
  loaded.set(x.id, ext);
  Promise.resolve(syncRules(x.id)).catch(e => console.warn("Extension rules unavailable:", e.message));
  return ext;
}
function save() {
  const tmp = getFile() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify({ ...saved, custom }));
  fs.renameSync(tmp, getFile());
}
function load(x) {
  const dir = path
    .join(__dirname, "addons", x.id)
    .replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
  for (let [f, h] of Object.entries(x.hashes))
    if (
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(dir, f)))
        .digest("hex") !== h
    )
      throw Error("Нарушена целостность расширения");
  return session.extensions
    .loadExtension(dir)
    .then((ext) => loaded.set(x.id, ext));
}

exports.init = async (s) => {
  session = s;
  try {
    saved = JSON.parse(fs.readFileSync(getFile(), "utf8")) || {};
    custom = Array.isArray(saved.custom) ? saved.custom.filter((x) => x && typeof x.dir === "string" && typeof x.id === "string") : [];
  } catch {}
  for (let x of catalog)
    if (saved[x.id]?.enabled && saved[x.id].version === x.version)
      try {
        await load(x);
      } catch (e) {
        console.error(e.message);
      }
  for (const x of custom) if (x.enabled) try { await loadCustom(x); } catch (e) { x.enabled = false; x.loadError = e.message; console.error(e.message); }
  save();
};

exports.list = () => ([
  ...catalog.map(({ hashes, ...x }) => {
    const dir = path.join(__dirname, "addons", x.id).replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
    const meta = readManifestMeta(dir);
    return {
      ...x,
      ...meta,
      installed: !!saved[x.id],
      enabled: loaded.has(x.id),
      pinned: saved[x.id]?.pinned !== false,
      runtimeId: loaded.get(x.id)?.id || "",
      update: !!saved[x.id] && saved[x.id].version !== x.version,
    };
  }),
  ...custom.map((x) => {
    const meta = readManifestMeta(x.dir);
    return {
      id: x.id,
      extId: x.extId || "",
      name: x.name,
      desc: x.desc || (x.source === "cws" ? "Установлено из Chrome Web Store" : "Установлено из локальной папки"),
      cat: "Установлены",
      version: x.version,
      installed: true,
      enabled: loaded.has(x.id),
      pinned: x.pinned !== false,
      runtimeId: loaded.get(x.id)?.id || "",
      custom: true,
      source: x.source || "local",
      update: !!x.loadError, loadError: x.loadError || "", rollback: !!x.previous,
      ...meta,
    };
  }),
 ]).sort((a,b) => {
  const order = Array.isArray(saved._order) ? saved._order : [];
  const ai = order.indexOf(a.id), bi = order.indexOf(b.id);
  return (ai < 0 ? 100000 : ai) - (bi < 0 ? 100000 : bi);
});

exports.togglePin = (id) => {
  const user = custom.find((x) => x.id === id);
  if (user) {
    user.pinned = user.pinned === false;
    save();
    return user.pinned;
  }
  if (saved[id]) {
    saved[id].pinned = saved[id].pinned === false;
    save();
    return saved[id].pinned;
  }
  return false;
};

let operations = new Set();
async function exclusive(id, fn) {
  if (operations.has(id)) return {ok:false, error:"Операция с расширением уже выполняется"};
  operations.add(id);
  try { return await fn(); } catch (e) { return {ok:false, error:e.message || "Ошибка расширения"}; }
  finally { operations.delete(id); }
}
function permissionsAt(dir) {
  const m = readManifestMeta(dir);
  return m.permissions.join(", ") || "Не указаны";
}
exports.installFromWebStore = async (win, input, { silentConfirm = false } = {}) => {
  const extId = crx.extractExtId(input);
  if (!extId) return {ok:false, error:"Введите корректную ссылку Chrome Web Store или ID."};
  const key = "cws-" + extId;
  return exclusive(key, async () => {
    const existing = custom.find(x => x.id === key);
    if (existing) {
      if (!loaded.has(key)) { await loadCustom(existing); existing.enabled = true; delete existing.loadError; save(); }
      return {ok:true, name:existing.name, version:existing.version, already:true};
    }
    const pkg = await crx.downloadAndUnpackCrx(extId, getCrxRoot(), (u,opts) => net.fetch(u,opts));
    let activated = false;
    try {
      if (!silentConfirm && (await dialog.showMessageBox(win, {
        message:"Скачать и установить расширение из Chrome Web Store?",
        detail:pkg.name + "\nID: " + extId + "\nРазрешения: " + permissionsAt(pkg.dir),
        buttons:["Отмена","Установить"], cancelId:0, defaultId:0
      })).response !== 1) return {ok:false, canceled:true};
      const entry = {...pkg, id:key, enabled:true, source:"cws", hash:treeHash(pkg.dir)};
      await loadCustom(entry); activated = true;
      custom.push(entry); save();
      return {ok:true, name:entry.name, version:entry.version, extId};
    } catch (e) {
      if (activated) { const ext = loaded.get(key); if (ext) session.extensions.removeExtension(ext.id); loaded.delete(key); }
      custom = custom.filter(x => x.id !== key);
      throw e;
    } finally { if (!activated) removeManaged(pkg.dir); }
  });
};
function snapshotVersion(x) {
  return {dir:x.dir, hash:x.hash, version:x.version, name:x.name, desc:x.desc};
}
async function activateVersion(user, next) {
  verifyInstalled({...user, ...next});
  const old = {...user}, previousExt = loaded.get(user.id), wasEnabled = !!previousExt;
  if (previousExt) { session.extensions.removeExtension(previousExt.id); loaded.delete(user.id); }
  try {
    const candidate = {...user, ...next, enabled:wasEnabled};
    // Load even when disabled to validate the candidate, then restore disabled state.
    const ext = await loadCustom(candidate);
    if (!wasEnabled) { session.extensions.removeExtension(ext.id); loaded.delete(user.id); }
    Object.assign(user, candidate);
    delete user.loadError;
    user.previous = old.hash ? snapshotVersion(old) : undefined;
    save();
  } catch (error) {
    const failed = loaded.get(user.id);
    if (failed) session.extensions.removeExtension(failed.id);
    loaded.delete(user.id);
    for (const key of Object.keys(user)) delete user[key];
    Object.assign(user, old);
    if (wasEnabled) {
      try { await loadCustom(user); }
      catch (restoreError) { user.enabled = false; user.loadError = restoreError.message; save(); }
    }
    throw error;
  }
}
exports.updateCws = async (win, id) => exclusive(id, async () => {
  const user = custom.find(x => x.id === id && x.source === "cws" && x.extId);
  if (!user) throw Error("Обновление доступно только для расширений Chrome Web Store.");
  const obsolete = user.previous?.dir;
  const pkg = await crx.downloadAndUnpackCrx(user.extId, getCrxRoot(), (u,opts) => net.fetch(u,opts));
  try {
    const oldPermissions = new Set(readManifestMeta(user.dir).permissions);
    const added = readManifestMeta(pkg.dir).permissions.filter(p => !oldPermissions.has(p));
    if (added.length && (await dialog.showMessageBox(win, {
      message:"Обновление запрашивает новые разрешения", detail:added.join("\n"),
      buttons:["Отмена","Разрешить"], defaultId:0, cancelId:0
    })).response !== 1) { removeManaged(pkg.dir); return {ok:false, canceled:true}; }
    await activateVersion(user, {...pkg, hash:treeHash(pkg.dir)});
    if (obsolete && obsolete !== user.dir && obsolete !== user.previous?.dir) removeManaged(obsolete);
    return {ok:true, name:user.name, version:user.version};
  } catch (error) { removeManaged(pkg.dir); throw error; }
});
exports.rollbackCws = async (win, id) => exclusive(id, async () => {
  const user = custom.find(x => x.id === id && x.source === "cws");
  if (!user?.previous?.hash) throw Error("Предыдущая проверенная версия отсутствует");
  await activateVersion(user, user.previous);
  return {ok:true, name:user.name, version:user.version};
});

let activeExtPopup = null;
let activeExtPopupId = "";
let lastExtPopupClosedAt = 0;

exports.closeExtensionPopup = () => {
  if (activeExtPopup && !activeExtPopup.isDestroyed()) {
    lastExtPopupClosedAt = Date.now();
    activeExtPopup.destroy();
  }
  activeExtPopup = null;
  activeExtPopupId = "";
};

function computePopupBounds(win, anchor, w, h) {
  const cb = win.getContentBounds();
  const display = screen.getDisplayMatching(cb);
  const wa = display.workArea;
  const maxW = Math.max(240, Math.min(780, wa.width - 16));
  const maxH = Math.max(160, Math.min(680, wa.height - 16));
  const pw = Math.max(120, Math.min(maxW, Math.round(w || 320)));
  const ph = Math.max(120, Math.min(maxH, Math.round(h || 260)));

  const hasAnchor = anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y);
  let x, y;
  if (hasAnchor) {
    const ax = cb.x + Math.round(anchor.x);
    const ay = cb.y + Math.round(anchor.y);
    const aw = Math.round(anchor.width || 28);
    const ah = Math.round(anchor.height || 28);
    // Side-rail icon near left edge: open to the right or upward above icon
    const sideBottom = anchor.x < 260 && anchor.y > cb.height * 0.45;
    if (sideBottom) {
      x = ax;
      y = ay - ph - 8;
      if (y < wa.y + 8) {
        x = ax + aw + 8;
        y = Math.max(wa.y + 8, Math.min(ay, wa.y + wa.height - ph - 8));
      }
    } else {
      // Align popup right edge with icon right edge (Chrome behavior!), flip left if needed
      x = ax + aw - pw;
      if (x < wa.x + 8) x = ax;
      const spaceBelow = (wa.y + wa.height) - (ay + ah + 6);
      const spaceAbove = ay - wa.y - 6;
      if (spaceBelow >= ph || spaceBelow >= spaceAbove) {
        y = ay + ah + 6;
      } else {
        y = ay - ph - 6;
      }
    }
  } else {
    // Fallback: top-right of main window content (never blind center!)
    x = cb.x + cb.width - pw - 12;
    y = cb.y + 82;
  }
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - pw - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - ph - 8));
  return { x: Math.round(x), y: Math.round(y), width: pw, height: ph };
}

exports.openExtensionWindow = async (win, id, kind = "popup", anchor = null) => {
  const ext = loaded.get(id);
  if (!ext) return false;
  const entry = custom.find((x) => x.id === id);
  const dir = entry
    ? entry.dir
    : path.join(__dirname, "addons", id).replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
  const meta = readManifestMeta(dir);
  if (kind === "popup" && !meta.popup && meta.optionsPage)
    return exports.openExtensionWindow(win,id,"options");
  const targetPage = kind === "options" ? meta.optionsPage : meta.popup;
  if (!targetPage) return false;
  const url = `chrome-extension://${ext.id}/${targetPage.replace(/^\/+/, "")}`;

  // Options pages remain standard resizable windows
  if (kind === "options") {
    const ow = new BrowserWindow({
      parent: win,
      width: 600,
      height: 520,
      minWidth: 420,
      minHeight: 340,
      backgroundColor: "#14161c",
      webPreferences: {
        session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    ow.removeMenu();
    ow.on("closed",()=>{if(!win.isDestroyed())syncRules(id)});
    ow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    await ow.loadURL(url).catch(() => {});
    return true;
  }

  // Toggle closed if clicking the same extension icon while open (or right after blur)
  if (activeExtPopup && !activeExtPopup.isDestroyed() && activeExtPopupId === id) {
    exports.closeExtensionPopup();
    return true;
  }
  if (!activeExtPopup && activeExtPopupId === id && Date.now() - lastExtPopupClosedAt < 380) {
    activeExtPopupId = "";
    return true;
  }
  exports.closeExtensionPopup();

  const initBounds = computePopupBounds(win, anchor, 320, 260);
  const w = new BrowserWindow({
    parent: win,
    show: false,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    roundedCorners: true,
    hasShadow: true,
    backgroundColor: "#14161c",
    ...initBounds,
    webPreferences: {
      session,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  activeExtPopup = w;
  activeExtPopupId = id;
  w.removeMenu();
  w.webContents.on("did-finish-load", () => {
    w.webContents.executeJavaScriptInIsolatedWorld(1002, [{code:`
      window.addEventListener("keydown", event => {
        if (event.key === "Escape") window.close();
      }, true)
    `}]).catch(()=>{});
  });
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("before-input-event", (_e, input) => {
    if (input.type === "keyDown" && input.key === "Escape") {
      exports.closeExtensionPopup();
    }
  });
  w.on("blur", () => {
    if (activeExtPopup === w) {
      lastExtPopupClosedAt = Date.now();
      activeExtPopup = null;
      if (!w.isDestroyed()) w.destroy();
    }
  });
  w.on("closed", () => {
    if (activeExtPopup === w) activeExtPopup = null;
    if(!win.isDestroyed())setTimeout(()=>{if(!win.isDestroyed())syncRules(id)},250);
  });

  const autoSize = async () => {
    if (w.isDestroyed()) return;
    try {
      const m = await w.webContents.executeJavaScript(`(() => {
        const de = document.documentElement;
        const bd = document.body;
        if (!bd) return null;
        const bs = getComputedStyle(bd);
        const ds = getComputedStyle(de);
        const cssW = parseFloat(bs.width) || parseFloat(ds.width) || 0;
        const cssH = parseFloat(bs.height) || parseFloat(ds.height) || 0;
        const rect = bd.getBoundingClientRect();
        const w = Math.ceil(rect.left + Math.max(bd.scrollWidth,rect.width,cssW) + (parseFloat(bs.marginRight)||0));
        const h = Math.ceil(rect.top + Math.max(bd.scrollHeight,rect.height,cssH) + (parseFloat(bs.marginBottom)||0));
        return { w, h, textLen: (bd.innerText || "").trim().length, inputs: bd.querySelectorAll("input,button,a,select").length };
      })()`);
      if (!m || w.isDestroyed()) return;
      const next = computePopupBounds(win, anchor, m.w, m.h);
      w.setBounds(next);
      if (!w.isVisible()) {
        w.show();
        w.focus();
      }
      return m;
    } catch {
      if (!w.isDestroyed() && !w.isVisible()) { w.show(); w.focus(); }
      return null;
    }
  };

  w.webContents.on("dom-ready", () => {
    setTimeout(autoSize, 90);
  });

  const extName = entry?.name || catalog.find((x) => x.id === id)?.name || id;
  await w.loadURL(url).catch(() => {});
  if (!w.isDestroyed()) {
    await autoSize();
    if (!w.isVisible()) { w.show(); w.focus(); }
  }
  for (const delay of [200, 500, 1000, 1800]) {
    setTimeout(autoSize, delay);
  }
  setTimeout(async () => {
    if (w.isDestroyed()) return;
    try {
      const state = await w.webContents.executeJavaScript(`(() => ({
        len: (document.body?.innerText || "").trim().length,
        inputs: document.querySelectorAll("input, button, a, select").length,
      }))()`);
      if (state.len < 4 && state.inputs === 0) {
        const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;padding:18px;width:320px;box-sizing:border-box;background:#14161c;color:#e8eaef;font:13px/1.5 Segoe UI,sans-serif">` +
          `<h3 style="margin:0 0 6px;font-size:14px">${String(extName).replace(/[<>&]/g, "")}</h3>` +
          `<p style="color:#a6abb8;margin:0 0 8px;font-size:12px">Окно этого расширения не смогло инициализироваться в Electron. Некоторые расширения (например, менеджеры паролей с chrome.identity / nativeMessaging) требуют Google Chrome или Firefox.</p>` +
          `<p style="color:#7c8290;font-size:11px;margin:0">Страница: <code>${targetPage.replace(/[<>&]/g, "")}</code></p></body>`;
        await w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html)).catch(() => {});
        setTimeout(autoSize, 80);
      }
    } catch {}
  }, 4500);
  return true;
};

exports.manage = async (win, { id, op, input, anchor }) => {
  if (op === "cws") return exports.installFromWebStore(win, input || id);
  if (op === "updateCws") return exports.updateCws(win, id);
  if (op === "rollbackCws") return exports.rollbackCws(win, id);
  if (op === "move") {
    const ids = exports.list().filter(x => x.installed).map(x => x.id);
    const index = ids.indexOf(id), next = index + (input === "up" ? -1 : 1);
    if (index >= 0 && next >= 0 && next < ids.length) {
      [ids[index], ids[next]] = [ids[next], ids[index]]; saved._order = ids; save();
    }
    return true;
  }
  if (op === "popup") return exports.openExtensionWindow(win, id, "popup", anchor);
  if (op === "options") return exports.openExtensionWindow(win, id, "options", anchor);
  if (op === "pin") return exports.togglePin(id);
  if (op === "import") {
    const result = await dialog.showOpenDialog(win, { title: "Выберите папку распакованного Chromium расширения", properties: ["openDirectory"] });
    if (result.canceled || !result.filePaths[0]) return;
    const dir = result.filePaths[0];
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")); } catch { throw Error("В папке нет действительного manifest.json"); }
    if (![2, 3].includes(manifest.manifest_version) || typeof manifest.name !== "string" || !manifest.name.trim()) throw Error("Некорректный манифест расширения Chromium");
    const key = "local-" + crypto.createHash("sha256").update(dir.toLowerCase()).digest("hex").slice(0, 16);
    if (custom.some((x) => x.id === key)) return;
    if ((await dialog.showMessageBox(win, { message: "Установить «" + manifest.name + "»?", detail: "Расширение может читать и изменять страницы в обычных вкладках. Устанавливайте только пакеты из доверенных источников.", buttons: ["Отмена", "Установить"], cancelId: 0 })).response !== 1) return;
    const x = { id: key, dir, name: manifest.name, version: manifest.version || "0", enabled: true, source: "local" };
    await loadCustom(x); custom.push(x); save(); return;
  }
  const user = custom.find((x) => x.id === id);
  if (user) {
    if (op === "disable" || op === "remove") {
      const ext = loaded.get(id);
      if (user.extId===domains.ubol)domains.clear();
      if (ext) session.extensions.removeExtension(ext.id);
      loaded.delete(id);
      user.enabled = false;
      if (op === "remove") {
        custom = custom.filter((x) => x.id !== id);
        if (user.source === "cws") {
          removeManaged(user.dir);
          if (user.previous) removeManaged(user.previous.dir);
        }
      }
    } else if (op === "enable") {
      await loadCustom(user);
      user.enabled = true;
    }
    save(); return;
  }
  let x = catalog.find((x) => x.id === id);
  if (!x) return;
  let ext = loaded.get(id);
  if (["install", "enable", "update"].includes(op)) {
    if (ext) return;
    if (
      (
        await dialog.showMessageBox(win, {
          message: x.name,
          detail:
            "Расширение может читать и изменять содержимое всех страниц HTTP и HTTPS в обычных вкладках и хранить настройки локально. Применяется при загрузке страницы.",
          buttons: ["Отмена", "Разрешить"],
          cancelId: 0,
        })
      ).response !== 1
    )
      return;
    await load(x);
    saved[id] = { enabled: true, version: x.version };
  } else if (["disable", "remove"].includes(op)) {
    if (ext) {
      session.extensions.removeExtension(ext.id);
      loaded.delete(id);
    }
    if (op === "remove") delete saved[id];
    else saved[id] = { enabled: false, version: x.version };
  }
  save();
};

exports.blockByExtension = details => {
  if(!details.webContents && !details.webContentsId)return false;
  const page=details.webContents || require("electron").webContents.fromId(details.webContentsId);
  if(!page || page.isDestroyed())return false;
  return domains.shouldBlock(details,page.getURL());
};
