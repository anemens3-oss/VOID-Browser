(() => {
  if (document.getElementById("void-darkmode-style")) return;
  const s = document.createElement("style");
  s.id = "void-darkmode-style";
  s.textContent = `
    html { filter: invert(0.92) hue-rotate(180deg) !important; background: #111 !important; }
    img, video, picture, canvas, iframe, svg image { filter: invert(1) hue-rotate(180deg) !important; }
  `;
  (document.head || document.documentElement).appendChild(s);
})();
