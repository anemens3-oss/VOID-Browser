/* Browser chrome profiles change layout and controls; browsing state remains in the core. */
const designProfiles = Object.freeze({
  void: { name: "VOID Original", layout: "adaptive", tabShape: "quiet", home: "void", address: "center", menu: "compact", homeOrder: ["brand", "widgets", "search", "notice", "shortcuts", "recent", "download"] },
  zen: { name: "Zen", layout: "side", tabShape: "sidebar", home: "zen", address: "top", menu: "minimal", rail: "spaces", homeOrder: ["widgets", "brand", "search", "notice", "shortcuts", "recent", "download"] },
  chrome: { name: "Chrome", layout: "top", tabShape: "rounded", home: "chrome", address: "wide", menu: "full", homeOrder: ["brand", "search", "notice", "shortcuts", "widgets", "recent", "download"] },
  firefox: { name: "Firefox", layout: "top", tabShape: "raised", home: "firefox", address: "wide", menu: "panel", homeOrder: ["brand", "search", "notice", "widgets", "shortcuts", "recent", "download"] },
  opera: { name: "Opera", layout: "top", tabShape: "islands", home: "opera", address: "wide", menu: "easy", rail: "tools", homeOrder: ["search", "notice", "shortcuts", "brand", "widgets", "recent", "download"] },
  "opera-gx": { name: "Opera GX", layout: "top", tabShape: "angular", home: "gx", address: "wide", menu: "gx", rail: "tools", homeOrder: ["brand", "search", "notice", "shortcuts", "widgets", "recent", "download"] },
  vivaldi: { name: "Vivaldi", layout: "top", tabShape: "stacks", home: "vivaldi", address: "wide", menu: "commands", rail: "panels", homeOrder: ["shortcuts", "search", "notice", "widgets", "brand", "recent", "download"] },
  arc: { name: "Arc", layout: "side", tabShape: "sidebar", home: "arc", address: "rail", menu: "minimal", rail: "spaces", homeOrder: ["brand", "search", "notice", "shortcuts", "widgets", "recent", "download"] },
  brave: { name: "Brave", layout: "top", tabShape: "rounded", home: "brave", address: "wide", menu: "privacy", homeOrder: ["widgets", "brand", "search", "notice", "shortcuts", "recent", "download"] },
  edge: { name: "Edge", layout: "side", tabShape: "sidebar", home: "edge", address: "top", menu: "full", rail: "spaces", homeOrder: ["search", "notice", "brand", "shortcuts", "widgets", "recent", "download"] },
});
function currentDesignProfile(prefs) {
  return designProfiles[prefs?.designProfile] || designProfiles.void;
}
function sideDesignProfile(prefs) {
  const layout = currentDesignProfile(prefs).layout;
  return layout === "side" || (layout === "adaptive" && prefs.zen);
}
function dockDesignProfile(prefs) {
  return !sideDesignProfile(prefs) && ["tools", "panels"].includes(currentDesignProfile(prefs).rail);
}
const profileToolbar = Object.freeze({
  void: ["bookmark", "media", "private", "downloads", "store", "profile", "menu"],
  zen: ["bookmark", "media", "downloads", "menu"],
  chrome: ["bookmark", "downloads", "store", "profile", "menu"],
  firefox: ["bookmark", "downloads", "store", "menu"],
  opera: ["bookmark", "downloads", "profile", "menu"],
  "opera-gx": ["bookmark", "media", "downloads", "profile", "menu"],
  vivaldi: ["bookmark", "downloads", "menu"],
  arc: ["bookmark", "media", "menu"],
  brave: ["bookmark", "downloads", "store", "menu"],
  edge: ["bookmark", "downloads", "profile", "menu"],
});
if (typeof module !== "undefined") module.exports = { designProfiles, profileToolbar, currentDesignProfile, sideDesignProfile, dockDesignProfile };
