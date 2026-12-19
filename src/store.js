const { app, dialog, BrowserWindow, net } = require("electron"),
  fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const catalog = require("./addons.json");
const crx = require("./crx");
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

async function loadCustom(x) {
  const mfPath = path.join(x.dir, "manifest.json");
  if (!fs.existsSync(mfPath)) throw Error("Папка расширения больше недоступна");
  if (x.source === "cws") {
    try {
      const mf = JSON.parse(fs.readFileSync(mfPath, "utf8"));
      crx.patchServiceWorkerCompat(x.dir, mf);
    } catch {}
  }
  const ext = await session.extensions.loadExtension(x.dir, { allowFileAccess: false });
  loaded.set(x.id, ext);
  return ext;
}
function save() { fs.writeFileSync(getFile(), JSON.stringify({ ...saved, custom })); }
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
  for (const x of custom) if (x.enabled) try { await loadCustom(x); } catch (e) { console.error(e.message); }
};

exports.list = () => [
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
      ...meta,
    };
  }),
];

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

exports.installFromWebStore = async (win, input, { silentConfirm = false } = {}) => {
  const extId = crx.extractExtId(input);
  if (!extId) return { ok: false, error: "Введите корректную ссылку Chrome Web Store или ID (32 буквы a–p)." };
  const key = "cws-" + extId;
  if (custom.some((x) => x.id === key)) {
    const existing = custom.find((x) => x.id === key);
    if (!loaded.has(key)) {
      await loadCustom(existing);
      existing.enabled = true;
      save();
    }
    return { ok: true, name: existing.name, version: existing.version, already: true };
  }
  if (!silentConfirm) {
    const choice = await dialog.showMessageBox(win, {
      message: "Скачать и установить расширение из Chrome Web Store?",
      detail: `ID: ${extId}\nИсточник: clients2.google.com (HTTPS)\n\nElectron загружает распакованную копию пакета CRX без нативной проверки подписи Chrome Web Store. Устанавливайте только проверенные расширения.`,
      buttons: ["Отмена", "Скачать и установить"],
      cancelId: 0,
    });
    if (choice.response !== 1) return { ok: false, canceled: true };
  }
  const unpacked = await crx.downloadAndUnpackCrx(extId, getCrxRoot(), (u, opts) => net.fetch(u, opts));
  const entry = {
    id: key,
    extId: unpacked.extId,
    dir: unpacked.dir,
    name: unpacked.name,
    desc: unpacked.desc,
    version: unpacked.version,
    enabled: true,
    source: "cws",
  };
  await loadCustom(entry);
  custom.push(entry);
  save();
  return { ok: true, name: entry.name, version: entry.version, extId: entry.extId };
};

exports.updateCws = async (win, id) => {
  const user = custom.find((x) => x.id === id && x.source === "cws" && x.extId);
  if (!user) return { ok: false, error: "Обновление доступно только для расширений из Chrome Web Store." };
  const prevExt = loaded.get(id);
  const unpacked = await crx.downloadAndUnpackCrx(user.extId, getCrxRoot(), (u, opts) => net.fetch(u, opts));
  if (prevExt) {
    session.extensions.removeExtension(prevExt.id);
    loaded.delete(id);
  }
  user.version = unpacked.version;
  user.name = unpacked.name;
  user.desc = unpacked.desc;
  user.dir = unpacked.dir;
  user.enabled = true;
  await loadCustom(user);
  save();
  return { ok: true, name: user.name, version: user.version };
};

let currentPopup;
exports.closePopup = () => {
  if (currentPopup && !currentPopup.isDestroyed()) currentPopup.destroy();
};
exports.openExtensionWindow = async (win, id, kind = "popup", anchor) => {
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
  const popup = kind === "popup";
  if (popup) exports.closePopup();
  const w = new BrowserWindow({
    parent: win,
    width: popup ? 320 : 560,
    height: popup ? 160 : 480,
    frame: !popup, show: !popup, skipTaskbar: popup, resizable: !popup,
    backgroundColor: "#14161c",
    webPreferences: {
      session,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  w.removeMenu();
  if (popup) {
    currentPopup = w;
    require("./extension-anchor")(win,w,id,anchor);
  }
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  w.webContents.on("dom-ready", () => {
    w.webContents.executeJavaScript(crx.VOID_SW_SHIM).catch(() => {});
  });
  const extName = entry?.name || catalog.find((x) => x.id === id)?.name || id;
  try { await w.loadURL(url); } catch {
    if (!w.isDestroyed()) w.destroy();
    return false;
  }
  setTimeout(async () => {
    if (w.isDestroyed()) return;
    try {
      const state = await w.webContents.executeJavaScript(`(() => {
        const txt = (document.body?.innerText || "").trim();
        const inputs = document.querySelectorAll("input, button, a, select").length;
        return { len: txt.length, inputs };
      })()`);
      if (state.len < 4 && state.inputs === 0) {
        const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;padding:24px;background:#14161c;color:#e8eaef;font:13px/1.5 Segoe UI,sans-serif">` +
          `<h3 style="margin:0 0 8px">${String(extName).replace(/[<>&]/g, "")}</h3>` +
          `<p style="color:#a6abb8;margin:0 0 12px">Окно этого расширения не смогло инициализироваться в Electron. Некоторые расширения (например, менеджеры паролей с chrome.identity / nativeMessaging) требуют полноценный Google Chrome или Firefox.</p>` +
          `<p style="color:#7c8290;font-size:12px;margin:0">Страница расширения: <code>${targetPage.replace(/[<>&]/g, "")}</code></p></body>`;
        w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html)).catch(() => {});
      }
    } catch {}
  }, 4500);
  return true;
};

exports.manage = async (win, { id, op, input, anchor }) => {
  if (op === "cws") return exports.installFromWebStore(win, input || id);
  if (op === "updateCws") return exports.updateCws(win, id);
  if (op === "popup") return exports.openExtensionWindow(win, id, "popup", anchor);
  if (op === "options") return exports.openExtensionWindow(win, id, "options");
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
      if (ext) session.extensions.removeExtension(ext.id);
      loaded.delete(id);
      user.enabled = false;
      if (op === "remove") {
        custom = custom.filter((x) => x.id !== id);
        if (user.source === "cws" && user.dir && fs.existsSync(user.dir)) {
          fs.rmSync(user.dir, { recursive: true, force: true });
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
