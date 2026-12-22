import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const root=path.resolve(".tools/stage10-features-"+Date.now());
await fs.mkdir(root,{recursive:true});
const fixture=path.join(root,"bookmarks.html");
await fs.writeFile(fixture,`<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1><DL><p>
<DT><H3>Work</H3><DL><p><DT><H3>Research</H3><DL><p>
<DT><A HREF="https://example.com/article">Article</A>
<DT><A HREF="https://example.com/article">Duplicate</A>
<DT><A HREF="javascript:alert(1)">Invalid</A></DL><p></DL><p></DL><p>`);
let app;
async function launch() {
  app=await _electron.launch({executablePath:path.resolve(process.env.VOID_ELECTRON || ".tools/electron/electron.exe"),
    args:[...(process.env.VOID_PACKAGED ? [] : ["."]),"--user-data-dir="+path.join(root,"profile")]});
  await app.firstWindow();
  let page;
  for(let i=0;i<100&&!page;i++){
    page=app.windows().find(w=>w.url().endsWith("/ui.html"));
    if(!page)await new Promise(r=>setTimeout(r,200));
  }
  assert(page,"UI window");
  await page.waitForFunction(()=>window.void && typeof parseBookmarkExport==="function");
  const cmd=(n,v)=>page.evaluate(([n,v])=>window.void.command(n,v),[n,v]);
  return {page,cmd};
}
try {
  let {page,cmd}=await launch();
  await cmd("welcome",{reason:"skipped"});
  const parsed=await page.evaluate(raw=>parseBookmarkExport(raw),await fs.readFile(fixture,"utf8"));
  assert.equal(parsed.entries.length,2);
  assert.equal(parsed.invalid,1);
  assert.equal(parsed.entries[0].folder,"Work / Research");
  const json=await page.evaluate(()=>parseBookmarkExport(JSON.stringify({roots:{bar:{name:"Bar",children:[{name:"Folder",children:[{name:"Link",url:"https://example.org/"}]}]}}})));
  assert.equal(json.entries[0].folder,"Bar / Folder");
  await app.evaluate(({dialog},f)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[f]});},fixture);
  await cmd("panel","import");
  await page.locator('[data-act="import"]').first().click();
  await page.waitForFunction(()=>document.querySelector(".importStatus")?.textContent.includes("Добавлено: 1"));
  await page.locator('[data-act="import"]').first().click();
  await page.waitForFunction(()=>document.querySelector(".importStatus")?.textContent.includes("Добавлено: 0"));
  await cmd("panel","");
  await cmd("widgetUpdate",{enabled:{world:true,timer:true,stopwatch:true,calendar:true,notes:true},dockNative:true});
  const ids=["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"];
  for(const size of [{width:1280,height:850},{width:800,height:640}]){
    await app.evaluate(({BrowserWindow},s)=>BrowserWindow.getAllWindows()[0].setSize(s.width,s.height),size);
    for(const id of ids){
      await cmd("prefs",{designProfile:id,clock:true,weather:true,launchSplash:false});
      await page.waitForFunction(id=>document.body.classList.contains("profile-"+id),id);
      await page.locator(".wDock").waitFor();
      const layout=await page.evaluate(()=>{
        const dock=document.querySelector(".wDock").getBoundingClientRect();
        const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
        const controls=[...document.querySelectorAll("#surface > .customize, #surface > .wSettingsButton")]
          .filter(el=>getComputedStyle(el).display!=="none" && el.getBoundingClientRect().width>0);
        return {dock:rect(document.querySelector(".wDock")),controls:controls.map(rect),
          kinds:[...document.querySelectorAll(".wDock [data-w-kind]")].map(e=>e.dataset.wKind)};
      });
      assert.equal(layout.kinds.length,7,id+" widgets");
      for(const c of layout.controls){
        const d=layout.dock;
        assert(!(c.x<d.right && c.right>d.x && c.y<d.bottom && c.bottom>d.y),id+" overlapping controls "+JSON.stringify(layout));
      }
      await page.locator(".wSettingsButton").click();
      await page.locator("#widgetSettings").waitFor();
      await page.locator('#widgetSettings [data-w-action="close"]').click();
    }
  }
  await app.close(); app=null;
  ({page,cmd}=await launch());
  const state=await cmd("state");
  assert(state.bookmarks.some(b=>b.url==="https://example.com/article" && b.folder==="Work / Research"),"persisted folder");
  console.log("Stage 10: HTML import, deduplication, persistence, JSON and 11 profiles at two window sizes passed");
} finally {
  if(app){const child=app.process();await Promise.race([app.close().catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);if(child.exitCode===null)child.kill();}
}
