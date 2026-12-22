const { ipcMain, nativeImage } = require("electron");
class MediaSessionRegistry {
  constructor(getTabs, changed) {
    this.sessions = new Map();
    this.artworks = new Map();
    this.tabs = getTabs;
    this.changed = changed;
    ipcMain.on("media-update", (e, m) => {
      const t = this.tabs().find((x) => x.view?.webContents === e.sender);
      if (!t || e.senderFrame !== e.sender.mainFrame) return;
      if (!m) return this.remove(t);
      if (typeof m !== "object" || typeof m.playing !== "boolean") return;
      m = {
        playing: m.playing,
        time: Math.max(0, Math.min(1e9, Number(m.time) || 0)),
        duration: Math.max(0, Math.min(1e9, Number(m.duration) || 0)),
        volume: Math.max(0, Math.min(1, Number(m.volume) || 0)),
        muted: !!m.muted, prev: !!m.prev, next: !!m.next,
        title: String(m.title || "").slice(0,160),
        artist: String(m.artist || "").slice(0,120),
        artwork: String(m.artwork || "").slice(0,2000),
      };
      const previous = this.sessions.get(t.id);
      this.sessions.set(t.id, {...m, artworkUrl:m.artwork, artwork:previous?.artworkUrl === m.artwork ? previous.artwork : ""});
      if (m.artwork && m.artwork !== previous?.artworkUrl) this.loadArtwork(t, m.artwork);
      this.changed();
    });
  }
  async loadArtwork(t, url) {
    try {
      if (url.length > 2000) return;
      const source = new URL(url), page = new URL(t.url);
      if (!["http:","https:"].includes(source.protocol) || source.origin !== page.origin) return;
      let data = t.private ? undefined : this.artworks.get(url);
      if (!data) {
        const response = await t.view.webContents.session.fetch(url, {credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(4500)});
        if (!response.ok || Number(response.headers.get("content-length")) > 524288) return;
        const chunks = []; let size = 0;
        for await (const chunk of response.body) { size += chunk.length; if (size > 524288) return; chunks.push(chunk); }
        const image = nativeImage.createFromBuffer(Buffer.concat(chunks));
        if (image.isEmpty()) return;
        data = image.resize({width:64,height:64}).toDataURL();
        if (!t.private) {
          this.artworks.set(url, data);
          if (this.artworks.size > 60) this.artworks.delete(this.artworks.keys().next().value);
        }
      }
      const current = this.sessions.get(t.id);
      if (current?.artworkUrl === url && this.tabs().includes(t)) { current.artwork = data; this.changed(); }
    } catch {}
  }
  remove(t) {
    if (this.sessions.delete(t.id)) this.changed();
  }
  list(priv, activeId) {
    return this.tabs()
      .filter((x) => x.private === priv && this.sessions.has(x.id) && x.view)
      .map((t) => ({
        ...this.sessions.get(t.id),
        tabId: t.id,
        source: (() => { try { return new URL(t.url).hostname; } catch { return ""; } })(),
        site: t.title,
        icon: t.favicon,
        active: t.id === activeId,
        muted: this.sessions.get(t.id).muted || t.view.webContents.isAudioMuted(),
      }));
  }
  act({ id, op, value }, priv) {
    const t = this.tabs().find((x) => x.id === id && x.private === priv);
    if (!t?.view || !this.sessions.has(id)) return;
    const wc = t.view.webContents;
    if (op === "pip") {
      return wc.executeJavaScript(`(async () => {
        const videos = [...document.querySelectorAll("video")];
        const video = document.pictureInPictureElement || videos.find(v => !v.paused && !v.ended) || videos.find(v => v.readyState >= 1);
        if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return true; }
        if (!video?.requestPictureInPicture) return false;
        await video.requestPictureInPicture(); return true;
      })()`, true).catch(() => false);
    }
    if (op === "mute") {
      if (wc.isAudioMuted()) wc.setAudioMuted(false);
      else if (this.sessions.get(id).muted) wc.send("media-command", "unmute");
      else wc.setAudioMuted(true);
    } else if (op === "pauseOthers") {
      for (const x of this.tabs()) {
        if (x.private === priv && x.id !== id && this.sessions.get(x.id)?.playing && x.view && !x.view.webContents.isDestroyed())
          x.view.webContents.send("media-command", "pause");
      }
    } else if (["toggle", "pause", "prev", "next", "seek", "volume"].includes(op))
      wc.send("media-command", op, value);
    this.changed();
  }
}
module.exports = MediaSessionRegistry;
