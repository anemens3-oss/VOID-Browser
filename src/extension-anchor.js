const {screen} = require("electron");

module.exports = function attach(parent, popup, id, anchor) {
  const wc = popup.webContents;
  let timer, revision = 0;
  const close = () => { if (!popup.isDestroyed()) popup.destroy(); };
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  async function fit(reanchor = false) {
    const token = ++revision;
    try {
      if (reanchor || !anchor) {
        anchor = await parent.webContents.executeJavaScript(`(() => {
          const button = [...document.querySelectorAll('.extTbBtn')].find(
            b => b.dataset.val === ${JSON.stringify(id)} && b.offsetWidth
          ) || document.querySelector('[data-act="openCws"]');
          return button?.getBoundingClientRect().toJSON();
        })()`);
      }
      const size = await wc.executeJavaScriptInIsolatedWorld(1002,[{code:`(() => {
        const body = document.body;
        if (!body) return [320,160];
        const css = getComputedStyle(body);
        const rect = body.getBoundingClientRect();
        const right = Math.max(rect.right,body.scrollWidth + rect.left);
        return [Math.ceil(right + (parseFloat(css.marginRight)||0)),
          Math.ceil(rect.top + Math.max(rect.height,body.scrollHeight) + (parseFloat(css.marginBottom)||0))];
      })()`}]);
      if (popup.isDestroyed() || token !== revision) return;
      const b = parent.getContentBounds();
      const right = Math.round(b.x + (anchor?.right || b.width - 12));
      const below = Math.round(b.y + (anchor?.bottom || 44)) + 4;
      const a = screen.getDisplayNearestPoint({x:right-1,y:below}).workArea;
      const width = clamp(size[0] || 320, 32, Math.min(800,a.width));
      const height = clamp(size[1] || 160, 32, Math.min(600,a.height));
      const above = Math.round(b.y + (anchor?.top || 0)) - height - 4;
      const y = below + height > a.y + a.height && above >= a.y ? above : below;
      popup.setBounds({width,height,x:clamp(right-width,a.x,a.x+a.width-width),
        y:clamp(y,a.y,a.y+a.height-height)});
      if (!popup.isVisible()) popup.show();
    } catch { if (!popup.isDestroyed() && token === revision) close(); }
  }
  const reposition = () => fit(true);
  parent.on("move",reposition).on("resize",reposition);
  popup.on("blur",close);
  wc.on("before-input-event",(event,key)=>{
    if (key.key === "Escape") {event.preventDefault(); close();}
  });
  wc.on("did-finish-load",()=>{
    wc.executeJavaScriptInIsolatedWorld(1002,[{code:`
      window.addEventListener("keydown", event => {
        if (event.key === "Escape") window.close();
      }, true)
    `}]).catch(()=>{});
    fit();
    clearTimeout(timer);
    timer = setTimeout(()=>fit(),350);
  });
  popup.once("closed",()=>{
    clearTimeout(timer);
    parent.off("move",reposition).off("resize",reposition);
  });
};
