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
      if (source.protocol !== "https:" && source.origin !== page.origin) return;
      let data = this.artworks.get(url);
      if (!data) {
        const response = await t.view.webContents.session.fetch(url, {credentials:"omit", redirect:"error", referrerPolicy:"no-referrer", signal:AbortSignal.timeout(4500)});
        if (!response.ok || Number(response.headers.get("content-length")) > 524288) return;
        const chunks = []; let size = 0;
        for await (const chunk of response.body) { size += chunk.length; if (size > 524288) return; chunks.push(chunk); }
        const image = nativeImage.createFromBuffer(Buffer.concat(chunks));
        if (image.isEmpty()) return;
        data = image.resize({width:64,height:64}).toDataURL();
        this.artworks.set(url, data);
        if (this.artworks.size > 60) this.artworks.delete(this.artworks.keys().next().value);
      }
      const current = this.sessions.get(t.id);
      if (current?.artworkUrl === url && this.tabs().includes(t)) { current.artwork = data; this.changed(); }
    } catch {}
  }
  remove(t) {
    if (this.sessions.delete(t.id)) this.changed();
  }
  list(priv) {
    return this.tabs()
      .filter((x) => x.private === priv && this.sessions.has(x.id) && x.view)
      .map((t) => ({
        ...this.sessions.get(t.id),
        tabId: t.id,
        source: new URL(t.url).hostname,
        site: t.title,
        icon: t.favicon,
        muted: t.view.webContents.isAudioMuted(),
      }));
  }
  act({ id, op, value }, priv) {
    const t = this.tabs().find((x) => x.id === id && x.private === priv);
    if (!t?.view || !this.sessions.has(id)) return;
    const wc = t.view.webContents;
    if (op === "mute") wc.setAudioMuted(!wc.isAudioMuted());
    else if (op === "solo") {
      for (const x of this.tabs())
        if (x.private === priv && x.view)
          x.view.webContents.setAudioMuted(x.id !== id);
    } else if (["toggle", "prev", "next", "seek", "volume", "pip"].includes(op))
      wc.send("media-command", op, value);
    this.changed();
  }
}
module.exports = MediaSessionRegistry;
