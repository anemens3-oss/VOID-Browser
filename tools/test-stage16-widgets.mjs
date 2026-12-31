import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
const profile=path.resolve(".tools/widgets16-"+Date.now());
const app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
  args:[...(process.env.VOID_PACKAGED?[]:["."]),"--user-data-dir="+profile]});
try {
  await app.firstWindow(); let page;
  for(let i=0;i<100&&!page;i++){page=app.windows().find(w=>w.url().endsWith("/ui.html"));if(!page)await new Promise(r=>setTimeout(r,200));}
  assert(page); await page.waitForFunction(()=>window.void);
  const cmd=(n,v)=>page.evaluate(([a,b])=>window.void.command(a,b),[n,v]);
  await cmd("welcome",{reason:"skipped"}); await cmd("prefs",{launchSplash:false});
  await page.keyboard.press("Escape"); await cmd("new");
  await cmd("widgetUpdate",{enabled:{world:true,timer:true,stopwatch:true,calendar:true,notes:true},dockNative:true,fill:true,opacity:90});
  await cmd("prefs",{weather:true});
  for(const id of ["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"]){
    await cmd("prefs",{designProfile:id}); await page.waitForFunction(x=>document.body.classList.contains("profile-"+x),id);
    await page.waitForTimeout(150);
    const r=await page.evaluate(()=>{
      const dock=document.querySelector(".wDock"); if(!dock)return null;
      const css=getComputedStyle(dock);
      const tiles=[...dock.querySelectorAll(".wItem")].map(e=>{const s=getComputedStyle(e);return {border:s.borderTopWidth,shadow:s.boxShadow,background:s.backgroundColor};});
      return {overflow:css.overflow,maxHeight:css.maxHeight,tiles};
    });
    assert(r,id+" missing dock"); assert.equal(r.overflow,"visible",id); assert.equal(r.maxHeight,"none",id);
    assert(r.tiles.length>0,id); for(const t of r.tiles){assert.equal(t.border,"0px",id);assert.equal(t.shadow,"none",id);}
    assert.equal(new Set(r.tiles.map(t=>t.background)).size,1,id+" inconsistent tile fills");
    console.log(id,"borderless, no scrolling");
  }
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("/ui.html"))?.setSize(800,600));
  await page.waitForTimeout(350);
  if(!(await page.locator('.wDock').isVisible()))await page.locator('.wDockToggle').click();
  await page.waitForFunction(()=>document.querySelector('.wDock')?.offsetHeight>0);
  const r=await page.locator(".wDock").evaluate(e=>({overflow:getComputedStyle(e).overflow,height:e.clientHeight,scroll:e.scrollHeight}));
  assert.equal(r.overflow,"visible");
  assert(r.height>0,"Widgets should remain accessible on small windows");
  await cmd("widgetUpdate",{enabled:{world:true,timer:true,stopwatch:false,calendar:false,notes:false}});
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith("/ui.html"))?.setSize(790,520));
  await page.waitForTimeout(500);
  if(!(await page.locator('.wDock').isVisible()))await page.locator('.wDockToggle').click();
  const weather=await page.locator('.wItem[data-w-kind="weather"]');
  assert.equal(await weather.count(),1,"Enabled weather must be rendered");
  assert(await weather.isVisible(),"Weather should be visible with three widgets on a narrow window");
  fs.mkdirSync(".tools/stage16-visual",{recursive:true});
  await page.screenshot({path:".tools/stage16-visual/void-small.png"});
  console.log("Stage 16 widget style and layout passed",r);
} finally { const p=app.process(); await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]); if(p.exitCode===null)p.kill(); }
