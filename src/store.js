const { app, dialog, BrowserWindow } = require("electron"),
  fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const catalog = require("./addons.json");
const file = path.join(app.getPath("userData"), "addons.json");
let saved = {},
  loaded = new Map(),
  session;
let custom = [];
async function loadCustom(x) {
  if (!fs.existsSync(path.join(x.dir, "manifest.json"))) throw Error("Папка расширения больше недоступна");
  const ext = await session.extensions.loadExtension(x.dir, { allowFileAccess: false });
  loaded.set(x.id, ext);
}
function save() { fs.writeFileSync(file, JSON.stringify({ ...saved, custom })); }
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
    saved = JSON.parse(fs.readFileSync(file, "utf8")) || {};
    custom = Array.isArray(saved.custom) ? saved.custom.filter(x => x && typeof x.dir === "string" && typeof x.id === "string") : [];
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
exports.list = () =>
  [...catalog.map(({ hashes, ...x }) => ({
    ...x,
    installed: !!saved[x.id],
    enabled: loaded.has(x.id),
    update: !!saved[x.id] && saved[x.id].version !== x.version,
  })), ...custom.map(x => ({ id:x.id, name:x.name, desc:"Установлено из локальной папки", cat:"Установлены", version:x.version, installed:true, enabled:loaded.has(x.id), custom:true }))];
exports.manage = async (win, { id, op }) => {
  if (op === "import") {
    const result = await dialog.showOpenDialog(win, { title:"Выберите папку распакованного Chromium расширения", properties:["openDirectory"] });
    if (result.canceled || !result.filePaths[0]) return;
    const dir = result.filePaths[0];
    let manifest;
    try { manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8")); } catch { throw Error("В папке нет действительного manifest.json"); }
    if (![2,3].includes(manifest.manifest_version) || typeof manifest.name !== "string" || !manifest.name.trim()) throw Error("Некорректный манифест расширения Chromium");
    const key = "local-" + crypto.createHash("sha256").update(dir.toLowerCase()).digest("hex").slice(0,16);
    if (custom.some(x => x.id === key)) return;
    if ((await dialog.showMessageBox(win,{message:"Установить «" + manifest.name + "»?",detail:"Расширение может читать и изменять страницы в обычных вкладках. Устанавливайте только пакеты из доверенных источников.",buttons:["Отмена","Установить"],cancelId:0})).response !== 1) return;
    const x = { id:key, dir, name:manifest.name, version:manifest.version || "0", enabled:true };
    await loadCustom(x); custom.push(x); save(); return;
  }
  const user = custom.find(x => x.id === id);
  if (user) {
    if (op === "disable" || op === "remove") { const ext=loaded.get(id); if(ext) session.extensions.removeExtension(ext.id); loaded.delete(id); user.enabled=false; if(op === "remove") custom=custom.filter(x=>x.id!==id); }
    else if (op === "enable") { await loadCustom(user); user.enabled=true; }
    save(); return;
  }
  let x = catalog.find((x) => x.id === id);
  if (!x) return;
  let ext = loaded.get(id);
  if (op === "options" && ext) {
    let w = new BrowserWindow({
      parent: win,
      width: 460,
      height: 300,
      webPreferences: {
        session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    w.removeMenu();
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    await w.loadURL("chrome-extension://" + ext.id + "/options.html");
    return;
  }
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
