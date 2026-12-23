// Parse browser exports in the renderer. DOMParser keeps imported HTML inert.
function parseBookmarkExport(raw) {
  const entries = [];
  let invalid = 0;
  const add = (url, title, folder = "") => {
    try {
      const u = new URL(String(url || ""));
      if (!["http:", "https:"].includes(u.protocol) || u.username || u.password || u.href.length >= 32768) throw Error();
      entries.push({url:u.href, title:String(title || u.href).trim().slice(0,300), folder:folder.slice(0,300)});
    } catch { invalid++; }
  };
  const join = (a,b) => [a,b].filter(Boolean).join(" / ");
  if (raw.trimStart().startsWith("{") || raw.trimStart().startsWith("[")) {
    const data = JSON.parse(raw);
    const walk = (n, folder = "") => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) { n.forEach(x => walk(x,folder)); return; }
      if (n.url || n.href) { add(n.url || n.href,n.title || n.name,folder || n.folder || ""); return; }
      if (n.children) walk(n.children,join(folder,n.name || n.title || ""));
      else if (n.bookmarks) walk(n.bookmarks,folder);
      else if (n.roots) Object.values(n.roots).forEach(x=>walk(x,folder));
    };
    walk(data);
  } else {
    const doc = new DOMParser().parseFromString(raw,"text/html");
    const folderOf = dl => {
      const direct = el => [...(el?.children || [])].find(x => x.tagName === "H3");
      const prev = dl.previousElementSibling;
      return direct(dl.parentElement)?.textContent ||
        (prev?.tagName === "H3" ? prev.textContent : direct(prev)?.textContent) || "";
    };
    for (const a of doc.querySelectorAll("a[href]")) {
      const folders = [];
      for (let dl=a.closest("dl"); dl; dl=dl.parentElement?.closest("dl")) {
        const name = folderOf(dl).trim();
        if (name) folders.unshift(name);
      }
      add(a.getAttribute("href"),a.textContent,folders.join(" / "));
    }
    if (!doc.querySelector("a[href]") && !/NETSCAPE-Bookmark-file|<dl[\s>]/i.test(raw)) throw Error("Файл не похож на экспорт закладок");
  }
  return {entries,invalid};
}
if (typeof module !== "undefined") module.exports = {parseBookmarkExport};
