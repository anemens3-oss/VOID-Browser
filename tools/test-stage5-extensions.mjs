import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs/promises";

const profile = path.resolve(".tools/stage5-profile-" + Date.now());
const allIds = [
  ["uBlock Origin Lite","ddkjiahejlhfcafbddmgiahcphecmpfh"],
  ["Bitwarden","nngceckbapebfimnlniiiahkandclblb"],
  ["Google Translate","aapbdbdomjkkjkaonfhkkikfgjllcleb"],
  ["OneTab","chphlpgkkbolifaimnlloiipkdnihall"],
  ["Dark Reader","eimadpbcbfnmbkopoojfekhnkhdbieeh"],
];
const ids = process.env.STAGE5_UBOL_ONLY ? allIds.slice(0,1) : allIds;
let app, page, cmd;
async function launch(restart=false) {
  console.log("Launching isolated Electron");
  app = await _electron.launch({executablePath:path.resolve(".tools/electron/electron.exe"),
    args:[".","--user-data-dir="+profile,...(restart ? ["--void-detached"] : [])]});
  app.process().stderr?.on("data", b=>process.stderr.write(b));
  app.process().stdout?.on("data", b=>process.stdout.write(b));
  await app.firstWindow();
  for (let i=0;i<150;i++) {
    page=app.windows().find(w=>w.url().endsWith("/ui.html"));
    if (page) break;
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  assert.ok(page,"Main browser window did not open");
  console.log("Main window found");
  page.setDefaultTimeout(20000);
  await page.waitForFunction(()=>window.void);
  console.log("Renderer ready");
  cmd = (name,value)=>page.evaluate(([n,v])=>window.void.command(n,v),[name,value]);
  await cmd("welcome",{reason:"skipped"});
  await app.evaluate(({dialog})=>{
    const original=dialog.showMessageBox;
    dialog.showMessageBox=(win,opts)=> {
      if (opts?.message==="Скачать и установить расширение из Chrome Web Store?" ||
          opts?.message==="Обновление запрашивает новые разрешения") return Promise.resolve({response:1});
      console.warn("Stage 5 test dialog:",opts?.message);
      return Promise.resolve({response:0});
    };
  });
}
const manage = (id,op,anchor) => cmd("addon",{id:"cws-"+id,op,anchor});
const results = [];
try {
  await launch();
  for (const [name,id] of ids) {
    try {
      const install = await cmd("installCws",id);
      assert.equal(install?.ok,true,install?.error || "Install failed");
      const entry = (await cmd("state")).extensions.find(x=>x.id==="cws-"+id);
      assert.ok(entry?.enabled);
      const outcome = await manage(id,"disable");
      assert.equal((await cmd("state")).extensions.find(x=>x.id==="cws-"+id)?.enabled,false);
      await manage(id,"enable");
      assert.equal((await cmd("state")).extensions.find(x=>x.id==="cws-"+id)?.enabled,true);
      results.push({name,id,version:entry.version,permissions:entry.permissions.length,install:true,enableDisable:true});
    } catch (e) { results.push({name,id,error:e.stack || e.message}); }
  }
  const ubol = ids[0][1];
  if (results[0].install) {
    const update = await manage(ubol,"updateCws");
    assert.equal(update?.ok,true,update?.error);
    const rollback = await manage(ubol,"rollbackCws");
    assert.equal(rollback?.ok,true,rollback?.error);
    results[0].updateRollback=true;
    for (const designProfile of ["chrome","firefox","edge","safari","opera","brave","vivaldi","opera-gx","arc","zen","void"]) {
      await cmd("prefs",{designProfile,launchSplash:false});
      await page.waitForFunction(id=>document.body.classList.contains("profile-"+id),designProfile);
      const button=page.locator('button[data-act="extToolbarOpen"][data-val="cws-'+ubol+'"]:visible').first();
      if (!await button.count()) { results[0].popupMissing = [...(results[0].popupMissing||[]),designProfile]; continue; }
      const box=await button.boundingBox();
      const anchor={x:box.x,y:box.y,width:box.width,height:box.height};
      const [popup, opened] = await Promise.all([app.waitForEvent("window",{timeout:12000}),manage(ubol,"popup",anchor)]);
      assert.ok(opened);
      const bounds=await app.evaluate(({BrowserWindow})=>{
        const wins=BrowserWindow.getAllWindows(); return wins[wins.length-1].getBounds();
      });
      assert.ok(bounds.width>0 && bounds.height>0);
      await popup.close();
    }
    results[0].popupChecked=true;
  }
  console.log("Restarting isolated test application");
  const child=app.process();
  child.kill();
  await Promise.race([
    new Promise(resolve=>child.once("exit",resolve)),
    new Promise(resolve=>setTimeout(resolve,5000))
  ]);
  app=null;
  await launch(true);
  const state=await cmd("state");
  for (const result of results.filter(x=>x.install)) {
    result.restart=state.extensions.some(x=>x.id==="cws-"+result.id && x.enabled);
    assert.equal(result.restart,true);
    await manage(result.id,"remove");
    result.removed=!(await cmd("state")).extensions.some(x=>x.id==="cws-"+result.id);
    assert.equal(result.removed,true);
  }
} finally {
  console.log(JSON.stringify(results,null,2));
  await fs.writeFile(path.resolve(".tools/stage5-extension-results.json"),JSON.stringify(results,null,2));
  if (app) {
    const child=app.process();
    await Promise.race([app.close().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))]);
    if (child.exitCode===null) child.kill();
  }
  if (results.some(x=>x.error || !x.restart || !x.removed)) process.exitCode=1;
}
