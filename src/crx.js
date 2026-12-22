/* Pure-Node Chrome Web Store signed CRX3 downloader & ZIP extractor.
 * Uses Google's official clients2.google.com CRX endpoint over HTTPS, parses the
 * ZIP Central Directory (handles data descriptors safely), guards against Zip Slip,
 * and resolves __MSG_* names from _locales/. */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");
const { verifyCrx } = require("./crx-verify");

const MAX_CRX_BYTES = 64 * 1024 * 1024;

function extractExtId(input) {
  const s = String(input || "").trim();
  if (/^[a-p]{32}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" && !u.username && !u.password &&
        ["chromewebstore.google.com", "chrome.google.com"].includes(u.hostname.toLowerCase())) {
      const m = u.pathname.match(/\/([a-p]{32})(?:\/|$)/);
      if (m) return m[1];
    }
  } catch {}
  return "";
}

function crxDownloadUrl(extId) {
  const prod = process.versions.chrome || "134.0.0.0";
  return `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${encodeURIComponent(prod)}&acceptformat=crx3&x=id%3D${encodeURIComponent(extId)}%26uc`;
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

const crcTable = Uint32Array.from({length:256}, (_, n) => {
  let c = n; for (let k=0;k<8;k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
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
  let extracted = 0, totalBytes = 0;
  const seen = new Set();
  if (totalEntries > 20000 || cdOffset > eocd) throw Error("Слишком большой ZIP");
  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > eocd || zipBuf.readUInt32LE(pos) !== 0x02014b50) throw Error("Повреждён каталог ZIP");
    const method = zipBuf.readUInt16LE(pos + 10);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const expandedSize = zipBuf.readUInt32LE(pos + 24);
    const crc = zipBuf.readUInt32LE(pos + 16);
    const flags = zipBuf.readUInt16LE(pos + 8);
    if (flags & 1 || expandedSize > 64*1024*1024 || (totalBytes += expandedSize) > 256*1024*1024) throw Error("Недопустимый размер или шифрование ZIP");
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
    if (/^(?:\/|[a-z]:)|(?:^|\/)\.\.(?:\/|$)|[\x00:]/i.test(entryName)) throw Error("Небезопасный путь ZIP");
    const safeRel = entryName;
    const folded = safeRel.toLowerCase();
    if (seen.has(folded)) throw Error("Повторяющийся путь ZIP");
    seen.add(folded);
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
    if (dataStart + compSize > cdOffset) throw Error("Обрезанный файл ZIP");
    const raw = zipBuf.subarray(dataStart, dataStart + compSize);

    let out;
    if (method === 0) out = raw;
    else if (method === 8) out = zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, expandedSize) });
    else throw Error("Неподдерживаемый метод сжатия ZIP");

    if (out.length !== expandedSize || crc32(out) !== crc) throw Error("Контрольная сумма ZIP не совпадает");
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

// Only adapt the optional keyboard shortcut hook in freshly unpacked uBOL.
function adaptOptionalCommands(dir, extId, manifest) {
  if (extId !== "ddkjiahejlhfcafbddmgiahcphecmpfh" ||
      manifest.background?.service_worker !== "/js/background.js") return;
  const file = path.join(dir,"js","background.js");
  const source = fs.readFileSync(file,"utf8");
  const patched = source.replace(/^browser\.commands\.onCommand\.addListener\(/m,
    "browser.commands?.onCommand?.addListener(");
  if (patched !== source) fs.writeFileSync(file,patched,"utf8");
}

async function downloadAndUnpackCrx(input, destRoot, fetchFn, { keepPrevious = false } = {}) {
  const extId = extractExtId(input);
  if (!extId) throw new Error("Укажите корректную ссылку Chrome Web Store или 32-символьный ID расширения.");
  const url = crxDownloadUrl(extId);
  const res = await fetchFn(url, {
    credentials: "omit",
    signal: AbortSignal.timeout(45000),
    headers: { "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome || "134.0.0.0"} Safari/537.36` },
  });
  if (!res.ok) throw new Error(`Сервер Chrome Web Store вернул HTTP ${res.status}`);
  if (Number(res.headers.get("content-length")) > MAX_CRX_BYTES) {
    await res.body?.cancel();
    throw Error("Файл CRX превышает 64 МБ");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body || []) {
    size += chunk.length;
    if (size > MAX_CRX_BYTES) throw Error("Файл CRX превышает 64 МБ");
    chunks.push(Buffer.from(chunk));
  }
  const arr = Buffer.concat(chunks, size);
  if (!arr.length || arr.length > MAX_CRX_BYTES) {
    throw new Error("Неверный размер файла CRX (пустой или > 64 МБ)");
  }
  const verified = verifyCrx(arr, extId);
  const dir = path.join(destRoot, extId + "-" + crypto.randomBytes(12).toString("hex"));
  const tmpDir = dir + ".tmp-" + Date.now();
  try {
    unzipBuffer(verified.zip, tmpDir);
    const mfPath = path.join(tmpDir, "manifest.json");
    if (!fs.existsSync(mfPath)) throw new Error("В архиве отсутствует manifest.json");
    const manifest = JSON.parse(fs.readFileSync(mfPath, "utf8"));
    if (![2, 3].includes(manifest.manifest_version)) {
      throw new Error("Неподдерживаемая версия manifest: " + manifest.manifest_version);
    }
    // A stable manifest key keeps the extension ID and its storage across versions.
    if (manifest.key && manifest.key !== verified.publicKey) throw Error("Ключ манифеста не совпадает с подписью");
    manifest.key = verified.publicKey;
    fs.writeFileSync(mfPath, JSON.stringify(manifest));
    adaptOptionalCommands(tmpDir,extId,manifest);
    fs.renameSync(tmpDir, dir);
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

module.exports = { extractExtId, crxDownloadUrl, downloadAndUnpackCrx, resolveLocalized };
