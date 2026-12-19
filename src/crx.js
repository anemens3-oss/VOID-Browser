/* Pure-Node Chrome Web Store CRX2/CRX3 downloader & ZIP extractor (zero extra deps).
 * Uses Google's official clients2.google.com CRX endpoint over HTTPS, parses the
 * ZIP Central Directory (handles data descriptors safely), guards against Zip Slip,
 * and resolves __MSG_* names from _locales/. */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const MAX_CRX_BYTES = 64 * 1024 * 1024;

function extractExtId(input) {
  const s = String(input || "").trim();
  if (/^[a-p]{32}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (/(^|\.)(chromewebstore\.google\.com|chrome\.google\.com)$/i.test(u.hostname)) {
      const m = u.pathname.match(/\/([a-p]{32})(?:\/|$)/);
      if (m) return m[1];
    }
  } catch {}
  const fallback = s.match(/\b([a-p]{32})\b/);
  return fallback ? fallback[1] : "";
}

function crxDownloadUrl(extId) {
  const prod = process.versions.chrome || "134.0.0.0";
  return `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${encodeURIComponent(prod)}&acceptformat=crx2,crx3&x=id%3D${encodeURIComponent(extId)}%26uc`;
}

function findZipOffset(buf) {
  if (buf.length < 16) throw new Error("Файл CRX слишком мал или повреждён");
  const magic = buf.toString("ascii", 0, 4);
  if (magic === "Cr24") {
    const ver = buf.readUInt32LE(4);
    if (ver === 2) {
      const pk = buf.readUInt32LE(8);
      const sig = buf.readUInt32LE(12);
      const off = 16 + pk + sig;
      if (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) return off;
    } else if (ver === 3) {
      const headerLen = buf.readUInt32LE(8);
      const off = 12 + headerLen;
      if (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) return off;
    }
  }
  if (buf.readUInt32LE(0) === 0x04034b50) return 0;
  throw new Error("Неизвестный формат пакета CRX");
}

function unzipBuffer(zipBuf, destDir) {
  // Locate End of Central Directory (EOCD: 0x06054b50)
  const minPos = Math.max(0, zipBuf.length - 65558);
  let eocd = -1;
  for (let i = zipBuf.length - 22; i >= minPos; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Повреждённый ZIP-архив внутри CRX");
  const totalEntries = zipBuf.readUInt16LE(eocd + 10);
  const cdOffset = zipBuf.readUInt32LE(eocd + 16);
  const rootResolved = path.resolve(destDir);
  fs.mkdirSync(rootResolved, { recursive: true });

  let pos = cdOffset;
  let extracted = 0;
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > zipBuf.length || zipBuf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(pos + 10);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOff = zipBuf.readUInt32LE(pos + 42);
    const entryName = zipBuf.toString("utf8", pos + 46, pos + 46 + nameLen).replaceAll("\\", "/");
    pos += 46 + nameLen + extraLen + commentLen;

    // Skip directories, Mac metadata, and _metadata (Electron warns on verified_contents)
    if (!entryName || entryName.endsWith("/") || entryName.startsWith("_metadata/") || entryName.startsWith("__MACOSX/")) {
      continue;
    }
    const safeRel = entryName.replace(/^\/+/, "");
    const target = path.resolve(rootResolved, safeRel);
    if (!target.startsWith(rootResolved + path.sep)) {
      throw new Error("Небезопасный путь в архиве CRX: " + entryName);
    }

    if (localHeaderOff + 30 > zipBuf.length || zipBuf.readUInt32LE(localHeaderOff) !== 0x04034b50) {
      throw new Error("Повреждённый локальный заголовок ZIP: " + entryName);
    }
    const lNameLen = zipBuf.readUInt16LE(localHeaderOff + 26);
    const lExtraLen = zipBuf.readUInt16LE(localHeaderOff + 28);
    const dataStart = localHeaderOff + 30 + lNameLen + lExtraLen;
    const raw = zipBuf.subarray(dataStart, dataStart + compSize);

    let out;
    if (method === 0) out = raw;
    else if (method === 8) out = zlib.inflateRawSync(raw);
    else continue; // skip exotic legacy methods safely

    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, out);
    extracted++;
  }
  if (!extracted) throw new Error("Архив расширения пуст");
}

function resolveLocalized(dir, raw, defaultLocale = "en") {
  if (typeof raw !== "string") return "";
  const m = raw.match(/^__MSG_([^_]+)__$/i) || raw.match(/^__MSG_(.+)__$/i);
  if (!m) return raw;
  const key = m[1];
  const tries = ["ru", defaultLocale, "en", "en_US", "en_GB"].filter(Boolean);
  for (const loc of tries) {
    const f = path.join(dir, "_locales", loc, "messages.json");
    if (!fs.existsSync(f)) continue;
    try {
      const msgs = JSON.parse(fs.readFileSync(f, "utf8"));
      const hit = msgs[key] || Object.entries(msgs).find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1];
      if (hit?.message) return String(hit.message).slice(0, 120);
    } catch {}
  }
  return raw;
}

const VOID_SW_SHIM = `/* VOID Electron MV3 compatibility shim — stubs missing Chromium-only namespaces so service workers do not crash at load time. */
(()=>{try{const c=globalThis.chrome;if(!c)return;const mkEv=()=>({addListener(){},removeListener(){},hasListener:()=>false,hasListeners:()=>false,dispatch(){}});const ok=v=>Promise.resolve(v);
if(!c.commands)c.commands={onCommand:mkEv(),getAll:cb=>{const r=[];if(typeof cb==='function')cb(r);return ok(r);}};
if(!c.webNavigation)c.webNavigation={onBeforeNavigate:mkEv(),onCommitted:mkEv(),onDOMContentLoaded:mkEv(),onCompleted:mkEv(),onErrorOccurred:mkEv(),onHistoryStateUpdated:mkEv(),onReferenceFragmentUpdated:mkEv(),onCreatedNavigationTarget:mkEv(),onTabReplaced:mkEv(),getFrame:(d,cb)=>{if(typeof cb==='function')cb(null);return ok(null);},getAllFrames:(d,cb)=>{const r=[];if(typeof cb==='function')cb(r);return ok(r);}};
if(!c.contextMenus)c.contextMenus={onClicked:mkEv(),create:(o,cb)=>{if(typeof cb==='function')cb();return o&&o.id||'';},update:(i,o,cb)=>{if(typeof cb==='function')cb();return ok();},remove:(i,cb)=>{if(typeof cb==='function')cb();return ok();},removeAll:cb=>{if(typeof cb==='function')cb();return ok();}};
if(!c.notifications)c.notifications={onClicked:mkEv(),onClosed:mkEv(),onButtonClicked:mkEv(),create:(i,o,cb)=>{const id=typeof i==='string'?i:'n_'+Date.now();if(typeof cb==='function')cb(id);return ok(id);},update:(i,o,cb)=>{if(typeof cb==='function')cb(false);return ok(false);},clear:(i,cb)=>{if(typeof cb==='function')cb(true);return ok(true);},getAll:cb=>{const r={};if(typeof cb==='function')cb(r);return ok(r);}};
if(!c.windows){const mkWin=()=>({id:1,focused:true,top:0,left:0,width:1280,height:800,incognito:false,type:'normal',state:'normal',alwaysOnTop:false,tabs:[]});c.windows={WINDOW_ID_NONE:-1,WINDOW_ID_CURRENT:1,onCreated:mkEv(),onRemoved:mkEv(),onFocusChanged:mkEv(),onBoundsChanged:mkEv(),get:(i,o,cb)=>{const f=typeof o==='function'?o:cb;const w=mkWin();if(typeof f==='function')f(w);return ok(w);},getCurrent:(o,cb)=>{const f=typeof o==='function'?o:cb;const w=mkWin();if(typeof f==='function')f(w);return ok(w);},getLastFocused:(o,cb)=>{const f=typeof o==='function'?o:cb;const w=mkWin();if(typeof f==='function')f(w);return ok(w);},getAll:(o,cb)=>{const f=typeof o==='function'?o:cb;const r=[mkWin()];if(typeof f==='function')f(r);return ok(r);},create:(o,cb)=>{const w=mkWin();if(typeof cb==='function')cb(w);return ok(w);},update:(i,o,cb)=>{const w=mkWin();if(typeof cb==='function')cb(w);return ok(w);},remove:(i,cb)=>{if(typeof cb==='function')cb();return ok();}};}
if(!c.sidePanel)c.sidePanel={setOptions:()=>ok(),setPanelBehavior:()=>ok(),open:()=>ok(),getOptions:()=>ok({})};
if(!c.omnibox)c.omnibox={onInputStarted:mkEv(),onInputChanged:mkEv(),onInputEntered:mkEv(),onInputCancelled:mkEv(),setDefaultSuggestion(){}};
if(!c.privacy)c.privacy={network:{},services:{},websites:{}};
if(!c.fontSettings)c.fontSettings={onFontChanged:mkEv(),getFontList:cb=>{if(typeof cb==='function')cb([]);return ok([]);}};
if(c.tabs&&!c.tabs.getCurrent)c.tabs.getCurrent=cb=>{if(typeof cb==='function')cb(undefined);return ok(undefined);};
if(c.tabs&&!c.tabs.get)c.tabs.get=(id,cb)=>{const t={id:id||1,index:0,windowId:1,active:true,highlighted:true,pinned:false,incognito:false,url:'',title:''};if(typeof cb==='function')cb(t);return ok(t);};
}catch{}})();`;

function patchServiceWorkerCompat(dir, manifest) {
  try {
    const swRel = manifest?.background?.service_worker;
    if (!swRel) return;
    const swPath = path.resolve(dir, swRel);
    if (!swPath.startsWith(path.resolve(dir) + path.sep) || !fs.existsSync(swPath)) return;
    const shimName = "__void_sw_shim.js";
    fs.writeFileSync(path.join(path.dirname(swPath), shimName), VOID_SW_SHIM, "utf8");
    const orig = fs.readFileSync(swPath, "utf8");
    if (orig.includes(shimName)) return;
    const isModule = manifest.background?.type === "module";
    const prefix = isModule ? `import "./${shimName}";\n` : `importScripts("./${shimName}");\n`;
    fs.writeFileSync(swPath, prefix + orig, "utf8");
    // For ES module service workers, also ensure the first imported module sees the shim
    if (isModule) {
      const impRe = /import\s+(?:[^"']+\s+from\s+)?["'](\.[^"']+\.js)["']/g;
      let im;
      while ((im = impRe.exec(orig)) !== null) {
        const dep = path.resolve(path.dirname(swPath), im[1]);
        if (dep.startsWith(path.resolve(dir) + path.sep) && dep !== path.join(path.dirname(swPath), shimName) && fs.existsSync(dep)) {
          const dTxt = fs.readFileSync(dep, "utf8");
          if (!dTxt.includes("VOID Electron MV3 compatibility shim")) {
            fs.writeFileSync(dep, VOID_SW_SHIM + "\n" + dTxt, "utf8");
          }
        }
      }
    }
  } catch {}
}

async function downloadAndUnpackCrx(input, destRoot, fetchFn) {
  const extId = extractExtId(input);
  if (!extId) throw new Error("Укажите корректную ссылку Chrome Web Store или 32-символьный ID расширения.");
  const url = crxDownloadUrl(extId);
  const res = await fetchFn(url, {
    credentials: "omit",
    signal: AbortSignal.timeout(45000),
    headers: { "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome || "134.0.0.0"} Safari/537.36` },
  });
  if (!res.ok) throw new Error(`Сервер Chrome Web Store вернул HTTP ${res.status}`);
  const arr = Buffer.from(await res.arrayBuffer());
  if (!arr.length || arr.length > MAX_CRX_BYTES) {
    throw new Error("Неверный размер файла CRX (пустой или > 64 МБ)");
  }
  const zipStart = findZipOffset(arr);
  const dir = path.join(destRoot, extId);
  const tmpDir = dir + ".tmp-" + Date.now();
  try {
    unzipBuffer(arr.subarray(zipStart), tmpDir);
    const mfPath = path.join(tmpDir, "manifest.json");
    if (!fs.existsSync(mfPath)) throw new Error("В архиве отсутствует manifest.json");
    const manifest = JSON.parse(fs.readFileSync(mfPath, "utf8"));
    if (![2, 3].includes(manifest.manifest_version)) {
      throw new Error("Неподдерживаемая версия manifest: " + manifest.manifest_version);
    }
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmpDir, dir);
    patchServiceWorkerCompat(dir, manifest);
    const name = resolveLocalized(dir, manifest.name, manifest.default_locale) || extId;
    const desc = resolveLocalized(dir, manifest.description, manifest.default_locale) || "Установлено из Chrome Web Store";
    return {
      extId,
      dir,
      name,
      desc,
      version: String(manifest.version || "0"),
      manifestVersion: manifest.manifest_version,
    };
  } catch (e) {
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    throw e;
  }
}

module.exports = { extractExtId, crxDownloadUrl, downloadAndUnpackCrx, resolveLocalized, patchServiceWorkerCompat, VOID_SW_SHIM };
