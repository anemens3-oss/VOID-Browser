/* VOID Download Helper — duplicate auto-rename, optional multi-connection range downloader,
 * and safe external download-manager handoff (execFile with zero shell interpolation). */
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

function uniqueSavePath(dir, filename) {
  const safeName = path.basename(String(filename || "download.bin")).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").slice(0, 180) || "download.bin";
  const ext = path.extname(safeName);
  const stem = safeName.slice(0, safeName.length - ext.length) || "download";
  let candidate = path.join(dir, safeName);
  let i = 1;
  while (fs.existsSync(candidate) && i < 1000) {
    candidate = path.join(dir, `${stem} (${i})${ext}`);
    i++;
  }
  return candidate;
}

async function downloadParallel(url, destPath, { fetchFn, connections = 4, signal, onProgress } = {}) {
  const count = Math.max(1, Math.min(8, Math.round(connections || 4)));
  const head = await fetchFn(url, { method: "HEAD", credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(10000)].filter(Boolean)) }).catch(() => null);
  const total = Number(head?.headers?.get("content-length") || 0);
  const acceptRanges = (head?.headers?.get("accept-ranges") || "").toLowerCase();
  if (!head?.ok || acceptRanges !== "bytes" || total < 1048576 || count <= 1) {
    // Fallback to clean single-stream download
    const res = await fetchFn(url, { credentials: "omit", signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = fs.createWriteStream(destPath);
    let received = 0;
    const contentLen = Number(res.headers.get("content-length") || total || 0);
    const t0 = Date.now();
    try {
      for await (const chunk of res.body) {
        if (signal?.aborted) throw new Error("Отменено");
        out.write(chunk);
        received += chunk.length;
        if (onProgress) onProgress({ bytes: received, total: contentLen, speed: Math.round((received * 1000) / Math.max(1, Date.now() - t0)) });
      }
      await new Promise((res2, rej2) => { out.end(() => res2()); out.on("error", rej2); });
      return { path: destPath, bytes: received, total: contentLen || received, parallel: 1 };
    } catch (e) {
      out.destroy();
      try { fs.unlinkSync(destPath); } catch {}
      throw e;
    }
  }

  const chunkSize = Math.ceil(total / count);
  const parts = Array.from({ length: count }, (_, idx) => ({
    idx,
    start: idx * chunkSize,
    end: Math.min(total - 1, (idx + 1) * chunkSize - 1),
    bytes: 0,
    tmp: `${destPath}.voidpart${idx}`,
  })).filter((p) => p.start <= p.end);

  const t0 = Date.now();
  let lastEmit = 0;
  const emit = () => {
    if (!onProgress) return;
    const now = Date.now();
    if (now - lastEmit < 180) return;
    lastEmit = now;
    const bytes = parts.reduce((n, p) => n + p.bytes, 0);
    onProgress({ bytes, total, speed: Math.round((bytes * 1000) / Math.max(1, now - t0)) });
  };

  try {
    await Promise.all(parts.map(async (part) => {
      const res = await fetchFn(url, {
        credentials: "omit",
        headers: { Range: `bytes=${part.start}-${part.end}` },
        signal,
      });
      if (res.status !== 206) throw new Error("Сервер не вернул 206 Partial Content");
      const out = fs.createWriteStream(part.tmp);
      try {
        for await (const chunk of res.body) {
          if (signal?.aborted) throw new Error("Отменено");
          out.write(chunk);
          part.bytes += chunk.length;
          emit();
        }
        await new Promise((r, j) => { out.end(() => r()); out.on("error", j); });
      } catch (e) {
        out.destroy();
        throw e;
      }
    }));

    const finalOut = fs.createWriteStream(destPath);
    for (const part of parts) {
      await new Promise((resolve, reject) => {
        const inp = fs.createReadStream(part.tmp);
        inp.on("error", reject);
        inp.on("end", resolve);
        inp.pipe(finalOut, { end: false });
      });
    }
    await new Promise((r, j) => { finalOut.end(() => r()); finalOut.on("error", j); });
    return { path: destPath, bytes: total, total, parallel: parts.length };
  } finally {
    for (const part of parts) {
      try { if (fs.existsSync(part.tmp)) fs.unlinkSync(part.tmp); } catch {}
    }
  }
}

function launchExternalDownloader(exePath, url, saveDir) {
  return new Promise((resolve) => {
    const cleanExe = String(exePath || "").trim();
    if (!cleanExe || !fs.existsSync(cleanExe)) {
      return resolve({ ok: false, error: "Исполняемый файл менеджера загрузок не найден" });
    }
    let parsed;
    try { parsed = new URL(url); } catch { return resolve({ ok: false, error: "Некорректная ссылка" }); }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return resolve({ ok: false, error: "Поддерживаются только HTTP/HTTPS ссылки" });
    }
    const base = path.basename(cleanExe).toLowerCase();
    let args = [parsed.href];
    if (base.includes("idman")) args = ["/d", parsed.href, "/p", saveDir, "/n"];
    else if (base.includes("fdm")) args = [parsed.href];
    else if (base.includes("aria2")) args = ["-d", saveDir, parsed.href];
    try {
      const child = execFile(cleanExe, args, { windowsHide: false, detached: true }, (err) => {
        if (err) resolve({ ok: false, error: err.message });
      });
      child.unref();
      resolve({ ok: true });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

module.exports = { uniqueSavePath, downloadParallel, launchExternalDownloader };
